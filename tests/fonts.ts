import { inflateSync } from "node:zlib";

/** A WOFF file unpacked into the font it wraps (WOFF 1.0, section 5): the same tables, decompressed. */
export function sfntOf(woff: Buffer): Buffer {
  const tableCount = woff.readUInt16BE(12);
  const tables = Array.from({ length: tableCount }, (_, index) => {
    const entry = 44 + index * 20;
    const [offset, compressedLength, length] = [woff.readUInt32BE(entry + 4), woff.readUInt32BE(entry + 8), woff.readUInt32BE(entry + 12)];
    const stored = woff.subarray(offset, offset + compressedLength);

    return {
      tag: woff.subarray(entry, entry + 4),
      checksum: woff.readUInt32BE(entry + 16),
      data: compressedLength < length ? inflateSync(stored) : stored,
    };
  });
  const header = Buffer.alloc(12 + tableCount * 16);
  const padded = (length: number) => Math.ceil(length / 4) * 4;
  let offset = header.length;

  header.writeUInt32BE(woff.readUInt32BE(4), 0);
  header.writeUInt16BE(tableCount, 4);
  tables.forEach((table, index) => {
    const entry = 12 + index * 16;

    table.tag.copy(header, entry);
    header.writeUInt32BE(table.checksum, entry + 4);
    header.writeUInt32BE(offset, entry + 8);
    header.writeUInt32BE(table.data.length, entry + 12);
    offset += padded(table.data.length);
  });

  return Buffer.concat([
    header,
    ...tables.map((table) => Buffer.concat([table.data, Buffer.alloc(padded(table.data.length) - table.data.length)])),
  ]);
}

/** The same font, declaring the embedding permissions given (OS/2 fsType): 0x0002 forbids embedding it. */
export function withEmbeddingPermissions(sfnt: Buffer, fsType: number): Buffer {
  const font = Buffer.from(sfnt);
  const tableCount = font.readUInt16BE(4);

  for (let index = 0; index < tableCount; index++) {
    const entry = 12 + index * 16;

    if (font.toString("latin1", entry, entry + 4) === "OS/2") {
      font.writeUInt16BE(fsType, font.readUInt32BE(entry + 8) + 8);

      return font;
    }
  }

  throw new Error("the font has no OS/2 table");
}
