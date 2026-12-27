import { isLimitFailure, summarizeSubmissions } from '../services/judge/metrics.js';

// Recompute credit from the individual submissions, never the last submission's verdict.
export function codingReport(job, result) {
  const tasks = String(job.leetcode_problem || '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id && id !== 'None')
    .slice(0, job.dsa_questions_count || 20);
  const entries = result?.submissions ?? (result ? { [result.problemId ?? tasks[0]]: result } : {});
  const summary = summarizeSubmissions(entries, {
    timeLimitMs: job.dsa_time_limit_ms,
    memoryLimitMb: job.dsa_memory_limit_mb,
  });
  const { submissions, passedCount: passed, totalCount: total, verdict } = summary;
  const count = Object.keys(submissions).length;
  const complete =
    tasks.length > 0 &&
    count === tasks.length &&
    tasks.every((id) => Object.hasOwn(submissions, id));
  // A stored aggregate can itself record an infrastructure fault. Do not let
  // otherwise successful child results turn a contradictory record into a pass.
  const conflict =
    result?.submissions &&
    (result.needsReview ||
      ['RUNNER_ERROR', 'RUNNER_UNAVAILABLE', 'MANUAL_REVIEW'].includes(result.verdict) ||
      (result.verdict && result.verdict !== 'ACCEPTED' && verdict === 'ACCEPTED'));
  const review = !complete || summary.needsReview || conflict;
  // Rounding a near-perfect aggregate must never turn a failed problem into full credit.
  const score = review
    ? null
    : verdict === 'ACCEPTED'
      ? 100
      : Math.min(99, Math.round((100 * passed) / total));
  const reason =
    (summary.needsReview || conflict) && count
      ? 'The runner could not verify the submission. Review the code before scoring.'
      : !complete
        ? 'Review incomplete submissions.'
        : isLimitFailure(verdict)
          ? summary.status + '. The affected problem earns no credit.'
          : passed + ' of ' + total + ' tests passed.';
  return {
    assessment_type: 'coding_only',
    blind: job.dsa_blind_mode !== 0,
    evaluation_status: review ? 'needs_review' : 'scored',
    overall_score: score,
    overall_summary: count + ' of ' + tasks.length + ' problems submitted. ' + reason,
    candidate_verdict: 'NEEDS_REVIEW',
    recommendation: 'needs_review',
    skills: [],
    question_evaluations: [],
    red_flags: [],
    resume_claims: [],
    dsa_evaluation: {
      problem_id: summary.problemId,
      problem_title:
        tasks.length === 1 ? summary.problemTitle || 'Coding assessment' : 'Coding assessment',
      language: summary.lang,
      question_mode: summary.mode || 'solve',
      verdict: review && !summary.needsReview ? 'MANUAL_REVIEW' : verdict,
      score,
      passed_tests: passed,
      total_tests: total,
      runtime_ms: summary.runtimeMs,
      time_limit_ms: summary.timeLimitMs,
      memory_mb: summary.memoryMb,
      memory_limit_mb: summary.memoryLimitMb,
      submissions,
      summary: reason,
    },
    submitted_count: count,
    task_count: tasks.length,
  };
}
