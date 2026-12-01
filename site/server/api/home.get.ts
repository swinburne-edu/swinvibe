// Latest published issue + its table of contents + recent back issues.
export default cachedHandler('home', async () => {
  const issues = await cms<any[]>('/items/issues', { fields: [...ISSUE_CARD_FIELDS, 'cover_topics', 'pdf_file'], sort: '-published_at', limit: 7 });
  const latest = issues[0] ?? null;
  const articles = latest
    ? await cms<any[]>('/items/articles', { filter: { issue_id: { _eq: latest.id } }, fields: CARD_FIELDS, sort: 'position', limit: -1 })
    : [];
  return { latest, articles, previous: issues.slice(1) };
});
