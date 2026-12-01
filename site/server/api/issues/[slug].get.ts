// One issue (by slug) with its table of contents and flipbook pages.
export default cachedHandler('issue', async (event) => {
  const slug = getRouterParam(event, 'slug') ?? '';
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) throw notFound('Không tìm thấy số báo');
  const [issue] = await cms<any[]>('/items/issues', {
    filter: { slug: { _eq: slug } }, limit: 1,
    fields: [...ISSUE_CARD_FIELDS, 'cover_topics', 'editor_note', 'pdf_file.id', 'pdf_file.filesize', 'flipbook_pages', 'seo_title', 'seo_description', 'og_image'],
  });
  if (!issue) throw notFound('Không tìm thấy số báo');
  const articles = await cms<any[]>('/items/articles', { filter: { issue_id: { _eq: issue.id } }, fields: CARD_FIELDS, sort: 'position', limit: -1 });
  return { issue, articles };
});
