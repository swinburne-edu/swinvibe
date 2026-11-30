// SWIN VIBES custom endpoints (mounted at /swinvibes). All routes require a logged-in CMS user and
// re-check Directus permissions with the caller's accountability before touching data.
//   GET  /swinvibes/issues/:id/readiness   pre-publish checklist (spec 6.4)
//   POST /swinvibes/issues/:id/reorder     { positions: [{ id, position }] } — atomic page reorder
//   GET  /swinvibes/preview/articles/:id   Live Preview HTML (CSP: no scripts)
//   GET  /swinvibes/preview/issues/:id     issue cover + table of contents + flipbook thumbnails
//   POST /swinvibes/issues/:id/import-pdf  { mode: 'empty'|'replace', dryRun } — draft articles from the issue PDF
import { issueReadiness } from '../swinvibes-workflow/readiness-loader.js';
import { renderArticlePreview, renderIssuePreview, esc } from './preview-render.js';
import { importIssuePdf } from './pdf-import/apply.js';
import { contentFields } from '../../scripts/lib/roles.mjs';

const PREVIEW_CSP = [
  "default-src 'none'", "img-src 'self' data:", "style-src 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com', "frame-ancestors 'self'", "base-uri 'none'", "form-action 'none'",
].join('; ');

export default {
  id: 'swinvibes',
  handler: (router, { services, database, getSchema, logger, env }) => {
    const { ItemsService } = services;

    const requireUser = (req) => {
      if (!req.accountability?.user) {
        const e = new Error('Cần đăng nhập CMS.');
        e.status = 401;
        throw e;
      }
    };
    const idParam = (v) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0) {
        const e = new Error('ID không hợp lệ.');
        e.status = 400;
        throw e;
      }
      return n;
    };
    const fail = (res, e, html = false) => {
      const status = e.status ?? (e.code === 'FORBIDDEN' ? 403 : e.code === 'INVALID_PAYLOAD' ? 400 : 500);
      if (status >= 500) logger.error(`[swinvibes] api error: ${e.stack ?? e.message}`);
      const message = status >= 500 ? 'Lỗi máy chủ.' : (e.message || 'Không có quyền.');
      if (html) {
        res.status(status).set('Content-Security-Policy', PREVIEW_CSP).type('html')
          .send(`<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;padding:24px;color:#213547"><h2>${status}</h2><p>${esc(message)}</p></body>`);
      } else {
        res.status(status).json({ errors: [{ message, extensions: { code: e.code ?? 'SV_ERROR' } }] });
      }
    };

    // ---------------------------------------------------------- readiness
    router.get('/issues/:id/readiness', async (req, res) => {
      try {
        requireUser(req);
        const id = idParam(req.params.id);
        const schema = req.schema ?? (await getSchema());
        await new ItemsService('issues', { schema, accountability: req.accountability }).readOne(id, { fields: ['id'] });
        res.json({ data: await issueReadiness({ services, database, schema }, id) });
      } catch (e) { fail(res, e); }
    });

    // ---------------------------------------------------------- reorder
    router.post('/issues/:id/reorder', async (req, res) => {
      try {
        requireUser(req);
        const id = idParam(req.params.id);
        const list = req.body?.positions;
        if (!Array.isArray(list) || !list.length || list.length > 500) throw Object.assign(new Error('positions phải là mảng 1–500 phần tử.'), { status: 400 });
        const clean = list.map((p) => ({ id: idParam(p?.id), position: p?.position === null ? null : idParam(p?.position) }));
        if (new Set(clean.map((p) => p.id)).size !== clean.length) throw Object.assign(new Error('Trùng ID bài.'), { status: 400 });
        const schema = req.schema ?? (await getSchema());
        const owned = await database('articles').where({ issue_id: id }).whereIn('id', clean.map((p) => p.id)).pluck('id');
        if (owned.length !== clean.length) throw Object.assign(new Error('Có bài không thuộc số này.'), { status: 400 });
        const current = new Map((await database('articles').whereIn('id', owned).select('id', 'position')).map((r) => [r.id, r.position]));
        const changed = clean.filter((p) => current.get(p.id) !== p.position);
        if (changed.length) {
          await database.transaction(async (trx) => {
            // permission-aware: Directus checks the caller's update rights on each article (e.g. locked approved pages)
            const svc = new ItemsService('articles', { schema, accountability: req.accountability, knex: trx });
            await svc.updateBatch(changed.map((p) => ({ id: p.id, position: p.position })));
          });
        }
        res.json({ data: { updated: changed.length } });
      } catch (e) { fail(res, e); }
    });

    // ---------------------------------------------------------- import from PDF
    router.post('/issues/:id/import-pdf', async (req, res) => {
      try {
        requireUser(req);
        const id = idParam(req.params.id);
        const schema = req.schema ?? (await getSchema());
        const mode = req.body?.mode ?? 'empty';
        const dryRun = req.body?.dryRun === true;
        const data = await importIssuePdf({ services, database, schema, env, logger }, req.accountability, id, { mode, dryRun });
        res.json({ data });
      } catch (e) { fail(res, e); }
    });

    // ---------------------------------------------------------- previews
    router.get('/preview/articles/:id', async (req, res) => {
      try {
        requireUser(req);
        const id = idParam(req.params.id);
        const schema = req.schema ?? (await getSchema());
        const article = await new ItemsService('articles', { schema, accountability: req.accountability }).readOne(id, {
          fields: ['*', 'issue_id.number', 'issue_id.month_label', 'issue_id.page_count', 'hero_image.id', 'hero_image.description',
            ...contentFields(true)],
        });
        const settings = await new ItemsService('settings', { schema, knex: database }).readSingleton({ fields: ['hotline', 'official_website', 'campuses'] }).catch(() => ({}));
        res.set('Content-Security-Policy', PREVIEW_CSP).set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex')
          .type('html').send(renderArticlePreview(article, settings));
      } catch (e) { fail(res, e, true); }
    });

    router.get('/preview/issues/:id', async (req, res) => {
      try {
        requireUser(req);
        const id = idParam(req.params.id);
        const schema = req.schema ?? (await getSchema());
        const issue = await new ItemsService('issues', { schema, accountability: req.accountability }).readOne(id, {
          fields: ['id', 'number', 'title', 'tagline', 'month_label', 'cover_image', 'cover_topics', 'flipbook_pages'],
        });
        const articles = await new ItemsService('articles', { schema, accountability: req.accountability }).readByQuery({
          filter: { issue_id: { _eq: id } }, fields: ['id', 'position', 'title', 'kicker', 'section_label', 'status'], sort: ['position'], limit: -1,
        });
        res.set('Content-Security-Policy', PREVIEW_CSP).set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex')
          .type('html').send(renderIssuePreview(issue, articles));
      } catch (e) { fail(res, e, true); }
    });
  },
};
