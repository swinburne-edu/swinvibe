export default cachedHandler('topics', async () => cms<any[]>('/items/categories', { fields: ['name', 'slug', 'description'], sort: 'sort', limit: -1 }));
