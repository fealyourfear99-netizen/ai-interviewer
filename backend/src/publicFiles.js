// Shared by Express and the Vercel static export. All other paths, including
// admin.html, belong to the server. Paths are relative to the frontend build.
export const assetDirectories = new Set(['assets', 'img', 'css', 'js', 'vendor']);
const shells = new Set([
  'index.html',
  'pricing.html',
  'blog.html',
  'careers.html',
  'interview.html',
  'results.html',
  'share.html',
  'privacy.html',
  'terms.html',
]);

export function publicFile(name) {
  const [folder, file, ...extra] = name.split('/');
  if (file === undefined) return shells.has(name) || name === 'robots.txt';
  return (
    assetDirectories.has(folder) &&
    !extra.length &&
    name !== 'js/admin.js' &&
    /^[\w.-]+\.(?:css|js|woff2?|svg|webp|png|jpe?g|mp3|mp4)$/i.test(file) &&
    !file.startsWith('.')
  );
}
