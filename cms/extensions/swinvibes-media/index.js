// SWIN VIBES media hook (Directus 11).
//  - per-issue folder tree: "Số báo / Số 01 – NOVEMBER 2026 / {Ảnh, PDF, Trang flipbook}"
//  - files attached to an issue/article are moved into that tree (only if they are not in a folder yet)
//  - uploaded files whose bytes don't match the declared type are deleted (spoofed upload)
//  - PDF of an issue -> WebP page images (large + thumb) stored as flipbook_pages
import { fork } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isSpoofed, issueFolderName, SUBFOLDERS, pageEntry, pageFileIds, pad2 } from './media-lib.js';

const SYSTEM_FIELDS = ['flipbook_pages', 'flipbook_status', 'flipbook_error', 'flipbook_generated_at', 'folder'];

export default ({ filter, action }, { services, database, getSchema, logger, env }) => {
  const { FilesService, AssetsService, FoldersService } = services;
  const scale = Number(env.FLIPBOOK_SCALE ?? 2.78);
  const maxPages = Number(env.FLIPBOOK_MAX_PAGES ?? 120);
  const maxImageBytes = Number(env.MAX_IMAGE_UPLOAD_MB ?? 10) * 1024 * 1024;
  const running = new Set();
  const rerun = new Set();
  const pendingPdf = new Map(); // String(issueId) -> reason (filter keys may be numbers, action keys strings)
  const workerPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'render-worker.mjs');
  const renderTimeoutMs = Number(env.FLIPBOOK_TIMEOUT_MS ?? 10 * 60 * 1000);

  /** Render in a child process (keeps the API responsive). Resolves to [{page,width,height,large,thumb}]. */
  function renderInChild(pdfPath, outDir) {
    return new Promise((resolve, reject) => {
      const child = fork(workerPath, [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      let stderr = '';
      child.stderr?.on('data', (d) => { stderr += d; });
      const timer = setTimeout(() => { child.kill(); reject(new Error('Quá thời gian xử lý PDF.')); }, renderTimeoutMs);
      child.on('message', (m) => {
        if (m.type === 'done') { clearTimeout(timer); resolve(m.pages); }
        else if (m.type === 'error') { clearTimeout(timer); reject(new Error(m.message)); }
      });
      child.on('exit', (code) => {
        clearTimeout(timer);
        if (code) reject(new Error(`Tiến trình render dừng (mã ${code}). ${stderr.slice(-300)}`));
      });
      child.send({ pdfPath, outDir, scale, maxPages });
    });
  }

  // ------------------------------------------------------------ folders
  async function ensureFolder(name, parent, schema) {
    const q = database('directus_folders').where({ name });
    parent ? q.andWhere({ parent }) : q.whereNull('parent');
    const found = await q.first('id');
    if (found) return found.id;
    return new FoldersService({ schema, knex: database }).createOne({ name, parent: parent ?? null });
  }

  async function issueFolders(issueId, schema) {
    const issue = await database('issues').where({ id: issueId }).first('id', 'number', 'month_label', 'folder');
    if (!issue) return null;
    let folder = issue.folder;
    if (!folder || !(await database('directus_folders').where({ id: folder }).first('id'))) {
      const root = await ensureFolder('Số báo', null, schema);
      folder = await ensureFolder(issueFolderName(issue), root, schema);
      await database('issues').where({ id: issueId }).update({ folder });
    }
    const out = { root: folder };
    for (const [key, name] of Object.entries(SUBFOLDERS)) out[key] = await ensureFolder(name, folder, schema);
    return out;
  }

  // Every place a file can be referenced from. A file is only filed into an issue folder when the item
  // that was just saved is its ONLY reference — shared files (e.g. reused covers) are never moved, so
  // cleaning up one issue's folder can never delete another issue's media.
  const FILE_REFS = [
    ['issues', ['cover_image', 'pdf_file', 'og_image']], ['articles', ['hero_image', 'og_image']], ['pages', ['og_image']],
    ['settings', ['logo', 'default_og_image']], ['contributors', ['avatar']], ['block_image', ['file']], ['block_gallery_files', ['directus_files_id']],
  ];
  async function referenceCount(fileId) {
    let n = 0;
    for (const [table, cols] of FILE_REFS) {
      const row = await database(table).where((q) => { for (const c of cols) q.orWhere(c, fileId); }).count({ n: '*' }).first();
      n += Number(row?.n ?? 0);
      if (n > 1) break;
    }
    return n;
  }

  async function moveIfLoose(fileIds, folderId) {
    const ids = [...new Set(fileIds.filter(Boolean))];
    if (!ids.length || !folderId) return;
    for (const id of ids) {
      if ((await referenceCount(id)) > 1) continue; // shared file: leave where it is
      await database('directus_files').where({ id }).whereNull('folder').update({ folder: folderId });
    }
  }

  // ------------------------------------------------------------ upload signature check
  async function readHead(fileId, schema, bytes = 1024) {
    const { stream } = await new AssetsService({ schema, knex: database }).getAsset(fileId);
    const chunks = [];
    let size = 0;
    for await (const chunk of stream) {
      chunks.push(chunk);
      size += chunk.length;
      if (size >= bytes) break;
    }
    stream.destroy?.();
    return Buffer.concat(chunks).subarray(0, bytes);
  }

  action('files.upload', async ({ payload, key }, { schema }) => {
    try {
      const file = await database('directus_files').where({ id: key }).first('type', 'filename_download', 'filesize');
      if (!file) return;
      const s = schema ?? (await getSchema());
      // images have a tighter limit than the global FILES_MAX_UPLOAD_SIZE (which is sized for PDFs)
      if (String(file.type).startsWith('image/') && Number(file.filesize) > maxImageBytes) {
        await new FilesService({ schema: s, knex: database }).deleteOne(key);
        logger.warn(`[swinvibes] deleted oversized image ${key} (${file.filename_download}): ${file.filesize} bytes > ${maxImageBytes}`);
        return;
      }
      const head = await readHead(key, s);
      if (isSpoofed(file.type, head)) {
        await new FilesService({ schema: s, knex: database }).deleteOne(key);
        logger.warn(`[swinvibes] deleted spoofed upload ${key} (${file.filename_download}): declared ${file.type}`);
      }
    } catch (e) {
      logger.warn(`[swinvibes] upload check failed for ${key}: ${e.message}`);
    }
  });

  // ------------------------------------------------------------ issues
  filter('issues.items.update', async (payload, meta, { accountability }) => {
    if (accountability) for (const f of SYSTEM_FIELDS) delete payload[f];
    if ('pdf_file' in payload || payload.flipbook_regenerate === true) {
      const keys = meta.keys ?? [];
      const before = keys.length ? await database('issues').whereIn('id', keys).select('id', 'pdf_file') : [];
      for (const row of before) {
        if (payload.flipbook_regenerate === true) pendingPdf.set(String(row.id), 'regenerate');
        else if ((payload.pdf_file ?? null) !== (row.pdf_file ?? null)) pendingPdf.set(String(row.id), 'pdf_changed');
      }
    }
    return payload;
  });

  filter('issues.items.create', async (payload, meta, { accountability }) => {
    if (accountability) for (const f of SYSTEM_FIELDS) delete payload[f];
    return payload;
  });

  action('issues.items.create', async ({ key, payload }, { schema }) => {
    try {
      const folders = await issueFolders(key, schema);
      await moveIfLoose([payload.cover_image, payload.og_image], folders.images);
      await moveIfLoose([payload.pdf_file], folders.pdf);
      if (payload.pdf_file) queueFlipbook(key);
    } catch (e) {
      logger.warn(`[swinvibes] issue ${key} folder setup failed: ${e.message}`);
    }
  });

  action('issues.items.update', async ({ keys, payload }, { schema }) => {
    for (const id of keys) {
      try {
        if (payload.cover_image || payload.og_image || payload.pdf_file) {
          const folders = await issueFolders(id, schema);
          await moveIfLoose([payload.cover_image, payload.og_image], folders.images);
          await moveIfLoose([payload.pdf_file], folders.pdf);
        }
        if (pendingPdf.has(String(id))) {
          pendingPdf.delete(String(id));
          queueFlipbook(id);
        }
      } catch (e) {
        logger.warn(`[swinvibes] issue ${id} media update failed: ${e.message}`);
      }
    }
  });

  // articles: hero/og images go into their issue's "Ảnh" folder
  for (const ev of ['articles.items.create', 'articles.items.update']) {
    action(ev, async (meta, { schema }) => {
      const p = meta.payload ?? {};
      if (!p.hero_image && !p.og_image) return;
      const ids = meta.keys ?? [meta.key];
      for (const id of ids) {
        const a = await database('articles').where({ id }).first('issue_id');
        if (!a?.issue_id) continue;
        const folders = await issueFolders(a.issue_id, schema).catch(() => null);
        if (folders) await moveIfLoose([p.hero_image, p.og_image], folders.images);
      }
    });
  }

  // ------------------------------------------------------------ flipbook generation
  function queueFlipbook(rawId) {
    const issueId = String(rawId);
    if (running.has(issueId)) {
      rerun.add(issueId);
      return;
    }
    running.add(issueId);
    generateFlipbook(issueId)
      .catch((e) => logger.error(`[swinvibes] flipbook ${issueId} crashed: ${e.message}`))
      .finally(() => {
        running.delete(issueId);
        if (rerun.delete(issueId)) queueFlipbook(issueId);
      });
  }

  async function readAll(fileId, schema) {
    const { stream } = await new AssetsService({ schema, knex: database }).getAsset(fileId);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
  }

  async function generateFlipbook(issueId) {
    const schema = await getSchema();
    const files = new FilesService({ schema, knex: database });
    const issue = await database('issues').where({ id: issueId }).first('id', 'number', 'pdf_file', 'flipbook_pages');
    if (!issue) return;
    const oldIds = pageFileIds(issue.flipbook_pages);

    if (!issue.pdf_file) {
      if (oldIds.length) await files.deleteMany(oldIds);
      await database('issues').where({ id: issueId }).update({
        flipbook_pages: null, flipbook_status: 'none', flipbook_error: null, flipbook_generated_at: null, flipbook_regenerate: false,
      });
      return;
    }

    await database('issues').where({ id: issueId }).update({ flipbook_status: 'processing', flipbook_error: null, flipbook_regenerate: false });
    const created = [];
    const started = Date.now();
    const tmp = await mkdtemp(path.join(os.tmpdir(), 'swinvibes-flipbook-'));
    try {
      const meta = await database('directus_files').where({ id: issue.pdf_file }).first('type');
      if (meta?.type !== 'application/pdf') throw new Error('File đính kèm không phải PDF.');
      const pdfPath = path.join(tmp, 'source.pdf');
      await writeFile(pdfPath, await readAll(issue.pdf_file, schema));
      const folders = await issueFolders(issueId, schema);
      const rendered = await renderInChild(pdfPath, tmp);

      const pages = [];
      for (const r of rendered) {
        const base = `swinvibes-${pad2(issue.number)}-p${pad2(r.page)}`;
        const label = `SWIN VIBES số ${pad2(issue.number)}, trang ${r.page}`;
        const upload = (file, suffix, title) => files.uploadOne(createReadStream(file), {
          storage: 'local', type: 'image/webp', filename_download: `${base}${suffix}.webp`, folder: folders.pages, title, description: label,
        });
        const imageId = await upload(r.large, '', label);
        created.push(imageId);
        const thumbId = await upload(r.thumb, '-thumb', `${label} (thumbnail)`);
        created.push(thumbId);
        pages.push(pageEntry(r.page, imageId, thumbId, r.width, r.height));
      }

      await database('issues').where({ id: issueId }).update({
        flipbook_pages: JSON.stringify(pages), page_count: pages.length, flipbook_status: 'done',
        flipbook_error: null, flipbook_generated_at: new Date(),
      });
      if (oldIds.length) await files.deleteMany(oldIds);
      logger.info(`[swinvibes] flipbook issue ${issueId}: ${pages.length} pages in ${Date.now() - started} ms`);
    } catch (e) {
      if (created.length) await files.deleteMany(created).catch(() => {});
      await database('issues').where({ id: issueId }).update({ flipbook_status: 'error', flipbook_error: String(e.message).slice(0, 1000) });
      logger.warn(`[swinvibes] flipbook issue ${issueId} failed: ${e.message}`);
    } finally {
      await rm(tmp, { recursive: true, force: true }).catch(() => {});
    }
  }
};
