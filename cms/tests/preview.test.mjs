// Unit tests for the Live Preview renderer (escaping / sanitizing). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderArticlePreview, renderIssuePreview, rich, esc } from '../extensions/swinvibes-api/preview-render.js';

test('esc escapes HTML-significant characters', () => {
  assert.equal(esc(`<img src=x onerror="a">&'`), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  assert.equal(esc(null), '');
});

test('rich keeps basic formatting and strips scripts, handlers and unsafe URLs', () => {
  const out = rich('<p onclick="x()">Hi <strong>there</strong><script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://swinburne-vn.edu.vn">ok</a><img src=x onerror=alert(1)><iframe src="https://evil"></iframe></p>');
  assert.ok(out.includes('<strong>there</strong>'));
  assert.ok(out.includes('href="https://swinburne-vn.edu.vn"') && out.includes('rel="noopener noreferrer"'));
  for (const bad of ['<script', 'onclick', 'javascript:', '<img', '<iframe', 'onerror']) assert.ok(!out.includes(bad), `${bad} survived: ${out}`);
});

test('article preview renders header, blocks, footer and escapes plain fields', () => {
  const html = renderArticlePreview({
    title: 'A milestone <b>to</b> remember', kicker: 'THE COVER STORY', deck: 'Deck', status: 'draft', bg_tone: 'mint',
    section_label: 'GRADUATION', position: 3, issue_id: { month_label: 'NOVEMBER 2026', page_count: 16 },
    hero_image: { id: 'abc', description: 'Grads "celebrating"' }, hero_caption: 'Caption',
    content: [
      { collection: 'block_two_columns', item: { left_subhead: 'THE MOMENT', left_body: '<p>L</p>', right_subhead: 'FOUR', right_body: '<p>R</p>' } },
      { collection: 'block_pull_quote', item: { text: 'Quote <script>x</script>' } },
      { collection: 'block_list', item: { title: 'Destinations', items: [{ label: 'Malaysia', detail: 'ASEAN' }] } },
      { collection: 'block_callout', item: { label: 'THE BIG IDEA', text: 'Idea', style: 'box' } },
    ],
  }, { hotline: '0939' });
  assert.ok(html.includes('A milestone &lt;b&gt;to&lt;/b&gt; remember'));
  assert.ok(html.includes('THE COVER STORY') && html.includes('THE MOMENT') && html.includes('Malaysia'));
  assert.ok(html.includes('/assets/abc?key=hero') && html.includes('alt="Grads &quot;celebrating&quot;"'));
  assert.ok(html.includes('03 / 16') && html.includes('NOV'));
  assert.ok(html.includes('#EAF2EC'), 'mint tone');
  assert.ok(html.includes('Nháp'), 'draft banner');
  assert.ok(!html.includes('<script>x'));
});

test('issue preview lists articles and flipbook thumbs', () => {
  const html = renderIssuePreview({ number: 1, title: 'The people', month_label: 'NOVEMBER 2026', cover_topics: ['Graduation'],
    flipbook_pages: [{ page: 1, thumb: 't1' }, { page: 2, thumb: 't2' }] }, [{ position: 3, title: 'A milestone', kicker: 'COVER', status: 'approved' }]);
  assert.ok(html.includes('Issue 01') && html.includes('A milestone') && html.includes('Đã duyệt'));
  assert.ok(html.includes('/assets/t2?key=thumb') && html.includes('Bản lật trang (2 trang)'));
});
