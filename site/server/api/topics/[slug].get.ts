// Articles of one topic across all published issues.
export default cachedHandler('topic', async (event) => {
  const slug = getRouterParam(event, 'slug') ?? '';
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) throw notFound('Không tìm thấy chủ đề');
  const [topic] = await cms<any[]>('/items/categories', { filter: { slug: { _eq: slug } }, fields: ['name', 'slug', 'description'], limit: 1 });
  if (!topic) throw notFound('Không tìm thấy chủ đề');
  const articles = await cms<any[]>('/items/articles', {
    filter: { categories: { categories_id: { slug: { _eq: slug } } } },
    fields: [...CARD_FIELDS, 'issue_id.slug', 'issue_id.number', 'issue_id.month_label'], sort: '-published_at', limit: 60,
  });
  return { topic, articles };
});
