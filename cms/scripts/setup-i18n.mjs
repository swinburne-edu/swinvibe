// Sprint 2 — Vietnamese labels for SWIN VIBES fields (idempotent). Usage: `npm run setup:i18n`.
import { connect } from './lib/directus.mjs';
import { BLOCKS } from './lib/roles.mjs';

const { api } = await connect();

const COMMON = {
  status: 'Trạng thái', published_at: 'Ngày xuất bản', title: 'Tiêu đề', slug: 'Đường dẫn (slug)', tagline: 'Khẩu hiệu',
  seo_title: 'Tiêu đề SEO', seo_description: 'Mô tả SEO', og_image: 'Ảnh chia sẻ', canonical_url: 'URL chuẩn (canonical)',
  name: 'Tên', description: 'Mô tả', color: 'Màu', caption: 'Chú thích', content: 'Nội dung', items: 'Các mục',
  div_seo: 'SEO & chia sẻ', div_head: 'Phần đầu bài', div_body: 'Nội dung', div_tax: 'Phân loại & tác giả', div_review: 'Duyệt bài',
};

const PER = {
  issues: {
    number: 'Số', month_label: 'Nhãn tháng', page_count: 'Số trang', title: 'Tiêu đề bìa', cover_topics: 'Chủ đề trên bìa',
    cover_image: 'Ảnh bìa', pdf_file: 'File PDF', editor_note: 'Lời ban biên tập', flipbook_pages: 'Ảnh trang (flipbook)',
    theme: 'Giao diện riêng', articles: 'Các trang / bài',
    div_flipbook: 'Bản lật trang (flipbook)', flipbook_status: 'Trạng thái flipbook', flipbook_regenerate: 'Tạo lại ảnh trang',
    flipbook_generated_at: 'Tạo lúc', flipbook_error: 'Lỗi flipbook', folder: 'Thư mục file',
  },
  articles: {
    issue_id: 'Thuộc số', position: 'Trang số', layout: 'Bố cục', bg_tone: 'Tông nền', section_label: 'Chuyên mục (chân trang)',
    kicker: 'Dòng giới thiệu (kicker)', locale: 'Ngôn ngữ', deck: 'Sapo', hero_image: 'Ảnh chính', hero_caption: 'Chú thích ảnh chính',
    excerpt: 'Tóm tắt', reading_minutes: 'Phút đọc', authors: 'Tác giả', categories: 'Chủ đề', tags: 'Thẻ',
    translation_of: 'Bản dịch của', review_note: 'Ghi chú duyệt bài',
  },
  pages: {},
  categories: {},
  tags: {},
  contributors: { role_title: 'Chức danh', avatar: 'Ảnh đại diện', user: 'Tài khoản CMS', bio: 'Giới thiệu' },
  block_section: { subhead: 'Tiêu đề phụ', body: 'Nội dung' },
  block_two_columns: { left_subhead: 'Tiêu đề phụ cột trái', right_subhead: 'Tiêu đề phụ cột phải', left_body: 'Cột trái', right_body: 'Cột phải' },
  block_image: { file: 'Ảnh', credit: 'Nguồn ảnh', size: 'Kích thước' },
  block_gallery: { layout: 'Kiểu bộ ảnh', images: 'Ảnh' },
  block_callout: { label: 'Nhãn', style: 'Kiểu', text: 'Nội dung' },
  block_pull_quote: { text: 'Câu trích', attribution: 'Người nói' },
  block_list: {},
  block_event: { event_date: 'Ngày', location: 'Địa điểm' },
  block_embed: { url: 'Đường dẫn video' },
  block_contact: { heading: 'Tiêu đề', note: 'Ghi chú' },
  settings: {
    site_name: 'Tên site', site_tagline: 'Khẩu hiệu site', logo: 'Logo', default_og_image: 'Ảnh chia sẻ mặc định',
    hotline: 'Hotline', official_website: 'Website chính thức', campuses: 'Các cơ sở', socials: 'Mạng xã hội', analytics_id: 'Mã thống kê',
  },
  navigation: { location: 'Vị trí' },
  redirects: { from_path: 'Từ đường dẫn', to_path: 'Đến đường dẫn', code: 'Mã chuyển hướng' },
};

let n = 0;
for (const [collection, dict] of Object.entries(PER)) {
  const fields = await api('GET', `/fields/${collection}`);
  const patch = [];
  for (const f of fields) {
    const label = dict[f.field] ?? COMMON[f.field];
    if (!label) continue;
    const current = f.meta?.translations?.find((t) => t.language === 'vi-VN')?.translation;
    if (current === label) continue;
    patch.push({ field: f.field, meta: { translations: [{ language: 'vi-VN', translation: label }] } });
  }
  if (patch.length) await api('PATCH', `/fields/${collection}`, patch);
  n += patch.length;
}
console.log(`Vietnamese labels updated: ${n} fields (${Object.keys(PER).length} collections, ${BLOCKS.length} block types).`);
