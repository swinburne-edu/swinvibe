// SWIN VIBES editorial workflow hook (Directus 11).
//  - status transition rules for articles & issues (server-side, per role)
//  - auto slug / excerpt / published_at; reading_minutes + search_text after save
//  - guards: blocks/junctions of locked articles; friendly error when deleting an issue that still has articles
//  - publishing an issue publishes its approved articles; cron publishes scheduled items
//  - in-app notifications on review events
import { createError } from '@directus/errors';
import { ROLES, BLOCKS } from '../../scripts/lib/roles.mjs';
import { checkTransition, staffCanEditArticle, slugify, extractText, readingMinutes } from './lib.js';
import { issueReadiness } from './readiness-loader.js';
import { createRevalidator } from './revalidate.js';

const WorkflowError = createError('SV_WORKFLOW_INVALID', (e) => e.message, 400);
const WorkflowForbidden = createError('SV_WORKFLOW_FORBIDDEN', (e) => e.message, 403);

const ARTICLE_JUNCTIONS = ['articles_content', 'articles_categories', 'articles_tags', 'articles_contributors'];

export default ({ filter, action, schedule }, { services, database, getSchema, logger, env }) => {
  const { ItemsService, NotificationsService } = services;
  const roleNameCache = new Map();
  // `${collection}:${id}:${targetStatus}` -> row before a *validated* status change.
  // Keyed by target status so a later (possibly denied) request cannot overwrite it before the action runs.
  const pending = new Map();

  // ------------------------------------------------------------ helpers
  async function levelOf(accountability, db = database) {
    if (!accountability || accountability.admin) return { level: 'admin', names: [] };
    const ids = [...new Set([accountability.role, ...(accountability.roles ?? [])].filter(Boolean))];
    const missing = ids.filter((id) => !roleNameCache.has(id));
    if (missing.length) {
      for (const r of await db('directus_roles').whereIn('id', missing).select('id', 'name')) roleNameCache.set(r.id, r.name);
    }
    const names = ids.map((id) => roleNameCache.get(id)).filter(Boolean);
    const level = names.includes(ROLES.EIC) ? 'eic' : 'staff';
    return { level, names, isContributor: names.includes(ROLES.CONTRIBUTOR) && !names.includes(ROLES.EDITOR), isDesigner: names.includes(ROLES.DESIGNER) };
  }

  const nowIso = () => new Date().toISOString();

  async function rows(db, table, keys, cols) {
    if (!keys?.length) return [];
    return db(table).whereIn('id', keys).select(cols);
  }

  // ------------------------------------------------------------ articles: create
  filter('articles.items.create', async (payload, meta, { accountability, database: db }) => {
    const { level } = await levelOf(accountability, db);
    const status = payload.status ?? 'draft';
    if (level === 'staff' && !['draft', 'in_review'].includes(status)) {
      throw new WorkflowForbidden({ message: 'Bài mới chỉ được tạo ở trạng thái Nháp hoặc Chờ duyệt.' });
    }
    if (!payload.slug && payload.title) payload.slug = slugify(payload.title);
    if (!payload.excerpt && payload.deck) payload.excerpt = payload.deck;
    if (status === 'published' && !payload.published_at) payload.published_at = nowIso();
    return payload;
  });

  // ------------------------------------------------------------ articles: update
  filter('articles.items.update', async (payload, meta, { accountability, database: db }) => {
    const keys = meta.keys ?? [];
    const before = await rows(db, 'articles', keys, ['id', 'status', 'title', 'slug', 'review_note', 'published_at', 'user_created', 'issue_id']);

    if ('slug' in payload && !payload.slug) {
      const title = payload.title ?? before[0]?.title;
      if (keys.length === 1 && title) payload.slug = slugify(title);
    }

    if (payload.status) {
      const { level } = await levelOf(accountability, db);
      for (const row of before) {
        const err = checkTransition('article', row.status, payload.status, level);
        if (err) throw new WorkflowForbidden({ message: err });
        if (payload.status === 'changes_requested' && !(payload.review_note ?? row.review_note)?.trim()) {
          throw new WorkflowError({ message: 'Cần nhập "Ghi chú duyệt bài" khi yêu cầu sửa.' });
        }
      }
      if (payload.status === 'published' && !('published_at' in payload) && before.some((r) => !r.published_at)) {
        payload.published_at = nowIso();
      }
      for (const row of before) if (row.status !== payload.status) pending.set(`articles:${row.id}:${payload.status}`, row);
    }
    return payload;
  });

  async function refreshDerived(ids, schema) {
    const svc = new ItemsService('articles', { schema, knex: database });
    for (const id of ids) {
      const a = await svc.readOne(id, { fields: ['id', 'title', 'kicker', 'deck', 'hero_caption', 'excerpt', 'content.collection', 'content.item.*'] }).catch(() => null);
      if (!a) continue;
      const text = extractText(a);
      await database('articles').where({ id }).update({
        search_text: text.slice(0, 60000),
        reading_minutes: readingMinutes(text),
        ...(a.excerpt ? {} : { excerpt: (a.deck ?? '').slice(0, 300) || null }),
      });
    }
  }

  action('articles.items.create', async ({ key }, { schema }) => {
    await refreshDerived([key], schema).catch((e) => logger.warn(`[swinvibes] derive failed: ${e.message}`));
  });

  action('articles.items.update', async ({ keys, payload }, { schema, accountability }) => {
    await refreshDerived(keys, schema).catch((e) => logger.warn(`[swinvibes] derive failed: ${e.message}`));
    if (!payload.status) return;
    for (const id of keys) {
      const k = `articles:${id}:${payload.status}`;
      const before = pending.get(k);
      pending.delete(k);
      if (!before) continue;
      await notifyArticle(id, before, payload, schema, accountability).catch((e) => logger.warn(`[swinvibes] notify failed: ${e.message}`));
    }
  });

  // ------------------------------------------------------------ notifications
  async function usersWithRole(roleName) {
    return database('directus_users as u').join('directus_roles as r', 'u.role', 'r.id')
      .where('r.name', roleName).andWhere('u.status', 'active').select('u.id');
  }

  async function notifyArticle(id, before, payload, schema, accountability) {
    const title = payload.title ?? before.title;
    const sender = accountability?.user ?? null;
    let recipients = [];
    let subject = '';
    let message = '';
    if (payload.status === 'in_review') {
      recipients = (await usersWithRole(ROLES.EIC)).map((u) => u.id);
      subject = `Bài chờ duyệt: ${title}`;
      message = `Bài **${title}** vừa được gửi duyệt.`;
    } else if (['changes_requested', 'approved', 'published'].includes(payload.status) && before.user_created) {
      recipients = [before.user_created];
      const label = { changes_requested: 'cần chỉnh sửa', approved: 'đã được duyệt', published: 'đã xuất bản' }[payload.status];
      subject = `Bài ${label}: ${title}`;
      message = payload.status === 'changes_requested'
        ? `Bài **${title}** cần chỉnh sửa.\n\nGhi chú: ${payload.review_note ?? before.review_note ?? ''}`
        : `Bài **${title}** ${label}.`;
    }
    recipients = recipients.filter((r) => r && r !== sender);
    logger.debug(`[swinvibes] notify article ${id} ${before.status}→${payload.status}: ${recipients.length} recipient(s)`);
    if (!recipients.length) return;
    const svc = new NotificationsService({ schema, knex: database });
    for (const recipient of recipients) {
      await svc.createOne({ recipient, sender, subject, message, collection: 'articles', item: String(id) });
    }
  }

  // ------------------------------------------------------------ issues
  filter('issues.items.update', async (payload, meta, { accountability, database: db, schema }) => {
    const before = await rows(db, 'issues', meta.keys, ['id', 'status', 'published_at']);
    if (payload.status) {
      const { level } = await levelOf(accountability, db);
      for (const row of before) {
        const err = checkTransition('issue', row.status, payload.status, level);
        if (err) throw new WorkflowForbidden({ message: err });
        // Pre-publish checklist (spec 6.4) — enforced for people, skipped for system jobs (cron).
        if (accountability && ['ready', 'published'].includes(payload.status) && row.status !== payload.status) {
          const report = await issueReadiness({ services, database: db, schema: schema ?? (await getSchema()) }, row.id);
          if (!report.ok) {
            const list = report.errors.slice(0, 8).map((e) => `• ${e.message}`).join(' ');
            const more = report.errors.length > 8 ? ` … và ${report.errors.length - 8} lỗi khác.` : '';
            throw new WorkflowError({ message: `Số báo chưa đạt kiểm tra trước xuất bản (${report.errors.length} lỗi): ${list}${more}` });
          }
        }
      }
      if (payload.status === 'published' && !('published_at' in payload) && before.some((r) => !r.published_at)) {
        payload.published_at = nowIso();
      }
      for (const row of before) if (row.status !== payload.status) pending.set(`issues:${row.id}:${payload.status}`, row);
    }
    if ('slug' in payload && !payload.slug && payload.month_label && payload.number) {
      payload.slug = slugify(`${String(payload.number).padStart(2, '0')}-${payload.month_label}`);
    }
    return payload;
  });

  filter('issues.items.create', async (payload, meta, { accountability, database: db }) => {
    // Every person (Admin included) must go through the pre-publish checklist: new issues start in planning/in_production.
    if (accountability && payload.status && !['planning', 'in_production'].includes(payload.status)) {
      throw new WorkflowForbidden({ message: 'Số báo mới chỉ được tạo ở trạng thái Lên kế hoạch / Đang làm.' });
    }
    if (!payload.slug && payload.number && payload.month_label) {
      payload.slug = slugify(`${String(payload.number).padStart(2, '0')}-${payload.month_label}`);
    }
    return payload;
  });

  action('issues.items.update', async ({ keys, payload }, { schema }) => {
    for (const id of keys) {
      if (payload.status !== 'published') continue;
      const k = `issues:${id}:published`;
      const before = pending.get(k);
      pending.delete(k);
      if (!before) continue;
      const issue = await database('issues').where({ id }).first('published_at');
      const svc = new ItemsService('articles', { schema, knex: database });
      const toPublish = await database('articles').where({ issue_id: id, status: 'approved' }).pluck('id');
      if (toPublish.length) {
        await svc.updateMany(toPublish, { status: 'published', published_at: issue?.published_at ?? nowIso() });
        logger.info(`[swinvibes] issue ${id} published → ${toPublish.length} approved articles published`);
      }
    }
  });

  filter('issues.items.delete', async (keys, meta, { database: db }) => {
    const ids = Array.isArray(keys) ? keys : meta.keys;
    const row = await db('articles').whereIn('issue_id', ids).count({ n: '*' }).first();
    const n = Number(row?.n ?? 0);
    if (n > 0) throw new WorkflowError({ message: `Số báo còn ${n} bài. Hãy gỡ hoặc chuyển bài sang số khác trước khi xoá.` });
    return keys;
  });

  // ------------------------------------------------------------ guards for blocks & article junctions
  async function assertArticlesEditable(articleIds, accountability, db) {
    const ids = [...new Set(articleIds.filter((x) => x != null))];
    if (!ids.length) return;
    const who = await levelOf(accountability, db);
    if (who.level !== 'staff' || who.isDesigner) return; // EIC/admin unrestricted; designer limited by field permissions
    const parents = await db('articles').whereIn('id', ids).select('id', 'status', 'user_created');
    for (const a of parents) {
      if (!staffCanEditArticle(a.status, who.isContributor)) {
        throw new WorkflowForbidden({ message: `Bài #${a.id} đang ở trạng thái "${a.status}" — không thể sửa nội dung.` });
      }
      if (who.isContributor && a.user_created !== accountability.user) {
        throw new WorkflowForbidden({ message: `Bạn chỉ được sửa nội dung bài của mình (bài #${a.id}).` });
      }
    }
  }

  const blockParents = (db, collection, keys) =>
    db('articles_content').where('collection', collection).whereIn('item', keys.map(String)).pluck('articles_id');

  for (const event of ['items.update', 'items.delete']) {
    filter(event, async (input, meta, { accountability, database: db }) => {
      const collection = meta.collection;
      const keys = (event === 'items.delete' ? input : meta.keys) ?? [];
      if (BLOCKS.includes(collection)) {
        await assertArticlesEditable(await blockParents(db, collection, keys), accountability, db);
      } else if (ARTICLE_JUNCTIONS.includes(collection)) {
        const parents = await db(collection).whereIn('id', keys).pluck('articles_id');
        await assertArticlesEditable(parents, accountability, db);
        if (event === 'items.update' && input?.articles_id) await assertArticlesEditable([input.articles_id], accountability, db);
      }
      return input;
    });
  }

  filter('items.create', async (payload, meta, { accountability, database: db }) => {
    if (ARTICLE_JUNCTIONS.includes(meta.collection)) {
      const parent = typeof payload.articles_id === 'object' ? payload.articles_id?.id : payload.articles_id;
      await assertArticlesEditable([parent], accountability, db);
    }
    return payload;
  });

  // ------------------------------------------------------------ public site cache revalidation (spec 6.3)
  const revalidator = createRevalidator({ env, logger, database });
  for (const ev of ['items.update', 'items.delete']) {
    filter(ev, async (input, meta) => {
      const keys = ev === 'items.delete' ? input : meta.keys;
      await revalidator.remember(meta.collection, Array.isArray(keys) ? keys : []).catch(() => {});
      return input;
    });
  }
  action('items.create', ({ key, collection }) => revalidator.changed(collection, [key]));
  action('items.update', ({ keys, collection }) => revalidator.changed(collection, keys ?? []));
  action('items.delete', ({ keys, payload, collection }) => revalidator.changed(collection, keys ?? payload ?? []));

  // ------------------------------------------------------------ scheduled publishing (every minute)
  schedule('* * * * *', async () => {
    try {
      const schema = await getSchema();
      const now = new Date();
      const issueIds = await database('issues').where('status', 'ready').whereNotNull('published_at').andWhere('published_at', '<=', now).pluck('id');
      if (issueIds.length) {
        await new ItemsService('issues', { schema, knex: database }).updateMany(issueIds, { status: 'published' });
        logger.info(`[swinvibes] scheduled publish: issues ${issueIds.join(', ')}`);
      }
      const articleIds = await database('articles as a').leftJoin('issues as i', 'a.issue_id', 'i.id')
        .where('a.status', 'approved').whereNotNull('a.published_at').andWhere('a.published_at', '<=', now)
        .andWhere((q) => q.whereNull('a.issue_id').orWhere('i.status', 'published'))
        .pluck('a.id');
      if (articleIds.length) {
        await new ItemsService('articles', { schema, knex: database }).updateMany(articleIds, { status: 'published' });
        logger.info(`[swinvibes] scheduled publish: articles ${articleIds.join(', ')}`);
      }
    } catch (e) {
      logger.error(`[swinvibes] scheduler failed: ${e.message}`);
    }
  });
};
