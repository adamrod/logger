const STORED = 0;
const DEFLATED = 8;
const UTF8_NAMES = 0x0800;
const ZIP_VERSION = 20;
const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_CENTRAL = 0x06054b50;

const CRC_TABLE = Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  return crc >>> 0;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export async function zip(files, date = new Date()) {
  const stamp = [u16(dosTime(date)), u16(dosDate(date))];
  const entries = await Promise.all(files.map(zipEntry));
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const entry of entries) {
    const fields = [u16(ZIP_VERSION), u16(UTF8_NAMES), u16(entry.method), ...stamp,
      u32(entry.crc), u32(entry.body.length), u32(entry.size), u16(entry.name.length), u16(0)];
    parts.push(binary(u32(LOCAL_HEADER), ...fields), entry.name, entry.body);
    directory.push(binary(u32(CENTRAL_HEADER), u16(ZIP_VERSION), ...fields, u16(0), u16(0), u16(0), u32(0), u32(offset)), entry.name);
    offset += 30 + entry.name.length + entry.body.length;
  }
  const directorySize = directory.reduce((sum, part) => sum + part.length, 0);
  const end = binary(u32(END_OF_CENTRAL), u16(0), u16(0), u16(entries.length), u16(entries.length),
    u32(directorySize), u32(offset), u16(0));
  return concat([...parts, ...directory, end]);
}

async function zipEntry({ name, text }) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const deflated = await deflate(data);
  const isSmaller = deflated && deflated.length < data.length;
  return {
    name: encoder.encode(name),
    crc: crc32(data),
    size: data.length,
    method: isSmaller ? DEFLATED : STORED,
    body: isSmaller ? deflated : data,
  };
}

async function deflate(data) {
  if (typeof CompressionStream !== 'function') return null;
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const dosTime = (date) => (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);

const dosDate = (date) => ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();

const u16 = (value) => [value, 2];

const u32 = (value) => [value, 4];

function binary(...fields) {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [, size]) => sum + size, 0)));
  let offset = 0;
  for (const [value, size] of fields) {
    if (size === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
    offset += size;
  }
  return new Uint8Array(view.buffer);
}

function concat(parts) {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}
