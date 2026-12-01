// One article with sanitized blocks, plus previous/next pages in the same issue.
export default cachedHandler('article', async (event) => {
  const issueSlug = getRouterParam(event, 'issue') ?? '';
  const slug = getRouterParam(event, 'slug') ?? '';
  if (!/^[a-z0-9-]{1,120}$/.test(issueSlug) || !/^[a-z0-9-]{1,160}$/.test(slug)) throw notFound();
  const [article] = await cms<any[]>('/items/articles', {
    filter: { _and: [{ slug: { _eq: slug } }, { issue_id: { slug: { _eq: issueSlug } } }] }, limit: 1,
    fields: ['*', 'hero_image.id', 'hero_image.description', 'hero_image.width', 'hero_image.height',
      'issue_id.id', 'issue_id.number', 'issue_id.slug', 'issue_id.month_label', 'issue_id.page_count', 'issue_id.title',
      'categories.categories_id.name', 'categories.categories_id.slug', 'authors.contributors_id.name', 'authors.contributors_id.role_title',
      'og_image', ...CONTENT_FIELDS],
  });
  if (!article) throw notFound('Không tìm thấy bài viết');
  const siblings = await cms<any[]>('/items/articles', {
    filter: { issue_id: { _eq: article.issue_id.id } }, fields: ['position', 'slug', 'title', 'kicker'], sort: 'position', limit: -1,
  });
  const i = siblings.findIndex((s) => s.slug === article.slug);
  const { search_text, ...rest } = article;
  return { ...rest, content: sanitizeBlocks(article.content), prev: siblings[i - 1] ?? null, next: siblings[i + 1] ?? null };
});
