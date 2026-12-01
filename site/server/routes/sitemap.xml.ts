// XML sitemap of published issues and articles.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export default defineEventHandler(async (event) => {
  const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '');
  const [issues, articles, topics] = await Promise.all([
    cms<any[]>('/items/issues', { fields: ['slug', 'date_updated', 'published_at'], limit: -1 }),
    cms<any[]>('/items/articles', { fields: ['slug', 'date_updated', 'published_at', 'issue_id.slug'], limit: -1 }),
    cms<any[]>('/items/categories', { fields: ['slug'], limit: -1 }),
  ]);
  const url = (loc: string, lastmod?: string) => `<url><loc>${esc(site + loc)}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ''}</url>`;
  const body = [
    url('/'), url('/so'),
    ...issues.map((i) => url(`/so/${i.slug}`, i.date_updated ?? i.published_at)),
    ...issues.map((i) => url(`/so/${i.slug}/flipbook`, i.date_updated ?? i.published_at)),
    ...articles.filter((a) => a.issue_id?.slug).map((a) => url(`/so/${a.issue_id.slug}/${a.slug}`, a.date_updated ?? a.published_at)),
    ...topics.map((t) => url(`/chu-de/${t.slug}`)),
  ].join('');
  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;
});
