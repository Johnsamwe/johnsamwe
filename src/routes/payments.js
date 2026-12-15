const crypto = require('node:crypto');
const { toNum } = require('../db');
const { getSessionAdmin, getClientIp } = require('../auth');
const { readJsonBody, cleanStr, cleanInt, isValidEmail } = require('../validators');
const { recordTraffic, logAudit } = require('../telemetry');

const SNIPPE_BASE_URL = 'https://api.snippe.sh';
const DEFAULT_PUBLIC_BASE_URL = 'https://jnology-platform.onrender.com';

const PROVIDERS = [
  { id: 'mixx_by_yas', label: 'Mixx by Yas (Tigo)', image: 'assets/image/yas.jpg', prefixes: ['065', '067', '071'] },
  { id: 'airtel_money', label: 'Airtel Money', image: 'assets/image/airtel.jpg', prefixes: ['068', '069', '078'] },
  { id: 'halopesa', label: 'Halopesa (Halotel)', image: 'assets/image/halotel.jpg', prefixes: ['062'] },
  { id: 'mpesa', label: 'M-Pesa (Vodacom)', image: 'assets/image/vodacom.jpg', prefixes: ['074', '075', '076'] }
];

const PROVIDER_SET = new Set(PROVIDERS.map((p) => p.id));

/**
 * Clean accidental quotes, Bearer prefix, KEY= prefix, or whitespace from pasted API keys/secrets.
 */
function sanitizeSnippeKey(raw) {
  let k = String(raw || '').trim();
  if (/^(SNIPPE_API_KEY|SNIPPE_WEBHOOK_SECRET)\s*=/i.test(k)) {
    k = k.replace(/^(SNIPPE_API_KEY|SNIPPE_WEBHOOK_SECRET)\s*=/i, '').trim();
  }
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) {
    k = k.slice(1, -1).trim();
  }
  if (/^Bearer\s+/i.test(k)) {
    k = k.replace(/^Bearer\s+/i, '').trim();
  }
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) {
    k = k.slice(1, -1).trim();
  }
  return k.replace(/[\r\n\s]+/g, '');
}

function getSnippeKeyInfo(db) {
  try {
    const row = db.prepare("SELECT value FROM server_secrets WHERE key = 'SNIPPE_API_KEY'").get();
    if (row && row.value) {
      const cleanedDb = sanitizeSnippeKey(row.value);
      if (cleanedDb) return { key: cleanedDb, source: 'admin_db' };
    }
  } catch {
    // Ignore if table not ready
  }
  const cleanedEnv = sanitizeSnippeKey(process.env.SNIPPE_API_KEY || '');
  return { key: cleanedEnv, source: cleanedEnv ? 'env' : 'none' };
}

function getWebhookSecretInfo(db) {
  try {
    const row = db.prepare("SELECT value FROM server_secrets WHERE key = 'SNIPPE_WEBHOOK_SECRET'").get();
    if (row && row.value) {
      const cleanedDb = sanitizeSnippeKey(row.value);
      if (cleanedDb) return { secret: cleanedDb, source: 'admin_db' };
    }
  } catch {
    // Ignore if table not ready
  }
  const cleanedEnv = sanitizeSnippeKey(process.env.SNIPPE_WEBHOOK_SECRET || '');
  return { secret: cleanedEnv, source: cleanedEnv ? 'env' : 'none' };
}

function maskKey(key) {
  if (!key) return '';
  if (key.length <= 12) return '****';
  return `${key.slice(0, 8)}...${key.slice(-6)}`;
}

/**
 * Always resolve a valid HTTPS webhook URL required by Snippe POST /v1/payments.
 */
function resolveWebhookUrl(req) {
  const envBase = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (/^https:\/\/[^/]+/i.test(envBase)) {
    return `${envBase}/api/public/payments/webhook`;
  }
  const fwdProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const host = String(req?.headers?.host || '').trim();
  if (fwdProto === 'https' && host && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
    return `https://${host}/api/public/payments/webhook`;
  }
  return `${DEFAULT_PUBLIC_BASE_URL}/api/public/payments/webhook`;
}

function readRawBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      size += chunk.length;
      if (size > maxBytes) {
        aborted = true;
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

function verifySnippeWebhookSignature(rawBody, timestampHeader, signatureHeader, secret) {
  if (!signatureHeader || !timestampHeader || !secret) return false;
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > 300) return false;

  const signedContent = `${timestampHeader}.${rawBody}`;
  const computedHex = crypto.createHmac('sha256', secret).update(signedContent, 'utf8').digest('hex');

  try {
    const a = Buffer.from(computedHex, 'hex');
    const b = Buffer.from(String(signatureHeader).trim(), 'hex');
    if (a.length === 0 || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Normalize Tanzanian mobile number to 255XXXXXXXXX (12 digits).
 */
function normalizeTzPhone(input) {
  let digits = String(input || '').replace(/[^\d]/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    digits = `255${digits.slice(1)}`;
  } else if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('7'))) {
    digits = `255${digits}`;
  }
  if (!/^255[67]\d{8}$/.test(digits)) {
    return null;
  }
  return digits;
}

function splitName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstname: 'JNOLOGY', lastname: 'Client' };
  if (parts.length === 1) return { firstname: parts[0], lastname: 'Client' };
  return { firstname: parts[0], lastname: parts.slice(1).join(' ') };
}

async function snippeFetch(dbOrKey, endpoint, options = {}) {
  const apiKey = typeof dbOrKey === 'string' ? sanitizeSnippeKey(dbOrKey) : getSnippeKeyInfo(dbOrKey).key;
  if (!apiKey) {
    const err = new Error('Snippe payment gateway is not configured on this server (missing SNIPPE_API_KEY).');
    err.statusCode = 503;
    throw err;
  }

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {})
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const resp = await fetch(`${SNIPPE_BASE_URL}${endpoint}`, {
      method: options.method || 'GET',
      headers,
      body: options.body,
      signal: controller.signal
    });
    const text = await resp.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { message: text };
    }
    return { ok: resp.ok, status: resp.status, json };
  } catch (err) {
    if (err.name === 'AbortError') {
      const tErr = new Error('Snippe gateway timed out. Please try again.');
      tErr.statusCode = 504;
      throw tErr;
    }
    const nErr = new Error(`Could not reach Snippe payment gateway: ${err.message}`);
    nErr.statusCode = 502;
    throw nErr;
  } finally {
    clearTimeout(timeout);
  }
}

function formatTzs(amount) {
  return `TZS ${Number(amount || 0).toLocaleString('en-US')}`;
}

