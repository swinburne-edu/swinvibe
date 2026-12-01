// Restore a backup made by backup.mjs.
//   npm run restore -- <backup-name|path>                      → check restore into "<DB>_restore_check" + backups/<name>/restored-uploads (SAFE, default)
//   npm run restore -- <backup> --target-db other_db            → restore into another empty DB
//   npm run restore -- <backup> --into-live --yes               → OVERWRITE the live DB and uploads (stop Directus first!)
// Verifies checksums before loading and row counts after loading.
import { existsSync, readFileSync, mkdirSync, rmSync, renameSync } from 'node:fs';
import path from 'node:path';
import { env, BACKUP_DIR, UPLOADS_DIR, KEY_TABLES, sql, loadDump, tableCounts, sha256, countFiles, tarExtract } from './lib/backup-lib.mjs';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const which = args.find((a) => !a.startsWith('--') && a !== opt('--target-db'));
if (!which) { console.error('Usage: npm run restore -- <backup-name|path> [--target-db name] [--into-live --yes]'); process.exit(1); }

const dir = existsSync(which) ? path.resolve(which) : path.join(BACKUP_DIR, which);
const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const live = env.DB_DATABASE;
const intoLive = flag('--into-live');
if (intoLive && !flag('--yes')) { console.error('Refusing to overwrite the live database without --yes.'); process.exit(1); }
const target = intoLive ? live : (opt('--target-db') || `${live}_restore_check`);
if (!/^[A-Za-z0-9_]{1,64}$/.test(target)) { console.error('Invalid database name.'); process.exit(1); }
if (!intoLive && target === live) { console.error('Target equals the live database — use --into-live --yes to overwrite it on purpose.'); process.exit(1); }

// 1. integrity
for (const [file, meta] of Object.entries(manifest.files)) {
  const got = await sha256(path.join(dir, file));
  if (got !== meta.sha256) { console.error(`Checksum mismatch for ${file}`); process.exit(1); }
}

// 2. database
const exists = (await sql(`SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name='${target}'`)).trim() === '1';
if (exists && !intoLive) {
  const tables = Number((await sql(`SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='${target}'`)).trim());
  if (tables > 0) { console.error(`Target database "${target}" is not empty. Drop it first or choose another --target-db.`); process.exit(1); }
}
if (!exists) await sql(`CREATE DATABASE \`${target}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
await loadDump(path.join(dir, 'db.sql.gz'), target);
const counts = await tableCounts(target, KEY_TABLES);
const diff = KEY_TABLES.filter((t) => counts[t] !== manifest.counts[t]);

// 3. uploads
let uploadsDir;
if (intoLive) {
  const parent = path.dirname(UPLOADS_DIR);
  const aside = `${UPLOADS_DIR}.before-restore-${Date.now()}`;
  if (existsSync(UPLOADS_DIR)) renameSync(UPLOADS_DIR, aside); // keep the old files until you delete them yourself
  await tarExtract(path.join(dir, 'uploads.tar.gz'), parent);
  uploadsDir = UPLOADS_DIR;
  console.log(`Previous uploads moved to ${aside}`);
} else {
  uploadsDir = path.join(dir, 'restored-uploads');
  rmSync(uploadsDir, { recursive: true, force: true });
  mkdirSync(uploadsDir, { recursive: true });
  await tarExtract(path.join(dir, 'uploads.tar.gz'), uploadsDir);
  uploadsDir = path.join(uploadsDir, path.basename(UPLOADS_DIR));
}
const files = countFiles(uploadsDir);

console.log(`Restored ${manifest.name} into database "${target}" and ${uploadsDir}`);
console.log(`  rows: ${diff.length ? `MISMATCH in ${diff.map((t) => `${t} ${counts[t]}≠${manifest.counts[t]}`).join(', ')}` : `all ${KEY_TABLES.length} key tables match`}`);
console.log(`  files: ${files}/${manifest.uploads_files}`);
process.exit(diff.length || files !== manifest.uploads_files ? 2 : 0);
