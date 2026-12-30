const maxStylesheetSize = 1024 * 1024;
const utf8 = new TextDecoder("utf-8", { fatal: true });

function zipEntries(bytes) {
  const zip = new DataView(bytes);
  let end = zip.byteLength - 22;
  const minimum = Math.max(0, end - 65535);
  for (; end >= minimum; end--) {
    if (zip.getUint32(end, true) === 0x06054b50 && end + 22 + zip.getUint16(end + 20, true) === zip.byteLength) break;
  }
  if (end < minimum || zip.getUint16(end + 4, true) || zip.getUint16(end + 6, true)) {
    throw new Error("Invalid ZIP directory");
  }
  const count = zip.getUint16(end + 10, true);
  const directorySize = zip.getUint32(end + 12, true);
  let offset = zip.getUint32(end + 16, true);
  if (offset + directorySize !== end) throw new Error("Invalid ZIP directory bounds");

  const entries = new Map();
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || zip.getUint32(offset, true) !== 0x02014b50) throw new Error("Invalid ZIP entry");
    const nameStart = offset + 46;
    const nameEnd = nameStart + zip.getUint16(offset + 28, true);
    const next = nameEnd + zip.getUint16(offset + 30, true) + zip.getUint16(offset + 32, true);
    if (next > end) throw new Error("Invalid ZIP entry bounds");
    const name = utf8.decode(new Uint8Array(bytes, nameStart, nameEnd - nameStart));
    if (entries.has(name)) throw new Error("Duplicate ZIP entry");
    entries.set(name, {
      flags: zip.getUint16(offset + 8, true), method: zip.getUint16(offset + 10, true),
      compressed: zip.getUint32(offset + 20, true), size: zip.getUint32(offset + 24, true),
      start: zip.getUint32(offset + 42, true),
    });
    offset = next;
  }
  return entries;
}

async function entryBytes(bytes, entry, limit) {
  if (!entry || entry.flags & 1 || entry.size > limit || entry.compressed > limit) {
    throw new Error("Missing or unsupported ZIP entry");
  }

  const zip = new DataView(bytes);
  const offset = entry.start;
  if (offset + 30 > zip.byteLength || zip.getUint32(offset, true) !== 0x04034b50) throw new Error("Invalid ZIP local header");
  const data = new Uint8Array(bytes, offset + 30 + zip.getUint16(offset + 26, true) + zip.getUint16(offset + 28, true), entry.compressed);
  if (entry.method === 0 && entry.size === entry.compressed) return data;
  if (entry.method !== 8) throw new Error("Unsupported ZIP compression");

  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const result = new Uint8Array(entry.size);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > result.length) {
      await reader.cancel();
      throw new Error("Unexpected ZIP output length");
    }
    result.set(value, length);
    length += value.length;
  }
  if (length !== result.length) throw new Error("Incomplete ZIP entry");
  return result;
}

const entryText = async (bytes, entry) => utf8.decode(await entryBytes(bytes, entry, maxStylesheetSize));

export async function readStylePackage(file) {
  if (file.size > 32 * maxStylesheetSize) throw new Error("Style package is too large");
  const bytes = await file.arrayBuffer();
  const entries = zipEntries(bytes);
  const info = await entryText(bytes, entries.get("Info.plist"));
  const xml = new DOMParser().parseFromString(info, "application/xml");
  const dict = xml.querySelector("plist > dict");
  if (!dict || xml.querySelector("parsererror")) throw new Error("Invalid style package metadata");
  const key = [...dict.children].find(element => element.localName === "key" && element.textContent === "styleSheet");
  const value = key?.nextElementSibling;
  if (value?.localName !== "string" || !/^[^/\\]+\.ulss$/iu.test(value.textContent)) throw new Error("Invalid stylesheet name");
  return entryText(bytes, entries.get(value.textContent));
}

const imageTypes = { png: "png", jpg: "jpeg", jpeg: "jpeg", gif: "gif", webp: "webp", avif: "avif", svg: "svg+xml", bmp: "bmp", tif: "tiff", tiff: "tiff", heic: "heic" };
const maxTextPackSize = 512 * 1024 * 1024;

/** Read a .textpack: a zipped TextBundle with text.md beside an assets folder. */
export async function readTextPack(file) {
  if (file.size > maxTextPackSize) throw new Error("TextPack is too large");
  const bytes = await file.arrayBuffer();
  const entries = zipEntries(bytes);
  const main = [...entries.keys()].find(name => /^(?:[^/]+\.textbundle\/)?text\.(?:md|markdown|txt)$/iu.test(name));
  if (!main) throw new Error("TextPack has no text");
  const base = main.slice(0, main.lastIndexOf("/") + 1);
  const text = utf8.decode(await entryBytes(bytes, entries.get(main), 32 * maxStylesheetSize));
  const files = [...entries].filter(([name]) => name.startsWith(base) && name !== main).map(([name, entry]) => ({
    path: name.slice(base.length),
    async readFile() {
      const type = imageTypes[name.split(".").at(-1).toLowerCase()];
      return new File([await entryBytes(bytes, entry, maxTextPackSize)], name.split("/").at(-1), { type: type ? "image/" + type : "" });
    },
  }));
  return { text, files };
}
