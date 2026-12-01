// Archive: all published issues, newest first.
export default cachedHandler('issues', async () =>
  cms<any[]>('/items/issues', { fields: ISSUE_CARD_FIELDS, sort: '-number', limit: -1 }));
