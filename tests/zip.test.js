import { assertEqual, test } from './harness.js';
import { crc32, zip } from '../js/zip.js';

const bytesOf = (text) => new TextEncoder().encode(text);

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(archive) {
  const view = new DataView(archive.buffer);
  const end = archive.length - 22;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = [];
  for (let i = 0; i < count; i++) {
    const method = view.getUint16(at + 10, true);
    const crc = view.getUint32(at + 16, true);
    const packedSize = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(archive.slice(at + 46, at + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true);
    const packed = archive.slice(start, start + packedSize);
    const data = method === 8 ? await inflate(packed) : packed;
    files.push({ name, text: new TextDecoder().decode(data), crcMatches: crc32(data) === crc, signature: view.getUint32(local, true) });
    at += 46 + nameLength;
  }
  return { signature: view.getUint32(end, true), files };
}

test('crc32 matches the standard check value', () => {
  assertEqual(crc32(bytesOf('123456789')), 0xcbf43926);
});

test('zip holds every file with its name and text', async () => {
  const csv = 'timestamp,weight\n' + '2026-12-20T08:00:00.000Z,72.4\n'.repeat(50);
  const archive = await zip([{ name: 'bodyweight.csv', text: csv }, { name: 'notes.csv', text: 'timestamp,note\n' }]);
  const { signature, files } = await unzip(archive);
  assertEqual(signature, 0x06054b50, 'end signature');
  assertEqual(files.map((file) => file.name), ['bodyweight.csv', 'notes.csv']);
  assertEqual(files.map((file) => file.text), [csv, 'timestamp,note\n']);
  assertEqual(files.map((file) => file.crcMatches), [true, true], 'checksums');
  assertEqual(files.map((file) => file.signature), [0x04034b50, 0x04034b50], 'local signatures');
});

test('zip stamps files with the export time', async () => {
  const archive = await zip([{ name: 'a.csv', text: 'a' }], new Date(2026, 11, 20, 14, 30, 10));
  const view = new DataView(archive.buffer);
  assertEqual(view.getUint16(10, true), (14 << 11) | (30 << 5) | 5, 'time');
  assertEqual(view.getUint16(12, true), (46 << 9) | (12 << 5) | 20, 'date');
});
