import fs from 'node:fs';
import { buildPractice } from './build-practice.mjs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { validateJwtSecret, validateVaultSecret } from '../backend/src/keys/secrets.js';
// Stop an invalid deployment before it replaces a working release.
if (process.env.VERCEL === '1') {
  validateJwtSecret();
  validateVaultSecret();
}
const root = process.cwd();
execFileSync(process.execPath, [path.join(root, 'scripts', 'build-frontend.mjs')], {
  cwd: root,
  stdio: 'inherit',
});

const srcDir = path.join(root, 'frontend', 'public');
const outDir = path.join(root, 'public');

if (!fs.existsSync(srcDir)) {
  throw new Error(`Missing frontend static directory: ${srcDir}`);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(srcDir, outDir, {
  recursive: true,
  filter(file) {
    const name = path.basename(file);
    if (
      fs.lstatSync(file).isSymbolicLink() ||
      /^\.|(?:^|\.)(?:sql|key|pem|sqlite\d*|db|env|bak|p12|pfx|dump|map|log)(?:\.|$)/i.test(name)
    ) {
      throw new Error('Unexpected private file in public build: ' + name);
    }
    return true;
  },
});
if (process.env.VERCEL === '1') {
  const runtime = path.join(root, 'flexhire-ai-engine', 'runtime');
  execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: runtime,
    stdio: 'inherit',
  });
  buildPractice(outDir);
  const target = path.join(outDir, 'studio-runtime');
  fs.mkdirSync(target, { recursive: true });
  for (const name of [
    'pyodide.js',
    'pyodide.asm.js',
    'pyodide.asm.wasm',
    'pyodide-lock.json',
    'python_stdlib.zip',
  ])
    fs.copyFileSync(path.join(runtime, 'node_modules', 'pyodide', name), path.join(target, name));
}
console.log(`Copied static frontend assets from ${srcDir} to ${outDir}`);
