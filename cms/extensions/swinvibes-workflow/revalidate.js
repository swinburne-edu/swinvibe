// Tell the public site to purge its cache when published content changes (spec 6.3).
// Debounced: a burst of saves (e.g. publishing an issue publishes 16 articles) results in one call.
import { BLOCKS } from '../../scripts/lib/roles.mjs';

const ALWAYS = new Set(['settings', 'navigation', 'categories', 'tags', 'redirects', 'contributors']);
const STATUSFUL = new Set(['articles', 'issues', 'pages']);
const JUNCTIONS = new Set(['articles_content', 'articles_categories', 'articles_tags', 'articles_contributors', 'pages_content', 'block_gallery_files']);

export function createRevalidator({ env, logger, database, debounceMs = 1500, fetchImpl = fetch }) {
  const url = env.SITE_REVALIDATE_URL;
  const secret = env.SITE_REVALIDATE_SECRET;
  let timer = null;
  const reasons = new Set();
  const wasPublished = new Set(); // `${collection}:${id}` captured before update/delete

  async function send() {
    timer = null;
    const reason = [...reasons].slice(0, 20).join(', ');
    reasons.clear();
    if (!url || !secret) return;
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': secret },
        body: JSON.stringify({ reason }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) logger.warn(`[swinvibes] revalidate → ${res.status}`);
      else logger.info(`[swinvibes] site cache revalidated (${reason})`);
    } catch (e) {
      logger.warn(`[swinvibes] revalidate failed: ${e.message}`);
    }
  }

  function schedule(reason) {
    reasons.add(reason);
    if (timer) clearTimeout(timer);
    timer = setTimeout(send, debounceMs);
  }

  /** Called from filters (before the change) so unpublishing / deleting a published item is noticed. */
  async function remember(collection, keys) {
    if (!STATUSFUL.has(collection) || !keys?.length) return;
    const rows = await database(collection).whereIn('id', keys).select('id', 'status');
    for (const r of rows) if (r.status === 'published') wasPublished.add(`${collection}:${r.id}`);
  }

  /** Called from actions (after the change). */
  async function changed(collection, keys = []) {
    try {
      if (ALWAYS.has(collection)) return schedule(collection);
      if (STATUSFUL.has(collection)) {
        const before = keys.filter((k) => wasPublished.delete(`${collection}:${k}`));
        const now = keys.length ? await database(collection).whereIn('id', keys).where('status', 'published').pluck('id') : [];
        if (before.length || now.length) schedule(`${collection} ${[...new Set([...before, ...now])].join(',')}`);
        return;
      }
      if (BLOCKS.includes(collection)) {
        const parents = await database('articles_content as j').join('articles as a', 'a.id', 'j.articles_id')
          .where('j.collection', collection).whereIn('j.item', keys.map(String)).where('a.status', 'published').pluck('a.id');
        if (parents.length) schedule(`articles ${parents.join(',')} (blocks)`);
        return;
      }
      if (JUNCTIONS.has(collection)) schedule(collection); // cheap & safe: junction edits are rare outside article saves
    } catch (e) {
      logger.warn(`[swinvibes] revalidate check failed: ${e.message}`);
    }
  }

  return { remember, changed, schedule, flush: send, enabled: Boolean(url && secret) };
}
