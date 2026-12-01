// Sprint 3 — integration test: folders, upload checks, asset presets, PDF -> flipbook pipeline.
// Usage: Directus running and test users created (`npm run test:access` once), then `npm run test:media`.
import sharp from 'sharp';
import { connect, client, login } from './lib/directus.mjs';
import { makePdf } from '../tests/fixtures/make-pdf.mjs';

const { api: admin, base, env } = await connect();
if (!env.TEST_USER_PASSWORD) {
  console.error('Missing TEST_USER_PASSWORD — run `npm run test:access` first to create test users.');
  process.exit(1);
}
const designerToken = await login(base, 'sv-designer@example.com', env.TEST_USER_PASSWORD);
const as = {
  designer: client(base, designerToken),
  editor: client(base, await login(base, 'sv-editor@example.com', env.TEST_USER_PASSWORD)),
  public: client(base, null),
};

let pass = 0, fail = 0;
const results = [];
async function step(name, fn) {
  try { await fn(); pass++; results.push(`  ✔ ${name}`); }
  catch (e) { fail++; results.push(`  ✘ ${name}\n      ${e.message}`); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
async function eventually(fn, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    try { return await fn(); } catch (e) { if (Date.now() > end) throw e; }
    await new Promise((r) => setTimeout(r, 500));
  }
}
async function denied(promise, codes = [400, 403]) {
  try { await promise; } catch (e) { if (codes.includes(e.status)) return e; throw e; }
  throw new Error('expected request to be denied but it succeeded');
}
async function upload(api, buf, name, type) {
  const fd = new FormData();
  fd.append('file', new Blob([buf], { type }), name);
  return api('POST', '/files', fd);
}
const fileGone = async (id) => { await denied(admin('GET', `/files/${id}`), [403, 404]); };
const rawAsset = (id, qs = '') => fetch(`${base}/assets/${id}${qs}`);

const uploaded = [];
const tag = Date.now().toString(36);
const issue = await admin('POST', '/items/issues', { number: 800 + Math.floor(Math.random() * 99), title: `MEDIA TEST ${tag}`, month_label: 'TEST', status: 'in_production' });
let folders = {};

try {
  await step('Tạo số → tự tạo thư mục "Số báo / Số NN – TEST / {Ảnh, PDF, Trang flipbook}"', async () => {
    await eventually(async () => {
      const i = await admin('GET', `/items/issues/${issue.id}?fields=folder`);
      ok(i.folder, 'issue.folder not set');
      const subs = await admin('GET', `/folders?filter[parent][_eq]=${i.folder}&fields=id,name`);
      for (const s of subs) folders[s.name] = s.id;
      folders.root = i.folder;
      ok(['Ảnh', 'PDF', 'Trang flipbook'].every((n) => folders[n]), `subfolders: ${subs.map((s) => s.name)}`);
    });
  });

  let pdfFile;
  let firstPages;
  await step('Thiết kế upload PDF 3 trang và gắn vào số → flipbook 3 trang WebP', async () => {
    pdfFile = await upload(as.designer, makePdf(3), `test-${tag}.pdf`, 'application/pdf');
    uploaded.push(pdfFile.id);
    await as.designer('PATCH', `/items/issues/${issue.id}`, { pdf_file: pdfFile.id });
    const i = await eventually(async () => {
      const x = await admin('GET', `/items/issues/${issue.id}?fields=flipbook_status,flipbook_error,flipbook_pages,page_count,flipbook_generated_at`);
      ok(x.flipbook_status === 'done', `status ${x.flipbook_status} ${x.flipbook_error ?? ''}`);
      return x;
    });
    ok(i.page_count === 3 && i.flipbook_pages.length === 3, `pages ${i.page_count}`);
    ok(i.flipbook_pages.every((p) => p.image && p.thumb && p.width > 1600), JSON.stringify(i.flipbook_pages[0]));
    firstPages = i.flipbook_pages;
  });

  await step('Ảnh trang: image/webp, đúng thư mục, có mô tả (alt); PDF được chuyển vào thư mục PDF', async () => {
    const f = await admin('GET', `/files/${firstPages[0].image}?fields=type,folder,description,width`);
    ok(f.type === 'image/webp', f.type);
    ok(f.folder === folders['Trang flipbook'], `folder ${f.folder}`);
    ok(f.description?.includes('trang 1'), `description ${f.description}`);
    const p = await admin('GET', `/files/${pdfFile.id}?fields=folder`);
    ok(p.folder === folders.PDF, `pdf folder ${p.folder}`);
  });

  await step('CMS không công khai: khách bị chặn /assets và /files; người dùng CMS tải được preset, biến đổi tuỳ ý bị chặn', async () => {
    const anon = await rawAsset(firstPages[0].image);
    ok(anon.status === 403, `anonymous asset → ${anon.status}`);
    const list = await fetch(`${base}/files?limit=1`);
    ok(list.status === 403, `anonymous file listing → ${list.status}`);
    const auth = { headers: { Authorization: `Bearer ${designerToken}` } };
    const r = await fetch(`${base}/assets/${firstPages[0].image}`, auth);
    ok(r.status === 200 && r.headers.get('content-type')?.includes('webp'), `${r.status} ${r.headers.get('content-type')}`);
    const t = await fetch(`${base}/assets/${firstPages[0].image}?key=thumb`, auth);
    ok(t.status === 200, `preset ${t.status}`);
    const x = await fetch(`${base}/assets/${firstPages[0].image}?width=123`, auth);
    ok(x.status >= 400, `arbitrary transform returned ${x.status}`);
  });

  await step('Ảnh lớn hơn 10 MB bị xoá tự động (PDF vẫn theo giới hạn chung)', async () => {
    const noise = Buffer.alloc(2100 * 2100 * 3);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24;
    const big = await sharp(noise, { raw: { width: 2100, height: 2100, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer();
    ok(big.length > 10 * 1024 * 1024, `fixture only ${big.length} bytes`);
    const f = await upload(as.designer, big, `big-${tag}.png`, 'image/png');
    await eventually(() => fileGone(f.id), 15000);
  });

  await step('Biên tập viên không ghi được trường hệ thống flipbook (bị bỏ qua)', async () => {
    await as.editor('PATCH', `/items/issues/${issue.id}`, { flipbook_pages: [], flipbook_status: 'error', tagline: 'BTV sửa' });
    const i = await admin('GET', `/items/issues/${issue.id}?fields=flipbook_pages,flipbook_status,tagline`);
    ok(i.tagline === 'BTV sửa', 'normal field not saved');
    ok(i.flipbook_status === 'done' && i.flipbook_pages.length === 3, 'system fields were overwritten');
  });

  await step('Bật "Tạo lại ảnh trang" → ảnh mới, ảnh cũ bị xoá, cờ tự tắt', async () => {
    const before = (await admin('GET', `/items/issues/${issue.id}?fields=flipbook_generated_at`)).flipbook_generated_at;
    await as.designer('PATCH', `/items/issues/${issue.id}`, { flipbook_regenerate: true });
    const i = await eventually(async () => {
      const x = await admin('GET', `/items/issues/${issue.id}?fields=flipbook_status,flipbook_pages,flipbook_generated_at,flipbook_regenerate`);
      ok(x.flipbook_status === 'done' && x.flipbook_generated_at !== before, `status ${x.flipbook_status}`);
      return x;
    });
    ok(i.flipbook_regenerate === false, 'regenerate flag not reset');
    ok(i.flipbook_pages[0].image !== firstPages[0].image, 'same image ids');
    await fileGone(firstPages[0].image);
    await fileGone(firstPages[0].thumb);
    firstPages = i.flipbook_pages;
  });

  await step('API vẫn phản hồi (không 503, < 1,5 giây) trong lúc render PDF 40 trang', async () => {
    const big = await upload(as.designer, makePdf(40), `big-${tag}.pdf`, 'application/pdf');
    uploaded.push(big.id);
    await as.designer('PATCH', `/items/issues/${issue.id}`, { pdf_file: big.id });
    let worst = 0, samples = 0, sawProcessing = false;
    for (;;) {
      const t = Date.now();
      const x = await admin('GET', `/items/issues/${issue.id}?fields=flipbook_status,flipbook_pages`);
      worst = Math.max(worst, Date.now() - t);
      samples++;
      if (x.flipbook_status === 'processing') sawProcessing = true;
      if (x.flipbook_status === 'done' && sawProcessing) { firstPages = x.flipbook_pages; break; }
      if (x.flipbook_status === 'error') throw new Error('render failed');
      if (samples > 600) throw new Error('timeout');
      await new Promise((r) => setTimeout(r, 200));
    }
    ok(firstPages.length === 40, `pages ${firstPages.length}`);
    ok(worst < 1500, `slowest request during render: ${worst} ms`);
  });

  await step('PDF hỏng (đúng header, nội dung rác) → trạng thái Lỗi, không để lại file rác, giữ flipbook cũ', async () => {
    const broken = await upload(as.designer, Buffer.from('%PDF-1.4\nthis is not really a pdf\n%%EOF'), `broken-${tag}.pdf`, 'application/pdf');
    uploaded.push(broken.id);
    const countBefore = (await admin('GET', `/files?filter[folder][_eq]=${folders['Trang flipbook']}&aggregate[count]=*`))[0].count;
    await as.designer('PATCH', `/items/issues/${issue.id}`, { pdf_file: broken.id });
    await eventually(async () => {
      const x = await admin('GET', `/items/issues/${issue.id}?fields=flipbook_status,flipbook_error,flipbook_pages`);
      ok(x.flipbook_status === 'error' && x.flipbook_error, `status ${x.flipbook_status}`);
      ok(x.flipbook_pages[0].image === firstPages[0].image, 'previous flipbook lost');
    });
    const countAfter = (await admin('GET', `/files?filter[folder][_eq]=${folders['Trang flipbook']}&aggregate[count]=*`))[0].count;
    ok(String(countAfter) === String(countBefore), `files ${countBefore} → ${countAfter}`);
  });

  await step('Gỡ PDF → xoá ảnh trang, trạng thái "Chưa có"', async () => {
    await as.designer('PATCH', `/items/issues/${issue.id}`, { pdf_file: null });
    await eventually(async () => {
      const x = await admin('GET', `/items/issues/${issue.id}?fields=flipbook_status,flipbook_pages`);
      ok(x.flipbook_status === 'none' && !x.flipbook_pages, `status ${x.flipbook_status}`);
    });
    await fileGone(firstPages[0].image);
  });

  await step('Upload giả mạo (chữ nhưng khai image/jpeg) → file bị xoá tự động', async () => {
    const fake = await upload(as.designer, Buffer.from('<script>alert(1)</script>'.repeat(10)), `fake-${tag}.jpg`, 'image/jpeg');
    await eventually(() => fileGone(fake.id), 10000);
  });

  await step('SVG không nằm trong danh sách cho phép → bị từ chối', async () => {
    await denied(upload(as.designer, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), `x-${tag}.svg`, 'image/svg+xml'), [400, 403, 415]);
  });

  await step('File đang được nơi khác dùng → KHÔNG bị chuyển vào thư mục số (xoá thư mục số không mất file dùng chung)', async () => {
    const jpg = await sharp({ create: { width: 200, height: 200, channels: 3, background: '#213547' } }).jpeg().toBuffer();
    const shared = await upload(as.designer, jpg, `shared-${tag}.jpg`, 'image/jpeg');
    uploaded.push(shared.id);
    const loneArticle = await admin('POST', '/items/articles', { title: `Shared ref ${tag}`, hero_image: shared.id }); // no issue → stays loose
    try {
      await as.designer('PATCH', `/items/issues/${issue.id}`, { cover_image: shared.id });
      await new Promise((r) => setTimeout(r, 1500));
      const f = await admin('GET', `/files/${shared.id}?fields=folder`);
      ok(f.folder === null, `shared file was moved into ${f.folder}`);
    } finally {
      await admin('PATCH', `/items/issues/${issue.id}`, { cover_image: null });
      await admin('DELETE', `/items/articles/${loneArticle.id}`);
    }
  });

  await step('Ảnh bìa gắn vào số → chuyển vào thư mục "Ảnh" của số', async () => {
    const jpg = await sharp({ create: { width: 1240, height: 1754, channels: 3, background: '#c83447' } }).jpeg().toBuffer();
    const cover = await upload(as.designer, jpg, `cover-${tag}.jpg`, 'image/jpeg');
    uploaded.push(cover.id);
    await as.designer('PATCH', `/items/issues/${issue.id}`, { cover_image: cover.id });
    await eventually(async () => {
      const f = await admin('GET', `/files/${cover.id}?fields=folder`);
      ok(f.folder === folders['Ảnh'], `folder ${f.folder}`);
    }, 10000);
  });
} finally {
  const i = await admin('GET', `/items/issues/${issue.id}?fields=flipbook_pages`).catch(() => null);
  const pageIds = (i?.flipbook_pages ?? []).flatMap((p) => [p.image, p.thumb]);
  await admin('PATCH', `/items/issues/${issue.id}`, { pdf_file: null, cover_image: null }).catch(() => {});
  await admin('DELETE', `/items/issues/${issue.id}`).catch((e) => console.warn('cleanup issue:', e.message));
  const leftovers = folders.root ? await admin('GET', `/files?filter[folder][_in]=${Object.values(folders).join(',')}&fields=id&limit=-1`) : [];
  const ids = [...new Set([...uploaded, ...pageIds, ...leftovers.map((f) => f.id)])];
  for (const id of ids) await admin('DELETE', `/files/${id}`).catch(() => {});
  for (const name of ['Ảnh', 'PDF', 'Trang flipbook']) if (folders[name]) await admin('DELETE', `/folders/${folders[name]}`).catch(() => {});
  if (folders.root) await admin('DELETE', `/folders/${folders.root}`).catch(() => {});
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
