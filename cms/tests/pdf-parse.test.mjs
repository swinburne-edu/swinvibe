// Unit tests for the PDF page parser (synthetic pages; optional real-PDF check via SV_SAMPLE_PDF). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { parsePage, splitCallout, toLines, toParagraphs, nearestTone, sentenceCase } from '../extensions/swinvibes-api/pdf-import/parse.js';

const B = 'bold', R = 'reg';
const t = (x, y, size, str, font = R) => ({ x, y, size, str, font });
const W = 595.28, H = 841.89;

function standardPage(extra = []) {
  return {
    number: 7, width: W, height: H, tone: 'lavender',
    items: [
      t(34, 45, 13, 'SWINVIBES', B), t(417, 45, 7.3, 'SWINBURNE VIETNAM / NOV 2026', B),
      t(34, 816, 7.1, 'CAMPUS LIFE • STUDENT STORIES', B), t(470, 816, 7.2, 'COMMUNITY', B), t(534, 816, 7.2, '07 / 16', B),
      t(35, 84, 8.4, 'CONNECTIONS THAT CONTINUE', B),
      t(34, 130, 27, 'After graduation', B),
      t(35, 158, 10.3, 'The Alumni Executive Circle reminds graduates that belonging continues.'),
      t(35, 500, 10.5, 'RETURNING TO THE CIRCLE', B), t(310, 500, 10.5, 'A GLOBAL CONNECTION', B),
      t(35, 522, 9.3, 'Alumni came together to reconnect,'), t(310, 522, 9.3, 'Representatives from Swinburne joined'),
      t(35, 538, 9.3, 'trade experiences and widen networks.'), t(310, 538, 9.3, 'through an exclusive masterclass.'),
      ...extra,
    ],
    images: [{ ref: 'a', x: -35, y: 199, w: 396, h: 264 }, { ref: 'b', x: 236, y: 199, w: 396, h: 264 }],
  };
}

test('standard two-photo page → header fields, gallery, two columns, footer section', () => {
  const r = parsePage(standardPage());
  assert.equal(r.layout, 'two_photo');
  assert.equal(r.position, 7);
  assert.equal(r.bg_tone, 'lavender');
  assert.equal(r.kicker, 'CONNECTIONS THAT CONTINUE');
  assert.equal(r.title, 'After graduation');
  assert.match(r.deck, /^The Alumni Executive Circle/);
  assert.equal(r.section_label, 'COMMUNITY');
  assert.equal(r.hero, 'a');
  assert.deepEqual(r.blocks.map((b) => b.collection), ['block_gallery', 'block_two_columns']);
  assert.deepEqual(r.blocks[0].item.images, ['a', 'b']);
  const cols = r.blocks[1].item;
  assert.equal(cols.left_subhead, 'RETURNING TO THE CIRCLE');
  assert.equal(cols.left_body, '<p>Alumni came together to reconnect, trade experiences and widen networks.</p>');
  assert.equal(cols.right_body, '<p>Representatives from Swinburne joined through an exclusive masterclass.</p>');
});

test('boxed text below the columns: uppercase sentence → pull quote; LABEL / text → callout; "X: y" lines → list', () => {
  const quote = parsePage(standardPage([t(49, 708, 10, 'NETWORKING IS NOT ONLY ABOUT CONTACTS.', B)]));
  assert.equal(quote.blocks.at(-1).collection, 'block_pull_quote');
  assert.equal(quote.blocks.at(-1).item.text, 'Networking is not only about contacts.');

  const call = parsePage(standardPage([t(49, 712, 9.8, 'CREATIVE PRACTICE / Observe widely • Experiment boldly', B)]));
  assert.deepEqual(call.blocks.at(-1), { collection: 'block_callout', item: { label: 'CREATIVE PRACTICE', text: 'Observe widely • Experiment boldly', style: 'toolkit' } });

  const list = parsePage(standardPage([t(50, 700, 9.3, 'Malaysia: ASEAN Digital Economy'), t(50, 716, 9.3, 'China: Digital Economy, E-commerce')]));
  assert.equal(list.blocks.at(-1).collection, 'block_list');
  assert.deepEqual(list.blocks.at(-1).item.items, [{ label: 'Malaysia', detail: 'ASEAN Digital Economy' }, { label: 'China', detail: 'Digital Economy, E-commerce' }]);
});

