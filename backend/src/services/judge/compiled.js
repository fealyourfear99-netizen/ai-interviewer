// A missing compiler must not award points for source length or syntax patterns.
export function judgeCompiledOrSQL() {
  return {
    verdict: 'RUNNER_UNAVAILABLE',
    status: 'Runner unavailable',
    passedCount: 0,
    totalCount: 0,
    error: 'No execution environment is configured for this language.',
    cases: [],
  };
}
