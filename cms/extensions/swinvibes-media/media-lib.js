// Pure media helpers (no Directus imports) — unit-tested in tests/media.test.mjs.

/** Detect file type from magic bytes. Returns a MIME type or null. */
export function sniffType(buf) {
  if (!buf || buf.length < 4) return null;
  const b = (i) => buf[i];
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  // PDF header may be preceded by up to 1 KB of junk per spec
  const head = buf.toString('latin1', 0, Math.min(buf.length, 1024));
  if (head.includes('%PDF-')) return 'application/pdf';
  return null;
}

/** Types we can verify; anything else declared is left to Directus' allow-list. */
export const VERIFIABLE = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

/** True when the declared MIME type is verifiable and the bytes do not match it. */
export function isSpoofed(declared, buf) {
  if (!VERIFIABLE.has(declared)) return false;
  return sniffType(buf) !== declared;
}

export const pad2 = (n) => String(n ?? '').padStart(2, '0');

export function issueFolderName(issue) {
  return `Số ${pad2(issue.number)}${issue.month_label ? ` – ${issue.month_label}` : ''}`;
}

export const SUBFOLDERS = { images: 'Ảnh', pdf: 'PDF', pages: 'Trang flipbook' };

/** Build the flipbook_pages JSON entry for one rendered page. */
export function pageEntry(page, imageId, thumbId, width, height) {
  return { page, image: imageId, thumb: thumbId, width, height };
}

/** All file ids referenced by a flipbook_pages value (array or JSON string). */
export function pageFileIds(value) {
  let pages = value;
  if (typeof pages === 'string') {
    try { pages = JSON.parse(pages); } catch { return []; }
  }
  if (!Array.isArray(pages)) return [];
  return pages.flatMap((p) => [p?.image, p?.thumb]).filter(Boolean);
}
