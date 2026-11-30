// Loads the data snapshot used by checkIssueReadiness (system access — callers must authorise first).
import { checkIssueReadiness } from './readiness.js';
import { contentFields } from '../../scripts/lib/roles.mjs';

const ARTICLE_FIELDS = [
  'id', 'position', 'title', 'slug', 'status', 'layout', 'kicker', 'deck', 'section_label', 'hero_image',
  ...contentFields(),
];

export async function loadReadinessSnapshot({ services, database, schema }, issueId) {
  const issue = await database('issues').where({ id: issueId })
    .first('id', 'title', 'page_count', 'cover_image', 'pdf_file', 'flipbook_status', 'status');
  if (!issue) return { issue: null, articles: [], files: {} };
  const articles = await new services.ItemsService('articles', { schema, knex: database }).readByQuery({
    filter: { issue_id: { _eq: issueId } }, fields: ARTICLE_FIELDS, limit: -1, sort: ['position'],
  });
  const ids = new Set([issue.cover_image]);
  for (const a of articles) {
    if (a.hero_image) ids.add(a.hero_image);
    for (const row of a.content ?? []) {
      const it = row.item ?? {};
      if (it.file) ids.add(it.file);
      for (const g of it.images ?? []) if (g?.directus_files_id) ids.add(g.directus_files_id);
    }
  }
  const fileIds = [...ids].filter(Boolean);
  const rows = fileIds.length ? await database('directus_files').whereIn('id', fileIds).select('id', 'description', 'type') : [];
  return { issue, articles, files: Object.fromEntries(rows.map((r) => [r.id, r])) };
}

export async function issueReadiness(ctx, issueId) {
  return checkIssueReadiness(await loadReadinessSnapshot(ctx, issueId));
}
