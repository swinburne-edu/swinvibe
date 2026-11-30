// Sprint 3 — media configuration (idempotent): image presets, transform policy, root folders, "missing alt" bookmark.
// Usage: Directus running, then `npm run setup:media`.
import { connect } from './lib/directus.mjs';

const { api } = await connect();

// Only these named transforms are allowed on /assets (prevents arbitrary-resize abuse). Studio's own system presets still work.
const presets = [
  { key: 'thumb', fit: 'cover', width: 400, height: 300, quality: 75, withoutEnlargement: true, format: 'webp' },
  { key: 'card', fit: 'cover', width: 800, height: 533, quality: 80, withoutEnlargement: true, format: 'webp' },
  { key: 'content', fit: 'inside', width: 1200, height: 1200, quality: 80, withoutEnlargement: true, format: 'webp' },
  { key: 'hero', fit: 'inside', width: 1920, height: 1280, quality: 80, withoutEnlargement: true, format: 'webp' },
  { key: 'cover', fit: 'cover', width: 1240, height: 1754, quality: 82, withoutEnlargement: true, format: 'webp' },
  { key: 'og', fit: 'cover', width: 1200, height: 630, quality: 80, withoutEnlargement: false, format: 'jpg' },
];
await api('PATCH', '/settings', { storage_asset_transform: 'presets', storage_asset_presets: presets });

// Root folders
async function ensureFolder(name, parent = null) {
  const qs = `filter[name][_eq]=${encodeURIComponent(name)}&filter[parent][${parent ? '_eq' : '_null'}]=${parent ?? 'true'}`;
  return (await api('GET', `/folders?${qs}&limit=1`))[0] ?? api('POST', '/folders', { name, parent });
}
const issuesRoot = await ensureFolder('Số báo');
await ensureFolder('Thư viện chung');
await ensureFolder('Thương hiệu & logo');

// Global bookmark in File Library: images without alt text (description)
const bookmark = 'Ảnh thiếu mô tả (alt)';
const existing = await api('GET', `/presets?filter[bookmark][_eq]=${encodeURIComponent(bookmark)}&limit=1`);
const preset = {
  bookmark, collection: 'directus_files', layout: 'cards', icon: 'image_not_supported', color: '#C83447',
  filter: { _and: [{ type: { _starts_with: 'image/' } }, { _or: [{ description: { _null: true } }, { description: { _empty: true } }] }] },
  user: null, role: null,
};
if (existing.length) await api('PATCH', `/presets/${existing[0].id}`, preset);
else await api('POST', '/presets', preset);

console.log(`Media ready: ${presets.length} asset presets (transform=presets), root folder "${issuesRoot.name}", bookmark "${bookmark}".`);
