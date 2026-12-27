import { runnerFailure } from './metrics.js';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { judgeCompiledOrSQL } from './compiled.js';
import { appendCappedOutput, buildSafeChildEnv } from './sandbox.js';

/**
 * Build a C++ test-runner main() when the candidate defines the LeetCode function without main().
 * Returns null if the problem ID doesn't have a built-in C++ harness.
 */
function buildCppHarness(problemId, userCode) {
  if (userCode.includes('int main')) return null;

  const harnesses = {
    1: `
      static string fmtVec(const vector<int>& v) {
        string out = "[";
        for (size_t i = 0; i < v.size(); ++i) { out += (i ? "," : "") + to_string(v[i]); }
        return out + "]";
      }
      int main() {
        vector<pair<vector<int>, int>> inputs = { {{2,7,11,15}, 9}, {{3,2,4}, 6}, {{3,3}, 6}, {{1,5,8,12,19,25}, 24} };
        vector<vector<int>> expected = { {0,1}, {1,2}, {0,1}, {1,4} };
        for (size_t i = 0; i < inputs.size(); ++i) {
          auto v = inputs[i].first;
          auto res = twoSum(v, inputs[i].second);
          sort(res.begin(), res.end());
          cout << "CASE:" << (i+1) << ":" << (res == expected[i] ? 1 : 0) << ":" << fmtVec(res) << "\\n";
        }
        return 0;
      }
    `,
    20: `
      int main() {
        vector<string> inputs = { "()[]{}", "(]", "([{}])", "(((", "" };
        vector<bool> expected = { true, false, true, false, true };
        for (size_t i = 0; i < inputs.size(); ++i) {
          bool res = isValid(inputs[i]);
          cout << "CASE:" << (i+1) << ":" << (res == expected[i] ? 1 : 0) << ":" << (res ? "true" : "false") << "\\n";
        }
        return 0;
      }
    `,
    21: `
      static string fmtVec(const vector<int>& v) {
        string out = "[";
        for (size_t i = 0; i < v.size(); ++i) { out += (i ? "," : "") + to_string(v[i]); }
        return out + "]";
      }
      int main() {
        vector<pair<vector<int>, vector<int>>> inputs = { {{1,2,4},{1,3,4}}, {{},{0}}, {{},{}}, {{5,10,15},{2,3,20}} };
        vector<vector<int>> expected = { {1,1,2,3,4,4}, {0}, {}, {2,3,5,10,15,20} };
        for (size_t i = 0; i < inputs.size(); ++i) {
          auto a = inputs[i].first; auto b = inputs[i].second;
          auto res = mergeTwoLists(a, b);
          cout << "CASE:" << (i+1) << ":" << (res == expected[i] ? 1 : 0) << ":" << fmtVec(res) << "\\n";
        }
        return 0;
      }
    `,
    53: `
      int main() {
        vector<vector<int>> inputs = { {-2,1,-3,4,-1,2,1,-5,4}, {1}, {5,4,-1,7,8}, {-5,-2,-8,-1} };
        vector<int> expected = { 6, 1, 23, -1 };
        for (size_t i = 0; i < inputs.size(); ++i) {
          auto v = inputs[i];
          int res = maxSubArray(v);
          cout << "CASE:" << (i+1) << ":" << (res == expected[i] ? 1 : 0) << ":" << res << "\\n";
        }
        return 0;
      }
    `,
    70: `
      int main() {
        vector<int> inputs = { 2, 3, 5, 8 };
        vector<int> expected = { 2, 3, 8, 34 };
        for (size_t i = 0; i < inputs.size(); ++i) {
          int res = climbStairs(inputs[i]);
          cout << "CASE:" << (i+1) << ":" << (res == expected[i] ? 1 : 0) << ":" << res << "\\n";
        }
        return 0;
      }
    `,
    121: `
      int main() {
        vector<vector<int>> inputs = { {7,1,5,3,6,4}, {7,6,4,3,1}, {2,4,1}, {1,2,3,4,5} };
        vector<int> expected = { 5, 0, 2, 4 };
        for (size_t i = 0; i < inputs.size(); ++i) {
          auto v = inputs[i];
          int res = maxProfit(v);
          cout << "CASE:" << (i+1) << ":" << (res == expected[i] ? 1 : 0) << ":" << res << "\\n";
        }
        return 0;
      }
    `,
  };

  return harnesses[String(problemId)] || null;
}

/**
 * Local g++ compilation and test execution when g++ is installed on host.
 */
