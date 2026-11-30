// Sprint 1 — create SWIN VIBES content model in Directus (idempotent).
// Usage: Directus running on PUBLIC_URL, then `npm run setup:schema`.
// After it succeeds run `npm run schema:snapshot` to version the schema.
import mysql from 'mysql2/promise';
import { connect } from './lib/directus.mjs';

const { api, env } = await connect();

// ---------------------------------------------------------------- field DSL
const ch = (...pairs) => pairs.map(([value, text]) => ({ value, text }));

const F = {
  id: () => ({
    field: 'id', type: 'integer',
    meta: { hidden: true, readonly: true, interface: 'input' },
    schema: { is_primary_key: true, has_auto_increment: true },
  }),
  str: (field, o = {}) => ({
    field, type: 'string',
    meta: { interface: 'input', width: o.width ?? 'full', required: !!o.required, note: o.note,
      options: o.max ? { softLength: o.max } : (o.slug ? { slug: true, trim: true } : null) },
    schema: { max_length: o.len ?? 255, is_unique: !!o.unique, is_nullable: !o.required, default_value: o.default ?? null },
  }),
  text: (field, o = {}) => ({
    field, type: 'text',
    meta: { interface: 'input-multiline', width: 'full', note: o.note, hidden: !!o.hidden, readonly: !!o.readonly },
    schema: {},
  }),
  rich: (field, o = {}) => ({
    field, type: 'text',
    meta: {
      interface: 'input-rich-text-html', width: 'full', note: o.note,
      options: { toolbar: ['bold', 'italic', 'link', 'bullist', 'numlist', 'removeformat', 'undo', 'redo'] },
    },
    schema: {},
  }),
  int: (field, o = {}) => ({
    field, type: 'integer',
    meta: { interface: 'input', width: o.width ?? 'half', required: !!o.required, hidden: !!o.hidden, readonly: !!o.readonly, note: o.note },
    schema: { is_unique: !!o.unique, is_nullable: !o.required, default_value: o.default ?? null },
  }),
  date: (field, o = {}) => ({
    field, type: o.type ?? 'timestamp',
    meta: { interface: 'datetime', width: 'half', note: o.note, readonly: !!o.readonly },
    schema: {},
  }),
  select: (field, choices, def, o = {}) => ({
    field, type: 'string',
    meta: { interface: 'select-dropdown', display: 'labels', width: o.width ?? 'half', required: true,
      options: { choices }, display_options: { choices }, note: o.note },
    schema: { default_value: def, is_nullable: false, max_length: 40 },
  }),
  json: (field, o = {}) => ({
    field, type: 'json',
    meta: { interface: o.interface ?? 'input-code', width: 'full', note: o.note, hidden: !!o.hidden,
      readonly: !!o.readonly, options: o.options ?? (o.interface ? null : { language: 'JSON' }), special: ['cast-json'] },
    schema: {},
  }),
  tags: (field, o = {}) => F.json(field, { ...o, interface: 'tags', options: { allowCustom: true } }),
  repeater: (field, fields, o = {}) => F.json(field, { ...o, interface: 'list', options: { fields, template: o.template } }),
  file: (field, o = {}) => ({
    field, type: 'uuid',
    meta: { interface: o.image === false ? 'file' : 'file-image', special: ['file'], width: o.width ?? 'half', note: o.note },
    schema: {},
  }),
  m2o: (field, type = 'integer', o = {}) => ({
    field, type,
    meta: { interface: 'select-dropdown-m2o', special: ['m2o'], width: o.width ?? 'half', note: o.note, readonly: !!o.readonly,
      options: o.template ? { template: o.template } : null, display: 'related-values',
      display_options: o.template ? { template: o.template } : null },
    schema: {},
  }),
  alias: (field, special, iface, o = {}) => ({
    field, type: 'alias',
    meta: { special: [special], interface: iface, width: 'full', note: o.note, options: o.options ?? null },
  }),
  divider: (field, title) => ({
    field, type: 'alias',
    meta: { special: ['alias', 'no-data'], interface: 'presentation-divider', width: 'full', options: { title } },
  }),
  sort: () => ({ field: 'sort', type: 'integer', meta: { hidden: true, interface: 'input' }, schema: {} }),
  bool: (field, o = {}) => ({
    field, type: 'boolean',
    meta: { interface: 'boolean', special: ['cast-boolean'], width: o.width ?? 'half', note: o.note },
    schema: { default_value: false, is_nullable: false },
  }),
};

