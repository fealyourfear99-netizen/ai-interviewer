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

export function scoreAnswers(pairs, assessments) {
  let rows = Array.isArray(assessments) ? assessments : [];
  // Some models consistently return the answer's turn instead of the question's.
  // Only translate a complete one-to-one set. Still verify every source below.
  const ids = new Set(rows.map((r) => r?.question_turn));
  if (
    rows.length === pairs.length &&
    ids.size === pairs.length &&
    pairs.every(
      (p) => Number.isInteger(p.answer_turn) && ids.has(p.answer_turn) && !ids.has(p.question_turn),
    )
  ) {
    const questions = new Map(pairs.map((p) => [p.answer_turn, p.question_turn]));
    rows = rows.map((r) => ({ ...r, question_turn: questions.get(r.question_turn) }));
  }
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
      method: 'question_evidence_v2',
      questions_evaluated: questions.length,
      skipped_or_unknown_count: skipped,
      negative_penalty_points: penalty,
      average_coverage_pct: average,
      score_cap: cap,
      standardized_score: score,
    },
  };
}
