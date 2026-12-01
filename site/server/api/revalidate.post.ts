// Called by the CMS when published content changes. Purges every cached page and API response.
import { timingSafeEqual } from 'node:crypto';

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export default defineEventHandler(async (event) => {
  const secret = useRuntimeConfig().revalidateSecret;
  const given = getHeader(event, 'x-revalidate-secret') ?? '';
  if (!secret || !same(given, secret)) throw createError({ statusCode: 401, statusMessage: 'Unauthorized' });
  // Nitro stores route/handler caches under "cache:*" in the root storage. prefixStorage(...).clear() does not
  // remove them with the in-memory driver, so delete key by key and verify nothing is left.
  const root = useStorage();
  const keys = await root.getKeys('cache');
  await Promise.all(keys.map((k) => root.removeItem(k)));
  const left = (await root.getKeys('cache')).length;
  if (left) console.warn(`[revalidate] ${left} cache entries could not be removed`);
  const body = await readBody(event).catch(() => ({}));
  console.info(`[revalidate] cleared ${keys.length} cache entries`, body?.reason ?? '');
  return { ok: left === 0, cleared: keys.length, left, at: new Date().toISOString() };
});