async function handlePaymentRoutes(req, res, pathname, { db, sendJson }) {
  // 1. Public Payment Config (safe metadata only - never exposes secret key)
  if (req.method === 'GET' && pathname === '/api/public/payments/config') {
    const { key } = getSnippeKeyInfo(db);
    return sendJson(res, 200, {
      ok: true,
      enabled: Boolean(key),
      currency: 'TZS',
      min_amount: 500,
      max_amount: 50000000,
      support_phone: '0673374041',
      providers: PROVIDERS
    });
  }

  // 2. Initiate Instant Mobile Money USSD Push
  if (req.method === 'POST' && pathname === '/api/public/payments/initiate') {
    const body = await readJsonBody(req, 64 * 1024);
    const amount = cleanInt(body.amount, 0, 0, 50000000);
    const phone = normalizeTzPhone(body.phone);
    const provider = cleanStr(body.provider, 40, 'mixx_by_yas').toLowerCase();
    const purpose = cleanStr(body.purpose, 140, 'Advance / Support Payment');
    const customerName = cleanStr(body.name, 120, 'JNOLOGY Client');
    const customerEmail = cleanStr(body.email, 160, 'jnology3@gmail.com');
    const serviceContext = cleanStr(body.service, 140, '');

    if (amount < 500) {
      return sendJson(res, 400, { ok: false, error: 'Minimum mobile money payment is TZS 500.' });
    }
    if (!phone) {
      return sendJson(res, 400, {
        ok: false,
        error: 'Enter a valid Tanzanian mobile number (e.g. 0673374041, 0754XXXXXX, or +2557XXXXXXXX).'
      });
    }
    if (!PROVIDER_SET.has(provider)) {
      return sendJson(res, 400, { ok: false, error: 'Please select Mixx by Yas, Airtel Money, Halopesa, or M-Pesa.' });
    }
    if (!isValidEmail(customerEmail)) {
      return sendJson(res, 400, { ok: false, error: 'Please provide a valid email address for your payment receipt.' });
    }

    const idempotencyKey = `jnl-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const { firstname, lastname } = splitName(customerName);
    const webhookUrl = resolveWebhookUrl(req);

    const payload = {
      payment_type: 'mobile',
      details: {
        amount,
        currency: 'TZS'
      },
      phone_number: phone,
      customer: {
        firstname,
        lastname,
        email: customerEmail
      },
      webhook_url: webhookUrl,
      metadata: {
        purpose,
        provider_selected: provider,
        service_context: serviceContext,
        source: 'jnology-portfolio'
      }
    };

    const result = await snippeFetch(db, '/v1/payments', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(payload)
    });

    if (!result.ok || result.json?.status === 'error') {
      const msg = result.json?.message || result.json?.error || `Snippe rejected the payment request (${result.status}).`;
      return sendJson(res, result.status >= 400 && result.status < 500 ? 400 : 502, {
        ok: false,
        error: msg
      });
    }

    const d = result.json?.data || result.json || {};
    const reference = cleanStr(d.reference || d.id || idempotencyKey, 120);
    const status = cleanStr(d.status || 'pending', 40).toLowerCase();
    const livemode = d.livemode ? 1 : 0;
    const now = new Date().toISOString();

    const ins = db.prepare(`
      INSERT INTO payments (
        reference, idempotency_key, provider, purpose, amount, currency,
        phone, customer_name, customer_email, status, failure_reason, livemode, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'TZS', ?, ?, ?, ?, '', ?, ?, ?)
    `).run(reference, idempotencyKey, provider, purpose, amount, phone, customerName, customerEmail, status, livemode, now, now);

    const id = toNum(ins.lastInsertRowid);
    recordTraffic(db, req, { eventType: 'payment_init', path: '/api/public/payments/initiate', target: `${provider}:${amount}`, statusCode: 201 });

    return sendJson(res, 201, {
      ok: true,
      id,
      reference,
      status,
      amount,
      currency: 'TZS',
      display_amount: formatTzs(amount),
      provider,
      phone,
      livemode: Boolean(livemode),
      message: `USSD payment prompt sent to +${phone}. Enter your Mobile Money PIN on your phone to approve ${formatTzs(amount)}.`
    });
  }

  // 3. Check Payment Status via Snippe API
  const statusMatch = /^\/api\/public\/payments\/([A-Za-z0-9_-]+)\/status$/.exec(pathname);
  if (req.method === 'GET' && statusMatch) {
    const reference = statusMatch[1];
    const result = await snippeFetch(db, `/v1/payments/${encodeURIComponent(reference)}`, { method: 'GET' });
    if (!result.ok) {
      const msg = result.json?.message || `Could not check payment status (${result.status}).`;
      return sendJson(res, result.status === 404 ? 404 : 502, { ok: false, error: msg });
    }

    const d = result.json?.data || result.json || {};
    const status = cleanStr(d.status || 'pending', 40).toLowerCase();
    const failureReason = cleanStr(d.failure_reason || '', 500);
    const provider = cleanStr(d.channel?.provider || '', 60);
    const amountVal = d.amount?.value ?? d.amount ?? 0;
    const amountDisplay = d.amount?.display || formatTzs(amountVal);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE payments
      SET status = ?, failure_reason = ?, provider = CASE WHEN ? != '' THEN ? ELSE provider END, updated_at = ?
      WHERE reference = ?
    `).run(status, failureReason, provider, provider, now, reference);

    return sendJson(res, 200, {
      ok: true,
      reference: d.reference || reference,
      status,
      failure_reason: failureReason,
      amount: Number(amountVal) || 0,
      display_amount: amountDisplay,
      provider,
      completed_at: d.completed_at || '',
      created_at: d.created_at || '',
      livemode: Boolean(d.livemode)
    });
  }

  // 4. Re-trigger USSD Push Prompt
  const pushMatch = /^\/api\/public\/payments\/([A-Za-z0-9_-]+)\/push$/.exec(pathname);
  if (req.method === 'POST' && pushMatch) {
    const reference = pushMatch[1];
    const result = await snippeFetch(db, `/v1/payments/${encodeURIComponent(reference)}/push`, { method: 'POST', body: '{}' });
    if (!result.ok) {
      const msg = result.json?.message || `Could not re-send USSD prompt (${result.status}).`;
      return sendJson(res, result.status >= 400 && result.status < 500 ? 400 : 502, { ok: false, error: msg });
    }
    return sendJson(res, 200, {
      ok: true,
      reference,
      message: 'USSD prompt re-sent to your phone. Please check your screen and enter your PIN.'
    });
  }

  // 5. Snippe Webhook Receiver with HMAC-SHA256 Verification
  if (req.method === 'POST' && pathname === '/api/public/payments/webhook') {
    const rawBody = await readRawBody(req, 256 * 1024);
    const { secret } = getWebhookSecretInfo(db);
    if (secret) {
      const sig = req.headers['x-webhook-signature'];
      const ts = req.headers['x-webhook-timestamp'];
      if (!verifySnippeWebhookSignature(rawBody, ts, sig, secret)) {
        return sendJson(res, 401, { ok: false, error: 'Invalid webhook signature' });
      }
    }

    let parsed = {};
    try {
      parsed = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Invalid webhook JSON' });
    }

    const d = parsed.data || parsed;
    const reference = cleanStr(d.reference || '', 120);
    const status = cleanStr(d.status || '', 40).toLowerCase();
    const failureReason = cleanStr(d.failure_reason || '', 500);
    if (reference && status) {
      db.prepare('UPDATE payments SET status = ?, failure_reason = ?, updated_at = ? WHERE reference = ?')
        .run(status, failureReason, new Date().toISOString(), reference);
    }
    return sendJson(res, 200, { ok: true, received: true });
  }

  // 6. Admin Snippe Health Check (masked key only)
  if (req.method === 'GET' && pathname === '/api/admin/payments/snippe-health') {
    const admin = getSessionAdmin(db, req);
    if (!admin) return sendJson(res, 401, { ok: false, error: 'Authentication required.' });

    const { key, source } = getSnippeKeyInfo(db);
    const { secret: whSecret, source: whSource } = getWebhookSecretInfo(db);
    const webhookUrl = resolveWebhookUrl(req);

    if (!key) {
      return sendJson(res, 200, {
        ok: true,
        configured: false,
        connected: false,
        source,
        masked_key: '',
        key_length: 0,
        starts_with_snp: false,
        webhook_url: webhookUrl,
        webhook_secret_configured: Boolean(whSecret),
        webhook_secret_source: whSource,
        livemode: false,
        available_balance: '',
        total_snippe_payments: 0,
        error: 'SNIPPE_API_KEY is not set in environment or Admin DB.'
      });
    }

    try {
      const [check, bal] = await Promise.all([
        snippeFetch(key, '/v1/payments?limit=1', { method: 'GET' }),
        snippeFetch(key, '/v1/payments/balance', { method: 'GET' })
      ]);
      const items = check.json?.data?.items || [];
      const total = Number(check.json?.data?.total || 0);
      const livemode = items[0] ? Boolean(items[0].livemode) : true;
      const availableBalance = bal.ok ? (bal.json?.data?.available?.display || 'TSh 0') : '';
      const errorMsg = !check.ok ? (check.json?.message || check.json?.error || `Snippe returned HTTP ${check.status}`) : '';

      logAudit(db, {
        admin,
        action: 'HEALTH_CHECK',
        entityType: 'payments',
        summary: `Verified Snippe API connectivity (HTTP ${check.status}, source=${source})`,
        ip: getClientIp(req)
      });

      return sendJson(res, 200, {
        ok: true,
        configured: true,
        connected: check.ok,
        status_code: check.status,
        source,
        masked_key: maskKey(key),
        key_length: key.length,
        starts_with_snp: key.startsWith('snp_'),
        webhook_url: webhookUrl,
        webhook_secret_configured: Boolean(whSecret),
        webhook_secret_source: whSource,
        livemode,
        available_balance: availableBalance,
        total_snippe_payments: total,
        error: errorMsg
      });
    } catch (err) {
      return sendJson(res, 200, {
        ok: true,
        configured: true,
        connected: false,
        source,
        masked_key: maskKey(key),
        key_length: key.length,
        starts_with_snp: key.startsWith('snp_'),
        webhook_url: webhookUrl,
        webhook_secret_configured: Boolean(whSecret),
        webhook_secret_source: whSource,
        error: err.message
      });
    }
  }

  // 7. Admin: Update & Verify Snippe API Key + Optional Webhook Secret securely in server_secrets
  if (req.method === 'PUT' && pathname === '/api/admin/payments/snippe-key') {
    const admin = getSessionAdmin(db, req);
    if (!admin) return sendJson(res, 401, { ok: false, error: 'Authentication required.' });

    const body = await readJsonBody(req, 32 * 1024);
    const cleaned = body.api_key ? sanitizeSnippeKey(body.api_key) : '';
    const cleanedWh = body.webhook_secret ? sanitizeSnippeKey(body.webhook_secret) : '';

    if (!cleaned && !cleanedWh) {
      return sendJson(res, 400, { ok: false, error: 'Provide an API key (snp_...) or webhook secret (whsec_...).' });
    }

    const now = new Date().toISOString();
    let balanceDisplay = '';

    if (cleaned) {
      if (!cleaned.startsWith('snp_') || cleaned.length < 24) {
        return sendJson(res, 400, { ok: false, error: 'Invalid format. Snippe API key must start with "snp_".' });
      }
      const verify = await snippeFetch(cleaned, '/v1/payments/balance', { method: 'GET' });
      if (!verify.ok) {
        return sendJson(res, 400, {
          ok: false,
          error: verify.json?.message || `Snippe rejected this key (HTTP ${verify.status}).`
        });
      }
      balanceDisplay = verify.json?.data?.available?.display || 'TSh 0';
      db.prepare(`
        INSERT INTO server_secrets (key, value, updated_at) VALUES ('SNIPPE_API_KEY', ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `).run(cleaned, now);
    }

    if (cleanedWh) {
      if (!cleanedWh.startsWith('whsec_') || cleanedWh.length < 20) {
        return sendJson(res, 400, { ok: false, error: 'Invalid format. Webhook secret must start with "whsec_".' });
      }
      db.prepare(`
        INSERT INTO server_secrets (key, value, updated_at) VALUES ('SNIPPE_WEBHOOK_SECRET', ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `).run(cleanedWh, now);
    }

    logAudit(db, {
      admin,
      action: 'UPDATE_SECRET',
      entityType: 'payments',
      summary: `Updated Snippe credentials (${cleaned ? 'API key ' + maskKey(cleaned) : ''}${cleaned && cleanedWh ? ', ' : ''}${cleanedWh ? 'Webhook secret' : ''})`,
      ip: getClientIp(req)
    });

    return sendJson(res, 200, {
      ok: true,
      masked_key: cleaned ? maskKey(cleaned) : undefined,
      available_balance: balanceDisplay || undefined,
      message: 'Snippe credentials verified and saved securely.'
    });
  }

  return false;
}

module.exports = { handlePaymentRoutes, sanitizeSnippeKey, resolveWebhookUrl, verifySnippeWebhookSignature };
