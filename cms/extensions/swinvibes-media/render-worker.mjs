// Child process: render a PDF into WebP page images so the Directus event loop is never blocked.
// Protocol (process.send / 'message'):
//   in : { pdfPath, outDir, scale, maxPages, quality?, thumbWidth? }
//   out: { type: 'page', page } progress, then { type: 'done', pages: [{ page, width, height, large, thumb }] } | { type: 'error', message }
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { pdf } from 'pdf-to-img';

sharp.concurrency(1);

process.once('message', async ({ pdfPath, outDir, scale, maxPages, quality = 80, thumbWidth = 400 }) => {
  try {
    const doc = await pdf(await readFile(pdfPath), { scale });
    if (doc.length > maxPages) throw new Error(`PDF có ${doc.length} trang, vượt giới hạn ${maxPages}.`);
    const pages = [];
    let n = 0;
    for await (const png of doc) {
      n++;
      const img = sharp(png);
      const { width, height } = await img.metadata();
      const id = String(n).padStart(3, '0');
      const large = path.join(outDir, `p${id}.webp`);
      const thumb = path.join(outDir, `p${id}-thumb.webp`);
      await img.clone().webp({ quality }).toFile(large);
      await img.clone().resize({ width: thumbWidth }).webp({ quality: 70 }).toFile(thumb);
      pages.push({ page: n, width, height, large, thumb });
      process.send({ type: 'page', page: n });
    }
    process.send({ type: 'done', pages });
  } catch (e) {
    process.send({ type: 'error', message: e?.message ?? String(e) });
  } finally {
    setTimeout(() => process.exit(0), 50);
  }
});
