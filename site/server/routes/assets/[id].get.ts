// Image/PDF proxy: browsers never talk to the CMS. The file is fetched with the server-only Site Reader token.
// Only well-formed UUIDs and the CMS's named presets are accepted (no arbitrary transforms).
import { Readable } from 'node:stream';

const PRESETS = new Set(['thumb', 'card', 'content', 'hero', 'cover', 'og']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  if (!UUID.test(id)) throw createError({ statusCode: 404, statusMessage: 'Not found' });
  const q = getQuery(event);
  const key = typeof q.key === 'string' ? q.key : undefined;
  if (key && !PRESETS.has(key)) throw createError({ statusCode: 400, statusMessage: 'Unknown preset' });
  const download = 'download' in q;

  const c = useRuntimeConfig();
  const url = new URL(`/assets/${id}`, c.directusUrl);
  if (key) url.searchParams.set('key', key);
  if (download) url.searchParams.set('download', '');

  const res = await fetch(url, { headers: { Authorization: `Bearer ${c.directusToken}` }, signal: AbortSignal.timeout(30000) }).catch(() => null);
  if (!res || !res.ok || !res.body) throw createError({ statusCode: res?.status === 403 || res?.status === 404 ? 404 : 502, statusMessage: 'Not found' });

  for (const h of ['content-type', 'content-length', 'content-disposition', 'last-modified', 'etag']) {
    const v = res.headers.get(h);
    if (v) setHeader(event, h, v);
  }
  setHeader(event, 'Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
  setHeader(event, 'X-Content-Type-Options', 'nosniff');
  return sendStream(event, Readable.fromWeb(res.body as any));
});
