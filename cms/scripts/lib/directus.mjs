// Minimal Directus REST helper for setup/seed/test scripts (local dev).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function loadEnv() {
  const env = {};
  for (const line of readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

export const baseUrl = (env = loadEnv()) => process.env.DIRECTUS_URL || env.PUBLIC_URL || 'http://localhost:8055';

export async function login(base, email, password) {
  const res = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`Login failed for ${email}: ${res.status} ${await res.text()}`);
  return (await res.json()).data.access_token;
}

/** REST client bound to a token (null = anonymous/public). Throws Error with .status on non-2xx. */
export function client(base, token) {
  return async function api(method, url, body) {
    const isForm = body instanceof FormData;
    const r = await fetch(`${base}${url}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
    const text = await r.text();
    const json = text ? JSON.parse(text) : {};
    if (!r.ok) {
      const err = new Error(`${method} ${url} → ${r.status}: ${JSON.stringify(json.errors ?? json)}`);
      err.status = r.status;
      err.body = json;
      throw err;
    }
    return json.data;
  };
}

export async function connect() {
  const env = loadEnv();
  const base = baseUrl(env);
  const token = await login(base, env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
  return { api: client(base, token), base, root, env };
}