const audit = () => [
  { field: 'user_created', type: 'uuid', meta: { special: ['user-created'], interface: 'select-dropdown-m2o', readonly: true, hidden: true, width: 'half', display: 'user' }, schema: {} },
  { field: 'date_created', type: 'timestamp', meta: { special: ['date-created'], interface: 'datetime', readonly: true, hidden: true, width: 'half', display: 'datetime', display_options: { relative: true } }, schema: {} },
  { field: 'user_updated', type: 'uuid', meta: { special: ['user-updated'], interface: 'select-dropdown-m2o', readonly: true, hidden: true, width: 'half', display: 'user' }, schema: {} },
  { field: 'date_updated', type: 'timestamp', meta: { special: ['date-updated'], interface: 'datetime', readonly: true, hidden: true, width: 'half', display: 'datetime', display_options: { relative: true } }, schema: {} },
];

const SEO = () => [
  F.divider('div_seo', 'SEO & chia sẻ'),
  F.str('seo_title', { max: 70, note: 'Để trống = dùng tiêu đề' }),
  F.str('seo_description', { len: 300, max: 160 }),
  F.file('og_image', { note: 'Ảnh khi chia sẻ Facebook/Zalo (1200×630)' }),
];

const ARTICLE_STATUS = ch(['draft', 'Nháp'], ['in_review', 'Chờ duyệt'], ['changes_requested', 'Yêu cầu sửa'],
  ['approved', 'Đã duyệt'], ['published', 'Đã xuất bản'], ['archived', 'Lưu trữ']);
const ISSUE_STATUS = ch(['planning', 'Lên kế hoạch'], ['in_production', 'Đang làm'], ['ready', 'Sẵn sàng'],
  ['published', 'Đã xuất bản'], ['archived', 'Lưu trữ']);
const PAGE_STATUS = ch(['draft', 'Nháp'], ['published', 'Đã xuất bản']);

const BLOCKS = ['block_section', 'block_two_columns', 'block_image', 'block_gallery', 'block_callout',
  'block_pull_quote', 'block_list', 'block_event', 'block_embed', 'block_contact'];

// ---------------------------------------------------------------- collections
const vi = (t) => [{ language: 'vi-VN', translation: t }];
const folder = (collection, label, icon, sort) => ({
  collection, schema: null, meta: { icon, translations: vi(label), sort, collapse: 'open' },
});

