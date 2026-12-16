const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { toNum } = require('../db');
const { getSessionAdmin, getClientIp, hashPassword } = require('../auth');
const { getMonitorSnapshot, logAudit } = require('../telemetry');
const { getSafeEmailStatus, saveEmailConfig, sendInquiryEmail } = require('../mailer');
const { getSafeCloudStatus, saveCloudConfig, syncMediaFile, syncSnapshot, scheduleSnapshotSync, syncAllToCloud } = require('../cloudSync');
const {
  readJsonBody,
  cleanStr,
  cleanBoolInt,
  cleanInt,
  cleanArray,
  isValidEmail,
  cleanTone,
  cleanInquiryStatus,
  cleanInjectLocation,
  cleanLanguage,
  cleanAudience,
  cleanIdsList,
  slugify,
  parseBase64Image
} = require('../validators');

const UPLOADS_DIR = path.join(__dirname, '..', '..', 'public', 'uploads');

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

function formatRowsAsHtml(collection, rows) {
  const header = `<!-- JNOLOGY Export: ${collection} (${rows.length} selected record${rows.length === 1 ? '' : 's'}) -->\n`;
  if (collection === 'code_snippets') {
    return header + rows.map((r) => `<!-- [${r.id}] ${escapeHtml(r.title)} (${r.language} | inject: ${r.inject_location}) -->\n${r.code}`).join('\n\n');
  }
  const items = rows.map((r) => {
    switch (collection) {
      case 'services':
        return `<article class="jnology-service" data-id="${r.id}">\n  <span>${escapeHtml(r.code)}</span>\n  <h3>${escapeHtml(r.title)}</h3>\n  <p>${escapeHtml(r.description)}</p>\n  <small>${escapeHtml(r.stack)}</small>\n</article>`;
      case 'case_studies':
        return `<article class="jnology-case" data-id="${r.id}" data-category="${escapeHtml(r.category)}">\n  <span>${escapeHtml(r.case_label)}</span>\n  <h3>${escapeHtml(r.title)}</h3>\n  <p>${escapeHtml(r.summary)}</p>\n  <p><strong>Stack:</strong> ${escapeHtml(r.stack)}</p>\n</article>`;
      case 'verifications':
        return `<blockquote class="jnology-verification" data-id="${r.id}">\n  <p>${escapeHtml(r.quote)}</p>\n  <footer>${escapeHtml(r.client_name)} — ${escapeHtml(r.organization)} (${escapeHtml(r.record_date)})</footer>\n</blockquote>`;
      case 'directory_entries':
        return `<div class="jnology-dir-entry" data-key="${escapeHtml(r.entry_key)}">\n  <code>${escapeHtml(r.dir_name)}</code> — ${escapeHtml(r.description)} [${escapeHtml(r.stack)}]\n</div>`;
      case 'engagements':
        return `<article class="jnology-engagement" data-id="${r.id}">\n  <span>${escapeHtml(r.code)} · ${escapeHtml(r.badge)}</span>\n  <h3>${escapeHtml(r.title)}</h3>\n  <p>${escapeHtml(r.description)}</p>\n  <div>TZS: ${escapeHtml(r.price_tzs)} | USD: ${escapeHtml(r.price_usd)}</div>\n</article>`;
      case 'skills':
        return `<article class="jnology-skill" data-id="${r.id}">\n  <span>${escapeHtml(r.cat_code)}</span>\n  <h3>${escapeHtml(r.title)}</h3>\n  <p>${escapeHtml(r.description)}</p>\n</article>`;
      case 'inquiries':
        return `<div class="jnology-inquiry" data-id="${r.id}">\n  <h4>${escapeHtml(r.name)} (${escapeHtml(r.email)}) — ${escapeHtml(r.service)}</h4>\n  <p>${escapeHtml(r.message)}</p>\n  <small>Status: ${escapeHtml(r.status)} | Created: ${escapeHtml(r.created_at)}</small>\n</div>`;
      case 'help_articles':
        return `<details class="jnology-help" data-id="${r.id}">\n  <summary>[${escapeHtml(r.code)}] ${escapeHtml(r.question)}</summary>\n  <p>${escapeHtml(r.answer)}</p>\n</details>`;
      case 'payments':
        return `<div class="jnology-payment" data-id="${r.id}">\n  <strong>${escapeHtml(r.reference)}</strong> — ${escapeHtml(r.currency)} ${Number(r.amount || 0).toLocaleString()} (${escapeHtml(r.provider)}) [${escapeHtml(r.status)}]\n</div>`;
      default:
        return `<pre>${escapeHtml(JSON.stringify(r, null, 2))}</pre>`;
    }
  });
  return header + items.join('\n\n');
}

function formatRowsAsSql(table, rows) {
  if (!rows.length) return `-- No rows selected for ${table}`;
  const cols = Object.keys(rows[0]);
  const lines = rows.map((row) => {
    const vals = cols.map((c) => sqlLiteral(row[c])).join(', ');
    return `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${vals});`;
  });
  return `-- JNOLOGY SQL Export for ${table} (${rows.length} rows)\n` + lines.join('\n');
}

