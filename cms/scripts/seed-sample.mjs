// Sprint 1 — sample data to verify the content model (Issue 01 + 2 articles with blocks).
// Usage: npm run seed:sample -- [cover.jpg] [gateway.jpg]   (images optional)
// Idempotent: skips if Issue number 1 already exists.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { connect } from './lib/directus.mjs';

const { api } = await connect();
const [coverPath, gatewayPath] = process.argv.slice(2);

const existing = await api('GET', '/items/issues?filter[number][_eq]=1&fields=id');
if (existing.length) {
  console.log('Issue 01 already exists — skipping seed.');
  process.exit(0);
}

async function upload(file, title) {
  if (!file || !existsSync(file)) return null;
  const fd = new FormData();
  fd.append('title', title);
  fd.append('file', new Blob([readFileSync(file)], { type: 'image/jpeg' }), path.basename(file));
  const f = await api('POST', '/files', fd);
  await api('PATCH', `/files/${f.id}`, { description: title });
  return f.id;
}

// settings (singleton) — contact details from the PDF; must be reconfirmed before publishing (proofing note)
await api('PATCH', '/items/settings', {
  site_name: 'SWIN VIBES',
  site_tagline: 'The Swinburne Vietnam Student Magazine',
  hotline: '0939 403 555',
  official_website: 'swinburne-vn.edu.vn',
  campuses: [
    { city: 'Hanoi', address: '80 Duy Tan Street, Cau Giay Ward, Hanoi' },
    { city: 'Ho Chi Minh City', address: 'A35 Bach Dang Street, Tan Son Hoa Ward, HCMC' },
    { city: 'Da Nang', address: 'Lot 1+2-A14-16, 2/9 Street, Hoa Cuong Ward' },
    { city: 'Can Tho', address: '600 Nguyen Van Cu Street, An Binh Ward' },
  ],
});

const cats = ['Editorial', 'Graduation', 'Achievement', 'New students', 'Support', 'Community', 'Creative learning',
  'Student life', 'Campus culture', 'Industry', 'Business', 'Global pathways', 'Challenges', 'Careers'];
const catRows = await api('POST', '/items/categories', cats.map((name, i) => ({
  name, slug: name.toLowerCase().replace(/\s+/g, '-'), sort: i + 1,
})));
const catId = (name) => catRows.find((c) => c.name === name).id;

const cover = await upload(coverPath, 'Cohort 5 graduation ceremony');
const gateway = await upload(gatewayPath, 'Global Gateway 2027 destinations');

const issue = await api('POST', '/items/issues', {
  status: 'in_production',
  number: 1,
  slug: '01-november-2026',
  month_label: 'NOVEMBER 2026',
  page_count: 16,
  title: 'The people. The moments. The possibilities.',
  tagline: 'The Swinburne Vietnam Student Magazine',
  cover_topics: ['Graduation', 'Community', 'Creativity', 'Global opportunities'],
  cover_image: cover,
});

await api('POST', '/items/articles', [
  {
    issue_id: issue.id, position: 3, status: 'draft', layout: 'hero_photo', bg_tone: 'cream', locale: 'en',
    section_label: 'GRADUATION', kicker: 'THE COVER STORY', title: 'A milestone to remember',
    slug: 'a-milestone-to-remember',
    deck: "Cohort 5's graduation celebrates the work, courage and friendship behind every degree.",
    hero_image: cover, hero_caption: 'Graduation ceremony · Source newsletter photo',
    categories: [{ categories_id: catId('Graduation') }],
    content: [
      { collection: 'block_two_columns', item: {
        left_subhead: 'THE MOMENT ARRIVES',
        left_body: '<p>Graduation is both an ending and an invitation to begin again. For Cohort 5, it recognises years of assessments, presentations, collaborative projects and unfamiliar challenges that gradually became new skills. The ceremonies are also shared moments for families and friends, whose encouragement often matters as much as what happens in the classroom.</p>',
        right_subhead: 'FOUR LOCATIONS, ONE COMMUNITY',
        right_body: '<p>The 2026 graduation calendar brought ceremonies to Ho Chi Minh City on 7 November, Hanoi on 8 November and Da Nang on 14 November, with Melbourne ceremonies scheduled for 17–18 December. Together, these milestones underline the international connection at the heart of the Swinburne experience.</p>',
      } },
      { collection: 'block_pull_quote', item: {
        text: 'A degree is a milestone. The confidence, friendships and curiosity built along the way are what graduates carry forward.',
      } },
    ],
  },
  {
    issue_id: issue.id, position: 13, status: 'draft', layout: 'poster', bg_tone: 'mint', locale: 'en',
    section_label: 'GLOBAL PATHWAYS', kicker: 'LEARNING ACROSS BORDERS', title: 'Global Gateway 2027',
    slug: 'global-gateway-2027',
    deck: 'A choice of international study tours invites Gen 8 to explore technology, business and culture.',
    hero_image: gateway,
    categories: [{ categories_id: catId('Global pathways') }],
    content: [
      { collection: 'block_two_columns', item: {
        left_subhead: 'THREE PATHWAYS',
        left_body: '<p>The January 2027 Global Gateway offers three themed destinations: Malaysia for the ASEAN digital economy and cross-cultural communication; China for digital economy, e-commerce and innovation; and Taiwan for advanced manufacturing and semiconductor technology.</p>',
        right_subhead: 'A DIFFERENT CLASSROOM',
        right_body: '<p>Study tours can combine visits to partner institutions, industry engagement and cultural experiences. Each student is permitted to register for one programme only.</p>',
      } },
      { collection: 'block_list', item: {
        title: 'Destinations',
        items: [
          { label: 'Malaysia', detail: 'ASEAN Digital Economy & Cross-cultural Communication' },
          { label: 'China', detail: 'Digital Economy, E-commerce & Innovation' },
          { label: 'Taiwan', detail: 'Advanced Manufacturing & Semiconductor Technology' },
        ],
      } },
    ],
  },
]);

console.log(`Seeded Issue 01 (id ${issue.id}), 2 articles, ${catRows.length} categories, ${[cover, gateway].filter(Boolean).length} images.`);
