const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Zero-dependency .env loader (never overrides already-set environment variables)
(function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
})();

const { initDatabase } = require('./src/db');
const { isSameOrigin } = require('./src/auth');
const { recordHttpMetric, recordTraffic } = require('./src/telemetry');
const { handlePublicRoutes } = require('./src/routes/public');
const { handleAuthRoutes } = require('./src/routes/auth');
const { handleAdminRoutes } = require('./src/routes/admin');
const { handlePaymentRoutes } = require('./src/routes/payments');

const PORT = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const UPLOADS_DIR = path.resolve(PUBLIC_DIR, 'uploads');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  if (res.headersSent) return;
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function serveFile(res, filePath, cacheControl = 'no-cache') {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('500 Internal Server Error');
      }
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': content.length,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    res.end(content);
  });
}

function safeResolveWithin(baseDir, relPath) {
  const normalized = path.normalize(relPath).replace(/^([/\\])+/, '');
  const resolved = path.resolve(baseDir, normalized);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

const { db, dbPath } = initDatabase();

const server = http.createServer(async (req, res) => {
  const startNs = process.hrtime.bigint();
  let urlObj;
  try {
    urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  } catch {
    return sendJson(res, 400, { ok: false, error: 'Malformed URL' });
  }

  const pathname = decodeURIComponent(urlObj.pathname);

  res.on('finish', () => {
    const latencyMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    recordHttpMetric({
      method: req.method,
      path: pathname,
      statusCode: res.statusCode,
      latencyMs
    });
  });

  try {
    // Health endpoint for external probes
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'jnology-platform',
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString()
      });
    }

    // API Routing
    if (pathname.startsWith('/api/')) {
      if (
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
        pathname !== '/api/public/payments/webhook' &&
        !isSameOrigin(req)
      ) {
        return sendJson(res, 403, { ok: false, error: 'Cross-origin mutation blocked.' });
      }

      if (pathname.startsWith('/api/public/payments/') || pathname === '/api/admin/payments/snippe-health') {
        const handled = await handlePaymentRoutes(req, res, pathname, { db, sendJson });
        if (handled !== false) return;
      }

      if (pathname.startsWith('/api/public/')) {
        const handled = await handlePublicRoutes(req, res, pathname, { db, sendJson });
        if (handled !== false) return;
      }

      if (pathname.startsWith('/api/auth/')) {
        const handled = await handleAuthRoutes(req, res, pathname, { db, sendJson });
        if (handled !== false) return;
      }

      if (pathname.startsWith('/api/admin/')) {
        const handled = await handleAdminRoutes(req, res, pathname, urlObj, { db, dbPath, sendJson });
        if (handled !== false) return;
      }

      return sendJson(res, 404, { ok: false, error: 'API endpoint not found.' });
    }

    // Static & Page Routes (GET/HEAD only)
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Method Not Allowed');
    }

    if (pathname === '/' || pathname === '/index.html') {
      recordTraffic(db, req, { eventType: 'page_view', path: '/', target: 'portfolio_home', statusCode: 200 });
      return serveFile(res, path.join(PUBLIC_DIR, 'index.html'), 'no-cache');
    }

    if (pathname === '/admin' || pathname === '/admin/' || pathname === '/admin.html') {
      recordTraffic(db, req, { eventType: 'admin_view', path: '/admin', target: 'admin_console', statusCode: 200 });
      return serveFile(res, path.join(PUBLIC_DIR, 'admin.html'), 'no-cache');
    }

    if (pathname.startsWith('/uploads/')) {
      const target = safeResolveWithin(UPLOADS_DIR, pathname.slice('/uploads/'.length));
      if (!target) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Forbidden');
      }
      return serveFile(res, target, 'public, max-age=86400');
    }

    if (pathname.startsWith('/assets/')) {
      const target = safeResolveWithin(PUBLIC_DIR, pathname);
      if (!target) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Forbidden');
      }
      return serveFile(res, target, 'no-cache');
    }

    // Check any direct static file in public/
    const staticTarget = safeResolveWithin(PUBLIC_DIR, pathname);
    if (staticTarget && fs.existsSync(staticTarget) && fs.statSync(staticTarget).isFile()) {
      return serveFile(res, staticTarget, 'no-cache');
    }

    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>404 — Page Not Found</h1><p><a href="/">Return to JNOLOGY Portfolio</a></p>');
  } catch (err) {
    const code = err && err.statusCode ? err.statusCode : 500;
    const msg = err && err.message ? err.message : 'Internal server error';
    if (pathname.startsWith('/api/')) {
      return sendJson(res, code, { ok: false, error: msg });
    }
    res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(msg);
  }
});

server.listen(PORT, () => {
  console.log(`JNOLOGY Server running at http://localhost:${PORT}`);
  console.log(`Admin Dashboard available at http://localhost:${PORT}/admin`);
  console.log(`SQLite Database: ${dbPath}`);
});

function shutdown() {
  server.close(() => {
    try {
      db.close();
    } catch {
      // Ignore close errors
    }
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
