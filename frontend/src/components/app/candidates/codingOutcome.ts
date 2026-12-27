export function needsCodeReview(verdict?: string) {
  return ['MANUAL_REVIEW', 'RUNNER_ERROR', 'RUNNER_UNAVAILABLE'].includes(verdict ?? '');
}

export function codingOutcome(verdict?: string, passed?: number, total?: number) {
  if (needsCodeReview(verdict)) return 'Pending review · unscored';
  const label =
    verdict === 'TIME_LIMIT_EXCEEDED'
      ? 'Time limit exceeded'
      : verdict === 'MEMORY_LIMIT_EXCEEDED'
        ? 'Memory limit exceeded'
        : verdict || 'Submitted';
  return `${label} · ${passed ?? 0}/${total ?? 0} tests credited`;
}
