import { getLeetCodeProblem } from './leetcodeCatalogService.js';
import { LEETCODE_TEST_SUITES } from './judge/testSuites.js';
import { clampLimits, finalizeJudgeMetrics, runnerFailure } from './judge/metrics.js';
import { judgeJavaScript } from './judge/javascript.js';
import { judgePython } from './judge/python.js';
import { judgeSQL } from './judge/sql.js';
import { judgeWithPistonRunner } from './judge/piston.js';
import { judgeCppLocal } from './judge/cpp.js';
import { judgeCompiledOrSQL } from './judge/compiled.js';
export { LEETCODE_TEST_SUITES } from './judge/testSuites.js';

/**
 * Executes and judges candidate code against LeetCode / DB test suite
 */
export async function judgeLeetCodeSolution(
  problemId,
  lang,
  code,
  customSuite = null,
  limitOptions = {},
) {
  let suite = null;
  if (customSuite && Array.isArray(customSuite.cases) && customSuite.cases.length > 0) {
    suite = customSuite;
  } else {
    const dbProblem = getLeetCodeProblem(String(problemId || ''), { includeTests: true });
    if (dbProblem) {
      suite = {
        id: dbProblem.id,
        title: `LeetCode #${dbProblem.frontend_id}: ${dbProblem.title}`,
        difficulty: dbProblem.difficulty,
        functionName: dbProblem.function_name || { js: 'solve', py: 'solve' },
        cases: Array.isArray(dbProblem.test_cases) ? dbProblem.test_cases : [],
        time_limit_ms: dbProblem.time_limit_ms,
        memory_limit_mb: dbProblem.memory_limit_mb,
      };
    } else if (LEETCODE_TEST_SUITES[String(problemId)]) {
      suite = LEETCODE_TEST_SUITES[String(problemId)];
    } else {
      suite = {
        id: String(problemId || 'custom'),
        title: `Problem #${problemId || 'Custom'}`,
        difficulty: 'Medium',
        functionName: { js: 'solve', py: 'solve' },
        cases: [],
      };
    }
  }

  // Support single custom candidate testcase (stdin / custom parameters)
  if (limitOptions.customCase && typeof limitOptions.customCase === 'object') {
    const customInput =
      limitOptions.customCase.input !== undefined
        ? limitOptions.customCase.input
        : limitOptions.customCase;
    const customCaseObj = {
      id: 'Custom',
      type: 'Custom (Candidate Stdin)',
      input: customInput,
      expected:
        limitOptions.customCase.expected !== undefined ? limitOptions.customCase.expected : null,
    };
    suite = {
      ...suite,
      cases: [customCaseObj, ...(suite.cases || [])],
    };
  }

  const limits = clampLimits({
    timeLimitMs: limitOptions.timeLimitMs ?? limitOptions.time_limit_ms ?? suite.time_limit_ms,
    memoryLimitMb:
      limitOptions.memoryLimitMb ?? limitOptions.memory_limit_mb ?? suite.memory_limit_mb,
  });

  const startTime = Date.now();
  const normalizedLang = String(lang || 'javascript').toLowerCase();

  if (
    limitOptions.assessment &&
    (!suite.cases.length || (normalizedLang === 'sql' && !String(problemId).startsWith('sql_')))
  ) {
    return finalizeJudgeMetrics(runnerFailure(suite.cases.length, 'MANUAL_REVIEW'), limits);
  }
  let rawResult;
  try {
    if (normalizedLang === 'javascript' || normalizedLang === 'js') {
      rawResult = await judgeJavaScript(suite, code, startTime, limits);
    } else if (normalizedLang === 'python' || normalizedLang === 'py') {
      rawResult = await judgePython(suite, code, startTime, limits);
    } else if (normalizedLang === 'sql') {
      rawResult = judgeSQL(problemId, suite, code, startTime, limits);
    } else if (process.env.CODE_RUNNER_URL) {
      rawResult = await judgeWithPistonRunner(suite, normalizedLang, code, startTime, limits);
    } else if (normalizedLang === 'cpp' || normalizedLang === 'c++') {
      rawResult = await judgeCppLocal(suite, code, startTime, limits);
    } else {
      rawResult = judgeCompiledOrSQL(suite, normalizedLang, code, startTime, limits);
    }
  } catch {
    rawResult = runnerFailure(suite.cases.length);
  }
  return finalizeJudgeMetrics(rawResult, limits);
}
