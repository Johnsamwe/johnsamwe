const crypto = require('node:crypto');

const SESSION_COOKIE = 'jnology_sid';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_MAX_ATTEMPTS = 10;

const loginAttempts = new Map();

/**
 * Hash a plaintext password with a random 16-byte salt using scrypt.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored scrypt hash.
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexKey] = parts;
  const keyBuf = Buffer.from(hexKey, 'hex');
  const derived = crypto.scryptSync(String(password), salt, keyBuf.length);
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/**
 * Extract client IP from request headers or socket.
 */
function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : '127.0.0.1').slice(0, 64);
}

/**
 * Parse Cookie header into a key/value map.
 */
function parseCookies(req) {
  const out = {};
  const header = req.headers && req.headers.cookie;
  if (!header) return out;
  const pairs = header.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

/**
 * Build Set-Cookie header value for session token.
 */
function buildSessionCookie(token, maxAgeSeconds = 86400) {
  const safeToken = encodeURIComponent(token || '');
  return `${SESSION_COOKIE}=${safeToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

/**
 * Check login rate limit for an IP. Returns { allowed, retryAfterSeconds }.
 */
function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };
  if (now - entry.firstAttemptAt > RATE_WINDOW_MS) {
    loginAttempts.delete(ip);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= RATE_MAX_ATTEMPTS) {
    const retryAfterSeconds = Math.ceil((RATE_WINDOW_MS - (now - entry.firstAttemptAt)) / 1000);
    return { allowed: false, retryAfterSeconds };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now - entry.firstAttemptAt > RATE_WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, firstAttemptAt: now });
  } else {
    entry.count += 1;
  }
}

function clearFailedLogins(ip) {
  loginAttempts.delete(ip);
}

/**
 * Create a DB-backed admin session.
 */
function createSession(db, adminId, req) {
  cleanupExpiredSessions(db);
  const token = crypto.randomBytes(32).toString('hex');
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 255);

  db.prepare(`
    INSERT INTO sessions (token, admin_id, ip, user_agent, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(token, adminId, ip, ua, expiresAt, nowIso);

  return { token, expiresAt };
}

/**
 * Remove expired sessions from SQLite.
 */
function cleanupExpiredSessions(db) {
  const nowIso = new Date().toISOString();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso);
}

/**
 * Look up the active session admin from request cookies.
 */
function getSessionAdmin(db, req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;

  const nowIso = new Date().toISOString();
  const row = db.prepare(`
    SELECT s.token, s.expires_at, a.id, a.username, a.email, a.full_name, a.role, a.is_active, a.last_login_at, a.created_at
    FROM sessions s
    JOIN admins a ON a.id = s.admin_id
    WHERE s.token = ? AND s.expires_at > ? AND a.is_active = 1
  `).get(token, nowIso);

  if (!row) return null;
  return {
    token: row.token,
    expires_at: row.expires_at,
    id: row.id,
    username: row.username,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    is_active: row.is_active,
    last_login_at: row.last_login_at,
    created_at: row.created_at
  };
}

/**
 * Destroy a specific session token.
 */
function destroySession(db, token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

/**
 * Enforce same-origin on state-changing requests when Origin header is present.
 */
function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host;
  if (!host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

module.exports = {
  SESSION_COOKIE,
  hashPassword,
  verifyPassword,
  getClientIp,
  parseCookies,
  buildSessionCookie,
  checkLoginRateLimit,
  recordFailedLogin,
  clearFailedLogins,
  createSession,
  cleanupExpiredSessions,
  getSessionAdmin,
  destroySession,
  isSameOrigin
};
