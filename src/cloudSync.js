const fs = require('node:fs');
const path = require('node:path');
const { cleanStr } = require('./validators');

const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads');
const DEFAULT_REPO = 'Johnsamwe/johnsamwe';
const DEFAULT_BRANCH = 'jnology-data';

let syncTimer = null;

function cleanVal(v) {
  let s = String(v || '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function getSecret(db, key) {
  try {
    const row = db.prepare('SELECT value FROM server_secrets WHERE key = ?').get(key);
    if (row && row.value) {
      const cleaned = cleanVal(row.value);
      if (cleaned) return { value: cleaned, source: 'admin_db' };
    }
  } catch {
    // Ignore if table not ready
  }
  const envVal = cleanVal(process.env[key] || '');
  return { value: envVal, source: envVal ? 'env' : 'none' };
}

function getCloudConfig(db) {
  const tok = getSecret(db, 'GITHUB_TOKEN');
  const repo = getSecret(db, 'GITHUB_REPO').value || DEFAULT_REPO;
  const branch = getSecret(db, 'GITHUB_DATA_BRANCH').value || DEFAULT_BRANCH;
  const apiBase = String(process.env.GITHUB_API_BASE || 'https://api.github.com').replace(/\/+$/, '');
  const rawBase = String(process.env.GITHUB_RAW_BASE || 'https://raw.githubusercontent.com').replace(/\/+$/, '');
  return {
    token: tok.value,
    token_source: tok.source,
    repo,
    branch,
    apiBase,
    rawBase
  };
}

function maskToken(t) {
  if (!t) return '';
  if (t.length <= 10) return '********';
  return `${t.slice(0, 6)}...${t.slice(-4)}`;
}

function getSafeCloudStatus(db) {
  const cfg = getCloudConfig(db);
  let lastSync = '';
  let lastError = '';
  try {
    const row = db.prepare("SELECT value FROM site_settings WHERE key = 'cloud_meta'").get();
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      lastSync = parsed.last_sync_at || '';
      lastError = parsed.last_sync_error || '';
    }
  } catch {
    // Ignore parse error
  }
  const mediaCount = Number(db.prepare('SELECT COUNT(*) AS c FROM media_files').get().c || 0);
  return {
    configured: Boolean(cfg.token),
    token_source: cfg.token_source,
    masked_token: maskToken(cfg.token),
    repo: cfg.repo,
    branch: cfg.branch,
    media_count: mediaCount,
    last_sync_at: lastSync,
    last_sync_error: lastError
  };
}

