import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const errors = [];

// 1. Ensure .gitignore protects local environment and key files.
const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
for (const entry of ['.env', '.env.*', '!.env.example', '*.key', '*.pem']) {
  if (!gitignore.split(/\r?\n/).some((line) => line.trim() === entry)) {
    errors.push(`.gitignore is missing required protection rule: ${entry}`);
  }
}

// 2. Ensure no sensitive local files are tracked in git.
const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
  .split(/\r?\n/)
  .filter(Boolean);

const forbiddenFileRe =
  /(^|\/)\.env(\.(?!example$).+)?$|\.(pem|key|p12|pfx|sqlite\d*|db|dump|bak)$/i;
for (const file of tracked) {
  if (forbiddenFileRe.test(file)) {
    errors.push(`Forbidden sensitive file tracked in git: ${file}`);
  }
}

// 3. Ensure no VITE_ variable exposes a private secret name in frontend code.
const viteSecretRe =
  /\bVITE_[A-Z0-9_]*(?:SECRET|PRIVATE|SERVICE_ROLE|MASTER_KEY|PASSWORD|WEBHOOK_SECRET)\b/g;
const frontendFiles = tracked.filter(
  (f) => f.startsWith('frontend/src/') && /\.(js|jsx|ts|tsx|mjs|cjs|html)$/.test(f),
);
for (const file of frontendFiles) {
  const lines = fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    const matches = line.match(viteSecretRe);
    if (matches) {
      errors.push(`Potential secret exposed via VITE_ variable in ${file}:${idx + 1}`);
    }
  });
}

// 4. Scan tracked source/config files for high-confidence credential patterns.
// Never log the matched secret text — only file path, line number, and rule name.
const secretRules = [
  { name: 'GitHub classic PAT', re: /\bghp_[A-Za-z0-9]{36}\b/ },
  { name: 'GitHub fine-grained PAT', re: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  { name: 'Stripe live secret key', re: /\bsk_live_[A-Za-z0-9]{20,}\b/ },
  { name: 'AWS access key ID', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Private key block', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
];

const scanFiles = tracked.filter(
  (f) =>
    !f.startsWith('frontend/public/assets/') &&
    f !== 'scripts/security-check.mjs' &&
    /\.(js|jsx|ts|tsx|mjs|cjs|json|yml|yaml|md|env|example|html|sql|sh)$/.test(f),
);

for (const file of scanFiles) {
  const fullPath = path.join(root, file);
  if (!fs.existsSync(fullPath)) continue;
  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const rule of secretRules) {
      if (rule.re.test(line)) {
        errors.push(`Matched ${rule.name} pattern in ${file}:${idx + 1} (value redacted)`);
      }
    }
  });
}

if (errors.length > 0) {
  console.error('❌ Security guard check failed:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(
  `✅ Security guard passed (${tracked.length} tracked files checked, ${scanFiles.length} scanned for credential patterns).`,
);
