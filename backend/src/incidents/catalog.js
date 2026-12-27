// Only curated explanations may enter alerts. HTTP status alone is a symptom.
const rules = {
  microphone: [
    'Microphone unavailable',
    'high',
    'The browser could not start audio recording.',
    'Check site permission, the selected input and other apps using the microphone. Offer a typed answer.',
  ],
  speechMissing: [
    'Speech provider not configured',
    'critical',
    'No active transcription key was available for the interview.',
    'Verify the organization provider key or GEMINI_API_KEY and test a recording before retrying.',
  ],
  membership: [
    'Workspace membership check failed',
    'warning',
    'The signed-in identity did not match an active, verified and approved workspace member.',
    'Check the workspace, verified email and approval status. Sign in again after correcting any mismatch.',
  ],
  workspaceAge: [
    'Workspace age confirmation required',
    'warning',
    'Age confirmation or guardian approval is pending.',
    'Complete the age confirmation or guardian approval flow before retrying.',
  ],
  access: [
    'Access denied',
    'warning',
    'The signed-in account could not perform this action.',
    'Check the current role and organization membership. Do not raise permissions automatically.',
  ],
  conflict: [
    'Update conflict',
    'warning',
    'The record changed or an action was already completed.',
    'Check the latest saved version before submitting changes again.',
  ],
  upload: [
    'Upload too large',
    'warning',
    'The request exceeded the allowed upload size.',
    'Reduce the file size and check the upload limit.',
  ],
  server: [
    'Request failed',
    'critical',
    'The API returned a server error. The underlying cause is unconfirmed.',
    'Check the highlighted handler and deployment logs using the incident ID. Verify the affected action before resolving.',
  ],
  database: [
    'Database request failed',
    'critical',
    'The database reported a connection, capacity or locking error.',
    'Check connection pool capacity, migrations and database availability. Verify a read before resuming writes.',
  ],
  unavailable: [
    'Service unavailable',
    'critical',
    'The server could not serve this request right now.',
    'Check deployment health and provider status. Retry a read after the service recovers.',
  ],
  timeout: [
    'Request timed out',
    'high',
    'The request exceeded its time limit.',
    'Inspect upstream latency. Check whether the original request completed before replaying a write.',
  ],
  rate: [
    'Too many requests',
    'warning',
    'A request limit was reached.',
    'Wait for the limit to reset and check for repeated requests or insufficient quota.',
  ],
  voice: [
    'Interviewer audio failed',
    'high',
    'A speech provider failed to return usable audio.',
    'Check provider credentials, credits and response time. Use Test voice to confirm recovery.',
  ],
  transcription: [
    'Transcription unavailable',
    'high',
    'The interview audio could not be transcribed.',
    'Check microphone input, file format and speech service health. Preserve the candidate’s typed answer.',
  ],
  network: [
    'Connection interrupted',
    'warning',
    'The browser could not reach the service.',
    'Check connectivity and confirm the service is reachable. Check saved state before repeating any submission.',
  ],
  browser: [
    'Browser error',
    'high',
    'The browser reported a JavaScript exception or unhandled rejection.',
    'Reproduce on the same screen. Check the highlighted code and browser compatibility.',
  ],
  render: [
    'Screen failed to render',
    'critical',
    'React could not render the page.',
    'Inspect the component location and recent release. Check the page with a fresh session.',
  ],
  asset: [
    'App resource unavailable',
    'high',
    'A script or stylesheet failed to load.',
    'Check the deployment assets and CDN cache. Reload the page after saving work.',
  ],
  offline: [
    'Browser went offline',
    'warning',
    'The device lost its network connection.',
    'Reconnect and verify the latest saved state.',
  ],
};
export function describe(kind) {
  const [title, severity, reason, solution] = rules[kind] || rules.server;
  return { title, severity, reason, solution };
}
export function classify(status, route, error) {
  if (status === 413) return 'upload';
  if (status === 403) return 'access';
  if (status === 409) return 'conflict';
  if (status === 429) return 'rate';
  if (route.includes('/tts/')) return 'voice';
  if (route.endsWith('/transcribe'))
    return error?.code === 'ENOKEY' ? 'speechMissing' : 'transcription';
  if (/^(SQLITE_(BUSY|LOCKED|CANTOPEN|IOERR)|08[0-9A-Z]{3}|53300|57P03)$/.test(error?.code))
    return 'database';
  if ([408, 504].includes(status) || ['ETIMEDOUT', 'ECONNABORTED'].includes(error?.code))
    return 'timeout';
  if ([502, 503].includes(status)) return 'unavailable';
  return 'server';
}

export const runbook = Object.keys(rules).map(describe);
