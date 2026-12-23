import { AppError } from './errors.ts';

export function jpeg(body: unknown) {
  if (!Buffer.isBuffer(body) || body.length < 4 || body.readUInt16BE(0) !== 0xffd8) throw new AppError(400, 'ใช้ได้เฉพาะรูป JPEG');
  return new Uint8Array(body);
}
