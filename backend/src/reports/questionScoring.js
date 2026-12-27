import { missingAnswerStatus } from '../interview/missingAnswer.js';
import { intentOf } from '../interview/brain.js';

// Only credit evidence found in the answer to this question. Earlier turns can
// explain a follow-up, but cannot supply its answer.
const normalize = (value) => value.trim().toLowerCase().replace(/\s+/g, ' ');

export function pairQuestions(turns) {
  const pairs = [];
  for (const turn of turns) {
    if (turn.role === 'ai') {
      pairs.push({
        question_turn: turn.idx,
        question: turn.text,
        skill: turn.skill,
        candidate_answer: null,
      });
    } else if (turn.role === 'candidate' && pairs.at(-1)?.candidate_answer === null) {
      pairs.at(-1).candidate_answer = turn.text;
      pairs.at(-1).answer_turn = turn.idx;
    }
  }
  return pairs;
}

// Give the model stable references so it never needs to retype long quotes.
export function evidenceFor(pair) {
  if (missingAnswerStatus(pair.candidate_answer)) return {};
  const sentences = pair.candidate_answer.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());
  return Object.fromEntries(
    sentences.map((text, i) => [pair.question_turn + '.' + (i + 1), text.trim()]),
  );
}

export function scoreAnswers(pairs, assessments) {
  const rows = Array.isArray(assessments) ? assessments : [];
  return pairs.map((pair) => {
    const missing =
      pair.answer_status === 'recording_failed' && pair.candidate_answer == null
        ? 'recording_failed'
        : missingAnswerStatus(pair.candidate_answer);
    if (missing) {
      const reason =
        missing === 'unanswered' ? 'No answer was submitted.' : 'No usable recording was received.';
      return {
        ...pair,
        candidate_answer: reason,
        answer_status: missing,
        correctness: 'Needs review',
        correctness_level: null,
        coverage_score: null,
        covered_points: [],
        missing_points: [],
        technical_notes: reason + ' Review before scoring.',
      };
    }
    const base = { ...pair };
    if (intentOf(pair.candidate_answer) === 'skip') {
      return {
        ...base,
        answer_status: 'skipped',
        skipped: true,
        correctness: 'Skipped',
        correctness_level: 0,
        coverage_score: 0,
        covered_points: [],
        missing_points: [],
        technical_notes: 'No substantive answer submitted.',
      };
    }
    const matches = rows.filter((row) => row?.question_turn === pair.question_turn);
    const evidence = evidenceFor(pair);
    const criteria = matches[0]?.criteria;
    const valid =
      matches.length === 1 &&
      Array.isArray(criteria) &&
      criteria.length >= 1 &&
      criteria.length <= 4 &&
      criteria.every(
        (c) =>
          typeof c?.point === 'string' &&
          c.point.trim() &&
          (c.source === null ||
            (typeof c.source === 'string' && Object.hasOwn(evidence, c.source))),
      ) &&
      new Set(criteria.map((c) => normalize(c.point))).size === criteria.length;
    if (!valid) {
      return {
        ...base,
        correctness: 'Needs review',
        correctness_level: null,
        coverage_score: null,
        covered_points: [],
        missing_points: [],
        technical_notes: 'Question evidence could not be verified.',
      };
    }
    const verified = criteria.map((c) => ({
      point: c.point,
      quote: c.source === null ? null : evidence[c.source],
    }));
    const covered = verified.filter((c) => c.quote !== null);
    const score = Math.round((100 * covered.length) / criteria.length);
    return {
      ...base,
      coverage_score: score,
      correctness_level: score === 100 ? 3 : score >= 50 ? 2 : score ? 1 : 0,
      correctness: score === 100 ? 'Complete' : score ? 'Partial' : 'No supported points',
      covered_points: covered.map((c) => c.point),
      missing_points: verified.filter((c) => c.quote === null).map((c) => c.point),
      criteria: verified,
      technical_notes: `Supported ${covered.length} of ${criteria.length} points for this question.`,
    };
  });
}

// See docs/project/scoring.md. Changes to the formula require a new version.
export const QUESTION_RUBRIC = 'question_evidence_v3';
const SKIP_PENALTY = 5;

export function enforceStrictScoringAudit(report) {
  const questions = report.question_evaluations;
  if (
    !questions.length ||
    questions.some((q) => q.coverage_score == null) ||
    report.evaluation_status === 'needs_review'
  ) {
    const { scoring_breakdown, ...unscored } = report;
    return {
      ...unscored,
      evaluation_status: 'needs_review',
      overall_score: null,
      candidate_verdict: 'NEEDS_REVIEW',
      recommendation: 'needs_review',
      overall_summary: 'Some answers need manual review before a score can be assigned.',
      hiring_clarification: questions.some((q) => q.answer_status === 'recording_failed')
        ? 'A recording failed. Follow up with the candidate before scoring.'
        : 'Review the transcript and unverified question evidence.',
    };
  }
  const skippedQuestions = questions.flatMap((q, i) => (q.skipped ? [i + 1] : []));
  const skipped = skippedQuestions.length;
  const total = questions.reduce((sum, q) => sum + q.coverage_score, 0);
  const average = Math.round(total / questions.length);
  const penalty = skipped * SKIP_PENALTY;
  const score = Math.max(0, average - penalty);
  const [candidate_verdict, recommendation] =
    score >= 75
      ? ['RECOMMENDED_HIRE', 'advance']
      : score >= 50
        ? ['BORDERLINE_REVIEW', 'maybe']
        : ['NOT_RECOMMENDED', 'reject'];
  const calculation =
    total % questions.length
      ? `${total} ÷ ${questions.length} rounds to ${average}.`
      : `${total} ÷ ${questions.length} = ${average}.`;
  const deduction = skipped
    ? `${skipped} × ${SKIP_PENALTY} = ${penalty} points deducted for skipping. ` +
      (penalty > average ? 'Scores stop at zero.' : `${average} − ${penalty} = ${score}.`)
    : 'No skip deduction.';
  const summary = `Average question score · ${calculation} ${deduction} Final score · ${score}/100.`;
  return {
    ...report,
    overall_score: score,
    candidate_verdict,
    recommendation,
    overall_summary: summary,
    hiring_clarification: skipped
      ? `Skipped ${skippedQuestions.map((n) => 'Q' + n).join(', ')}. Each counts as zero in the average and costs ${SKIP_PENALTY} extra points. There is no skip cap.`
      : 'All questions were answered and weighted equally.',
    scoring_breakdown: {
      method: QUESTION_RUBRIC,
      skipped_questions: skippedQuestions,
      points_per_skip: SKIP_PENALTY,
      questions_evaluated: questions.length,
      skipped_or_unknown_count: skipped,
      negative_penalty_points: penalty,
      average_coverage_pct: average,
      score_cap: null,
      standardized_score: score,
    },
  };
}
