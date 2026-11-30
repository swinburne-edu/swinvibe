// Unit tests for the pre-publish checklist. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkIssueReadiness, badLinks } from '../extensions/swinvibes-workflow/readiness.js';

const files = { cov: { description: 'Ảnh bìa' }, h1: { description: 'Hero' }, noalt: { description: '' } };
const art = (id, position, extra = {}) => ({
  id, position, title: `Bài ${id}`, slug: `bai-${id}`, status: 'approved', layout: 'two_photo',
  kicker: 'K', deck: 'D', section_label: 'S', hero_image: 'h1',
  content: [{ collection: 'block_section', item: { subhead: 'A', body: '<p>ok <a href="https://swinburne-vn.edu.vn">x</a></p>' } }],
  ...extra,
});
const goodIssue = { id: 1, title: 'Bìa', page_count: 2, cover_image: 'cov', pdf_file: 'pdf', flipbook_status: 'done' };
const codes = (r) => r.errors.map((e) => e.code).sort();

test('a complete issue passes with no errors', () => {
  const r = checkIssueReadiness({ issue: goodIssue, articles: [art(1, 1), art(2, 2)], files });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.warnings.length, 0);
});

test('issue-level problems: no cover, no PDF, flipbook not done, missing alt on cover', () => {
  assert.deepEqual(codes(checkIssueReadiness({ issue: { ...goodIssue, cover_image: null, pdf_file: null }, articles: [art(1, 1), art(2, 2)], files })),
    ['cover_missing', 'pdf_missing']);
  assert.deepEqual(codes(checkIssueReadiness({ issue: { ...goodIssue, cover_image: 'noalt', flipbook_status: 'processing' }, articles: [art(1, 1), art(2, 2)], files })),
    ['cover_alt', 'flipbook_not_ready']);
  const e = checkIssueReadiness({ issue: { ...goodIssue, flipbook_status: 'error' }, articles: [art(1, 1), art(2, 2)], files });
  assert.match(e.errors[0].message, /lỗi/);
});

test('page layout problems: empty page, duplicate, out of range, unpositioned', () => {
  const r = checkIssueReadiness({ issue: { ...goodIssue, page_count: 3 }, articles: [art(1, 1), art(2, 1), art(3, 5), art(4, null)], files });
  assert.deepEqual(codes(r), ['no_position', 'page_empty', 'page_empty', 'position_duplicate', 'position_range']);
  assert.ok(r.errors.find((e) => e.code === 'page_empty' && e.position === 2));
});

test('archived articles are ignored; article status/slug/alt/link problems are errors', () => {
  const r = checkIssueReadiness({
    issue: goodIssue,
    articles: [
      art(1, 1, { status: 'in_review', hero_image: 'noalt' }),
      art(2, 2, { slug: 'bai-1', content: [{ collection: 'block_section', item: { body: '<a href="javascript:alert(1)">x</a>' } }] }),
      art(9, 2, { status: 'archived' }),
    ],
    files,
  });
  assert.deepEqual(codes(r), ['article_not_approved', 'bad_link', 'image_alt', 'slug_duplicate']);
});

test('gallery and image blocks need alt text', () => {
  const r = checkIssueReadiness({
    issue: { ...goodIssue, page_count: 1 },
    articles: [art(1, 1, { content: [
      { collection: 'block_image', item: { file: 'noalt' } },
      { collection: 'block_gallery', item: { images: [{ directus_files_id: 'h1' }, { directus_files_id: 'missing' }] } },
    ] })],
    files,
  });
  const alt = r.errors.find((e) => e.code === 'image_alt');
  assert.deepEqual(alt.files.sort(), ['missing', 'noalt']);
});

test('missing header fields are warnings, not errors; cover layout exempt', () => {
  const r = checkIssueReadiness({ issue: { ...goodIssue, page_count: 2 }, articles: [art(1, 1, { layout: 'cover', kicker: null, deck: null, content: [] }), art(2, 2, { kicker: '', deck: '' })], files });
  assert.equal(r.ok, true);
  assert.deepEqual(r.warnings.map((w) => w.code).sort(), ['article_deck', 'article_kicker']);
});

test('badLinks', () => {
  assert.deepEqual(badLinks('<a href="https://a.b/c">x</a><a href="/so/01">y</a><a href="#top">z</a><a href="mailto:a@b.c">m</a>'), []);
  assert.deepEqual(badLinks('<a href="">x</a><a href=\'javascript:void(0)\'>y</a><a href=data:text/html,1>z</a><a href="//evil.com">w</a>'),
    ['(trống)', 'javascript:void(0)', 'data:text/html,1', '//evil.com']);
});
