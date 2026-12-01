// RSS 2.0 feed of the latest published articles.
const esc = (s = '') => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export default defineEventHandler(async (event) => {
  const site = useRuntimeConfig().public.siteUrl.replace(/\/$/, '');
  const items = await cms<any[]>('/items/articles', {
    fields: ['slug', 'title', 'deck', 'excerpt', 'published_at', 'issue_id.slug', 'issue_id.number'], sort: '-published_at', limit: 30,
  });
  const xml = items.filter((a) => a.issue_id?.slug).map((a) => {
    const link = `${site}/so/${a.issue_id.slug}/${a.slug}`;
    return `<item><title>${esc(a.title)}</title><link>${esc(link)}</link><guid isPermaLink="true">${esc(link)}</guid>`
      + `<description>${esc(a.excerpt || a.deck || '')}</description>${a.published_at ? `<pubDate>${new Date(a.published_at).toUTCString()}</pubDate>` : ''}</item>`;
  }).join('');
  setHeader(event, 'Content-Type', 'application/rss+xml; charset=utf-8');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>SWIN VIBES</title><link>${esc(site)}</link>`
    + `<description>The Swinburne Vietnam Student Magazine</description><language>en</language>${xml}</channel></rss>`;
});
