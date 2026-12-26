import fs from 'node:fs';
import path from 'node:path';

// Only application sources go into the private server artifact.
// Neither vendor code nor maps are copied to the static site.
export function extractIncidentMaps(assets, destination, append = false) {
  fs.mkdirSync(destination, { recursive: true });
  if (!append)
    for (const name of fs.readdirSync(destination))
      if (/^[\w-]+\.js\.map$/.test(name)) fs.unlinkSync(path.join(destination, name));
  let count = 0;
  for (const name of fs.readdirSync(assets).filter((file) => file.endsWith('.map'))) {
    const file = path.join(assets, name);
    if (name.endsWith('.js.map')) {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const sources = raw.sources.map((src) => {
        const absolute = path.resolve(assets, src);
        const relative = path.relative(process.cwd(), absolute).replaceAll('\\', '/');
        return relative.startsWith('frontend/src/') ? relative : 'external';
      });
      if (sources.some((s) => s !== 'external')) {
        raw.sourcesContent = sources.map((s, i) =>
          s === 'external' ? null : raw.sourcesContent?.[i] || null,
        );
        raw.sources = sources;
        delete raw.sourceRoot;
        fs.writeFileSync(path.join(destination, name), JSON.stringify(raw));
        count++;
      }
    }
    fs.unlinkSync(file);
  }
  if (!count) throw new Error('No private application source maps found');
}
