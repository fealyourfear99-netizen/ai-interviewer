import fs from 'node:fs';
import path from 'node:path';

// Build a standalone practice bundle from the same controls as the interview room.
export function buildPractice(destination, { offline = false } = {}) {
  const root = path.join(import.meta.dirname, '..');
  const studio = path.join(root, 'flexhire-ai-engine/static');
  const runtime = path.join(root, 'flexhire-ai-engine/runtime/node_modules');
  const practice = path.join(root, 'frontend/practice');
  const dir = path.join(destination, 'practice');
  fs.mkdirSync(dir, { recursive: true });
  const read = (base, name) => fs.readFileSync(path.join(base, name), 'utf8');
  const write = (file, content) => fs.writeFileSync(path.join(dir, file), content);
  const copy = (base, file) => fs.copyFileSync(path.join(base, file), path.join(dir, file));
  for (const name of ['gallery', 'practice', 'helpers', 'author', 'audio', 'examples', 'exercises'])
    copy(practice, name + '.js');
  copy(practice, 'practice.css');
  copy(practice, 'gallery.css');
  for (const name of ['interviewExamples', 'icons', 'workbench', 'reviewDesk', 'lab', 'workspaces'])
    copy(studio, name + '.js');
  for (const name of ['formats', 'candidate', 'reviewDesk', 'room', 'workbench'])
    copy(studio, name + '.css');
  for (const name of [
    '400.woff2',
    '500.woff2',
    '600.woff2',
    '700.woff2',
    'Geist-LICENSE.txt',
    'Lucide-LICENSE.txt',
  ])
    copy(studio, name);
  const css = read(studio, 'studio.css').replace(/url\('\/(\d+.woff2)'\)/g, "url('./$1')");
  write('studio.css', css);
  write('fonts.css', css.split(':root')[0]);
  const sql = path.join(runtime, 'sql.js');
  write('SQLite-LICENSE.txt', read(sql, 'LICENSE'));
  // The runners live in opaque-origin frames. Only the worker receives user code.
  function runner(name, script) {
    const csp =
      "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";
    write(
      name + '.html',
      `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><script>if(self.origin!=='null'||window===parent)throw Error('Sandbox required');
${script.replace(/<\/script/gi, '<\\/script')}</script>`,
    );
  }
  const engine = read(practice, 'runner.js');
  runner('javascript', engine);
  runner('sql', 'const sqlSource=' + JSON.stringify(read(sql, 'dist/sql-asm.js')) + ';\n' + engine);
  runner('kernel', read(studio, 'kernel.js'));
  if (offline) {
    const assets = {};
    for (const file of [
      'pyodide.js',
      'pyodide.asm.js',
      'pyodide.asm.wasm',
      'pyodide-lock.json',
      'python_stdlib.zip',
    ]) {
      assets[file] = fs.readFileSync(path.join(runtime, 'pyodide', file)).toString('base64');
    }
    write('python-offline.js', 'window.pythonFiles=' + JSON.stringify(assets));
  }
  fs.copyFileSync(
    path.join(practice, 'flexhire-templates.html'),
    path.join(destination, 'flexhire-templates.html'),
  );
}
