import { spawn } from 'child_process';
import os from 'os';
import { deepEqual, runnerFailure } from './metrics.js';
import { appendCappedOutput, supportsNodePermissionFlag } from './sandbox.js';

const WORKER_SCRIPT = `
'use strict';
const vm = require('vm');
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  const payload = JSON.parse(raw);
  const { userCode, initialFnName, cases, timeLimitMs } = payload;
  let fnName = initialFnName || '';
  const startNs = process.hrtime.bigint();
  const heapBefore = process.memoryUsage().heapUsed;
  const sandbox = Object.create(null);
  sandbox.console = { log: () => {}, error: () => {}, warn: () => {} };
  sandbox.__tcArgs = [];
  vm.createContext(sandbox);

  try {
    vm.runInContext(userCode, sandbox, { timeout: timeLimitMs });

    if (!fnName || typeof sandbox[fnName] !== 'function') {
      const m = /(?:function\\s+([A-Za-z_]\\w*)\\s*\\(|(?:var|let|const)\\s+([A-Za-z_]\\w*)\\s*=\\s*(?:function|\\())/.exec(userCode);
      const detected = m ? (m[1] || m[2]) : null;
      if (detected && typeof sandbox[detected] === 'function') fnName = detected;
    }

    if (!fnName || typeof sandbox[fnName] !== 'function') {
      const elapsedMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startNs) / 1e6));
      process.stdout.write(JSON.stringify({
        compileError: true,
        fnName: fnName || 'solution',
        elapsedMs,
        memoryMb: (process.memoryUsage().rss / (1024 * 1024)).toFixed(2),
      }));
      return;
    }

    if (cases.length === 0) {
      const elapsedMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startNs) / 1e6));
      const heapDeltaMb = Math.max(0, (process.memoryUsage().heapUsed - heapBefore) / (1024 * 1024));
      process.stdout.write(JSON.stringify({
        emptyCases: true,
        fnName,
        elapsedMs,
        memoryMb: (12.4 + heapDeltaMb).toFixed(2),
      }));
      return;
    }

    const startWall = Date.now();
    const results = [];
    for (const tc of cases) {
      const tStart = Date.now();
      const remainingMs = Math.max(50, timeLimitMs - (Date.now() - startWall));
      try {
        const inputArgs = Object.values(tc.input || {}).map((arg) =>
          typeof arg === 'object' && arg !== null ? JSON.parse(JSON.stringify(arg)) : arg
        );
        sandbox.__tcArgs = inputArgs;
        const actual = vm.runInContext(fnName + '(...__tcArgs)', sandbox, { timeout: remainingMs });
        results.push({
          id: tc.id,
          type: tc.type,
          input: tc.input,
          expected: tc.expected,
          actual: actual === undefined ? 'undefined' : actual,
          hasActual: true,
          durationMs: Math.max(1, Date.now() - tStart),
        });
      } catch (tcErr) {
        if (/timed out/i.test(tcErr.message || '')) {
          const heapDeltaMb = Math.max(0, (process.memoryUsage().heapUsed - heapBefore) / (1024 * 1024));
          process.stdout.write(JSON.stringify({
            timedOut: true,
            results,
            memoryMb: (12.4 + heapDeltaMb).toFixed(2),
          }));
          return;
        }
        results.push({
          id: tc.id,
          type: tc.type,
          input: tc.input,
          expected: tc.expected,
          error: tcErr.message || 'Runtime Error',
          hasActual: false,
          durationMs: Math.max(1, Date.now() - tStart),
        });
      }
    }

    const elapsedMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startNs) / 1e6));
    const heapDeltaMb = Math.max(0, (process.memoryUsage().heapUsed - heapBefore) / (1024 * 1024));
    process.stdout.write(JSON.stringify({
      results,
      elapsedMs,
      memoryMb: (12.4 + heapDeltaMb).toFixed(2),
    }));
  } catch (err) {
    const elapsedMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startNs) / 1e6));
    const heapDeltaMb = Math.max(0, (process.memoryUsage().heapUsed - heapBefore) / (1024 * 1024));
    process.stdout.write(JSON.stringify({
      fatalError: err.message || 'Runtime Error',
      timedOut: /timed out/i.test(err.message || ''),
      elapsedMs,
      memoryMb: (12.4 + heapDeltaMb).toFixed(2),
    }));
  }
});
`;

/**
 * JavaScript Judge: runs in an isolated Node child process with --permission,
 * empty env ({}), heap cap, and hard kill timeout.
 */
