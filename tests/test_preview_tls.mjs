import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPostgresConfig } from '../backend/src/db/postgres.js';
import pg from 'pg';
import { fileURLToPath } from 'node:url';

test('Pinned database CA cannot be overridden by URL TLS parameters', () => {
  process.env.PG_CA_FILE = fileURLToPath(import.meta.url);
  process.env.DATABASE_URL =
    'postgresql://db.example/preview?sslmode=disable&ssl=false&sslrootcert=missing&application_name=preview';
  const config = getPostgresConfig();
  const client = new pg.Client(config);
  assert.equal(client.ssl.rejectUnauthorized, true);
  assert.match(client.ssl.ca, /Pinned database CA/);
  assert.equal(client.connectionParameters.application_name, 'preview');
  process.env.PG_CA_FILE += '.absent';
  assert.throws(getPostgresConfig, { code: 'ENOENT' });
});