const collections = [
  folder('content', 'Nội dung', 'auto_stories', 1),
  folder('taxonomy', 'Phân loại', 'sell', 2),
  folder('blocks', 'Khối nội dung', 'view_quilt', 3),
  folder('site', 'Cấu hình site', 'settings', 4),

  {
    collection: 'issues',
    meta: { group: 'content', sort: 1, icon: 'menu_book', translations: vi('Số báo'), note: 'Mỗi số SWIN VIBES',
      display_template: 'Số {{number}} · {{month_label}}', archive_field: 'status', archive_value: 'archived',
      unarchive_value: 'planning', sort_field: null },
    fields: [
      F.id(),
      F.select('status', ISSUE_STATUS, 'planning'),
      F.date('published_at', { note: 'Ngày giờ xuất bản (có thể hẹn giờ)' }),
      F.int('number', { required: true, unique: true, note: 'Số thứ tự: 1, 2, 3…' }),
      F.str('slug', { unique: true, width: 'half', slug: true, len: 120, note: 'vd: 01-november-2026' }),
      F.str('month_label', { width: 'half', len: 40, note: 'vd: NOVEMBER 2026' }),
      F.int('page_count', { note: 'Số trang của số báo (mặc định 16)', default: 16 }),
      F.str('title', { required: true, len: 200, note: 'Tiêu đề bìa' }),
      F.str('tagline'),
      F.tags('cover_topics', { note: 'vd: Graduation, Community, Creativity' }),
      F.file('cover_image', { note: 'Ảnh bìa (bắt buộc trước khi Sẵn sàng)' }),
      F.file('pdf_file', { image: false, note: 'Bản PDF để tải về / lật trang' }),
      F.text('editor_note', { note: 'Lời ban biên tập (tuỳ chọn)' }),
      F.divider('div_flipbook', 'Bản lật trang (flipbook)'),
      F.select('flipbook_status', ch(['none', 'Chưa có'], ['processing', 'Đang xử lý'], ['done', 'Hoàn tất'], ['error', 'Lỗi']), 'none',
        { note: 'Tự cập nhật khi upload PDF' }),
      F.bool('flipbook_regenerate', { note: 'Bật rồi Lưu để tạo lại ảnh trang từ PDF' }),
      F.date('flipbook_generated_at', { readonly: true }),
      F.text('flipbook_error', { readonly: true }),
      F.json('flipbook_pages', { readonly: true, note: 'Tự sinh khi xuất ảnh trang từ PDF' }),
      F.m2o('folder', 'uuid', { template: '{{name}}', note: 'Thư mục file của số (tự tạo)', readonly: true }),
      F.json('theme', { note: 'Tuỳ chọn: {"accent":"#C83447"}' }),
      ...SEO(),
      ...audit(),
    ],
  },
  {
    collection: 'articles',
    meta: { group: 'content', sort: 2, icon: 'article', translations: vi('Bài viết'),
      display_template: '{{title}}', archive_field: 'status', archive_value: 'archived', unarchive_value: 'draft',
      sort_field: 'position' },
    fields: [
      F.id(),
      F.select('status', ARTICLE_STATUS, 'draft'),
      F.date('published_at'),
      F.m2o('issue_id', 'integer', { template: 'Số {{number}} · {{month_label}}', note: 'Để trống nếu là bài web lẻ' }),
      F.int('position', { note: 'Thứ tự trang trong số (1 = bìa)' }),
      F.select('layout', ch(['cover', 'Bìa'], ['editorial', 'Lời BBT'], ['hero_photo', '1 ảnh lớn'],
        ['two_photo', '2 ảnh'], ['poster', 'Poster'], ['contact', 'Liên hệ']), 'two_photo'),
      F.select('bg_tone', ch(['cream', 'Kem'], ['blue', 'Xanh nhạt'], ['beige', 'Be'], ['mint', 'Bạc hà'],
        ['lavender', 'Tím nhạt']), 'cream'),
      F.divider('div_head', 'Phần đầu bài'),
      F.str('section_label', { width: 'half', len: 40, note: 'Chân trang, vd: GRADUATION' }),
      F.str('kicker', { width: 'half', len: 80, max: 40, note: 'Dòng đỏ trên tiêu đề, vd: THE COVER STORY' }),
      F.str('title', { required: true, len: 200, max: 60 }),
      F.str('slug', { width: 'half', len: 160, slug: true, note: 'Tự sinh từ tiêu đề nếu để trống (Sprint 2)' }),
      F.select('locale', ch(['en', 'English'], ['vi', 'Tiếng Việt']), 'en'),
      F.str('deck', { len: 300, max: 140, note: 'Sapo 1 câu dưới tiêu đề' }),
      F.file('hero_image'),
      F.str('hero_caption', { len: 160, width: 'half' }),
      F.divider('div_body', 'Nội dung'),
      F.alias('content', 'm2a', 'list-m2a', { note: 'Thêm và sắp xếp các khối nội dung' }),
      F.text('excerpt', { note: 'Tóm tắt cho thẻ bài / RSS (tự sinh nếu trống – Sprint 2)' }),
      F.int('reading_minutes', { readonly: true }),
      F.text('search_text', { hidden: true }),
      F.divider('div_tax', 'Phân loại & tác giả'),
      F.alias('authors', 'm2m', 'list-m2m', { options: { template: '{{contributors_id.name}}' } }),
      F.alias('categories', 'm2m', 'list-m2m', { options: { template: '{{categories_id.name}}' } }),
      F.alias('tags', 'm2m', 'list-m2m', { options: { template: '{{tags_id.name}}' } }),
      F.m2o('translation_of', 'integer', { template: '{{title}}', note: 'Bài gốc nếu đây là bản dịch' }),
      F.divider('div_review', 'Duyệt bài'),
      F.text('review_note', { note: 'Ghi chú của người duyệt khi yêu cầu sửa' }),
      ...SEO(),
      F.str('canonical_url'),
      ...audit(),
    ],
  },
  {
    collection: 'pages',
    meta: { group: 'content', sort: 3, icon: 'description', translations: vi('Trang tĩnh'), display_template: '{{title}}' },
    fields: [
      F.id(),
      F.select('status', PAGE_STATUS, 'draft'),
      F.str('title', { required: true }),
      F.str('slug', { unique: true, slug: true }),
      F.alias('content', 'm2a', 'list-m2a'),
      ...SEO(),
      ...audit(),
    ],
  },

  // taxonomy
  {
    collection: 'categories',
    meta: { group: 'taxonomy', sort: 1, icon: 'category', translations: vi('Chủ đề'), display_template: '{{name}}', sort_field: 'sort' },
    fields: [F.id(), F.sort(), F.str('name', { required: true, width: 'half' }), F.str('slug', { unique: true, slug: true, width: 'half' }),
      F.text('description'), { field: 'color', type: 'string', meta: { interface: 'select-color', width: 'half' }, schema: { max_length: 9 } }],
  },
  {
    collection: 'tags',
    meta: { group: 'taxonomy', sort: 2, icon: 'tag', translations: vi('Thẻ'), display_template: '{{name}}' },
    fields: [F.id(), F.str('name', { required: true, width: 'half' }), F.str('slug', { unique: true, slug: true, width: 'half' })],
  },
  {
    collection: 'contributors',
    meta: { group: 'taxonomy', sort: 3, icon: 'badge', translations: vi('Cộng tác viên'), display_template: '{{name}}' },
    fields: [F.id(), F.str('name', { required: true, width: 'half' }), F.str('role_title', { width: 'half', note: 'vd: Student reporter' }),
      F.file('avatar'), F.m2o('user', 'uuid', { template: '{{first_name}} {{last_name}}', note: 'Tài khoản CMS (tuỳ chọn)' }), F.text('bio')],
  },

  // blocks
  { collection: 'block_section', meta: { group: 'blocks', sort: 1, icon: 'notes', hidden: false, translations: vi('Đoạn có tiêu đề phụ'), display_template: '{{subhead}}' },
    fields: [F.id(), F.str('subhead', { note: 'Tiêu đề phụ in hoa, vd: THE MOMENT ARRIVES' }), F.rich('body')] },
  { collection: 'block_two_columns', meta: { group: 'blocks', sort: 2, icon: 'view_column', translations: vi('Hai cột'), display_template: '{{left_subhead}} | {{right_subhead}}' },
    fields: [F.id(), F.str('left_subhead', { width: 'half' }), F.str('right_subhead', { width: 'half' }), F.rich('left_body'), F.rich('right_body')] },
  { collection: 'block_image', meta: { group: 'blocks', sort: 3, icon: 'image', translations: vi('Ảnh'), display_template: '{{caption}}' },
    fields: [F.id(), F.file('file', { width: 'full' }), F.str('caption', { width: 'half' }), F.str('credit', { width: 'half' }),
      F.select('size', ch(['full', 'Toàn khổ'], ['half', 'Nửa khổ']), 'full')] },
  { collection: 'block_gallery', meta: { group: 'blocks', sort: 4, icon: 'photo_library', translations: vi('Bộ ảnh'), display_template: 'Bộ ảnh ({{layout}})' },
    fields: [F.id(), F.select('layout', ch(['2-up', '2 ảnh'], ['3-up', '3 ảnh'], ['strip', 'Dải ngang']), '2-up'),
      F.alias('images', 'files', 'files'), F.str('caption')] },
  { collection: 'block_callout', meta: { group: 'blocks', sort: 5, icon: 'campaign', translations: vi('Hộp nhấn'), display_template: '{{label}}' },
    fields: [F.id(), F.str('label', { width: 'half', note: 'vd: YOUR FIRST-WEEK TOOLKIT' }),
      F.select('style', ch(['box', 'Hộp'], ['quote', 'Trích dẫn'], ['toolkit', 'Danh sách gọn']), 'box'), F.text('text')] },
  { collection: 'block_pull_quote', meta: { group: 'blocks', sort: 6, icon: 'format_quote', translations: vi('Câu trích nổi bật'), display_template: '{{text}}' },
    fields: [F.id(), F.text('text'), F.str('attribution')] },
  { collection: 'block_list', meta: { group: 'blocks', sort: 7, icon: 'format_list_bulleted', translations: vi('Danh sách'), display_template: '{{title}}' },
    fields: [F.id(), F.str('title'), F.repeater('items', [
      { field: 'label', name: 'Mục', type: 'string', meta: { interface: 'input', width: 'half' } },
      { field: 'detail', name: 'Chi tiết', type: 'string', meta: { interface: 'input', width: 'half' } },
    ], { template: '{{label}}: {{detail}}' })] },
  { collection: 'block_event', meta: { group: 'blocks', sort: 8, icon: 'event', translations: vi('Sự kiện / mốc'), display_template: '{{name}}' },
    fields: [F.id(), F.str('name', { required: true }), F.date('event_date', { type: 'date' }), F.str('location', { width: 'half' }), F.text('description')] },
  { collection: 'block_embed', meta: { group: 'blocks', sort: 9, icon: 'smart_display', translations: vi('Nhúng video'), display_template: '{{url}}' },
    fields: [F.id(), F.str('url', { required: true, note: 'YouTube / Facebook video URL' }), F.str('caption')] },
  { collection: 'block_contact', meta: { group: 'blocks', sort: 10, icon: 'contact_mail', translations: vi('Khối liên hệ'), display_template: '{{heading}}' },
    fields: [F.id(), F.str('heading', { default: 'Editorial & contact' }), F.text('note', { note: 'Thông tin lấy từ Cấu hình site' })] },

  // site
  {
    collection: 'settings',
    meta: { group: 'site', sort: 1, icon: 'tune', singleton: true, translations: vi('Cài đặt chung') },
    fields: [F.id(), F.str('site_name', { default: 'SWIN VIBES' }), F.str('site_tagline', { default: 'The Swinburne Vietnam Student Magazine' }),
      F.file('logo'), F.file('default_og_image'), F.str('hotline', { width: 'half' }), F.str('official_website', { width: 'half' }),
      F.repeater('campuses', [
        { field: 'city', name: 'Cơ sở', type: 'string', meta: { interface: 'input', width: 'half' } },
        { field: 'address', name: 'Địa chỉ', type: 'string', meta: { interface: 'input', width: 'full' } },
      ], { template: '{{city}}' }),
      F.repeater('socials', [
        { field: 'network', name: 'Mạng', type: 'string', meta: { interface: 'input', width: 'half' } },
        { field: 'url', name: 'URL', type: 'string', meta: { interface: 'input', width: 'half' } },
      ], { template: '{{network}}' }),
      F.str('analytics_id', { note: 'GA4 / Plausible (tuỳ chọn)' })],
  },
  {
    collection: 'navigation',
    meta: { group: 'site', sort: 2, icon: 'menu', translations: vi('Menu'), display_template: '{{location}}' },
    fields: [F.id(), F.select('location', ch(['header', 'Đầu trang'], ['footer', 'Chân trang']), 'header'),
      F.repeater('items', [
        { field: 'label', name: 'Nhãn', type: 'string', meta: { interface: 'input', width: 'half' } },
        { field: 'url', name: 'Đường dẫn', type: 'string', meta: { interface: 'input', width: 'half' } },
      ], { template: '{{label}}' })],
  },
  {
    collection: 'redirects',
    meta: { group: 'site', sort: 3, icon: 'alt_route', translations: vi('Chuyển hướng'), display_template: '{{from_path}} → {{to_path}}' },
    fields: [F.id(), F.str('from_path', { required: true, unique: true, width: 'half' }), F.str('to_path', { required: true, width: 'half' }),
      F.select('code', ch(['301', '301 Vĩnh viễn'], ['302', '302 Tạm thời']), '301')],
  },
];

