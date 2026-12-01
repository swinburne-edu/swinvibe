// Sprint 2 — roles, policies and permissions (idempotent; permissions of SWIN VIBES policies are rebuilt each run).
// Usage: Directus running, then `npm run setup:access`.
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { connect } from './lib/directus.mjs';
import { ROLES, BLOCKS } from './lib/roles.mjs';

const { api, env, root } = await connect();

const JUNCTIONS = ['articles_content', 'pages_content', 'articles_contributors', 'articles_categories', 'articles_tags', 'block_gallery_files'];
const SITE = ['settings', 'navigation', 'redirects'];
const CONTENT = ['issues', 'articles', 'pages', 'categories', 'tags', 'contributors', ...BLOCKS, ...JUNCTIONS];
const CRUD = ['create', 'read', 'update', 'delete'];
const USER_FIELDS = ['id', 'first_name', 'last_name', 'email', 'avatar', 'role'];
const enforceTfa = env.SV_ENFORCE_TFA === 'true';

const ARTICLE_WRITABLE_BY_STAFF = ['draft', 'in_review', 'changes_requested'];
const ARTICLE_STAFF_TARGETS = ['draft', 'in_review'];
const ISSUE_EDITOR_STATES = ['planning', 'in_production'];

// field lists (for column-level restrictions)
const fieldCache = {};
async function fieldsOf(collection) {
  fieldCache[collection] ??= (await api('GET', `/fields/${collection}`)).map((f) => f.field);
  return fieldCache[collection];
}
const without = async (collection, exclude) => (await fieldsOf(collection)).filter((f) => !exclude.includes(f));

// ---------------------------------------------------------------- permission sets
const p = (collection, action, o = {}) => ({
  collection, action,
  permissions: o.filter ?? {}, validation: o.validation ?? {}, presets: o.presets ?? null, fields: o.fields ?? ['*'],
});
const crud = (collections, actions = CRUD, o = {}) => collections.flatMap((c) => actions.map((a) => p(c, a, o)));
const own = { user_created: { _eq: '$CURRENT_USER' } };
const statusIn = (list) => ({ status: { _in: list } });

const systemFor = (level) => [
  p('directus_users', 'read', { fields: USER_FIELDS }),
  p('directus_revisions', 'read'),
  p('directus_folders', 'read'),
  ...(level === 'full' ? crud(['directus_files', 'directus_folders'], ['create', 'update', 'delete']) : []),
  ...(level === 'full' ? [p('directus_files', 'read')] : []),
  ...(level === 'editor' ? crud(['directus_files'], ['create', 'read', 'update']) : []),
  ...(level === 'own' ? [p('directus_files', 'create'), p('directus_files', 'read'),
    p('directus_files', 'update', { filter: { uploaded_by: { _eq: '$CURRENT_USER' } } })] : []),
  ...(level !== 'own' ? crud(['directus_versions'], ['create', 'read', 'update', 'delete']) : []),
];

const sets = {
  [ROLES.EIC]: async () => [
    ...crud(CONTENT),
    ...crud(SITE, ['read']),
    ...systemFor('full'),
  ],

  [ROLES.EDITOR]: async () => [
    p('issues', 'read'),
    p('issues', 'update', { filter: statusIn(ISSUE_EDITOR_STATES), validation: statusIn(ISSUE_EDITOR_STATES) }),
    p('articles', 'create', { validation: statusIn(ARTICLE_STAFF_TARGETS), presets: { status: 'draft' } }),
    p('articles', 'read'),
    p('articles', 'update', { filter: statusIn(ARTICLE_WRITABLE_BY_STAFF), validation: statusIn(ARTICLE_STAFF_TARGETS) }),
    p('articles', 'delete', { filter: { status: { _eq: 'draft' } } }),
    ...crud(['pages', 'categories'], ['read']),
    ...crud(['tags'], ['create', 'read']),
    ...crud(['contributors'], ['create', 'read', 'update']),
    ...crud([...BLOCKS, ...JUNCTIONS]),
    ...crud(SITE, ['read']),
    ...systemFor('editor'),
  ],

  [ROLES.CONTRIBUTOR]: async () => [
    p('issues', 'read'),
    p('articles', 'create', { validation: statusIn(ARTICLE_STAFF_TARGETS), presets: { status: 'draft' } }),
    p('articles', 'read', { filter: own }),
    p('articles', 'update', { filter: { _and: [own, statusIn(['draft', 'changes_requested'])] }, validation: statusIn(ARTICLE_STAFF_TARGETS) }),
    p('articles', 'delete', { filter: { _and: [own, { status: { _eq: 'draft' } }] } }),
    ...crud(['categories', 'contributors'], ['read']),
    ...crud(['tags'], ['create', 'read']),
    ...crud([...BLOCKS, ...JUNCTIONS]),
    ...crud(['settings'], ['read']),
    ...systemFor('own'),
  ],

  [ROLES.DESIGNER]: async () => [
    p('issues', 'read'),
    p('issues', 'update', { fields: ['cover_image', 'pdf_file', 'flipbook_regenerate', 'page_count', 'og_image'] }),
    p('articles', 'read'),
    p('articles', 'update', { fields: ['hero_image', 'hero_caption', 'og_image'] }),
    ...crud(['block_image', 'block_gallery', 'block_gallery_files'], ['create', 'read', 'update']),
    ...crud([...BLOCKS.filter((b) => !['block_image', 'block_gallery'].includes(b)), ...JUNCTIONS.filter((j) => j !== 'block_gallery_files')], ['read']),
    ...crud(['pages', 'categories', 'tags', 'contributors', ...SITE], ['read']),
    ...systemFor('full'),
  ],

  // Server-side token for the Nuxt site. Never exposed to browsers.
  [ROLES.SITE_READER]: async () => {
    const published = { status: { _eq: 'published' } };
    const live = { _and: [published, { published_at: { _lte: '$NOW' } }] };
    return [
      p('issues', 'read', { filter: live, fields: await without('issues', ['user_created', 'user_updated']) }),
      p('articles', 'read', {
        filter: { _and: [published, { published_at: { _lte: '$NOW' } },
          { _or: [{ issue_id: { _null: true } }, { issue_id: { status: { _eq: 'published' } } }] }] },
        fields: await without('articles', ['review_note', 'user_created', 'user_updated']),
      }),
      p('pages', 'read', { filter: published, fields: await without('pages', ['user_created', 'user_updated']) }),
      p('articles_content', 'read', { filter: { articles_id: { status: { _eq: 'published' } } } }),
      p('pages_content', 'read', { filter: { pages_id: { status: { _eq: 'published' } } } }),
      p('contributors', 'read', { fields: await without('contributors', ['user']) }),
      ...crud(['categories', 'tags', 'articles_contributors', 'articles_categories', 'articles_tags', 'block_gallery_files', ...BLOCKS, ...SITE], ['read']),
      p('directus_files', 'read'),
    ];
  },
};

