// Server-side HTML for the CMS Live Preview, styled after the SWIN VIBES print layout.
// Security: every plain field is HTML-escaped, rich text goes through an allow-list sanitizer, and the
// response is served with a CSP that forbids all scripts (see index.js) — the page runs on the CMS origin.
import sanitizeHtml from 'sanitize-html';

export const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function rich(html) {
  return sanitizeHtml(String(html ?? ''), {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'a', 'ul', 'ol', 'li', 'blockquote'],
    allowedAttributes: { a: ['href', 'title', 'rel', 'target'] },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false,
    transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }) },
  });
}

const fileId = (f) => (f && typeof f === 'object' ? f.id : f);
const img = (f, preset, alt, cls = '') => {
  const id = fileId(f);
  if (!id) return '';
  const altText = alt ?? (typeof f === 'object' ? f.description : '') ?? '';
  return `<img class="${cls}" src="/assets/${esc(id)}?key=${preset}" alt="${esc(altText)}" loading="lazy">`;
};
const pad2 = (n) => String(n ?? '').padStart(2, '0');

const TONES = { cream: '#FAF7F0', blue: '#EAF1F4', beige: '#F5EDE0', mint: '#EAF2EC', lavender: '#F1EEF6' };

export const CSS = `
:root{--navy:#213547;--red:#C83447;--ink:#203039;--muted:#64737A;--rule:#D9C9A3;--box:#E9EFEC;
--font:'Be Vietnam Pro',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
*{box-sizing:border-box}html,body{margin:0}
body{font-family:var(--font);color:var(--ink);background:#d9dde0;-webkit-font-smoothing:antialiased}
.bar{height:6px;background:var(--navy)}
.page{max-width:860px;margin:24px auto;background:var(--tone,#FAF7F0);box-shadow:0 2px 18px rgba(0,0,0,.12);padding:0 0 32px}
.inner{padding:28px 56px 0}
.run{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.5px solid var(--rule);padding-bottom:12px}
.logo{font-weight:800;font-size:22px;letter-spacing:.04em;color:var(--navy)}.logo b{color:var(--red);font-weight:800}
.meta{font-size:11px;font-weight:700;letter-spacing:.12em;color:var(--muted);text-transform:uppercase}
.kicker{margin:22px 0 6px;color:var(--red);font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
h1{margin:0 0 10px;color:var(--navy);font-size:clamp(28px,5vw,44px);line-height:1.1;font-weight:800;letter-spacing:-.01em}
.deck{margin:0 0 22px;color:var(--muted);font-size:17px;line-height:1.5}
.hero img,.blk img{display:block;width:100%;height:auto;border-radius:2px}
.cap{margin:6px 0 0;font-size:10.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin:22px 0}
@media (max-width:640px){.inner{padding:20px 18px 0}.cols{grid-template-columns:1fr}.foot{margin:28px 18px 0}}
h3{margin:0 0 8px;color:var(--navy);font-size:13px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
.body{font-size:15.5px;line-height:1.7}.body p{margin:0 0 10px}.body a{color:var(--red)}
.callout{margin:24px 0;padding:18px 22px;background:var(--box);font-weight:700;color:var(--navy);line-height:1.55}
.callout.box{background:#fff}.callout .lbl{text-transform:uppercase;letter-spacing:.06em;margin-right:6px}
.quote{margin:26px 0;padding:18px 22px;background:var(--box);font-size:17px;font-weight:700;color:var(--navy);line-height:1.5}
.quote small{display:block;margin-top:6px;font-weight:500;color:var(--muted);font-size:13px}
.gallery{display:grid;gap:12px;margin:18px 0}.gallery.g2{grid-template-columns:1fr 1fr}.gallery.g3{grid-template-columns:repeat(3,1fr)}
.gallery.strip{grid-template-columns:repeat(4,1fr)}.gallery img{width:100%;display:block}
.list{margin:22px 0;padding:16px 22px;background:#fff}.list h3{margin-bottom:10px}.list li{margin:4px 0;font-size:14.5px}
.event{margin:16px 0;padding-left:14px;border-left:3px solid var(--red)}.event b{color:var(--navy)}
.embed{margin:18px 0;padding:14px;background:#fff;font-size:14px}
.contact{margin:22px 0;padding:22px;background:var(--box)}.contact h3{font-size:16px}.contact p{margin:4px 0;font-size:13.5px}
.foot{display:flex;justify-content:space-between;margin:34px 56px 0;font-size:10.5px;font-weight:700;letter-spacing:.12em;color:var(--muted);text-transform:uppercase}
.banner{max-width:860px;margin:16px auto 0;padding:8px 14px;background:#fff3cd;color:#664d03;font-size:13px;border-radius:4px}
.toc{list-style:none;padding:0;margin:18px 0}.toc li{display:flex;gap:14px;padding:10px 0;border-bottom:1px solid #e3ddd0}
.toc .n{color:var(--red);font-weight:800;min-width:28px}.toc .k{display:block;font-size:11px;letter-spacing:.1em;color:var(--muted);text-transform:uppercase}
.thumbs{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;margin:18px 0}.thumbs img{width:100%;box-shadow:0 1px 4px rgba(0,0,0,.2)}
.cover-title{font-size:clamp(26px,4.5vw,38px);font-weight:800;color:var(--navy);line-height:1.15;text-transform:uppercase}
`;