test('cover page and single-image/poster layouts', () => {
  const cover = parsePage({ number: 1, width: W, height: H, items: [
    t(35, 60, 47, 'SWIN', B), t(166, 60, 47, 'VIBES', B), t(35, 75, 8, 'THE SWINBURNE VIETNAM STUDENT MAGAZINE', B),
    t(49, 652, 28, 'THE PEOPLE.', B), t(49, 690, 27, 'THE MOMENTS.', B),
    t(35, 780, 8.1, 'GRADUATION • COMMUNITY', B), t(35, 811, 7, 'COVER IMAGE FROM SOURCE', B),
  ], images: [{ ref: 'c', x: -85, y: 120, w: 765, h: 510 }] });
  assert.equal(cover.layout, 'cover');
  assert.equal(cover.title, 'THE PEOPLE. THE MOMENTS.');
  assert.deepEqual(cover.cover_topics, ['GRADUATION', 'COMMUNITY']);
  assert.equal(cover.kicker, 'THE SWINBURNE VIETNAM STUDENT MAGAZINE');
  assert.equal(cover.hero, 'c');

  const p = standardPage();
  const hero = parsePage({ ...p, images: [{ ref: 'h', x: 34, y: 180, w: 527, h: 300 }] });
  assert.equal(hero.layout, 'hero_photo');
  const poster = parsePage({ ...p, images: [{ ref: 's', x: 34, y: 75, w: 527, h: 527 }] });
  assert.equal(poster.layout, 'poster');
});

test('helpers: splitCallout, toLines gutter, toParagraphs, nearestTone', () => {
  assert.deepEqual(splitCallout('YOUR FIRST-WEEK TOOLKIT Meet StudentHQ • Ask'), { label: 'YOUR FIRST-WEEK TOOLKIT', text: 'Meet StudentHQ • Ask' });
  assert.deepEqual(splitCallout('INSIDE: Academic achievement'), { label: 'INSIDE', text: 'Academic achievement' });
  assert.equal(splitCallout('A plain sentence here.').label, null);
  const items = [t(35, 500, 9.3, 'left words here'), t(300, 500, 9.3, 'right')].map((i) => ({ ...i, w: 260, bold: false }));
  assert.equal(toLines(items).length, 1, 'merged without gutter');
  assert.equal(toLines(items, 2, 277).length, 2, 'split at gutter');
  assert.deepEqual(toParagraphs([{ y: 10, size: 9, text: 'a' }, { y: 25, size: 9, text: 'b' }, { y: 60, size: 9, text: 'c' }]), ['a b', 'c']);
  assert.equal(nearestTone([241, 238, 246]), 'lavender');
  assert.equal(nearestTone([255, 255, 255]), 'cream');
  assert.equal(sentenceCase('NETWORKING IS NOT ONLY ABOUT CONTACTS. IT IS ABOUT CURIOSITY.'), 'Networking is not only about contacts. It is about curiosity.');
});

const SAMPLE = process.env.SV_SAMPLE_PDF;
test('real SWIN VIBES PDF parses into 16 structured pages', { skip: !SAMPLE || !existsSync(SAMPLE) ? 'set SV_SAMPLE_PDF to run' : false }, async () => {
  const { extractPdf } = await import('../extensions/swinvibes-api/pdf-import/extract.mjs');
  const pages = (await extractPdf(readFileSync(SAMPLE))).map(parsePage);
  assert.equal(pages.length, 16);
  assert.equal(pages[0].layout, 'cover');
  assert.equal(pages[15].layout, 'contact');
  assert.equal(pages[2].title, 'A milestone to remember');
  assert.equal(pages[12].blocks.at(-1).collection, 'block_list');
  for (const p of pages.slice(1, 15)) {
    assert.ok(p.title && p.section_label, `page ${p.position} header`);
    assert.ok(p.blocks.some((b) => b.collection === 'block_two_columns'), `page ${p.position} body`);
  }
});
