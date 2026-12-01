// Shared helpers for backup / restore (MySQL dump + uploads archive). No Docker: uses mysqldump/mysql/tar on PATH.
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createGzip, createGunzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './directus.mjs';

export const CMS_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const env = loadEnv();
export const BACKUP_DIR = path.resolve(CMS_ROOT, env.BACKUP_DIR || '../backups');
export const UPLOADS_DIR = path.resolve(CMS_ROOT, env.STORAGE_LOCAL_ROOT || './uploads');
const bin = (name) => (env.MYSQL_BIN ? path.join(env.MYSQL_BIN, name) : name);

/** Connection args; the password goes through MYSQL_PWD so it never appears in the process list. */
export function mysqlArgs() {
  return { args: ['-h', env.DB_HOST || '127.0.0.1', '-P', String(env.DB_PORT || 3306), '-u', env.DB_USER || 'root'],
    childEnv: { ...process.env, MYSQL_PWD: env.DB_PASSWORD ?? '' } };
}

export function run(cmd, args, { input, output, childEnv, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: childEnv ?? process.env, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    p.stderr.on('data', (d) => { stderr += d; });
    const done = [];
    if (output) done.push(pipeline(p.stdout, ...output));
    else p.stdout.on('data', (d) => { stdout += d; });
    if (input) done.push(pipeline(...input, p.stdin));
    p.on('error', reject);
    p.on('close', async (code) => {
      try { await Promise.all(done); } catch (e) { return reject(e); }
      if (code !== 0) reject(new Error(`${cmd} exited ${code}: ${stderr.trim().split('\n').filter((l) => !/Using a password/.test(l)).slice(-3).join(' | ')}`));
      else resolve(stdout);
    });
  });
}

export async function sql(query, db) {
  const { args, childEnv } = mysqlArgs();
  return run(bin('mysql'), [...args, '-N', '-B', ...(db ? [db] : []), '-e', query], { childEnv });
}

export async function dumpDatabase(db, file) {
  const { args, childEnv } = mysqlArgs();
  await run(bin('mysqldump'), [...args, '--single-transaction', '--quick', '--routines', '--triggers', '--no-tablespaces',
    '--default-character-set=utf8mb4', '--set-gtid-purged=OFF', db], { childEnv, output: [createGzip({ level: 6 }), createWriteStream(file)] });
}

export async function loadDump(file, db) {
  const { args, childEnv } = mysqlArgs();
  await run(bin('mysql'), [...args, '--default-character-set=utf8mb4', db], { childEnv, input: [createReadStream(file), createGunzip()] });
}

export async function tableCounts(db, tables) {
  const out = {};
  for (const t of tables) out[t] = Number((await sql(`SELECT COUNT(*) FROM \`${t}\``, db)).trim());
  return out;
}

export async function sha256(file) {
  const h = createHash('sha256');
  await pipeline(createReadStream(file), h);
  return h.digest('hex');
}

export function countFiles(dir) {
  if (!existsSync(dir)) return 0;
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) n += countFiles(path.join(dir, e.name));
    else if (e.name !== '.gitkeep') n++;
  }
  return n;
}

export const KEY_TABLES = ['issues', 'articles', 'articles_content', 'pages', 'categories', 'directus_files', 'directus_folders',
  'directus_users', 'directus_roles', 'directus_policies', 'directus_permissions', 'directus_settings'];

/** tar with paths relative to cwd (GNU tar on Windows treats "C:" as a remote host). */
const rel = (from, to) => path.relative(from, to).split(path.sep).join('/') || '.';
export async function tarCreate(archive, parentDir, folderName) {
  await run('tar', ['-czf', rel(parentDir, archive), folderName], { cwd: parentDir });
}
export async function tarExtract(archive, targetDir) {
  await run('tar', ['-xzf', rel(targetDir, archive)], { cwd: targetDir });
}

export const isBackupName = (n) => /^\d{8}-\d{6}$/.test(n);
export const stamp = (d = new Date()) => d.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
export const sizeOf = (f) => (existsSync(f) ? statSync(f).size : 0);