function block(row, settings) {
  const it = row?.item ?? {};
  switch (row?.collection) {
    case 'block_section':
      return `<section class="blk">${it.subhead ? `<h3>${esc(it.subhead)}</h3>` : ''}<div class="body">${rich(it.body)}</div></section>`;
    case 'block_two_columns':
      return `<section class="cols"><div>${it.left_subhead ? `<h3>${esc(it.left_subhead)}</h3>` : ''}<div class="body">${rich(it.left_body)}</div></div>`
        + `<div>${it.right_subhead ? `<h3>${esc(it.right_subhead)}</h3>` : ''}<div class="body">${rich(it.right_body)}</div></div></section>`;
    case 'block_image':
      return `<figure class="blk" style="margin:18px 0;${it.size === 'half' ? 'max-width:50%' : ''}">${img(it.file, 'content')}${it.caption || it.credit ? `<figcaption class="cap">${esc(it.caption)}${it.credit ? ` · ${esc(it.credit)}` : ''}</figcaption>` : ''}</figure>`;
    case 'block_gallery': {
      const cls = { '2-up': 'g2', '3-up': 'g3', strip: 'strip' }[it.layout] ?? 'g2';
      const imgs = (it.images ?? []).map((g) => img(g?.directus_files_id ?? g, 'card')).join('');
      return `<figure class="gallery ${cls}" style="margin:18px 0">${imgs}</figure>${it.caption ? `<p class="cap">${esc(it.caption)}</p>` : ''}`;
    }
    case 'block_callout':
      return `<aside class="callout ${esc(it.style)}">${it.label ? `<span class="lbl">${esc(it.label)} /</span>` : ''}${esc(it.text)}</aside>`;
    case 'block_pull_quote':
      return `<blockquote class="quote">${esc(it.text)}${it.attribution ? `<small>— ${esc(it.attribution)}</small>` : ''}</blockquote>`;
    case 'block_list':
      return `<section class="list">${it.title ? `<h3>${esc(it.title)}</h3>` : ''}<ul>${(it.items ?? []).map((x) => `<li><b>${esc(x.label)}</b>${x.detail ? `: ${esc(x.detail)}` : ''}</li>`).join('')}</ul></section>`;
    case 'block_event':
      return `<div class="event"><b>${esc(it.name)}</b>${it.event_date ? ` · ${esc(it.event_date)}` : ''}${it.location ? ` · ${esc(it.location)}` : ''}${it.description ? `<div class="body">${esc(it.description)}</div>` : ''}</div>`;
    case 'block_embed':
      return `<div class="embed">▶ Video: ${esc(it.url)}${it.caption ? ` — ${esc(it.caption)}` : ''} <em>(xem trên site chính thức)</em></div>`;
    case 'block_contact':
      return `<section class="contact"><h3>${esc(it.heading || 'Editorial & contact')}</h3>${settings?.hotline ? `<p>Hotline: ${esc(settings.hotline)}</p>` : ''}${settings?.official_website ? `<p>Website: ${esc(settings.official_website)}</p>` : ''}${(settings?.campuses ?? []).map((c) => `<p><b>${esc(c.city)}:</b> ${esc(c.address)}</p>`).join('')}${it.note ? `<p>${esc(it.note)}</p>` : ''}</section>`;
    default:
      return '';
  }
}

