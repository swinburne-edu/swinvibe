// Sprint 5 — integration test of "Nhập từ PDF" (POST /swinvibes/issues/:id/import-pdf).
// Usage: Directus running and test users created (`npm run test:access` once), then `npm run test:import`.
import sharp from 'sharp';
import { connect, client, login } from './lib/directus.mjs';
import { makeMagazinePdf } from '../tests/fixtures/make-pdf.mjs';

const { api: admin, base, env } = await connect();
if (!env.TEST_USER_PASSWORD) {
  console.error('Missing TEST_USER_PASSWORD — run `npm run test:access` first to create test users.');
  process.exit(1);
}
const tok = {};
for (const [k, email] of Object.entries({ eic: 'sv-eic@example.com', designer: 'sv-designer@example.com' })) tok[k] = await login(base, email, env.TEST_USER_PASSWORD);
const as = { eic: client(base, tok.eic), designer: client(base, tok.designer), public: client(base, null) };

let pass = 0, fail = 0;
const results = [];
async function step(name, fn) {
  try { await fn(); pass++; results.push(`  ✔ ${name}`); }
  catch (e) { fail++; results.push(`  ✘ ${name}\n      ${e.message || e.stack}`); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
async function denied(promise, codes) {
  try { await promise; } catch (e) { if (codes.includes(e.status)) return e; throw new Error(`expected ${codes} got ${e.status}: ${e.message}`); }
  throw new Error('expected request to be denied but it succeeded');
}
async function eventually(fn, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) { try { return await fn(); } catch (e) { if (Date.now() > end) throw e; } await new Promise((r) => setTimeout(r, 500)); }
}

// ---------------------------------------------------------------- synthetic 3-page magazine
const jpg = (c) => sharp({ create: { width: 600, height: 400, channels: 3, background: c } }).jpeg().toBuffer();
const head = (sec, n) => [
  { x: 34, y: 45, size: 13, str: 'SWINVIBES', bold: true }, { x: 417, y: 45, size: 7.3, str: 'SWINBURNE VIETNAM / NOV 2026', bold: true },
  { x: 34, y: 816, size: 7.1, str: 'CAMPUS LIFE', bold: true }, { x: 470, y: 816, size: 7.2, str: sec, bold: true }, { x: 534, y: 816, size: 7.2, str: `0${n} / 03`, bold: true },
];
const body = (y0, left, right) => [
  ...left.map((s, i) => ({ x: 35, y: y0 + 16 * i, size: 9.3, str: s })),
  ...right.map((s, i) => ({ x: 310, y: y0 + 16 * i, size: 9.3, str: s })),
];
const pdf = makeMagazinePdf([
  { texts: [{ x: 35, y: 60, size: 47, str: 'SWINVIBES', bold: true }, { x: 49, y: 652, size: 28, str: 'TEST COVER LINE', bold: true },
    { x: 35, y: 780, size: 8.1, str: 'ONE  TWO', bold: true }], images: [{ x: 0, y: 120, w: 595, h: 400, jpeg: await jpg('#c83447') }] },
  { texts: [...head('COMMUNITY', 2), { x: 35, y: 84, size: 8.4, str: 'CONNECTIONS THAT CONTINUE', bold: true },
    { x: 34, y: 130, size: 27, str: 'After graduation', bold: true }, { x: 35, y: 158, size: 10.3, str: 'Belonging does not end with a ceremony.' },
    { x: 35, y: 500, size: 10.5, str: 'RETURNING TO THE CIRCLE', bold: true }, { x: 310, y: 500, size: 10.5, str: 'A GLOBAL CONNECTION', bold: true },
    ...body(522, ['Alumni came together to', 'reconnect and share.'], ['Representatives joined', 'a masterclass.']),
    { x: 49, y: 712, size: 9.8, str: 'CREATIVE PRACTICE / Observe widely', bold: true }],
  images: [{ x: 34, y: 199, w: 260, h: 260, jpeg: await jpg('#213547') }, { x: 300, y: 199, w: 260, h: 260, jpeg: await jpg('#64737a') }] },
  { texts: [...head('GLOBAL PATHWAYS', 3), { x: 35, y: 84, size: 8.4, str: 'LEARNING ACROSS BORDERS', bold: true },
    { x: 34, y: 130, size: 27, str: 'Global Gateway', bold: true }, { x: 35, y: 158, size: 10.3, str: 'Three study tours.' },
    { x: 35, y: 521, size: 10.5, str: 'THREE PATHWAYS', bold: true }, { x: 310, y: 521, size: 10.5, str: 'A DIFFERENT CLASSROOM', bold: true },
    ...body(543, ['Malaysia, China and Taiwan.'], ['One programme only.']),
    { x: 50, y: 700, size: 9.3, str: 'Malaysia: ASEAN Digital Economy' }, { x: 50, y: 716, size: 9.3, str: 'Taiwan: Semiconductors' }],
  images: [{ x: 34, y: 175, w: 527, h: 300, jpeg: await jpg('#eaf2ec') }] },
]);

const tag = Date.now().toString(36);
const issue = await admin('POST', '/items/issues', { number: 500 + Math.floor(Math.random() * 99), title: `IMPORT ${tag}`, month_label: 'TEST', status: 'in_production' });
const noPdf = await admin('POST', '/items/issues', { number: 400 + Math.floor(Math.random() * 99), title: `NOPDF ${tag}`, month_label: 'TEST', status: 'in_production' });
const uploaded = [];

try {
  await step('Chuẩn bị: gắn PDF 3 trang vào số, flipbook tạo xong', async () => {
    const fd = new FormData();
    fd.append('file', new Blob([pdf], { type: 'application/pdf' }), `import-${tag}.pdf`);
    const f = await admin('POST', '/files', fd);
    uploaded.push(f.id);
    await as.eic('PATCH', `/items/issues/${issue.id}`, { pdf_file: f.id });
    await eventually(async () => ok((await admin('GET', `/items/issues/${issue.id}?fields=flipbook_status`)).flipbook_status === 'done', 'flipbook'));
  });

  await step('Khách 401; Thiết kế (không có quyền tạo bài) 403 và không để lại file; số không có PDF 400', async () => {
    await denied(as.public('POST', `/swinvibes/issues/${issue.id}/import-pdf`, {}), [401]);
    const before = (await admin('GET', '/files?aggregate[count]=*'))[0].count;
    await denied(as.designer('POST', `/swinvibes/issues/${issue.id}/import-pdf`, {}), [403]);
    const after = (await admin('GET', '/files?aggregate[count]=*'))[0].count;
    ok(String(before) === String(after), `files ${before} → ${after}`);
    await denied(as.eic('POST', `/swinvibes/issues/${noPdf.id}/import-pdf`, {}), [400]);
    await denied(as.eic('POST', `/swinvibes/issues/${issue.id}/import-pdf`, { mode: 'nuke' }), [400]);
  });

  await step('Chạy thử (dryRun) không tạo gì', async () => {
    const r = await as.eic('POST', `/swinvibes/issues/${issue.id}/import-pdf`, { dryRun: true });
    ok(r.would_create.join(',') === '1,2,3', JSON.stringify(r.would_create));
    ok((await admin('GET', `/items/articles?filter[issue_id][_eq]=${issue.id}&aggregate[count]=*`))[0].count == 0, 'articles created in dry run');
  });

  let arts;
  await step('Nhập → 3 bài nháp đúng bố cục, tiêu đề, khối nội dung, ảnh có alt trong thư mục "Ảnh" của số', async () => {
    const r = await as.eic('POST', `/swinvibes/issues/${issue.id}/import-pdf`, { mode: 'empty' });
    ok(r.created.length === 3 && r.skipped.length === 0, JSON.stringify(r));
    arts = await admin('GET', `/items/articles?filter[issue_id][_eq]=${issue.id}&sort=position&fields=id,position,status,layout,title,kicker,deck,section_label,hero_image.description,hero_image.folder.name,content.collection,content.item:block_two_columns.*,content.item:block_callout.*,content.item:block_list.*,content.item:block_gallery.images.directus_files_id.description`);
    ok(['cover,two_photo,hero_photo', 'cover,two_photo,poster'].includes(arts.map((a) => a.layout).join()), arts.map((a) => a.layout).join());
    ok(arts.every((a) => a.status === 'draft'), 'not draft');
    const p2 = arts[1];
    ok(p2.title === 'After graduation' && p2.kicker === 'CONNECTIONS THAT CONTINUE' && p2.section_label === 'COMMUNITY', JSON.stringify(p2).slice(0, 200));
    ok(p2.content.map((c) => c.collection).join() === 'block_gallery,block_two_columns,block_callout', p2.content.map((c) => c.collection).join());
    ok(p2.content[1].item.left_body?.includes('Alumni came together to reconnect and share.'), 'two_columns: ' + JSON.stringify(p2.content[1]));
    ok(p2.content[2].item.label === 'CREATIVE PRACTICE', 'callout');
    ok(p2.content[0].item.images.length === 2 && p2.content[0].item.images.every((g) => g.directus_files_id.description), 'gallery alt');
    ok(p2.hero_image.folder?.name === 'Ảnh', `hero folder ${p2.hero_image.folder?.name}`);
    const list = arts[2].content.find((c) => c.collection === 'block_list');
    ok(list?.item.items.length === 2 && list.item.items[0].label === 'Malaysia', JSON.stringify(list));
  });

  await step('Chạy lại chế độ "empty" → bỏ qua trang đã có bài, không tạo trùng', async () => {
    const r = await as.eic('POST', `/swinvibes/issues/${issue.id}/import-pdf`, { mode: 'empty' });
    ok(r.created.length === 0 && r.skipped.length === 3, JSON.stringify(r));
  });

  await step('Chế độ "replace" → thay bài nháp, giữ nguyên bài đã duyệt', async () => {
    await as.eic('PATCH', `/items/articles/${arts[1].id}`, { status: 'approved' });
    const r = await as.eic('POST', `/swinvibes/issues/${issue.id}/import-pdf`, { mode: 'replace' });
    ok(r.created.map((c) => c.position).join() === '1,3' && r.skipped[0]?.position === 2, JSON.stringify(r));
    const still = await admin('GET', `/items/articles/${arts[1].id}?fields=status`);
    ok(still.status === 'approved', 'approved article touched');
  });

  await step('Preview bài nhập: bộ ảnh dùng ID file thật (không phải ID hàng nối)', async () => {
    const html = await (await fetch(`${base}/swinvibes/preview/articles/${arts[1].id}`, { headers: { Authorization: `Bearer ${tok.eic}` } })).text();
    const srcs = [...html.matchAll(/\/assets\/([^?"]+)\?key=card/g)].map((m) => m[1]);
    ok(srcs.length === 2 && srcs.every((s) => /^[0-9a-f-]{36}$/.test(s)), `srcs ${srcs}`);
  });
} finally {
  for (const iss of [issue, noPdf]) {
    const ids = (await admin('GET', `/items/articles?filter[issue_id][_eq]=${iss.id}&fields=id&limit=-1`)).map((a) => a.id);
    if (ids.length) await admin('DELETE', '/items/articles', ids);
    const fb = await admin('GET', `/items/issues/${iss.id}?fields=folder`).catch(() => null);
    await admin('PATCH', `/items/issues/${iss.id}`, { pdf_file: null }).catch(() => {});
    await new Promise((r) => setTimeout(r, 1500));
    await admin('DELETE', `/items/issues/${iss.id}`).catch(() => {});
    if (fb?.folder) {
      const subs = await admin('GET', `/folders?filter[parent][_eq]=${fb.folder}&fields=id`).catch(() => []);
      const files = await admin('GET', `/files?filter[folder][_in]=${[fb.folder, ...subs.map((s) => s.id)].join(',')}&fields=id&limit=-1`).catch(() => []);
      for (const f of files) await admin('DELETE', `/files/${f.id}`).catch(() => {});
      for (const s of subs) await admin('DELETE', `/folders/${s.id}`).catch(() => {});
      await admin('DELETE', `/folders/${fb.folder}`).catch(() => {});
    }
  }
  for (const id of uploaded) await admin('DELETE', `/files/${id}`).catch(() => {});
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
