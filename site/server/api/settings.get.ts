export default cachedHandler('settings', async () => {
  const [settings, nav] = await Promise.all([
    cms<any>('/items/settings', { fields: ['site_name', 'site_tagline', 'hotline', 'official_website', 'campuses', 'socials'] }).catch(() => ({})),
    cms<any[]>('/items/navigation', { fields: ['location', 'items'] }).catch(() => []),
  ]);
  return { settings, nav };
});
