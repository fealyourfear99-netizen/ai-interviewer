import { runnerFailure } from './metrics.js';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { appendCappedOutput, buildSafeChildEnv } from './sandbox.js';

const PYTHON_RUNNER = `
import ast
import json
import sys
import time
import math
import collections
import heapq
import bisect
import itertools
import functools

try:
    import resource
except ImportError:
    resource = None

BLOCKED_MODULES = {
    "os", "subprocess", "sys", "socket", "ctypes", "importlib", "shutil",
    "pathlib", "urllib", "http", "requests", "ftplib", "pickle", "marshal",
    "multiprocessing", "threading", "pty", "fcntl", "signal", "resource",
    "builtins", "inspect", "code", "codeop", "posix", "nt", "tempfile", "glob"
}
BLOCKED_CALLS = {"__import__", "open", "eval", "exec", "compile", "breakpoint", "input", "getattr"}
BLOCKED_ATTRS = {
    "__subclasses__", "__globals__", "__builtins__", "__mro__", "__bases__",
    "__code__", "__closure__", "__class__", "__dict__", "__import__"
}

def check_ast(code):
    tree = ast.parse(code, filename="<candidate>", mode="exec")
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                root = (alias.name or "").split(".")[0]
                if root in BLOCKED_MODULES:
                    raise ValueError(f"Blocked import: '{root}' is not permitted in sandbox.")
        elif isinstance(node, ast.ImportFrom):
            root = (node.module or "").split(".")[0]
            if root in BLOCKED_MODULES:
                raise ValueError(f"Blocked import: '{root}' is not permitted in sandbox.")
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in BLOCKED_CALLS:
                raise ValueError(f"Blocked call: '{node.func.id}()' is not permitted in sandbox.")
        elif isinstance(node, ast.Attribute):
            if node.attr in BLOCKED_ATTRS:
                raise ValueError(f"Blocked attribute access: '{node.attr}' is not permitted in sandbox.")
    return tree

def get_mem_mb():
    if resource is None:
        return 14.5
    try:
        return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0, 2)
    except Exception:
        return 14.5

payload = json.loads(sys.stdin.read())
user_code = payload.get("userCode", "")
fn_name = payload.get("fnName", "solve")
cases = payload.get("cases", [])

t_exec_start = time.perf_counter()

try:
    tree = check_ast(user_code)
except SyntaxError as e:
    print(json.dumps({"error": f"SyntaxError: {e.msg} (line {e.lineno})", "memoryMb": get_mem_mb()}))
    sys.exit(0)
except ValueError as e:
    print(json.dumps({"error": f"Sandbox Policy Violation: {e}", "memoryMb": get_mem_mb()}))
    sys.exit(0)

SAFE_BUILTINS = {
    "abs": abs, "all": all, "any": any, "bin": bin, "bool": bool, "chr": chr,
    "dict": dict, "divmod": divmod, "enumerate": enumerate, "filter": filter,
    "float": float, "format": format, "frozenset": frozenset, "hex": hex,
    "int": int, "isinstance": isinstance, "issubclass": issubclass, "iter": iter,
    "len": len, "list": list, "map": map, "max": max, "min": min, "next": next,
    "oct": oct, "ord": ord, "pow": pow, "print": lambda *a, **k: None,
    "range": range, "repr": repr, "reversed": reversed, "round": round,
    "set": set, "slice": slice, "sorted": sorted, "str": str, "sum": sum,
    "tuple": tuple, "type": type, "zip": zip,
    "True": True, "False": False, "None": None,
    "Exception": Exception, "ValueError": ValueError, "TypeError": TypeError,
    "KeyError": KeyError, "IndexError": IndexError, "ZeroDivisionError": ZeroDivisionError,
}

def safe_import(name, globals=None, locals=None, fromlist=(), level=0):
    root = (name or "").split(".")[0]
    if root in BLOCKED_MODULES:
        raise ImportError(f"Module '{root}' is blocked in sandbox")
    if root in {"math", "collections", "heapq", "bisect", "itertools", "functools", "re", "string", "typing"}:
        return __import__(name, globals, locals, fromlist, level)
    raise ImportError(f"Module '{root}' is not in the sandbox allowlist")

SAFE_BUILTINS["__import__"] = safe_import

ns = {
    "__builtins__": SAFE_BUILTINS,
    "math": math,
    "collections": collections,
    "heapq": heapq,
    "bisect": bisect,
    "itertools": itertools,
    "functools": functools,
}

try:
    exec(compile(tree, "<candidate>", "exec"), ns, ns)
except Exception as e:
    print(json.dumps({"error": f"Runtime Error: {e}", "memoryMb": get_mem_mb()}))
    sys.exit(0)

fn = ns.get(fn_name)
if not callable(fn):
    print(json.dumps({
        "error": f"Function '{fn_name}' not found in Python script. Please maintain def {fn_name}(...)",
        "memoryMb": get_mem_mb()
    }))
    sys.exit(0)

if len(cases) == 0:
    dur_ms = max(1, round((time.perf_counter() - t_exec_start) * 1000, 2))
    print(json.dumps({
        "passedCount": 1,
        "totalCount": 1,
        "runtimeMs": dur_ms,
        "memoryMb": get_mem_mb(),
        "cases": [{"id": 1, "type": "Compilation & Syntax Check", "passed": True, "input": fn_name, "expected": "Valid Python function", "actual": "Loaded cleanly", "durationMs": dur_ms}]
    }))
    sys.exit(0)

results = []
passed_count = 0

for tc in cases:
    inp = tc.get("input") or {}
    expected = tc.get("expected")
    t_start = time.perf_counter()
    try:
        args = list(inp.values()) if isinstance(inp, dict) else [inp]
        actual = fn(*args)
        t_dur = max(0.01, round((time.perf_counter() - t_start) * 1000, 2))
        if isinstance(expected, list) and len(expected) > 0 and isinstance(expected[0], list) and isinstance(actual, list):
            try:
                passed = sorted([sorted(x) for x in actual]) == sorted([sorted(x) for x in expected])
            except Exception:
                passed = actual == expected
        else:
            passed = actual == expected
        if passed:
            passed_count += 1
        results.append({
            "id": tc.get("id"),
            "type": tc.get("type"),
            "passed": passed,
            "input": inp,
            "expected": expected,
            "actual": actual,
            "durationMs": t_dur
        })
    except Exception as e:
        t_dur = max(0.01, round((time.perf_counter() - t_start) * 1000, 2))
        results.append({
            "id": tc.get("id"),
            "type": tc.get("type"),
            "passed": False,
            "input": inp,
            "expected": expected,
            "actual": f"Error: {str(e)}",
            "durationMs": t_dur
        })

total_dur = max(1, round((time.perf_counter() - t_exec_start) * 1000, 2))
print(json.dumps({
    "passedCount": passed_count,
    "totalCount": len(cases),
    "runtimeMs": total_dur,
    "memoryMb": get_mem_mb(),
    "cases": results
}))
`;