const COLLECTIONS = {
  services: {
    table: 'services',
    orderBy: 'sort_order ASC, id ASC',
    searchCols: ['code', 'title', 'description', 'stack'],
    hydrate: (r) => ({ ...r, bullets: safeJsonParse(r.bullets_json, []) }),
    buildRecord: (body, existing) => {
      const title = cleanStr(body.title ?? existing?.title, 140);
      const description = cleanStr(body.description ?? existing?.description, 2000);
      if (!title || !description) throw Object.assign(new Error('Title and description are required.'), { statusCode: 400 });
      const bullets = body.bullets !== undefined
        ? cleanArray(body.bullets, 20, 200)
        : (existing ? safeJsonParse(existing.bullets_json, []) : []);
      return {
        code: cleanStr(body.code ?? existing?.code, 40, '00 — SERVICE'),
        tone: cleanTone(body.tone ?? existing?.tone, 'green'),
        icon: cleanStr(body.icon ?? existing?.icon, 50, 'language'),
        title,
        description,
        bullets_json: JSON.stringify(bullets),
        stack: cleanStr(body.stack ?? existing?.stack, 180),
        is_visible: cleanBoolInt(body.is_visible ?? existing?.is_visible, 1),
        sort_order: cleanInt(body.sort_order ?? existing?.sort_order, 0, 0, 10000)
      };
    },
    bulkPatchFields: ['is_visible']
  },
  case_studies: {
    table: 'case_studies',
    orderBy: 'sort_order ASC, id ASC',
    searchCols: ['case_label', 'title', 'category', 'summary', 'stack'],
    hydrate: (r) => ({
      ...r,
      badges: safeJsonParse(r.badges_json, []),
      features: safeJsonParse(r.features_json, [])
    }),
    buildRecord: (body, existing) => {
      const title = cleanStr(body.title ?? existing?.title, 160);
      const summary = cleanStr(body.summary ?? existing?.summary, 2500);
      if (!title || !summary) throw Object.assign(new Error('Title and summary are required.'), { statusCode: 400 });
      const badges = body.badges !== undefined
        ? cleanArray(body.badges, 10, 60)
        : (existing ? safeJsonParse(existing.badges_json, []) : []);
      const features = body.features !== undefined
        ? cleanArray(body.features, 20, 80)
        : (existing ? safeJsonParse(existing.features_json, []) : []);
      let demoUrl = cleanStr(body.demo_url ?? existing?.demo_url, 400);
      if (demoUrl && !/^(https?:\/\/|\/|#)/i.test(demoUrl)) {
        demoUrl = `https://${demoUrl}`;
      }
      return {
        case_label: cleanStr(body.case_label ?? existing?.case_label, 40, 'CASE 01'),
        slug: slugify(body.slug ?? existing?.slug ?? title, 'case-study'),
        category: cleanStr(body.category ?? existing?.category, 60, 'business').toLowerCase(),
        badges_json: JSON.stringify(badges),
        title,
        summary,
        problem: cleanStr(body.problem ?? existing?.problem, 2000),
        solution: cleanStr(body.solution ?? existing?.solution, 2000),
        features_json: JSON.stringify(features),
        stack: cleanStr(body.stack ?? existing?.stack, 220),
        status: cleanStr(body.status ?? existing?.status, 80, 'PORTFOLIO ARCHIVE'),
        domain: cleanStr(body.domain ?? existing?.domain, 160),
        demo_url: demoUrl,
        repo_url: cleanStr(body.repo_url ?? existing?.repo_url, 400),
        show_link: cleanBoolInt(body.show_link ?? existing?.show_link, 1),
        image_url: cleanStr(body.image_url ?? existing?.image_url, 500),
        image_caption: cleanStr(body.image_caption ?? existing?.image_caption, 200),
        placeholder_icon: cleanStr(body.placeholder_icon ?? existing?.placeholder_icon, 50, 'photo_library'),
        placeholder_path: cleanStr(body.placeholder_path ?? existing?.placeholder_path, 220),
        is_visible: cleanBoolInt(body.is_visible ?? existing?.is_visible, 1),
        sort_order: cleanInt(body.sort_order ?? existing?.sort_order, 0, 0, 10000)
      };
    },
    bulkPatchFields: ['is_visible', 'show_link', 'category']
  },
  verifications: {
    table: 'verifications',
    orderBy: 'sort_order ASC, id ASC',
    searchCols: ['record_code', 'quote', 'client_name', 'organization'],
    hydrate: (r) => r,
    buildRecord: (body, existing) => {
      const quote = cleanStr(body.quote ?? existing?.quote, 2000);
      const client_name = cleanStr(body.client_name ?? existing?.client_name, 140);
      if (!quote || !client_name) throw Object.assign(new Error('Quote and client name are required.'), { statusCode: 400 });
      return {
        record_code: cleanStr(body.record_code ?? existing?.record_code, 50, 'RECORD / VER'),
        badge: cleanStr(body.badge ?? existing?.badge, 50, 'VERIFIED'),
        tone: cleanTone(body.tone ?? existing?.tone, 'green'),
        quote,
        client_name,
        organization: cleanStr(body.organization ?? existing?.organization, 140),
        position: cleanStr(body.position ?? existing?.position, 140),
        project_ref: cleanStr(body.project_ref ?? existing?.project_ref, 140),
        record_date: cleanStr(body.record_date ?? existing?.record_date, 60),
        is_visible: cleanBoolInt(body.is_visible ?? existing?.is_visible, 1),
        sort_order: cleanInt(body.sort_order ?? existing?.sort_order, 0, 0, 10000)
      };
    },
    bulkPatchFields: ['is_visible']
  },
  directory_entries: {
    table: 'directory_entries',
    orderBy: 'sort_order ASC, id ASC',
    searchCols: ['entry_key', 'dir_name', 'description', 'category', 'stack'],
    hydrate: (r) => r,
    buildRecord: (body, existing) => {
      const dir_name = cleanStr(body.dir_name ?? existing?.dir_name, 120);
      const description = cleanStr(body.description ?? existing?.description, 2000);
      if (!dir_name || !description) throw Object.assign(new Error('Directory name and description are required.'), { statusCode: 400 });
      const entry_key = slugify(body.entry_key ?? existing?.entry_key ?? dir_name, `dir-${Date.now()}`);
      return {
        entry_key,
        display_id: cleanStr(body.display_id ?? existing?.display_id, 40, 'ID: DIR-00'),
        dir_name,
        tree_tag: cleanStr(body.tree_tag ?? existing?.tree_tag, 60, 'MODULE'),
        tone: cleanTone(body.tone ?? existing?.tone, 'green'),
        status: cleanStr(body.status ?? existing?.status, 60, 'PORTFOLIO ARCHIVE'),
        description,
        category: cleanStr(body.category ?? existing?.category, 100),
        stack: cleanStr(body.stack ?? existing?.stack, 180),
        updated_label: cleanStr(body.updated_label ?? existing?.updated_label, 40, '2026'),
        repo_info: cleanStr(body.repo_info ?? existing?.repo_info, 120, 'Available on request'),
        target_link: cleanStr(body.target_link ?? existing?.target_link, 200, '#services'),
        image_url: cleanStr(body.image_url ?? existing?.image_url, 500),
        is_visible: cleanBoolInt(body.is_visible ?? existing?.is_visible, 1),
        sort_order: cleanInt(body.sort_order ?? existing?.sort_order, 0, 0, 10000)
      };
    },
    bulkPatchFields: ['is_visible']
  },
  engagements: {
    table: 'engagements',
    orderBy: 'sort_order ASC, id ASC',
    searchCols: ['code', 'title', 'description', 'deliverables'],
    hydrate: (r) => r,
    buildRecord: (body, existing) => {
      const title = cleanStr(body.title ?? existing?.title, 160);
      const description = cleanStr(body.description ?? existing?.description, 2000);
      if (!title || !description) throw Object.assign(new Error('Title and description are required.'), { statusCode: 400 });
      return {
        code: cleanStr(body.code ?? existing?.code, 40, 'ENG-01'),
        badge: cleanStr(body.badge ?? existing?.badge, 50, 'ENGAGEMENT'),
        tone: cleanTone(body.tone ?? existing?.tone, 'green'),
        title,
        description,
        deliverables: cleanStr(body.deliverables ?? existing?.deliverables, 1000),
        ideal_client: cleanStr(body.ideal_client ?? existing?.ideal_client, 1000),
        cta_label: cleanStr(body.cta_label ?? existing?.cta_label, 80, 'DISCUSS YOUR PROJECT'),
        service_select: cleanStr(body.service_select ?? existing?.service_select, 140),
        price_tzs: cleanStr(body.price_tzs ?? existing?.price_tzs, 120, 'Custom Quote (TZS)'),
        price_usd: cleanStr(body.price_usd ?? existing?.price_usd, 120, 'Custom Quote (USD)'),
        is_featured: cleanBoolInt(body.is_featured ?? existing?.is_featured, 0),
        is_visible: cleanBoolInt(body.is_visible ?? existing?.is_visible, 1),
        sort_order: cleanInt(body.sort_order ?? existing?.sort_order, 0, 0, 10000)
      };
    },
    bulkPatchFields: ['is_visible', 'is_featured']
  },
  skills: {
    table: 'skills',
    orderBy: 'sort_order ASC, id ASC',
    searchCols: ['cat_code', 'title', 'description', 'tags_json'],
    hydrate: (r) => ({ ...r, tags: safeJsonParse(r.tags_json, []) }),
    buildRecord: (body, existing) => {
      const title = cleanStr(body.title ?? existing?.title, 140);
      const description = cleanStr(body.description ?? existing?.description, 1500);
      if (!title || !description) throw Object.assign(new Error('Title and description are required.'), { statusCode: 400 });
      const tags = body.tags !== undefined
        ? cleanArray(body.tags, 20, 60)
        : (existing ? safeJsonParse(existing.tags_json, []) : []);
      return {
        cat_code: cleanStr(body.cat_code ?? existing?.cat_code, 50, 'CAT-00 / SKILL'),
        tone: cleanTone(body.tone ?? existing?.tone, 'green'),
        icon: cleanStr(body.icon ?? existing?.icon, 50, 'code'),
        title,
        description,
        tags_json: JSON.stringify(tags),
        is_visible: cleanBoolInt(body.is_visible ?? existing?.is_visible, 1),
        sort_order: cleanInt(body.sort_order ?? existing?.sort_order, 0, 0, 10000)
      };
    },
    bulkPatchFields: ['is_visible']
  },
  inquiries: {
    table: 'inquiries',
    orderBy: 'id DESC',
    searchCols: ['name', 'email', 'phone', 'service', 'message', 'admin_notes'],
    hydrate: (r) => r,
    buildRecord: (body, existing) => {
      const name = cleanStr(body.name ?? existing?.name, 140);
      const email = cleanStr(body.email ?? existing?.email, 180);
      const service = cleanStr(body.service ?? existing?.service, 160);
      const message = cleanStr(body.message ?? existing?.message, 4000);
      if (!name || !isValidEmail(email) || !service || !message) {
        throw Object.assign(new Error('Name, valid email, service, and message are required.'), { statusCode: 400 });
      }
      return {
        name,
        email,
        phone: cleanStr(body.phone ?? existing?.phone, 60),
        service,
        budget: cleanStr(body.budget ?? existing?.budget, 120),
        currency: cleanStr(body.currency ?? existing?.currency, 10, 'TZS').toUpperCase() === 'USD' ? 'USD' : 'TZS',
        message,
        status: cleanInquiryStatus(body.status ?? existing?.status, 'new'),
        admin_notes: cleanStr(body.admin_notes ?? existing?.admin_notes, 2000),
        ip: existing?.ip || '',
        user_agent: existing?.user_agent || ''
      };
    },
    bulkPatchFields: ['status']
  },
  code_snippets: {
    table: 'code_snippets',
    orderBy: 'sort_order ASC, id DESC',
    searchCols: ['title', 'slug', 'language', 'category', 'description', 'code'],
    hydrate: (r) => r,
    buildRecord: (body, existing) => {
      const title = cleanStr(body.title ?? existing?.title, 160);
      const code = body.code !== undefined ? String(body.code).slice(0, 50000) : (existing?.code ?? '');
      if (!title || !code.trim()) throw Object.assign(new Error('Title and code content are required.'), { statusCode: 400 });
      return {
        title,
        slug: slugify(body.slug ?? existing?.slug ?? title, 'snippet'),
        language: cleanLanguage(body.language ?? existing?.language, 'html'),
        category: cleanStr(body.category ?? existing?.category, 60, 'custom'),
        inject_location: cleanInjectLocation(body.inject_location ?? existing?.inject_location, 'none'),
        code,
        description: cleanStr(body.description ?? existing?.description, 1000),
        is_active: cleanBoolInt(body.is_active ?? existing?.is_active, 0),
        is_selected: cleanBoolInt(body.is_selected ?? existing?.is_selected, 0),
        sort_order: cleanInt(body.sort_order ?? existing?.sort_order, 0, 0, 10000)
      };
    },
    bulkPatchFields: ['is_active', 'is_selected', 'inject_location']
  },
  help_articles: {
    table: 'help_articles',
    orderBy: 'sort_order ASC, id ASC',
    searchCols: ['code', 'category', 'question', 'answer'],
    hydrate: (r) => r,
    buildRecord: (body, existing) => {
      const question = cleanStr(body.question ?? existing?.question, 400);
      const answer = cleanStr(body.answer ?? existing?.answer, 5000);
      if (!question || !answer) throw Object.assign(new Error('Question and answer are required.'), { statusCode: 400 });
      return {
        code: cleanStr(body.code ?? existing?.code, 30, 'HLP-00'),
        category: cleanStr(body.category ?? existing?.category, 80, 'General'),
        question,
        answer,
        audience: cleanAudience(body.audience ?? existing?.audience, 'both'),
        is_visible: cleanBoolInt(body.is_visible ?? existing?.is_visible, 1),
        sort_order: cleanInt(body.sort_order ?? existing?.sort_order, 0, 0, 10000)
      };
    },
    bulkPatchFields: ['is_visible', 'audience']
  },
  payments: {
    table: 'payments',
    orderBy: 'id DESC',
    searchCols: ['reference', 'provider', 'purpose', 'phone', 'customer_name', 'customer_email', 'status'],
    hydrate: (r) => r,
    buildRecord: (body, existing) => {
      const reference = cleanStr(body.reference ?? existing?.reference, 120);
      const amount = cleanInt(body.amount ?? existing?.amount, 500, 500, 50000000);
      if (!reference) throw Object.assign(new Error('Payment reference is required.'), { statusCode: 400 });
      return {
        reference,
        idempotency_key: cleanStr(body.idempotency_key ?? existing?.idempotency_key, 120),
        provider: cleanStr(body.provider ?? existing?.provider, 40, 'mixx_by_yas'),
        purpose: cleanStr(body.purpose ?? existing?.purpose, 140, 'Advance / Support Payment'),
        amount,
        currency: 'TZS',
        phone: cleanStr(body.phone ?? existing?.phone, 30),
        customer_name: cleanStr(body.customer_name ?? existing?.customer_name, 120),
        customer_email: cleanStr(body.customer_email ?? existing?.customer_email, 160),
        status: cleanStr(body.status ?? existing?.status, 40, 'pending').toLowerCase(),
        failure_reason: cleanStr(body.failure_reason ?? existing?.failure_reason, 500),
        livemode: cleanBoolInt(body.livemode ?? existing?.livemode, 1)
      };
    },
    bulkPatchFields: ['status']
  }
};

function insertRow(db, table, record, now) {
  const cols = [...Object.keys(record), 'created_at', 'updated_at'];
  const vals = [...Object.values(record), now, now];
  const placeholders = cols.map(() => '?').join(', ');
  const result = db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`).run(...vals);
  return toNum(result.lastInsertRowid);
}

function updateRow(db, table, id, record, now) {
  const cols = [...Object.keys(record), 'updated_at'];
  const vals = [...Object.values(record), now, id];
  const sets = cols.map((c) => `${c} = ?`).join(', ');
  const result = db.prepare(`UPDATE ${table} SET ${sets} WHERE id = ?`).run(...vals);
  return toNum(result.changes);
}

async function handleAdminRoutes(req, res, pathname, urlObj, { db, dbPath, sendJson }) {
  const admin = getSessionAdmin(db, req);
  if (!admin) {
    return sendJson(res, 401, { ok: false, error: 'Authentication required.' });
  }
  const ip = getClientIp(req);

  // 1. Monitoring snapshot
  if (req.method === 'GET' && pathname === '/api/admin/monitor') {
    const snapshot = getMonitorSnapshot(db, dbPath);
    return sendJson(res, 200, { ok: true, ...snapshot });
  }

  // 2. Audit logs
  if (pathname === '/api/admin/audit') {
    if (req.method === 'GET') {
      const q = cleanStr(urlObj.searchParams.get('q'), 120).toLowerCase();
      const limit = cleanInt(urlObj.searchParams.get('limit'), 100, 1, 500);
      let rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?').all(limit);
      if (q) {
        rows = rows.filter((r) =>
          String(r.admin_name).toLowerCase().includes(q) ||
          String(r.action).toLowerCase().includes(q) ||
          String(r.entity_type).toLowerCase().includes(q) ||
          String(r.summary).toLowerCase().includes(q)
        );
      }
      return sendJson(res, 200, { ok: true, items: rows });
    }
    if (req.method === 'DELETE') {
      const body = await readJsonBody(req, 64 * 1024);
      const ids = cleanIdsList(body.ids);
      if (ids.length > 0) {
        const placeholders = ids.map(() => '?').join(',');
        db.prepare(`DELETE FROM audit_logs WHERE id IN (${placeholders})`).run(...ids);
        logAudit(db, { admin, action: 'BULK_DELETE', entityType: 'audit_logs', summary: `Deleted ${ids.length} audit log entries`, ip });
      } else {
        db.prepare('DELETE FROM audit_logs').run();
        logAudit(db, { admin, action: 'CLEAR', entityType: 'audit_logs', summary: 'Cleared audit log history', ip });
      }
      return sendJson(res, 200, { ok: true });
    }
  }

  // 3. Site Settings
  if (pathname === '/api/admin/settings' && req.method === 'GET') {
    const rows = db.prepare('SELECT key, value, updated_at FROM site_settings').all();
    const settings = {};
    for (const r of rows) settings[r.key] = safeJsonParse(r.value, {});
    return sendJson(res, 200, { ok: true, settings });
  }

  const settingsMatch = /^\/api\/admin\/settings\/([a-z_]+)$/.exec(pathname);
  if (settingsMatch && req.method === 'PUT') {
    const group = settingsMatch[1];
    const allowedGroups = new Set([
      'brand', 'hero', 'identity_card', 'ticker', 'about',
      'entry_history', 'contact', 'footer', 'section_visibility', 'system'
    ]);
    if (!allowedGroups.has(group)) {
      return sendJson(res, 404, { ok: false, error: 'Unknown settings group.' });
    }
    const body = await readJsonBody(req, 256 * 1024);
    const now = new Date().toISOString();
    const existingRow = db.prepare('SELECT value FROM site_settings WHERE key = ?').get(group);
    const existingVal = existingRow ? safeJsonParse(existingRow.value, {}) : {};
    const merged = { ...existingVal, ...body };
    db.prepare(`
      INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(group, JSON.stringify(merged), now);

    logAudit(db, {
      admin,
      action: 'UPDATE',
      entityType: 'site_settings',
      entityId: group,
      summary: `Updated site settings group "${group}"`,
      ip
    });

    scheduleSnapshotSync(db);
    return sendJson(res, 200, { ok: true, group, value: merged });
  }

  // 4. Media Library & Upload
  if (pathname === '/api/admin/media' && req.method === 'GET') {
    const items = db.prepare('SELECT id, filename, original_name, mime_type, size_bytes, url, alt_text, uploaded_by, created_at FROM media_files ORDER BY id DESC').all();
    return sendJson(res, 200, { ok: true, items });
  }

  if (pathname === '/api/admin/upload' && req.method === 'POST') {
    const body = await readJsonBody(req, 8 * 1024 * 1024);
    const { mime, ext, buffer } = parseBase64Image(body.mimeType, body.dataBase64);
    const originalName = cleanStr(body.filename, 160, `upload.${ext}`);
    const altText = cleanStr(body.alt_text, 220, '');

    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    const baseSlug = slugify(path.basename(originalName, path.extname(originalName)), 'asset');
    const uniqueName = `${baseSlug}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const destPath = path.join(UPLOADS_DIR, uniqueName);
    fs.writeFileSync(destPath, buffer);

    const url = `/uploads/${uniqueName}`;
    const now = new Date().toISOString();
    const dataB64 = buffer.toString('base64');
    const resDb = db.prepare(`
      INSERT INTO media_files (filename, original_name, mime_type, size_bytes, url, alt_text, uploaded_by, data_base64, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uniqueName, originalName, mime, buffer.length, url, altText, admin.full_name || admin.username, dataB64, now);

    const id = toNum(resDb.lastInsertRowid);
    const item = db.prepare('SELECT id, filename, original_name, mime_type, size_bytes, url, alt_text, uploaded_by, created_at FROM media_files WHERE id = ?').get(id);

    const cloudRes = await syncMediaFile(db, { filename: uniqueName, dataBase64: dataB64 });
    scheduleSnapshotSync(db);

    logAudit(db, {
      admin,
      action: 'UPLOAD',
      entityType: 'media_files',
      entityId: id,
      summary: `Uploaded image ${uniqueName} (${buffer.length} bytes${cloudRes.synced ? ', cloud locked' : ''})`,
      ip
    });

    return sendJson(res, 201, { ok: true, item, url, cloud_synced: Boolean(cloudRes.synced) });
  }

  const mediaDelMatch = /^\/api\/admin\/media\/(\d+)$/.exec(pathname);
  if (mediaDelMatch && req.method === 'DELETE') {
    const id = Number.parseInt(mediaDelMatch[1], 10);
    const row = db.prepare('SELECT * FROM media_files WHERE id = ?').get(id);
    if (!row) return sendJson(res, 404, { ok: false, error: 'Media file not found.' });

    const forceDel = urlObj.searchParams.get('force') === '1';
    if (!forceDel) {
      const usages = [];
      db.prepare('SELECT dir_name FROM directory_entries WHERE image_url = ?').all(row.url)
        .forEach((d) => usages.push(`Directory "${d.dir_name}"`));
      db.prepare('SELECT title FROM case_studies WHERE image_url = ?').all(row.url)
        .forEach((c) => usages.push(`Case Study "${c.title}"`));
      const idCardRow = db.prepare("SELECT value FROM site_settings WHERE key = 'identity_card'").get();
      if (idCardRow && safeJsonParse(idCardRow.value, {}).portrait_url === row.url) {
        usages.push('Identity Card Portrait');
      }
      const brandRow = db.prepare("SELECT value FROM site_settings WHERE key = 'brand'").get();
      if (brandRow && safeJsonParse(brandRow.value, {}).logo_url === row.url) {
        usages.push('Site Brand Logo');
      }
      if (usages.length > 0) {
        return sendJson(res, 409, {
          ok: false,
          error: `Image is locked because it is attached to active content (${usages.join(', ')}). Replace or remove it from that project first.`
        });
      }
    }

    const safeFile = path.basename(row.filename);
    const fullPath = path.resolve(UPLOADS_DIR, safeFile);
    if (fullPath.startsWith(path.resolve(UPLOADS_DIR)) && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    db.prepare('DELETE FROM media_files WHERE id = ?').run(id);
    scheduleSnapshotSync(db);
    logAudit(db, {
      admin,
      action: 'DELETE',
      entityType: 'media_files',
      entityId: id,
      summary: `Deleted media file ${row.filename}`,
      ip
    });
    return sendJson(res, 200, { ok: true });
  }

  // 5. Admin Users & Sessions
  if (pathname === '/api/admin/admins') {
    if (req.method === 'GET') {
      const items = db.prepare('SELECT id, username, email, full_name, role, is_active, last_login_at, created_at, updated_at FROM admins ORDER BY id ASC').all();
      return sendJson(res, 200, { ok: true, items });
    }
    if (req.method === 'POST') {
      const body = await readJsonBody(req, 32 * 1024);
      const username = slugify(body.username, '').replace(/-/g, '_');
      const email = cleanStr(body.email, 180).toLowerCase();
      const full_name = cleanStr(body.full_name, 140);
      const role = cleanStr(body.role, 30, 'editor') === 'super_admin' ? 'super_admin' : 'editor';
      const password = String(body.password || '');
      if (!username || !isValidEmail(email) || !full_name || password.length < 8) {
        return sendJson(res, 400, { ok: false, error: 'Username, valid email, full name, and password (min 8 chars) are required.' });
      }
      const now = new Date().toISOString();
      try {
        const r = db.prepare(`
          INSERT INTO admins (username, email, full_name, role, password_hash, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 1, ?, ?)
        `).run(username, email, full_name, role, hashPassword(password), now, now);
        const id = toNum(r.lastInsertRowid);
        logAudit(db, { admin, action: 'CREATE', entityType: 'admins', entityId: id, summary: `Created admin user ${email}`, ip });
        const item = db.prepare('SELECT id, username, email, full_name, role, is_active, last_login_at, created_at FROM admins WHERE id = ?').get(id);
        return sendJson(res, 201, { ok: true, item });
      } catch (err) {
        return sendJson(res, 409, { ok: false, error: 'Username or email already exists.' });
      }
    }
  }

  const adminUserMatch = /^\/api\/admin\/admins\/(\d+)$/.exec(pathname);
  if (adminUserMatch) {
    const targetId = Number.parseInt(adminUserMatch[1], 10);
    const existing = db.prepare('SELECT * FROM admins WHERE id = ?').get(targetId);
    if (!existing) return sendJson(res, 404, { ok: false, error: 'Admin user not found.' });

    if (req.method === 'PUT') {
      const body = await readJsonBody(req, 32 * 1024);
      const full_name = cleanStr(body.full_name ?? existing.full_name, 140);
      const email = cleanStr(body.email ?? existing.email, 180).toLowerCase();
      const role = cleanStr(body.role ?? existing.role, 30) === 'super_admin' ? 'super_admin' : 'editor';
      const is_active = cleanBoolInt(body.is_active ?? existing.is_active, 1);

      if (targetId === admin.id && is_active === 0) {
        return sendJson(res, 400, { ok: false, error: 'You cannot deactivate your own active account.' });
      }
      if (!isValidEmail(email) || !full_name) {
        return sendJson(res, 400, { ok: false, error: 'Valid email and full name are required.' });
      }
      const now = new Date().toISOString();
      const newPass = body.password ? String(body.password) : '';
      if (newPass && newPass.length < 8) {
        return sendJson(res, 400, { ok: false, error: 'New password must be at least 8 characters.' });
      }

      if (newPass) {
        db.prepare('UPDATE admins SET email = ?, full_name = ?, role = ?, is_active = ?, password_hash = ?, updated_at = ? WHERE id = ?')
          .run(email, full_name, role, is_active, hashPassword(newPass), now, targetId);
      } else {
        db.prepare('UPDATE admins SET email = ?, full_name = ?, role = ?, is_active = ?, updated_at = ? WHERE id = ?')
          .run(email, full_name, role, is_active, now, targetId);
      }
      logAudit(db, { admin, action: 'UPDATE', entityType: 'admins', entityId: targetId, summary: `Updated admin ${email}`, ip });
      const item = db.prepare('SELECT id, username, email, full_name, role, is_active, last_login_at, created_at FROM admins WHERE id = ?').get(targetId);
      return sendJson(res, 200, { ok: true, item });
    }

    if (req.method === 'DELETE') {
      if (targetId === admin.id) {
        return sendJson(res, 400, { ok: false, error: 'Cannot delete the currently logged-in admin.' });
      }
      const activeCount = Number(db.prepare('SELECT COUNT(*) AS c FROM admins WHERE is_active = 1').get().c || 0);
      if (activeCount <= 1 && existing.is_active === 1) {
        return sendJson(res, 400, { ok: false, error: 'Cannot delete the last active admin account.' });
      }
      db.prepare('DELETE FROM admins WHERE id = ?').run(targetId);
      logAudit(db, { admin, action: 'DELETE', entityType: 'admins', entityId: targetId, summary: `Deleted admin ${existing.email}`, ip });
      return sendJson(res, 200, { ok: true });
    }
  }

  if (pathname === '/api/admin/sessions' && req.method === 'GET') {
    const nowIso = new Date().toISOString();
    const items = db.prepare(`
      SELECT s.token, s.admin_id, s.ip, s.user_agent, s.expires_at, s.created_at, a.email, a.full_name
      FROM sessions s
      JOIN admins a ON a.id = s.admin_id
      WHERE s.expires_at > ?
      ORDER BY s.created_at DESC
    `).all(nowIso).map((s) => ({
      ...s,
      is_current: s.token === admin.token,
      token_preview: `${s.token.slice(0, 8)}...${s.token.slice(-6)}`
    }));
    return sendJson(res, 200, { ok: true, items });
  }

  const sessionDelMatch = /^\/api\/admin\/sessions\/([a-f0-9]+)$/.exec(pathname);
  if (sessionDelMatch && req.method === 'DELETE') {
    const tok = sessionDelMatch[1];
    if (tok === admin.token) {
      return sendJson(res, 400, { ok: false, error: 'Use Logout to end your current session.' });
    }
    db.prepare('DELETE FROM sessions WHERE token = ?').run(tok);
    logAudit(db, { admin, action: 'REVOKE_SESSION', entityType: 'sessions', summary: `Revoked session ${tok.slice(0, 8)}...`, ip });
    return sendJson(res, 200, { ok: true });
  }

  // 6. Full JSON Backup & Restore
  if (pathname === '/api/admin/backup' && req.method === 'GET') {
    const settingsRows = db.prepare('SELECT key, value FROM site_settings').all();
    const settings = {};
    for (const r of settingsRows) settings[r.key] = safeJsonParse(r.value, {});

    const payload = {
      exported_at: new Date().toISOString(),
      exported_by: admin.email,
      version: '1.0',
      site_settings: settings,
      services: db.prepare('SELECT * FROM services ORDER BY sort_order ASC, id ASC').all(),
      case_studies: db.prepare('SELECT * FROM case_studies ORDER BY sort_order ASC, id ASC').all(),
      verifications: db.prepare('SELECT * FROM verifications ORDER BY sort_order ASC, id ASC').all(),
      directory_entries: db.prepare('SELECT * FROM directory_entries ORDER BY sort_order ASC, id ASC').all(),
      engagements: db.prepare('SELECT * FROM engagements ORDER BY sort_order ASC, id ASC').all(),
      skills: db.prepare('SELECT * FROM skills ORDER BY sort_order ASC, id ASC').all(),
      inquiries: db.prepare('SELECT * FROM inquiries ORDER BY id DESC').all(),
      code_snippets: db.prepare('SELECT * FROM code_snippets ORDER BY sort_order ASC, id ASC').all(),
      help_articles: db.prepare('SELECT * FROM help_articles ORDER BY sort_order ASC, id ASC').all(),
      media_files: db.prepare('SELECT * FROM media_files ORDER BY id ASC').all()
    };

    logAudit(db, { admin, action: 'BACKUP', entityType: 'system', summary: 'Exported full JSON database backup', ip });
    return sendJson(res, 200, { ok: true, backup: payload });
  }

  if (pathname === '/api/admin/restore' && req.method === 'POST') {
    const body = await readJsonBody(req, 8 * 1024 * 1024);
    const backup = body.backup && typeof body.backup === 'object' ? body.backup : body;
    if (!backup || typeof backup !== 'object' || !backup.site_settings) {
      return sendJson(res, 400, { ok: false, error: 'Invalid JNOLOGY backup JSON structure.' });
    }

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      // Restore site_settings
      const upsertSetting = db.prepare(`
        INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `);
      for (const [k, v] of Object.entries(backup.site_settings)) {
        upsertSetting.run(k, JSON.stringify(v), now);
      }

      const restoreTable = (table, rows, columns) => {
        if (!Array.isArray(rows)) return;
        db.prepare(`DELETE FROM ${table}`).run();
        const placeholders = columns.map(() => '?').join(', ');
        const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`);
        for (const r of rows) {
          stmt.run(...columns.map((c) => (r[c] !== undefined ? r[c] : (c === 'show_link' ? 1 : (c === 'created_at' || c === 'updated_at' ? now : '')))));
        }
      };

      restoreTable('services', backup.services, ['id', 'code', 'tone', 'icon', 'title', 'description', 'bullets_json', 'stack', 'is_visible', 'sort_order', 'created_at', 'updated_at']);
      restoreTable('case_studies', backup.case_studies, ['id', 'case_label', 'slug', 'category', 'badges_json', 'title', 'summary', 'problem', 'solution', 'features_json', 'stack', 'status', 'domain', 'demo_url', 'repo_url', 'show_link', 'image_url', 'image_caption', 'placeholder_icon', 'placeholder_path', 'is_visible', 'sort_order', 'created_at', 'updated_at']);
      restoreTable('verifications', backup.verifications, ['id', 'record_code', 'badge', 'tone', 'quote', 'client_name', 'organization', 'position', 'project_ref', 'record_date', 'is_visible', 'sort_order', 'created_at', 'updated_at']);
      restoreTable('directory_entries', backup.directory_entries, ['id', 'entry_key', 'display_id', 'dir_name', 'tree_tag', 'tone', 'status', 'description', 'category', 'stack', 'updated_label', 'repo_info', 'target_link', 'image_url', 'is_visible', 'sort_order', 'created_at', 'updated_at']);
      restoreTable('engagements', backup.engagements, ['id', 'code', 'badge', 'tone', 'title', 'description', 'deliverables', 'ideal_client', 'cta_label', 'service_select', 'price_tzs', 'price_usd', 'is_featured', 'is_visible', 'sort_order', 'created_at', 'updated_at']);
      restoreTable('skills', backup.skills, ['id', 'cat_code', 'tone', 'icon', 'title', 'description', 'tags_json', 'is_visible', 'sort_order', 'created_at', 'updated_at']);
      restoreTable('inquiries', backup.inquiries, ['id', 'name', 'email', 'phone', 'service', 'budget', 'currency', 'message', 'status', 'admin_notes', 'ip', 'user_agent', 'email_status', 'email_error', 'created_at', 'updated_at']);
      restoreTable('code_snippets', backup.code_snippets, ['id', 'title', 'slug', 'language', 'category', 'inject_location', 'code', 'description', 'is_active', 'is_selected', 'sort_order', 'created_at', 'updated_at']);
      restoreTable('help_articles', backup.help_articles, ['id', 'code', 'category', 'question', 'answer', 'audience', 'is_visible', 'sort_order', 'created_at', 'updated_at']);
      if (Array.isArray(backup.media_files)) {
        restoreTable('media_files', backup.media_files, ['id', 'filename', 'original_name', 'mime_type', 'size_bytes', 'url', 'alt_text', 'uploaded_by', 'data_base64', 'created_at']);
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      return sendJson(res, 400, { ok: false, error: `Restore failed: ${err.message}` });
    }

    logAudit(db, { admin, action: 'RESTORE', entityType: 'system', summary: 'Restored site content from JSON backup', ip });
    scheduleSnapshotSync(db);
    return sendJson(res, 200, { ok: true, message: 'Backup restored successfully.' });
  }

  // 6c. Permanent Cloud Lock (GitHub jnology-data branch persistence)
  if (pathname === '/api/admin/cloud/status' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, ...getSafeCloudStatus(db) });
  }

  if (pathname === '/api/admin/cloud/config' && req.method === 'PUT') {
    const body = await readJsonBody(req, 32 * 1024);
    const nextStatus = saveCloudConfig(db, body);
    let message = 'Cloud lock configuration updated.';
    if (nextStatus.configured) {
      const syncRes = await syncAllToCloud(db);
      message = `Permanent Cloud Lock active! Synced ${syncRes.media_synced} image(s) and snapshot to ${nextStatus.repo}@${nextStatus.branch}.`;
    }
    logAudit(db, { admin, action: 'UPDATE', entityType: 'cloud_sync', summary: message, ip });
    return sendJson(res, 200, { ok: true, ...getSafeCloudStatus(db), message });
  }

  if (pathname === '/api/admin/cloud/sync' && req.method === 'POST') {
    const syncRes = await syncAllToCloud(db);
    const st = getSafeCloudStatus(db);
    const message = `Synced ${syncRes.media_synced} image(s) + portfolio snapshot permanently to ${st.repo}@${st.branch}.`;
    logAudit(db, { admin, action: 'SYNC', entityType: 'cloud_sync', summary: message, ip });
    return sendJson(res, 200, { ok: true, ...st, ...syncRes, message });
  }

  // 6b. Admin Inquiry Email Configuration, Test & Resend
  if (pathname === '/api/admin/email/config' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, ...getSafeEmailStatus(db) });
  }

  if (pathname === '/api/admin/email/config' && req.method === 'PUT') {
    const body = await readJsonBody(req, 64 * 1024);
    const updated = saveEmailConfig(db, body);
    logAudit(db, {
      admin,
      action: 'UPDATE',
      entityType: 'email_config',
      summary: `Updated inquiry email notifications (${updated.recipient_email} via ${updated.active_transport})`,
      ip
    });
    return sendJson(res, 200, { ok: true, ...updated, message: `Email notification settings saved (${updated.recipient_email}).` });
  }

  if (pathname === '/api/admin/email/test' && req.method === 'POST') {
    const testInquiry = {
      id: 0,
      name: admin.full_name || 'JNOLOGY Admin Test',
      email: 'test-client@jnology.tz',
      phone: '0673374041',
      service: 'System Designer & Architecture',
      budget: 'TZS 1,500,000',
      currency: 'TZS',
      message: 'This is a live test notification sent from JNOLOGY Admin Console to confirm inquiry emails are delivered to your inbox.',
      created_at: new Date().toISOString()
    };
    const result = await sendInquiryEmail(db, testInquiry, req, { allowLocalExternal: true });
    logAudit(db, {
      admin,
      action: 'EMAIL_TEST',
      entityType: 'email_config',
      summary: result.sent
        ? `Sent test inquiry email to ${result.recipient} via ${result.provider}`
        : `Test inquiry email failed (${result.provider}): ${result.error}`,
      ip
    });
    if (!result.sent) {
      return sendJson(res, 400, {
        ok: false,
        provider: result.provider,
        recipient: result.recipient,
        error: result.error || 'Could not deliver test email.'
      });
    }
    return sendJson(res, 200, {
      ok: true,
      sent: true,
      provider: result.provider,
      recipient: result.recipient,
      message: `Test email sent to ${result.recipient} via ${result.provider}! Check your inbox (and Spam/Promotions if using Gmail).`
    });
  }

  const resendMatch = /^\/api\/admin\/inquiries\/(\d+)\/resend-email$/.exec(pathname);
  if (resendMatch && req.method === 'POST') {
    const id = Number.parseInt(resendMatch[1], 10);
    const existing = db.prepare('SELECT * FROM inquiries WHERE id = ?').get(id);
    if (!existing) {
      return sendJson(res, 404, { ok: false, error: 'Inquiry record not found.' });
    }
    const result = await sendInquiryEmail(db, existing, req, { allowLocalExternal: true });
    const emailStatus = result.sent ? 'sent' : 'failed';
    const emailError = result.sent ? '' : cleanStr(result.error || '', 400);
    db.prepare('UPDATE inquiries SET email_status = ?, email_error = ?, updated_at = ? WHERE id = ?')
      .run(emailStatus, emailError, new Date().toISOString(), id);

    logAudit(db, {
      admin,
      action: 'RESEND_EMAIL',
      entityType: 'inquiries',
      entityId: id,
      summary: result.sent
        ? `Resent inquiry #${id} to ${result.recipient} via ${result.provider}`
        : `Resend inquiry #${id} failed (${result.provider}): ${result.error}`,
      ip
    });
    if (!result.sent) {
      return sendJson(res, 400, {
        ok: false,
        provider: result.provider,
        error: result.error || 'Failed to send inquiry email.'
      });
    }
    return sendJson(res, 200, {
      ok: true,
      sent: true,
      provider: result.provider,
      recipient: result.recipient,
      message: `Inquiry #${id} emailed to ${result.recipient} via ${result.provider}.`
    });
  }

  // 7. Generic CRUD + Bulk Operations + Export Selected Code for the 9 Collections
  const colActionMatch = /^\/api\/admin\/([a-z_]+)(?:\/(bulk-delete|bulk-update|export-code|\d+))?$/.exec(pathname);
  if (colActionMatch) {
    const colName = colActionMatch[1];
    const sub = colActionMatch[2];
    const cfg = COLLECTIONS[colName];
    if (!cfg) {
      return sendJson(res, 404, { ok: false, error: 'Unknown resource collection.' });
    }

    // List
    if (!sub && req.method === 'GET') {
      const q = cleanStr(urlObj.searchParams.get('q'), 120).toLowerCase();
      const statusFilter = cleanStr(urlObj.searchParams.get('status'), 40).toLowerCase();
      const catFilter = cleanStr(urlObj.searchParams.get('category'), 60).toLowerCase();

      let rows = db.prepare(`SELECT * FROM ${cfg.table} ORDER BY ${cfg.orderBy}`).all();
      if (statusFilter) {
        rows = rows.filter((r) => String(r.status || '').toLowerCase() === statusFilter);
      }
      if (catFilter) {
        rows = rows.filter((r) => String(r.category || '').toLowerCase() === catFilter);
      }
      if (q) {
        rows = rows.filter((r) =>
          cfg.searchCols.some((col) => String(r[col] || '').toLowerCase().includes(q))
        );
      }
      return sendJson(res, 200, { ok: true, items: rows.map(cfg.hydrate) });
    }

    // Create
    if (!sub && req.method === 'POST') {
      const body = await readJsonBody(req, 512 * 1024);
      const record = cfg.buildRecord(body, null);
      const now = new Date().toISOString();
      try {
        const newId = insertRow(db, cfg.table, record, now);
        const created = db.prepare(`SELECT * FROM ${cfg.table} WHERE id = ?`).get(newId);
        logAudit(db, {
          admin,
          action: 'CREATE',
          entityType: colName,
          entityId: newId,
          summary: `Created ${colName} #${newId} (${record.title || record.dir_name || record.name || record.question || record.client_name || ''})`,
          ip
        });
        if (colName !== 'inquiries') scheduleSnapshotSync(db);
        return sendJson(res, 201, { ok: true, item: cfg.hydrate(created) });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // Bulk Delete
    if (sub === 'bulk-delete' && req.method === 'POST') {
      const body = await readJsonBody(req, 128 * 1024);
      const ids = cleanIdsList(body.ids);
      if (ids.length === 0) {
        return sendJson(res, 400, { ok: false, error: 'Select at least one record.' });
      }
      const placeholders = ids.map(() => '?').join(',');
      const r = db.prepare(`DELETE FROM ${cfg.table} WHERE id IN (${placeholders})`).run(...ids);
      const deleted = toNum(r.changes);
      logAudit(db, {
        admin,
        action: 'BULK_DELETE',
        entityType: colName,
        entityId: ids.join(','),
        summary: `Bulk deleted ${deleted} record(s) from ${colName}`,
        ip
      });
      if (colName !== 'inquiries') scheduleSnapshotSync(db);
      return sendJson(res, 200, { ok: true, deleted });
    }

    // Bulk Update
    if (sub === 'bulk-update' && req.method === 'POST') {
      const body = await readJsonBody(req, 128 * 1024);
      const ids = cleanIdsList(body.ids);
      const patch = body.patch && typeof body.patch === 'object' ? body.patch : {};
      if (ids.length === 0) {
        return sendJson(res, 400, { ok: false, error: 'Select at least one record.' });
      }

      const updates = {};
      for (const field of cfg.bulkPatchFields) {
        if (patch[field] === undefined) continue;
        if (field === 'is_visible' || field === 'is_active' || field === 'is_selected' || field === 'is_featured') {
          updates[field] = cleanBoolInt(patch[field], 1);
        } else if (field === 'status' && colName === 'inquiries') {
          updates[field] = cleanInquiryStatus(patch[field], 'read');
        } else if (field === 'inject_location' && colName === 'code_snippets') {
          updates[field] = cleanInjectLocation(patch[field], 'none');
        } else if (field === 'audience' && colName === 'help_articles') {
          updates[field] = cleanAudience(patch[field], 'both');
        } else if (field === 'category') {
          updates[field] = cleanStr(patch[field], 60).toLowerCase();
        }
      }

      const keys = Object.keys(updates);
      if (keys.length === 0) {
        return sendJson(res, 400, { ok: false, error: 'No valid bulk update fields provided.' });
      }

      const now = new Date().toISOString();
      const setClause = [...keys.map((k) => `${k} = ?`), 'updated_at = ?'].join(', ');
      const placeholders = ids.map(() => '?').join(',');
      const vals = [...keys.map((k) => updates[k]), now, ...ids];
      const r = db.prepare(`UPDATE ${cfg.table} SET ${setClause} WHERE id IN (${placeholders})`).run(...vals);

      logAudit(db, {
        admin,
        action: 'BULK_UPDATE',
        entityType: colName,
        entityId: ids.join(','),
        summary: `Bulk updated ${toNum(r.changes)} record(s) in ${colName}: ${JSON.stringify(updates)}`,
        ip
      });

      if (colName !== 'inquiries') scheduleSnapshotSync(db);
      return sendJson(res, 200, { ok: true, updated: toNum(r.changes) });
    }

    // Export Selected Code (JSON / HTML / SQL)
    if (sub === 'export-code' && req.method === 'POST') {
      const body = await readJsonBody(req, 128 * 1024);
      const ids = cleanIdsList(body.ids);
      const format = cleanStr(body.format, 20, 'json').toLowerCase();

      let rows;
      if (ids.length > 0) {
        const placeholders = ids.map(() => '?').join(',');
        rows = db.prepare(`SELECT * FROM ${cfg.table} WHERE id IN (${placeholders}) ORDER BY ${cfg.orderBy}`).all(...ids);
      } else {
        rows = db.prepare(`SELECT * FROM ${cfg.table} ORDER BY ${cfg.orderBy}`).all();
      }

      const hydrated = rows.map(cfg.hydrate);
      let code = '';
      if (format === 'html') {
        code = formatRowsAsHtml(colName, hydrated);
      } else if (format === 'sql') {
        code = formatRowsAsSql(cfg.table, rows);
      } else {
        code = JSON.stringify(hydrated, null, 2);
      }

      return sendJson(res, 200, {
        ok: true,
        collection: colName,
        format,
        count: rows.length,
        code
      });
    }

    // Single record Update / Delete
    if (/^\d+$/.test(String(sub || ''))) {
      const id = Number.parseInt(sub, 10);
      const existing = db.prepare(`SELECT * FROM ${cfg.table} WHERE id = ?`).get(id);
      if (!existing) {
        return sendJson(res, 404, { ok: false, error: 'Record not found.' });
      }

      if (req.method === 'PUT') {
        const body = await readJsonBody(req, 512 * 1024);
        const record = cfg.buildRecord(body, existing);
        const now = new Date().toISOString();
        updateRow(db, cfg.table, id, record, now);
        const updated = db.prepare(`SELECT * FROM ${cfg.table} WHERE id = ?`).get(id);
        logAudit(db, {
          admin,
          action: 'UPDATE',
          entityType: colName,
          entityId: id,
          summary: `Updated ${colName} #${id} (${record.title || record.dir_name || record.name || record.question || record.client_name || ''})`,
          ip
        });
        if (colName !== 'inquiries') scheduleSnapshotSync(db);
        return sendJson(res, 200, { ok: true, item: cfg.hydrate(updated) });
      }

      if (req.method === 'DELETE') {
        db.prepare(`DELETE FROM ${cfg.table} WHERE id = ?`).run(id);
        logAudit(db, {
          admin,
          action: 'DELETE',
          entityType: colName,
          entityId: id,
          summary: `Deleted ${colName} #${id}`,
          ip
        });
        if (colName !== 'inquiries') scheduleSnapshotSync(db);
        return sendJson(res, 200, { ok: true });
      }
    }
  }

  return false;
}

module.exports = { handleAdminRoutes };
