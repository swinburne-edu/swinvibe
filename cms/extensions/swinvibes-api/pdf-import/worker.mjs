// Child process: PDF → import plan (parsed pages + extracted JPEGs). Keeps CPU work off the Directus event loop.
//   in : { pdfPath, outDir, maxPages }
//   out: { type: 'done', pages: [parsedPage], images: { [ref]: { path, width, height } } } | { type: 'error', message }
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { extractPdf } from './extract.mjs';
import { parsePage } from './parse.js';

sharp.concurrency(1);

process.once('message', async ({ pdfPath, outDir, maxPages = 120 }) => {
  try {
    const pages = await extractPdf(await readFile(pdfPath), { maxPages });
    const images = {};
    const parsed = [];
    for (const page of pages) {
      const result = parsePage(page);
      const used = new Set([result.hero, ...result.blocks.flatMap((b) => [b.item.file, ...(b.item.images ?? [])])].filter(Boolean));
      for (const im of page.images) {
        if (!used.has(im.ref)) continue;
        if (!im.pixels) { result.warnings.push(`Không trích được ảnh ${im.ref}.`); continue; }
        const file = path.join(outDir, `${im.ref}.jpg`);
        const { data, width, height, channels } = im.pixels;
        await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels } })
          .flatten({ background: '#ffffff' }).jpeg({ quality: 86, mozjpeg: true }).toFile(file);
        images[im.ref] = { path: file, width, height };
      }
      parsed.push(result);
    }
    process.send({ type: 'done', pages: parsed, images });
  } catch (e) {
    process.send({ type: 'error', message: e?.message ?? String(e) });
  } finally {
    setTimeout(() => process.exit(0), 50);
  }
});
