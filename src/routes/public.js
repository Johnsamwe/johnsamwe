const { toNum } = require('../db');
const { readJsonBody, cleanStr, isValidEmail } = require('../validators');
const { getClientIp } = require('../auth');
const { recordTraffic } = require('../telemetry');
const { sendInquiryEmail } = require('../mailer');

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function getAllSettings(db) {
  const rows = db.prepare('SELECT key, value FROM site_settings').all();
  const out = {};
  for (const r of rows) {
    out[r.key] = safeJsonParse(r.value, {});
  }
  return out;
}

async function handlePublicRoutes(req, res, pathname, { db, sendJson }) {
  if (req.method === 'GET' && pathname === '/api/public/site') {
    const settings = getAllSettings(db);
    const services = db.prepare('SELECT * FROM services WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC').all()
      .map((s) => ({ ...s, bullets: safeJsonParse(s.bullets_json, []) }));

    const case_studies = db.prepare('SELECT * FROM case_studies WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC').all()
      .map((c) => {
        const showLink = Number(c.show_link ?? 1) === 1 ? 1 : 0;
        return {
          ...c,
          show_link: showLink,
          demo_url: showLink ? c.demo_url : '',
          repo_url: showLink ? c.repo_url : '',
          badges: safeJsonParse(c.badges_json, []),
          features: safeJsonParse(c.features_json, [])
        };
      });

    const verifications = db.prepare('SELECT * FROM verifications WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC').all();
    const directory_entries = db.prepare('SELECT * FROM directory_entries WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC').all();
    const engagements = db.prepare('SELECT * FROM engagements WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC').all();
    const skills = db.prepare('SELECT * FROM skills WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC').all()
      .map((sk) => ({ ...sk, tags: safeJsonParse(sk.tags_json, []) }));

    const help_articles = db.prepare(
      "SELECT id, code, category, question, answer, audience FROM help_articles WHERE is_visible = 1 AND audience IN ('public', 'both') ORDER BY sort_order ASC, id ASC"
    ).all();

    const code_injections = db.prepare(
      "SELECT id, title, slug, language, inject_location, code FROM code_snippets WHERE is_active = 1 AND inject_location IN ('head', 'body') ORDER BY sort_order ASC, id ASC"
    ).all();

    return sendJson(res, 200, {
      ok: true,
      settings,
      services,
      case_studies,
      verifications,
      directory_entries,
      engagements,
      skills,
      help_articles,
      code_injections
    });
  }

  if (req.method === 'POST' && pathname === '/api/public/inquiries') {
    const body = await readJsonBody(req, 256 * 1024);
    const honeypot = cleanStr(body.website, 200);
    if (honeypot) {
      // Silently accept spam honeypot without saving
      return sendJson(res, 200, { ok: true, message: 'Thank you. Your inquiry has been received.' });
    }

    const name = cleanStr(body.name, 140);
    const email = cleanStr(body.email, 180);
    const phone = cleanStr(body.phone, 60);
    const service = cleanStr(body.service, 160);
    const budget = cleanStr(body.budget, 120);
    const currency = cleanStr(body.currency, 10, 'TZS').toUpperCase() === 'USD' ? 'USD' : 'TZS';
    const message = cleanStr(body.message, 4000);

    if (!name || !isValidEmail(email) || !service || message.length < 10) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Please enter your name, a valid email address, select a service, and describe your project (at least 10 characters).'
      });
    }

    const now = new Date().toISOString();
    const ip = getClientIp(req);
    const ua = cleanStr(req.headers['user-agent'], 255);

    const result = db.prepare(`
      INSERT INTO inquiries (name, email, phone, service, budget, currency, message, status, admin_notes, ip, user_agent, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'new', '', ?, ?, ?, ?)
    `).run(name, email, phone, service, budget, currency, message, ip, ua, now, now);

    const id = toNum(result.lastInsertRowid);
    const mailRes = await sendInquiryEmail(db, {
      id,
      name,
      email,
      phone,
      service,
      budget,
      currency,
      message,
      created_at: now
    }, req);

    const emailStatus = mailRes.sent ? 'sent' : (mailRes.skipped ? 'skipped_local' : 'failed');
    const emailError = mailRes.sent ? '' : cleanStr(mailRes.error || '', 400);
    db.prepare('UPDATE inquiries SET email_status = ?, email_error = ? WHERE id = ?').run(emailStatus, emailError, id);

    recordTraffic(db, req, { eventType: 'inquiry_submit', path: '/api/public/inquiries', target: service, statusCode: 201 });

    return sendJson(res, 201, {
      ok: true,
      id,
      email_sent: Boolean(mailRes.sent),
      email_provider: mailRes.provider || '',
      message: mailRes.sent
        ? `Thank you, ${name}. Your inquiry for ${service} has been saved and emailed to JNOLOGY.`
        : `Thank you, ${name}. Your inquiry for ${service} has been saved and logged for review by JNOLOGY.`
    });
  }

  if (req.method === 'POST' && pathname === '/api/public/track') {
    const body = await readJsonBody(req, 16 * 1024);
    const eventType = cleanStr(body.eventType, 60, 'interaction');
    const target = cleanStr(body.target, 120, '');
    const pagePath = cleanStr(body.path, 200, '/');
    recordTraffic(db, req, { eventType, path: pagePath, target, statusCode: 200 });
    return sendJson(res, 200, { ok: true });
  }

  return false;
}

module.exports = { handlePublicRoutes };