// junctions (hidden)
const junction = (collection, fields) => ({
  collection, meta: { hidden: true, icon: 'import_export', group: null }, fields: [F.id(), ...fields],
});
const plainCol = (field, type = 'integer') => ({ field, type, meta: { hidden: true }, schema: {} });

collections.push(
  junction('articles_content', [plainCol('articles_id'), plainCol('item', 'string'), plainCol('collection', 'string'), F.sort()]),
  junction('pages_content', [plainCol('pages_id'), plainCol('item', 'string'), plainCol('collection', 'string'), F.sort()]),
  junction('articles_contributors', [plainCol('articles_id'), plainCol('contributors_id'), F.sort()]),
  junction('articles_categories', [plainCol('articles_id'), plainCol('categories_id')]),
  junction('articles_tags', [plainCol('articles_id'), plainCol('tags_id')]),
  junction('block_gallery_files', [plainCol('block_gallery_id'), plainCol('directus_files_id', 'uuid'), F.sort()]),
);

// add o2m alias issues.articles
const issueFields = collections.find((c) => c.collection === 'issues').fields;
issueFields.splice(issueFields.findIndex((f) => f.field === 'editor_note'), 0,
  F.alias('articles', 'o2m', 'list-o2m', { note: 'Các trang trong số này', options: { template: '{{position}}. {{title}}', enableLink: true } }));

