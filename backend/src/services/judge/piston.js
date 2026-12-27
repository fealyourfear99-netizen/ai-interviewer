import { runnerFailure } from './metrics.js';

// A transport timeout is a runner fault. Only an explicit execution limit is
// attributable to the submission. A successful process exit alone proves no tests.
export async function judgeWithPistonRunner(suite, lang, code, startTime, limits) {
  const totalCount = suite.cases.length;
  try {
    const resp = await fetch(process.env.CODE_RUNNER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(limits.timeLimitMs + 10000),
      body: JSON.stringify({
        language: lang === 'cpp' ? 'c++' : lang,
        version: '*',
        files: [{ content: code }],
        run_timeout: limits.timeLimitMs,
        run_memory_limit: limits.memoryLimitMb * 1024 * 1024,
      }),
    });
    if (!resp.ok) return runnerFailure(totalCount);
    const { compile, run } = await resp.json();
    const failed = (verdict, status, stage) => ({
      verdict,
      status,
      passedCount: 0,
      totalCount,
      cases: [],
      runtimeMs: stage.wall_time ?? Date.now() - startTime,
      memoryMb: stage.memory == null ? undefined : stage.memory / (1024 * 1024),
      error: String(stage.stderr || stage.output || status).slice(0, 800),
    });
    if (compile && compile.code !== 0) {
      if (!Number.isInteger(compile.code) || compile.signal) return runnerFailure(totalCount);
      return failed('COMPILE_ERROR', 'Compilation Error', compile);
    }
    if (!run) return runnerFailure(totalCount);
    if (run.status === 'TO') return failed('TIME_LIMIT_EXCEEDED', 'Time Limit Exceeded', run);
    if (run.status === 'MLE') return failed('MEMORY_LIMIT_EXCEEDED', 'Memory Limit Exceeded', run);
    if (!Number.isInteger(run.code) || run.signal || run.status === 'XX')
      return runnerFailure(totalCount);
    if (run.code !== 0) return failed('RUNTIME_ERROR', 'Runtime Error', run);
    return { ...runnerFailure(totalCount, 'MANUAL_REVIEW'), stdout: run.stdout || '' };
  } catch {
    return runnerFailure(totalCount);
  }
}
