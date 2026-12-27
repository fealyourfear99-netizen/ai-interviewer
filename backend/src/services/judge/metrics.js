/**
 * Deep Equality Comparison Helper
 */
export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a == null || b == null) return a === b;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    // For 2D array of arrays like 3Sum where order inside triplets might differ
    if (a.length > 0 && Array.isArray(a[0])) {
      const normalize = (arr) => arr.map((sub) => [...sub].sort((x, y) => x - y)).sort();
      return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
    }
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  if (typeof a === 'object') {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const key of keysA) {
      if (!deepEqual(a[key], b[key])) return false;
    }
    return true;
  }

  return false;
}

export function clampLimits(limits = {}) {
  const rawTime = Number(limits.timeLimitMs ?? limits.time_limit_ms ?? 2000);
  const rawMem = Number(limits.memoryLimitMb ?? limits.memory_limit_mb ?? 256);
  return {
    timeLimitMs: Math.min(15000, Math.max(200, Number.isFinite(rawTime) ? rawTime : 2000)),
    memoryLimitMb: Math.min(1024, Math.max(16, Number.isFinite(rawMem) ? rawMem : 256)),
  };
}

export function runnerFailure(totalCount = 0, verdict = 'RUNNER_ERROR') {
  return {
    verdict,
    status: 'Manual review required',
    needsReview: true,
    passedCount: 0,
    totalCount,
    cases: [],
  };
}

export function isLimitFailure(verdict) {
  return verdict === 'TIME_LIMIT_EXCEEDED' || verdict === 'MEMORY_LIMIT_EXCEEDED';
}

const graded = new Set([
  'ACCEPTED',
  'WRONG_ANSWER',
  'COMPILE_ERROR',
  'RUNTIME_ERROR',
  'TIME_LIMIT_EXCEEDED',
  'MEMORY_LIMIT_EXCEEDED',
]);

// Apply the same policy to fresh results and previously stored submissions.
// A runner fault has no numeric grade, even if the request also exceeded the time limit.
export function finalizeJudgeMetrics(result, limits = {}) {
  const { timeLimitMs, memoryLimitMb } = clampLimits({
    timeLimitMs: limits.timeLimitMs ?? result?.timeLimitMs,
    memoryLimitMb: limits.memoryLimitMb ?? result?.memoryLimitMb,
  });
  const total = result?.totalCount;
  const passed = result?.passedCount;
  const runtimeMs = Number(result?.runtimeMs ?? 0);
  const memory = Number(result?.memoryMb ?? 0);
  const metrics = { ...result, timeLimitMs, memoryLimitMb, runtimeMs, memoryMb: memory.toFixed(2) };
  let verdict = result?.verdict;
  if (
    !graded.has(verdict) ||
    result.needsReview ||
    ['Runner Error', 'Python Engine Unavailable', 'Execution Failed'].includes(result.status) ||
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    !Number.isSafeInteger(passed) ||
    passed < 0 ||
    passed > total ||
    !Number.isFinite(runtimeMs) ||
    runtimeMs < 0 ||
    !Number.isFinite(memory) ||
    memory < 0
  ) {
    const reason = ['RUNNER_UNAVAILABLE', 'MANUAL_REVIEW'].includes(verdict)
      ? verdict
      : 'RUNNER_ERROR';
    return {
      ...metrics,
      ...runnerFailure(Number.isSafeInteger(total) && total > 0 ? total : 0, reason),
    };
  }
  // Preserve explicit execution failures. Compare unrounded measurements to the limits.
  if (verdict === 'ACCEPTED' || verdict === 'WRONG_ANSWER') {
    if (runtimeMs > timeLimitMs) verdict = 'TIME_LIMIT_EXCEEDED';
    else if (memory > memoryLimitMb) verdict = 'MEMORY_LIMIT_EXCEEDED';
    else if (
      (verdict === 'ACCEPTED') !== (passed === total) ||
      (verdict === 'ACCEPTED' && result.error)
    )
      return { ...metrics, ...runnerFailure(total) };
  }
  if (isLimitFailure(verdict)) {
    const timedOut = verdict === 'TIME_LIMIT_EXCEEDED';
    const status = timedOut ? 'Time Limit Exceeded' : 'Memory Limit Exceeded';
    return {
      ...metrics,
      verdict,
      status,
      error: result.error || status,
      matchedCount: result.matchedCount ?? passed,
      passedCount: 0,
    };
  }
  return {
    ...metrics,
    passedCount: verdict === 'ACCEPTED' || verdict === 'WRONG_ANSWER' ? passed : 0,
  };
}

export function summarizeSubmissions(submissions, limits = {}) {
  const normalized = Object.fromEntries(
    Object.entries(submissions).map(([id, entry]) => [id, finalizeJudgeMetrics(entry, limits)]),
  );
  const list = Object.values(normalized);
  const outcome =
    list.find((s) => s.needsReview) ??
    list.find((s) => isLimitFailure(s.verdict)) ??
    list.find((s) => s.verdict !== 'ACCEPTED') ??
    list.at(-1) ??
    runnerFailure();
  return {
    ...outcome,
    submissions: normalized,
    passedCount: list.reduce((n, s) => n + s.passedCount, 0),
    totalCount: list.reduce((n, s) => n + s.totalCount, 0),
  };
}
