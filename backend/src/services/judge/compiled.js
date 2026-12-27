import { runnerFailure } from './metrics.js';

// Source length and syntax patterns cannot substitute for an unavailable compiler.
export function judgeCompiledOrSQL(suite) {
  return runnerFailure(suite.cases.length, 'RUNNER_UNAVAILABLE');
}
