const {
  verifyPassword,
  hashPassword,
  getClientIp,
  checkLoginRateLimit,
  recordFailedLogin,
  clearFailedLogins,
  createSession,
  getSessionAdmin,
  destroySession,
  buildSessionCookie
} = require('../auth');
const { readJsonBody, cleanStr } = require('../validators');
const { logAudit } = require('../telemetry');

async function handleAuthRoutes(req, res, pathname, { db, sendJson }) {
  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      return sendJson(res, 429, {
        ok: false,
        error: `Too many login attempts. Please wait ${rate.retryAfterSeconds} seconds and try again.`
      });
    }

    const body = await readJsonBody(req, 32 * 1024);
    const identifier = cleanStr(body.identifier || body.email || body.username, 180).toLowerCase();
    const password = String(body.password || '');

    if (!identifier || !password) {
      return sendJson(res, 400, { ok: false, error: 'Email/username and password are required.' });
    }

    const admin = db.prepare(`
      SELECT * FROM admins
      WHERE (lower(email) = ? OR lower(username) = ?) AND is_active = 1
      LIMIT 1
    `).get(identifier, identifier);

    if (!admin || !verifyPassword(password, admin.password_hash)) {
      recordFailedLogin(ip);
      logAudit(db, {
        admin: null,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        summary: `Failed login attempt for "${identifier}"`,
        ip
      });
      return sendJson(res, 401, { ok: false, error: 'Invalid credentials or inactive account.' });
    }

    clearFailedLogins(ip);
    const now = new Date().toISOString();
    db.prepare('UPDATE admins SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, admin.id);

    const session = createSession(db, admin.id, req);
    logAudit(db, {
      admin,
      action: 'LOGIN',
      entityType: 'auth',
      entityId: admin.id,
      summary: `Admin ${admin.email} signed in`,
      ip
    });

    res.setHeader('Set-Cookie', buildSessionCookie(session.token, 86400));
    return sendJson(res, 200, {
      ok: true,
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        full_name: admin.full_name,
        role: admin.role,
        last_login_at: now
      }
    });
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const admin = getSessionAdmin(db, req);
    if (admin) {
      destroySession(db, admin.token);
      logAudit(db, {
        admin,
        action: 'LOGOUT',
        entityType: 'auth',
        entityId: admin.id,
        summary: `Admin ${admin.email} signed out`,
        ip: getClientIp(req)
      });
    }
    res.setHeader('Set-Cookie', buildSessionCookie('', 0));
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const admin = getSessionAdmin(db, req);
    if (!admin) {
      return sendJson(res, 401, { ok: false, error: 'Unauthorized' });
    }
    return sendJson(res, 200, {
      ok: true,
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        full_name: admin.full_name,
        role: admin.role,
        last_login_at: admin.last_login_at,
        created_at: admin.created_at
      }
    });
  }

  if (req.method === 'PUT' && pathname === '/api/auth/password') {
    const adminSession = getSessionAdmin(db, req);
    if (!adminSession) {
      return sendJson(res, 401, { ok: false, error: 'Unauthorized' });
    }
    const body = await readJsonBody(req, 32 * 1024);
    const currentPassword = String(body.current_password || '');
    const newPassword = String(body.new_password || '');

    if (newPassword.length < 8) {
      return sendJson(res, 400, { ok: false, error: 'New password must be at least 8 characters.' });
    }

    const row = db.prepare('SELECT * FROM admins WHERE id = ?').get(adminSession.id);
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return sendJson(res, 400, { ok: false, error: 'Current password is incorrect.' });
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = ?')
      .run(hashPassword(newPassword), now, adminSession.id);

    logAudit(db, {
      admin: adminSession,
      action: 'PASSWORD_CHANGE',
      entityType: 'admins',
      entityId: adminSession.id,
      summary: `Updated password for ${adminSession.email}`,
      ip: getClientIp(req)
    });

    return sendJson(res, 200, { ok: true, message: 'Password updated successfully.' });
  }

  return false;
}

module.exports = { handleAuthRoutes };
