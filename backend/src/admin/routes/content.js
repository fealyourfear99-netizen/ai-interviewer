import { loadMainPages, saveMainPage } from '../../services/platform/mainPages.js';
import { isPostgresConfigured } from '../../db/database.js';
import crypto from 'crypto';
import { adminStore } from '../../db/adminStore.js';
import { logActivity } from '../../services/platform/activityService.js';
import { refreshSettings } from '../../services/platform/platformConfigService.js';
import { recordServerEvent } from '../../services/platform/serverMonitorService.js';
import { isSafeHttpOrRelativeUrl } from '../../services/security/htmlSanitizer.js';

export function registerContentRoutes(adminRouter, { requireAdmin }) {
  let seoColumnsReady = false;
  async function ensureCmsSeoColumns() {
    if (seoColumnsReady) return;
    const alters = [
      "ALTER TABLE site_pages ADD COLUMN tags TEXT DEFAULT ''",
      "ALTER TABLE site_pages ADD COLUMN seo_title TEXT DEFAULT ''",
      "ALTER TABLE site_pages ADD COLUMN seo_description TEXT DEFAULT ''",
      'ALTER TABLE site_pages ADD COLUMN noindex INTEGER DEFAULT 0',
      "ALTER TABLE resources ADD COLUMN seo_title TEXT DEFAULT ''",
      "ALTER TABLE resources ADD COLUMN seo_description TEXT DEFAULT ''",
      'ALTER TABLE resources ADD COLUMN noindex INTEGER DEFAULT 0',
    ];
    for (const sql of alters) {
      try {
        await adminStore.run(
          isPostgresConfigured() ? sql.replace('ADD COLUMN', 'ADD COLUMN IF NOT EXISTS') : sql,
        );
      } catch (error) {
        if (!/duplicate column name/i.test(error.message)) throw error;
      }
    }
    seoColumnsReady = true;
  }

  // ─── Custom Website Pages & Navigation Links CRUD ────────────────────────────
  function normalizeSlug(raw) {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
  }

  adminRouter.get('/pages', requireAdmin, async (req, res) => {
    try {
      const pages = await adminStore.all(
        'SELECT * FROM site_pages ORDER BY sort_order ASC, created_at DESC',
      );
      res
        .set('Cache-Control', 'no-store')
        .json({ success: true, pages, mainPages: await loadMainPages() });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.put('/main-pages', requireAdmin, async (req, res) => {
    const path = req.body?.path;
    try {
      if (!(await saveMainPage(path, req.body)))
        return res.status(400).json({ error: 'Check the page, title and field lengths.' });
      await refreshSettings();
      await logActivity({
        action: 'MAIN_PAGE_SAVED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        details: { path, action: req.body.action },
      });
      res.json({ success: true });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({ error: 'Could not save the main page.' });
    }
  });

  adminRouter.post('/pages', requireAdmin, async (req, res) => {
    try {
      await ensureCmsSeoColumns();
      const title = String(req.body?.title || '').trim();
      const slug = normalizeSlug(req.body?.slug || title);
      const content = String(req.body?.content || '');
      const linkUrl = String(req.body?.link_url ?? req.body?.linkUrl ?? '').trim();
      const seoTitle = String(req.body?.seo_title ?? req.body?.seoTitle ?? '')
        .trim()
        .slice(0, 120);
      const seoDescription = String(req.body?.seo_description ?? req.body?.seoDescription ?? '')
        .trim()
        .slice(0, 320);
      const noindex = req.body?.noindex === true || req.body?.noindex === 1 ? 1 : 0;
      const placement = ['header', 'footer', 'both', 'hidden'].includes(req.body?.placement)
        ? req.body.placement
        : 'header';
      const isPublished =
        req.body?.is_published === false ||
        req.body?.is_published === 0 ||
        req.body?.isPublished === false
          ? 0
          : 1;
      const sortOrder = parseInt(req.body?.sort_order ?? req.body?.sortOrder ?? 0, 10) || 0;

      if (!title || !slug) {
        return res.status(400).json({ error: 'Page title and valid slug are required.' });
      }
      if (linkUrl && !isSafeHttpOrRelativeUrl(linkUrl, { allowMailto: true, allowHash: false })) {
        return res.status(400).json({
          error: 'External/custom link must start with /, http://, https://, or mailto:.',
        });
      }

      const id = 'pg_' + crypto.randomUUID().slice(0, 12);
      const inserted = await adminStore.run(
        `
      INSERT INTO site_pages (id, slug, title, content, link_url, placement, is_published, sort_order, tags, seo_title, seo_description, noindex, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT(slug) DO NOTHING
    `,
        id,
        slug,
        title,
        content,
        linkUrl,
        placement,
        isPublished,
        sortOrder,
        String(req.body?.tags ?? '').trim(),
        seoTitle,
        seoDescription,
        noindex,
      );

      if (!inserted.changes)
        return res.status(409).json({
          error: 'That slug already exists. Choose a different slug or edit the existing item.',
        });
      const saved = await adminStore.get('SELECT * FROM site_pages WHERE slug = ?', slug);
      await refreshSettings();
      await logActivity({
        action: 'SITE_PAGE_SAVED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        details: { slug, title, placement, isPublished },
      });
      res.json({ success: true, page: saved });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.put('/pages/:id', requireAdmin, async (req, res) => {
    try {
      await ensureCmsSeoColumns();
      const existing = await adminStore.get('SELECT * FROM site_pages WHERE id = ?', req.params.id);
      if (!existing) return res.status(404).json({ error: 'Page not found' });

      const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
      const slug = req.body?.slug !== undefined ? normalizeSlug(req.body.slug) : existing.slug;
      const content = req.body?.content !== undefined ? String(req.body.content) : existing.content;
      const linkUrl =
        (req.body?.link_url ?? req.body?.linkUrl) !== undefined
          ? String(req.body.link_url ?? req.body.linkUrl).trim()
          : existing.link_url;
      const seoTitle =
        (req.body?.seo_title ?? req.body?.seoTitle) !== undefined
          ? String(req.body.seo_title ?? req.body.seoTitle)
              .trim()
              .slice(0, 120)
          : existing.seo_title || '';
      const seoDescription =
        (req.body?.seo_description ?? req.body?.seoDescription) !== undefined
          ? String(req.body.seo_description ?? req.body.seoDescription)
              .trim()
              .slice(0, 320)
          : existing.seo_description || '';
      const noindex =
        req.body?.noindex !== undefined
          ? req.body.noindex === true || req.body.noindex === 1
            ? 1
            : 0
          : Number(existing.noindex) === 1
            ? 1
            : 0;
      const placement = ['header', 'footer', 'both', 'hidden'].includes(req.body?.placement)
        ? req.body.placement
        : existing.placement;
      const isPublished =
        req.body?.is_published !== undefined
          ? req.body.is_published
            ? 1
            : 0
          : req.body?.isPublished !== undefined
            ? req.body.isPublished
              ? 1
              : 0
            : existing.is_published;
      const sortOrder =
        (req.body?.sort_order ?? req.body?.sortOrder) !== undefined
          ? parseInt(req.body.sort_order ?? req.body.sortOrder, 10) || 0
          : existing.sort_order;

      if (!title || !slug)
        return res.status(400).json({ error: 'Title and slug cannot be empty.' });
      if (linkUrl && !isSafeHttpOrRelativeUrl(linkUrl, { allowMailto: true, allowHash: false })) {
        return res
          .status(400)
          .json({ error: 'Link URL must start with /, http://, https://, or mailto:.' });
      }
      const slugConflict = await adminStore.get(
        'SELECT id FROM site_pages WHERE slug = ? AND id != ?',
        slug,
        existing.id,
      );
      if (slugConflict) {
        return res.status(409).json({ error: `Slug "${slug}" is already used by another page.` });
      }

      await adminStore.run(
        `
      UPDATE site_pages
      SET slug = ?, title = ?, content = ?, link_url = ?, placement = ?, is_published = ?, sort_order = ?, tags = ?, seo_title = ?, seo_description = ?, noindex = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
        slug,
        title,
        content,
        linkUrl,
        placement,
        isPublished,
        sortOrder,
        String(req.body?.tags ?? existing.tags ?? '').trim(),
        seoTitle,
        seoDescription,
        noindex,
        existing.id,
      );

      await refreshSettings();
      const updated = await adminStore.get('SELECT * FROM site_pages WHERE id = ?', existing.id);
      res.json({ success: true, page: updated });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.delete('/pages/:id', requireAdmin, async (req, res) => {
    try {
      const info = await adminStore.run('DELETE FROM site_pages WHERE id = ?', req.params.id);
      if (!info.changes) return res.status(404).json({ error: 'Page not found' });
      await refreshSettings();
      res.json({ success: true });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  // ─── Editorial Blog & Resources CMS ──────────────────────────────────────────
  adminRouter.get('/resources', requireAdmin, async (req, res) => {
    try {
      const q = String(req.query?.q || '')
        .trim()
        .toLowerCase();
      const cat = String(req.query?.category || '').trim();
      const status = String(req.query?.status || '').trim();

      let sql = 'SELECT * FROM resources WHERE 1=1';
      const params = [];

      if (q) {
        sql += ' AND (LOWER(title) LIKE ? OR LOWER(summary) LIKE ? OR LOWER(tags) LIKE ?)';
        params.push(`%${q}%`, `%${q}%`, `%${q}%`);
      }
      if (cat && cat !== 'all') {
        sql += ' AND category = ?';
        params.push(cat);
      }
      if (status === 'published') {
        sql += ' AND is_published = 1';
      } else if (status === 'draft') {
        sql += ' AND is_published = 0';
      }

      sql += ' ORDER BY sort_order ASC, created_at DESC';
      const resources = await adminStore.all(sql, ...params);
      res.json({ success: true, resources });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.post('/resources', requireAdmin, async (req, res) => {
    try {
      await ensureCmsSeoColumns();
      const title = String(req.body?.title || '').trim();
      const slug = normalizeSlug(req.body?.slug || title);
      const summary = String(req.body?.summary || '').trim();
      const content = String(req.body?.content || '');
      const category = String(req.body?.category || 'Guides').trim();
      const seoTitle = String(req.body?.seo_title ?? req.body?.seoTitle ?? '')
        .trim()
        .slice(0, 120);
      const seoDescription = String(req.body?.seo_description ?? req.body?.seoDescription ?? '')
        .trim()
        .slice(0, 320);
      const noindex = req.body?.noindex === true || req.body?.noindex === 1 ? 1 : 0;
      const authorName = String(
        req.body?.author_name || req.body?.authorName || 'FlexHire Team',
      ).trim();
      const authorRole = String(
        req.body?.author_role || req.body?.authorRole || 'Technical Recruitment',
      ).trim();
      const readTime = String(req.body?.read_time || req.body?.readTime || '5 min read').trim();
      const coverImage = String(req.body?.cover_image || req.body?.coverImage || '').trim();
      const tags = String(req.body?.tags || '').trim();
      const isPublished =
        req.body?.is_published === false ||
        req.body?.is_published === 0 ||
        req.body?.isPublished === false
          ? 0
          : 1;
      const sortOrder = parseInt(req.body?.sort_order ?? req.body?.sortOrder ?? 0, 10) || 0;

      if (!title || !slug) {
        return res.status(400).json({ error: 'Article title and valid slug are required.' });
      }
      if (
        coverImage &&
        !isSafeHttpOrRelativeUrl(coverImage, { allowMailto: false, allowHash: false })
      ) {
        return res
          .status(400)
          .json({ error: 'Cover image URL must start with https://, http://, or /.' });
      }

      const id = 'res_' + crypto.randomUUID().slice(0, 12);
      const inserted = await adminStore.run(
        `
      INSERT INTO resources (
        id, slug, title, summary, content, category, author_name, author_role,
        read_time, cover_image, tags, is_published, views_count, sort_order, seo_title, seo_description, noindex, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT(slug) DO NOTHING
    `,
        id,
        slug,
        title,
        summary,
        content,
        category,
        authorName,
        authorRole,
        readTime,
        coverImage,
        tags,
        isPublished,
        sortOrder,
        seoTitle,
        seoDescription,
        noindex,
      );

      if (!inserted.changes)
        return res.status(409).json({
          error: 'That slug already exists. Choose a different slug or edit the existing item.',
        });
      const saved = await adminStore.get('SELECT * FROM resources WHERE slug = ?', slug);
      await logActivity({
        action: 'RESOURCE_ARTICLE_SAVED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        details: { slug, title, category, isPublished },
      });
      res.json({ success: true, resource: saved });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.get('/resources/:id', requireAdmin, async (req, res) => {
    try {
      const resource = await adminStore.get('SELECT * FROM resources WHERE id = ?', req.params.id);
      if (!resource) return res.status(404).json({ error: 'Resource not found' });
      res.json({ success: true, resource });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.put('/resources/:id', requireAdmin, async (req, res) => {
    try {
      await ensureCmsSeoColumns();
      const existing = await adminStore.get('SELECT * FROM resources WHERE id = ?', req.params.id);
      if (!existing) return res.status(404).json({ error: 'Resource not found' });

      const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
      const slug = req.body?.slug !== undefined ? normalizeSlug(req.body.slug) : existing.slug;
      const summary =
        req.body?.summary !== undefined ? String(req.body.summary).trim() : existing.summary;
      const content = req.body?.content !== undefined ? String(req.body.content) : existing.content;
      const category =
        req.body?.category !== undefined ? String(req.body.category).trim() : existing.category;
      const seoTitle =
        (req.body?.seo_title ?? req.body?.seoTitle) !== undefined
          ? String(req.body.seo_title ?? req.body.seoTitle)
              .trim()
              .slice(0, 120)
          : existing.seo_title || '';
      const seoDescription =
        (req.body?.seo_description ?? req.body?.seoDescription) !== undefined
          ? String(req.body.seo_description ?? req.body.seoDescription)
              .trim()
              .slice(0, 320)
          : existing.seo_description || '';
      const noindex =
        req.body?.noindex !== undefined
          ? req.body.noindex === true || req.body.noindex === 1
            ? 1
            : 0
          : Number(existing.noindex) === 1
            ? 1
            : 0;
      const authorName =
        (req.body?.author_name ?? req.body?.authorName) !== undefined
          ? String(req.body.author_name ?? req.body.authorName).trim()
          : existing.author_name;
      const authorRole =
        (req.body?.author_role ?? req.body?.authorRole) !== undefined
          ? String(req.body.author_role ?? req.body.authorRole).trim()
          : existing.author_role;
      const readTime =
        (req.body?.read_time ?? req.body?.readTime) !== undefined
          ? String(req.body.read_time ?? req.body.readTime).trim()
          : existing.read_time;
      const coverImage =
        (req.body?.cover_image ?? req.body?.coverImage) !== undefined
          ? String(req.body.cover_image ?? req.body.coverImage).trim()
          : existing.cover_image;
      const tags = req.body?.tags !== undefined ? String(req.body.tags).trim() : existing.tags;
      const isPublished =
        req.body?.is_published !== undefined
          ? req.body.is_published
            ? 1
            : 0
          : req.body?.isPublished !== undefined
            ? req.body.isPublished
              ? 1
              : 0
            : existing.is_published;
      const sortOrder =
        (req.body?.sort_order ?? req.body?.sortOrder) !== undefined
          ? parseInt(req.body.sort_order ?? req.body.sortOrder, 10) || 0
          : existing.sort_order;

      if (!title || !slug)
        return res.status(400).json({ error: 'Title and slug cannot be empty.' });
      if (
        coverImage &&
        !isSafeHttpOrRelativeUrl(coverImage, { allowMailto: false, allowHash: false })
      ) {
        return res
          .status(400)
          .json({ error: 'Cover image URL must start with https://, http://, or /.' });
      }
      const slugConflict = await adminStore.get(
        'SELECT id FROM resources WHERE slug = ? AND id != ?',
        slug,
        existing.id,
      );
      if (slugConflict) {
        return res
          .status(409)
          .json({ error: `Slug "${slug}" is already used by another article.` });
      }

      await adminStore.run(
        `
      UPDATE resources
      SET slug = ?, title = ?, summary = ?, content = ?, category = ?, author_name = ?, author_role = ?,
          read_time = ?, cover_image = ?, tags = ?, is_published = ?, sort_order = ?, seo_title = ?, seo_description = ?, noindex = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
        slug,
        title,
        summary,
        content,
        category,
        authorName,
        authorRole,
        readTime,
        coverImage,
        tags,
        isPublished,
        sortOrder,
        seoTitle,
        seoDescription,
        noindex,
        existing.id,
      );

      const updated = await adminStore.get('SELECT * FROM resources WHERE id = ?', existing.id);
      await logActivity({
        action: 'RESOURCE_ARTICLE_UPDATED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        details: { slug, title, category, isPublished },
      });
      res.json({ success: true, resource: updated });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });

  adminRouter.delete('/resources/:id', requireAdmin, async (req, res) => {
    try {
      const existing = await adminStore.get('SELECT * FROM resources WHERE id = ?', req.params.id);
      if (!existing) return res.status(404).json({ error: 'Resource not found' });

      await adminStore.run('DELETE FROM resources WHERE id = ?', req.params.id);
      await logActivity({
        action: 'RESOURCE_ARTICLE_DELETED',
        actorType: 'admin',
        actorId: req.admin.id,
        actorEmail: req.admin.email,
        actorName: req.admin.full_name,
        details: { id: req.params.id, title: existing.title, slug: existing.slug },
      });
      res.json({ success: true });
    } catch (err) {
      recordServerEvent({ level: 'error', source: 'admin', message: err.message });
      res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Admin operation failed.' : err.message,
      });
    }
  });
}
