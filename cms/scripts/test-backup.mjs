// Sprint 7 — backup & restore drill: back up, restore into a scratch DB, compare, then remove the scratch copy.
// Never touches the live database. Usage: npm run test:backup
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { env, BACKUP_DIR, CMS_ROOT, sql, isBackupName } from './lib/backup-lib.mjs';

let pass = 0, fail = 0;
const results = [];
async function step(name, fn) {
  try { await fn(); pass++; results.push(`  ✔ ${name}`); }
  catch (e) { fail++; results.push(`  ✘ ${name}\n      ${e.message || e.stack}`); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
const node = (script, ...a) => spawnSync(process.execPath, [path.join(CMS_ROOT, 'scripts', script), ...a], { encoding: 'utf8', cwd: CMS_ROOT });
const scratch = `${env.DB_DATABASE}_restore_check`;
const dropScratch = () => sql(`DROP DATABASE IF EXISTS \`${scratch}\``);
let name;

try {
  await dropScratch();

  await step('Sao lưu tạo db.sql.gz + uploads.tar.gz + manifest có checksum', async () => {
    const r = node('backup.mjs');
    ok(r.status === 0, r.stderr || r.stdout);
    name = readdirSync(BACKUP_DIR).filter(isBackupName).sort().at(-1);
    const m = JSON.parse(readFileSync(path.join(BACKUP_DIR, name, 'manifest.json'), 'utf8'));
    ok(m.files['db.sql.gz'].sha256 && m.files['uploads.tar.gz'].sha256 && m.counts.articles >= 0, JSON.stringify(m).slice(0, 200));
  });

  await step('Khôi phục vào database tạm: số dòng 12 bảng chính và số file uploads khớp', async () => {
    const r = node('restore.mjs', name);
    ok(r.status === 0, `exit ${r.status}: ${r.stdout} ${r.stderr}`);
    ok(/all \d+ key tables match/.test(r.stdout), r.stdout);
  });

  await step('Dữ liệu khôi phục dùng được: đọc lại bài và số báo từ database tạm', async () => {
    const live = (await sql('SELECT COUNT(*), COALESCE(MAX(id),0) FROM articles', env.DB_DATABASE)).trim();
    const copy = (await sql('SELECT COUNT(*), COALESCE(MAX(id),0) FROM articles', scratch)).trim();
    ok(live === copy, `live ${live} vs restored ${copy}`);
    const title = (await sql('SELECT title FROM issues ORDER BY id LIMIT 1', scratch)).trim();
    ok(title.length > 0, 'no issue title');
  });

  await step('Từ chối khôi phục khi database đích không trống', async () => {
    const r = node('restore.mjs', name);
    ok(r.status === 1 && /not empty/.test(r.stderr), `exit ${r.status}: ${r.stderr}`);
  });

  await step('Từ chối ghi đè database đang chạy nếu thiếu --yes, hoặc chỉ định trùng tên DB thật', async () => {
    const a = node('restore.mjs', name, '--into-live');
    ok(a.status === 1 && /--yes/.test(a.stderr), a.stderr);
    const b = node('restore.mjs', name, '--target-db', env.DB_DATABASE);
    ok(b.status === 1 && /live database/.test(b.stderr), b.stderr);
  });

  await step('Phát hiện bản sao lưu bị hỏng/sửa đổi (checksum sai)', async () => {
    const copy = path.join(BACKUP_DIR, `tampered-${name}`);
    cpSync(path.join(BACKUP_DIR, name), copy, { recursive: true });
    try {
      const m = JSON.parse(readFileSync(path.join(copy, 'manifest.json'), 'utf8'));
      m.files['db.sql.gz'].sha256 = '0'.repeat(64);
      writeFileSync(path.join(copy, 'manifest.json'), JSON.stringify(m));
      await dropScratch();
      const r = node('restore.mjs', copy);
      ok(r.status === 1 && /Checksum mismatch/.test(r.stderr), `exit ${r.status}: ${r.stderr}`);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  });
} finally {
  await dropScratch().catch(() => {});
  if (name) rmSync(path.join(BACKUP_DIR, name, 'restored-uploads'), { recursive: true, force: true });
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed (backup kept at ${name ? path.join(BACKUP_DIR, name) : '—'})`);
process.exit(fail ? 1 : 0);
