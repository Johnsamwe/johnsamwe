const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');

const serverStartTime = Date.now();
const runtimeMetrics = {
  totalRequests: 0,
  apiRequests: 0,
  error4xx: 0,
  error5xx: 0,
  recentLatencies: [],
  recentRequests: []
};

const MAX_LATENCY_SAMPLES = 250;
const MAX_RECENT_REQUESTS = 30;

function recordHttpMetric({ method, path, statusCode, latencyMs }) {
  runtimeMetrics.totalRequests += 1;
  if (path.startsWith('/api/')) runtimeMetrics.apiRequests += 1;
  if (statusCode >= 400 && statusCode < 500) runtimeMetrics.error4xx += 1;
  if (statusCode >= 500) runtimeMetrics.error5xx += 1;

  runtimeMetrics.recentLatencies.push(latencyMs);
  if (runtimeMetrics.recentLatencies.length > MAX_LATENCY_SAMPLES) {
    runtimeMetrics.recentLatencies.shift();
  }

  runtimeMetrics.recentRequests.unshift({
    method,
    path,
    statusCode,
    latencyMs: Number(latencyMs.toFixed(2)),
    at: new Date().toISOString()
  });
  if (runtimeMetrics.recentRequests.length > MAX_RECENT_REQUESTS) {
    runtimeMetrics.recentRequests.pop();
  }
}

function getDeviceType(userAgent) {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return 'unknown';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/.test(ua)) return 'tablet';
  if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/.test(ua)) return 'mobile';
  return 'desktop';
}

function getDailyVisitorHash(req) {
  const ip = req.headers['x-forwarded-for']
    ? String(req.headers['x-forwarded-for']).split(',')[0].trim()
    : (req.socket && req.socket.remoteAddress) || '127.0.0.1';
  const ua = String(req.headers['user-agent'] || '');
  const day = new Date().toISOString().slice(0, 10);
  return crypto.createHash('sha256').update(`${day}|${ip}|${ua}`).digest('hex').slice(0, 24);
}

function recordTraffic(db, req, { eventType = 'page_view', path = '/', target = '', statusCode = 200, latencyMs = 0 }) {
  try {
    const visitorHash = getDailyVisitorHash(req);
    const referrer = String(req.headers.referer || req.headers.referrer || '').slice(0, 300);
    const deviceType = getDeviceType(req.headers['user-agent']);
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO traffic_events (event_type, path, target, visitor_hash, referrer, device_type, status_code, latency_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(eventType).slice(0, 60),
      String(path).slice(0, 200),
      String(target).slice(0, 120),
      visitorHash,
      referrer,
      deviceType,
      Number(statusCode) || 200,
      Number(latencyMs) || 0,
      nowIso
    );
  } catch {
    // Non-fatal telemetry write
  }
}

function logAudit(db, { admin, action, entityType, entityId = '', summary = '', ip = '' }) {
  try {
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO audit_logs (admin_id, admin_name, action, entity_type, entity_id, summary, ip, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      admin ? Number(admin.id) : null,
      admin ? String(admin.full_name || admin.username || admin.email) : 'System',
      String(action).slice(0, 40),
      String(entityType).slice(0, 60),
      String(entityId ?? '').slice(0, 60),
      String(summary).slice(0, 500),
      String(ip).slice(0, 64),
      nowIso
    );
  } catch {
    // Non-fatal audit write
  }
}

function computeLatencyStats() {
  const samples = runtimeMetrics.recentLatencies;
  if (samples.length === 0) return { avgMs: 0, p95Ms: 0, maxMs: 0 };
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, n) => acc + n, 0);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    avgMs: Number((sum / sorted.length).toFixed(2)),
    p95Ms: Number(sorted[p95Idx].toFixed(2)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(2))
  };
}

