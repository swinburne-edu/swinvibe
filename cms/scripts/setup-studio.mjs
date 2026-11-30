// Sprint 4 — Studio configuration (idempotent): Live Preview URLs and the "Dựng số báo" module in the module bar.
// Usage: Directus running, then `npm run setup:studio`. Set PREVIEW_BASE_URL in .env to point previews at the Nuxt site later.
import { connect } from './lib/directus.mjs';

const { api, env, base } = await connect();
const previewBase = (env.PREVIEW_BASE_URL || `${base}/swinvibes/preview`).replace(/\/$/, '');

await api('PATCH', '/collections/articles', { meta: { preview_url: `${previewBase}/articles/{{id}}` } });
await api('PATCH', '/collections/issues', { meta: { preview_url: `${previewBase}/issues/{{id}}` } });

// Directus 11 default module bar, with "issue-builder" right after Content.
const defaults = [
  { type: 'module', id: 'content', enabled: true },
  { type: 'module', id: 'issue-builder', enabled: true },
  { type: 'module', id: 'visual', enabled: false },
  { type: 'module', id: 'users', enabled: true },
  { type: 'module', id: 'files', enabled: true },
  { type: 'module', id: 'insights', enabled: true },
  { type: 'module', id: 'deployments', enabled: false },
  { type: 'module', id: 'settings', enabled: true, locked: true },
];
const current = (await api('GET', '/settings?fields=module_bar')).module_bar;
let bar = Array.isArray(current) && current.length ? current : defaults;
if (!bar.some((m) => m.id === 'issue-builder')) {
  const i = bar.findIndex((m) => m.id === 'content');
  bar = [...bar.slice(0, i + 1), { type: 'module', id: 'issue-builder', enabled: true }, ...bar.slice(i + 1)];
}
bar = bar.map((m) => (m.id === 'issue-builder' ? { ...m, enabled: true } : m));
await api('PATCH', '/settings', { module_bar: bar });

console.log(`Live Preview → ${previewBase}/{articles|issues}/{{id}}; module bar: ${bar.filter((m) => m.enabled).map((m) => m.id).join(', ')}`);
