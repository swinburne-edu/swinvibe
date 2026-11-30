// Build a tiny valid multi-page A4 PDF in memory (synthetic test data, no external deps).
export function makePdf(pageCount = 2) {
  const objs = [];
  const add = (body) => { objs.push(body); return objs.length; };
  const catalog = add(null); // placeholder, filled below
  const pagesId = add(null);
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  for (let i = 1; i <= pageCount; i++) {
    const text = `BT /F1 48 Tf 72 700 Td (SWIN VIBES TEST PAGE ${i}) Tj ET`;
    const content = add(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${pageCount} >>`;

  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/**
 * Build an A4 PDF that mimics the SWIN VIBES layout (synthetic test data).
 * pages: [{ texts: [{ x, y, size, str, bold? }], images: [{ x, y, w, h, jpeg: Buffer }] }]
 * Coordinates are top-down (y = baseline from the top edge), like the parser's input.
 */
export function makeMagazinePdf(pages) {
  const H = 842;
  const parts = []; // Buffer | string per object body
  const add = (body) => { parts.push(body); return parts.length; };
  const catalog = add(null);
  const pagesId = add(null);
  const reg = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  const pdfStr = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[^\x20-\x7e]/g, ' ');
  for (const page of pages) {
    const xobjs = [];
    let ops = '';
    (page.images ?? []).forEach((im, i) => {
      const meta = jpegSize(im.jpeg);
      const id = add({ head: `<< /Type /XObject /Subtype /Image /Width ${meta.width} /Height ${meta.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>`, data: im.jpeg });
      xobjs.push(`/Im${i} ${id} 0 R`);
      ops += `q ${im.w} 0 0 ${im.h} ${im.x} ${H - im.y - im.h} cm /Im${i} Do Q\n`;
    });
    for (const t of page.texts ?? []) ops += `BT /${t.bold ? 'F2' : 'F1'} ${t.size} Tf ${t.x} ${H - t.y} Td (${pdfStr(t.str)}) Tj ET\n`;
    const content = add({ head: `<< /Length ${Buffer.byteLength(ops, 'latin1')} >>`, data: Buffer.from(ops, 'latin1') });
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595.28 ${H}] /Resources << /Font << /F1 ${reg} 0 R /F2 ${bold} 0 R >> /XObject << ${xobjs.join(' ')} >> >> /Contents ${content} 0 R >>`));
  }
  parts[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  parts[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  const chunks = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  let size = chunks[0].length;
  const offsets = [];
  const push = (b) => { chunks.push(b); size += b.length; };
  parts.forEach((body, i) => {
    offsets.push(size);
    if (typeof body === 'string') push(Buffer.from(`${i + 1} 0 obj\n${body}\nendobj\n`, 'latin1'));
    else {
      push(Buffer.from(`${i + 1} 0 obj\n${body.head}\nstream\n`, 'latin1'));
      push(body.data);
      push(Buffer.from('\nendstream\nendobj\n', 'latin1'));
    }
  });
  const xref = size;
  let tail = `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) tail += `${String(o).padStart(10, '0')} 00000 n \n`;
  tail += `trailer\n<< /Size ${parts.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  push(Buffer.from(tail, 'latin1'));
  return Buffer.concat(chunks);
}

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error('not a JPEG');
}
