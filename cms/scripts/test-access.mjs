// Sprint 2 — integration test of roles, permissions and editorial workflow against a running Directus.
// Usage: npm run test:access [-- --with-scheduler] [-- --remove-users]
// Creates dev-only test users (password in .env as TEST_USER_PASSWORD), runs scenarios on a throwaway issue, cleans up.
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { connect, client, login } from './lib/directus.mjs';
import { ROLES } from './lib/roles.mjs';
import sharp from 'sharp';
import { makePdf } from '../tests/fixtures/make-pdf.mjs';

const { api: admin, base, env, root } = await connect();
const args = new Set(process.argv.slice(2));

let password = env.TEST_USER_PASSWORD;
if (!password) {
  password = `T-${randomBytes(12).toString('base64url')}`;
  appendFileSync(path.join(root, '.env'), `\n# Dev-only test users (scripts/test-access.mjs)\nTEST_USER_PASSWORD="${password}"\n`);
}

const USERS = {
  eic: ['sv-eic@example.com', ROLES.EIC],
  editor: ['sv-editor@example.com', ROLES.EDITOR],
  c1: ['sv-contrib1@example.com', ROLES.CONTRIBUTOR],
  c2: ['sv-contrib2@example.com', ROLES.CONTRIBUTOR],
  designer: ['sv-designer@example.com', ROLES.DESIGNER],
};

const roleId = async (name) => (await admin('GET', `/roles?filter[name][_eq]=${encodeURIComponent(name)}&limit=1`))[0].id;
const userIds = {};

if (args.has('--remove-users')) {
  const emails = Object.values(USERS).map(([e]) => e);
  const found = await admin('GET', `/users?filter[email][_in]=${emails.join(',')}&fields=id`);
  if (found.length) await admin('DELETE', '/users', found.map((u) => u.id));
  console.log(`Removed ${found.length} test users.`);
  process.exit(0);
}

for (const [key, [email, role]] of Object.entries(USERS)) {
  const rid = await roleId(role);
  let u = (await admin('GET', `/users?filter[email][_eq]=${email}&fields=id`))[0];
  if (!u) u = await admin('POST', '/users', { email, password, role: rid, first_name: key, last_name: 'Test', status: 'active', email_notifications: false });
  else await admin('PATCH', `/users/${u.id}`, { password, role: rid, status: 'active', email_notifications: false });
  userIds[key] = u.id;
}
const as = {};
for (const [key, [email]] of Object.entries(USERS)) as[key] = client(base, await login(base, email, password));
as.reader = client(base, env.SITE_READER_TOKEN);
as.public = client(base, null);

// ------------------------------------------------------------ tiny test runner
let pass = 0, fail = 0;
const results = [];
async function step(name, fn) {
  try { await fn(); pass++; results.push(`  ✔ ${name}`); }
  catch (e) { fail++; results.push(`  ✘ ${name}\n      ${e.message}`); }
}
async function denied(promise, codes = [400, 403]) {
  try { await promise; } catch (e) {
    if (codes.includes(e.status)) return e;
    throw new Error(`expected ${codes.join('/')} but got ${e.status}: ${e.message}`);
  }
  throw new Error('expected request to be denied but it succeeded');
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
// Directus "action" hooks run after the response is sent → poll for async side effects.
async function eventually(fn, timeoutMs = 8000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    try { return await fn(); } catch (e) { if (Date.now() > end) throw e; }
    await new Promise((r) => setTimeout(r, 300));
  }
}

// ------------------------------------------------------------ fixtures
const tag = Date.now().toString(36);
const issue = await admin('POST', '/items/issues', { number: 900 + Math.floor(Math.random() * 99), title: `TEST ${tag}`, slug: `test-${tag}`, status: 'in_production', month_label: 'TEST' });
const created = [];
const fixtureFiles = [];

