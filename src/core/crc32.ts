/**
 * 16-entry nibble lookup table (64 bytes RAM) for incremental standard IEEE 802.3 CRC-32
 * (polynomial 0xEDB88320), matching Espruino's `E.CRC32` and Java's `java.util.zip.CRC32`.
 */
const CRC32_TABLE = new Uint32Array([
  0x00000000, 0x1db71064, 0x3b6e20c8, 0x26d930ac,
  0x76dc4190, 0x6b6b51f4, 0x4db26158, 0x5005713c,
  0xedb88320, 0xf00f9344, 0xd6d6a3e8, 0xcb61b38c,
  0x9b64c2b0, 0x86d3d2d4, 0xa00ae278, 0xbdbdf21c,
]);

/**
 * Incrementally computes a standard unsigned 32-bit IEEE 802.3 CRC-32 over streamed chunks.
 * Pass the previous return value as `prev` (or omit / pass `0` for the first chunk).
 */
export function crc32Stream(chunk: string, prev: number = 0): number {
  let crc = (prev ^ 0xffffffff) >>> 0;
  for (let i = 0; i < chunk.length; i++) {
    const b = chunk.charCodeAt(i) & 0xff;
    crc = (crc >>> 4) ^ CRC32_TABLE[(crc ^ b) & 0x0f];
    crc = (crc >>> 4) ^ CRC32_TABLE[(crc ^ (b >>> 4)) & 0x0f];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Formats an unsigned 32-bit CRC-32 value as an 8-character lowercase hex string.
 */
export function toCrc32Hex(crc: number): string {
  return (`00000000${(crc >>> 0).toString(16)}`).slice(-8);
}