function getMonitorSnapshot(db, dbPath) {
  const mem = process.memoryUsage();
  let dbSizeBytes = 0;
  try {
    if (dbPath && fs.existsSync(dbPath)) {
      dbSizeBytes = fs.statSync(dbPath).size;
      const walPath = `${dbPath}-wal`;
      if (fs.existsSync(walPath)) dbSizeBytes += fs.statSync(walPath).size;
    }
  } catch {
    dbSizeBytes = 0;
  }

  const nowIso = new Date().toISOString();
  const todayPrefix = nowIso.slice(0, 10);

  const countTable = (tbl) => Number(db.prepare(`SELECT COUNT(*) AS c FROM ${tbl}`).get().c || 0);
  const counts = {
    services: countTable('services'),
    case_studies: countTable('case_studies'),
    verifications: countTable('verifications'),
    directory_entries: countTable('directory_entries'),
    engagements: countTable('engagements'),
    skills: countTable('skills'),
    inquiries: countTable('inquiries'),
    unread_inquiries: Number(db.prepare("SELECT COUNT(*) AS c FROM inquiries WHERE status = 'new'").get().c || 0),
    payments: countTable('payments'),
    code_snippets: countTable('code_snippets'),
    active_snippets: Number(db.prepare("SELECT COUNT(*) AS c FROM code_snippets WHERE is_active = 1 AND inject_location != 'none'").get().c || 0),
    help_articles: countTable('help_articles'),
    media_files: countTable('media_files'),
    admins: countTable('admins'),
    active_sessions: Number(db.prepare('SELECT COUNT(*) AS c FROM sessions WHERE expires_at > ?').get(nowIso).c || 0),
    traffic_events: countTable('traffic_events'),
    audit_logs: countTable('audit_logs')
  };

  const viewsTotal = Number(db.prepare("SELECT COUNT(*) AS c FROM traffic_events WHERE event_type = 'page_view'").get().c || 0);
  const viewsToday = Number(db.prepare("SELECT COUNT(*) AS c FROM traffic_events WHERE event_type = 'page_view' AND substr(created_at, 1, 10) = ?").get(todayPrefix).c || 0);
  const uniqueVisitorsTotal = Number(db.prepare("SELECT COUNT(DISTINCT visitor_hash) AS c FROM traffic_events WHERE visitor_hash != ''").get().c || 0);
  const uniqueVisitorsToday = Number(db.prepare("SELECT COUNT(DISTINCT visitor_hash) AS c FROM traffic_events WHERE substr(created_at, 1, 10) = ? AND visitor_hash != ''").get(todayPrefix).c || 0);

  // 14-day daily series
  const days = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    days.push(d);
  }
  const viewRows = db.prepare(`
    SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS uniques
    FROM traffic_events
    WHERE event_type = 'page_view' AND substr(created_at, 1, 10) >= ?
    GROUP BY day
  `).all(days[0]);
  const inqRows = db.prepare(`
    SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
    FROM inquiries
    WHERE substr(created_at, 1, 10) >= ?
    GROUP BY day
  `).all(days[0]);

  const viewMap = new Map(viewRows.map((r) => [r.day, { views: Number(r.views), uniques: Number(r.uniques) }]));
  const inqMap = new Map(inqRows.map((r) => [r.day, Number(r.count)]));
  const dailySeries = days.map((day) => ({
    day,
    views: viewMap.get(day)?.views || 0,
    uniques: viewMap.get(day)?.uniques || 0,
    inquiries: inqMap.get(day) || 0
  }));

  const deviceBreakdown = db.prepare(`
    SELECT device_type, COUNT(*) AS count
    FROM traffic_events
    WHERE event_type = 'page_view'
    GROUP BY device_type
    ORDER BY count DESC
  `).all().map((r) => ({ device: r.device_type || 'unknown', count: Number(r.count) }));

  const topTargets = db.prepare(`
    SELECT event_type, target, COUNT(*) AS count
    FROM traffic_events
    WHERE target != ''
    GROUP BY event_type, target
    ORDER BY count DESC
    LIMIT 10
  `).all().map((r) => ({ event_type: r.event_type, target: r.target, count: Number(r.count) }));

  const recentAudit = db.prepare(`
    SELECT id, admin_name, action, entity_type, entity_id, summary, ip, created_at
    FROM audit_logs
    ORDER BY id DESC
    LIMIT 12
  `).all();

  const recentInquiries = db.prepare(`
    SELECT id, name, email, service, status, created_at
    FROM inquiries
    ORDER BY id DESC
    LIMIT 6
  `).all();

  return {
    server: {
      status: 'online',
      nodeVersion: process.version,
      platform: `${os.platform()} ${os.arch()}`,
      hostname: os.hostname(),
      pid: process.pid,
      uptimeSeconds: Math.floor((Date.now() - serverStartTime) / 1000),
      startedAt: new Date(serverStartTime).toISOString(),
      totalRequests: runtimeMetrics.totalRequests,
      apiRequests: runtimeMetrics.apiRequests,
      error4xx: runtimeMetrics.error4xx,
      error5xx: runtimeMetrics.error5xx,
      latency: computeLatencyStats(),
      memory: {
        rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
        heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
        heapTotalMb: Number((mem.heapTotal / (1024 * 1024)).toFixed(1))
      },
      dbSizeBytes
    },
    traffic: {
      viewsTotal,
      viewsToday,
      uniqueVisitorsTotal,
      uniqueVisitorsToday,
      dailySeries,
      deviceBreakdown,
      topTargets,
      recentRequests: runtimeMetrics.recentRequests.slice(0, 15)
    },
    counts,
    recentAudit,
    recentInquiries
  };
}

module.exports = {
  recordHttpMetric,
  recordTraffic,
  logAudit,
  getMonitorSnapshot
};
