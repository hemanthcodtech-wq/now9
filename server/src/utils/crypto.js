import crypto from 'crypto';

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateSecureToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function generateNumericOtp(digits = 4) {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(crypto.randomInt(min, max));
}

/**
 * Derives a consistent server-side voter key to prevent duplicate votes without relying solely on raw IP.
 * Authenticated voters bind to userId; anonymous voters bind to server-hashed client identifier + IP + UA.
 */
export function deriveVoterKey({ userId, anonymousIdentifier, req }) {
  if (userId) {
    return `user:${String(userId)}`;
  }
  const clientAnon = anonymousIdentifier || req.headers['x-device-id'] || req.cookies?.now9_anon_id || '';
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const ua = req.headers['user-agent'] || '';
  const raw = clientAnon ? `anon:${clientAnon}:${ip}` : `fp:${ip}:${ua}`;
  return `anon:${sha256(raw).slice(0, 32)}`;
}

/**
 * Escapes CSV cell values and mitigates spreadsheet formula injection (=, +, -, @, \t, \r).
 */
export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}