/**
 * Python Judge (Executes in isolated `python -I` subprocess with AST policy guard,
 * stripped environment without secrets, temp cwd, and hard kill timeout).
 */
export async function judgePython(suite, userCode, startTime, limits) {
  let fnName = suite.functionName?.py || '';
  if (!fnName) {
    const m = /def\s+([A-Za-z_]\w*)\s*\(/.exec(userCode);
    fnName = m ? m[1] : 'solve';
  }
  const cases = Array.isArray(suite.cases) ? suite.cases : [];

  const runWithCmd = (cmd) =>
    new Promise((resolve) => {
      const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc_py_'));
      const runnerFile = path.join(runDir, 'runner.py');
      const cleanup = () => {
        try {
          fs.rmSync(runDir, { recursive: true, force: true });
        } catch {}
      };

      try {
        fs.writeFileSync(runnerFile, PYTHON_RUNNER, 'utf8');

        const proc = spawn(cmd, ['-I', runnerFile], {
          cwd: runDir,
          env: buildSafeChildEnv(),
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        });

        let stdout = '';
        let timedOut = false;

        const timer = setTimeout(() => {
          timedOut = true;
          try {
            proc.kill('SIGKILL');
          } catch {}
        }, limits.timeLimitMs);

        proc.stdout.on('data', (chunk) => {
          stdout = appendCappedOutput(stdout, chunk);
        });
        proc.stderr.resume();

        proc.on('close', (code) => {
          clearTimeout(timer);
          cleanup();

          if (timedOut) {
            resolve({
              verdict: 'TIME_LIMIT_EXCEEDED',
              status: 'Time Limit Exceeded',
              passedCount: 0,
              totalCount: cases.length || 1,
              runtimeMs: limits.timeLimitMs + 1,
              memoryMb: '16.00',
              error: `Python execution exceeded ${limits.timeLimitMs}ms time limit`,
              cases: [],
            });
            return;
          }

          // The Python wrapper reports candidate errors as JSON and exits normally.
          if (code !== 0) {
            resolve(runnerFailure(cases.length));
            return;
          }

          try {
            const parsed = JSON.parse(stdout.trim());
            if (parsed.error) {
              resolve({
                verdict: 'COMPILE_ERROR',
                status: 'Compilation / Sandbox Error',
                passedCount: 0,
                totalCount: cases.length || 1,
                runtimeMs: Date.now() - startTime,
                memoryMb: String(parsed.memoryMb ?? '14.50'),
                error: parsed.error,
                cases: [],
              });
              return;
            }

            const { totalCount, passedCount } = parsed;
            if (totalCount !== (cases.length || 1) || parsed.cases?.length !== totalCount) {
              resolve(runnerFailure(cases.length));
              return;
            }
            const verdict = passedCount === totalCount ? 'ACCEPTED' : 'WRONG_ANSWER';

            resolve({
              verdict,
              status: verdict === 'ACCEPTED' ? 'Accepted' : 'Wrong Answer',
              passedCount,
              totalCount,
              runtimeMs: parsed.runtimeMs
                ? Math.max(1, Math.round(parsed.runtimeMs))
                : Math.max(1, Date.now() - startTime),
              memoryMb: String(parsed.memoryMb ?? '15.00'),
              cases: parsed.cases || [],
            });
          } catch {
            resolve(runnerFailure(cases.length));
          }
        });

        proc.on('error', (err) => {
          clearTimeout(timer);
          cleanup();
          resolve({
            __enoent: err.code === 'ENOENT',
            ...runnerFailure(cases.length, 'RUNNER_UNAVAILABLE'),
          });
        });

        proc.stdin.on('error', () => resolve(runnerFailure(cases.length)));
        proc.stdin.end(JSON.stringify({ userCode: String(userCode || ''), fnName, cases }));
      } catch {
        cleanup();
        resolve(runnerFailure(cases.length));
      }
    });

  const py3Res = await runWithCmd('python3');
  if (py3Res.__enoent) {
    return runWithCmd('python');
  }
  return py3Res;
}