function shell(title, body, tone, banner = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)} · Xem trước SWIN VIBES</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;700;800&display=swap">
<style>${CSS}</style></head><body>${banner}<main class="page" style="--tone:${TONES[tone] ?? TONES.cream}"><div class="bar"></div>${body}</main></body></html>`;
}

const STATUS_VI = { draft: 'Nháp', in_review: 'Chờ duyệt', changes_requested: 'Yêu cầu sửa', approved: 'Đã duyệt', published: 'Đã xuất bản', archived: 'Lưu trữ' };

export function renderArticlePreview(a, settings = {}) {
  const issue = typeof a.issue_id === 'object' ? a.issue_id : null;
  const month = issue?.month_label ? issue.month_label.replace(/^(\w{3})\w*/, '$1') : '';
  const pageInfo = a.position && issue?.page_count ? `${pad2(a.position)} / ${pad2(issue.page_count)}` : '';
  const banner = a.status !== 'published' ? `<div class="banner">Bản xem trước · Trạng thái: <b>${esc(STATUS_VI[a.status] ?? a.status)}</b> — chưa hiển thị công khai.</div>` : '';
  const body = `<div class="inner">
<header class="run"><span class="logo">SWIN<b>VIBES</b></span><span class="meta">Swinburne Vietnam${month ? ` / ${esc(month)}` : ''}</span></header>
${a.kicker ? `<p class="kicker">${esc(a.kicker)}</p>` : ''}<h1>${esc(a.title)}</h1>${a.deck ? `<p class="deck">${esc(a.deck)}</p>` : ''}
${a.hero_image && !(['two_photo', 'contact'].includes(a.layout) && a.content?.[0]?.collection === 'block_gallery') ? `<figure class="hero" style="margin:0">${img(a.hero_image, 'hero')}${a.hero_caption ? `<figcaption class="cap">${esc(a.hero_caption)}</figcaption>` : ''}</figure>` : ''}
${(a.content ?? []).map((r) => block(r, settings)).join('\n')}
</div><footer class="foot"><span>Campus life • Student stories</span><span>${esc(a.section_label)}${pageInfo ? ` &nbsp; ${pageInfo}` : ''}</span></footer>`;
  return shell(a.title, body, a.bg_tone, banner);
}

export function renderIssuePreview(issue, articles = []) {
  const pages = Array.isArray(issue.flipbook_pages) ? issue.flipbook_pages : [];
  const body = `<div class="inner">
<header class="run"><span class="logo" style="font-size:40px">SWIN<b>VIBES</b></span><span class="meta">Issue ${pad2(issue.number)} • ${esc(issue.month_label)}</span></header>
<p class="meta" style="margin-top:8px">${esc(issue.tagline)}</p>
${issue.cover_image ? `<figure class="hero" style="margin:18px 0">${img(issue.cover_image, 'cover')}</figure>` : ''}
<p class="cover-title">${esc(issue.title)}</p>
${Array.isArray(issue.cover_topics) && issue.cover_topics.length ? `<p class="meta">${issue.cover_topics.map(esc).join(' • ')}</p>` : ''}
<h3 style="margin-top:28px">Mục lục</h3>
<ol class="toc">${articles.map((a) => `<li><span class="n">${pad2(a.position)}</span><span><span class="k">${esc(a.kicker || a.section_label)}</span>${esc(a.title)} <small style="color:#64737A">(${esc(STATUS_VI[a.status] ?? a.status)})</small></span></li>`).join('')}</ol>
${pages.length ? `<h3>Bản lật trang (${pages.length} trang)</h3><div class="thumbs">${pages.map((p) => img(p.thumb, 'thumb', `Trang ${p.page}`)).join('')}</div>` : ''}
</div>`;
  return shell(`Số ${pad2(issue.number)}`, body, 'cream');
}
