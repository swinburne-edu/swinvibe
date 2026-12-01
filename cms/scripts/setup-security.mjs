// Sprint 7 — security settings (idempotent). Usage: Directus running, then `npm run setup:security`.
//  - password policy for every new/changed password
//  - lock an account after N failed logins (Directus suspends the user)
//  - no public self-registration
//  - 2FA required for Administrator + Tổng biên tập when SV_ENFORCE_TFA=true (production)
import { connect } from './lib/directus.mjs';
import { ROLES } from './lib/roles.mjs';

const { api, env } = await connect();
const enforceTfa = env.SV_ENFORCE_TFA === 'true';

// ≥ 12 characters, at least one letter and one non-letter (digit or symbol)
const PASSWORD_POLICY = '/^(?=.*[A-Za-z])(?=.*[^A-Za-z]).{12,}$/';
const LOGIN_ATTEMPTS = Number(env.SV_LOGIN_ATTEMPTS ?? 5);

await api('PATCH', '/settings', {
  auth_password_policy: PASSWORD_POLICY,
  auth_login_attempts: LOGIN_ATTEMPTS,
  public_registration: false,
});

const policies = await api('GET', '/policies?limit=-1&fields=id,name,admin_access,enforce_tfa');
const targets = policies.filter((p) => p.admin_access || p.name === ROLES.EIC);
for (const p of targets) await api('PATCH', `/policies/${p.id}`, { enforce_tfa: enforceTfa });

console.log(`Password policy ≥12 chars (letter + non-letter); lock after ${LOGIN_ATTEMPTS} failed logins; public registration off.`);
console.log(`2FA enforced for: ${targets.map((p) => p.name).join(', ')} → ${enforceTfa ? 'ON' : 'OFF (dev — set SV_ENFORCE_TFA=true in production)'}`);
