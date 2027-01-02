import { inconsistentDebit } from './rubric.js';

// Only credit evidence found in the answer to this question. Earlier turns can
// explain a follow-up, but cannot supply its answer.
const normalize = (value) => value.trim().toLowerCase().replace(/\s+/g, ' ');
const refusal =
  /^(?:no|nope|na|nahi|nahi aata|nhi aata|pata nahi|idk|i don['’]?t know|don['’]?t know|do not know|no idea|skip|pass|next|next question|move on|nothing|none|nil|n\/a|not sure)[. !?]*$/i;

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
  const sentences = (pair.candidate_answer || '')
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((s) => s.trim());
  return Object.fromEntries(
    sentences.map((text, i) => [pair.question_turn + '.' + (i + 1), text.trim()]),
  );
}

// IDs identify the frozen point. A source reference alone does not establish support.
function verifyCriteria(points, marks, evidence) {
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    points.length > 4 ||
    !Array.isArray(marks) ||
    marks.length !== points.length
  )
    return null;
  const verified = [];
  const used = new Set();
  for (const [index, point] of points.entries()) {
    const mark = marks.find((m) => m?.id === index + 1);
    if (!mark) return null;
    const { verdict, source, quote } = mark;
    if (verdict === 'missing') {
      if (source !== '' || quote !== '') return null;
      verified.push({ point, verdict, quote: null });
      continue;
    }
    if (
      !['met', 'contradicted'].includes(verdict) ||
      typeof source !== 'string' ||
      !Object.hasOwn(evidence, source) ||
      typeof quote !== 'string'
    )
      return null;
    const phrase = normalize(quote);
    const sentence = normalize(evidence[source]);
    if (!/[\p{L}\p{N}]/u.test(phrase) || !sentence.includes(phrase)) return null;
    // Reject a fragment extracted from inside a larger word.
    const start = sentence.indexOf(phrase);
    const end = start + phrase.length;
    if (
      (start && /[a-z0-9]/.test(sentence[start - 1]) && /^[a-z0-9]/.test(phrase)) ||
      (end < sentence.length && /[a-z0-9]/.test(sentence[end]) && /[a-z0-9]$/.test(phrase))
    )
      return null;
    if (verdict === 'met') {
      const key = phrase.replace(/[.,!?]+$/u, '');
      if (used.has(key)) return null;
      used.add(key);
    }
    verified.push({ point, verdict, source, quote: quote.trim() });
  }
  return inconsistentDebit(points, verified) ? null : verified;
}

export function scoreAnswers(pairs, assessments, rubrics) {
  const rows = Array.isArray(assessments) ? assessments : [];
  return pairs.map((pair) => {
    const answer = normalize(pair.candidate_answer || '');
    const base = { ...pair, candidate_answer: pair.candidate_answer ?? 'No answer provided' };
    if (!answer || refusal.test(answer)) {
      return {
        ...base,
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
    const verified =
      matches.length === 1 &&
      verifyCriteria(rubrics?.get(pair.question_turn), matches[0]?.criteria, evidenceFor(pair));
    if (!verified) {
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
    const covered = verified.filter((c) => c.verdict === 'met');
    const score = Math.round((100 * covered.length) / verified.length);
    return {
      ...base,
      coverage_score: score,
      correctness_level: score === 100 ? 3 : score >= 50 ? 2 : score ? 1 : 0,
      correctness: score === 100 ? 'Complete' : score ? 'Partial' : 'No supported points',
      covered_points: covered.map((c) => c.point),
      missing_points: verified
        .filter((c) => c.verdict !== 'met')
        .map((c) => (c.verdict === 'contradicted' ? 'Contradicted: ' + c.point : c.point)),
      criteria: verified,
      technical_notes: `Supported ${covered.length} of ${verified.length} points for this question.`,
    };
  });
}

export function enforceStrictScoringAudit(report) {
  const questions = report.question_evaluations;
  if (
    !questions.length ||
    questions.some((q) => q.coverage_score == null) ||
    report.evaluation_status === 'needs_review'
  ) {
    return {
      ...report,
      evaluation_status: 'needs_review',
      overall_score: null,
      candidate_verdict: 'NEEDS_REVIEW',
      recommendation: 'needs_review',
      overall_summary: 'Some answers need manual review before a score can be assigned.',
      hiring_clarification: 'Review the transcript and unverified question evidence.',
    };
  }
  const skipped = questions.filter((q) => q.skipped).length;
  const average = Math.round(
    questions.reduce((sum, q) => sum + q.coverage_score, 0) / questions.length,
  );
  const penalty = skipped * 5;
  const cap = skipped >= 2 || skipped / questions.length >= 0.35 ? 25 : 100;
  const score = Math.min(cap, Math.max(0, average - penalty));
  const [candidate_verdict, recommendation] =
    score >= 75
      ? ['RECOMMENDED_HIRE', 'advance']
      : score >= 50
        ? ['BORDERLINE_REVIEW', 'maybe']
        : ['NOT_RECOMMENDED', 'reject'];
  const summary =
    `Average question coverage: ${average}%. Skipped: ${skipped}. Deduction: ${penalty} points.` +
    (cap === 25 ? ' Skip cap: 25.' : '') +
    ` Final score: ${score}/100.`;
  return {
    ...report,
    overall_score: score,
    candidate_verdict,
    recommendation,
    overall_summary: summary,
    hiring_clarification: summary,
    scoring_breakdown: {
      method: 'fixed_rubric_v3',
      questions_evaluated: questions.length,
      skipped_or_unknown_count: skipped,
      negative_penalty_points: penalty,
      average_coverage_pct: average,
      score_cap: cap,
      standardized_score: score,
    },
  };
}
