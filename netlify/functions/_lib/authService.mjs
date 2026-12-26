import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

export const SESSION_COOKIE_NAME = 'portfolio_admin_session';
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function getHeader(headers, name) {
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v || '';
  }
  return '';
}

export function timingSafeEqualStrings(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a || '')).digest();
  const hashB = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function decodeBase32(input) {
  const cleaned = String(input || '')
    .toUpperCase()
    .replace(/[\s=-]+/g, '');

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) {
      throw new Error('Invalid Base32 character in ADMIN_TOTP_SECRET.');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

export function encodeBase32(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function generateTotpSecret(byteLength = 20) {
  return encodeBase32(crypto.randomBytes(byteLength));
}

export function generateTotpCode(secretBase32, counter) {
  const key = decodeBase32(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 1000000).padStart(6, '0');
}

export function verifyTotpCode(code, secretBase32, nowMs = Date.now(), windowSteps = 1) {
  const normalized = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false };
  }

  const currentStep = Math.floor(nowMs / 1000 / 30);
  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const candidateStep = currentStep + offset;
    const expected = generateTotpCode(secretBase32, candidateStep);
    if (timingSafeEqualStrings(normalized, expected)) {
      return { valid: true, matchedStep: candidateStep };
    }
  }

  return { valid: false };
}

export function isAuthConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_TOTP_SECRET);
}

export function getSessionSigningSecret() {
  if (process.env.ADMIN_SESSION_SECRET) {
    return process.env.ADMIN_SESSION_SECRET;
  }
  if (!process.env.ADMIN_PASSWORD || !process.env.ADMIN_TOTP_SECRET) {
    return '';
  }
  return crypto
    .createHmac('sha256', 'portfolio-admin-session-key-v1')
    .update(`${process.env.ADMIN_PASSWORD}:${process.env.ADMIN_TOTP_SECRET}`)
    .digest('hex');
}

export function verifyAdminCredentials(password, totpCode) {
  const expectedPassword = process.env.ADMIN_PASSWORD;
  const totpSecret = process.env.ADMIN_TOTP_SECRET;

  if (!expectedPassword) {
    return { ok: false, status: 503, reason: 'missing_password_config', error: 'ADMIN_PASSWORD is not configured on the server.' };
  }
  if (!totpSecret) {
    return {
      ok: false,
      status: 503,
      reason: 'missing_totp_config',
      error: '2FA is not configured on the server (missing ADMIN_TOTP_SECRET). Run npm run auth:setup-totp.',
    };
  }

  if (!password || !totpCode) {
    return { ok: false, status: 400, reason: 'missing_credentials', error: 'Password and 6-digit authenticator code are required.' };
  }

  if (!timingSafeEqualStrings(password, expectedPassword)) {
    return { ok: false, status: 401, reason: 'invalid_password', error: 'Invalid password or authenticator code.' };
  }

  let totpResult;
  try {
    totpResult = verifyTotpCode(totpCode, totpSecret);
  } catch {
    return { ok: false, status: 503, reason: 'invalid_totp_secret', error: 'Server ADMIN_TOTP_SECRET is invalid Base32.' };
  }

  if (!totpResult.valid) {
    return { ok: false, status: 401, reason: 'invalid_totp', error: 'Invalid password or authenticator code.' };
  }

  return { ok: true, matchedStep: totpResult.matchedStep };
}

export function createSessionToken() {
  const secret = getSessionSigningSecret();
  if (!secret) {
    throw new Error('Session signing secret is unavailable.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    sub: 'admin',
    jti: crypto.randomBytes(8).toString('hex'),
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');

  return {
    token: `${payloadB64}.${sigB64}`,
    session: payload,
  };
}

export function verifySessionToken(token) {
  const secret = getSessionSigningSecret();
  if (!secret) {
    return { ok: false, status: 503, reason: 'auth_unconfigured', error: 'Admin 2FA auth is not configured on the server.' };
  }

  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { ok: false, status: 401, reason: 'missing_session', error: 'Authentication required.' };
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, status: 401, reason: 'malformed_session', error: 'Invalid session token.' };
  }

  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');

  if (!timingSafeEqualStrings(sigB64, expectedSig)) {
    return { ok: false, status: 401, reason: 'invalid_signature', error: 'Invalid or tampered session.' };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
  } catch {
    return { ok: false, status: 401, reason: 'invalid_payload', error: 'Invalid session token.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    return { ok: false, status: 401, reason: 'session_expired', error: 'Session expired. Please sign in again.' };
  }

  return { ok: true, session: payload };
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;

  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

export function isSecureRequest(event) {
  const proto = getHeader(event?.headers, 'x-forwarded-proto').toLowerCase();
  const origin = getHeader(event?.headers, 'origin').toLowerCase();
  const host = getHeader(event?.headers, 'host').toLowerCase();

  if (proto === 'https' || origin.startsWith('https://')) {
    return true;
  }
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    return true;
  }
  return false;
}

export function buildSessionCookieHeader(token, event) {
  const secureAttr = isSecureRequest(event) ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}${secureAttr}`;
}

export function buildClearSessionCookieHeader(event) {
  const secureAttr = isSecureRequest(event) ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secureAttr}`;
}

export function verifySameOrigin(event) {
  const origin = getHeader(event?.headers, 'origin');
  if (!origin) return { ok: true };

  const host =
    getHeader(event?.headers, 'x-forwarded-host') || getHeader(event?.headers, 'host');
  if (!host) return { ok: true };

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = host.split(',')[0].trim().toLowerCase();
    if (originHost !== expectedHost) {
      return { ok: false, status: 403, reason: 'cross_origin_blocked', error: 'Cross-origin admin request blocked.' };
    }
  } catch {
    return { ok: false, status: 403, reason: 'invalid_origin', error: 'Invalid Origin header.' };
  }

  return { ok: true };
}

export function getAdminSessionFromEvent(event) {
  const originCheck = verifySameOrigin(event);
  if (!originCheck.ok) {
    return originCheck;
  }

  const cookieHeader = getHeader(event?.headers, 'cookie');
  const cookies = parseCookies(cookieHeader);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}
