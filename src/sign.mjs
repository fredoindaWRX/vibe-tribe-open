// Short-lived signed tokens for room PDF links (?t=...).
import crypto from 'node:crypto';
import { config } from './env.mjs';

const mac = (s) => crypto.createHmac('sha256', config.SIGNING_SECRET).update(s).digest('base64url');

export function signRoomToken(roomId, ttlMs = 3600_000) {
  const body = Buffer.from(JSON.stringify({ r: roomId, e: Date.now() + ttlMs })).toString('base64url');
  return `${body}.${mac(body)}`;
}

export function verifyRoomToken(token, roomId) {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const [body, sig] = token.split('.');
  const expect = mac(body);
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return false;
  try {
    const { r, e } = JSON.parse(Buffer.from(body, 'base64url').toString());
    return r === roomId && Date.now() < e;
  } catch {
    return false;
  }
}
