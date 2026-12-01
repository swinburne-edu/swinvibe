// Turn the text items + image boxes of one SWIN VIBES PDF page into an article draft.
// Pure & deterministic — unit-tested in tests/pdf-parse.test.mjs.
//
// page  = { number, width, height, items: [{ x, y, size, str, font, w? }], images: [{ ref, x, y, w, h }], tone? }
//         (y grows downward, measured to the text baseline / image top; font = pdf.js font id)
// result = { position, layout, bg_tone, kicker, title, deck, section_label, hero, hero_caption,
//            cover_topics?, blocks: [{ collection, item }], warnings: [] }
//   image references in the result are the page image `ref`s (resolved to file ids by the caller).

const HEADER_MAX_Y = 62;
const FOOTER_MIN_Y = 790;
const isUpper = (s) => /[A-Z]/.test(s) && s === s.toUpperCase();
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const estimateWidth = (it) => it.w ?? it.str.length * it.size * 0.55;

/** The page's bold font = the font used by its largest text (title / masthead). */
export function boldFontOf(items) {
  return [...items].sort((a, b) => b.size - a.size)[0]?.font;
}

/** Group items sharing a baseline into lines (left → right), then lines top → bottom. */
export function toLines(items, tol = 2, gutterX = null) {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  const crossesGutter = (l, it) => gutterX != null && l.x < gutterX && it.x >= gutterX;
  for (const it of sorted) {
    const line = lines.find((l) => near(l.y, it.y, tol) && near(l.size, it.size, 0.6) && l.bold === it.bold
      && it.x > l.xEnd - 2 && it.x - l.xEnd < 40 && !crossesGutter(l, it));
    if (line) {
      line.parts.push(it);
      line.xEnd = it.x + estimateWidth(it);
    } else {
      lines.push({ y: it.y, x: it.x, xEnd: it.x + estimateWidth(it), size: it.size, bold: it.bold, parts: [it] });
    }
  }
  for (const l of lines) l.text = clean(l.parts.sort((a, b) => a.x - b.x).map((p) => p.str).join(' '));
  return lines.filter((l) => l.text).sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Join consecutive lines into paragraphs; a gap larger than ~2.3× font size starts a new paragraph. */
export function toParagraphs(lines) {
  const paras = [];
  let cur = null;
  let prev = null;
  for (const l of lines) {
    if (!cur || l.y - prev.y > prev.size * 2.3) {
      cur = [];
      paras.push(cur);
    }
    cur.push(l.text);
    prev = l;
  }
  return paras.map((p) => clean(p.join(' ')));
}

const htmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const toHtml = (paras) => paras.map((p) => `<p>${htmlEsc(p)}</p>`).join('');

/** Split "LABEL / text", "LABEL: text" or "UPPER CASE LABEL Sentence…" into { label, text }. */
export function splitCallout(text) {
  const slash = text.match(/^([A-Z][A-Z0-9 &'’-]{2,60}) \/ (.+)$/);
  if (slash) return { label: slash[1].trim(), text: slash[2].trim() };
  const colon = text.match(/^([A-Z][A-Z0-9 &'’-]{2,40}):\s+(.+)$/);
  if (colon) return { label: colon[1].trim(), text: colon[2].trim() };
  const words = text.split(' ');
  let i = 0;
  while (i < words.length && words[i].length > 1 && /^[A-Z0-9][A-Z0-9&'’-]*$/.test(words[i])) i++;
  if (i >= 2 && i < words.length) return { label: words.slice(0, i).join(' '), text: words.slice(i).join(' ') };
  return { label: null, text };
}

function visible(img, page) {
  const x1 = Math.max(0, img.x);
  const y1 = Math.max(0, img.y);
  const x2 = Math.min(page.width, img.x + img.w);
  const y2 = Math.min(page.height, img.y + img.h);
  return { ...img, vx: x1, vy: y1, vw: Math.max(0, x2 - x1), vh: Math.max(0, y2 - y1) };
}

const gallery = (imgs, layout, caption = null) => ({
  collection: 'block_gallery',
  item: { layout: layout ?? (imgs.length >= 3 ? '3-up' : '2-up'), images: imgs.map((i) => i.ref), caption },
});

export function parsePage(page) {
  const warnings = [];
  const bold = boldFontOf(page.items);
  const items = page.items.filter((i) => i.str.trim()).map((i) => ({ ...i, bold: i.font === bold }));
  const imgs = page.images.map((im) => visible(im, page)).filter((im) => im.vw > 40 && im.vh > 40)
    .sort((a, b) => a.vy - b.vy || a.vx - b.vx);
  const mid = page.width / 2;

  const footer = toLines(items.filter((i) => i.y >= FOOTER_MIN_Y));
  const sectionLine = footer.find((l) => l.x > mid && /\d+\s*\/\s*\d+/.test(l.text));
  const section_label = sectionLine ? clean(sectionLine.text.replace(/\d+\s*\/\s*\d+/, '')) : null;
  const base = { position: page.number, bg_tone: page.tone ?? 'cream', section_label, warnings, blocks: [] };

  // ---------------------------------------------------------------- cover page (masthead ≥ 40pt)
  if (items.some((i) => i.size >= 40)) {
    const all = toLines(items);
    const titleLines = all.filter((l) => l.size >= 20 && l.size < 40);
    const topics = all.find((l) => l.y > 740 && l.y < 800 && l.text.includes('•'));
    const caption = all.find((l) => l.y >= 800 && l.size < 8);
    const tagline = all.find((l) => l.y > 62 && l.y < 120 && l.size < 12 && isUpper(l.text));
    return {
      ...base,
      layout: 'cover',
      section_label: 'COVER',
      kicker: tagline?.text ?? null,
      title: clean(titleLines.map((l) => l.text).join(' ')),
      deck: null,
      cover_topics: topics ? topics.text.split('•').map(clean).filter(Boolean) : [],
      hero: imgs[0]?.ref ?? null,
      hero_caption: caption?.text ?? null,
    };
  }

  // ---------------------------------------------------------------- standard page
  // body text never runs across the column gutter, except full-width title/deck/box lines that start left of it
  const lines = toLines(items.filter((i) => i.y > HEADER_MAX_Y && i.y < FOOTER_MIN_Y), 2, mid - 20);
  const titleLines = lines.filter((l) => l.size >= 20);
  if (!titleLines.length) warnings.push('Không tìm thấy tiêu đề.');
  const titleTop = titleLines[0]?.y ?? 120;
  const titleBottom = titleLines.at(-1)?.y ?? titleTop;
  const kicker = lines.find((l) => l.y < titleTop && l.bold && l.size < 10 && isUpper(l.text));
  const deckLines = lines.filter((l) => l.y > titleBottom && l.y < titleBottom + 50 && l.size >= 9.9 && l.size < 13 && !isUpper(l.text));
  const contactHead = lines.find((l) => l.bold && l.size >= 13 && l.size < 20 && /CONTACT/.test(l.text));

  const subheads = lines.filter((l) => l.bold && l.size >= 10.2 && l.size < 13 && isUpper(l.text) && l.y > titleBottom + 30);
  const bodyTop = subheads.length ? Math.min(...subheads.map((s) => s.y)) : titleBottom + 40;
  const captionLines = lines.filter((l) => l.bold && l.size < 7.8 && l.y > titleBottom && l.y < bodyTop);
  const textLines = lines.filter((l) => !l.bold && l.size >= 8.5 && l.size < 9.9 && l.y > bodyTop - 2 && !(contactHead && l.y > contactHead.y));
  // left column x = most common x among left-half lines; text indented beyond it sits in a box (callout/list)
  const leftXs = textLines.filter((l) => l.x < mid - 20).map((l) => Math.round(l.x));
  const leftSubhead = subheads.find((l) => l.x < mid - 20);
  const leftColX = leftSubhead ? Math.round(leftSubhead.x) : leftXs.length ? Number(Object.entries(leftXs.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0][0]) : 35;
  const inBox = (l) => l.x > leftColX + 8 && l.x < mid - 20;
  const bodyLines = textLines.filter((l) => !inBox(l));
  const bodyBottom = bodyLines.length ? Math.max(...bodyLines.map((l) => l.y)) : bodyTop;

  const col = (left) => {
    const inCol = (l) => (left ? l.x < mid - 20 : l.x >= mid - 20);
    const sh = subheads.filter(inCol);
    const bl = bodyLines.filter(inCol).filter((l) => !sh.length || l.y > sh[0].y);
    return { subhead: sh.map((s) => s.text).join(' ') || null, paras: toParagraphs(bl) };
  };

  const topImgs = imgs.filter((i) => i.vy < bodyTop);
  const bottomImgs = imgs.filter((i) => i.vy >= bodyTop && i.vy < (contactHead?.y ?? Infinity));
  const layout = contactHead ? 'contact'
    : topImgs.length >= 2 ? 'two_photo'
      : imgs[0] && imgs[0].vw > page.width * 0.8 && imgs[0].vh >= imgs[0].vw * 0.8 ? 'poster'
        : 'hero_photo';

  const blocks = [];
  if (layout === 'two_photo') blocks.push(gallery(topImgs, null, captionLines.map((l) => l.text).join(' ') || null));
  if (layout === 'contact' && topImgs.length) blocks.push(gallery(topImgs));

  if (!contactHead) {
    const left = col(true);
    const right = col(false);
    if (left.paras.length || right.paras.length) {
      blocks.push({ collection: 'block_two_columns', item: {
        left_subhead: left.subhead, left_body: toHtml(left.paras), right_subhead: right.subhead, right_body: toHtml(right.paras),
      } });
    } else warnings.push('Không tìm thấy thân bài hai cột.');
  }

  if (bottomImgs.length === 1) blocks.push({ collection: 'block_image', item: { file: bottomImgs[0].ref, size: 'full', caption: null } });
  else if (bottomImgs.length > 1) blocks.push(gallery(bottomImgs, 'strip'));

  // boxed text after the columns (callout / list / quote): lines indented ~40–70pt below the body
  const boxed = lines.filter((l) => l.y > bodyBottom + 10 && l.x > leftColX + 8 && l.x < 80 && !(contactHead && l.y > contactHead.y - 2));
  if (boxed.length) {
    const plain = boxed.filter((l) => !l.bold);
    const listLike = plain.filter((l) => /^[^:]{2,30}:\s/.test(l.text));
    if (listLike.length >= 2 && listLike.length === plain.length && !boxed.some((l) => l.bold)) {
      blocks.push({ collection: 'block_list', item: { title: null, items: listLike.map((l) => {
        const [label, ...rest] = l.text.split(':');
        return { label: label.trim(), detail: rest.join(':').trim() };
      }) } });
    } else {
      const text = clean(boxed.map((l) => l.text).join(' '));
      const { label, text: rest } = isUpper(text) ? { label: null } : splitCallout(text);
      if (label) blocks.push({ collection: 'block_callout', item: { label, text: rest, style: /TOOLKIT|PRACTICE|MINDSET/.test(label) ? 'toolkit' : 'box' } });
      else blocks.push({ collection: 'block_pull_quote', item: { text: isUpper(text) ? sentenceCase(text) : text } });
    }
  }

  if (contactHead) {
    const detail = lines.filter((l) => l.y > contactHead.y && l.y < 700 && !l.bold);
    const editorial = detail.filter((l) => /^(Editorial|Source)/i.test(l.text)).map((l) => l.text);
    blocks.push({ collection: 'block_contact', item: { heading: 'Editorial & contact', note: editorial.join(' · ') || null } });
    const skipped = lines.filter((l) => l.y >= 700 && !l.bold);
    if (skipped.length) warnings.push(`Bỏ qua ghi chú cuối trang: "${clean(skipped.map((l) => l.text).join(' ')).slice(0, 80)}…"`);
  }

  return {
    ...base,
    layout,
    kicker: kicker?.text ?? null,
    title: clean(titleLines.map((l) => l.text).join(' ')),
    deck: clean(deckLines.map((l) => l.text).join(' ')) || null,
    hero: imgs[0]?.ref ?? null,
    hero_caption: layout === 'two_photo' ? null : (captionLines.map((l) => l.text).join(' ') || null),
    blocks,
  };
}

/** "ALL CAPS. SECOND SENTENCE" → "All caps. Second sentence" */
export function sentenceCase(text) {
  return text.toLowerCase().replace(/(^\s*|[.!?]\s+)([a-zà-ỹ])/g, (m, pre, ch) => pre + ch.toUpperCase());
}

/** Pick the closest SWIN VIBES background tone for an RGB sample. */
export function nearestTone([r, g, b]) {
  const tones = { cream: [250, 247, 240], blue: [234, 241, 244], beige: [245, 237, 224], mint: [234, 242, 236], lavender: [241, 238, 246] };
  let best = 'cream';
  let d = Infinity;
  for (const [name, [tr, tg, tb]] of Object.entries(tones)) {
    const dist = (r - tr) ** 2 + (g - tg) ** 2 + (b - tb) ** 2;
    if (dist < d) { d = dist; best = name; }
  }
  return best;
}
