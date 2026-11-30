// Sprint 4 — integration test of /swinvibes endpoints: readiness, reorder, Live Preview.
// Usage: Directus running and test users created (`npm run test:access` once), then `npm run test:builder`.
import { connect, client, login } from './lib/directus.mjs';

const { api: admin, base, env } = await connect();
if (!env.TEST_USER_PASSWORD) {
  console.error('Missing TEST_USER_PASSWORD — run `npm run test:access` first to create test users.');
  process.exit(1);
}
const tokens = {};
for (const [k, email] of Object.entries({ eic: 'sv-eic@example.com', editor: 'sv-editor@example.com', c1: 'sv-contrib1@example.com', c2: 'sv-contrib2@example.com' })) {
  tokens[k] = await login(base, email, env.TEST_USER_PASSWORD);
}
const as = Object.fromEntries(Object.entries(tokens).map(([k, t]) => [k, client(base, t)]));
as.public = client(base, null);
const raw = (path, token) => fetch(`${base}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

let pass = 0, fail = 0;
const results = [];
async function step(name, fn) {
  try { await fn(); pass++; results.push(`  ✔ ${name}`); }
  catch (e) { fail++; results.push(`  ✘ ${name}\n      ${e.message}`); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
async function denied(promise, codes = [400, 403]) {
  try { await promise; } catch (e) { if (codes.includes(e.status)) return e; throw new Error(`expected ${codes} got ${e.status}: ${e.message}`); }
  throw new Error('expected request to be denied but it succeeded');
}

const tag = Date.now().toString(36);
const issue = await admin('POST', '/items/issues', { number: 700 + Math.floor(Math.random() * 99), title: `BUILDER ${tag}`, month_label: 'TEST', status: 'in_production', page_count: 3 });
const other = await admin('POST', '/items/issues', { number: 600 + Math.floor(Math.random() * 99), title: `OTHER ${tag}`, month_label: 'TEST', status: 'in_production' });
const XSS = `<img src=x onerror=alert(1)>"'`;
const mk = (title, position, status, extra = {}) => admin('POST', '/items/articles', { issue_id: issue.id, title, position, status: 'draft', ...extra })
  .then(async (a) => { if (status !== 'draft') await admin('PATCH', `/items/articles/${a.id}`, { status }); return a; });

try {
  const a1 = await mk(`Page one ${tag}`, 1, 'draft', { kicker: 'K1', deck: 'D', section_label: 'S' });
  const a2 = await mk(`Page two ${tag}`, 2, 'draft');
  const a3 = await mk(`Locked ${tag}`, 3, 'approved');
  const own = await as.c1('POST', '/items/articles', {
    issue_id: issue.id, title: `${XSS} ${tag}`, deck: XSS,
    content: [{ collection: 'block_section', item: { subhead: XSS, body: `<p>ok</p><script>alert(1)</script><a href="javascript:alert(1)">x</a>` } }],
  });
  const stray = await admin('POST', '/items/articles', { issue_id: other.id, title: `Stray ${tag}` });

  await step('Readiness: khách bị từ chối (401); người có quyền đọc số nhận danh sách lỗi', async () => {
    const r = await raw(`/swinvibes/issues/${issue.id}/readiness`);
    ok(r.status === 401, `anon ${r.status}`);
    const rep = await as.editor('GET', `/swinvibes/issues/${issue.id}/readiness`);
    ok(!rep.ok, 'should not be ready');
    const codes = new Set(rep.errors.map((e) => e.code));
    for (const c of ['cover_missing', 'pdf_missing', 'article_not_approved', 'no_position']) ok(codes.has(c), `missing ${c}: ${[...codes]}`);
  });

  await step('Reorder: Tổng biên tập hoán đổi trang 1 ↔ 2 trong 1 giao dịch', async () => {
    const r = await as.eic('POST', `/swinvibes/issues/${issue.id}/reorder`, { positions: [{ id: a1.id, position: 2 }, { id: a2.id, position: 1 }] });
    ok(r.updated === 2, JSON.stringify(r));
    const rows = await admin('GET', `/items/articles?filter[id][_in]=${a1.id},${a2.id}&fields=id,position`);
    ok(rows.find((x) => x.id === a1.id).position === 2 && rows.find((x) => x.id === a2.id).position === 1, JSON.stringify(rows));
  });

  await step('Reorder: Biên tập viên không dời được bài đã duyệt; thay đổi bị huỷ toàn bộ (không ghi nửa chừng)', async () => {
    await denied(as.editor('POST', `/swinvibes/issues/${issue.id}/reorder`, { positions: [{ id: a2.id, position: 3 }, { id: a3.id, position: 1 }] }), [403]);
    const rows = await admin('GET', `/items/articles?filter[id][_in]=${a2.id},${a3.id}&fields=id,position`);
    ok(rows.find((x) => x.id === a2.id).position === 1 && rows.find((x) => x.id === a3.id).position === 3, `partial write: ${JSON.stringify(rows)}`);
  });

  await step('Reorder: chặn bài của số khác, ID trùng, dữ liệu sai, khách vô danh', async () => {
    await denied(as.eic('POST', `/swinvibes/issues/${issue.id}/reorder`, { positions: [{ id: stray.id, position: 1 }] }), [400]);
    await denied(as.eic('POST', `/swinvibes/issues/${issue.id}/reorder`, { positions: [{ id: a1.id, position: 1 }, { id: a1.id, position: 2 }] }), [400]);
    await denied(as.eic('POST', `/swinvibes/issues/${issue.id}/reorder`, { positions: [{ id: a1.id, position: -1 }] }), [400]);
    await denied(as.eic('POST', `/swinvibes/issues/${issue.id}/reorder`, { positions: 'x' }), [400]);
    await denied(as.public('POST', `/swinvibes/issues/${issue.id}/reorder`, { positions: [{ id: a1.id, position: 1 }] }), [401]);
  });

  await step('Preview: khách 401; cộng tác viên không xem được bài người khác (403)', async () => {
    ok((await raw(`/swinvibes/preview/articles/${a1.id}`)).status === 401, 'anon allowed');
    const r = await raw(`/swinvibes/preview/articles/${a1.id}`, tokens.c2);
    ok(r.status === 403, `c2 got ${r.status}`);
  });

  await step('Preview: HTML có CSP cấm script, noindex; nội dung XSS bị vô hiệu hoá', async () => {
    const r = await raw(`/swinvibes/preview/articles/${own.id}`, tokens.c1);
    ok(r.status === 200, `status ${r.status}`);
    const csp = r.headers.get('content-security-policy') ?? '';
    ok(csp.includes("default-src 'none'") && !csp.includes('script-src'), csp);
    ok((r.headers.get('x-robots-tag') ?? '').includes('noindex'), 'no X-Robots-Tag');
    const html = await r.text();
    ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), 'title not escaped');
    for (const bad of ['<script>alert', 'javascript:', '<img src=x']) ok(!html.includes(bad), `found ${bad}`);
    ok(html.includes('SWIN<b>VIBES</b>') && html.includes('Nháp'), 'layout/banner missing');
  });

  await step('Preview số báo: mục lục đủ bài theo quyền người xem', async () => {
    const html = await (await raw(`/swinvibes/preview/issues/${issue.id}`, tokens.eic)).text();
    ok(html.includes(`Page one ${tag}`) && html.includes(`Locked ${tag}`), 'toc incomplete');
    const c2 = await (await raw(`/swinvibes/preview/issues/${issue.id}`, tokens.c2)).text();
    ok(!c2.includes(`Page one ${tag}`), 'contributor sees others articles in toc');
  });

  await step('Live Preview URL và module "Dựng số báo" đã cấu hình', async () => {
    const col = await admin('GET', '/collections/articles');
    ok(col.meta.preview_url?.includes('/swinvibes/preview/articles/{{id}}'), col.meta.preview_url);
    const s = await admin('GET', '/settings?fields=module_bar');
    ok(s.module_bar.some((m) => m.id === 'issue-builder' && m.enabled), 'module not enabled');
    const ext = await admin('GET', '/extensions');
    ok(ext.some((e) => e.schema?.type === 'module' && e.meta?.enabled && /issue-builder/.test(e.schema?.name ?? '')), `extensions: ${ext.map((e) => e.schema?.name).join(', ')}`);
  });
} finally {
  for (const iss of [issue, other]) {
    const ids = (await admin('GET', `/items/articles?filter[issue_id][_eq]=${iss.id}&fields=id&limit=-1`)).map((a) => a.id);
    if (ids.length) await admin('DELETE', '/items/articles', ids);
    const fb = await admin('GET', `/items/issues/${iss.id}?fields=folder`).catch(() => null);
    await admin('DELETE', `/items/issues/${iss.id}`).catch(() => {});
    if (fb?.folder) {
      for (const f of await admin('GET', `/folders?filter[parent][_eq]=${fb.folder}&fields=id`).catch(() => [])) await admin('DELETE', `/folders/${f.id}`).catch(() => {});
      await admin('DELETE', `/folders/${fb.folder}`).catch(() => {});
    }
  }
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