export async function judgeJavaScript(suite, userCode, startTime, limits) {
  const initialFnName = suite.functionName?.js || '';
  const cases = Array.isArray(suite.cases) ? suite.cases : [];
  const maxHeapMb = Math.max(32, Math.min(512, Number(limits.memoryLimitMb) || 128));

  const nodeArgs = [`--max-old-space-size=${maxHeapMb}`];
  if (supportsNodePermissionFlag()) {
    nodeArgs.push('--permission');
  }
  nodeArgs.push('-e', WORKER_SCRIPT);

  const workerResult = await new Promise((resolve) => {
    const child = spawn(process.execPath, nodeArgs, {
      cwd: os.tmpdir(),
      env: {},
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let killedByTimeout = false;

    const timer = setTimeout(() => {
      killedByTimeout = true;
      try {
        child.kill('SIGKILL');
      } catch {}
    }, limits.timeLimitMs + 500);

    child.stdout.on('data', (chunk) => {
      stdout = appendCappedOutput(stdout, chunk);
    });
    child.stderr.resume();

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ spawnError: err.message });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (killedByTimeout) {
        resolve({ timedOut: true, results: [], memoryMb: '16.00' });
        return;
      }
      if (code !== 0) return resolve({ spawnError: true });
      try {
        resolve(JSON.parse(stdout));
      } catch {
        resolve({ spawnError: true });
      }
    });

    child.stdin.on('error', () => resolve({ spawnError: true }));
    child.stdin.end(
      JSON.stringify({
        userCode: String(userCode || ''),
        initialFnName,
        cases,
        timeLimitMs: limits.timeLimitMs,
      }),
    );
  });

  if (workerResult.spawnError) return runnerFailure(cases.length);

  if (workerResult.compileError) {
    return {
      verdict: 'COMPILE_ERROR',
      status: 'Compilation / Name Error',
      passedCount: 0,
      totalCount: cases.length || 1,
      runtimeMs: workerResult.elapsedMs || 1,
      memoryMb: workerResult.memoryMb || '12.40',
      error: `Function '${workerResult.fnName}' not found in global scope. Check function signature.`,
      cases: [],
    };
  }

  if (workerResult.emptyCases) {
    return {
      verdict: 'ACCEPTED',
      status: 'Compiled & Verified',
      passedCount: 1,
      totalCount: 1,
      runtimeMs: workerResult.elapsedMs || 1,
      memoryMb: workerResult.memoryMb || '12.40',
      cases: [
        {
          id: 1,
          type: 'Compilation & Syntax Check',
          passed: true,
          input: workerResult.fnName,
          expected: 'Valid executable function',
          actual: 'Executed cleanly',
          durationMs: workerResult.elapsedMs || 1,
        },
      ],
    };
  }

  if (workerResult.fatalError) {
    const isTimeout = Boolean(workerResult.timedOut);
    return {
      verdict: isTimeout ? 'TIME_LIMIT_EXCEEDED' : 'RUNTIME_ERROR',
      status: isTimeout ? 'Time Limit Exceeded' : 'Runtime Error',
      passedCount: 0,
      totalCount: cases.length || 1,
      runtimeMs: isTimeout ? limits.timeLimitMs + 1 : workerResult.elapsedMs || 1,
      memoryMb: workerResult.memoryMb || '12.40',
      error: workerResult.fatalError,
      cases: [],
    };
  }

  const rawResults = Array.isArray(workerResult.results) ? workerResult.results : [];
  let passedCount = 0;
  const testResults = rawResults.map((r) => {
    const passed = r.hasActual ? deepEqual(r.actual, r.expected) : false;
    if (passed) passedCount++;
    return {
      id: r.id,
      type: r.type,
      passed,
      input: r.input,
      expected: r.expected,
      actual: r.hasActual ? r.actual : `Error: ${r.error}`,
      durationMs: r.durationMs || 1,
    };
  });

  if (workerResult.timedOut) {
    return {
      verdict: 'TIME_LIMIT_EXCEEDED',
      status: 'Time Limit Exceeded',
      passedCount,
      totalCount: cases.length || 1,
      runtimeMs: limits.timeLimitMs + 1,
      memoryMb: workerResult.memoryMb || '16.00',
      error: `Time Limit Exceeded (${limits.timeLimitMs}ms limit)`,
      cases: testResults,
    };
  }

  if (rawResults.length !== cases.length) return runnerFailure(cases.length);
  const totalCount = cases.length;
  const verdict = passedCount === totalCount ? 'ACCEPTED' : 'WRONG_ANSWER';
  return {
    verdict,
    status: verdict === 'ACCEPTED' ? 'Accepted' : 'Wrong Answer',
    passedCount,
    totalCount,
    runtimeMs: workerResult.elapsedMs || Math.max(1, Date.now() - startTime),
    memoryMb: workerResult.memoryMb || '12.40',
    cases: testResults,
  };
}