function saveCloudMeta(db, patch) {
  try {
    const now = new Date().toISOString();
    let cur = {};
    const row = db.prepare("SELECT value FROM site_settings WHERE key = 'cloud_meta'").get();
    if (row && row.value) {
      try { cur = JSON.parse(row.value); } catch {}
    }
    const next = { ...cur, ...patch, updated_at: now };
    db.prepare(`
      INSERT INTO site_settings (key, value, updated_at) VALUES ('cloud_meta', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(JSON.stringify(next), now);
  } catch {
    // Ignore metadata persistence failures
  }
}

function saveCloudConfig(db, body) {
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO server_secrets (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  const del = db.prepare('DELETE FROM server_secrets WHERE key = ?');

  if (body.clear_token) {
    del.run('GITHUB_TOKEN');
  } else if (body.github_token !== undefined && String(body.github_token).trim() !== '') {
    upsert.run('GITHUB_TOKEN', cleanVal(body.github_token).replace(/\s+/g, ''), now);
  }

  if (body.github_repo !== undefined) {
    const repo = cleanStr(body.github_repo, 140);
    if (repo && /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo)) {
      upsert.run('GITHUB_REPO', repo, now);
    } else if (!repo) {
      del.run('GITHUB_REPO');
    } else {
      throw Object.assign(new Error('GitHub repository must look like "Owner/Repo".'), { statusCode: 400 });
    }
  }

  if (body.github_branch !== undefined) {
    const br = cleanStr(body.github_branch, 80);
    if (br && br !== 'main' && br !== 'master') {
      upsert.run('GITHUB_DATA_BRANCH', br, now);
    } else if (!br) {
      del.run('GITHUB_DATA_BRANCH');
    } else {
      throw Object.assign(new Error('Cloud data branch must be separate from "main" (e.g. "jnology-data") to avoid redeploy loops.'), { statusCode: 400 });
    }
  }

  return getSafeCloudStatus(db);
}

function ghHeaders(token) {
  const h = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'JNOLOGY-Platform'
  };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function fetchWithTimeout(url, opts = {}, ms = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function ensureBranch(cfg) {
  if (!cfg.token) throw new Error('GITHUB_TOKEN is not configured.');
  const checkUrl = `${cfg.apiBase}/repos/${cfg.repo}/git/ref/heads/${encodeURIComponent(cfg.branch)}`;
  const checkResp = await fetchWithTimeout(checkUrl, { headers: ghHeaders(cfg.token) });
  if (checkResp.ok) return true;

  // Determine base SHA from default branch (main/master)
  const repoResp = await fetchWithTimeout(`${cfg.apiBase}/repos/${cfg.repo}`, { headers: ghHeaders(cfg.token) });
  if (!repoResp.ok) {
    const errBody = await repoResp.json().catch(() => ({}));
    throw new Error(errBody.message || `Cannot access GitHub repo ${cfg.repo} (${repoResp.status})`);
  }
  const repoInfo = await repoResp.json();
  const defBranch = repoInfo.default_branch || 'main';

  const refResp = await fetchWithTimeout(
    `${cfg.apiBase}/repos/${cfg.repo}/git/ref/heads/${encodeURIComponent(defBranch)}`,
    { headers: ghHeaders(cfg.token) }
  );
  if (!refResp.ok) throw new Error(`Cannot read base branch ${defBranch} SHA.`);
  const refData = await refResp.json();
  const sha = refData?.object?.sha;
  if (!sha) throw new Error('Base branch SHA missing.');

  const createResp = await fetchWithTimeout(`${cfg.apiBase}/repos/${cfg.repo}/git/refs`, {
    method: 'POST',
    headers: { ...ghHeaders(cfg.token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: `refs/heads/${cfg.branch}`, sha })
  });
  if (!createResp.ok && createResp.status !== 422) {
    const errBody = await createResp.json().catch(() => ({}));
    throw new Error(errBody.message || `Failed to create data branch ${cfg.branch}`);
  }
  return true;
}

async function putRepoFile(cfg, repoPath, base64Content, message) {
  await ensureBranch(cfg);
  const contentUrl = `${cfg.apiBase}/repos/${cfg.repo}/contents/${repoPath}?ref=${encodeURIComponent(cfg.branch)}`;
  let existingSha = undefined;
  const getResp = await fetchWithTimeout(contentUrl, { headers: ghHeaders(cfg.token) });
  if (getResp.ok) {
    const existing = await getResp.json().catch(() => null);
    if (existing && existing.sha) existingSha = existing.sha;
  }

  const putUrl = `${cfg.apiBase}/repos/${cfg.repo}/contents/${repoPath}`;
  const putResp = await fetchWithTimeout(putUrl, {
    method: 'PUT',
    headers: { ...ghHeaders(cfg.token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      content: base64Content,
      branch: cfg.branch,
      ...(existingSha ? { sha: existingSha } : {})
    })
  });
  if (!putResp.ok) {
    const errBody = await putResp.json().catch(() => ({}));
    throw new Error(errBody.message || `GitHub upload failed for ${repoPath} (${putResp.status})`);
  }
  return true;
}

async function syncMediaFile(db, { filename, dataBase64 }) {
  const cfg = getCloudConfig(db);
  if (!cfg.token) {
    return { synced: false, error: 'GITHUB_TOKEN not configured' };
  }
  try {
    const safeName = path.basename(filename);
    await putRepoFile(cfg, `uploads/${safeName}`, dataBase64, `Sync media ${safeName} [skip ci]`);
    saveCloudMeta(db, { last_sync_at: new Date().toISOString(), last_sync_error: '' });
    return { synced: true, error: '' };
  } catch (err) {
    const msg = cleanStr(err?.message || 'Cloud media sync failed', 240);
    saveCloudMeta(db, { last_sync_error: msg });
    return { synced: false, error: msg };
  }
}

function buildPublicSnapshot(db) {
  const settingsRows = db.prepare('SELECT key, value FROM site_settings').all();
  const site_settings = {};
  for (const r of settingsRows) {
    if (r.key === 'cloud_meta') continue;
    try { site_settings[r.key] = JSON.parse(r.value); } catch {}
  }
  return {
    exported_at: new Date().toISOString(),
    version: '1.1',
    site_settings,
    services: db.prepare('SELECT * FROM services ORDER BY sort_order ASC, id ASC').all(),
    case_studies: db.prepare('SELECT * FROM case_studies ORDER BY sort_order ASC, id ASC').all(),
    verifications: db.prepare('SELECT * FROM verifications ORDER BY sort_order ASC, id ASC').all(),
    directory_entries: db.prepare('SELECT * FROM directory_entries ORDER BY sort_order ASC, id ASC').all(),
    engagements: db.prepare('SELECT * FROM engagements ORDER BY sort_order ASC, id ASC').all(),
    skills: db.prepare('SELECT * FROM skills ORDER BY sort_order ASC, id ASC').all(),
    code_snippets: db.prepare('SELECT * FROM code_snippets ORDER BY sort_order ASC, id ASC').all(),
    help_articles: db.prepare('SELECT * FROM help_articles ORDER BY sort_order ASC, id ASC').all(),
    media_files: db.prepare('SELECT id, filename, original_name, mime_type, size_bytes, url, alt_text, uploaded_by, created_at FROM media_files ORDER BY id ASC').all()
  };
}

async function syncSnapshot(db) {
  const cfg = getCloudConfig(db);
  if (!cfg.token) return { synced: false, error: 'GITHUB_TOKEN not configured' };
  try {
    const snap = buildPublicSnapshot(db);
    const b64 = Buffer.from(JSON.stringify(snap, null, 2), 'utf8').toString('base64');
    await putRepoFile(cfg, 'snapshot.json', b64, 'Sync JNOLOGY database snapshot [skip ci]');
    saveCloudMeta(db, { last_sync_at: snap.exported_at, last_sync_error: '' });
    return { synced: true, exported_at: snap.exported_at, error: '' };
  } catch (err) {
    const msg = cleanStr(err?.message || 'Cloud snapshot sync failed', 240);
    saveCloudMeta(db, { last_sync_error: msg });
    return { synced: false, error: msg };
  }
}

function scheduleSnapshotSync(db) {
  const cfg = getCloudConfig(db);
  if (!cfg.token) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    syncSnapshot(db).catch(() => {});
  }, 1200);
}

async function syncAllToCloud(db) {
  const cfg = getCloudConfig(db);
  if (!cfg.token) {
    throw Object.assign(new Error('Set your GitHub Token first to enable Permanent Cloud Lock.'), { statusCode: 400 });
  }
  const rows = db.prepare('SELECT filename, data_base64 FROM media_files ORDER BY id ASC').all();
  let mediaSynced = 0;
  for (const r of rows) {
    let b64 = r.data_base64 || '';
    if (!b64) {
      const diskPath = path.join(UPLOADS_DIR, path.basename(r.filename));
      if (fs.existsSync(diskPath)) {
        b64 = fs.readFileSync(diskPath).toString('base64');
      }
    }
    if (!b64) continue;
    await putRepoFile(cfg, `uploads/${path.basename(r.filename)}`, b64, `Sync media ${r.filename} [skip ci]`);
    mediaSynced += 1;
  }
  const snapRes = await syncSnapshot(db);
  if (!snapRes.synced) {
    throw new Error(snapRes.error || 'Snapshot sync failed');
  }
  return { media_synced: mediaSynced, exported_at: snapRes.exported_at };
}

function mimeFromFilename(name) {
  const ext = path.extname(String(name || '')).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/jpeg';
}

async function fetchCloudMediaBuffer(db, filename) {
  const cfg = getCloudConfig(db);
  const safeName = path.basename(filename);

  // 1. Try authenticated GitHub API (works for both private & public repos cleanly)
  if (cfg.token) {
    try {
      const apiUrl = `${cfg.apiBase}/repos/${cfg.repo}/contents/uploads/${encodeURIComponent(safeName)}?ref=${encodeURIComponent(cfg.branch)}`;
      const resp = await fetchWithTimeout(apiUrl, { headers: ghHeaders(cfg.token) }, 8000);
      if (resp.ok) {
        const json = await resp.json().catch(() => null);
        if (json && json.content) {
          const b64 = String(json.content).replace(/\s+/g, '');
          return { buffer: Buffer.from(b64, 'base64'), mimeType: mimeFromFilename(safeName) };
        }
      }
    } catch {
      // Fall through to raw URL
    }
  }

  // 2. Try raw GitHub URL (public repo)
  try {
    const rawUrl = `${cfg.rawBase}/${cfg.repo}/${encodeURIComponent(cfg.branch)}/uploads/${encodeURIComponent(safeName)}`;
    const resp = await fetchWithTimeout(rawUrl, {}, 8000);
    if (resp.ok) {
      const arr = await resp.arrayBuffer();
      return {
        buffer: Buffer.from(arr),
        mimeType: resp.headers.get('content-type') || mimeFromFilename(safeName)
      };
    }
  } catch {
    // Unavailable
  }

  return null;
}

function applyCloudSnapshot(db, backup) {
  if (!backup || typeof backup !== 'object' || !backup.site_settings) return false;
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const upsertSetting = db.prepare(`
      INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
    for (const [k, v] of Object.entries(backup.site_settings)) {
      if (k === 'cloud_meta') continue;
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
    restoreTable('code_snippets', backup.code_snippets, ['id', 'title', 'slug', 'language', 'category', 'inject_location', 'code', 'description', 'is_active', 'is_selected', 'sort_order', 'created_at', 'updated_at']);
    restoreTable('help_articles', backup.help_articles, ['id', 'code', 'category', 'question', 'answer', 'audience', 'is_visible', 'sort_order', 'created_at', 'updated_at']);
    if (Array.isArray(backup.media_files)) {
      restoreTable('media_files', backup.media_files, ['id', 'filename', 'original_name', 'mime_type', 'size_bytes', 'url', 'alt_text', 'uploaded_by', 'data_base64', 'created_at']);
    }
    db.exec('COMMIT');
    saveCloudMeta(db, { last_hydrated_at: backup.exported_at || now });
    return true;
  } catch {
    try { db.exec('ROLLBACK'); } catch {}
    return false;
  }
}

async function hydrateOnStartup(db) {
  if (process.env.DISABLE_CLOUD_HYDRATE === '1') return { hydrated: false, reason: 'disabled' };

  const cfg = getCloudConfig(db);
  // Check if local DB appears fresh/unhydrated (no uploaded media & no directory/case images)
  const localMedia = Number(db.prepare('SELECT COUNT(*) AS c FROM media_files').get().c || 0);
  const localDirImgs = Number(db.prepare("SELECT COUNT(*) AS c FROM directory_entries WHERE image_url != ''").get().c || 0);
  const localCaseImgs = Number(db.prepare("SELECT COUNT(*) AS c FROM case_studies WHERE image_url != ''").get().c || 0);

  if (localMedia > 0 || localDirImgs > 0 || localCaseImgs > 0) {
    return { hydrated: false, reason: 'local_data_present' };
  }

  let snap = null;
  if (cfg.token) {
    try {
      const apiUrl = `${cfg.apiBase}/repos/${cfg.repo}/contents/snapshot.json?ref=${encodeURIComponent(cfg.branch)}`;
      const resp = await fetchWithTimeout(apiUrl, { headers: ghHeaders(cfg.token) }, 8000);
      if (resp.ok) {
        const json = await resp.json().catch(() => null);
        if (json && json.content) {
          snap = JSON.parse(Buffer.from(String(json.content).replace(/\s+/g, ''), 'base64').toString('utf8'));
        }
      }
    } catch {
      // Ignore network errors on startup
    }
  }

  if (!snap) {
    try {
      const rawUrl = `${cfg.rawBase}/${cfg.repo}/${encodeURIComponent(cfg.branch)}/snapshot.json`;
      const resp = await fetchWithTimeout(rawUrl, {}, 8000);
      if (resp.ok) {
        snap = await resp.json().catch(() => null);
      }
    } catch {
      // Ignore network errors on startup
    }
  }

  if (!snap) return { hydrated: false, reason: 'no_cloud_snapshot' };
  const ok = applyCloudSnapshot(db, snap);
  return { hydrated: ok, reason: ok ? 'restored' : 'invalid_snapshot' };
}

module.exports = {
  getCloudConfig,
  getSafeCloudStatus,
  saveCloudConfig,
  syncMediaFile,
  syncSnapshot,
  scheduleSnapshotSync,
  syncAllToCloud,
  fetchCloudMediaBuffer,
  hydrateOnStartup
};
