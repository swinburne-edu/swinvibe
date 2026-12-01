// Backup: MySQL dump (gzip) + uploads archive + schema snapshot + manifest with checksums and row counts.
// Keeps the newest BACKUP_KEEP backups (default 14). Usage: npm run backup
// Schedule daily on Linux:  0 2 * * *  cd /srv/swinvibe/cms && npm run backup >> /var/log/swinvibe-backup.log 2>&1
import { mkdirSync, copyFileSync, writeFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import { env, BACKUP_DIR, UPLOADS_DIR, CMS_ROOT, KEY_TABLES, dumpDatabase, tableCounts, sha256, countFiles, tarCreate, isBackupName, stamp, sizeOf } from './lib/backup-lib.mjs';

const t0 = Date.now();
const name = stamp();
const dir = path.join(BACKUP_DIR, name);
mkdirSync(dir, { recursive: true });
const db = env.DB_DATABASE;

const dbFile = path.join(dir, 'db.sql.gz');
await dumpDatabase(db, dbFile);

const upFile = path.join(dir, 'uploads.tar.gz');
await tarCreate(upFile, path.dirname(UPLOADS_DIR), path.basename(UPLOADS_DIR));

const snap = path.join(CMS_ROOT, 'schema', 'snapshot.yaml');
if (existsSync(snap)) copyFileSync(snap, path.join(dir, 'snapshot.yaml'));

const manifest = {
  name, created_at: new Date().toISOString(), database: db,
  counts: await tableCounts(db, KEY_TABLES),
  uploads_files: countFiles(UPLOADS_DIR),
  files: {
    'db.sql.gz': { bytes: sizeOf(dbFile), sha256: await sha256(dbFile) },
    'uploads.tar.gz': { bytes: sizeOf(upFile), sha256: await sha256(upFile) },
  },
};
writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));

// retention: only touch folders that look like our backups
const keep = Number(env.BACKUP_KEEP ?? 14);
const all = readdirSync(BACKUP_DIR).filter(isBackupName).sort();
const removed = all.slice(0, Math.max(0, all.length - keep));
for (const old of removed) rmSync(path.join(BACKUP_DIR, old), { recursive: true, force: true });

const mb = (b) => (b / 1048576).toFixed(1);
console.log(`Backup ${name} → ${dir}`);
console.log(`  db.sql.gz ${mb(manifest.files['db.sql.gz'].bytes)} MB · uploads.tar.gz ${mb(manifest.files['uploads.tar.gz'].bytes)} MB (${manifest.uploads_files} files)`);
console.log(`  ${(Date.now() - t0) / 1000}s · kept ${Math.min(all.length, keep)} backups${removed.length ? `, removed ${removed.join(', ')}` : ''}`);
