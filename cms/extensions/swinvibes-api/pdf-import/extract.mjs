// Extract text items, image placements (+ raw pixels) and background tone from every page of a PDF.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pdf as renderPdf } from 'pdf-to-img';
import sharp from 'sharp';
import { nearestTone } from './parse.js';

const mul = (a, b) => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];

const getObj = (objs, name) => new Promise((resolve) => {
  try { objs.get(name, resolve); } catch { resolve(null); }
});

/** Background tone per page, sampled near the bottom-left margin of a tiny render. */
async function pageTones(buffer) {
  const tones = [];
  for await (const png of await renderPdf(buffer, { scale: 0.15 })) {
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    const x = Math.max(1, Math.round(info.width * 0.02));
    const y = Math.round(info.height * 0.93);
    const i = (y * info.width + x) * info.channels;
    tones.push(nearestTone([data[i], data[i + 1], data[i + 2]]));
  }
  return tones;
}

/**
 * @returns {Promise<Array<{ number, width, height, tone, items, images: Array<{ref,x,y,w,h,pixels?}> }>>}
 *   pixels = { data, width, height, channels } for writing the image file.
 */
export async function extractPdf(buffer, { maxPages = 120 } = {}) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, verbosity: 0 }).promise;
  if (doc.numPages > maxPages) throw new Error(`PDF có ${doc.numPages} trang, vượt giới hạn ${maxPages}.`);
  const tones = await pageTones(Buffer.from(buffer)).catch(() => []);
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items.filter((it) => it.str?.trim()).map((it) => ({
      x: it.transform[4], y: vp.height - it.transform[5], size: Math.hypot(it.transform[0], it.transform[1]),
      str: it.str, font: it.fontName, w: it.width,
    }));

    const ops = await page.getOperatorList();
    const images = [];
    const stack = [];
    let ctm = [1, 0, 0, 1, 0, 0];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];
      if (fn === pdfjs.OPS.save) stack.push(ctm);
      else if (fn === pdfjs.OPS.restore) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
      else if (fn === pdfjs.OPS.transform) ctm = mul(ctm, args);
      else if (fn === pdfjs.OPS.paintImageXObject) {
        const name = args[0];
        const obj = (name.startsWith('g_') ? await getObj(page.commonObjs, name) : null) ?? await getObj(page.objs, name);
        const w = Math.abs(ctm[0]);
        const h = Math.abs(ctm[3]);
        let pixels = null;
        if (obj?.data && obj.width && obj.height) {
          const channels = Math.round(obj.data.length / (obj.width * obj.height));
          if (channels === 3 || channels === 4 || channels === 1) pixels = { data: obj.data, width: obj.width, height: obj.height, channels };
        }
        images.push({ ref: `p${n}-i${images.length + 1}`, x: ctm[4], y: vp.height - ctm[5] - h, w, h, pixels });
      }
    }
    pages.push({ number: n, width: vp.width, height: vp.height, tone: tones[n - 1] ?? 'cream', items, images });
    page.cleanup();
  }
  await (doc.destroy?.() ?? doc.cleanup?.());
  return pages;
}
