// "Nhập từ PDF": parse an issue's PDF in a child process, then create draft articles (with images and blocks)
// using the CALLER's permissions. Pages that already have an article are skipped (mode "empty") or, in mode
// "replace", their *draft* article is replaced; locked articles are never touched.
import { fork } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const workerPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'worker.mjs');
const running = new Set();
const httpError = (status, message) => Object.assign(new Error(message), { status });

function runWorker(pdfPath, outDir, maxPages, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = fork(workerPath, [], { execArgv: [], stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    let stderr = '';
    child.stderr?.on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => { child.kill(); reject(new Error('Quá thời gian phân tích PDF.')); }, timeoutMs);
    child.on('message', (m) => {
      clearTimeout(timer);
      if (m.type === 'done') resolve(m);
      else reject(new Error(m.message));
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code) reject(new Error(`Tiến trình phân tích dừng (mã ${code}). ${stderr.slice(-300)}`));
    });
    child.send({ pdfPath, outDir, maxPages });
  });
}

/** Does any policy of this user/role grant create on articles (and upload on files)? */
async function canCreateArticles(database, accountability) {
  if (accountability?.admin) return true;
  if (!accountability?.user) return false;
  const roles = [...new Set([accountability.role, ...(accountability.roles ?? [])].filter(Boolean))];
  const policies = await database('directus_access')
    .where((q) => { q.where('user', accountability.user); if (roles.length) q.orWhereIn('role', roles); })
    .pluck('policy');
  if (!policies.length) return false;
  const admin = await database('directus_policies').whereIn('id', policies).where('admin_access', true).first('id');
  if (admin) return true;
  const perms = await database('directus_permissions').whereIn('policy', policies)
    .where((q) => q.where({ collection: 'articles', action: 'create' }).orWhere({ collection: 'directus_files', action: 'create' }))
    .select('collection');
  const set = new Set(perms.map((p) => p.collection));
  return set.has('articles') && set.has('directus_files');
}

async function readAll(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(c);
  return Buffer.concat(chunks);
}

/**
 * @param ctx { services, database, schema, env, logger }
 * @param accountability caller's accountability (permissions are enforced with it)
 * @param opts { mode: 'empty'|'replace', dryRun: boolean }
 */
