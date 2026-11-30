// Pre-publish checklist for an issue (spec 6.4). Pure function over a data snapshot — unit-tested in tests/readiness.test.mjs.
//
// snapshot = {
//   issue:    { id, title, page_count, cover_image, pdf_file, flipbook_status },
//   articles: [{ id, position, title, slug, status, layout, kicker, deck, section_label, hero_image,
//                content: [{ collection, item: {...} }] }],
//   files:    { [fileId]: { description, type } }
// }
// returns { ok, errors: Issue[], warnings: Issue[] } where Issue = { code, message, articleId?, position? }

const LOCKED_OK = new Set(['approved', 'published']);
const NO_HEADER_LAYOUTS = new Set(['cover', 'contact']);
const SAFE_HREF = /^(https?:\/\/[^\s]+|\/(?!\/)[^\s]*|#[^\s]*|mailto:[^\s]+|tel:[^\s]+)$/i;

function collectFileIds(article) {
  const ids = [];
  if (article.hero_image) ids.push(article.hero_image);
  for (const row of article.content ?? []) {
    const item = row?.item ?? {};
    if (row.collection === 'block_image' && item.file) ids.push(typeof item.file === 'object' ? item.file.id : item.file);
    if (row.collection === 'block_gallery') {
      for (const g of item.images ?? []) {
        const id = typeof g === 'object' ? (g.directus_files_id?.id ?? g.directus_files_id) : g;
        if (id) ids.push(id);
      }
    }
  }
  return ids;
}

/** href values that are empty, script/data URLs, or otherwise malformed. */
export function badLinks(html) {
  const out = [];
  const re = /href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let m;
  while ((m = re.exec(String(html ?? '')))) {
    const href = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (!href || !SAFE_HREF.test(href)) out.push(href || '(trống)');
  }
  return out;
}

function stringsOf(value, acc = []) {
  if (typeof value === 'string') acc.push(value);
  else if (Array.isArray(value)) value.forEach((v) => stringsOf(v, acc));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => stringsOf(v, acc));
  return acc;
}

export function checkIssueReadiness({ issue, articles = [], files = {} }) {
  const errors = [];
  const warnings = [];
  const err = (code, message, extra = {}) => errors.push({ code, message, ...extra });
  const warn = (code, message, extra = {}) => warnings.push({ code, message, ...extra });
  const altMissing = (id) => !files[id] || !String(files[id].description ?? '').trim();

  if (!issue) return { ok: false, errors: [{ code: 'issue_missing', message: 'Không tìm thấy số báo.' }], warnings };

  // issue-level
  if (!String(issue.title ?? '').trim()) err('issue_title', 'Số báo chưa có tiêu đề bìa.');
  if (!issue.cover_image) err('cover_missing', 'Chưa có ảnh bìa.');
  else if (altMissing(issue.cover_image)) err('cover_alt', 'Ảnh bìa chưa có mô tả (alt).');
  if (!issue.pdf_file) err('pdf_missing', 'Chưa gắn file PDF của số.');
  else if (issue.flipbook_status !== 'done') {
    err('flipbook_not_ready', issue.flipbook_status === 'error'
      ? 'Tạo bản lật trang bị lỗi — kiểm tra lại PDF.'
      : 'Bản lật trang chưa tạo xong.');
  }

  // pages
  const active = articles.filter((a) => a.status !== 'archived');
  if (!active.length) err('no_articles', 'Số báo chưa có bài nào.');
  const maxPos = Math.max(0, ...active.map((a) => a.position ?? 0));
  const pageCount = issue.page_count || maxPos;
  const byPos = new Map();
  for (const a of active) {
    if (a.position == null) { err('no_position', `Bài "${a.title}" chưa được xếp trang.`, { articleId: a.id }); continue; }
    if (a.position < 1 || a.position > pageCount) err('position_range', `Bài "${a.title}" ở trang ${a.position}, ngoài phạm vi 1–${pageCount}.`, { articleId: a.id, position: a.position });
    byPos.set(a.position, [...(byPos.get(a.position) ?? []), a]);
  }
  for (const [pos, list] of byPos) {
    if (list.length > 1) err('position_duplicate', `Trang ${pos} có ${list.length} bài: ${list.map((a) => `"${a.title}"`).join(', ')}.`, { position: pos });
  }
  for (let p = 1; p <= pageCount; p++) {
    if (!byPos.has(p)) err('page_empty', `Trang ${p} chưa có bài.`, { position: p });
  }

  // articles
  const slugs = new Map();
  for (const a of active) {
    const ctx = { articleId: a.id, position: a.position };
    const name = a.title || `#${a.id}`;
    if (!LOCKED_OK.has(a.status)) err('article_not_approved', `Bài "${name}" chưa được duyệt (đang: ${a.status}).`, ctx);
    if (!String(a.title ?? '').trim()) err('article_title', `Bài #${a.id} chưa có tiêu đề.`, ctx);
    if (!a.slug) err('article_slug', `Bài "${name}" chưa có đường dẫn (slug).`, ctx);
    else slugs.set(a.slug, [...(slugs.get(a.slug) ?? []), a]);
    if (!NO_HEADER_LAYOUTS.has(a.layout)) {
      if (!a.kicker) warn('article_kicker', `Bài "${name}" chưa có dòng giới thiệu (kicker).`, ctx);
      if (!a.deck) warn('article_deck', `Bài "${name}" chưa có sapo.`, ctx);
      if (!a.section_label) warn('article_section', `Bài "${name}" chưa có chuyên mục chân trang.`, ctx);
    }
    if (!(a.content ?? []).length && !NO_HEADER_LAYOUTS.has(a.layout)) warn('article_empty', `Bài "${name}" chưa có khối nội dung.`, ctx);
    const missingAlt = collectFileIds(a).filter(altMissing);
    if (missingAlt.length) err('image_alt', `Bài "${name}" có ${missingAlt.length} ảnh chưa có mô tả (alt).`, { ...ctx, files: missingAlt });
    const links = stringsOf((a.content ?? []).map((r) => r.item)).flatMap(badLinks);
    if (links.length) err('bad_link', `Bài "${name}" có liên kết không hợp lệ: ${links.slice(0, 3).join(', ')}.`, ctx);
  }
  for (const [slug, list] of slugs) {
    if (list.length > 1) err('slug_duplicate', `Đường dẫn "${slug}" bị trùng giữa ${list.length} bài.`);
  }

  return { ok: errors.length === 0, errors, warnings };
}