export async function judgeCppLocal(
  suite,
  code,
  startTime,
  limits = { timeLimitMs: 2000, memoryLimitMb: 256 },
) {
  const clean = String(code || '').trim();
  const cases = Array.isArray(suite.cases) ? suite.cases : [];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roundone-cpp-'));
  const srcPath = path.join(tmpDir, 'solution.cpp');
  const harnessMain = buildCppHarness(suite.id, clean);
  const memReporter = `
#include <sys/resource.h>
struct __RUsageReporter {
  ~__RUsageReporter() {
    struct rusage ru;
    if (getrusage(RUSAGE_SELF, &ru) == 0) {
      cerr << "__MEM_KB__:" << ru.ru_maxrss << "\\n";
    }
  }
} __ru_reporter;
`;
  const wrapped =
    `#include <bits/stdc++.h>\nusing namespace std;\n${clean}\n` +
    (clean.includes('int main')
      ? memReporter
      : `${memReporter}\n` + (harnessMain || '\nint main() { return 0; }\n'));

  try {
    fs.writeFileSync(srcPath, wrapped, 'utf8');
    const outPath = path.join(tmpDir, 'solution.out');

    const compileResult = await new Promise((resolve) => {
      const proc = spawn('g++', ['-std=c++17', '-O2', srcPath, '-o', outPath], {
        cwd: tmpDir,
        env: buildSafeChildEnv(),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      let stderr = '';
      const timer = setTimeout(() => {
        proc.kill('SIGKILL');
        resolve({ unavailable: true });
      }, 6000);
      proc.stderr.on('data', (d) => {
        stderr += d.toString();
      });
      proc.on('error', (e) => {
        clearTimeout(timer);
        resolve({ unavailable: true, error: e.message });
      });
      proc.on('close', (codeExit) => {
        clearTimeout(timer);
        resolve({ unavailable: codeExit === null, ok: codeExit === 0, error: stderr });
      });
    });

    if (compileResult.unavailable) {
      return judgeCompiledOrSQL(suite, 'cpp', code, startTime);
    }

    if (!compileResult.ok) {
      return {
        verdict: 'COMPILE_ERROR',
        status: 'C++ Compilation Error',
        passedCount: 0,
        totalCount: cases.length || 1,
        runtimeMs: Math.max(1, Date.now() - startTime),
        memoryMb: '0.00',
        error: compileResult.error.slice(0, 1200),
        cases: [],
      };
    }

    const execStart = Date.now();
    const runResult = await new Promise((resolve) => {
      const proc = spawn(outPath, [], {
        cwd: tmpDir,
        env: {},
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      let stdout = '';
      let stderr = '';
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        try {
          proc.kill('SIGKILL');
        } catch {}
        resolve({
          ok: false,
          timedOut: true,
          elapsedMs: limits.timeLimitMs + 1,
          stdout,
          error: `Time Limit Exceeded (${limits.timeLimitMs}ms)`,
        });
      }, limits.timeLimitMs);
      proc.stdout.on('data', (d) => {
        stdout = appendCappedOutput(stdout, d);
      });
      proc.stderr.on('data', (d) => {
        stderr = appendCappedOutput(stderr, d);
      });
      proc.on('error', () => {
        clearTimeout(timer);
        resolve({ unavailable: true });
      });
      proc.on('close', (codeExit) => {
        clearTimeout(timer);
        if (!timedOut) {
          resolve({
            ok: codeExit === 0,
            timedOut: false,
            elapsedMs: Math.max(1, Date.now() - execStart),
            stdout,
            error: stderr,
          });
        }
      });
    });

    if (runResult.unavailable) return runnerFailure(cases.length);
    const memMatch = /__MEM_KB__:(\d+)/.exec(runResult.error || '');
    const measuredMb = memMatch ? (Number(memMatch[1]) / 1024).toFixed(2) : '6.40';
    const cleanedErr = (runResult.error || '').replace(/__MEM_KB__:\d+\n?/g, '').trim();

    if (runResult.timedOut) {
      return {
        verdict: 'TIME_LIMIT_EXCEEDED',
        status: 'Time Limit Exceeded',
        passedCount: 0,
        totalCount: cases.length || 1,
        runtimeMs: limits.timeLimitMs + 1,
        memoryMb: measuredMb,
        error: cleanedErr || `Time Limit Exceeded (${limits.timeLimitMs}ms)`,
        cases: [],
      };
    }

    if (!runResult.ok) {
      return {
        verdict: 'RUNTIME_ERROR',
        status: 'C++ Runtime Error',
        passedCount: 0,
        totalCount: cases.length || 1,
        runtimeMs: runResult.elapsedMs,
        memoryMb: measuredMb,
        error: (cleanedErr || 'Non-zero exit code').slice(0, 800),
        cases: [],
      };
    }

    if (harnessMain) {
      const caseById = new Map();
      for (const line of runResult.stdout.split('\n')) {
        const m = /^CASE:(\d+):([01]):(.*)$/.exec(line.trim());
        if (m) caseById.set(Number(m[1]), { passed: m[2] === '1', actual: m[3] });
      }
      if (cases.some((c) => !caseById.has(c.id))) return runnerFailure(cases.length);
      const evaluatedCases = cases.map((c) => {
        const hit = caseById.get(c.id);
        let parsedActual = hit ? hit.actual : 'No output';
        try {
          if (hit) parsedActual = JSON.parse(hit.actual);
        } catch (_) {}
        return {
          id: c.id,
          type: c.type,
          passed: Boolean(hit?.passed),
          input: c.input,
          expected: c.expected,
          actual: parsedActual,
          durationMs: Math.max(1, Math.round(runResult.elapsedMs / Math.max(1, cases.length))),
        };
      });
      const passedCount = evaluatedCases.filter((c) => c.passed).length;
      const verdict = passedCount === evaluatedCases.length ? 'ACCEPTED' : 'WRONG_ANSWER';
      return {
        verdict,
        status: verdict === 'ACCEPTED' ? 'Accepted' : 'Wrong Answer',
        passedCount,
        totalCount: evaluatedCases.length,
        runtimeMs: runResult.elapsedMs,
        memoryMb: measuredMb,
        stdout: runResult.stdout,
        cases: evaluatedCases,
      };
    }

    // Without a test harness we only know that the submitted program exited.
    return { ...runnerFailure(cases.length, 'MANUAL_REVIEW'), stdout: runResult.stdout };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (_) {}
  }
}
