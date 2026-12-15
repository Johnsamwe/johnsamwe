const VALID_TONES = new Set(['green', 'ocean', 'gold']);
const VALID_INQUIRY_STATUSES = new Set(['new', 'read', 'replied', 'in_progress', 'archived']);
const VALID_INJECT_LOCATIONS = new Set(['none', 'head', 'body']);
const VALID_LANGUAGES = new Set(['html', 'css', 'javascript', 'json', 'sql', 'php', 'markdown', 'text']);
const VALID_AUDIENCES = new Set(['public', 'admin', 'both']);

const ALLOWED_IMAGE_MIMES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

/**
 * Read and parse a JSON request body with size limit protection.
 */
function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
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
      if (aborted) return;
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object') {
          const err = new Error('JSON body must be an object or array');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

function cleanStr(val, maxLen = 5000, fallback = '') {
  if (val === undefined || val === null) return fallback;
  return String(val).trim().slice(0, maxLen);
}

function cleanBoolInt(val, fallback = 1) {
  if (val === undefined || val === null) return fallback ? 1 : 0;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'number') return val ? 1 : 0;
  const s = String(val).toLowerCase().trim();
  if (s === 'true' || s === '1' || s === 'yes' || s === 'on') return 1;
  if (s === 'false' || s === '0' || s === 'no' || s === 'off') return 0;
  return fallback ? 1 : 0;
}

function cleanInt(val, fallback = 0, min = -1000000, max = 1000000) {
  const n = Number.parseInt(val, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanArray(val, maxItems = 50, maxItemLen = 200) {
  let arr = val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('[')) {
      try {
        arr = JSON.parse(trimmed);
      } catch {
        arr = trimmed.split(/[\r\n,]+/);
      }
    } else {
      arr = trimmed.split(/[\r\n,]+/);
    }
  }
  if (!Array.isArray(arr)) return [];
  return arr
    .map((x) => cleanStr(x, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function cleanTone(tone, fallback = 'green') {
  const t = cleanStr(tone, 20).toLowerCase();
  return VALID_TONES.has(t) ? t : fallback;
}

function cleanInquiryStatus(status, fallback = 'new') {
  const s = cleanStr(status, 30).toLowerCase();
  return VALID_INQUIRY_STATUSES.has(s) ? s : fallback;
}

function cleanInjectLocation(loc, fallback = 'none') {
  const l = cleanStr(loc, 20).toLowerCase();
  return VALID_INJECT_LOCATIONS.has(l) ? l : fallback;
}

function cleanLanguage(lang, fallback = 'html') {
  const l = cleanStr(lang, 30).toLowerCase();
  return VALID_LANGUAGES.has(l) ? l : fallback;
}

function cleanAudience(aud, fallback = 'both') {
  const a = cleanStr(aud, 20).toLowerCase();
  return VALID_AUDIENCES.has(a) ? a : fallback;
}

function cleanIdsList(ids) {
  if (!Array.isArray(ids)) return [];
  const out = [];
  const seen = new Set();
  for (const item of ids) {
    const id = Number.parseInt(item, 10);
    if (Number.isInteger(id) && id > 0 && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function slugify(str, fallback = 'item') {
  const s = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return s || fallback;
}

/**
 * Validate base64 image payload (supports raw base64 or data URL).
 * Max decoded size 5MB.
 */
function parseBase64Image(mimeType, dataBase64) {
  let mime = cleanStr(mimeType, 60).toLowerCase();
  let b64 = String(dataBase64 || '').trim();

  const dataUrlMatch = /^data:([a-z0-9+/.-]+);base64,(.+)$/i.exec(b64);
  if (dataUrlMatch) {
    mime = dataUrlMatch[1].toLowerCase();
    b64 = dataUrlMatch[2];
  }

  const ext = ALLOWED_IMAGE_MIMES[mime];
  if (!ext) {
    const err = new Error('Unsupported image format. Allowed: PNG, JPEG, WEBP, GIF.');
    err.statusCode = 400;
    throw err;
  }

  const buffer = Buffer.from(b64, 'base64');
  if (!buffer || buffer.length === 0) {
    const err = new Error('Empty image upload.');
    err.statusCode = 400;
    throw err;
  }
  if (buffer.length > 5 * 1024 * 1024) {
    const err = new Error('Image exceeds 5MB upload limit.');
    err.statusCode = 400;
    throw err;
  }

  return { mime: mime === 'image/jpg' ? 'image/jpeg' : mime, ext, buffer };
}

module.exports = {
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
};
