// Never score a missing task or an unavailable runner as a passing test.
export function codingReport(job, result) {
  const tasks = String(job.leetcode_problem || '')
    .split(',')
    .filter(Boolean)
    .slice(0, job.dsa_questions_count || 20);
  const submissions = Object.values(result?.submissions || {});
  const completed =
    submissions.length === tasks.length &&
    tasks.length > 0 &&
    submissions.every((s) => s.totalCount > 0 && s.verdict !== 'RUNNER_UNAVAILABLE');
  const passed = submissions.reduce((n, s) => n + s.passedCount, 0);
  const total = submissions.reduce((n, s) => n + s.totalCount, 0);
  const score = completed ? Math.round((100 * passed) / total) : null;
  return {
    assessment_type: 'coding_only',
    blind: job.dsa_blind_mode !== 0,
    evaluation_status: completed ? 'scored' : 'needs_review',
    overall_score: score,
    overall_summary:
      submissions.length +
      ' of ' +
      tasks.length +
      ' problems submitted. ' +
      (completed ? passed + ' of ' + total + ' tests passed.' : 'Review incomplete submissions.'),
    candidate_verdict: 'NEEDS_REVIEW',
    recommendation: 'needs_review',
    skills: [],
    question_evaluations: [],
    red_flags: [],
    resume_claims: [],
    dsa_evaluation: result?.submissions
      ? {
          problem_title: tasks.length === 1 ? result.problemTitle : 'Coding assessment',
          language: result.lang,
          verdict: result.verdict,
          passed_tests: passed,
          total_tests: total,
          submissions: result.submissions,
        }
      : null,
    submitted_count: submissions.length,
    task_count: tasks.length,
  };
}