export async function importIssuePdf(ctx, accountability, issueId, { mode = 'empty', dryRun = false } = {}) {
  const { services, database, schema, env, logger } = ctx;
  const { ItemsService, FilesService, AssetsService } = services;
  if (!['empty', 'replace'].includes(mode)) throw httpError(400, 'mode phải là "empty" hoặc "replace".');

  // caller must be able to read the issue and create articles (checked up front so nothing is uploaded otherwise);
  // each create below is still permission-checked by Directus itself
  await new ItemsService('issues', { schema, accountability }).readOne(issueId, { fields: ['id'] });
  if (!(await canCreateArticles(database, accountability))) throw httpError(403, 'Bạn không có quyền tạo bài viết.');
  const issue = await database('issues').where({ id: issueId }).first('id', 'number', 'pdf_file', 'folder', 'cover_topics');
  if (!issue?.pdf_file) throw httpError(400, 'Số báo chưa gắn file PDF.');
  const pdfMeta = await database('directus_files').where({ id: issue.pdf_file }).first('type');
  if (pdfMeta?.type !== 'application/pdf') throw httpError(400, 'File đính kèm không phải PDF.');
  if (running.has(String(issueId))) throw httpError(409, 'Đang nhập PDF cho số này, vui lòng đợi.');

  running.add(String(issueId));
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'swinvibes-import-'));
  try {
    const pdfPath = path.join(tmp, 'source.pdf');
    const { stream } = await new AssetsService({ schema, knex: database }).getAsset(issue.pdf_file);
    await writeFile(pdfPath, await readAll(stream));
    const plan = await runWorker(pdfPath, tmp, Number(env.FLIPBOOK_MAX_PAGES ?? 120), Number(env.FLIPBOOK_TIMEOUT_MS ?? 600000));

    const existing = await database('articles').where({ issue_id: issueId }).whereNot({ status: 'archived' }).select('id', 'position', 'status', 'title');
    const byPos = new Map();
    for (const a of existing) if (a.position) byPos.set(a.position, [...(byPos.get(a.position) ?? []), a]);

    const summary = { pages: plan.pages.length, created: [], replaced: [], skipped: [], warnings: [] };
    const todo = [];
    for (const page of plan.pages) {
      for (const w of page.warnings) summary.warnings.push(`Trang ${page.position}: ${w}`);
      const occupants = byPos.get(page.position) ?? [];
      if (occupants.length && mode === 'empty') { summary.skipped.push({ position: page.position, reason: `đã có bài "${occupants[0].title}"` }); continue; }
      if (occupants.some((a) => a.status !== 'draft')) { summary.skipped.push({ position: page.position, reason: 'bài hiện có không ở trạng thái Nháp' }); continue; }
      todo.push({ page, replace: occupants });
    }
    if (dryRun) {
      summary.plan = plan.pages.map((p) => ({ position: p.position, layout: p.layout, title: p.title, blocks: p.blocks.map((b) => b.collection) }));
      summary.would_create = todo.map((t) => t.page.position);
      return summary;
    }

    const imagesFolder = issue.folder
      ? (await database('directus_folders').where({ parent: issue.folder, name: 'Ảnh' }).first('id'))?.id ?? issue.folder
      : null;
    const files = new FilesService({ schema, accountability });
    const articles = new ItemsService('articles', { schema, accountability });

    for (const { page, replace } of todo) {
      const title = page.title || `Trang ${page.position}`;
      const refs = [page.hero, ...page.blocks.flatMap((b) => [b.item.file, ...(b.item.images ?? [])])].filter(Boolean);
      const unique = [...new Set(refs)].filter((r) => plan.images[r]);
      const fileIds = {};
      for (const [k, ref] of unique.entries()) {
        const caption = ref === page.hero && page.hero_caption ? page.hero_caption : null;
        const alt = caption ? `${caption} — ${title}` : `Ảnh minh hoạ bài "${title}" (${k + 1}/${unique.length})`;
        fileIds[ref] = await files.uploadOne(createReadStream(plan.images[ref].path), {
          storage: 'local', type: 'image/jpeg', filename_download: `swinvibes-${String(issue.number).padStart(2, '0')}-p${String(page.position).padStart(2, '0')}-${k + 1}.jpg`,
          title: `${title} – ảnh ${k + 1}`, description: alt, folder: imagesFolder,
        });
      }
      const content = page.blocks.map((b) => {
        const item = { ...b.item };
        if (item.images) item.images = item.images.filter((r) => fileIds[r]).map((r) => ({ directus_files_id: fileIds[r] }));
        if (item.file) item.file = fileIds[item.file] ?? null;
        return { collection: b.collection, item };
      });
      for (const old of replace) {
        await articles.deleteOne(old.id);
        summary.replaced.push({ id: old.id, position: page.position });
      }
      const id = await articles.createOne({
        issue_id: issueId, position: page.position, status: 'draft', layout: page.layout, bg_tone: page.bg_tone,
        section_label: page.section_label, kicker: page.kicker, title, deck: page.deck,
        hero_image: page.hero ? fileIds[page.hero] ?? null : null, hero_caption: page.hero_caption, content,
      });
      summary.created.push({ id, position: page.position, title });
      let topics = issue.cover_topics;
      try { if (typeof topics === 'string') topics = JSON.parse(topics); } catch { topics = null; }
      if (page.layout === 'cover' && page.cover_topics?.length && !(Array.isArray(topics) && topics.length)) {
        await new ItemsService('issues', { schema, accountability }).updateOne(issueId, { cover_topics: page.cover_topics }).catch(() => {});
      }
    }
    logger.info(`[swinvibes] import-pdf issue ${issueId}: ${summary.created.length} created, ${summary.skipped.length} skipped`);
    return summary;
  } finally {
    running.delete(String(issueId));
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
