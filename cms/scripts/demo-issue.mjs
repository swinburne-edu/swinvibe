// Temporary DEMO issue for visual QA (copies 6 Issue 01 pages; shares cover/PDF/images by id). Usage: node demo-issue.mjs up|down
import { connect, client, login } from './lib/directus.mjs';
import { contentFields } from './lib/roles.mjs';
const { api: admin, base, env } = await connect();
const eic = client(base, await login(base, 'sv-eic@example.com', env.TEST_USER_PASSWORD));
const mode = process.argv[2];
const existing = (await admin('GET', '/items/issues?filter[number][_eq]=990&fields=id,folder'))[0];
if (mode === 'down') {
  if (!existing) { console.log('nothing to remove'); process.exit(0); }
  const ids = (await admin('GET', `/items/articles?filter[issue_id][_eq]=${existing.id}&fields=id&limit=-1`)).map((a) => a.id);
  if (ids.length) await admin('DELETE', '/items/articles', ids);
  await admin('PATCH', `/items/issues/${existing.id}`, { status: 'archived', pdf_file: null, cover_image: null });
  await new Promise((r) => setTimeout(r, 3000));
  await admin('DELETE', `/items/issues/${existing.id}`);
  if (existing.folder) {
    const subs = await admin('GET', `/folders?filter[parent][_eq]=${existing.folder}&fields=id`);
    const files = await admin('GET', `/files?filter[folder][_in]=${[existing.folder, ...subs.map((s) => s.id)].join(',')}&fields=id,filename_download&limit=-1`);
    for (const f of files) if (/^swinvibes-990-/.test(f.filename_download)) await admin('DELETE', `/files/${f.id}`); else console.log('kept shared file', f.filename_download);
    for (const s of subs) await admin('DELETE', `/folders/${s.id}`);
    await admin('DELETE', `/folders/${existing.folder}`);
  }
  console.log('demo removed');
  process.exit(0);
}
if (existing) { console.log('demo already exists'); process.exit(0); }
const src = (await admin('GET', '/items/issues/1?fields=cover_image,pdf_file,cover_topics,tagline,title'));
const arts = await admin('GET', `/items/articles?filter[issue_id][_eq]=1&sort=position&limit=-1&fields=position,layout,bg_tone,section_label,kicker,title,deck,hero_image,hero_caption,categories.categories_id,${contentFields().join(',')}`);
const issue = await admin('POST', '/items/issues', { number: 990, title: src.title, tagline: src.tagline, month_label: 'DEMO', cover_topics: src.cover_topics, status: 'in_production', page_count: 16 });
await eic('PATCH', `/items/issues/${issue.id}`, { cover_image: src.cover_image, pdf_file: src.pdf_file });
for (const [i, a] of arts.entries()) {
  const content = a.content.map((c) => {
    const { id, ...item } = c.item;
    if (item.images) item.images = item.images.map((g) => ({ directus_files_id: g.directus_files_id }));
    return { collection: c.collection, item };
  });
  const created = await eic('POST', '/items/articles', { issue_id: issue.id, position: a.position, layout: a.layout, bg_tone: a.bg_tone, section_label: a.section_label,
    kicker: a.kicker, title: a.title, deck: a.deck, hero_image: a.hero_image, hero_caption: a.hero_caption, content,
    categories: (a.categories ?? []).map((c) => ({ categories_id: c.categories_id })) });
  await eic('PATCH', `/items/articles/${created.id}`, { status: 'approved' });
}
for (let t = 0; t < 120; t++) {
  const r = await eic('GET', `/swinvibes/issues/${issue.id}/readiness`);
  if (r.ok) break;
  if (t === 119) throw new Error(JSON.stringify(r.errors));
  await new Promise((res) => setTimeout(res, 1000));
}
await eic('PATCH', `/items/issues/${issue.id}`, { status: 'ready' });
await eic('PATCH', `/items/issues/${issue.id}`, { status: 'published' });
console.log('demo published', (await admin('GET', `/items/issues/${issue.id}?fields=slug`)).slug);
