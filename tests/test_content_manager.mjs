import assert from 'node:assert/strict';
import express from 'express';
import { db, initDatabase, isPostgresConfigured } from '../backend/src/db/database.js';
import { registerContentRoutes as registerAdmin } from '../backend/src/admin/routes/content.js';
import { registerContentRoutes as registerPublic } from '../backend/src/routes/content.js';
import { buildSitemapXml } from '../backend/src/services/platform/seoService.js';
if (isPostgresConfigured() || db.name !== ':memory:') throw Error('Use isolated in-memory SQLite');
initDatabase();
const app = express();
app.use(express.json());
const router = express.Router();
registerAdmin(router, {
  requireAdmin: (req, res, next) => {
    req.admin = { id: 'test', email: 'editor@example.invalid' };
    next();
  },
});
app.use('/api/admin', router);
registerPublic(app);
const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const base = 'http://127.0.0.1:' + server.address().port;
async function request(path, method = 'GET', body, status = 200) {
  const r = await fetch(base + '/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  assert.equal(r.status, status, path + ' ' + JSON.stringify(data).slice(0, 140));
  return data;
}
try {
  for (const kind of ['resources', 'pages']) {
    const route = 'admin/' + kind;
    const key = kind === 'pages' ? 'page' : 'resource';
    const item = {
      title: 'First',
      slug: 'first',
      tags: 'Team, Hiring',
      content: 'First body',
      seo_title: 'SEO title',
      seo_description: 'Description',
      noindex: 1,
      is_published: false,
    };
    const row = (await request(route, 'POST', item))[key];
    assert.equal(row.tags, item.tags);
    await request(kind + '/first', 'GET', undefined, 404);
    await request(route, 'POST', { ...item, title: 'Duplicate' }, 409);
    const live = (await request(route + '/' + row.id, 'PUT', { is_published: true }))[key];
    assert.equal(live.title, 'First');
    const data = await request(kind + '/first');
    const found = data.page || data.article;
    assert.equal(found.seo_title, item.seo_title);
    assert.equal(found.noindex, 1);
    if (kind === 'pages') {
      const html = await (await fetch(base + '/p/first')).text();
      assert.match(html, /<title>SEO title<\/title>/);
      assert.match(html, /noindex, nofollow/);
    }
    await request(route + '/' + row.id, 'PUT', { slug: 'changed', tags: 'New' });
    await request(kind + '/first', 'GET', undefined, 404);
    assert.equal((await request(route))[kind][0].tags, 'New');
    await request(route + '/' + row.id, 'DELETE');
  }
  const change = (action, title, path = '/about', status = 200) =>
    request(
      'admin/main-pages',
      'PUT',
      { path, title, summary: 'Intro', content: 'Body', action, noindex: 1 },
      status,
    );
  const live = async () => (await request('site/config')).mainPages;
  await change('publish', 'About the team');
  await change('draft', 'Private');
  assert.equal((await live())['/about'].title, 'About the team');
  assert.equal((await request('admin/pages')).mainPages.drafts['/about'].title, 'Private');
  assert.doesNotMatch(buildSitemapXml({ mainPages: await live() }), /\/about</);
  await change('publish', 'Other', '/admin', 400);
  await change('restore', '');
  assert.deepEqual(await live(), {});
  console.log('PASS CMS CRUD, published SEO, drafts, duplicates and main page restoration');
} finally {
  server.close();
  db.close();
}
