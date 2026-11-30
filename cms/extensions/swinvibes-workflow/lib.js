// Pure workflow rules (no Directus imports) — unit-tested in tests/workflow.test.mjs.

export const ARTICLE_TRANSITIONS = {
  draft: ['in_review'],
  in_review: ['draft', 'changes_requested', 'approved'],
  changes_requested: ['in_review', 'draft'],
  approved: ['published', 'in_review', 'draft'],
  published: ['archived', 'draft'],
  archived: ['draft'],
};
// Only Tổng biên tập / Admin may move an article into these states.
export const ARTICLE_PRIVILEGED_TARGETS = new Set(['changes_requested', 'approved', 'published', 'archived']);
// Tổng biên tập may approve/publish directly from these states (skipping review).
const EIC_SHORTCUTS = { draft: ['approved', 'published'], changes_requested: ['approved', 'published'], in_review: ['published'] };

export const ISSUE_TRANSITIONS = {
  planning: ['in_production'],
  in_production: ['planning', 'ready'],
  ready: ['in_production', 'published'],
  published: ['archived', 'ready'],
  archived: ['planning'],
};
export const ISSUE_PRIVILEGED_TARGETS = new Set(['ready', 'published', 'archived']);

/**
 * @param {'article'|'issue'} kind
 * @param {string} from current status
 * @param {string} to requested status
 * @param {'admin'|'eic'|'staff'} level
 * @returns {string|null} error message (Vietnamese) or null when allowed
 */
export function checkTransition(kind, from, to, level) {
  if (from === to || level === 'admin') return null;
  const map = kind === 'article' ? ARTICLE_TRANSITIONS : ISSUE_TRANSITIONS;
  const privileged = kind === 'article' ? ARTICLE_PRIVILEGED_TARGETS : ISSUE_PRIVILEGED_TARGETS;
  if (!map[from]) return `Trạng thái hiện tại không hợp lệ: ${from}`;
  if (!(to in map)) return `Trạng thái không hợp lệ: ${to}`;
  if (level !== 'eic' && privileged.has(to)) return `Chỉ Tổng biên tập được chuyển sang "${to}".`;
  const allowed = map[from].includes(to) || (level === 'eic' && kind === 'article' && (EIC_SHORTCUTS[from] ?? []).includes(to));
  return allowed ? null : `Không thể chuyển từ "${from}" sang "${to}".`;
}

/** Article states in which staff (non-EIC) may still edit content blocks. */
export function staffCanEditArticle(status, isContributor) {
  return isContributor ? ['draft', 'changes_requested'].includes(status) : ['draft', 'in_review', 'changes_requested'].includes(status);
}

export function slugify(input, max = 160) {
  return String(input ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

const SKIP_KEYS = new Set(['id', 'collection', 'file', 'layout', 'size', 'style', 'event_date', 'url', 'sort']);

/** Collect human text from article header fields + resolved M2A blocks. */
export function extractText(article) {
  const parts = [article.title, article.kicker, article.deck, article.hero_caption];
  const walk = (v, key) => {
    if (v == null || SKIP_KEYS.has(key)) return;
    if (typeof v === 'string') parts.push(v);
    else if (Array.isArray(v)) v.forEach((x) => walk(x));
    else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  for (const row of article.content ?? []) walk(row?.item);
  return parts.filter(Boolean).join('\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ' ')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').trim();
}

export function readingMinutes(text, wpm = 200) {
  const words = (text.match(/\S+/g) ?? []).length;
  return Math.max(1, Math.round(words / wpm));
}