try {
  let art;
  await step('Cộng tác viên tạo bài nháp kèm khối nội dung; slug tự sinh', async () => {
    art = await as.c1('POST', '/items/articles', {
      issue_id: issue.id, title: `Đêm hội Trăng Rằm ${tag}`, deck: 'Sapo thử nghiệm', position: 1,
      content: [{ collection: 'block_two_columns', item: { left_subhead: 'A', left_body: `<p>${'chữ '.repeat(450)}</p>` } }],
    });
    created.push(art.id);
    ok(art.slug === `dem-hoi-trang-ram-${tag}`, `slug = ${art.slug}`);
  });

  await step('Hook tính phút đọc, tóm tắt, search_text sau khi lưu', async () => {
    await eventually(async () => {
      const a = await admin('GET', `/items/articles/${art.id}?fields=reading_minutes,excerpt,search_text,status`);
      ok(a.status === 'draft', `status ${a.status}`);
      ok(a.reading_minutes >= 2, `reading_minutes ${a.reading_minutes}`);
      ok(a.excerpt === 'Sapo thử nghiệm', `excerpt ${a.excerpt}`);
      ok(a.search_text?.includes('chữ'), 'search_text missing block text');
    });
  });

  await step('Cộng tác viên không tạo được bài ở trạng thái Đã xuất bản', () =>
    denied(as.c1('POST', '/items/articles', { issue_id: issue.id, title: 'x', status: 'published' })));

  await step('Cộng tác viên khác không đọc/sửa được bài của người khác', async () => {
    await denied(as.c2('GET', `/items/articles/${art.id}`), [403]);
    await denied(as.c2('PATCH', `/items/articles/${art.id}`, { title: 'hack' }), [403]);
  });

  let block;
  await step('Cộng tác viên sửa bài nháp của mình và gửi duyệt', async () => {
    await as.c1('PATCH', `/items/articles/${art.id}`, { deck: 'Sapo mới' });
    await as.c1('PATCH', `/items/articles/${art.id}`, { status: 'in_review' });
    block = (await admin('GET', `/items/articles_content?filter[articles_id][_eq]=${art.id}&fields=id,item,collection`))[0];
  });

  await step('Khi chờ duyệt, cộng tác viên không sửa được bài hay khối nội dung', async () => {
    await denied(as.c1('PATCH', `/items/articles/${art.id}`, { deck: 'x' }), [403]);
    await denied(as.c1('PATCH', `/items/block_two_columns/${block.item}`, { left_subhead: 'x' }), [403]);
  });

  await step('Tổng biên tập nhận thông báo "Bài chờ duyệt"', async () => {
    await eventually(async () => {
      const n = await admin('GET', `/notifications?filter[recipient][_eq]=${userIds.eic}&filter[item][_eq]=${art.id}&filter[collection][_eq]=articles`);
      ok(n.some((x) => x.subject.startsWith('Bài chờ duyệt')), `notifications: ${n.length}`);
    });
  });

  await step('Biên tập viên sửa được bài chờ duyệt nhưng không duyệt được', async () => {
    await as.editor('PATCH', `/items/articles/${art.id}`, { hero_caption: 'BTV chỉnh' });
    await denied(as.editor('PATCH', `/items/articles/${art.id}`, { status: 'approved' }));
  });

  await step('Yêu cầu sửa bắt buộc có ghi chú; có ghi chú thì tác giả được báo', async () => {
    const e = await denied(as.eic('PATCH', `/items/articles/${art.id}`, { status: 'changes_requested' }), [400]);
    ok(JSON.stringify(e.body).includes('Ghi chú'), 'missing friendly message');
    await as.eic('PATCH', `/items/articles/${art.id}`, { status: 'changes_requested', review_note: 'Bổ sung ảnh' });
    await eventually(async () => {
      const n = await admin('GET', `/notifications?filter[recipient][_eq]=${userIds.c1}&filter[item][_eq]=${art.id}`);
      ok(n.some((x) => x.message.includes('Bổ sung ảnh')), 'author not notified');
    });
  });

  await step('Tác giả sửa lại và gửi duyệt lần 2; Tổng biên tập duyệt', async () => {
    await as.c1('PATCH', `/items/articles/${art.id}`, { deck: 'Đã bổ sung' });
    await as.c1('PATCH', `/items/articles/${art.id}`, { status: 'in_review' });
    await as.eic('PATCH', `/items/articles/${art.id}`, { status: 'approved' });
  });

  await step('Bài đã duyệt bị khoá với Biên tập viên (bài, khối, junction)', async () => {
    await denied(as.editor('PATCH', `/items/articles/${art.id}`, { deck: 'x' }), [403]);
    await denied(as.editor('PATCH', `/items/block_two_columns/${block.item}`, { left_subhead: 'x' }), [403]);
    await denied(as.editor('DELETE', `/items/articles_content/${block.id}`), [403]);
  });

  await step('Thiết kế sửa được chú thích ảnh nhưng không sửa được tiêu đề', async () => {
    await as.designer('PATCH', `/items/articles/${art.id}`, { hero_caption: 'Ảnh: CLB Nhiếp ảnh' });
    await denied(as.designer('PATCH', `/items/articles/${art.id}`, { title: 'x' }), [403]);
  });

  await step('Site Reader chưa thấy bài/số chưa xuất bản; khách vô danh bị chặn', async () => {
    ok((await as.reader('GET', `/items/articles?filter[id][_eq]=${art.id}`)).length === 0, 'reader sees unpublished article');
    ok((await as.reader('GET', `/items/issues?filter[id][_eq]=${issue.id}`)).length === 0, 'reader sees unpublished issue');
    await denied(as.public('GET', '/items/articles'), [403]);
  });

  await step('Biên tập viên không chuyển số sang Sẵn sàng, không tạo số mới', async () => {
    await denied(as.editor('PATCH', `/items/issues/${issue.id}`, { status: 'ready' }));
    await denied(as.editor('POST', '/items/issues', { number: 999, title: 'x' }), [403]);
  });

  await step('Không nhảy cóc trạng thái số (Đang làm → Đã xuất bản)', () =>
    denied(as.eic('PATCH', `/items/issues/${issue.id}`, { status: 'published' }), [403]));

  await step('Số chưa đạt kiểm tra trước xuất bản → chặn chuyển Sẵn sàng, liệt kê lỗi', async () => {
    const e = await denied(as.eic('PATCH', `/items/issues/${issue.id}`, { status: 'ready' }), [400]);
    const msg = JSON.stringify(e.body);
    ok(msg.includes('ảnh bìa') && msg.includes('PDF'), msg);
  });

  await step('Bổ sung bìa (có alt) + PDF → flipbook xong, kiểm tra đạt', async () => {
    const fd = new FormData();
    fd.append('description', 'Ảnh bìa thử nghiệm');
    fd.append('file', new Blob([await sharp({ create: { width: 60, height: 80, channels: 3, background: '#c83447' } }).jpeg().toBuffer()], { type: 'image/jpeg' }), `cover-${tag}.jpg`);
    const cover = await admin('POST', '/files', fd);
    const fd2 = new FormData();
    fd2.append('file', new Blob([makePdf(1)], { type: 'application/pdf' }), `issue-${tag}.pdf`);
    const pdfFile = await admin('POST', '/files', fd2);
    fixtureFiles.push(cover.id, pdfFile.id);
    await as.eic('PATCH', `/items/issues/${issue.id}`, { cover_image: cover.id, pdf_file: pdfFile.id });
    await eventually(async () => {
      const r = await as.eic('GET', `/swinvibes/issues/${issue.id}/readiness`);
      ok(r.ok, JSON.stringify(r.errors));
    }, 30000);
  });

  await step('Xuất bản số → bài đã duyệt tự xuất bản, có published_at', async () => {
    await as.eic('PATCH', `/items/issues/${issue.id}`, { status: 'ready' });
    await as.eic('PATCH', `/items/issues/${issue.id}`, { status: 'published' });
    await eventually(async () => {
      const a = await admin('GET', `/items/articles/${art.id}?fields=status,published_at`);
      ok(a.status === 'published' && a.published_at, `article ${a.status} ${a.published_at}`);
    });
  });

  await step('Site Reader thấy bài đã xuất bản + khối nội dung, không thấy ghi chú duyệt', async () => {
    const [a] = await as.reader('GET', `/items/articles?filter[id][_eq]=${art.id}&fields=*,content.collection,content.item.*`);
    ok(a, 'reader cannot see published article');
    ok(a.content?.[0]?.item?.left_subhead === 'A', 'blocks not readable');
    ok(!('review_note' in a), 'review_note leaked');
    await denied(as.reader('GET', `/items/articles/${art.id}?fields=review_note`), [403]);
  });

  await step('Xoá số còn bài → lỗi 400 thân thiện', async () => {
    const e = await denied(as.eic('DELETE', `/items/issues/${issue.id}`), [400]);
    ok(JSON.stringify(e.body).includes('còn 1 bài'), JSON.stringify(e.body));
  });

  if (args.has('--with-scheduler')) {
    await step('Cron xuất bản bài đã duyệt khi tới giờ (≤ 75 giây)', async () => {
      const s = await as.eic('POST', '/items/articles', { issue_id: issue.id, title: `Hẹn giờ ${tag}`, status: 'draft' });
      created.push(s.id);
      await as.eic('PATCH', `/items/articles/${s.id}`, { status: 'approved', published_at: new Date(Date.now() - 1000).toISOString() });
      const deadline = Date.now() + 75_000;
      let st;
      while (Date.now() < deadline) {
        st = (await admin('GET', `/items/articles/${s.id}?fields=status`)).status;
        if (st === 'published') return;
        await new Promise((r) => setTimeout(r, 5000));
      }
      throw new Error(`still ${st}`);
    });
  }
} finally {
  // cleanup (admin)
  const ids = (await admin('GET', `/items/articles?filter[issue_id][_eq]=${issue.id}&fields=id&limit=-1`)).map((a) => a.id);
  if (ids.length) {
    const notes = await admin('GET', `/notifications?filter[collection][_eq]=articles&filter[item][_in]=${ids.join(',')}&fields=id&limit=-1`);
    if (notes.length) await admin('DELETE', '/notifications', notes.map((n) => n.id));
    await admin('DELETE', '/items/articles', ids);
  }
  const fb = await admin('GET', `/items/issues/${issue.id}?fields=flipbook_pages,folder`).catch(() => null);
  await admin('PATCH', `/items/issues/${issue.id}`, { cover_image: null, pdf_file: null }).catch(() => {});
  await admin('DELETE', `/items/issues/${issue.id}`);
  await new Promise((r) => setTimeout(r, 1500)); // let the media hook clear flipbook pages
  const pageIds = (fb?.flipbook_pages ?? []).flatMap((p) => [p.image, p.thumb]);
  for (const id of [...fixtureFiles, ...pageIds]) await admin('DELETE', `/files/${id}`).catch(() => {});
  // remove the issue's folder tree (look it up by id and by name — the media hook creates it asynchronously)
  const byName = await admin('GET', `/folders?filter[name][_eq]=${encodeURIComponent(`Số ${String(issue.number).padStart(2, '0')} – TEST`)}&fields=id`).catch(() => []);
  for (const root of new Set([fb?.folder, ...byName.map((f) => f.id)].filter(Boolean))) {
    const subs = await admin('GET', `/folders?filter[parent][_eq]=${root}&fields=id`).catch(() => []);
    for (const f of subs) await admin('DELETE', `/folders/${f.id}`).catch((e) => console.warn('cleanup folder:', e.message));
    await admin('DELETE', `/folders/${root}`).catch((e) => console.warn('cleanup folder:', e.message));
  }
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
