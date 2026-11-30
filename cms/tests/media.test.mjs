// Unit tests for media helpers. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { pdf } from 'pdf-to-img';
import { sniffType, isSpoofed, issueFolderName, pageFileIds, pageEntry } from '../extensions/swinvibes-media/media-lib.js';
import { makePdf } from './fixtures/make-pdf.mjs';

test('sniffType recognises real images and PDFs', async () => {
  const jpg = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#c83447' } }).jpeg().toBuffer();
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#213547' } }).png().toBuffer();
  const webp = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#ffffff' } }).webp().toBuffer();
  assert.equal(sniffType(jpg), 'image/jpeg');
  assert.equal(sniffType(png), 'image/png');
  assert.equal(sniffType(webp), 'image/webp');
  assert.equal(sniffType(makePdf(1)), 'application/pdf');
  assert.equal(sniffType(Buffer.from('<html><script>alert(1)</script>')), null);
  assert.equal(sniffType(Buffer.alloc(2)), null);
});

test('isSpoofed flags mismatches only for verifiable types', async () => {
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#000' } }).png().toBuffer();
  assert.equal(isSpoofed('image/png', png), false);
  assert.equal(isSpoofed('image/jpeg', png), true);
  assert.equal(isSpoofed('application/pdf', Buffer.from('not a pdf at all')), true);
  assert.equal(isSpoofed('text/plain', Buffer.from('anything')), false);
});

test('folder names and flipbook page ids', () => {
  assert.equal(issueFolderName({ number: 1, month_label: 'NOVEMBER 2026' }), 'Số 01 – NOVEMBER 2026');
  assert.equal(issueFolderName({ number: 12 }), 'Số 12');
  const pages = [pageEntry(1, 'a', 'b', 10, 20), pageEntry(2, 'c', null, 10, 20)];
  assert.deepEqual(pageFileIds(pages), ['a', 'b', 'c']);
  assert.deepEqual(pageFileIds(JSON.stringify(pages)), ['a', 'b', 'c']);
  assert.deepEqual(pageFileIds('garbage'), []);
  assert.deepEqual(pageFileIds(null), []);
});

test('fixture PDF renders with the same pipeline as the hook', async () => {
  const doc = await pdf(makePdf(3), { scale: 2.78 });
  assert.equal(doc.length, 3);
  for await (const png of doc) {
    const { width, height } = await sharp(png).metadata();
    assert.ok(Math.abs(width - 1654) <= 2 && Math.abs(height - 2341) <= 3, `${width}x${height}`);
    break;
  }
});
