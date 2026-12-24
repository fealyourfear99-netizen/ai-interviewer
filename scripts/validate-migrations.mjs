import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, '../backend/src/db/migrations');
const schemaFile = path.resolve(__dirname, '../backend/src/db/schema.postgres.sql');

const DESTRUCTIVE_PATTERNS = [
  { name: 'DROP TABLE', regex: /\bDROP\s+TABLE\b/i },
  { name: 'DROP COLUMN', regex: /\bDROP\s+COLUMN\b/i },
  { name: 'TRUNCATE', regex: /\bTRUNCATE\s+(?:TABLE\s+)?\w+/i },
  { name: 'DELETE FROM', regex: /\bDELETE\s+FROM\b/i },
  { name: 'ALTER COLUMN TYPE', regex: /\bALTER\s+COLUMN\s+\w+\s+(?:SET\s+DATA\s+)?TYPE\b/i },
];

const NON_IDEMPOTENT_PATTERNS = [
  {
    name: 'CREATE TABLE without IF NOT EXISTS',
    regex: /\bCREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS\b)/i,
  },
  {
    name: 'CREATE INDEX without IF NOT EXISTS',
    regex: /\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS\b)/i,
  },
  {
    name: 'ADD COLUMN without IF NOT EXISTS',
    regex: /\bADD\s+COLUMN\s+(?!IF\s+NOT\s+EXISTS\b)/i,
  },
];

function stripComments(sql) {
  return sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const issues = [];
const warnings = [];

for (const file of files) {
  const fullPath = path.join(migrationsDir, file);
  const raw = fs.readFileSync(fullPath, 'utf8');
  const allowDestructive = /--\s*ALLOW_DESTRUCTIVE_MIGRATION:\s*\S+/i.test(raw);
  const sql = stripComments(raw);

  for (const rule of DESTRUCTIVE_PATTERNS) {
    if (rule.regex.test(sql) && !allowDestructive) {
      issues.push(
        `[BLOCKED] ${file}: detected destructive "${rule.name}" without "-- ALLOW_DESTRUCTIVE_MIGRATION: <reason>"`,
      );
    }
  }
  for (const rule of NON_IDEMPOTENT_PATTERNS) {
    if (rule.regex.test(sql)) {
      warnings.push(`[WARN] ${file}: ${rule.name}`);
    }
  }
}

// Verify authoritative schema file exists and contains no destructive statements.
if (!fs.existsSync(schemaFile)) {
  issues.push('[BLOCKED] Missing authoritative schema file: backend/src/db/schema.postgres.sql');
} else {
  const rawSchema = fs.readFileSync(schemaFile, 'utf8');
  const cleanSchema = stripComments(rawSchema);
  for (const rule of DESTRUCTIVE_PATTERNS) {
    if (rule.regex.test(cleanSchema)) {
      issues.push(`[BLOCKED] schema.postgres.sql: contains destructive "${rule.name}"`);
    }
  }
}

console.log(
  `Validated ${files.length} migration file(s) and schema.postgres.sql: ${files.join(', ')}`,
);
for (const w of warnings) console.warn(w);

if (issues.length > 0) {
  for (const err of issues) console.error(err);
  process.exit(1);
}

console.log('✅ Migration safety validation passed (no unapproved destructive DDL found).');
