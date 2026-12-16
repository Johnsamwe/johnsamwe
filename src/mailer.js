const net = require('node:net');
const tls = require('node:tls');
const crypto = require('node:crypto');
const { cleanStr, isValidEmail } = require('./validators');

const DEFAULT_PUBLIC_BASE_URL = 'https://jnology-platform.onrender.com';
const ALLOWED_PROVIDERS = new Set(['auto', 'smtp', 'resend', 'brevo', 'web3forms', 'webhook', 'form_endpoint', 'formsubmit']);

function cleanSecret(raw, { stripSpaces = false } = {}) {
  let s = String(raw || '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return stripSpaces ? s.replace(/\s+/g, '') : s;
}

function getSecret(db, key, opts) {
  try {
    const row = db.prepare('SELECT value FROM server_secrets WHERE key = ?').get(key);
    if (row && row.value) {
      const cleanedDb = cleanSecret(row.value, opts);
      if (cleanedDb) return { value: cleanedDb, source: 'admin_db' };
    }
  } catch {
    // Ignore if server_secrets unavailable
  }
  const cleanedEnv = cleanSecret(process.env[key] || '', opts);
  return { value: cleanedEnv, source: cleanedEnv ? 'env' : 'none' };
}

function getContactSettings(db) {
  try {
    const row = db.prepare("SELECT value FROM site_settings WHERE key = 'contact'").get();
    if (row && row.value) return JSON.parse(row.value);
  } catch {
    // Ignore parse error
  }
  return {};
}

function maskSecret(val) {
  if (!val) return '';
  if (val.length <= 8) return '********';
  return `${val.slice(0, 4)}...${val.slice(-4)}`;
}

function getEmailConfig(db) {
  const contact = getContactSettings(db);
  const envTo = getSecret(db, 'EMAIL_TO');
  const contactEmail = isValidEmail(String(contact.email || '').trim()) ? String(contact.email).trim() : '';
  const recipient_email = isValidEmail(envTo.value) ? envTo.value : (contactEmail || 'jnology3@gmail.com');

  const providerSecret = getSecret(db, 'EMAIL_PROVIDER');
  const rawProvider = String(providerSecret.value || 'auto').toLowerCase();
  const provider = ALLOWED_PROVIDERS.has(rawProvider) ? rawProvider : 'auto';

  const smtpHost = getSecret(db, 'SMTP_HOST').value || 'smtp.gmail.com';
  const smtpPortRaw = Number.parseInt(getSecret(db, 'SMTP_PORT').value || '465', 10);
  const smtpPort = Number.isFinite(smtpPortRaw) && smtpPortRaw > 0 && smtpPortRaw <= 65535 ? smtpPortRaw : 465;
  const smtpUser = getSecret(db, 'SMTP_USER').value || '';
  const smtpPass = getSecret(db, 'SMTP_PASS', { stripSpaces: true }).value || '';
  const smtpFrom = getSecret(db, 'SMTP_FROM').value || smtpUser || recipient_email;

  const resendApiKey = getSecret(db, 'RESEND_API_KEY', { stripSpaces: true }).value || '';
  const brevoApiKey = getSecret(db, 'BREVO_API_KEY', { stripSpaces: true }).value || '';
  const web3formsKey = getSecret(db, 'WEB3FORMS_ACCESS_KEY', { stripSpaces: true }).value || '';
  const emailWebhookUrl = getSecret(db, 'EMAIL_WEBHOOK_URL').value || '';
  const formEndpoint = cleanStr(contact.form_endpoint || '', 400);

  return {
    recipient_email,
    recipient_source: envTo.value ? envTo.source : (contactEmail ? 'site_settings' : 'default'),
    provider,
    smtp_host: smtpHost,
    smtp_port: smtpPort,
    smtp_user: smtpUser,
    smtp_pass: smtpPass,
    smtp_from: smtpFrom,
    resend_api_key: resendApiKey,
    brevo_api_key: brevoApiKey,
    web3forms_access_key: web3formsKey,
    email_webhook_url: emailWebhookUrl,
    form_endpoint: formEndpoint
  };
}

function getCandidateTransports(cfg) {
  if (cfg.provider !== 'auto') return [cfg.provider];
  const candidates = [];
  if (cfg.email_webhook_url) candidates.push('webhook');
  if (cfg.resend_api_key) candidates.push('resend');
  if (cfg.brevo_api_key) candidates.push('brevo');
  if (cfg.web3forms_access_key) candidates.push('web3forms');
  if (cfg.form_endpoint) candidates.push('form_endpoint');
  if (cfg.smtp_host && cfg.smtp_user && cfg.smtp_pass) candidates.push('smtp');
  else if (cfg.smtp_host && (cfg.smtp_host === '127.0.0.1' || cfg.smtp_host === 'localhost') && cfg.smtp_port !== 465 && cfg.smtp_port !== 587) {
    candidates.push('smtp');
  }
  if (!candidates.length) candidates.push('formsubmit');
  return candidates;
}

function resolveTransport(cfg) {
  return getCandidateTransports(cfg)[0];
}

function getSafeEmailStatus(db) {
  const cfg = getEmailConfig(db);
  const active_transport = resolveTransport(cfg);
  return {
    recipient_email: cfg.recipient_email,
    recipient_source: cfg.recipient_source,
    provider: cfg.provider,
    active_transport,
    smtp_configured: Boolean(cfg.smtp_host && cfg.smtp_user && cfg.smtp_pass),
    smtp_host: cfg.smtp_host,
    smtp_port: cfg.smtp_port,
    smtp_user: cfg.smtp_user,
    smtp_from: cfg.smtp_from,
    smtp_pass_set: Boolean(cfg.smtp_pass),
    smtp_pass_masked: maskSecret(cfg.smtp_pass),
    resend_configured: Boolean(cfg.resend_api_key),
    brevo_configured: Boolean(cfg.brevo_api_key),
    web3forms_configured: Boolean(cfg.web3forms_access_key),
    webhook_configured: Boolean(cfg.email_webhook_url),
    webhook_preview: maskSecret(cfg.email_webhook_url),
    form_endpoint_configured: Boolean(cfg.form_endpoint)
  };
}

function saveEmailConfig(db, body) {
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO server_secrets (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  const del = db.prepare('DELETE FROM server_secrets WHERE key = ?');

  if (body.reset_email_secrets) {
    [
      'EMAIL_TO', 'EMAIL_PROVIDER', 'SMTP_HOST', 'SMTP_PORT',
      'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM',
      'RESEND_API_KEY', 'BREVO_API_KEY', 'WEB3FORMS_ACCESS_KEY', 'EMAIL_WEBHOOK_URL'
    ].forEach((k) => del.run(k));
    return getSafeEmailStatus(db);
  }

  if (body.recipient_email !== undefined) {
    const email = String(body.recipient_email || '').trim();
    if (!email) {
      del.run('EMAIL_TO');
    } else {
      if (!isValidEmail(email)) {
        throw Object.assign(new Error('Recipient email address is invalid.'), { statusCode: 400 });
      }
      upsert.run('EMAIL_TO', email, now);
      if (body.sync_contact_email !== false) {
        const contact = getContactSettings(db);
        contact.email = email;
        db.prepare(`
          INSERT INTO site_settings (key, value, updated_at) VALUES ('contact', ?, ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
        `).run(JSON.stringify(contact), now);
      }
    }
  }

  if (body.provider !== undefined) {
    const p = String(body.provider || 'auto').toLowerCase().trim();
    if (!ALLOWED_PROVIDERS.has(p)) {
      throw Object.assign(new Error('Unsupported email provider option.'), { statusCode: 400 });
    }
    upsert.run('EMAIL_PROVIDER', p, now);
  }

  if (body.smtp_host !== undefined) {
    const host = cleanStr(body.smtp_host, 180);
    if (host) upsert.run('SMTP_HOST', host, now);
    else del.run('SMTP_HOST');
  }

  if (body.smtp_port !== undefined) {
    const port = Number.parseInt(body.smtp_port, 10);
    if (Number.isFinite(port) && port > 0 && port <= 65535) {
      upsert.run('SMTP_PORT', String(port), now);
    }
  }

  if (body.smtp_user !== undefined) {
    const u = cleanSecret(body.smtp_user, { stripSpaces: true });
    if (u) upsert.run('SMTP_USER', u, now);
    else del.run('SMTP_USER');
  }

  if (body.smtp_from !== undefined) {
    const f = cleanStr(body.smtp_from, 180);
    if (f) upsert.run('SMTP_FROM', f, now);
    else del.run('SMTP_FROM');
  }

  if (body.clear_smtp_pass) {
    del.run('SMTP_PASS');
  } else if (body.smtp_pass !== undefined && String(body.smtp_pass).trim() !== '') {
    upsert.run('SMTP_PASS', cleanSecret(body.smtp_pass, { stripSpaces: true }), now);
  }

  if (body.clear_resend_key) del.run('RESEND_API_KEY');
  else if (body.resend_api_key !== undefined && String(body.resend_api_key).trim() !== '') {
    upsert.run('RESEND_API_KEY', cleanSecret(body.resend_api_key, { stripSpaces: true }), now);
  }

  if (body.clear_brevo_key) del.run('BREVO_API_KEY');
  else if (body.brevo_api_key !== undefined && String(body.brevo_api_key).trim() !== '') {
    upsert.run('BREVO_API_KEY', cleanSecret(body.brevo_api_key, { stripSpaces: true }), now);
  }

  if (body.clear_web3forms_key) del.run('WEB3FORMS_ACCESS_KEY');
  else if (body.web3forms_access_key !== undefined && String(body.web3forms_access_key).trim() !== '') {
    upsert.run('WEB3FORMS_ACCESS_KEY', cleanSecret(body.web3forms_access_key, { stripSpaces: true }), now);
  }

  if (body.clear_webhook_url) {
    del.run('EMAIL_WEBHOOK_URL');
  } else if (body.email_webhook_url !== undefined && String(body.email_webhook_url).trim() !== '') {
    const wh = String(body.email_webhook_url).trim();
    if (!/^https?:\/\/[^/]+/i.test(wh)) {
      throw Object.assign(new Error('Webhook / Apps Script URL must start with http:// or https://.'), { statusCode: 400 });
    }
    upsert.run('EMAIL_WEBHOOK_URL', wh, now);
  }

  return getSafeEmailStatus(db);
}

function resolveBaseUrl(req) {
  const envBase = String(process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/]+/i.test(envBase)) return envBase;
  const fwdProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const host = String(req?.headers?.host || '').trim();
  if (host) {
    const proto = fwdProto || 'https';
    return `${proto}://${host}`;
  }
  return DEFAULT_PUBLIC_BASE_URL;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildInquiryEmail(inquiry, baseUrl) {
  const idLabel = inquiry.id ? `#${inquiry.id}` : 'TEST';
  const subject = `[JNOLOGY Inquiry ${idLabel}] ${inquiry.service} — ${inquiry.name}`;
  const adminUrl = `${baseUrl}/admin.html#inquiries`;
  const phoneClean = String(inquiry.phone || '').replace(/[^\d+]/g, '');
  const created = inquiry.created_at || new Date().toISOString();

  const text = [
    `JNOLOGY — NEW CLIENT INQUIRY (${idLabel})`,
    `==============================================`,
    `Client Name : ${inquiry.name}`,
    `Client Email: ${inquiry.email}`,
    `Phone       : ${inquiry.phone || 'Not provided'}`,
    `Service     : ${inquiry.service}`,
    `Budget      : ${inquiry.budget ? `${inquiry.budget} (${inquiry.currency || 'TZS'})` : 'Not specified'}`,
    `Submitted At: ${created}`,
    ``,
    `Project Details:`,
    `----------------------------------------------`,
    `${inquiry.message}`,
    `----------------------------------------------`,
    ``,
    `Reply directly to this email to reach ${inquiry.email}.`,
    `Manage in Admin Console: ${adminUrl}`
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background:#F7F8F5;font-family:Arial,Helvetica,sans-serif;color:#111820;">
  <div style="max-width:620px;margin:0 auto;background:#FFFFFF;border:1px solid #DDE5DF;border-radius:8px;overflow:hidden;">
    <div style="height:4px;background:linear-gradient(90deg,#159B55 0%,#159B55 38%,#EBC044 38%,#EBC044 62%,#1599C6 62%,#1599C6 100%);"></div>
    <div style="background:#111820;color:#F7F8F5;padding:20px 24px;">
      <div style="font-size:11px;letter-spacing:1.4px;color:#EBC044;font-weight:700;">JNOLOGY CLIENT INQUIRY ${escapeHtml(idLabel)}</div>
      <h1 style="margin:6px 0 0;font-size:20px;color:#FFFFFF;">${escapeHtml(inquiry.service)}</h1>
    </div>
    <div style="padding:24px;">
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr><td style="padding:8px 0;color:#667085;width:130px;border-bottom:1px solid #E9EDE9;">Client Name</td><td style="padding:8px 0;font-weight:700;border-bottom:1px solid #E9EDE9;">${escapeHtml(inquiry.name)}</td></tr>
        <tr><td style="padding:8px 0;color:#667085;border-bottom:1px solid #E9EDE9;">Email</td><td style="padding:8px 0;border-bottom:1px solid #E9EDE9;"><a href="mailto:${escapeHtml(inquiry.email)}" style="color:#006D39;font-weight:600;">${escapeHtml(inquiry.email)}</a></td></tr>
        <tr><td style="padding:8px 0;color:#667085;border-bottom:1px solid #E9EDE9;">Phone</td><td style="padding:8px 0;border-bottom:1px solid #E9EDE9;">${inquiry.phone ? `<a href="tel:${escapeHtml(phoneClean)}" style="color:#1599C6;font-weight:600;">${escapeHtml(inquiry.phone)}</a>` : 'Not provided'}</td></tr>
        <tr><td style="padding:8px 0;color:#667085;border-bottom:1px solid #E9EDE9;">Service</td><td style="padding:8px 0;border-bottom:1px solid #E9EDE9;">${escapeHtml(inquiry.service)}</td></tr>
        <tr><td style="padding:8px 0;color:#667085;border-bottom:1px solid #E9EDE9;">Budget</td><td style="padding:8px 0;font-weight:600;border-bottom:1px solid #E9EDE9;">${escapeHtml(inquiry.budget ? `${inquiry.budget} (${inquiry.currency || 'TZS'})` : 'Not specified')}</td></tr>
        <tr><td style="padding:8px 0;color:#667085;">Received</td><td style="padding:8px 0;color:#667085;">${escapeHtml(created)}</td></tr>
      </table>

      <div style="margin-top:20px;padding:16px;background:#F7F8F5;border-left:4px solid #159B55;border-radius:4px;">
        <div style="font-size:11px;font-weight:700;color:#006D39;letter-spacing:1px;margin-bottom:8px;">PROJECT DETAILS</div>
        <div style="font-size:14px;line-height:1.6;white-space:pre-wrap;color:#111820;">${escapeHtml(inquiry.message)}</div>
      </div>

      <div style="margin-top:24px;">
        <a href="mailto:${escapeHtml(inquiry.email)}?subject=${encodeURIComponent(`Re: ${inquiry.service} Inquiry — JNOLOGY`)}" style="display:inline-block;padding:10px 18px;background:#159B55;color:#FFFFFF;text-decoration:none;border-radius:4px;font-weight:700;font-size:13px;margin-right:8px;">Reply to Client</a>
        <a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:10px 18px;background:#111820;color:#FFFFFF;text-decoration:none;border-radius:4px;font-weight:600;font-size:13px;">Open Admin Inquiries</a>
      </div>
    </div>
  </div>
</body>
</html>`.trim();

  return { subject, text, html };
}

function sanitizeHeaderValue(v) {
  return String(v || '').replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeWord(str) {
  const s = sanitizeHeaderValue(str);
  if (/^[\x20-\x7E]*$/.test(s)) return s;
  return `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`;
}

function wrapBase64(b64) {
  return b64.replace(/(.{1,76})/g, '$1\r\n').trimEnd();
}

function buildMimeMessage({ from, to, replyTo, subject, text, html }) {
  const boundary = `jnology_${crypto.randomBytes(12).toString('hex')}`;
  const hostDomain = (from.split('@')[1] || 'jnology.tz').replace(/[^a-zA-Z0-9.-]/g, '');
  const messageId = `<${crypto.randomBytes(12).toString('hex')}@${hostDomain}>`;

  const headers = [
    `From: ${encodeMimeWord('JNOLOGY Portfolio')} <${sanitizeHeaderValue(from)}>`,
    `To: <${sanitizeHeaderValue(to)}>`,
    replyTo ? `Reply-To: <${sanitizeHeaderValue(replyTo)}>` : '',
    `Subject: ${encodeMimeWord(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`
  ].filter(Boolean);

  const parts = [
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(text, 'utf8').toString('base64')),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(html, 'utf8').toString('base64')),
    `--${boundary}--`
  ];

  // RFC 5321 dot-stuffing
  const raw = `${headers.join('\r\n')}\r\n\r\n${parts.join('\r\n')}`;
  return raw.replace(/(^|\r\n)\./g, '$1..');
}

function formatNetError(err) {
  const parts = [];
  if (err?.message) parts.push(err.message);
  if (Array.isArray(err?.errors) && err.errors.length) {
    const inner = err.errors.map((e) => e?.message || e?.code || String(e)).filter(Boolean);
    if (inner.length) parts.push(inner.join('; '));
  }
  if (!parts.length && err?.code) parts.push(String(err.code));
  const joined = parts.join(' | ') || 'Connection failed';
  if (/ETIMEDOUT|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ECONNRESET/i.test(joined) || /ETIMEDOUT|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH/i.test(String(err?.code || ''))) {
    return `${joined} — Render Free Tier blocks outbound SMTP ports 465/587. Use an HTTPS email provider instead (Resend API, Brevo API, Web3Forms, or Google Apps Script URL).`;
  }
  return joined;
}

function sendViaSmtp(cfg, mail, inquiry) {
  return new Promise((resolve, reject) => {
    const useImplicitTls = cfg.smtp_port === 465 || process.env.SMTP_SECURE === '1';
    const rejectUnauthorized = process.env.SMTP_INSECURE_TLS !== '1';
    let socket = useImplicitTls
      ? tls.connect({ host: cfg.smtp_host, port: cfg.smtp_port, servername: cfg.smtp_host, family: 4, rejectUnauthorized })
      : net.connect({ host: cfg.smtp_host, port: cfg.smtp_port, family: 4 });

    let buffer = '';
    let settled = false;
    const waiters = [];

    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch {}
      while (waiters.length) {
        const w = waiters.shift();
        w.reject(err);
      }
      reject(err);
    };

    const attachListeners = (sock) => {
      sock.setTimeout(12000);
      sock.on('timeout', () => fail(new Error('SMTP connection timed out (12s) — Render Free Tier blocks outbound SMTP ports 465/587. Use an HTTPS email provider instead (Resend API, Brevo API, Web3Forms, or Google Apps Script URL).')));
      sock.on('error', (err) => fail(new Error(`SMTP network error: ${formatNetError(err)}`)));
      sock.on('close', () => {
        if (!settled && waiters.length) {
          fail(new Error('SMTP connection closed unexpectedly.'));
        }
      });
      sock.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        drainResponses();
      });
    };

    const drainResponses = () => {
      while (waiters.length > 0) {
        const lines = buffer.split('\r\n');
        // Need at least one complete CRLF-terminated line with final code (e.g. "250 OK")
        let endIdx = -1;
        for (let i = 0; i < lines.length - 1; i += 1) {
          if (/^\d{3} /.test(lines[i])) {
            endIdx = i;
            break;
          }
        }
        if (endIdx === -1) return;
        const matchedLines = lines.slice(0, endIdx + 1);
        buffer = lines.slice(endIdx + 1).join('\r\n');
        const fullText = matchedLines.join('\n');
        const code = Number.parseInt(matchedLines[matchedLines.length - 1].slice(0, 3), 10);
        const w = waiters.shift();
        w.resolve({ code, text: fullText });
      }
    };

    const readResp = (expectedCodes) => new Promise((resW, rejW) => {
      waiters.push({
        resolve: (r) => {
          if (expectedCodes && !expectedCodes.includes(r.code)) {
            rejW(new Error(`SMTP rejected command (${r.code}): ${r.text}`));
          } else {
            resW(r);
          }
        },
        reject: rejW
      });
      drainResponses();
    });

    const sendCmd = async (cmd, expectedCodes) => {
      socket.write(`${cmd}\r\n`);
      return readResp(expectedCodes);
    };

    attachListeners(socket);

    (async () => {
      await readResp([220]);
      const ehloDomain = (cfg.smtp_from.split('@')[1] || 'jnology.tz').replace(/[^a-zA-Z0-9.-]/g, '') || 'jnology.tz';
      const ehloResp = await sendCmd(`EHLO ${ehloDomain}`, [250]);

      if (!useImplicitTls && /\bSTARTTLS\b/i.test(ehloResp.text)) {
        await sendCmd('STARTTLS', [220]);
        socket.removeAllListeners();
        buffer = '';
        socket = await new Promise((resTls, rejTls) => {
          const tlsSock = tls.connect({ socket, servername: cfg.smtp_host, rejectUnauthorized }, () => resTls(tlsSock));
          tlsSock.on('error', rejTls);
        });
        attachListeners(socket);
        await sendCmd(`EHLO ${ehloDomain}`, [250]);
      }

      if (cfg.smtp_user && cfg.smtp_pass) {
        await sendCmd('AUTH LOGIN', [334]);
        await sendCmd(Buffer.from(cfg.smtp_user, 'utf8').toString('base64'), [334]);
        await sendCmd(Buffer.from(cfg.smtp_pass, 'utf8').toString('base64'), [235]);
      }

      await sendCmd(`MAIL FROM:<${sanitizeHeaderValue(cfg.smtp_from)}>`, [250]);
      await sendCmd(`RCPT TO:<${sanitizeHeaderValue(cfg.recipient_email)}>`, [250, 251]);
      await sendCmd('DATA', [354]);

      const mime = buildMimeMessage({
        from: cfg.smtp_from,
        to: cfg.recipient_email,
        replyTo: inquiry.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html
      });
      socket.write(`${mime}\r\n.\r\n`);
      await readResp([250]);

      try { await sendCmd('QUIT', [221, 250]); } catch {}
      settled = true;
      try { socket.end(); } catch {}
      resolve({ sent: true, provider: 'smtp', recipient: cfg.recipient_email });
    })().catch(fail);
  });
}

async function sendViaResend(cfg, mail, inquiry) {
  if (!cfg.resend_api_key) throw new Error('RESEND_API_KEY is not configured.');
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.resend_api_key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: cfg.smtp_from.includes('@resend.dev') ? cfg.smtp_from : 'JNOLOGY <onboarding@resend.dev>',
      to: [cfg.recipient_email],
      reply_to: inquiry.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text
    })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.message || data.error || `Resend failed (${resp.status})`);
  return { sent: true, provider: 'resend', recipient: cfg.recipient_email };
}

async function sendViaBrevo(cfg, mail, inquiry) {
  if (!cfg.brevo_api_key) throw new Error('BREVO_API_KEY is not configured.');
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': cfg.brevo_api_key,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      sender: { name: 'JNOLOGY Portfolio', email: cfg.smtp_from || cfg.recipient_email },
      to: [{ email: cfg.recipient_email }],
      replyTo: { email: inquiry.email, name: inquiry.name },
      subject: mail.subject,
      htmlContent: mail.html,
      textContent: mail.text
    })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.message || `Brevo failed (${resp.status})`);
  return { sent: true, provider: 'brevo', recipient: cfg.recipient_email };
}

async function sendViaWeb3Forms(cfg, mail, inquiry) {
  if (!cfg.web3forms_access_key) throw new Error('WEB3FORMS_ACCESS_KEY is not configured.');
  const resp = await fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      access_key: cfg.web3forms_access_key,
      subject: mail.subject,
      from_name: `${inquiry.name} (via JNOLOGY)`,
      replyto: inquiry.email,
      name: inquiry.name,
      email: inquiry.email,
      phone: inquiry.phone || 'Not provided',
      service: inquiry.service,
      budget: inquiry.budget ? `${inquiry.budget} (${inquiry.currency || 'TZS'})` : 'Not specified',
      message: inquiry.message
    })
  });
  const data = await resp.json().catch(() => ({}));
  if (resp.status === 403) {
    throw new Error("Web3Forms blocked server request (403 — Cloudflare restricts free Web3Forms keys on cloud servers). Switch Provider to 'Google Apps Script / Webhook' (or Resend/Brevo).");
  }
  if (!resp.ok || data.success === false) {
    throw new Error(data.message || `Web3Forms failed (${resp.status})`);
  }
  return { sent: true, provider: 'web3forms', recipient: cfg.recipient_email };
}

async function sendViaWebhook(cfg, mail, inquiry) {
  if (!cfg.email_webhook_url) throw new Error('EMAIL_WEBHOOK_URL is not configured.');
  const resp = await fetch(cfg.email_webhook_url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      to: cfg.recipient_email,
      replyTo: inquiry.email,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      inquiry: {
        id: inquiry.id || 0,
        name: inquiry.name,
        email: inquiry.email,
        phone: inquiry.phone || '',
        service: inquiry.service,
        budget: inquiry.budget || '',
        currency: inquiry.currency || 'TZS',
        message: inquiry.message,
        created_at: inquiry.created_at || new Date().toISOString()
      }
    })
  });
  const respText = await resp.text().catch(() => '');
  if ((resp.url && resp.url.includes('accounts.google.com')) || /ServiceLogin|<title>.*Sign in/i.test(respText)) {
    throw new Error('Google Apps Script requires "Who has access: Anyone" in Deploy settings.');
  }
  if (!resp.ok) {
    throw new Error(`Email webhook failed (${resp.status}): ${cleanStr(respText, 160)}`);
  }
  return { sent: true, provider: 'webhook', recipient: cfg.recipient_email };
}

async function sendViaFormEndpoint(cfg, inquiry) {
  if (!cfg.form_endpoint) throw new Error('Form endpoint URL is not configured.');
  const resp = await fetch(cfg.form_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      name: inquiry.name,
      email: inquiry.email,
      phone: inquiry.phone || 'Not provided',
      service: inquiry.service,
      budget: inquiry.budget ? `${inquiry.budget} (${inquiry.currency || 'TZS'})` : 'Not specified',
      message: inquiry.message
    })
  });
  if (!resp.ok) throw new Error(`Form endpoint failed (${resp.status})`);
  return { sent: true, provider: 'form_endpoint', recipient: cfg.recipient_email };
}

async function sendViaFormSubmit(cfg, mail, inquiry, baseUrl) {
  const endpoint = `https://formsubmit.co/ajax/${encodeURIComponent(cfg.recipient_email)}`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: baseUrl,
      Referer: `${baseUrl}/`
    },
    body: JSON.stringify({
      name: inquiry.name,
      email: inquiry.email,
      phone: inquiry.phone || 'Not provided',
      service: inquiry.service,
      budget: inquiry.budget ? `${inquiry.budget} (${inquiry.currency || 'TZS'})` : 'Not specified',
      message: inquiry.message,
      _subject: mail.subject,
      _replyto: inquiry.email,
      _template: 'table',
      _captcha: 'false'
    })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.success === 'false' || data.success === false) {
    throw new Error(data.message || `FormSubmit failed (${resp.status})`);
  }
  return { sent: true, provider: 'formsubmit', recipient: cfg.recipient_email };
}

async function runSingleTransport(transport, cfg, mail, inquiry, baseUrl) {
  if (transport === 'smtp') return sendViaSmtp(cfg, mail, inquiry);
  if (transport === 'resend') return sendViaResend(cfg, mail, inquiry);
  if (transport === 'brevo') return sendViaBrevo(cfg, mail, inquiry);
  if (transport === 'web3forms') return sendViaWeb3Forms(cfg, mail, inquiry);
  if (transport === 'webhook') return sendViaWebhook(cfg, mail, inquiry);
  if (transport === 'form_endpoint') return sendViaFormEndpoint(cfg, inquiry);
  return sendViaFormSubmit(cfg, mail, inquiry, baseUrl);
}

async function sendInquiryEmail(db, inquiry, req, { allowLocalExternal = false } = {}) {
  const cfg = getEmailConfig(db);
  const candidates = getCandidateTransports(cfg);
  const baseUrl = resolveBaseUrl(req);
  const mail = buildInquiryEmail(inquiry, baseUrl);

  const hostHeader = String(req?.headers?.host || '');
  const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader);

  if (candidates.length === 1 && candidates[0] === 'formsubmit' && isLocalHost && !allowLocalExternal && process.env.EMAIL_ALLOW_LOCAL_FORMSUBMIT !== '1') {
    return {
      sent: false,
      skipped: true,
      provider: 'formsubmit',
      recipient: cfg.recipient_email,
      error: 'Local server skipped external FormSubmit during local testing (configure SMTP or test from Admin).'
    };
  }

  let firstErr = '';
  for (const transport of candidates) {
    try {
      return await runSingleTransport(transport, cfg, mail, inquiry, baseUrl);
    } catch (err) {
      if (!firstErr) firstErr = cleanStr(err?.message || 'Email delivery failed.', 500);
    }
  }

  return {
    sent: false,
    skipped: false,
    provider: candidates[0],
    recipient: cfg.recipient_email,
    error: firstErr || 'Email delivery failed.'
  };
}

module.exports = {
  getEmailConfig,
  getSafeEmailStatus,
  saveEmailConfig,
  sendInquiryEmail
};