const policyMeta = {
  [ROLES.EIC]: { icon: 'workspace_premium', description: 'Duyệt, xuất bản, quản lý số báo', app_access: true, enforce_tfa: enforceTfa },
  [ROLES.EDITOR]: { icon: 'edit_note', description: 'Soạn/sửa bài chưa xuất bản, gửi duyệt', app_access: true },
  [ROLES.CONTRIBUTOR]: { icon: 'draw', description: 'Viết bài của mình, gửi duyệt', app_access: true },
  [ROLES.DESIGNER]: { icon: 'palette', description: 'Ảnh, bìa, PDF, flipbook', app_access: true },
  [ROLES.SITE_READER]: { icon: 'travel_explore', description: 'Token chỉ đọc nội dung đã xuất bản cho site Nuxt (server-side)', app_access: false },
};

// ---------------------------------------------------------------- apply
async function findOne(collection, filter) {
  const qs = Object.entries(filter).map(([k, v]) => `filter[${k}][_eq]=${encodeURIComponent(v)}`).join('&');
  return (await api('GET', `/${collection}?${qs}&limit=1`))[0];
}

async function rebuildPermissions(policyId, perms) {
  const existing = await api('GET', `/permissions?filter[policy][_eq]=${policyId}&limit=-1&fields=id`);
  if (existing.length) await api('DELETE', '/permissions', existing.map((e) => e.id));
  if (perms.length) await api('POST', '/permissions', perms.map((x) => ({ ...x, policy: policyId })));
}

const summary = [];
for (const [name, build] of Object.entries(sets)) {
  let policy = await findOne('policies', { name });
  const meta = { name, admin_access: false, ...policyMeta[name] };
  policy = policy ? await api('PATCH', `/policies/${policy.id}`, meta) : await api('POST', '/policies', meta);

  let role = await findOne('roles', { name });
  role ??= await api('POST', '/roles', { name, icon: policyMeta[name].icon, description: policyMeta[name].description });
  const access = await api('GET', `/access?filter[role][_eq]=${role.id}&filter[policy][_eq]=${policy.id}`);
  if (!access.length) await api('POST', '/access', { role: role.id, policy: policy.id });

  const perms = await build();
  await rebuildPermissions(policy.id, perms);
  summary.push(`${name}: ${perms.length} permissions`);
}

// Public: NOTHING. Granting directus_files read would also let anyone list every file (incl. PDFs/images of
// unpublished issues) via GET /files. Browsers get images/PDFs through the Nuxt site's /assets proxy, which
// uses the server-only Site Reader token. CMS users load assets with their own session.
const publicPolicy = await findOne('policies', { name: '$t:public_label' });
await rebuildPermissions(publicPolicy.id, []);
summary.push('Public: no permissions (assets served via site proxy)');

// Site Reader service user with a static token (stored in .env, never committed)
const readerRole = await findOne('roles', { name: ROLES.SITE_READER });
let reader = await findOne('users', { email: 'site-reader@example.com' });
let token = env.SITE_READER_TOKEN;
if (!token) {
  token = randomBytes(24).toString('base64url');
  appendFileSync(path.join(root, '.env'), `\n# Static token of the Site Reader service user (used by Nuxt server)\nSITE_READER_TOKEN="${token}"\n`);
}
if (!reader) {
  reader = await api('POST', '/users', { email: 'site-reader@example.com', first_name: 'Site', last_name: 'Reader', role: readerRole.id, token, status: 'active' });
} else {
  await api('PATCH', `/users/${reader.id}`, { role: readerRole.id, token });
}

// Default UI language for the Studio
await api('PATCH', '/settings', { default_language: 'vi-VN', project_name: 'SWIN VIBES CMS', project_color: '#C83447' });

console.log(summary.join('\n'));
console.log('Site Reader user ready (token in .env as SITE_READER_TOKEN). TFA enforced for EIC:', enforceTfa);