// ---------------------------------------------------------------- relations
const fileRel = (collection, field) => ({ collection, field, related_collection: 'directus_files', schema: { on_delete: 'SET NULL' } });
const userRel = (collection) => ['user_created', 'user_updated'].map((field) => ({ collection, field, related_collection: 'directus_users', schema: {} }));

const m2a = (junctionCol, parentCol, fkField, aliasField) => [
  { collection: junctionCol, field: 'item', related_collection: null,
    meta: { one_allowed_collections: BLOCKS, one_collection_field: 'collection', junction_field: fkField } },
  { collection: junctionCol, field: fkField, related_collection: parentCol,
    meta: { one_field: aliasField, junction_field: 'item', sort_field: 'sort', one_deselect_action: 'delete' },
    schema: { on_delete: 'CASCADE' } },
];
const m2m = (junctionCol, parentCol, parentFk, relatedCol, relatedFk, aliasField, sortField = null) => [
  { collection: junctionCol, field: relatedFk, related_collection: relatedCol, meta: { junction_field: parentFk }, schema: { on_delete: 'CASCADE' } },
  { collection: junctionCol, field: parentFk, related_collection: parentCol,
    meta: { one_field: aliasField, junction_field: relatedFk, sort_field: sortField, one_deselect_action: 'delete' }, schema: { on_delete: 'CASCADE' } },
];

