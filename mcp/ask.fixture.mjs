// Made-up images for the tests of "pelote ask": real files, a few bytes each.
import { crc32, deflateSync } from 'node:zlib';

const chunk = (name, data) => {
  const body = Buffer.concat([Buffer.from(name), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
export function png(width = 4, height = 3, color = [20, 120, 200], moves = false) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  // A very large size is only announced: that is the trap to refuse.
  const line = Buffer.concat([Buffer.from([0]), ...Array.from({ length: Math.min(width, 64) }, () => Buffer.from(color))]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), ...moves ? [chunk('tEXt', Buffer.from('a')), chunk('acTL', Buffer.alloc(8))] : [], chunk('IDAT', deflateSync(Buffer.concat(Array(Math.min(height, 64)).fill(line)))), chunk('IEND', Buffer.alloc(0))]);
}
// Only the start of these two is read: enough to know the type and the size.
export const jpeg = (width = 4, height = 3) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xff, 0xc2, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0, 0xff, 0xd9]);
export function webp(width = 4, height = 3, moves = false) {
  const out = Buffer.alloc(30);
  out.write('RIFF');
  out.writeUInt32LE(22, 4);
  out.write('WEBPVP8X', 8);
  out[20] = moves ? 2 : 0;
  out.writeUIntLE(width - 1, 24, 3);
  out.writeUIntLE(height - 1, 27, 3);
  return out;
}
