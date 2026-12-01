// Full-text-ish search over published articles (Directus `search`, Site Reader permissions apply). Not cached.
export default defineEventHandler(async (event) => {
  const q = String(getQuery(event).q ?? '').trim();
  if (q.length < 2) return { q, results: [] };
  if (q.length > 100) throw createError({ statusCode: 400, statusMessage: 'Từ khoá quá dài' });
  const results = await cms<any[]>('/items/articles', {
    search: q, fields: [...CARD_FIELDS, 'issue_id.slug', 'issue_id.number', 'issue_id.month_label'], sort: '-published_at', limit: 30,
  });
  return { q, results };
});