const relations = [
  ...userRel('issues'), ...userRel('articles'), ...userRel('pages'),
  fileRel('issues', 'cover_image'), fileRel('issues', 'pdf_file'), fileRel('issues', 'og_image'),
  fileRel('articles', 'hero_image'), fileRel('articles', 'og_image'), fileRel('pages', 'og_image'),
  fileRel('contributors', 'avatar'), fileRel('block_image', 'file'),
  fileRel('settings', 'logo'), fileRel('settings', 'default_og_image'),
  { collection: 'issues', field: 'folder', related_collection: 'directus_folders', schema: { on_delete: 'SET NULL' } },
  // Xoá số đang có bài sẽ bị chặn (NO ACTION) — phải gỡ bài trước.
  { collection: 'articles', field: 'issue_id', related_collection: 'issues', meta: { one_field: 'articles', sort_field: 'position' }, schema: { on_delete: 'NO ACTION' } },
  { collection: 'articles', field: 'translation_of', related_collection: 'articles', schema: { on_delete: 'SET NULL' } },
  { collection: 'contributors', field: 'user', related_collection: 'directus_users', schema: { on_delete: 'SET NULL' } },
  ...m2a('articles_content', 'articles', 'articles_id', 'content'),
  ...m2a('pages_content', 'pages', 'pages_id', 'content'),
  ...m2m('articles_contributors', 'articles', 'articles_id', 'contributors', 'contributors_id', 'authors', 'sort'),
  ...m2m('articles_categories', 'articles', 'articles_id', 'categories', 'categories_id', 'categories'),
  ...m2m('articles_tags', 'articles', 'articles_id', 'tags', 'tags_id', 'tags'),
  ...m2m('block_gallery_files', 'block_gallery', 'block_gallery_id', 'directus_files', 'directus_files_id', 'images', 'sort'),
];

