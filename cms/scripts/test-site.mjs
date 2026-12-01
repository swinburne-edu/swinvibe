// Sprint 6 — end-to-end: CMS → public Nuxt site (SSR, cache, revalidate webhook, SEO routes, isolation).
// Usage: Directus on :8055 and the built site on :3000 (`cd site && npm run build && npm start`), test users created.
//   npm run test:site
import sharp from 'sharp';
import mysql from 'mysql2/promise';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { connect, client, login } from './lib/directus.mjs';
import { makePdf } from '../tests/fixtures/make-pdf.mjs';

const SITE = process.env.SITE_URL || 'http://localhost:3000';
const { api: admin, base, env, root } = await connect();
const eic = client(base, await login(base, 'sv-eic@example.com', env.TEST_USER_PASSWORD));
const db = await mysql.createConnection({ host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_DATABASE });

let pass = 0, fail = 0;
const results = [];
async function step(name, fn) {
  try { await fn(); pass++; results.push(`  ✔ ${name}`); }
  catch (e) { fail++; results.push(`  ✘ ${name}\n      ${e.message || e.stack}`); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
async function eventually(fn, ms = 30000, every = 500) {
  const end = Date.now() + ms;
  for (;;) { try { return await fn(); } catch (e) { if (Date.now() > end) throw e; } await new Promise((r) => setTimeout(r, every)); }
}
const page = async (p) => { const r = await fetch(SITE + p); return { status: r.status, html: await r.text(), headers: r.headers }; };
async function upload(buf, name, type, description) {
  const fd = new FormData();
  if (description) fd.append('description', description);
  fd.append('file', new Blob([buf], { type }), name);
  return admin('POST', '/files', fd);
}

const tag = Date.now().toString(36);
const T1 = `Site test one ${tag}`;
const T2 = `Site test two ${tag}`;
const issue = await admin('POST', '/items/issues', { number: 300 + Math.floor(Math.random() * 99), title: `SITE TEST ${tag}`, month_label: 'TEST 2099', status: 'in_production', tagline: 'E2E tagline' });
const fixtures = [];
let a1, a2, draft;

try {
  await step('Admin cũng không tạo được số ở thẳng trạng thái Đã xuất bản (bắt buộc qua kiểm tra)', async () => {
    try { await admin('POST', '/items/issues', { number: 299, title: 'x', status: 'published' }); throw new Error('allowed'); }
    catch (e) { ok(e.status === 403, `status ${e.status}`); }
  });

  await step('Chuẩn bị số tạm: bìa + PDF 2 trang + 2 bài đã duyệt → kiểm tra đạt → xuất bản', async () => {
    const jpg = await sharp({ create: { width: 800, height: 1100, channels: 3, background: '#c83447' } }).jpeg().toBuffer();
    const cover = await upload(jpg, `cover-${tag}.jpg`, 'image/jpeg', 'Ảnh bìa số thử nghiệm');
    const hero = await upload(jpg, `hero-${tag}.jpg`, 'image/jpeg', 'Ảnh minh hoạ thử nghiệm');
    const pdf = await upload(makePdf(2), `site-${tag}.pdf`, 'application/pdf');
    fixtures.push(cover.id, hero.id, pdf.id);
    await eic('PATCH', `/items/issues/${issue.id}`, { cover_image: cover.id, pdf_file: pdf.id, page_count: 2 });
    a1 = await eic('POST', '/items/articles', { issue_id: issue.id, position: 1, title: T1, kicker: 'KICKER ONE', deck: 'Deck one', section_label: 'TEST', hero_image: hero.id,
      content: [{ collection: 'block_two_columns', item: { left_subhead: 'LEFT', left_body: '<p>Left body text alpha</p><img src=x onerror="alert(1)"><script>alert(2)</script>', right_subhead: 'RIGHT', right_body: '<p>Right <a href="https://swinburne-vn.edu.vn" onclick="alert(3)">x</a></p>' } }] });
    a2 = await eic('POST', '/items/articles', { issue_id: issue.id, position: 2, title: T2, kicker: 'KICKER TWO', deck: 'Deck two', section_label: 'TEST',
      content: [{ collection: 'block_pull_quote', item: { text: 'A quote beta' } }] });
    for (const a of [a1, a2]) await eic('PATCH', `/items/articles/${a.id}`, { status: 'approved' });
    await eventually(async () => { const rr = await eic('GET', `/swinvibes/issues/${issue.id}/readiness`); ok(rr.ok, 'not ready: ' + rr.errors.map((e) => e.message).join(' | ')); });
    await eic('PATCH', `/items/issues/${issue.id}`, { status: 'ready' });
    await eic('PATCH', `/items/issues/${issue.id}`, { status: 'published' });
    await eventually(async () => ok((await admin('GET', `/items/articles/${a2.id}?fields=status`)).status === 'published', 'articles not published'));
    const fresh = await admin('GET', `/items/issues/${issue.id}?fields=slug`);
    issue.slug = fresh.slug;
    draft = await eic('POST', '/items/articles', { issue_id: issue.id, title: `Draft secret ${tag}`, status: 'draft' });
  });

  await step('Webhook → trang chủ hiển thị số mới (SSR) trong vòng vài giây', async () => {
    await eventually(async () => {
      const r = await page('/');
      ok(r.status === 200 && r.html.includes(`SITE TEST ${tag}`) && r.html.includes(T1), 'home not updated');
    }, 20000);
  });

  await step('Trang số: mục lục 2 bài, nút bản lật trang (2 trang) và tải PDF', async () => {
    const r = await page(`/so/${issue.slug}`);
    ok(r.status === 200, `status ${r.status}`);
    ok(r.html.includes(T1) && r.html.includes(T2), 'toc incomplete');
    ok(r.html.includes('Đọc bản lật trang (2 trang)') && r.html.includes('?download'), 'flipbook / pdf links missing');
    ok(!r.html.includes(`Draft secret ${tag}`), 'draft article leaked into TOC');
  });

  await step('Trang bài: nội dung khối, trang trước/sau, rich text đã lọc XSS, có canonical + og', async () => {
    const r = await page(`/so/${issue.slug}/${a1.slug}`);
    ok(r.status === 200, `status ${r.status}`);
    ok(r.html.includes('Left body text alpha') && r.html.includes('KICKER ONE'), 'content missing');
    ok(r.html.includes(T2), 'next-page link missing');
    for (const bad of ['onerror', '<script>alert', 'onclick']) ok(!r.html.includes(bad), `XSS survived: ${bad}`);
    ok(/rel="canonical"/.test(r.html) && /property="og:image"/.test(r.html), 'SEO meta missing');
    ok(r.headers.get('x-content-type-options') === 'nosniff', 'security header missing');
  });

  await step('Bản lật trang: 2 trang ảnh; ảnh đi qua proxy /assets của site, CMS không lộ ra ngoài', async () => {
    const r = await page(`/so/${issue.slug}/flipbook`);
    ok(r.status === 200 && r.html.includes('Bản lật trang'), `status ${r.status}`);
    const data = await (await fetch(`${SITE}/api/issues/${issue.slug}`)).json();
    ok(data.issue.flipbook_pages.length === 2, 'pages');
    const id = data.issue.flipbook_pages[0].image;
    const img = await fetch(`${SITE}/assets/${id}`);
    ok(img.status === 200 && img.headers.get('content-type').includes('webp'), `site asset ${img.status}`);
    ok((await fetch(`${SITE}/assets/${id}?key=card`)).status === 200, 'preset via site');
    ok((await fetch(`${SITE}/assets/${id}?key=evil`)).status === 400, 'unknown preset accepted');
    ok((await fetch(`${SITE}/assets/00000000-0000-0000-0000-000000000000`)).status === 404, 'missing file not 404');
    ok((await fetch(`${base}/assets/${id}`)).status === 403, 'CMS serves assets anonymously');
    ok(!r.html.includes(base), 'page links to the CMS origin');
  });

  await step('Bài nháp không lộ: trang 404, API 404, không có trong tìm kiếm/sitemap', async () => {
    const slug = (await admin('GET', `/items/articles/${draft.id}?fields=slug`)).slug;
    ok((await page(`/so/${issue.slug}/${slug}`)).status === 404, 'draft page reachable');
    ok((await fetch(`${SITE}/api/articles/${issue.slug}/${slug}`)).status === 404, 'draft api reachable');
    const s = await (await fetch(`${SITE}/api/search?q=${encodeURIComponent('Draft secret ' + tag)}`)).json();
    ok(s.results.length === 0, 'draft in search');
    const sm = await page('/sitemap.xml');
    ok(sm.html.includes(`/so/${issue.slug}/${a1.slug}`) && !sm.html.includes(slug), 'sitemap wrong');
  });

  await step('Tìm kiếm, RSS, robots, trang tìm kiếm hoạt động', async () => {
    const s = await (await fetch(`${SITE}/api/search?q=${encodeURIComponent(T1)}`)).json();
    ok(s.results.some((x) => x.title === T1), 'search miss');
    ok((await page('/feed.xml')).html.includes(T1), 'rss miss');
    const rb = await page('/robots.txt');
    ok(rb.html.includes('Sitemap:') && rb.html.includes('Disallow: /api/'), 'robots');
    ok((await page('/tim-kiem?q=' + encodeURIComponent(T1))).html.includes(T1), 'search page');
  });

  await step('Cache: sửa thẳng DB (không qua CMS) → site vẫn trả bản cũ đã cache', async () => {
    await page(`/so/${issue.slug}/${a2.slug}`); // warm
    await db.query('UPDATE articles SET title = ? WHERE id = ?', [`${T2} (db-only)`, a2.id]);
    const r = await page(`/so/${issue.slug}/${a2.slug}`);
    ok(r.html.includes(T2) && !r.html.includes('(db-only)'), 'page was not served from cache');
  });

  await step('Sửa bài đã xuất bản trong CMS → webhook xoá cache → site cập nhật < 60 giây', async () => {
    const t0 = Date.now();
    await eic('PATCH', `/items/articles/${a2.id}`, { title: `${T2} UPDATED` });
    await eventually(async () => ok((await page(`/so/${issue.slug}/${a2.slug}`)).html.includes(`${T2} UPDATED`), 'not updated'), 60000);
    const secs = (Date.now() - t0) / 1000;
    ok(secs < 60, `took ${secs}s`);
    results.push(`      (cập nhật sau ${secs.toFixed(1)} giây)`);
  });

  await step('Gỡ bài (lưu trữ) → biến mất khỏi site', async () => {
    await eic('PATCH', `/items/articles/${a2.id}`, { status: 'archived' });
    await eventually(async () => ok((await page(`/so/${issue.slug}/${a2.slug}`)).status === 404, 'still visible'), 30000);
  });

  await step('Bảo mật: token Site Reader không lộ trong HTML/JS; revalidate sai secret → 401', async () => {
    const token = env.SITE_READER_TOKEN;
    ok(!(await page('/')).html.includes(token), 'token in HTML');
    const dir = path.join(root, '..', 'site', '.output', 'public', '_nuxt');
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    if (existsSync(dir)) for (const f of walk(dir)) ok(!readFileSync(f, 'utf8').includes(token), `token in ${f}`);
    const r = await fetch(`${SITE}/api/revalidate`, { method: 'POST', headers: { 'x-revalidate-secret': 'wrong' } });
    ok(r.status === 401, `status ${r.status}`);
  });
} finally {
  await db.end().catch(() => {});
  const ids = (await admin('GET', `/items/articles?filter[issue_id][_eq]=${issue.id}&fields=id&limit=-1`)).map((a) => a.id);
  if (ids.length) await admin('DELETE', '/items/articles', ids).catch((e) => console.warn('cleanup articles:', e.message));
  const fb = await admin('GET', `/items/issues/${issue.id}?fields=folder`).catch(() => null);
  await admin('PATCH', `/items/issues/${issue.id}`, { status: 'archived', pdf_file: null, cover_image: null }).catch(() => {});
  await new Promise((r) => setTimeout(r, 2000));
  await admin('DELETE', `/items/issues/${issue.id}`).catch((e) => console.warn('cleanup issue:', e.message));
  if (fb?.folder) {
    const subs = await admin('GET', `/folders?filter[parent][_eq]=${fb.folder}&fields=id`).catch(() => []);
    const files = await admin('GET', `/files?filter[folder][_in]=${[fb.folder, ...subs.map((s) => s.id)].join(',')}&fields=id&limit=-1`).catch(() => []);
    for (const f of files) await admin('DELETE', `/files/${f.id}`).catch(() => {});
    for (const s of subs) await admin('DELETE', `/folders/${s.id}`).catch(() => {});
    await admin('DELETE', `/folders/${fb.folder}`).catch(() => {});
  }
  for (const id of fixtures) await admin('DELETE', `/files/${id}`).catch(() => {});
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
