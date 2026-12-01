// Unit tests for the site cache revalidator (fake DB + fake fetch). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRevalidator } from '../extensions/swinvibes-workflow/revalidate.js';

// Minimal knex-like fake: database(table).whereIn(col, ids).where(col, val).select()/pluck()
function fakeDb(tables) {
  return (table) => {
    let rows = [...(tables[table] ?? [])];
    const q = {
      whereIn: (col, vals) => { rows = rows.filter((r) => vals.map(String).includes(String(r[col]))); return q; },
      where: (col, val) => { rows = rows.filter((r) => r[col] === val); return q; },
      select: async () => rows,
      pluck: async (col) => rows.map((r) => r[col]),
    };
    return q;
  };
}
const silent = { info() {}, warn() {} };
const env = { SITE_REVALIDATE_URL: 'http://site/api/revalidate', SITE_REVALIDATE_SECRET: 's3cret' };
const wait = () => new Promise((res) => setTimeout(res, 40));

function setup(tables) {
  const calls = [];
  const fetchImpl = async (url, opts) => { calls.push({ url, opts }); return { ok: true, status: 200 }; };
  const r = createRevalidator({ env, logger: silent, database: fakeDb(tables), debounceMs: 10, fetchImpl });
  return { r, calls };
}

test('published article changes → one debounced call with secret header', async () => {
  const { r, calls } = setup({ articles: [{ id: 1, status: 'published' }, { id: 2, status: 'published' }] });
  await r.changed('articles', ['1']);
  await r.changed('articles', ['2']);
  await wait();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].opts.headers['x-revalidate-secret'], 's3cret');
  assert.match(JSON.parse(calls[0].opts.body).reason, /articles 1.*articles 2/);
});

test('draft changes are ignored; unpublishing a published item is noticed', async () => {
  const tables = { articles: [{ id: 5, status: 'draft' }, { id: 6, status: 'published' }] };
  const { r, calls } = setup(tables);
  await r.changed('articles', ['5']);
  await wait();
  assert.equal(calls.length, 0, 'draft edit must not purge cache');
  await r.remember('articles', [6]);
  tables.articles[1].status = 'draft'; // unpublished by the update
  await r.changed('articles', ['6']);
  await wait();
  assert.equal(calls.length, 1);
});

test('blocks of a published article and settings trigger; blocks of drafts do not', async () => {
  const tables = {
    articles: [{ id: 1, status: 'published' }, { id: 2, status: 'draft' }],
    articles_content: [{ articles_id: 1, collection: 'block_section', item: '10' }, { articles_id: 2, collection: 'block_section', item: '20' }],
  };
  const base = fakeDb(tables);
  const database = (t) => {
    if (t !== 'articles_content as j') return base(t);
    let rows = tables.articles_content.map((j) => ({ ...j, status: tables.articles.find((a) => a.id === j.articles_id)?.status, id: j.articles_id }));
    const q = {
      join: () => q,
      where: (col, val) => { const c = col.replace(/^(j|a)\./, ''); rows = rows.filter((r) => r[c] === val); return q; },
      whereIn: (col, vals) => { const c = col.replace(/^(j|a)\./, ''); rows = rows.filter((r) => vals.includes(String(r[c]))); return q; },
      pluck: async () => rows.map((r) => r.id),
    };
    return q;
  };
  const calls = [];
  const r = createRevalidator({ env, logger: silent, database, debounceMs: 10, fetchImpl: async (u, o) => { calls.push(o); return { ok: true }; } });
  await r.changed('block_section', [20]);
  await wait();
  assert.equal(calls.length, 0);
  await r.changed('block_section', [10]);
  await r.changed('settings', [1]);
  await wait();
  assert.equal(calls.length, 1);
  assert.match(JSON.parse(calls[0].body).reason, /blocks/);
});

test('no URL/secret configured → never calls fetch', async () => {
  let called = false;
  const r = createRevalidator({ env: {}, logger: silent, database: fakeDb({}), debounceMs: 5, fetchImpl: async () => { called = true; } });
  r.schedule('x');
  await wait();
  assert.equal(called, false);
  assert.equal(r.enabled, false);
});