// ---------------------------------------------------------------- apply
const existingCols = new Set((await api('GET', '/collections?limit=-1')).map((c) => c.collection));
let created = 0, fieldsAdded = 0, relsAdded = 0;

for (const c of collections) {
  const fields = (c.fields ?? []).map((f, i) => ({ ...f, meta: { ...(f.meta ?? {}), sort: i + 1 } }));
  if (!existingCols.has(c.collection)) {
    const plain = fields.filter((f) => f.type !== 'alias');
    await api('POST', '/collections', { collection: c.collection, meta: c.meta, schema: c.schema === null ? null : {}, fields: c.schema === null ? undefined : plain });
    created++;
    console.log(`+ collection ${c.collection}`);
  }
  if (c.schema === null) continue;
  const have = new Set((await api('GET', `/fields/${c.collection}`)).map((f) => f.field));
  for (const f of fields) {
    if (have.has(f.field)) continue;
    await api('POST', `/fields/${c.collection}`, f);
    fieldsAdded++;
  }
  // keep field order as defined (aliases were added after)
  await api('PATCH', `/fields/${c.collection}`, fields.map((f) => ({ field: f.field, meta: { sort: f.meta.sort } })));
}

const haveRels = new Set((await api('GET', '/relations')).map((r) => `${r.collection}.${r.field}`));
for (const r of relations) {
  if (haveRels.has(`${r.collection}.${r.field}`)) continue;
  await api('POST', '/relations', r);
  relsAdded++;
}

// ---------------------------------------------------------------- DB-level indexes (not expressible via Directus API)
const db = await mysql.createConnection({
  host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER, password: env.DB_PASSWORD, database: env.DB_DATABASE,
});
const indexes = [
  ['articles', 'uq_articles_issue_slug', 'ADD UNIQUE INDEX uq_articles_issue_slug (issue_id, slug)'],
  ['articles', 'idx_articles_status_pub', 'ADD INDEX idx_articles_status_pub (status, published_at)'],
  ['articles', 'idx_articles_issue_pos', 'ADD INDEX idx_articles_issue_pos (issue_id, position)'],
  ['articles', 'ft_articles_search', 'ADD FULLTEXT INDEX ft_articles_search (title, deck, excerpt, search_text)'],
  ['issues', 'idx_issues_status_pub', 'ADD INDEX idx_issues_status_pub (status, published_at)'],
];
for (const [table, name, ddl] of indexes) {
  const [rows] = await db.query('SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1', [table, name]);
  if (rows.length) continue;
  await db.query(`ALTER TABLE \`${table}\` ${ddl}`);
  console.log(`+ index ${table}.${name}`);
}
await db.end();

console.log(`Done: ${created} collections, ${fieldsAdded} fields, ${relsAdded} relations created.`);
