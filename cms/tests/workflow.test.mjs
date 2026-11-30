// Unit tests for pure workflow rules. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTransition, staffCanEditArticle, slugify, extractText, readingMinutes } from '../extensions/swinvibes-workflow/lib.js';

test('staff can submit and withdraw but not approve/publish', () => {
  assert.equal(checkTransition('article', 'draft', 'in_review', 'staff'), null);
  assert.equal(checkTransition('article', 'in_review', 'draft', 'staff'), null);
  assert.equal(checkTransition('article', 'changes_requested', 'in_review', 'staff'), null);
  assert.match(checkTransition('article', 'in_review', 'approved', 'staff'), /Tổng biên tập/);
  assert.match(checkTransition('article', 'draft', 'published', 'staff'), /Tổng biên tập/);
  assert.match(checkTransition('article', 'in_review', 'changes_requested', 'staff'), /Tổng biên tập/);
});

test('EIC follows the map plus approve/publish shortcuts, but not nonsense jumps', () => {
  assert.equal(checkTransition('article', 'in_review', 'approved', 'eic'), null);
  assert.equal(checkTransition('article', 'approved', 'published', 'eic'), null);
  assert.equal(checkTransition('article', 'draft', 'published', 'eic'), null);
  assert.equal(checkTransition('article', 'published', 'archived', 'eic'), null);
  assert.match(checkTransition('article', 'archived', 'published', 'eic'), /Không thể chuyển/);
  assert.match(checkTransition('article', 'draft', 'archived', 'eic'), /Không thể chuyển/);
});

test('admin bypasses; unchanged status always allowed; unknown status rejected', () => {
  assert.equal(checkTransition('article', 'archived', 'published', 'admin'), null);
  assert.equal(checkTransition('article', 'published', 'published', 'staff'), null);
  assert.match(checkTransition('article', 'draft', 'bogus', 'eic'), /không hợp lệ/);
});

test('issue transitions', () => {
  assert.equal(checkTransition('issue', 'planning', 'in_production', 'staff'), null);
  assert.match(checkTransition('issue', 'in_production', 'ready', 'staff'), /Tổng biên tập/);
  assert.equal(checkTransition('issue', 'in_production', 'ready', 'eic'), null);
  assert.equal(checkTransition('issue', 'ready', 'published', 'eic'), null);
  assert.match(checkTransition('issue', 'planning', 'published', 'eic'), /Không thể chuyển/);
});

test('who may edit blocks of an article', () => {
  assert.equal(staffCanEditArticle('draft', true), true);
  assert.equal(staffCanEditArticle('in_review', true), false);
  assert.equal(staffCanEditArticle('in_review', false), true);
  assert.equal(staffCanEditArticle('published', false), false);
  assert.equal(staffCanEditArticle('approved', false), false);
});

test('slugify handles Vietnamese and symbols', () => {
  assert.equal(slugify('Đêm hội Trăng Rằm 2026!'), 'dem-hoi-trang-ram-2026');
  assert.equal(slugify('Music, masks & memories'), 'music-masks-and-memories');
  assert.equal(slugify('  --A milestone to remember--  '), 'a-milestone-to-remember');
  assert.equal(slugify('x'.repeat(300)).length, 160);
});

test('extractText strips HTML and skips technical fields; readingMinutes ≥ 1', () => {
  const text = extractText({
    title: 'Title', deck: 'Deck',
    content: [
      { collection: 'block_two_columns', item: { id: 9, left_subhead: 'A', left_body: '<p>Hello&nbsp;<b>world</b></p>' } },
      { collection: 'block_image', item: { id: 3, file: 'uuid-123', caption: 'Cap', size: 'full' } },
      { collection: 'block_list', item: { title: 'L', items: [{ label: 'Malaysia', detail: 'ASEAN' }] } },
    ],
  });
  assert.ok(text.includes('Hello world'));
  assert.ok(text.includes('Malaysia') && text.includes('Cap'));
  assert.ok(!text.includes('uuid-123') && !text.includes('full') && !text.includes('<p>'));
  assert.equal(readingMinutes(''), 1);
  assert.equal(readingMinutes('w '.repeat(1000)), 5);
});
