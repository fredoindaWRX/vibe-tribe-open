// Transparent-PNG validation by reading the chunk headers (no decoding).
import { template } from './template.mjs';
import { ApiError } from './errors.mjs';

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function decodePngInput(input) {
  if (Buffer.isBuffer(input)) return input;
  if (typeof input !== 'string' || !input.length) throw new ApiError(400, 'invalid_png', 'png_base64 is required.');
  const b64 = input.replace(/^data:image\/png;base64,/i, '').replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/_-]+=*$/.test(b64)) throw new ApiError(400, 'invalid_png', 'png_base64 is not valid base64.');
  return Buffer.from(b64, 'base64');
}

// Returns { width, height, colorType, hasTrns } or throws ApiError.
export function validateTransparentPng(buf) {
  const { png_max_bytes: maxBytes, png_max_px: maxPx } = template.limits;
  if (!Buffer.isBuffer(buf) || buf.length < 33) throw new ApiError(400, 'invalid_png', 'Not a PNG file.');
  if (buf.length > maxBytes) throw new ApiError(413, 'png_too_large', `PNG is ${buf.length} bytes; the limit is ${maxBytes}.`);
  if (!buf.subarray(0, 8).equals(SIG)) throw new ApiError(400, 'invalid_png', 'Not a PNG file (bad signature).');
  if (buf.readUInt32BE(8) !== 13 || buf.toString('latin1', 12, 16) !== 'IHDR')
    throw new ApiError(400, 'invalid_png', 'PNG is missing its IHDR header.');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  if (!width || !height) throw new ApiError(400, 'invalid_png', 'PNG has zero size.');
  if (width > maxPx || height > maxPx)
    throw new ApiError(400, 'png_too_big', `PNG is ${width}x${height}; the limit is ${maxPx}x${maxPx} px.`);

  let hasTrns = false;
  let hasIdat = false;
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('latin1', off + 4, off + 8);
    if (off + 12 + len > buf.length) throw new ApiError(400, 'invalid_png', 'PNG is truncated.');
    if (type === 'tRNS') hasTrns = true;
    if (type === 'IDAT') hasIdat = true;
    if (type === 'IEND') break;
    off += 12 + len;
  }
  if (!hasIdat) throw new ApiError(400, 'invalid_png', 'PNG has no image data.');
  const transparent = colorType === 4 || colorType === 6 || hasTrns;
  if (!transparent)
    throw new ApiError(400, 'png_not_transparent',
      'PNG must have transparency: save it as RGBA (color type 6), grey+alpha (4), or with a tRNS chunk.');
  return { width, height, colorType, hasTrns };
}
