// Production readiness checklist (Sprint 7). Reads cms/.env, site/.env and the running Directus; exit 1 if anything fails.
// Usage (on the server, Directus running): npm run check:prod
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { connect, loadEnv } from './lib/directus.mjs';
import { ROLES } from './lib/roles.mjs';

const env = loadEnv();
const { api, base, root } = await connect();
const siteEnvFile = path.join(root, '..', 'site', '.env');
const siteEnv = {};
if (existsSync(siteEnvFile)) {
  for (const line of readFileSync(siteEnvFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) siteEnv[m[1]] = m[2];
  }
}

const rows = [];
const check = (group, label, ok, hint = '') => rows.push({ group, label, ok: Boolean(ok), hint });
const placeholder = (v) => !v || /change-me/i.test(v);
const truthy = (v) => String(v).toLowerCase() === 'true';

// --- CMS environment
check('CMS', 'PUBLIC_URL dùng HTTPS', /^https:\/\//.test(env.PUBLIC_URL ?? ''), env.PUBLIC_URL);
check('CMS', 'Directus chỉ nghe localhost (HOST=127.0.0.1)', ['127.0.0.1', 'localhost', '::1'].includes(env.HOST), env.HOST);
check('CMS', 'SECRET ≥ 32 ký tự, không phải giá trị mẫu', !placeholder(env.SECRET) && (env.SECRET ?? '').length >= 32);
check('CMS', 'ADMIN_EMAIL là email thật', !placeholder(env.ADMIN_EMAIL) && !/@example\.(com|org)$/i.test(env.ADMIN_EMAIL ?? ''), env.ADMIN_EMAIL);
check('CMS', 'MySQL không dùng root, có mật khẩu ≥ 12 ký tự', env.DB_USER !== 'root' && (env.DB_PASSWORD ?? '').length >= 12 && !placeholder(env.DB_PASSWORD), `user=${env.DB_USER}`);
check('CMS', 'Bắt buộc 2FA (SV_ENFORCE_TFA=true)', truthy(env.SV_ENFORCE_TFA));
check('CMS', 'Bật giới hạn tần suất (RATE_LIMITER_ENABLED=true)', truthy(env.RATE_LIMITER_ENABLED));
check('CMS', 'Cookie phiên/refresh chỉ qua HTTPS', truthy(env.SESSION_COOKIE_SECURE) && truthy(env.REFRESH_TOKEN_COOKIE_SECURE));
check('CMS', 'CORS tắt hoặc giới hạn origin', !truthy(env.CORS_ENABLED) || !['*', 'true', ''].includes(String(env.CORS_ORIGIN ?? '')), `CORS_ENABLED=${env.CORS_ENABLED} ORIGIN=${env.CORS_ORIGIN}`);
check('CMS', 'LOG_LEVEL không phải debug/trace', !['debug', 'trace'].includes(env.LOG_LEVEL), env.LOG_LEVEL);
check('CMS', 'Danh sách loại file upload không có SVG', !/svg/i.test(env.FILES_MIME_TYPE_ALLOW_LIST ?? ''));

// --- Site environment & shared secrets
check('Site', 'Có site/.env', existsSync(siteEnvFile));
check('Site', 'NUXT_PUBLIC_SITE_URL dùng HTTPS', /^https:\/\//.test(siteEnv.NUXT_PUBLIC_SITE_URL ?? ''), siteEnv.NUXT_PUBLIC_SITE_URL);
check('Site', 'Token site = SITE_READER_TOKEN của CMS', siteEnv.NUXT_DIRECTUS_TOKEN && siteEnv.NUXT_DIRECTUS_TOKEN === env.SITE_READER_TOKEN);
check('Site', 'Secret revalidate ≥ 24 ký tự và khớp hai bên', (env.SITE_REVALIDATE_SECRET ?? '').length >= 24 && env.SITE_REVALIDATE_SECRET === siteEnv.NUXT_REVALIDATE_SECRET && !placeholder(env.SITE_REVALIDATE_SECRET));
check('Site', 'Webhook revalidate gọi qua localhost', /^http:\/\/(127\.0\.0\.1|localhost)/.test(env.SITE_REVALIDATE_URL ?? ''), env.SITE_REVALIDATE_URL);

// --- Live Directus state
const settings = await api('GET', '/settings?fields=auth_password_policy,auth_login_attempts,public_registration');
check('Directus', 'Chính sách mật khẩu được đặt', Boolean(settings.auth_password_policy));
check('Directus', 'Khoá tài khoản khi sai mật khẩu nhiều lần (≤ 5)', settings.auth_login_attempts && settings.auth_login_attempts <= 5, String(settings.auth_login_attempts));
check('Directus', 'Tắt tự đăng ký', settings.public_registration === false);
const policies = await api('GET', '/policies?limit=-1&fields=id,name,admin_access,enforce_tfa');
const tfaTargets = policies.filter((p) => p.admin_access || p.name === ROLES.EIC);
check('Directus', '2FA bật cho Administrator + Tổng biên tập', tfaTargets.length >= 2 && tfaTargets.every((p) => p.enforce_tfa), tfaTargets.map((p) => `${p.name}:${p.enforce_tfa}`).join(', '));
const pub = policies.find((p) => p.name === '$t:public_label');
const pubPerms = pub ? await api('GET', `/permissions?filter[policy][_eq]=${pub.id}&limit=-1&fields=id`) : [];
check('Directus', 'Vai trò Public không có quyền nào', pubPerms.length === 0, `${pubPerms.length} quyền`);
const anon = await fetch(`${base}/files?limit=1`);
check('Directus', 'Khách không liệt kê được file (GET /files → 403)', anon.status === 403, String(anon.status));
const testUsers = await api('GET', '/users?filter[email][_starts_with]=sv-&filter[email][_ends_with]=@example.com&fields=email&limit=-1');
check('Directus', 'Không còn user test sv-*@example.com', testUsers.length === 0, testUsers.map((u) => u.email).join(', '));

// --- Backups
const backupDir = path.resolve(root, env.BACKUP_DIR || '../backups');
const latest = existsSync(backupDir) ? readdirSync(backupDir).filter((n) => /^\d{8}-\d{6}$/.test(n)).sort().at(-1) : null;
const ageH = latest ? (Date.now() - statSync(path.join(backupDir, latest)).mtimeMs) / 3.6e6 : Infinity;
check('Sao lưu', 'Có bản sao lưu trong 26 giờ qua', ageH < 26, latest ? `${latest} (${ageH.toFixed(1)} giờ trước)` : 'chưa có');

// --- report
let group = '';
for (const r of rows) {
  if (r.group !== group) { group = r.group; console.log(`\n${group}`); }
  console.log(`  ${r.ok ? '✔' : '✘'} ${r.label}${!r.ok && r.hint ? `  — ${r.hint}` : ''}`);
}
const failed = rows.filter((r) => !r.ok).length;
console.log(`\n${rows.length - failed}/${rows.length} mục đạt${failed ? ` — CHƯA sẵn sàng production (${failed} mục cần xử lý)` : ' — sẵn sàng production'}`);
process.exit(failed ? 1 : 0);
