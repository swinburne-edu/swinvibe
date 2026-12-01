// Sprint 7 — security checks against a running Directus: password policy, account lockout, no self-registration,
// nothing readable anonymously. Creates and removes temporary users sv-sec-*@example.com.
// Usage: npm run test:security
import { randomBytes } from 'node:crypto';
import { connect } from './lib/directus.mjs';

const { api: admin, base } = await connect();
let pass = 0, fail = 0;
const results = [];
async function step(name, fn) {
  try { await fn(); pass++; results.push(`  ✔ ${name}`); }
  catch (e) { fail++; results.push(`  ✘ ${name}\n      ${e.message || e.stack}`); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
const tag = Date.now().toString(36);
const created = [];
const strong = () => `Sv-${randomBytes(12).toString('base64url')}9`;
const loginStatus = async (email, password) => (await fetch(`${base}/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
})).status;

try {
  await step('Mật khẩu yếu bị từ chối (< 12 ký tự, hoặc chỉ toàn chữ)', async () => {
    for (const pw of ['short1!', 'onlylettersonlyletters']) {
      try {
        const u = await admin('POST', '/users', { email: `sv-sec-weak-${tag}-${pw.length}@example.com`, password: pw, status: 'active' });
        created.push(u.id);
        throw new Error(`weak password "${pw}" accepted`);
      } catch (e) { ok(e.status === 400, `"${pw}" → ${e.status}: ${e.message}`); }
    }
  });

  let email, password;
  await step('Mật khẩu đủ mạnh được chấp nhận và đăng nhập được', async () => {
    email = `sv-sec-lock-${tag}@example.com`;
    password = strong();
    const u = await admin('POST', '/users', { email, password, status: 'active' });
    created.push(u.id);
    ok((await loginStatus(email, password)) === 200, 'cannot log in');
  });

  await step('Sai mật khẩu quá 5 lần (lần sai thứ 6) → tài khoản bị khoá; đúng mật khẩu cũng không vào được', async () => {
    for (let i = 0; i < 6; i++) await loginStatus(email, 'Wrong-password-123');
    const [u] = await admin('GET', `/users?filter[email][_eq]=${email}&fields=status`);
    ok(u.status === 'suspended', `status ${u.status}`);
    ok((await loginStatus(email, password)) !== 200, 'suspended user can still log in');
  });

  await step('Không cho tự đăng ký tài khoản', async () => {
    const r = await fetch(`${base}/users/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `sv-sec-reg-${tag}@example.com`, password: strong() }),
    });
    ok(r.status >= 400, `register → ${r.status}`);
    const found = await admin('GET', `/users?filter[email][_eq]=sv-sec-reg-${tag}@example.com&fields=id`);
    ok(found.length === 0, 'user was created');
  });

  await step('Khách không đăng nhập không đọc được gì từ CMS', async () => {
    const paths = ['/items/issues', '/items/articles', '/items/settings', '/files', '/users', '/roles', '/policies', '/permissions',
      '/folders', '/notifications', '/activity', '/revisions', '/assets/744a7497-d81e-4121-ba38-e7c941d461c3'];
    const leaks = [];
    for (const p of paths) {
      const r = await fetch(base + p);
      if (r.status !== 403 && r.status !== 401) leaks.push(`${p} → ${r.status}`);
    }
    ok(!leaks.length, leaks.join(', '));
  });

  await step('Cài đặt bảo mật đã áp dụng (mật khẩu, số lần đăng nhập sai, đăng ký)', async () => {
    const s = await admin('GET', '/settings?fields=auth_password_policy,auth_login_attempts,public_registration');
    ok(s.auth_password_policy && s.auth_login_attempts <= 5 && s.public_registration === false, JSON.stringify(s));
  });
} finally {
  const extra = await admin('GET', `/users?filter[email][_starts_with]=sv-sec-&fields=id`).catch(() => []);
  const ids = [...new Set([...created, ...extra.map((u) => u.id)])];
  if (ids.length) await admin('DELETE', '/users', ids).catch((e) => console.warn('cleanup users:', e.message));
}

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
