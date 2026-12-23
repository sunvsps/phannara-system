import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(_scrypt);
export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

export async function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(pw, salt, 64)).toString('hex')}`;
}
const DUMMY = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
export async function checkPassword(pw, stored) {
  const [salt, hash] = (stored || DUMMY).split(':'); // same work when the user does not exist
  return timingSafeEqual(await scrypt(pw, salt, 64), Buffer.from(hash, 'hex')) && Boolean(stored);
}
