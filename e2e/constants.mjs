import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const E2E_PORT = Number(process.env.PORT || process.env.E2E_PORT || 3010);
export const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;
export const E2E_DB_PATH =
  process.env.SQLITE_TEST_PATH || path.join(os.tmpdir(), 'flexhire-e2e.sqlite');
export const E2E_STATE_PATH = path.join(os.tmpdir(), 'flexhire-e2e-state.json');

export function readE2EState() {
  return JSON.parse(fs.readFileSync(E2E_STATE_PATH, 'utf8'));
}

export function deterministicSecret(label) {
  return crypto.createHash('sha256').update(`flexhire-e2e-isolated-${label}`).digest('hex');
}
