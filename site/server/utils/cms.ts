// Server-only Directus client. Uses the Site Reader token, whose permissions only expose
// published content that has reached its publish time (enforced by Directus, not here).
import sanitizeHtml from 'sanitize-html';

type Query = Record<string, unknown>;

function toParams(q: Query = {}) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) out[k] = v.join(',');
    else if (typeof v === 'object') out[k] = JSON.stringify(v);
    else out[k] = String(v);
  }
  return out;
}

export async function cms<T = any>(path: string, query?: Query): Promise<T> {
  const c = useRuntimeConfig();
  const res = await $fetch<{ data: T }>(path, {
    baseURL: c.directusUrl,
    query: toParams(query),
    headers: { Authorization: `Bearer ${c.directusToken}` },
    retry: 1,
    timeout: 10000,
  });
  return res.data;
}

const BLOCKS = ['block_section', 'block_two_columns', 'block_image', 'block_gallery', 'block_callout',
  'block_pull_quote', 'block_list', 'block_event', 'block_embed', 'block_contact'];

/** Resolve M2A blocks explicitly per collection (item.* would return gallery junction ids). */
export const CONTENT_FIELDS = [
  'content.collection',
  ...BLOCKS.filter((b) => !['block_gallery', 'block_image'].includes(b)).map((b) => `content.item:${b}.*`),
  'content.item:block_gallery.id', 'content.item:block_gallery.layout', 'content.item:block_gallery.caption',
  'content.item:block_gallery.images.directus_files_id.id', 'content.item:block_gallery.images.directus_files_id.description',
  'content.item:block_gallery.images.directus_files_id.width', 'content.item:block_gallery.images.directus_files_id.height',
  'content.item:block_image.*', 'content.item:block_image.file.id', 'content.item:block_image.file.description',
];

export const CARD_FIELDS = ['id', 'position', 'slug', 'title', 'kicker', 'deck', 'excerpt', 'section_label', 'layout',
  'reading_minutes', 'published_at', 'hero_image.id', 'hero_image.description'];

export const ISSUE_CARD_FIELDS = ['id', 'number', 'slug', 'title', 'tagline', 'month_label', 'published_at',
  'cover_image.id', 'cover_image.description', 'page_count'];

const RICH = {
  allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'a', 'ul', 'ol', 'li', 'blockquote'],
  allowedAttributes: { a: ['href', 'title', 'rel', 'target'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) },
};
export const sanitizeRich = (html?: string | null) => sanitizeHtml(String(html ?? ''), RICH);

/** Sanitize every rich-text field of the blocks so pages can render them with v-html safely. */
export function sanitizeBlocks(content: any[] = []) {
  return content.map((row) => {
    const item = { ...(row?.item ?? {}) };
    for (const k of ['body', 'left_body', 'right_body']) if (k in item) item[k] = sanitizeRich(item[k]);
    return { collection: row?.collection, item };
  });
}

/** Cached JSON handler; the CMS webhook clears the whole cache storage on publish. */
export const cachedHandler = <T>(name: string, fn: (event: any) => Promise<T>) =>
  defineCachedEventHandler(fn, { name, maxAge: 60 * 60, swr: true, getKey: (event) => event.path });

export const notFound = (what = 'Không tìm thấy nội dung') => createError({ statusCode: 404, statusMessage: what });
