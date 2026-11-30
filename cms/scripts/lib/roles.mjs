// Single source of truth for SWIN VIBES role names (used by setup scripts, tests and the workflow hook).
export const ROLES = {
  EIC: 'Tổng biên tập',
  EDITOR: 'Biên tập viên',
  CONTRIBUTOR: 'Cộng tác viên',
  DESIGNER: 'Thiết kế / Media',
  SITE_READER: 'Site Reader (API)',
};

export const BLOCKS = ['block_section', 'block_two_columns', 'block_image', 'block_gallery', 'block_callout',
  'block_pull_quote', 'block_list', 'block_event', 'block_embed', 'block_contact'];

/**
 * Directus field list that resolves M2A content blocks explicitly per collection.
 * (`content.item.*` would return gallery images as junction ids instead of file ids.)
 * @param {boolean} withFileMeta also fetch id/description of image files (for alt text)
 */
export function contentFields(withFileMeta = false) {
  const gallery = withFileMeta
    ? ['content.item:block_gallery.images.directus_files_id.id', 'content.item:block_gallery.images.directus_files_id.description']
    : ['content.item:block_gallery.images.directus_files_id'];
  const image = withFileMeta
    ? ['content.item:block_image.*', 'content.item:block_image.file.id', 'content.item:block_image.file.description']
    : ['content.item:block_image.*'];
  return [
    'content.collection',
    ...BLOCKS.filter((b) => !['block_gallery', 'block_image'].includes(b)).map((b) => `content.item:${b}.*`),
    'content.item:block_gallery.id', 'content.item:block_gallery.layout', 'content.item:block_gallery.caption',
    ...gallery, ...image,
  ];
}
