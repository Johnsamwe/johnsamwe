(function () {
  let currentAdmin = null;
  let currentView = 'overview';
  let currentItems = [];
  let selectedIds = new Set();
  let pollTimer = null;
  let confirmCallback = null;
  let codeModalIds = [];
  let codeModalCollection = '';
  let codeModalFormat = 'json';
  let currentSettings = {};
  let activeSettingsTab = 'hero';
  let isStaticMode = false;
  let staticDb = null;
  let staticDirty = false;
  let ghAuth = { repo: 'Johnsamwe/johnsamwe', branch: 'main', token: '' };
  const STATIC_STORAGE_KEY = 'jnology_static_db_v1';
  const GH_SESSION_KEY = 'jnology_gh_session_v1';

  const VIEW_META = {
    overview: { title: 'Server & Overview', sub: 'Live Node.js telemetry, database health, and quick control' },
    analytics: { title: 'Traffic & Analytics', sub: '14-day visitor telemetry, device share, and engagement targets' },
    audit: { title: 'Audit Logs', sub: 'Immutable admin activity stream across content and security' },
    settings: { title: 'Site & Identity', sub: 'Edit hero, consultant ID card, about bio, contact channels, and modes' },
    services: { title: 'Technology Services', sub: 'Create, edit, reorder, hide, delete, or export selected services' },
    case_studies: { title: 'Case Studies', sub: 'Manage portfolio builds, problem/solution notes, and screenshots' },
    verifications: { title: 'Client Verifications', sub: 'Publish verified endorsements and client project records' },
    directory_entries: { title: 'Project Directory', sub: 'Control interactive JNOLOGY/ workspace index entries' },
    engagements: { title: 'Pricing & Engagements', sub: 'Manage engagement models and TZS / USD indicative pricing' },
    skills: { title: 'Skills & Technical Stack', sub: 'Edit skill categories, descriptions, and technology tags' },
    inquiries: { title: 'Client Inquiries', sub: 'Track leads, update statuses, add internal notes, or export' },
    payments: { title: 'Mobile Money Payments', sub: 'Monitor Snippe instant TZS deposits, donations, and gateway health' },
    code_snippets: { title: 'Selected Code & Injections', sub: 'Manage <head>/<body> injections and reusable portfolio code' },
    media: { title: 'Media Library', sub: 'Upload screenshots and portraits directly to server storage' },
    help_articles: { title: 'Help & FAQ Data', sub: 'Manage public FAQ drawer and admin help center articles' },
    security: { title: 'Admin Security', sub: 'Update passwords, manage admin accounts, and revoke sessions' },
    backup: { title: 'Backup & Restore', sub: 'Export full SQLite portfolio snapshots or restore from JSON' },
    help_center: { title: 'Admin Help Guide', sub: 'Built-in documentation for operating the JNOLOGY platform' }
  };

  const COLLECTION_SCHEMAS = {
    services: {
      singular: 'Service',
      columns: [
        { key: 'code', label: 'Code', mono: true },
        { key: 'title', label: 'Title', bold: true },
        { key: 'stack', label: 'Stack', mono: true },
        { key: 'is_visible', label: 'Status', type: 'bool_vis' },
        { key: 'sort_order', label: 'Order', mono: true }
      ],
      fields: [
        { name: 'code', label: 'Code Badge', placeholder: '01 — WEB', required: true },
        { name: 'tone', label: 'Color Tone', type: 'select', options: ['green', 'ocean', 'gold'] },
        { name: 'icon', label: 'Material Icon Name', placeholder: 'language' },
        { name: 'title', label: 'Service Title', required: true },
        { name: 'description', label: 'Description', type: 'textarea', required: true },
        { name: 'bullets', label: 'Bullet Points (one per line)', type: 'lines' },
        { name: 'stack', label: 'Tech Stack', placeholder: 'HTML5 · CSS3 · JS · PHP' },
        { name: 'sort_order', label: 'Sort Order', type: 'number', default: 1 },
        { name: 'is_visible', label: 'Visible on Public Site', type: 'checkbox', default: true }
      ]
    },
    case_studies: {
      singular: 'Case Study',
      columns: [
        { key: 'image_url', label: 'Image', type: 'thumb' },
        { key: 'case_label', label: 'Case', mono: true },
        { key: 'title', label: 'Title', bold: true },
        { key: 'category', label: 'Category', mono: true },
        { key: 'demo_url', label: 'Project Link', type: 'case_link' },
        { key: 'is_visible', label: 'Status', type: 'bool_vis' }
      ],
      fields: [
        { name: 'case_label', label: 'Case Label', placeholder: 'CASE 01', required: true },
        { name: 'title', label: 'Project Title', required: true },
        { name: 'slug', label: 'URL Slug', placeholder: 'champion-tour' },
        { name: 'category', label: 'Category', type: 'select', options: ['tourism', 'marketplace', 'business', 'community', 'engineering'] },
        { name: 'badges', label: 'Badges (comma or line separated)', type: 'lines' },
        { name: 'summary', label: 'Summary', type: 'textarea', required: true },
        { name: 'problem', label: 'Business Problem', type: 'textarea' },
        { name: 'solution', label: 'Engineering Solution', type: 'textarea' },
        { name: 'features', label: 'Core Features (one per line)', type: 'lines' },
        { name: 'stack', label: 'Tech Stack', placeholder: 'PHP · MySQL · JS' },
        { name: 'status', label: 'Project Status', placeholder: 'PORTFOLIO ARCHIVE' },
        { name: 'domain', label: 'Display Domain', placeholder: 'project.jnology.tz' },
        { name: 'demo_url', label: 'Project Link / Live URL', placeholder: 'https://your-project.com' },
        { name: 'show_link', label: 'Show Project Link on User Site (uncheck to hide)', type: 'checkbox', default: true },
        { name: 'image_url', label: 'Screenshot Image URL', type: 'image_upload' },
        { name: 'image_caption', label: 'Figure Caption' },
        { name: 'sort_order', label: 'Sort Order', type: 'number', default: 1 },
        { name: 'is_visible', label: 'Visible on Public Site', type: 'checkbox', default: true }
      ]
    },
    verifications: {
      singular: 'Verification',
      columns: [
        { key: 'record_code', label: 'Record', mono: true },
        { key: 'client_name', label: 'Client', bold: true },
        { key: 'organization', label: 'Organization' },
        { key: 'badge', label: 'Badge', mono: true },
        { key: 'is_visible', label: 'Status', type: 'bool_vis' }
      ],
      fields: [
        { name: 'record_code', label: 'Record Code', placeholder: 'RECORD / VER-01', required: true },
        { name: 'badge', label: 'Badge Label', placeholder: 'VERIFIED', required: true },
        { name: 'tone', label: 'Tone', type: 'select', options: ['green', 'ocean', 'gold'] },
        { name: 'quote', label: 'Client Verification Statement', type: 'textarea', required: true },
        { name: 'client_name', label: 'Client Name', required: true },
        { name: 'organization', label: 'Organization' },
        { name: 'position', label: 'Position / Role' },
        { name: 'project_ref', label: 'Project Relationship' },
        { name: 'record_date', label: 'Date', placeholder: '2026' },
        { name: 'sort_order', label: 'Sort Order', type: 'number', default: 1 },
        { name: 'is_visible', label: 'Visible on Public Site', type: 'checkbox', default: true }
      ]
    },
    directory_entries: {
      singular: 'Directory Entry',
      columns: [
        { key: 'image_url', label: 'Image', type: 'thumb' },
        { key: 'display_id', label: 'ID', mono: true },
        { key: 'dir_name', label: 'Directory', bold: true, mono: true },
        { key: 'tree_tag', label: 'Tag', mono: true },
        { key: 'category', label: 'Category' },
        { key: 'is_visible', label: 'Status', type: 'bool_vis' }
      ],
      fields: [
        { name: 'entry_key', label: 'Unique Key', placeholder: 'champion-tour', required: true },
        { name: 'display_id', label: 'Display ID', placeholder: 'ID: PRJ-01', required: true },
        { name: 'dir_name', label: 'Directory Name', placeholder: 'champion-tour/', required: true },
        { name: 'tree_tag', label: 'Tree Tag', placeholder: 'TOURISM PLATFORM' },
        { name: 'tone', label: 'Tree Color', type: 'select', options: ['green', 'ocean', 'gold'] },
        { name: 'status', label: 'Status Label', placeholder: 'PORTFOLIO ARCHIVE' },
        { name: 'description', label: 'Description', type: 'textarea', required: true },
        { name: 'category', label: 'Category' },
        { name: 'stack', label: 'Tech Stack' },
        { name: 'updated_label', label: 'Updated Year', placeholder: '2026' },
        { name: 'repo_info', label: 'Repository Info', placeholder: 'Available on request' },
        { name: 'target_link', label: 'Inspect Target Link', placeholder: '#case-champion-tour' },
        { name: 'image_url', label: 'Project Image / Screenshot', type: 'image_upload' },
        { name: 'sort_order', label: 'Sort Order', type: 'number', default: 1 },
        { name: 'is_visible', label: 'Visible on Public Site', type: 'checkbox', default: true }
      ]
    },
    engagements: {
      singular: 'Engagement Model',
      columns: [
        { key: 'code', label: 'Code', mono: true },
        { key: 'title', label: 'Title', bold: true },
        { key: 'price_tzs', label: 'TZS Rate', mono: true },
        { key: 'price_usd', label: 'USD Rate', mono: true },
        { key: 'is_visible', label: 'Status', type: 'bool_vis' }
      ],
      fields: [
        { name: 'code', label: 'Code', placeholder: 'ENG-01', required: true },
        { name: 'badge', label: 'Badge', placeholder: 'ADVISORY', required: true },
        { name: 'tone', label: 'Tone', type: 'select', options: ['green', 'ocean', 'gold'] },
        { name: 'title', label: 'Engagement Title', required: true },
        { name: 'description', label: 'Description', type: 'textarea', required: true },
        { name: 'deliverables', label: 'Deliverables', type: 'textarea' },
        { name: 'ideal_client', label: 'Ideal Client', type: 'textarea' },
        { name: 'price_tzs', label: 'Price / Rate (TZS)', placeholder: 'From TZS 350,000 / scope' },
        { name: 'price_usd', label: 'Price / Rate (USD)', placeholder: 'From USD 150 / scope' },
        { name: 'cta_label', label: 'Button Label', placeholder: 'DISCUSS YOUR PROJECT' },
        { name: 'service_select', label: 'Pre-selected Service in Form' },
        { name: 'is_featured', label: 'Featured Dark Card', type: 'checkbox', default: false },
        { name: 'sort_order', label: 'Sort Order', type: 'number', default: 1 },
        { name: 'is_visible', label: 'Visible on Public Site', type: 'checkbox', default: true }
      ]
    },
    skills: {
      singular: 'Skill Category',
      columns: [
        { key: 'cat_code', label: 'Category Code', mono: true },
        { key: 'title', label: 'Title', bold: true },
        { key: 'icon', label: 'Icon', mono: true },
        { key: 'is_visible', label: 'Status', type: 'bool_vis' }
      ],
      fields: [
        { name: 'cat_code', label: 'Category Code', placeholder: 'CAT-01 / FRONTEND', required: true },
        { name: 'tone', label: 'Tone', type: 'select', options: ['green', 'ocean', 'gold'] },
        { name: 'icon', label: 'Material Icon', placeholder: 'web' },
        { name: 'title', label: 'Title', required: true },
        { name: 'description', label: 'Description', type: 'textarea', required: true },
        { name: 'tags', label: 'Skill Tags (one per line)', type: 'lines' },
        { name: 'sort_order', label: 'Sort Order', type: 'number', default: 1 },
        { name: 'is_visible', label: 'Visible on Public Site', type: 'checkbox', default: true }
      ]
    },
    inquiries: {
      singular: 'Inquiry',
      noCreate: true,
      columns: [
        { key: 'id', label: 'ID', mono: true },
        { key: 'name', label: 'Client', bold: true },
        { key: 'email', label: 'Email', mono: true },
        { key: 'service', label: 'Service' },
        { key: 'status', label: 'Status', type: 'inq_status' },
        { key: 'email_status', label: 'Alert', type: 'email_status' },
        { key: 'created_at', label: 'Received', type: 'date' }
      ],
      fields: [
        { name: 'name', label: 'Client Name', required: true },
        { name: 'email', label: 'Email', required: true },
        { name: 'phone', label: 'Phone' },
        { name: 'service', label: 'Service Required', required: true },
        { name: 'budget', label: 'Budget' },
        { name: 'currency', label: 'Currency', type: 'select', options: ['TZS', 'USD'] },
        { name: 'message', label: 'Project Description', type: 'textarea', required: true },
        { name: 'status', label: 'Workflow Status', type: 'select', options: ['new', 'read', 'in_progress', 'replied', 'archived'] },
        { name: 'admin_notes', label: 'Internal Admin Notes', type: 'textarea' }
      ]
    },
    code_snippets: {
      singular: 'Code Snippet',
      columns: [
        { key: 'title', label: 'Title', bold: true },
        { key: 'language', label: 'Lang', mono: true },
        { key: 'inject_location', label: 'Inject', mono: true },
        { key: 'is_active', label: 'Active', type: 'bool_active' },
        { key: 'is_selected', label: 'Selected', type: 'bool_selected' }
      ],
      fields: [
        { name: 'title', label: 'Snippet Title', required: true },
        { name: 'slug', label: 'Slug', placeholder: 'custom-snippet' },
        { name: 'language', label: 'Language', type: 'select', options: ['html', 'css', 'javascript', 'json', 'sql', 'php', 'markdown', 'text'] },
        { name: 'category', label: 'Category', placeholder: 'seo / ui / analytics' },
        { name: 'inject_location', label: 'Public Injection Target', type: 'select', options: ['none', 'head', 'body'] },
        { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'code', label: 'Code Content', type: 'code', required: true },
        { name: 'sort_order', label: 'Sort Order', type: 'number', default: 1 },
        { name: 'is_active', label: 'Active (Inject into Public Site)', type: 'checkbox', default: false },
        { name: 'is_selected', label: 'Mark as Selected Code', type: 'checkbox', default: true }
      ]
    },
    help_articles: {
      singular: 'Help Article',
      columns: [
        { key: 'code', label: 'Code', mono: true },
        { key: 'category', label: 'Category', mono: true },
        { key: 'question', label: 'Question / Topic', bold: true },
        { key: 'audience', label: 'Audience', mono: true },
        { key: 'is_visible', label: 'Status', type: 'bool_vis' }
      ],
      fields: [
        { name: 'code', label: 'Article Code', placeholder: 'HLP-01', required: true },
        { name: 'category', label: 'Category', placeholder: 'Client Engagement', required: true },
        { name: 'audience', label: 'Audience', type: 'select', options: ['both', 'public', 'admin'] },
        { name: 'question', label: 'Question / Topic', required: true },
        { name: 'answer', label: 'Detailed Answer / Guide', type: 'textarea', required: true },
        { name: 'sort_order', label: 'Sort Order', type: 'number', default: 1 },
        { name: 'is_visible', label: 'Published', type: 'checkbox', default: true }
      ]
    },
    payments: {
      singular: 'Payment',
      noCreate: true,
      columns: [
        { key: 'reference', label: 'Reference', mono: true },
        { key: 'customer_name', label: 'Payer', bold: true },
        { key: 'phone', label: 'Phone', mono: true },
        { key: 'provider', label: 'Network', mono: true },
        { key: 'amount', label: 'Amount (TZS)', mono: true },
        { key: 'status', label: 'Status', type: 'inq_status' },
        { key: 'created_at', label: 'Date', type: 'date' }
      ],
      fields: [
        { name: 'reference', label: 'Reference', required: true },
        { name: 'provider', label: 'Provider', type: 'select', options: ['mixx_by_yas', 'airtel_money', 'halopesa', 'mpesa'] },
        { name: 'purpose', label: 'Purpose' },
        { name: 'amount', label: 'Amount (TZS)', type: 'number', required: true },
        { name: 'phone', label: 'Phone' },
        { name: 'customer_name', label: 'Customer Name' },
        { name: 'customer_email', label: 'Customer Email' },
        { name: 'status', label: 'Status', type: 'select', options: ['pending', 'completed', 'failed', 'voided', 'expired'] },
        { name: 'failure_reason', label: 'Failure Reason / Notes', type: 'textarea' }
      ]
    }
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(msg, type = 'success') {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    const color = type === 'error'
      ? 'bg-error text-white border-red-400'
      : type === 'info'
        ? 'bg-dark-surface-elevated text-on-dark-surface border-ocean-blue'
        : 'bg-dark-surface-elevated text-on-dark-surface border-tanzania-green';
    el.className = `pointer-events-auto px-4 py-3 rounded-md border shadow-xl text-sm flex items-center justify-between gap-3 ${color}`;
    el.innerHTML = `<span>${esc(msg)}</span><button type="button" class="text-xs opacity-70 hover:opacity-100">✕</button>`;
    el.querySelector('button').addEventListener('click', () => el.remove());
    stack.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function saveStaticDb(dirty = true) {
    if (!staticDb) return;
    staticDb.generated_at = new Date().toISOString();
    localStorage.setItem(STATIC_STORAGE_KEY, JSON.stringify(staticDb));
    if (dirty) {
      staticDirty = true;
      const pubBtn = document.getElementById('publish-github-btn');
      if (pubBtn && ghAuth.token) {
        pubBtn.classList.add('ring-2', 'ring-tanzania-gold');
      }
    }
  }

  async function ensureStaticDb() {
    if (staticDb) return staticDb;
    const saved = localStorage.getItem(STATIC_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.settings) {
          staticDb = parsed;
          return staticDb;
        }
      } catch {
        // Fallback to fetch
      }
    }
    const resp = await fetch('data/site-data.json', { cache: 'no-store' });
    if (!resp.ok) throw new Error('Could not load data/site-data.json');
    staticDb = await resp.json();
    if (!Array.isArray(staticDb.audit_logs)) staticDb.audit_logs = [];
    if (!Array.isArray(staticDb.inquiries)) staticDb.inquiries = [];
    if (!Array.isArray(staticDb.media_files)) staticDb.media_files = [];
    saveStaticDb(false);
    return staticDb;
  }

  function recordStaticAudit(action, entityType, entityId, summary) {
    if (!staticDb) return;
    if (!Array.isArray(staticDb.audit_logs)) staticDb.audit_logs = [];
    staticDb.audit_logs.unshift({
      id: Date.now(),
      admin_name: ghAuth.token ? `GitHub (${ghAuth.repo})` : 'Draft Admin',
      action,
      entity_type: entityType,
      entity_id: String(entityId || ''),
      summary,
      ip: 'static-browser',
      created_at: new Date().toISOString()
    });
    if (staticDb.audit_logs.length > 150) staticDb.audit_logs.length = 150;
  }

  function staticFormatCode(colName, rows, fmt) {
    if (fmt === 'sql') {
      if (!rows.length) return `-- No rows selected for ${colName}`;
      const sqlLit = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
      const cols = Object.keys(rows[0]);
      return `-- JNOLOGY SQL Export for ${colName} (${rows.length} rows)\n` +
        rows.map((r) => `INSERT INTO ${colName} (${cols.join(', ')}) VALUES (${cols.map((c) => sqlLit(r[c])).join(', ')});`).join('\n');
    }
    if (fmt === 'html') {
      const head = `<!-- JNOLOGY Export: ${colName} (${rows.length} record(s)) -->\n`;
      if (colName === 'code_snippets') {
        return head + rows.map((r) => `<!-- [${r.id}] ${esc(r.title)} -->\n${r.code || ''}`).join('\n\n');
      }
      return head + rows.map((r) => `<article data-collection="${esc(colName)}" data-id="${r.id}">\n  <h3>${esc(r.title || r.dir_name || r.client_name || r.question || r.name || '')}</h3>\n  <p>${esc(r.description || r.summary || r.quote || r.answer || r.message || '')}</p>\n</article>`).join('\n\n');
    }
    return JSON.stringify(rows, null, 2);
  }

  async function publishToGitHub() {
    if (!ghAuth.token) {
      toast('Draft Mode: Connect a GitHub PAT or use Backup & Restore -> Download JSON.', 'info');
      return;
    }
    const dbObj = await ensureStaticDb();
    const apiBase = `https://api.github.com/repos/${ghAuth.repo}/contents/public/data/site-data.json`;
    const headers = {
      Authorization: `Bearer ${ghAuth.token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };

    let sha = undefined;
    const getResp = await fetch(`${apiBase}?ref=${encodeURIComponent(ghAuth.branch)}`, { headers });
    if (getResp.ok) {
      const meta = await getResp.json();
      sha = meta.sha;
    } else if (getResp.status !== 404) {
      const errData = await getResp.json().catch(() => ({}));
      throw new Error(errData.message || `GitHub fetch failed (${getResp.status})`);
    }

    const contentStr = JSON.stringify(dbObj, null, 2);
    const putResp = await fetch(apiBase, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `Update JNOLOGY portfolio data (${new Date().toISOString()})`,
        content: utf8ToBase64(contentStr),
        branch: ghAuth.branch,
        ...(sha ? { sha } : {})
      })
    });
    const putData = await putResp.json().catch(() => ({}));
    if (!putResp.ok) {
      throw new Error(putData.message || `GitHub publish failed (${putResp.status})`);
    }

    staticDirty = false;
    document.getElementById('publish-github-btn')?.classList.remove('ring-2', 'ring-tanzania-gold');
    recordStaticAudit('PUBLISH', 'github_pages', putData.commit?.sha?.slice(0, 7) || 'main', `Published public/data/site-data.json to ${ghAuth.repo}@${ghAuth.branch}`);
    saveStaticDb(false);
    toast('Published to GitHub! Pages will redeploy in ~30 seconds.');
  }

  async function staticApi(url, opts = {}) {
    const method = String(opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : {};
    const parsedUrl = new URL(url, window.location.origin);
    const pathname = parsedUrl.pathname;
    const dbObj = await ensureStaticDb();

    if (pathname === '/api/auth/logout') return { ok: true };
    if (pathname === '/api/auth/password') throw new Error('Password management applies to Node.js Server Mode. In GitHub Pages mode, revoke or rotate your GitHub PAT in GitHub Settings.');

    if (pathname === '/api/admin/monitor') {
      const jsonBytes = new TextEncoder().encode(JSON.stringify(dbObj)).length;
      const days = [];
      for (let i = 13; i >= 0; i -= 1) {
        days.push({ day: new Date(Date.now() - i * 86400000).toISOString().slice(0, 10), views: 0, uniques: 0, inquiries: 0 });
      }
      return {
        ok: true,
        server: {
          status: 'static-pages',
          nodeVersion: ghAuth.token ? `GitHub (${ghAuth.repo})` : 'Static Draft Mode',
          platform: 'GitHub Pages Static',
          hostname: window.location.hostname || 'localhost',
          pid: 'STATIC',
          uptimeSeconds: 0,
          startedAt: dbObj.generated_at || new Date().toISOString(),
          totalRequests: 0,
          apiRequests: 0,
          error4xx: 0,
          error5xx: 0,
          latency: { avgMs: 0, p95Ms: 0, maxMs: 0 },
          memory: { rssMb: 0, heapUsedMb: 0, heapTotalMb: 0 },
          dbSizeBytes: jsonBytes
        },
        traffic: {
          viewsTotal: 0,
          viewsToday: 0,
          uniqueVisitorsTotal: 0,
          uniqueVisitorsToday: 0,
          dailySeries: days,
          deviceBreakdown: [{ device: 'Static Host (Use GA/GoatCounter snippet for traffic)', count: 1 }],
          topTargets: [],
          recentRequests: []
        },
        counts: {
          services: (dbObj.services || []).length,
          case_studies: (dbObj.case_studies || []).length,
          verifications: (dbObj.verifications || []).length,
          directory_entries: (dbObj.directory_entries || []).length,
          engagements: (dbObj.engagements || []).length,
          skills: (dbObj.skills || []).length,
          inquiries: (dbObj.inquiries || []).length,
          unread_inquiries: (dbObj.inquiries || []).filter((x) => x.status === 'new').length,
          code_snippets: (dbObj.code_snippets || []).length,
          active_snippets: (dbObj.code_snippets || []).filter((x) => Number(x.is_active) === 1 && x.inject_location !== 'none').length,
          help_articles: (dbObj.help_articles || []).length,
          media_files: (dbObj.media_files || []).length,
          admins: 1,
          active_sessions: 1
        },
        recentAudit: (dbObj.audit_logs || []).slice(0, 12),
        recentInquiries: (dbObj.inquiries || []).slice(0, 6)
      };
    }

    if (pathname === '/api/admin/audit') {
      if (method === 'GET') return { ok: true, items: dbObj.audit_logs || [] };
      if (method === 'DELETE') {
        dbObj.audit_logs = [];
        recordStaticAudit('CLEAR', 'audit_logs', '', 'Cleared local audit history');
        saveStaticDb();
        return { ok: true };
      }
    }

    if (pathname === '/api/admin/settings' && method === 'GET') {
      return { ok: true, settings: dbObj.settings || {} };
    }

    const sMatch = /^\/api\/admin\/settings\/([a-z_]+)$/.exec(pathname);
    if (sMatch && method === 'PUT') {
      const grp = sMatch[1];
      dbObj.settings[grp] = { ...(dbObj.settings[grp] || {}), ...body };
      recordStaticAudit('UPDATE', 'site_settings', grp, `Updated settings "${grp}"`);
      saveStaticDb();
      return { ok: true, group: grp, value: dbObj.settings[grp] };
    }

    if (pathname === '/api/admin/media' && method === 'GET') {
      return { ok: true, items: dbObj.media_files || [] };
    }

    if (pathname === '/api/admin/upload' && method === 'POST') {
      const filename = String(body.filename || 'image.png').replace(/[^a-zA-Z0-9._-]/g, '-');
      const dataUrl = String(body.dataBase64 || '');
      let url = dataUrl;

      if (ghAuth.token) {
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        const uniqueName = `${Date.now()}-${filename}`;
        const repoPath = `public/uploads/${uniqueName}`;
        const ghRes = await fetch(`https://api.github.com/repos/${ghAuth.repo}/contents/${repoPath}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${ghAuth.token}`,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            message: `Upload media ${uniqueName} via JNOLOGY Admin`,
            content: b64,
            branch: ghAuth.branch
          })
        });
        if (!ghRes.ok) {
          const e = await ghRes.json().catch(() => ({}));
          throw new Error(e.message || 'GitHub image upload failed');
        }
        url = `uploads/${uniqueName}`;
      }

      const item = {
        id: Date.now(),
        filename,
        original_name: filename,
        mime_type: body.mimeType || 'image/png',
        size_bytes: Math.round(dataUrl.length * 0.75),
        url,
        alt_text: body.alt_text || filename,
        created_at: new Date().toISOString()
      };
      if (!Array.isArray(dbObj.media_files)) dbObj.media_files = [];
      dbObj.media_files.unshift(item);
      recordStaticAudit('UPLOAD', 'media_files', item.id, `Added media ${filename}`);
      saveStaticDb();
      return { ok: true, item, url };
    }

    const mDel = /^\/api\/admin\/media\/(\d+)$/.exec(pathname);
    if (mDel && method === 'DELETE') {
      const id = Number.parseInt(mDel[1], 10);
      dbObj.media_files = (dbObj.media_files || []).filter((m) => m.id !== id);
      saveStaticDb();
      return { ok: true };
    }

    if (pathname === '/api/admin/admins' || pathname === '/api/admin/sessions') {
      return {
        ok: true,
        items: pathname.endsWith('admins')
          ? [{ id: 1, full_name: 'GitHub Pages Admin', username: 'github_cms', email: ghAuth.repo, role: ghAuth.token ? 'github_pat' : 'draft_mode', is_active: 1 }]
          : [{ token: 'static', ip: 'browser', email: ghAuth.repo, token_preview: 'static-session', expires_at: 'Session Storage', is_current: true }]
      };
    }

    if (pathname === '/api/admin/backup' && method === 'GET') {
      return { ok: true, backup: dbObj };
    }

    if (pathname === '/api/admin/restore' && method === 'POST') {
      const backup = body.backup && body.backup.settings ? body.backup : body;
      if (!backup || !backup.settings) throw new Error('Invalid backup JSON');
      staticDb = backup;
      recordStaticAudit('RESTORE', 'system', '', 'Restored static site snapshot from JSON');
      saveStaticDb();
      return { ok: true };
    }

    const colMatch = /^\/api\/admin\/([a-z_]+)(?:\/(bulk-delete|bulk-update|export-code|\d+))?$/.exec(pathname);
    if (colMatch && COLLECTION_SCHEMAS[colMatch[1]]) {
      const colName = colMatch[1];
      const sub = colMatch[2];
      if (!Array.isArray(dbObj[colName])) dbObj[colName] = [];
      const list = dbObj[colName];

      if (!sub && method === 'GET') {
        const q = (parsedUrl.searchParams.get('q') || '').toLowerCase();
        const items = q
          ? list.filter((r) => JSON.stringify(r).toLowerCase().includes(q))
          : list;
        return { ok: true, items };
      }

      if (!sub && method === 'POST') {
        const nextId = list.reduce((mx, r) => Math.max(mx, Number(r.id || 0)), 0) + 1;
        const now = new Date().toISOString();
        const newItem = { id: nextId, ...body, created_at: now, updated_at: now };
        list.push(newItem);
        recordStaticAudit('CREATE', colName, nextId, `Created ${colName} #${nextId}`);
        saveStaticDb();
        return { ok: true, item: newItem };
      }

      if (sub === 'bulk-delete' && method === 'POST') {
        const idSet = new Set(body.ids || []);
        const before = list.length;
        dbObj[colName] = list.filter((r) => !idSet.has(r.id));
        const deleted = before - dbObj[colName].length;
        recordStaticAudit('BULK_DELETE', colName, '', `Bulk deleted ${deleted} record(s) from ${colName}`);
        saveStaticDb();
        return { ok: true, deleted };
      }

      if (sub === 'bulk-update' && method === 'POST') {
        const idSet = new Set(body.ids || []);
        const patch = body.patch || {};
        let updated = 0;
        dbObj[colName] = list.map((r) => {
          if (!idSet.has(r.id)) return r;
          updated += 1;
          return { ...r, ...patch, updated_at: new Date().toISOString() };
        });
        recordStaticAudit('BULK_UPDATE', colName, '', `Bulk updated ${updated} record(s) in ${colName}`);
        saveStaticDb();
        return { ok: true, updated };
      }

      if (sub === 'export-code' && method === 'POST') {
        const idSet = new Set(body.ids || []);
        const rows = idSet.size ? list.filter((r) => idSet.has(r.id)) : list;
        const fmt = (body.format || 'json').toLowerCase();
        return {
          ok: true,
          collection: colName,
          format: fmt,
          count: rows.length,
          code: staticFormatCode(colName, rows, fmt)
        };
      }

      if (/^\d+$/.test(String(sub || ''))) {
        const id = Number.parseInt(sub, 10);
        const idx = list.findIndex((r) => r.id === id);
        if (idx === -1) throw new Error('Record not found');
        if (method === 'PUT') {
          list[idx] = { ...list[idx], ...body, updated_at: new Date().toISOString() };
          recordStaticAudit('UPDATE', colName, id, `Updated ${colName} #${id}`);
          saveStaticDb();
          return { ok: true, item: list[idx] };
        }
        if (method === 'DELETE') {
          list.splice(idx, 1);
          recordStaticAudit('DELETE', colName, id, `Deleted ${colName} #${id}`);
          saveStaticDb();
          return { ok: true };
        }
      }
    }

    throw new Error(`Unsupported static operation: ${method} ${pathname}`);
  }

  async function api(url, opts = {}) {
    if (isStaticMode) {
      return staticApi(url, opts);
    }
    const cleanUrl = url.replace(/^\//, '');
    const res = await fetch(cleanUrl, {
      credentials: 'same-origin',
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(opts.headers || {})
      }
    });
    const data = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
    if (res.status === 401 && currentAdmin) {
      currentAdmin = null;
      showLogin();
      throw new Error('Session expired. Please sign in again.');
    }
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function formatUptime(sec) {
    const s = Math.max(0, Number(sec || 0));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${rem}s`;
    if (m > 0) return `${m}m ${rem}s`;
    return `${rem}s`;
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function showLogin() {
    if (pollTimer) clearInterval(pollTimer);
    document.getElementById('admin-shell').setAttribute('hidden', '');
    document.getElementById('login-screen').removeAttribute('hidden');
    const loginForm = document.getElementById('login-form');
    const staticBox = document.getElementById('static-login-box');
    if (isStaticMode) {
      loginForm?.setAttribute('hidden', '');
      staticBox?.removeAttribute('hidden');
    } else {
      staticBox?.setAttribute('hidden', '');
      loginForm?.removeAttribute('hidden');
    }
  }

  function showShell(admin) {
    currentAdmin = admin;
    document.getElementById('login-screen').setAttribute('hidden', '');
    document.getElementById('admin-shell').removeAttribute('hidden');
    document.getElementById('sidebar-admin-name').textContent = admin.full_name || admin.username;
    document.getElementById('sidebar-admin-role').textContent = admin.role || 'admin';
    const pubBtn = document.getElementById('publish-github-btn');
    if (pubBtn) {
      if (isStaticMode) pubBtn.removeAttribute('hidden');
      else pubBtn.setAttribute('hidden', '');
    }

    const initialHash = (window.location.hash || '').replace(/^#/, '');
    const startView = VIEW_META[initialHash] ? initialHash : 'overview';
    navigate(startView);
  }

  function updateBulkBar() {
    const bar = document.getElementById('bulk-bar');
    const countEl = document.getElementById('bulk-count');
    if (!bar || !countEl) return;
    if (selectedIds.size > 0 && COLLECTION_SCHEMAS[currentView]) {
      countEl.textContent = String(selectedIds.size);
      bar.removeAttribute('hidden');
    } else {
      bar.setAttribute('hidden', '');
    }
  }

  function navigate(view) {
    if (!VIEW_META[view]) view = 'overview';
    currentView = view;
    selectedIds.clear();
    updateBulkBar();
    window.location.hash = view;

    const meta = VIEW_META[view];
    document.getElementById('view-title').textContent = meta.title;
    document.getElementById('view-subtitle').textContent = meta.sub;

    document.querySelectorAll('.nav-item').forEach((btn) => {
      if (btn.getAttribute('data-nav') === view) {
        btn.classList.add('bg-midnight-black', 'border-l-2', 'border-tanzania-green', 'text-white', 'font-semibold');
      } else {
        btn.classList.remove('bg-midnight-black', 'border-l-2', 'border-tanzania-green', 'text-white', 'font-semibold');
      }
    });

    // Close mobile sidebar
    const sidebar = document.getElementById('admin-sidebar');
    if (sidebar && window.innerWidth < 1024) {
      sidebar.classList.add('-translate-x-full');
    }

    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }

    renderCurrentView();
    if (view === 'overview' || view === 'analytics') {
      pollTimer = setInterval(() => {
        if (currentAdmin && (currentView === 'overview' || currentView === 'analytics')) {
          renderCurrentView(true);
        }
      }, 6000);
    }
  }

  async function renderCurrentView(silent = false) {
    const container = document.getElementById('view-container');
    if (!container) return;
    if (!silent) {
      container.innerHTML = `<div class="p-8 text-center font-mono text-xs text-dark-muted">Loading ${esc(currentView)}...</div>`;
    }

    try {
      if (currentView === 'overview') return await renderOverview(container);
      if (currentView === 'analytics') return await renderAnalytics(container);
      if (currentView === 'audit') return await renderAudit(container);
      if (currentView === 'settings') return await renderSettings(container);
      if (currentView === 'media') return await renderMedia(container);
      if (currentView === 'security') return await renderSecurity(container);
      if (currentView === 'backup') return await renderBackup(container);
      if (currentView === 'help_center') return await renderHelpCenter(container);
      if (COLLECTION_SCHEMAS[currentView]) return await renderCollection(container, currentView);
    } catch (err) {
      container.innerHTML = `<div class="p-6 bg-error/15 border border-error rounded-md text-sm text-red-200">${esc(err.message)}</div>`;
    }
  }

  function updatePulse(snap) {
    if (!snap || !snap.server) return;
    const pulse = document.getElementById('pulse-text');
    if (pulse) {
      if (isStaticMode) {
        pulse.textContent = ghAuth.token ? 'STATIC · GITHUB PAGES' : 'STATIC · DRAFT MODE';
      } else {
        pulse.textContent = `ONLINE · ${formatUptime(snap.server.uptimeSeconds)} · ${snap.server.latency.avgMs}ms`;
      }
    }
    const badge = document.getElementById('sidebar-unread-badge');
    if (badge && snap.counts) {
      const n = Number(snap.counts.unread_inquiries || 0);
      if (n > 0) {
        badge.textContent = String(n);
        badge.removeAttribute('hidden');
      } else {
        badge.setAttribute('hidden', '');
      }
    }
  }

  function buildSeriesChartSvg(series) {
    if (!Array.isArray(series) || !series.length) return '';
    const maxViews = Math.max(4, ...series.map((d) => d.views));
    const w = 640;
    const h = 180;
    const padX = 16;
    const padY = 20;
    const barW = Math.floor((w - padX * 2) / series.length) - 6;

    const bars = series.map((d, i) => {
      const x = padX + i * ((w - padX * 2) / series.length);
      const bh = Math.round(((d.views / maxViews) * (h - padY * 2)));
      const y = h - padY - bh;
      const ih = Math.min(bh, Math.round(((d.inquiries / maxViews) * (h - padY * 2))));
      return `
        <g>
          <title>${esc(d.day)}: ${d.views} views, ${d.uniques} unique, ${d.inquiries} inquiries</title>
          <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, bh)}" rx="2" fill="#159B55" opacity="0.85"></rect>
          ${d.inquiries > 0 ? `<rect x="${x}" y="${h - padY - ih}" width="${barW}" height="${Math.max(3, ih)}" rx="2" fill="#EBC044"></rect>` : ''}
          ${i % 2 === 0 ? `<text x="${x + barW / 2}" y="${h - 4}" text-anchor="middle" fill="#A5ACB7" font-size="9" font-family="JetBrains Mono, monospace">${esc(d.day.slice(5))}</text>` : ''}
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${w} ${h}" class="w-full h-44">
        <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="#2A3542" stroke-width="1"></line>
        ${bars}
      </svg>
    `;
  }

  async function renderOverview(container) {
    const snap = await api('/api/admin/monitor');
    updatePulse(snap);
    const { server, traffic, counts, recentAudit, recentInquiries } = snap;

    container.innerHTML = `
      <div class="flex flex-col gap-6">
        <!-- Top KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div class="bg-dark-surface border border-dark-border rounded-md p-4">
            <div class="flex items-center justify-between text-xs font-mono text-dark-muted">
              <span>SERVER HEALTH</span>
              <span class="px-2 py-0.5 rounded-sm bg-tanzania-green/20 text-tanzania-green">ONLINE</span>
            </div>
            <div class="font-display text-2xl font-bold mt-2">${formatUptime(server.uptimeSeconds)}</div>
            <div class="font-mono text-xs text-dark-muted mt-1">PID ${server.pid} · ${esc(server.nodeVersion)} · Avg ${server.latency.avgMs}ms</div>
          </div>

          <div class="bg-dark-surface border border-dark-border rounded-md p-4">
            <div class="flex items-center justify-between text-xs font-mono text-dark-muted">
              <span>MEMORY &amp; DATABASE</span>
              <span class="material-symbols-outlined text-ocean-blue text-lg">storage</span>
            </div>
            <div class="font-display text-2xl font-bold mt-2">${server.memory.rssMb} MB <span class="text-sm font-normal text-dark-muted">RSS</span></div>
            <div class="font-mono text-xs text-dark-muted mt-1">Heap ${server.memory.heapUsedMb}/${server.memory.heapTotalMb} MB · DB ${formatBytes(server.dbSizeBytes)}</div>
          </div>

          <div class="bg-dark-surface border border-dark-border rounded-md p-4">
            <div class="flex items-center justify-between text-xs font-mono text-dark-muted">
              <span>PORTFOLIO VIEWS</span>
              <span class="material-symbols-outlined text-tanzania-green text-lg">visibility</span>
            </div>
            <div class="font-display text-2xl font-bold mt-2">${traffic.viewsTotal} <span class="text-sm font-normal text-tanzania-green">(${traffic.viewsToday} today)</span></div>
            <div class="font-mono text-xs text-dark-muted mt-1">${traffic.uniqueVisitorsTotal} unique visitors · ${server.totalRequests} HTTP reqs</div>
          </div>

          <div class="bg-dark-surface border border-dark-border rounded-md p-4">
            <div class="flex items-center justify-between text-xs font-mono text-dark-muted">
              <span>INQUIRIES &amp; CONTENT</span>
              <span class="material-symbols-outlined text-tanzania-gold text-lg">inbox</span>
            </div>
            <div class="font-display text-2xl font-bold mt-2">${counts.inquiries} <span class="text-sm font-normal text-tanzania-gold">(${counts.unread_inquiries} new)</span></div>
            <div class="font-mono text-xs text-dark-muted mt-1">${counts.services} services · ${counts.case_studies} cases · ${counts.active_snippets} active injections</div>
          </div>
        </div>

        <!-- Traffic Chart + Quick Controls -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-8 bg-dark-surface border border-dark-border rounded-md p-5">
            <div class="flex items-center justify-between mb-3">
              <div>
                <h3 class="font-display font-bold text-base">14-Day Portfolio Views &amp; Inquiries</h3>
                <p class="font-mono text-[11px] text-dark-muted">Green = Page Views · Gold = Submitted Inquiries</p>
              </div>
              <button type="button" data-jump="analytics" class="font-mono text-xs text-ocean-blue hover:underline">FULL ANALYTICS →</button>
            </div>
            ${buildSeriesChartSvg(traffic.dailySeries)}
          </div>

          <div class="lg:col-span-4 bg-dark-surface border border-dark-border rounded-md p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 class="font-display font-bold text-base mb-3">Quick Control Actions</h3>
              <div class="grid grid-cols-2 gap-2 text-xs font-mono">
                <button type="button" data-jump="services" class="p-2.5 rounded-sm bg-midnight-black border border-dark-border hover:border-tanzania-green text-left">Services (${counts.services})</button>
                <button type="button" data-jump="case_studies" class="p-2.5 rounded-sm bg-midnight-black border border-dark-border hover:border-tanzania-green text-left">Cases (${counts.case_studies})</button>
                <button type="button" data-jump="inquiries" class="p-2.5 rounded-sm bg-midnight-black border border-dark-border hover:border-tanzania-gold text-left">Inquiries (${counts.inquiries})</button>
                <button type="button" data-jump="code_snippets" class="p-2.5 rounded-sm bg-midnight-black border border-dark-border hover:border-ocean-blue text-left">Code (${counts.code_snippets})</button>
                <button type="button" data-jump="help_articles" class="p-2.5 rounded-sm bg-midnight-black border border-dark-border hover:border-tanzania-green text-left">Help/FAQ (${counts.help_articles})</button>
                <button type="button" data-jump="backup" class="p-2.5 rounded-sm bg-midnight-black border border-dark-border hover:border-ocean-blue text-left">Backup DB</button>
              </div>
            </div>
            <div class="pt-3 border-t border-dark-border font-mono text-xs flex items-center justify-between text-dark-muted">
              <span>Errors: ${server.error4xx} (4xx) / ${server.error5xx} (5xx)</span>
              <span>Sessions: ${counts.active_sessions}</span>
            </div>
          </div>
        </div>

        <!-- Bottom Grid: Recent Inquiries + Recent Audit + Live Requests -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="bg-dark-surface border border-dark-border rounded-md p-5">
            <div class="flex items-center justify-between mb-3">
              <h3 class="font-display font-bold text-base">Recent Client Inquiries</h3>
              <button type="button" data-jump="inquiries" class="font-mono text-xs text-tanzania-green hover:underline">MANAGE ALL →</button>
            </div>
            ${recentInquiries.length ? `
              <div class="divide-y divide-dark-border text-sm">
                ${recentInquiries.map((inq) => `
                  <div class="py-2.5 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="font-semibold truncate">${esc(inq.name)} <span class="font-mono text-xs text-dark-muted">&lt;${esc(inq.email)}&gt;</span></div>
                      <div class="font-mono text-xs text-ocean-blue">${esc(inq.service)}</div>
                    </div>
                    <span class="px-2 py-0.5 rounded-sm font-mono text-[11px] uppercase ${inq.status === 'new' ? 'bg-tanzania-green text-on-tanzania-green font-bold' : 'bg-midnight-black border border-dark-border text-dark-muted'}">${esc(inq.status)}</span>
                  </div>
                `).join('')}
              </div>
            ` : `<p class="text-sm text-dark-muted">No inquiries received yet.</p>`}
          </div>

          <div class="bg-dark-surface border border-dark-border rounded-md p-5">
            <div class="flex items-center justify-between mb-3">
              <h3 class="font-display font-bold text-base">Recent Admin Audit Trail</h3>
              <button type="button" data-jump="audit" class="font-mono text-xs text-tanzania-gold hover:underline">VIEW ALL →</button>
            </div>
            ${recentAudit.length ? `
              <div class="divide-y divide-dark-border text-xs font-mono">
                ${recentAudit.slice(0, 6).map((a) => `
                  <div class="py-2 flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <span class="text-tanzania-green">${esc(a.action)}</span>
                      <span class="text-dark-muted"> [${esc(a.entity_type)}] </span>
                      <span class="text-on-dark-surface">${esc(a.summary)}</span>
                    </div>
                    <span class="text-dark-muted shrink-0">${esc(a.created_at.slice(11, 19))}</span>
                  </div>
                `).join('')}
              </div>
            ` : `<p class="text-sm text-dark-muted">No audit logs recorded yet.</p>`}
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-jump')));
    });
  }

  async function renderAnalytics(container) {
    const snap = await api('/api/admin/monitor');
    updatePulse(snap);
    const { server, traffic } = snap;

    container.innerHTML = `
      <div class="flex flex-col gap-6">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div class="bg-dark-surface border border-dark-border rounded-md p-4">
            <div class="font-mono text-xs text-dark-muted">TOTAL PAGE VIEWS</div>
            <div class="font-display text-2xl font-bold mt-1">${traffic.viewsTotal}</div>
          </div>
          <div class="bg-dark-surface border border-dark-border rounded-md p-4">
            <div class="font-mono text-xs text-dark-muted">TODAY VIEWS / UNIQUES</div>
            <div class="font-display text-2xl font-bold mt-1 text-tanzania-green">${traffic.viewsToday} / ${traffic.uniqueVisitorsToday}</div>
          </div>
          <div class="bg-dark-surface border border-dark-border rounded-md p-4">
            <div class="font-mono text-xs text-dark-muted">AVG / P95 LATENCY</div>
            <div class="font-display text-2xl font-bold mt-1 text-ocean-blue">${server.latency.avgMs} / ${server.latency.p95Ms} ms</div>
          </div>
          <div class="bg-dark-surface border border-dark-border rounded-md p-4">
            <div class="font-mono text-xs text-dark-muted">TOTAL / API REQUESTS</div>
            <div class="font-display text-2xl font-bold mt-1">${server.totalRequests} / ${server.apiRequests}</div>
          </div>
        </div>

        <div class="bg-dark-surface border border-dark-border rounded-md p-5">
          <h3 class="font-display font-bold text-base mb-3">14-Day Traffic &amp; Lead Trend</h3>
          ${buildSeriesChartSvg(traffic.dailySeries)}
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="bg-dark-surface border border-dark-border rounded-md p-5">
            <h3 class="font-display font-bold text-base mb-3">Device Breakdown</h3>
            <div class="flex flex-col gap-2 font-mono text-xs">
              ${(traffic.deviceBreakdown.length ? traffic.deviceBreakdown : [{ device: 'No traffic yet', count: 0 }]).map((d) => `
                <div class="flex items-center justify-between p-2.5 rounded-sm bg-midnight-black border border-dark-border">
                  <span class="uppercase">${esc(d.device)}</span>
                  <span class="text-tanzania-green font-bold">${d.count}</span>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="bg-dark-surface border border-dark-border rounded-md p-5">
            <h3 class="font-display font-bold text-base mb-3">Top Interactions &amp; Targets</h3>
            <div class="flex flex-col gap-2 font-mono text-xs">
              ${(traffic.topTargets.length ? traffic.topTargets : [{ event_type: '-', target: 'No events yet', count: 0 }]).map((t) => `
                <div class="flex items-center justify-between p-2.5 rounded-sm bg-midnight-black border border-dark-border">
                  <span><span class="text-ocean-blue">${esc(t.event_type)}</span> · ${esc(t.target)}</span>
                  <span class="text-tanzania-gold font-bold">${t.count}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="bg-dark-surface border border-dark-border rounded-md p-5">
          <h3 class="font-display font-bold text-base mb-3">Live HTTP Request Stream (Last 15)</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-left font-mono text-xs">
              <thead class="text-dark-muted border-b border-dark-border">
                <tr><th class="py-2 pr-3">Method</th><th class="py-2 pr-3">Path</th><th class="py-2 pr-3">Status</th><th class="py-2 pr-3">Latency</th><th class="py-2">Timestamp</th></tr>
              </thead>
              <tbody class="divide-y divide-dark-border">
                ${(traffic.recentRequests || []).map((r) => `
                  <tr>
                    <td class="py-2 pr-3 text-tanzania-gold">${esc(r.method)}</td>
                    <td class="py-2 pr-3">${esc(r.path)}</td>
                    <td class="py-2 pr-3 ${r.statusCode >= 400 ? 'text-error' : 'text-tanzania-green'}">${r.statusCode}</td>
                    <td class="py-2 pr-3">${r.latencyMs} ms</td>
                    <td class="py-2 text-dark-muted">${esc(r.at)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  async function renderAudit(container) {
    const data = await api('/api/admin/audit?limit=150');
    const items = data.items || [];

    container.innerHTML = `
      <div class="bg-dark-surface border border-dark-border rounded-md overflow-hidden">
        <div class="p-4 border-b border-dark-border flex flex-wrap items-center justify-between gap-3">
          <div class="font-mono text-xs text-dark-muted">Showing latest ${items.length} audit events</div>
          <button id="clear-audit-btn" type="button" class="px-3 py-1.5 rounded-sm bg-error text-white font-mono text-xs font-semibold hover:opacity-90">CLEAR AUDIT HISTORY</button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left font-mono text-xs">
            <thead class="bg-dark-surface-elevated text-dark-muted border-b border-dark-border">
              <tr>
                <th class="p-3">Time</th>
                <th class="p-3">Admin</th>
                <th class="p-3">Action</th>
                <th class="p-3">Entity</th>
                <th class="p-3">Summary</th>
                <th class="p-3">IP</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-dark-border">
              ${items.length ? items.map((r) => `
                <tr class="hover:bg-midnight-black/50">
                  <td class="p-3 text-dark-muted whitespace-nowrap">${esc(r.created_at.replace('T', ' ').slice(0, 19))}</td>
                  <td class="p-3">${esc(r.admin_name)}</td>
                  <td class="p-3 text-tanzania-green">${esc(r.action)}</td>
                  <td class="p-3 text-ocean-blue">${esc(r.entity_type)}${r.entity_id ? ` #${esc(r.entity_id)}` : ''}</td>
                  <td class="p-3">${esc(r.summary)}</td>
                  <td class="p-3 text-dark-muted">${esc(r.ip)}</td>
                </tr>
              `).join('') : `<tr><td colspan="6" class="p-6 text-center text-dark-muted">No audit logs found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const clearBtn = document.getElementById('clear-audit-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        openConfirm('Clear Audit History', 'Clear all existing audit log entries? A new CLEAR log entry will be recorded.', async () => {
          await api('/api/admin/audit', { method: 'DELETE', body: '{}' });
          toast('Audit history cleared');
          renderCurrentView();
        });
      });
    }
  }

  async function renderCollection(container, colName) {
    const schema = COLLECTION_SCHEMAS[colName];
    const searchVal = document.getElementById('col-search-input')?.value || '';
    const qs = searchVal ? `?q=${encodeURIComponent(searchVal)}` : '';
    const data = await api(`/api/admin/${colName}${qs}`);
    currentItems = data.items || [];

    const renderCell = (row, col) => {
      const val = row[col.key];
      if (col.type === 'bool_vis') {
        return val
          ? `<span class="px-2 py-0.5 rounded-sm bg-tanzania-green/20 text-tanzania-green font-mono text-[11px]">PUBLISHED</span>`
          : `<span class="px-2 py-0.5 rounded-sm bg-midnight-black border border-dark-border text-dark-muted font-mono text-[11px]">HIDDEN</span>`;
      }
      if (col.type === 'bool_active') {
        return val
          ? `<span class="px-2 py-0.5 rounded-sm bg-tanzania-green/20 text-tanzania-green font-mono text-[11px]">ACTIVE</span>`
          : `<span class="px-2 py-0.5 rounded-sm bg-midnight-black border border-dark-border text-dark-muted font-mono text-[11px]">INACTIVE</span>`;
      }
      if (col.type === 'bool_selected') {
        return val
          ? `<span class="px-2 py-0.5 rounded-sm bg-ocean-blue/20 text-ocean-blue font-mono text-[11px]">SELECTED</span>`
          : `<span class="px-2 py-0.5 rounded-sm bg-midnight-black border border-dark-border text-dark-muted font-mono text-[11px]">NO</span>`;
      }
      if (col.type === 'inq_status') {
        const st = String(val || '').toLowerCase();
        const cls = (st === 'new' || st === 'completed')
          ? 'bg-tanzania-green text-on-tanzania-green font-bold'
          : (st === 'replied' || st === 'pending')
            ? 'bg-ocean-blue/20 text-ocean-blue'
            : (st === 'failed' || st === 'voided' || st === 'expired')
              ? 'bg-error/20 text-red-200 border border-error'
              : 'bg-midnight-black border border-dark-border text-dark-muted';
        return `<span class="px-2 py-0.5 rounded-sm font-mono text-[11px] uppercase ${cls}">${esc(val)}</span>`;
      }
      if (col.type === 'email_status') {
        const st = String(val || 'pending').toLowerCase();
        const tip = row.email_error ? ` title="${esc(row.email_error)}"` : '';
        if (st === 'sent') {
          return `<span${tip} class="px-2 py-0.5 rounded-sm bg-tanzania-green/20 text-tanzania-green font-mono text-[11px]">SENT</span>`;
        }
        if (st === 'failed') {
          return `<span${tip} class="px-2 py-0.5 rounded-sm bg-error/20 text-red-200 border border-error font-mono text-[11px]">FAILED</span>`;
        }
        if (st === 'skipped_local') {
          return `<span${tip} class="px-2 py-0.5 rounded-sm bg-tanzania-gold/20 text-tanzania-gold font-mono text-[11px]">LOCAL</span>`;
        }
        return `<span${tip} class="px-2 py-0.5 rounded-sm bg-midnight-black border border-dark-border text-dark-muted font-mono text-[11px]">PENDING</span>`;
      }
      if (col.type === 'thumb') {
        if (val) {
          return `
            <button type="button" data-row-upload="${row.id}" title="Change Project Image" class="relative inline-flex items-center justify-center rounded-sm overflow-hidden border border-dark-border hover:border-tanzania-green bg-midnight-black w-16 h-10 shrink-0">
              <img src="${esc(val)}" alt="Project image" loading="eager" decoding="async" class="w-16 h-10 object-cover block">
            </button>
          `;
        }
        return `
          <button type="button" data-row-upload="${row.id}" title="Upload Project Image" class="inline-flex items-center justify-center gap-1 w-16 h-10 rounded-sm border border-dashed border-dark-border hover:border-ocean-blue text-ocean-blue font-mono text-[10px] shrink-0">
            <span class="material-symbols-outlined text-sm">add_a_photo</span>
            <span>UPLOAD</span>
          </button>
        `;
      }
      if (col.type === 'case_link') {
        if (!val) {
          return `<span class="px-2 py-0.5 rounded-sm bg-midnight-black border border-dark-border text-dark-muted font-mono text-[10px]">NO LINK</span>`;
        }
        const visible = Number(row.show_link ?? 1) === 1;
        return `
          <div class="inline-flex items-center gap-1.5">
            <a href="${esc(val)}" target="_blank" rel="noopener noreferrer" title="${esc(val)}" class="px-2 py-0.5 rounded-sm font-mono text-[10px] ${visible ? 'bg-tanzania-green/20 text-tanzania-green' : 'bg-tanzania-gold/20 text-tanzania-gold'} hover:underline">
              ${visible ? 'VISIBLE' : 'HIDDEN'}
            </a>
            <button type="button" data-toggle-case-link="${row.id}" data-next-show="${visible ? '0' : '1'}" title="${visible ? 'Hide link on user side' : 'Show link on user side'}" class="px-2 py-0.5 rounded-sm border border-dark-border bg-midnight-black font-mono text-[10px] text-dark-muted hover:text-white hover:border-ocean-blue">
              ${visible ? 'HIDE' : 'SHOW'}
            </button>
          </div>
        `;
      }
      if (col.type === 'date') {
        return `<span class="font-mono text-xs text-dark-muted">${esc(String(val || '').slice(0, 10))}</span>`;
      }
      return `<span class="${col.mono ? 'font-mono text-xs' : 'text-sm'} ${col.bold ? 'font-semibold text-white' : ''}">${esc(val)}</span>`;
    };

    let gatewayBannerHtml = '';
    if (colName === 'payments' && !isStaticMode) {
      try {
        const gw = await api('/api/admin/payments/snippe-health');
        gatewayBannerHtml = `
          <div class="bg-dark-surface border ${gw.connected ? 'border-tanzania-green/60' : 'border-error/60'} rounded-md p-4 flex flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="w-2.5 h-2.5 rounded-full ${gw.connected ? 'bg-tanzania-green' : 'bg-error'}"></span>
                <div>
                  <div class="font-display font-bold text-sm">Snippe Mobile Money Gateway: ${gw.connected ? 'CONNECTED &amp; VERIFIED' : 'KEY INVALID OR DISCONNECTED'}</div>
                  <div class="font-mono text-xs text-dark-muted">
                    Key: ${esc(gw.masked_key || 'Not set')} (${Number(gw.key_length || 0)} chars, source: ${esc(gw.source || 'none')}) · Mode: ${gw.livemode ? 'LIVE' : 'TEST'} · Balance: ${esc(gw.available_balance || 'N/A')} · Webhook Signing: ${gw.webhook_secret_configured ? 'ACTIVE' : 'NOT SET'}
                  </div>
                  <div class="font-mono text-[11px] text-ocean-blue mt-0.5">Webhook URL: ${esc(gw.webhook_url || '')}</div>
                  ${gw.error ? `<div class="font-mono text-xs text-red-300 mt-1">Gateway Error: ${esc(gw.error)}</div>` : ''}
                </div>
              </div>
              <span class="font-mono text-[11px] text-tanzania-gold">Yas · Airtel · Halotel · Vodacom</span>
            </div>
            <form id="snippe-key-form" class="pt-3 border-t border-dark-border flex flex-wrap items-center gap-2">
              <input id="snippe-key-input" type="password" placeholder="Snippe API key (snp_...)" class="flex-1 min-w-[200px] rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-tanzania-green focus:outline-none">
              <input id="snippe-wh-input" type="password" placeholder="Webhook Secret (whsec_..., optional)" class="flex-1 min-w-[200px] rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-ocean-blue focus:outline-none">
              <button type="submit" class="px-3.5 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-mono text-xs font-semibold hover:bg-primary-deep hover:text-white">VERIFY &amp; SAVE</button>
            </form>
          </div>
        `;
      } catch {
        gatewayBannerHtml = '';
      }
    } else if ((colName === 'directory_entries' || colName === 'case_studies') && !isStaticMode) {
      try {
        const cl = await api('/api/admin/cloud/status');
        gatewayBannerHtml = `
          <div class="bg-dark-surface border ${cl.configured ? 'border-tanzania-green/60' : 'border-tanzania-gold/60'} rounded-md p-4 flex flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="w-2.5 h-2.5 rounded-full ${cl.configured ? 'bg-tanzania-green' : 'bg-tanzania-gold'}"></span>
                <div>
                  <div class="font-display font-bold text-sm">
                    Permanent Image Lock: ${cl.configured ? 'CLOUD SYNC ACTIVE (SURVIVES REFRESH &amp; REDEPLOY)' : 'SQLITE ONLY (ADD GITHUB TOKEN FOR REDEPLOY LOCK)'}
                  </div>
                  <div class="font-mono text-xs text-dark-muted">
                    Locked Media: ${Number(cl.media_count || 0)} · Repo: ${esc(cl.repo)}@${esc(cl.branch)} · Attached images cannot be deleted accidentally.${cl.last_sync_at ? ` · Last sync: ${esc(cl.last_sync_at.replace('T', ' ').slice(0, 19))}` : ''}
                  </div>
                  ${cl.last_sync_error ? `<div class="font-mono text-[11px] text-red-300 mt-0.5">Last Sync Note: ${esc(cl.last_sync_error)}</div>` : ''}
                </div>
              </div>
              ${cl.configured ? `<button type="button" id="cloud-sync-now-btn" class="px-3 py-1.5 rounded-sm bg-tanzania-green text-on-tanzania-green font-mono text-xs font-semibold hover:bg-primary-deep hover:text-white">SYNC ALL TO CLOUD NOW</button>` : ''}
            </div>
            <form id="cloud-lock-form" class="pt-3 border-t border-dark-border flex flex-wrap items-center gap-2">
              <input id="cloud-token-input" type="password" placeholder="${cl.configured ? `GitHub Token (${esc(cl.masked_token)}) — paste new to update` : 'Paste GitHub Fine-Grained / Classic Token (Contents: Read & Write)'}" class="flex-1 min-w-[260px] rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-tanzania-green focus:outline-none">
              <button type="submit" class="px-3.5 py-2 rounded-sm bg-ocean-blue text-on-ocean-blue font-mono text-xs font-semibold hover:opacity-90">${cl.configured ? 'UPDATE TOKEN &amp; SYNC' : 'LOCK IMAGES PERMANENTLY'}</button>
            </form>
          </div>
        `;
      } catch {
        gatewayBannerHtml = '';
      }
    } else if (colName === 'inquiries' && !isStaticMode) {
      try {
        const em = await api('/api/admin/email/config');
        const hasHttps = em.web3forms_configured || em.brevo_configured || em.resend_configured || em.webhook_configured;
        const hasDedicated = hasHttps || em.smtp_configured;
        gatewayBannerHtml = `
          <div class="bg-dark-surface border ${hasHttps ? 'border-tanzania-green/60' : 'border-tanzania-gold/60'} rounded-md p-4 flex flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="w-2.5 h-2.5 rounded-full ${hasHttps ? 'bg-tanzania-green' : 'bg-tanzania-gold'}"></span>
                <div>
                  <div class="font-display font-bold text-sm">Inquiry Email Delivery &rarr; ${esc(em.recipient_email)}</div>
                  <div class="font-mono text-xs text-dark-muted">
                    Active Method: <span class="text-tanzania-green uppercase font-semibold">${esc(em.active_transport)}</span> · Web3Forms: ${em.web3forms_configured ? 'SET' : 'No'} · Resend: ${em.resend_configured ? 'SET' : 'No'} · Brevo: ${em.brevo_configured ? 'SET' : 'No'} · Webhook/Apps Script: ${em.webhook_configured ? 'SET' : 'No'} · SMTP: ${em.smtp_configured ? esc(em.smtp_user) : 'No'}
                  </div>
                  <div class="font-mono text-[11px] text-tanzania-gold mt-0.5">
                    Render Free Tier blocks SMTP ports 465/587. Use Port-443 HTTPS instead: <strong>Web3Forms Access Key</strong>, <strong>Resend / Brevo API Key</strong>, or <strong>Google Apps Script Webhook URL</strong>.
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" id="email-reset-btn" class="px-2.5 py-1.5 rounded-sm border border-dark-border text-dark-muted hover:text-error hover:border-error font-mono text-[11px]">RESET</button>
                <button type="button" id="email-test-btn" class="px-3 py-1.5 rounded-sm bg-ocean-blue text-on-ocean-blue font-mono text-xs font-semibold hover:opacity-90">SEND TEST EMAIL</button>
              </div>
            </div>
            <form id="email-config-form" class="pt-3 border-t border-dark-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <input id="em-recipient" type="email" value="${esc(em.recipient_email || '')}" placeholder="Your Email (e.g. jnology3@gmail.com)" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs text-on-midnight-black focus:border-tanzania-green focus:outline-none">
              <select id="em-provider" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-tanzania-green focus:outline-none">
                <option value="auto" ${em.provider === 'auto' ? 'selected' : ''}>Provider: Auto (HTTPS First)</option>
                <option value="web3forms" ${em.provider === 'web3forms' ? 'selected' : ''}>Web3Forms API (Free HTTPS)</option>
                <option value="webhook" ${em.provider === 'webhook' ? 'selected' : ''}>Google Apps Script / Webhook (Free Gmail HTTPS)</option>
                <option value="resend" ${em.provider === 'resend' ? 'selected' : ''}>Resend API (HTTPS)</option>
                <option value="brevo" ${em.provider === 'brevo' ? 'selected' : ''}>Brevo API (HTTPS)</option>
                <option value="smtp" ${em.provider === 'smtp' ? 'selected' : ''}>Custom SMTP (Paid / Non-Render)</option>
                <option value="formsubmit" ${em.provider === 'formsubmit' ? 'selected' : ''}>FormSubmit (Zero Config)</option>
              </select>
              <input id="em-web3forms-key" type="password" placeholder="${em.web3forms_configured ? 'Web3Forms Key (Saved)' : 'Web3Forms Access Key (web3forms.com)'}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-tanzania-green focus:outline-none">
              <input id="em-webhook-url" type="url" placeholder="${em.webhook_configured ? `Webhook URL (${esc(em.webhook_preview)})` : 'Google Apps Script / Webhook HTTPS URL'}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-tanzania-green focus:outline-none">
              <input id="em-resend-key" type="password" placeholder="${em.resend_configured ? 'Resend Key (Saved)' : 'Or Resend API Key (re_...)'}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-ocean-blue focus:outline-none">
              <input id="em-brevo-key" type="password" placeholder="${em.brevo_configured ? 'Brevo Key (Saved)' : 'Or Brevo API Key (xkeysib-...)'}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-ocean-blue focus:outline-none">
              <input id="em-smtp-user" type="email" value="${esc(em.smtp_user || '')}" placeholder="SMTP User (optional / local)" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs text-on-midnight-black focus:border-dark-border focus:outline-none">
              <input id="em-smtp-pass" type="password" placeholder="${em.smtp_pass_set ? `SMTP Pass (${esc(em.smtp_pass_masked)})` : 'SMTP App Password (optional / local)'}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-dark-border focus:outline-none">
              <div class="flex gap-2">
                <input id="em-smtp-host" type="text" value="${esc(em.smtp_host || 'smtp.gmail.com')}" placeholder="smtp.gmail.com" class="flex-1 rounded-sm bg-midnight-black border border-dark-border px-2.5 py-2 text-xs font-mono text-on-midnight-black focus:outline-none">
                <input id="em-smtp-port" type="number" value="${esc(em.smtp_port || 465)}" placeholder="465" class="w-16 rounded-sm bg-midnight-black border border-dark-border px-2 py-2 text-xs font-mono text-on-midnight-black focus:outline-none">
                <button type="submit" class="px-3.5 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-mono text-xs font-semibold hover:bg-primary-deep hover:text-white shrink-0">SAVE</button>
              </div>
            </form>
          </div>
        `;
      } catch {
        gatewayBannerHtml = '';
      }
    } else if ((colName === 'directory_entries' || colName === 'case_studies') && !isStaticMode) {
      try {
        const cl = await api('/api/admin/cloud/status');
        gatewayBannerHtml = `
          <div class="bg-dark-surface border ${cl.configured ? 'border-tanzania-green/60' : 'border-tanzania-gold/60'} rounded-md p-4 flex flex-col gap-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <span class="w-2.5 h-2.5 rounded-full ${cl.configured ? 'bg-tanzania-green' : 'bg-tanzania-gold'}"></span>
                <div>
                  <div class="font-display font-bold text-sm">
                    Permanent Image Lock: ${cl.configured ? 'CLOUD SYNC ACTIVE (SURVIVES REFRESH &amp; REDEPLOY)' : 'SQLITE ONLY (ADD GITHUB TOKEN FOR REDEPLOY LOCK)'}
                  </div>
                  <div class="font-mono text-xs text-dark-muted">
                    Locked Media: ${Number(cl.media_count || 0)} · Repo: ${esc(cl.repo)}@${esc(cl.branch)} · Attached images cannot be deleted accidentally.${cl.last_sync_at ? ` · Last sync: ${esc(cl.last_sync_at.replace('T', ' ').slice(0, 19))}` : ''}
                  </div>
                  ${cl.last_sync_error ? `<div class="font-mono text-[11px] text-red-300 mt-0.5">Last Sync Note: ${esc(cl.last_sync_error)}</div>` : ''}
                </div>
              </div>
              ${cl.configured ? `<button type="button" id="cloud-sync-now-btn" class="px-3 py-1.5 rounded-sm bg-tanzania-green text-on-tanzania-green font-mono text-xs font-semibold hover:bg-primary-deep hover:text-white">SYNC ALL TO CLOUD NOW</button>` : ''}
            </div>
            <form id="cloud-lock-form" class="pt-3 border-t border-dark-border flex flex-wrap items-center gap-2">
              <input id="cloud-token-input" type="password" placeholder="${cl.configured ? `GitHub Token (${esc(cl.masked_token)}) — paste new to update` : 'Paste GitHub Fine-Grained / Classic Token (Contents: Read & Write)'}" class="flex-1 min-w-[260px] rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-xs font-mono text-on-midnight-black focus:border-tanzania-green focus:outline-none">
              <button type="submit" class="px-3.5 py-2 rounded-sm bg-ocean-blue text-on-ocean-blue font-mono text-xs font-semibold hover:opacity-90">${cl.configured ? 'UPDATE TOKEN &amp; SYNC' : 'LOCK IMAGES PERMANENTLY'}</button>
            </form>
          </div>
        `;
      } catch {
        gatewayBannerHtml = '';
      }
    }

    container.innerHTML = `
      <div class="flex flex-col gap-4">
        ${gatewayBannerHtml}
        <!-- Toolbar -->
        <div class="bg-dark-surface border border-dark-border rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
            <input id="col-search-input" type="search" value="${esc(searchVal)}" placeholder="Search ${esc(schema.singular)} records..." class="w-full rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm text-on-midnight-black placeholder:text-dark-muted focus:border-tanzania-green focus:outline-none">
            <button id="col-search-btn" type="button" class="px-3 py-2 rounded-sm border border-dark-border bg-midnight-black font-mono text-xs hover:border-tanzania-green">FIND</button>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button id="col-export-all-btn" type="button" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border border-dark-border bg-midnight-black font-mono text-xs hover:border-ocean-blue">
              <span class="material-symbols-outlined text-sm text-ocean-blue">code</span>
              <span>VIEW ALL AS CODE</span>
            </button>
            ${!schema.noCreate ? `
              <button id="col-add-btn" type="button" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-xs hover:bg-primary-deep hover:text-white">
                <span class="material-symbols-outlined text-sm">add</span>
                <span>NEW ${esc(schema.singular.toUpperCase())}</span>
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Data Table -->
        <div class="bg-dark-surface border border-dark-border rounded-md overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left">
              <thead class="bg-dark-surface-elevated border-b border-dark-border font-mono text-[11px] text-dark-muted uppercase">
                <tr>
                  <th class="p-3 w-10"><input id="col-select-all" type="checkbox" class="rounded-sm bg-midnight-black border-dark-border text-tanzania-green focus:ring-tanzania-green"></th>
                  ${schema.columns.map((c) => `<th class="p-3">${esc(c.label)}</th>`).join('')}
                  <th class="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-dark-border">
                ${currentItems.length ? currentItems.map((row) => `
                  <tr class="hover:bg-midnight-black/50 ${selectedIds.has(row.id) ? 'bg-tanzania-green/5' : ''}">
                    <td class="p-3"><input type="checkbox" data-row-check="${row.id}" ${selectedIds.has(row.id) ? 'checked' : ''} class="row-checkbox rounded-sm bg-midnight-black border-dark-border text-tanzania-green focus:ring-tanzania-green"></td>
                    ${schema.columns.map((c) => `<td class="p-3">${renderCell(row, c)}</td>`).join('')}
                    <td class="p-3 text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-1.5">
                        ${(colName === 'directory_entries' || colName === 'case_studies') ? `<button type="button" data-row-upload="${row.id}" title="Upload / Change Project Image" class="p-1.5 rounded-sm border border-dark-border hover:border-tanzania-gold text-tanzania-gold"><span class="material-symbols-outlined text-base">add_a_photo</span></button>` : ''}
                        ${colName === 'inquiries' ? `<button type="button" data-row-resend-email="${row.id}" title="Send / Resend to My Email" class="p-1.5 rounded-sm border border-dark-border hover:border-tanzania-gold text-tanzania-gold"><span class="material-symbols-outlined text-base">forward_to_inbox</span></button>` : ''}
                        <button type="button" data-row-code="${row.id}" title="View Selected Code" class="p-1.5 rounded-sm border border-dark-border hover:border-ocean-blue text-ocean-blue"><span class="material-symbols-outlined text-base">code</span></button>
                        <button type="button" data-row-edit="${row.id}" title="Edit / Update" class="p-1.5 rounded-sm border border-dark-border hover:border-tanzania-green text-tanzania-green"><span class="material-symbols-outlined text-base">edit</span></button>
                        <button type="button" data-row-del="${row.id}" title="Delete" class="p-1.5 rounded-sm border border-dark-border hover:border-error text-error"><span class="material-symbols-outlined text-base">delete</span></button>
                      </div>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="${schema.columns.length + 2}" class="p-8 text-center text-sm text-dark-muted">No records match your filter.</td></tr>`}
              </tbody>
            </table>
          </div>
          ${(colName === 'directory_entries' || colName === 'case_studies') ? '<input id="row-quick-image-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">' : ''}
        </div>
      </div>
    `;

    // Wire search
    const searchInput = document.getElementById('col-search-input');
    const searchBtn = document.getElementById('col-search-btn');
    if (searchBtn) searchBtn.addEventListener('click', () => renderCollection(container, colName));
    if (searchInput) {
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') renderCollection(container, colName);
      });
    }

    // Wire Add New
    const addBtn = document.getElementById('col-add-btn');
    if (addBtn) addBtn.addEventListener('click', () => openEditorModal(colName, null));

    // Wire Export All Code
    const expAll = document.getElementById('col-export-all-btn');
    if (expAll) {
      expAll.addEventListener('click', () => {
        const ids = selectedIds.size > 0 ? Array.from(selectedIds) : currentItems.map((r) => r.id);
        openCodeInspector(colName, ids);
      });
    }

    // Wire Select All
    const selAll = document.getElementById('col-select-all');
    if (selAll) {
      selAll.checked = currentItems.length > 0 && currentItems.every((r) => selectedIds.has(r.id));
      selAll.addEventListener('change', () => {
        if (selAll.checked) currentItems.forEach((r) => selectedIds.add(r.id));
        else currentItems.forEach((r) => selectedIds.delete(r.id));
        container.querySelectorAll('.row-checkbox').forEach((cb) => { cb.checked = selAll.checked; });
        updateBulkBar();
      });
    }

    // Wire row checkboxes
    container.querySelectorAll('.row-checkbox').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = Number.parseInt(cb.getAttribute('data-row-check'), 10);
        if (cb.checked) selectedIds.add(id);
        else selectedIds.delete(id);
        updateBulkBar();
      });
    });

    // Wire Snippe API Key verify & save form (payments view)
    const snippeForm = document.getElementById('snippe-key-form');
    if (snippeForm) {
      snippeForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const keyInput = document.getElementById('snippe-key-input');
        const whInput = document.getElementById('snippe-wh-input');
        const api_key = keyInput ? keyInput.value.trim() : '';
        const webhook_secret = whInput ? whInput.value.trim() : '';
        if (!api_key && !webhook_secret) return;
        try {
          const res = await api('/api/admin/payments/snippe-key', {
            method: 'PUT',
            body: JSON.stringify({ api_key, webhook_secret })
          });
          if (keyInput) keyInput.value = '';
          if (whInput) whInput.value = '';
          toast(res.message || 'Snippe credentials verified and saved');
          renderCollection(container, colName);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    // Wire Inquiry Email Config & Test Email (inquiries view)
    const emailCfgForm = document.getElementById('email-config-form');
    if (emailCfgForm) {
      emailCfgForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const payload = {
            recipient_email: document.getElementById('em-recipient')?.value.trim(),
            provider: document.getElementById('em-provider')?.value,
            smtp_user: document.getElementById('em-smtp-user')?.value.trim(),
            smtp_host: document.getElementById('em-smtp-host')?.value.trim() || 'smtp.gmail.com',
            smtp_port: Number.parseInt(document.getElementById('em-smtp-port')?.value || '465', 10)
          };
          const passVal = document.getElementById('em-smtp-pass')?.value.trim();
          const w3Val = document.getElementById('em-web3forms-key')?.value.trim();
          const whUrl = document.getElementById('em-webhook-url')?.value.trim();
          const resendVal = document.getElementById('em-resend-key')?.value.trim();
          const brevoVal = document.getElementById('em-brevo-key')?.value.trim();
          if (passVal) payload.smtp_pass = passVal;
          if (w3Val) payload.web3forms_access_key = w3Val;
          if (whUrl) payload.email_webhook_url = whUrl;
          if (resendVal) payload.resend_api_key = resendVal;
          if (brevoVal) payload.brevo_api_key = brevoVal;

          const res = await api('/api/admin/email/config', {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
          toast(res.message || 'Email notification settings saved');
          renderCollection(container, colName);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    document.getElementById('email-reset-btn')?.addEventListener('click', () => {
      openConfirm('Reset Email Config', 'Clear saved email keys/passwords from Admin database?', async () => {
        await api('/api/admin/email/config', { method: 'PUT', body: JSON.stringify({ reset_email_secrets: true }) });
        toast('Email credentials cleared');
        renderCollection(container, colName);
      });
    });

    // Wire Permanent Cloud Lock form (directory_entries & case_studies)
    const cloudLockForm = document.getElementById('cloud-lock-form');
    if (cloudLockForm) {
      cloudLockForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tok = document.getElementById('cloud-token-input')?.value.trim();
        if (!tok) return;
        try {
          const res = await api('/api/admin/cloud/config', {
            method: 'PUT',
            body: JSON.stringify({ github_token: tok })
          });
          toast(res.message || 'Permanent Cloud Lock enabled & synced!');
          renderCollection(container, colName);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
    document.getElementById('cloud-sync-now-btn')?.addEventListener('click', async () => {
      try {
        const res = await api('/api/admin/cloud/sync', { method: 'POST', body: '{}' });
        toast(res.message || 'All images synced permanently to cloud!');
        renderCollection(container, colName);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    container.querySelectorAll('[data-toggle-case-link]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number.parseInt(btn.getAttribute('data-toggle-case-link'), 10);
        const nextShow = Number.parseInt(btn.getAttribute('data-next-show'), 10);
        try {
          await api(`/api/admin/${colName}/${id}`, {
            method: 'PUT',
            body: JSON.stringify({ show_link: nextShow })
          });
          toast(nextShow ? 'Project link is now visible to users' : 'Project link hidden from user site');
          renderCollection(container, colName);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    document.getElementById('email-test-btn')?.addEventListener('click', async () => {
      try {
        const res = await api('/api/admin/email/test', { method: 'POST', body: '{}' });
        toast(res.message || 'Test email sent!');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    container.querySelectorAll('[data-row-resend-email]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number.parseInt(btn.getAttribute('data-row-resend-email'), 10);
        try {
          const res = await api(`/api/admin/inquiries/${id}/resend-email`, { method: 'POST', body: '{}' });
          toast(res.message || `Inquiry #${id} sent to your email`);
          renderCollection(container, colName);
        } catch (err) {
          toast(err.message, 'error');
          renderCollection(container, colName);
        }
      });
    });

    // Wire row quick image upload (directory_entries & case_studies)
    let quickUploadTargetId = null;
    const quickImageInput = document.getElementById('row-quick-image-input');
    container.querySelectorAll('[data-row-upload]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!quickImageInput) return;
        quickUploadTargetId = Number.parseInt(btn.getAttribute('data-row-upload'), 10);
        quickImageInput.value = '';
        quickImageInput.click();
      });
    });
    if (quickImageInput) {
      quickImageInput.addEventListener('change', async () => {
        const file = quickImageInput.files && quickImageInput.files[0];
        const targetId = quickUploadTargetId;
        quickImageInput.value = '';
        quickUploadTargetId = null;
        if (!file || !targetId) return;
        try {
          const uploaded = await uploadWithCropper(file, { defaultPreset: 'wide', title: 'Crop Project Image (HD 16:9)' });
          if (!uploaded) return;
          await api(`/api/admin/${colName}/${targetId}`, {
            method: 'PUT',
            body: JSON.stringify({ image_url: uploaded.url })
          });
          toast('Project image saved permanently to database');
          renderCollection(container, colName);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    // Wire row edit/code/delete
    container.querySelectorAll('[data-row-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number.parseInt(btn.getAttribute('data-row-edit'), 10);
        const item = currentItems.find((x) => x.id === id);
        if (item) openEditorModal(colName, item);
      });
    });

    container.querySelectorAll('[data-row-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number.parseInt(btn.getAttribute('data-row-code'), 10);
        openCodeInspector(colName, [id]);
      });
    });

    container.querySelectorAll('[data-row-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number.parseInt(btn.getAttribute('data-row-del'), 10);
        openConfirm(`Delete ${schema.singular}`, `Delete record #${id} permanently from SQLite?`, async () => {
          await api(`/api/admin/${colName}/${id}`, { method: 'DELETE' });
          selectedIds.delete(id);
          updateBulkBar();
          toast(`${schema.singular} deleted`);
          renderCollection(container, colName);
        });
      });
    });
  }

  function openEditorModal(colName, existing) {
    const schema = COLLECTION_SCHEMAS[colName];
    const modal = document.getElementById('editor-modal');
    const titleEl = document.getElementById('editor-title');
    const form = document.getElementById('editor-form');
    if (!schema || !modal || !form) return;

    titleEl.textContent = existing ? `Edit ${schema.singular} #${existing.id}` : `Create New ${schema.singular}`;

    form.innerHTML = schema.fields.map((f) => {
      let val = existing ? existing[f.name] : (f.default !== undefined ? f.default : '');
      if (f.type === 'lines' && Array.isArray(val)) val = val.join('\n');

      if (f.type === 'checkbox') {
        const checked = existing ? Boolean(val) : Boolean(f.default);
        return `
          <label class="flex items-center gap-2.5 cursor-pointer py-1">
            <input type="checkbox" name="${esc(f.name)}" ${checked ? 'checked' : ''} class="rounded-sm bg-midnight-black border-dark-border text-tanzania-green focus:ring-tanzania-green">
            <span class="text-sm text-on-dark-surface">${esc(f.label)}</span>
          </label>
        `;
      }
      if (f.type === 'select') {
        return `
          <label class="flex flex-col gap-1">
            <span class="font-mono text-xs text-dark-muted uppercase">${esc(f.label)}</span>
            <select name="${esc(f.name)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm text-on-midnight-black focus:border-tanzania-green focus:outline-none">
              ${f.options.map((opt) => `<option value="${esc(opt)}" ${String(val) === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
            </select>
          </label>
        `;
      }
      if (f.type === 'textarea' || f.type === 'lines' || f.type === 'code') {
        return `
          <label class="flex flex-col gap-1">
            <span class="font-mono text-xs text-dark-muted uppercase">${esc(f.label)}</span>
            <textarea name="${esc(f.name)}" rows="${f.type === 'code' ? 10 : 3}" ${f.required ? 'required' : ''} class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 ${f.type === 'code' ? 'font-mono text-xs' : 'text-sm'} text-on-midnight-black focus:border-tanzania-green focus:outline-none">${esc(val)}</textarea>
          </label>
        `;
      }
      if (f.type === 'image_upload') {
        return `
          <div class="flex flex-col gap-1.5">
            <span class="font-mono text-xs text-dark-muted uppercase">${esc(f.label)}</span>
            <div class="flex items-center gap-2">
              <img data-preview-for="${esc(f.name)}" src="${esc(val || 'assets/image/jnology-logo.jpg')}" alt="Preview" class="w-12 h-9 rounded-sm object-cover border border-dark-border bg-midnight-black shrink-0 ${val ? '' : 'opacity-40'}">
              <input type="text" name="${esc(f.name)}" value="${esc(val)}" placeholder="/uploads/... or https://..." class="flex-1 rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm text-on-midnight-black focus:border-tanzania-green focus:outline-none">
              <label class="cursor-pointer px-3 py-2 rounded-sm bg-ocean-blue text-on-ocean-blue font-mono text-xs font-semibold hover:opacity-90 shrink-0">
                UPLOAD IMAGE
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-upload-target="${esc(f.name)}" class="hidden">
              </label>
            </div>
          </div>
        `;
      }
      return `
        <label class="flex flex-col gap-1">
          <span class="font-mono text-xs text-dark-muted uppercase">${esc(f.label)}</span>
          <input type="${f.type === 'number' ? 'number' : 'text'}" name="${esc(f.name)}" value="${esc(val)}" placeholder="${esc(f.placeholder || '')}" ${f.required ? 'required' : ''} class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm text-on-midnight-black focus:border-tanzania-green focus:outline-none">
        </label>
      `;
    }).join('');

    // Wire inline image uploader inside editor
    form.querySelectorAll('[data-upload-target]').forEach((fileInput) => {
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!file) return;
        const targetName = fileInput.getAttribute('data-upload-target');
        try {
          const isProjectCol = colName === 'case_studies' || colName === 'directory_entries';
          const uploaded = await uploadWithCropper(file, {
            defaultPreset: isProjectCol ? 'wide' : 'square',
            title: isProjectCol ? 'Crop Project Image (HD)' : 'Crop Image'
          });
          if (!uploaded) return;
          const inputEl = form.querySelector(`[name="${targetName}"]`);
          const prevEl = form.querySelector(`[data-preview-for="${targetName}"]`);
          if (inputEl) inputEl.value = uploaded.url;
          if (prevEl) {
            prevEl.src = uploaded.url;
            prevEl.classList.remove('opacity-40');
          }
          if (existing) {
            await api(`/api/admin/${colName}/${existing.id}`, {
              method: 'PUT',
              body: JSON.stringify({ [targetName]: uploaded.url })
            });
            existing[targetName] = uploaded.url;
            renderCurrentView(true);
            toast('Image uploaded & saved permanently to database!');
          } else {
            toast(`Uploaded ${uploaded.item.filename} — click Save Changes to attach to ${schema.singular}`);
          }
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    form.onsubmit = async (e) => {
      e.preventDefault();
      const payload = {};
      schema.fields.forEach((f) => {
        const el = form.elements[f.name];
        if (!el) return;
        if (f.type === 'checkbox') payload[f.name] = el.checked ? 1 : 0;
        else if (f.type === 'number') payload[f.name] = Number.parseInt(el.value || '0', 10);
        else if (f.type === 'lines') payload[f.name] = el.value.split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
        else payload[f.name] = el.value;
      });

      try {
        if (existing) {
          await api(`/api/admin/${colName}/${existing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
          toast(`${schema.singular} updated`);
        } else {
          await api(`/api/admin/${colName}`, { method: 'POST', body: JSON.stringify(payload) });
          toast(`${schema.singular} created`);
        }
        modal.setAttribute('hidden', '');
        renderCurrentView();
      } catch (err) {
        toast(err.message, 'error');
      }
    };

    modal.removeAttribute('hidden');
  }

  function openImageCropper(file, { defaultPreset = 'circle', title = 'Crop, Zoom & Position Image' } = {}) {
    return new Promise((resolve, reject) => {
      const modal = document.getElementById('crop-modal');
      const stage = document.getElementById('crop-stage');
      const preview = document.getElementById('crop-preview');
      const zoomSlider = document.getElementById('crop-zoom-slider');
      const zoomValEl = document.getElementById('crop-zoom-val');
      const dimEl = document.getElementById('crop-output-dim');
      const titleEl = document.getElementById('crop-modal-title');
      if (!modal || !stage || !preview) {
        resolve({ mode: 'original', file });
        return;
      }

      if (titleEl) titleEl.textContent = title;
      const STAGE = 340;
      const PRESETS = {
        circle: { w: 270, h: 270, outW: 800, outH: 800, circle: true },
        square: { w: 270, h: 270, outW: 800, outH: 800, circle: false },
        wide: { w: 304, h: 171, outW: 1600, outH: 900, circle: false },
        portrait: { w: 224, h: 280, outW: 1000, outH: 1250, circle: false }
      };

      let presetKey = PRESETS[defaultPreset] ? defaultPreset : 'circle';
      let zoom = 1;
      let rotation = 0;
      let offsetX = 0;
      let offsetY = 0;
      let img = new Image();
      let dragging = false;
      let lastX = 0;
      let lastY = 0;

      const getDims = () => {
        const p = PRESETS[presetKey];
        const oddRot = Math.abs(rotation / 90) % 2 === 1;
        const rotW = oddRot ? img.naturalHeight : img.naturalWidth;
        const rotH = oddRot ? img.naturalWidth : img.naturalHeight;
        const baseScale = Math.max(p.w / Math.max(1, rotW), p.h / Math.max(1, rotH));
        return { p, rotW, rotH, baseScale };
      };

      const clampOffsets = () => {
        if (!img.naturalWidth) return;
        const { p, rotW, rotH, baseScale } = getDims();
        const maxOx = Math.max(0, (rotW * baseScale * zoom - p.w) / 2);
        const maxOy = Math.max(0, (rotH * baseScale * zoom - p.h) / 2);
        offsetX = Math.max(-maxOx, Math.min(maxOx, offsetX));
        offsetY = Math.max(-maxOy, Math.min(maxOy, offsetY));
      };

      const draw = () => {
        if (!img.naturalWidth) return;
        clampOffsets();
        const { p, baseScale } = getDims();
        const ctx = stage.getContext('2d');
        ctx.clearRect(0, 0, STAGE, STAGE);
        ctx.fillStyle = '#111820';
        ctx.fillRect(0, 0, STAGE, STAGE);

        // Draw transformed image
        ctx.save();
        ctx.translate(STAGE / 2 + offsetX, STAGE / 2 + offsetY);
        ctx.rotate((rotation * Math.PI) / 180);
        const s = baseScale * zoom;
        ctx.scale(s, s);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        ctx.restore();

        // Darken outside crop frame (Facebook / TikTok studio mask)
        const fx = (STAGE - p.w) / 2;
        const fy = (STAGE - p.h) / 2;
        ctx.save();
        ctx.fillStyle = 'rgba(11, 16, 22, 0.72)';
        ctx.beginPath();
        ctx.rect(0, 0, STAGE, STAGE);
        if (p.circle) {
          ctx.arc(STAGE / 2, STAGE / 2, p.w / 2, 0, Math.PI * 2, true);
        } else {
          ctx.rect(fx + p.w, fy, -p.w, p.h);
        }
        ctx.fill();
        ctx.restore();

        // Crisp border & subtle rule-of-thirds guides
        ctx.save();
        ctx.strokeStyle = '#159B55';
        ctx.lineWidth = 2;
        if (p.circle) {
          ctx.beginPath();
          ctx.arc(STAGE / 2, STAGE / 2, p.w / 2, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeRect(fx, fy, p.w, p.h);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          for (let i = 1; i <= 2; i += 1) {
            ctx.beginPath();
            ctx.moveTo(fx + (p.w * i) / 3, fy);
            ctx.lineTo(fx + (p.w * i) / 3, fy + p.h);
            ctx.moveTo(fx, fy + (p.h * i) / 3);
            ctx.lineTo(fx + p.w, fy + (p.h * i) / 3);
            ctx.stroke();
          }
        }
        ctx.restore();

        // Update live preview thumbnail
        const pCtx = preview.getContext('2d');
        pCtx.clearRect(0, 0, preview.width, preview.height);
        pCtx.fillStyle = '#111820';
        pCtx.fillRect(0, 0, preview.width, preview.height);
        const pScale = Math.min(preview.width / p.w, preview.height / p.h);
        pCtx.save();
        pCtx.translate(preview.width / 2 + offsetX * pScale, preview.height / 2 + offsetY * pScale);
        pCtx.rotate((rotation * Math.PI) / 180);
        pCtx.scale(s * pScale, s * pScale);
        pCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        pCtx.restore();
        preview.classList.toggle('rounded-full', p.circle);
        preview.classList.toggle('rounded-sm', !p.circle);

        if (zoomValEl) zoomValEl.textContent = `${zoom.toFixed(2)}x`;
        if (dimEl) dimEl.textContent = `${p.outW} × ${p.outH} px`;
      };

      const setPreset = (key) => {
        presetKey = PRESETS[key] ? key : 'circle';
        modal.querySelectorAll('.crop-preset-btn').forEach((btn) => {
          const active = btn.getAttribute('data-crop-preset') === presetKey;
          btn.className = active
            ? 'crop-preset-btn px-2.5 py-1.5 rounded-sm font-mono text-[11px] border border-tanzania-green bg-tanzania-green/20 text-tanzania-green font-semibold'
            : 'crop-preset-btn px-2.5 py-1.5 rounded-sm font-mono text-[11px] border border-dark-border bg-midnight-black text-dark-muted hover:text-white';
        });
        draw();
      };

      const cleanup = () => {
        modal.setAttribute('hidden', '');
        stage.onpointerdown = null;
        stage.onpointermove = null;
        stage.onpointerup = null;
        stage.onpointercancel = null;
        stage.onwheel = null;
      };

      // Wire controls
      modal.querySelectorAll('.crop-preset-btn').forEach((btn) => {
        btn.onclick = () => setPreset(btn.getAttribute('data-crop-preset'));
      });

      if (zoomSlider) {
        zoomSlider.value = '1';
        zoomSlider.oninput = () => {
          zoom = Number.parseFloat(zoomSlider.value) || 1;
          draw();
        };
      }
      document.getElementById('crop-zoom-in').onclick = () => {
        zoom = Math.min(3.5, zoom + 0.15);
        if (zoomSlider) zoomSlider.value = String(zoom);
        draw();
      };
      document.getElementById('crop-zoom-out').onclick = () => {
        zoom = Math.max(1, zoom - 0.15);
        if (zoomSlider) zoomSlider.value = String(zoom);
        draw();
      };
      document.getElementById('crop-rot-left').onclick = () => {
        rotation = (rotation - 90) % 360;
        draw();
      };
      document.getElementById('crop-rot-right').onclick = () => {
        rotation = (rotation + 90) % 360;
        draw();
      };
      document.getElementById('crop-reset-btn').onclick = () => {
        zoom = 1;
        rotation = 0;
        offsetX = 0;
        offsetY = 0;
        if (zoomSlider) zoomSlider.value = '1';
        draw();
      };

      stage.onpointerdown = (e) => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        stage.setPointerCapture(e.pointerId);
      };
      stage.onpointermove = (e) => {
        if (!dragging) return;
        offsetX += e.clientX - lastX;
        offsetY += e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        draw();
      };
      stage.onpointerup = () => { dragging = false; };
      stage.onpointercancel = () => { dragging = false; };
      stage.onwheel = (e) => {
        e.preventDefault();
        zoom = Math.max(1, Math.min(3.5, zoom + (e.deltaY < 0 ? 0.1 : -0.1)));
        if (zoomSlider) zoomSlider.value = String(zoom);
        draw();
      };

      document.getElementById('crop-close-btn').onclick = () => { cleanup(); resolve(null); };
      document.getElementById('crop-cancel-btn').onclick = () => { cleanup(); resolve(null); };
      document.getElementById('crop-skip-btn').onclick = () => { cleanup(); resolve({ mode: 'original', file }); };
      document.getElementById('crop-confirm-btn').onclick = () => {
        const { p, baseScale } = getDims();
        const outCanvas = document.createElement('canvas');
        outCanvas.width = p.outW;
        outCanvas.height = p.outH;
        const oCtx = outCanvas.getContext('2d');
        oCtx.imageSmoothingEnabled = true;
        oCtx.imageSmoothingQuality = 'high';
        oCtx.fillStyle = '#111820';
        oCtx.fillRect(0, 0, p.outW, p.outH);

        const factor = p.outW / p.w;
        oCtx.save();
        oCtx.translate(p.outW / 2 + offsetX * factor, p.outH / 2 + offsetY * factor);
        oCtx.rotate((rotation * Math.PI) / 180);
        const s = baseScale * zoom * factor;
        oCtx.scale(s, s);
        oCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        oCtx.restore();

        const dataBase64 = outCanvas.toDataURL('image/jpeg', 0.95);
        const baseName = String(file.name || 'cropped').replace(/\.[^.]+$/, '');
        cleanup();
        resolve({ mode: 'cropped', filename: `${baseName}-cropped.jpg`, mimeType: 'image/jpeg', dataBase64 });
      };

      const reader = new FileReader();
      reader.onload = () => {
        img.onload = () => {
          setPreset(presetKey);
          modal.removeAttribute('hidden');
          draw();
        };
        img.onerror = () => reject(new Error('Could not decode selected image.'));
        img.src = String(reader.result || '');
      };
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
  }

  async function uploadWithCropper(file, cropOpts = {}) {
    const choice = await openImageCropper(file, cropOpts);
    if (!choice) return null;
    if (choice.mode === 'cropped') {
      return api('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: choice.filename,
          mimeType: choice.mimeType,
          dataBase64: choice.dataBase64,
          alt_text: choice.filename
        })
      });
    }
    return uploadImageFile(file);
  }

  async function uploadImageFile(file) {
    const dataBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
    return api('/api/admin/upload', {
      method: 'POST',
      body: JSON.stringify({
        filename: file.name,
        mimeType: file.type,
        dataBase64,
        alt_text: file.name
      })
    });
  }

  async function openCodeInspector(colName, ids) {
    codeModalCollection = colName;
    codeModalIds = ids;
    const modal = document.getElementById('code-modal');
    modal.removeAttribute('hidden');
    await loadCodeInspectorFormat(codeModalFormat);
  }

  async function loadCodeInspectorFormat(fmt) {
    codeModalFormat = fmt;
    document.querySelectorAll('.code-fmt-btn').forEach((b) => {
      if (b.getAttribute('data-code-fmt') === fmt) {
        b.classList.add('bg-tanzania-green', 'text-on-tanzania-green');
        b.classList.remove('text-dark-muted');
      } else {
        b.classList.remove('bg-tanzania-green', 'text-on-tanzania-green');
        b.classList.add('text-dark-muted');
      }
    });

    const outEl = document.getElementById('code-modal-output');
    const metaEl = document.getElementById('code-modal-meta');
    outEl.textContent = 'Generating code...';
    try {
      const data = await api(`/api/admin/${codeModalCollection}/export-code`, {
        method: 'POST',
        body: JSON.stringify({ ids: codeModalIds, format: fmt })
      });
      outEl.textContent = data.code || '';
      metaEl.textContent = `${data.collection} · ${data.count} record(s) · ${fmt.toUpperCase()}`;
    } catch (err) {
      outEl.textContent = `Error: ${err.message}`;
    }
  }

  async function renderSettings(container) {
    const data = await api('/api/admin/settings');
    currentSettings = data.settings || {};

    const tabs = [
      { id: 'hero', label: 'Hero & Brand' },
      { id: 'identity_card', label: 'Consultant ID Card' },
      { id: 'about', label: 'About & Entry History' },
      { id: 'contact', label: 'Contact & Footer' },
      { id: 'system', label: 'Visibility & System Modes' }
    ];

    container.innerHTML = `
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap gap-2 border-b border-dark-border pb-3">
          ${tabs.map((t) => `
            <button type="button" data-stab="${t.id}" class="stab-btn px-3.5 py-2 rounded-sm font-mono text-xs ${activeSettingsTab === t.id ? 'bg-tanzania-green text-on-tanzania-green font-semibold' : 'bg-dark-surface border border-dark-border text-dark-muted hover:text-white'}">${esc(t.label)}</button>
          `).join('')}
        </div>
        <div id="settings-panel" class="bg-dark-surface border border-dark-border rounded-md p-5"></div>
      </div>
    `;

    container.querySelectorAll('.stab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSettingsTab = btn.getAttribute('data-stab');
        renderSettings(container);
      });
    });

    const panel = document.getElementById('settings-panel');
    renderSettingsPanel(panel);
  }

  function renderSettingsPanel(panel) {
    if (activeSettingsTab === 'hero') {
      const brand = currentSettings.brand || {};
      const hero = currentSettings.hero || {};
      panel.innerHTML = `
        <form id="settings-hero-form" class="flex flex-col gap-4 max-w-3xl">
          <h3 class="font-display font-bold text-base">Brand &amp; Hero Configuration</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">BRAND NAME</span><input name="brand_name" value="${esc(brand.name)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">REGION LABEL</span><input name="brand_region" value="${esc(brand.region)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          </div>
          <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">TAGLINE</span><input name="brand_tagline" value="${esc(brand.tagline)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">HERO EYEBROW</span><input name="eyebrow" value="${esc(hero.eyebrow)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">HEADLINE PREFIX</span><input name="headline_prefix" value="${esc(hero.headline_prefix)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">HEADLINE HIGHLIGHT</span><input name="headline_highlight" value="${esc(hero.headline_highlight)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          </div>
          <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">HERO SUBTITLE</span><textarea name="subtitle" rows="3" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">${esc(hero.subtitle)}</textarea></label>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">META LOCATION</span><input name="meta_location" value="${esc(hero.meta_location)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">META SPECIALIZATION</span><input name="meta_specialization" value="${esc(hero.meta_specialization)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">META BRAND</span><input name="meta_brand" value="${esc(hero.meta_brand)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          </div>
          <div class="flex flex-col gap-1.5">
            <span class="font-mono text-xs text-dark-muted">PAGE TITLE ICON / HEADER LOGO</span>
            <div class="flex flex-wrap items-center gap-3 p-3 rounded-sm bg-midnight-black border border-dark-border">
              <img id="brand-logo-preview" src="${esc(brand.logo_url || 'assets/image/jnology-logo.jpg')}" alt="Brand Logo" class="w-12 h-12 rounded-full object-cover border border-tanzania-gold/70 shrink-0">
              <input name="logo_url" value="${esc(brand.logo_url || 'assets/image/jnology-logo.jpg')}" class="flex-1 min-w-[180px] rounded-sm bg-dark-surface border border-dark-border px-3 py-2 text-sm">
              <label class="cursor-pointer px-3 py-2 rounded-sm bg-ocean-blue text-on-ocean-blue font-mono text-xs font-semibold shrink-0 hover:opacity-90">
                UPLOAD &amp; CROP LOGO
                <input id="logo-upload-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">
              </label>
            </div>
          </div>
          <div><button type="submit" class="px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-sm">Save Brand &amp; Hero</button></div>
        </form>
      `;
      document.getElementById('logo-upload-input').addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        ev.target.value = '';
        if (!file) return;
        try {
          const up = await uploadWithCropper(file, { defaultPreset: 'circle', title: 'Crop Brand & Page Title Logo' });
          if (!up) return;
          document.querySelector('#settings-hero-form [name="logo_url"]').value = up.url;
          document.getElementById('brand-logo-preview').src = up.url;
          await api('/api/admin/settings/brand', { method: 'PUT', body: JSON.stringify({ logo_url: up.url }) });
          currentSettings.brand = { ...(currentSettings.brand || {}), logo_url: up.url };
          toast('Logo cropped, saved to database & live!');
        } catch (err) { toast(err.message, 'error'); }
      });
      document.getElementById('settings-hero-form').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        await api('/api/admin/settings/brand', {
          method: 'PUT',
          body: JSON.stringify({ name: f.brand_name.value, region: f.brand_region.value, tagline: f.brand_tagline.value, logo_url: f.logo_url.value })
        });
        await api('/api/admin/settings/hero', {
          method: 'PUT',
          body: JSON.stringify({
            eyebrow: f.eyebrow.value,
            headline_prefix: f.headline_prefix.value,
            headline_highlight: f.headline_highlight.value,
            subtitle: f.subtitle.value,
            meta_location: f.meta_location.value,
            meta_specialization: f.meta_specialization.value,
            meta_brand: f.meta_brand.value
          })
        });
        toast('Brand & Hero settings saved');
      };
    } else if (activeSettingsTab === 'identity_card') {
      const c = currentSettings.identity_card || {};
      panel.innerHTML = `
        <form id="settings-id-form" class="flex flex-col gap-4 max-w-3xl">
          <h3 class="font-display font-bold text-base">Digital Consultant ID Card</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">FULL NAME</span><input name="full_name" value="${esc(c.full_name)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">ROLE TITLE</span><input name="role_title" value="${esc(c.role_title)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">AVAILABILITY BADGE</span><input name="availability_text" value="${esc(c.availability_text)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">PORTFOLIO ID</span><input name="portfolio_id" value="${esc(c.portfolio_id)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">SPECIALIZATION</span><input name="specialization" value="${esc(c.specialization)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">VERIFIED SKILLS</span><input name="verified_skills" value="${esc(c.verified_skills)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          </div>
          <div class="flex flex-col gap-1.5">
            <span class="font-mono text-xs text-dark-muted">PORTRAIT IMAGE (FACEBOOK / TIKTOK STYLE CROP &amp; PREVIEW)</span>
            <div class="flex flex-wrap items-center gap-3 p-3 rounded-sm bg-midnight-black border border-dark-border">
              <img id="idcard-portrait-preview" src="${esc(c.portrait_url)}" alt="Consultant Portrait Preview" class="w-16 h-16 rounded-full object-cover border-2 border-tanzania-green shrink-0 bg-dark-surface">
              <input name="portrait_url" value="${esc(c.portrait_url)}" class="flex-1 min-w-[200px] rounded-sm bg-dark-surface border border-dark-border px-3 py-2 text-sm">
              <label class="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-ocean-blue text-on-ocean-blue font-mono text-xs font-semibold shrink-0 hover:opacity-90">
                <span class="material-symbols-outlined text-sm">crop</span>
                <span>UPLOAD &amp; CROP</span>
                <input id="portrait-upload-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">
              </label>
            </div>
          </div>
          <div><button type="submit" class="px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-sm">Save Consultant Card</button></div>
        </form>
      `;
      document.querySelector('#settings-id-form [name="portrait_url"]').addEventListener('input', (ev) => {
        if (ev.target.value.trim()) document.getElementById('idcard-portrait-preview').src = ev.target.value.trim();
      });
      document.getElementById('portrait-upload-input').addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        ev.target.value = '';
        if (!file) return;
        try {
          const up = await uploadWithCropper(file, { defaultPreset: 'circle', title: 'Crop Profile Portrait (Facebook / TikTok Style)' });
          if (!up) return;
          document.querySelector('#settings-id-form [name="portrait_url"]').value = up.url;
          document.getElementById('idcard-portrait-preview').src = up.url;
          await api('/api/admin/settings/identity_card', { method: 'PUT', body: JSON.stringify({ portrait_url: up.url }) });
          currentSettings.identity_card = { ...(currentSettings.identity_card || {}), portrait_url: up.url };
          toast('Portrait cropped, saved to database & live!');
        } catch (err) { toast(err.message, 'error'); }
      });
      document.getElementById('settings-id-form').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        await api('/api/admin/settings/identity_card', {
          method: 'PUT',
          body: JSON.stringify({
            full_name: f.full_name.value,
            role_title: f.role_title.value,
            availability_text: f.availability_text.value,
            portfolio_id: f.portfolio_id.value,
            specialization: f.specialization.value,
            verified_skills: f.verified_skills.value,
            portrait_url: f.portrait_url.value
          })
        });
        toast('Consultant ID Card updated');
      };
    } else if (activeSettingsTab === 'about') {
      const ab = currentSettings.about || {};
      const eh = currentSettings.entry_history || {};
      panel.innerHTML = `
        <form id="settings-about-form" class="flex flex-col gap-4 max-w-3xl">
          <h3 class="font-display font-bold text-base">About Biography &amp; Entry History</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">SECTION LABEL</span><input name="section_label" value="${esc(ab.section_label)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">REF CODE</span><input name="ref_code" value="${esc(ab.ref_code)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          </div>
          <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">BIOGRAPHY PARAGRAPHS (blank line between paragraphs)</span><textarea name="paragraphs" rows="7" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">${esc((ab.paragraphs || []).join('\n\n'))}</textarea></label>
          <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">ENTRY HISTORY ROWS (FORMAT: LABEL | VALUE per line)</span><textarea name="rows" rows="6" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 font-mono text-xs">${esc((eh.rows || []).map((r) => `${r.label} | ${r.value}`).join('\n'))}</textarea></label>
          <div><button type="submit" class="px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-sm">Save About &amp; History</button></div>
        </form>
      `;
      document.getElementById('settings-about-form').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        const paragraphs = f.paragraphs.value.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
        const rows = f.rows.value.split(/\r?\n/).map((line) => {
          const idx = line.indexOf('|');
          if (idx === -1) return null;
          return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
        }).filter(Boolean);
        await api('/api/admin/settings/about', { method: 'PUT', body: JSON.stringify({ section_label: f.section_label.value, ref_code: f.ref_code.value, paragraphs }) });
        await api('/api/admin/settings/entry_history', { method: 'PUT', body: JSON.stringify({ rows }) });
        toast('About & Entry History saved');
      };
    } else if (activeSettingsTab === 'contact') {
      const ct = currentSettings.contact || {};
      const ft = currentSettings.footer || {};
      panel.innerHTML = `
        <form id="settings-contact-form" class="flex flex-col gap-4 max-w-3xl">
          <h3 class="font-display font-bold text-base">Contact Channels &amp; Footer</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">EMAIL ADDRESS</span><input name="email" value="${esc(ct.email)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">PHONE DISPLAY</span><input name="phone_display" value="${esc(ct.phone_display)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">WHATSAPP LABEL</span><input name="whatsapp_label" value="${esc(ct.whatsapp_label)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">WHATSAPP URL</span><input name="whatsapp_url" value="${esc(ct.whatsapp_url)}" placeholder="https://wa.me/255..." class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">LOCATION TITLE</span><input name="location_title" value="${esc(ct.location_title)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">LOCATION SUB</span><input name="location_sub" value="${esc(ct.location_sub)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">WORKING DAYS</span><input name="hours_days" value="${esc(ct.hours_days)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">WORKING HOURS</span><input name="hours_time" value="${esc(ct.hours_time)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">LINKEDIN URL</span><input name="linkedin_url" value="${esc(ct.linkedin_url)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">GITHUB URL</span><input name="github_url" value="${esc(ct.github_url)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          </div>
          <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">STATIC FORM ENDPOINT (FORMSPREE / WEB3FORMS URL FOR GITHUB PAGES, OPTIONAL)</span><input name="form_endpoint" value="${esc(ct.form_endpoint || '')}" placeholder="https://formspree.io/f/your_id" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">FOOTER COPYRIGHT</span><input name="copyright" value="${esc(ft.copyright)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
          <div><button type="submit" class="px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-sm">Save Contact &amp; Footer</button></div>
        </form>
      `;
      document.getElementById('settings-contact-form').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        await api('/api/admin/settings/contact', {
          method: 'PUT',
          body: JSON.stringify({
            email: f.email.value,
            phone_display: f.phone_display.value,
            whatsapp_label: f.whatsapp_label.value,
            whatsapp_url: f.whatsapp_url.value,
            location_title: f.location_title.value,
            location_sub: f.location_sub.value,
            hours_days: f.hours_days.value,
            hours_time: f.hours_time.value,
            linkedin_url: f.linkedin_url.value,
            linkedin_label: f.linkedin_url.value ? 'LinkedIn' : 'LinkedIn (add URL)',
            github_url: f.github_url.value,
            github_label: f.github_url.value ? 'GitHub' : 'GitHub (add URL)',
            form_endpoint: f.form_endpoint.value.trim()
          })
        });
        await api('/api/admin/settings/footer', { method: 'PUT', body: JSON.stringify({ copyright: f.copyright.value }) });
        toast('Contact & Footer updated');
      };
    } else if (activeSettingsTab === 'system') {
      const vis = currentSettings.section_visibility || {};
      const sys = currentSettings.system || {};
      const keys = [
        ['services', '01. Services Section'],
        ['case_studies', '02. Case Studies Section'],
        ['verifications', '03. Verifications Section'],
        ['directory', '04. Project Directory Section'],
        ['pricing', '05. Pricing & Engagements Section'],
        ['skills', '06. Skills & Expertise Section'],
        ['about', '07. About & History Section'],
        ['contact', '08. Contact & Inquiry Form']
      ];
      panel.innerHTML = `
        <form id="settings-system-form" class="flex flex-col gap-5 max-w-3xl">
          <div>
            <h3 class="font-display font-bold text-base mb-3">Public Section Visibility</h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${keys.map(([k, label]) => `
                <label class="flex items-center gap-2.5 p-2.5 rounded-sm bg-midnight-black border border-dark-border cursor-pointer">
                  <input type="checkbox" name="vis_${k}" ${vis[k] !== false ? 'checked' : ''} class="rounded-sm bg-dark-surface border-dark-border text-tanzania-green">
                  <span class="text-sm">${esc(label)}</span>
                </label>
              `).join('')}
            </div>
          </div>
          <div class="pt-4 border-t border-dark-border flex flex-col gap-3">
            <h3 class="font-display font-bold text-base">System &amp; Widget Controls</h3>
            <label class="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" name="enable_help_widget" ${sys.enable_help_widget !== false ? 'checked' : ''} class="rounded-sm bg-midnight-black border-dark-border text-tanzania-green">
              <span class="text-sm">Show floating Help &amp; FAQ widget on Public Portfolio</span>
            </label>
            <label class="flex items-center gap-2.5 cursor-pointer">
              <input type="checkbox" name="maintenance_mode" ${sys.maintenance_mode ? 'checked' : ''} class="rounded-sm bg-midnight-black border-dark-border text-tanzania-gold">
              <span class="text-sm text-tanzania-gold">Enable Maintenance Notice Banner on Public Portfolio</span>
            </label>
            <label class="flex flex-col gap-1">
              <span class="font-mono text-xs text-dark-muted">MAINTENANCE BANNER MESSAGE</span>
              <input name="maintenance_message" value="${esc(sys.maintenance_message)}" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">
            </label>
            <label class="flex flex-col gap-1 max-w-xs">
              <span class="font-mono text-xs text-dark-muted">DEFAULT CURRENCY</span>
              <select name="default_currency" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">
                <option value="TZS" ${sys.default_currency !== 'USD' ? 'selected' : ''}>TZS</option>
                <option value="USD" ${sys.default_currency === 'USD' ? 'selected' : ''}>USD</option>
              </select>
            </label>
          </div>
          <div><button type="submit" class="px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-sm">Save Visibility &amp; System</button></div>
        </form>
      `;
      document.getElementById('settings-system-form').onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        const nextVis = {};
        keys.forEach(([k]) => { nextVis[k] = f[`vis_${k}`].checked; });
        await api('/api/admin/settings/section_visibility', { method: 'PUT', body: JSON.stringify(nextVis) });
        await api('/api/admin/settings/system', {
          method: 'PUT',
          body: JSON.stringify({
            enable_help_widget: f.enable_help_widget.checked,
            maintenance_mode: f.maintenance_mode.checked,
            maintenance_message: f.maintenance_message.value,
            default_currency: f.default_currency.value
          })
        });
        toast('Visibility & System modes saved');
      };
    }
  }

  async function renderMedia(container) {
    const data = await api('/api/admin/media');
    const items = data.items || [];

    container.innerHTML = `
      <div class="flex flex-col gap-5">
        <div class="bg-dark-surface border border-dashed border-tanzania-green/60 rounded-md p-6 text-center flex flex-col items-center gap-3">
          <span class="material-symbols-outlined text-4xl text-tanzania-green">cloud_upload</span>
          <div>
            <h3 class="font-display font-bold text-base">Upload Portfolio Media</h3>
            <p class="text-xs text-dark-muted mt-1">PNG, JPEG, WEBP, or GIF up to 5MB. Saved directly on your JNOLOGY server under /uploads/.</p>
          </div>
          <label class="cursor-pointer px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-sm hover:bg-primary-deep hover:text-white">
            Select Image File
            <input id="media-upload-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">
          </label>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          ${items.length ? items.map((m) => `
            <div class="bg-dark-surface border border-dark-border rounded-md overflow-hidden flex flex-col">
              <div class="h-40 bg-midnight-black flex items-center justify-center overflow-hidden">
                <img src="${esc(m.url)}" alt="${esc(m.alt_text || m.original_name)}" class="w-full h-full object-cover">
              </div>
              <div class="p-3 flex flex-col gap-2 text-xs">
                <div class="font-mono truncate text-white">${esc(m.original_name)}</div>
                <div class="font-mono text-[11px] text-dark-muted">${formatBytes(m.size_bytes)} · ${esc(m.mime_type)}</div>
                <div class="flex items-center gap-2 pt-1">
                  <button type="button" data-copy-url="${esc(m.url)}" class="flex-1 py-1 rounded-sm bg-midnight-black border border-dark-border font-mono text-[11px] hover:border-ocean-blue">COPY URL</button>
                  <button type="button" data-del-media="${m.id}" class="px-2 py-1 rounded-sm bg-error/20 border border-error text-red-200 font-mono text-[11px]">DEL</button>
                </div>
              </div>
            </div>
          `).join('') : `<div class="col-span-full text-center text-sm text-dark-muted p-6 bg-dark-surface border border-dark-border rounded-md">No uploaded media files yet.</div>`}
        </div>
      </div>
    `;

    document.getElementById('media-upload-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const up = await uploadWithCropper(file, { defaultPreset: 'square', title: 'Crop Media Asset' });
        if (!up) return;
        toast('Image cropped & uploaded to server');
        renderMedia(container);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    container.querySelectorAll('[data-copy-url]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigator.clipboard.writeText(btn.getAttribute('data-copy-url'));
        toast('Image URL copied to clipboard');
      });
    });

    container.querySelectorAll('[data-del-media]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-media');
        openConfirm('Delete Media File', 'Remove this image from disk and database?', async () => {
          await api(`/api/admin/media/${id}`, { method: 'DELETE' });
          toast('Media file deleted');
          renderMedia(container);
        });
      });
    });
  }

  async function renderSecurity(container) {
    const [adminsData, sessData] = await Promise.all([
      api('/api/admin/admins'),
      api('/api/admin/sessions')
    ]);
    const admins = adminsData.items || [];
    const sessions = sessData.items || [];

    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-5 bg-dark-surface border border-dark-border rounded-md p-5">
          <h3 class="font-display font-bold text-base mb-3">Change Your Password</h3>
          <form id="change-pw-form" class="flex flex-col gap-3">
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">CURRENT PASSWORD</span><input name="current_password" type="password" required class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <label class="flex flex-col gap-1"><span class="font-mono text-xs text-dark-muted">NEW PASSWORD (MIN 8 CHARS)</span><input name="new_password" type="password" required minlength="8" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm"></label>
            <button type="submit" class="px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-sm">Update Password</button>
          </form>

          <hr class="my-6 border-dark-border">

          <h3 class="font-display font-bold text-base mb-3">Add Admin Account</h3>
          <form id="add-admin-form" class="flex flex-col gap-3">
            <input name="full_name" required placeholder="Full Name" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">
            <input name="username" required placeholder="Username (e.g. editor_tz)" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">
            <input name="email" type="email" required placeholder="email@jnology.tz" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">
            <select name="role" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">
              <option value="editor">editor</option>
              <option value="super_admin">super_admin</option>
            </select>
            <input name="password" type="password" required minlength="8" placeholder="Password (min 8 chars)" class="rounded-sm bg-midnight-black border border-dark-border px-3 py-2 text-sm">
            <button type="submit" class="px-4 py-2 rounded-sm bg-ocean-blue text-on-ocean-blue font-semibold text-sm">Create Admin</button>
          </form>
        </div>

        <div class="lg:col-span-7 flex flex-col gap-6">
          <div class="bg-dark-surface border border-dark-border rounded-md p-5">
            <h3 class="font-display font-bold text-base mb-3">Admin Accounts (${admins.length})</h3>
            <div class="divide-y divide-dark-border text-sm">
              ${admins.map((a) => `
                <div class="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div class="font-semibold">${esc(a.full_name)} <span class="font-mono text-xs text-tanzania-gold">(${esc(a.username)})</span></div>
                    <div class="font-mono text-xs text-dark-muted">${esc(a.email)} · ${esc(a.role)}</div>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded-sm font-mono text-[11px] ${a.is_active ? 'bg-tanzania-green/20 text-tanzania-green' : 'bg-error/20 text-red-200'}">${a.is_active ? 'ACTIVE' : 'DISABLED'}</span>
                    ${a.id !== currentAdmin.id ? `<button type="button" data-del-admin="${a.id}" class="px-2 py-1 rounded-sm border border-error text-error font-mono text-xs">DEL</button>` : `<span class="font-mono text-xs text-ocean-blue">YOU</span>`}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="bg-dark-surface border border-dark-border rounded-md p-5">
            <h3 class="font-display font-bold text-base mb-3">Active Sessions (${sessions.length})</h3>
            <div class="divide-y divide-dark-border font-mono text-xs">
              ${sessions.map((s) => `
                <div class="py-2.5 flex items-center justify-between gap-2">
                  <div class="min-w-0">
                    <div>${esc(s.email)} <span class="text-dark-muted">(${esc(s.ip)})</span></div>
                    <div class="text-dark-muted truncate">${esc(s.token_preview)} · Expires ${esc(s.expires_at.slice(0, 16))}</div>
                  </div>
                  ${s.is_current
                    ? `<span class="text-tanzania-green">CURRENT</span>`
                    : `<button type="button" data-revoke-sess="${esc(s.token)}" class="px-2 py-1 rounded-sm border border-error text-error">REVOKE</button>`}
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('change-pw-form').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        await api('/api/auth/password', {
          method: 'PUT',
          body: JSON.stringify({ current_password: f.current_password.value, new_password: f.new_password.value })
        });
        f.reset();
        toast('Password updated');
      } catch (err) { toast(err.message, 'error'); }
    };

    document.getElementById('add-admin-form').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      try {
        await api('/api/admin/admins', {
          method: 'POST',
          body: JSON.stringify({
            full_name: f.full_name.value,
            username: f.username.value,
            email: f.email.value,
            role: f.role.value,
            password: f.password.value
          })
        });
        toast('New admin created');
        renderSecurity(container);
      } catch (err) { toast(err.message, 'error'); }
    };

    container.querySelectorAll('[data-del-admin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-admin');
        openConfirm('Delete Admin', 'Remove this administrator account?', async () => {
          await api(`/api/admin/admins/${id}`, { method: 'DELETE' });
          toast('Admin deleted');
          renderSecurity(container);
        });
      });
    });

    container.querySelectorAll('[data-revoke-sess]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api(`/api/admin/sessions/${btn.getAttribute('data-revoke-sess')}`, { method: 'DELETE' });
        toast('Session revoked');
        renderSecurity(container);
      });
    });
  }

  async function renderBackup(container) {
    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
        <div class="bg-dark-surface border border-dark-border rounded-md p-6 flex flex-col justify-between gap-4">
          <div>
            <span class="font-mono text-xs text-tanzania-green uppercase">EXPORT SNAPSHOT</span>
            <h3 class="font-display font-bold text-lg mt-1">Download Full JSON Backup</h3>
            <p class="text-sm text-dark-muted mt-2">Downloads all settings, services, case studies, verifications, directory entries, engagements, skills, inquiries, code snippets, and help articles as a portable JSON file.</p>
          </div>
          <button id="download-backup-btn" type="button" class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm bg-tanzania-green text-on-tanzania-green font-semibold text-sm">
            <span class="material-symbols-outlined text-lg">download</span>
            <span>Download Backup JSON</span>
          </button>
        </div>

        <div class="bg-dark-surface border border-dark-border rounded-md p-6 flex flex-col justify-between gap-4">
          <div>
            <span class="font-mono text-xs text-tanzania-gold uppercase">RESTORE SNAPSHOT</span>
            <h3 class="font-display font-bold text-lg mt-1">Restore from JSON Backup</h3>
            <p class="text-sm text-dark-muted mt-2">Select a previously exported JNOLOGY backup JSON file to atomically restore portfolio data inside a SQLite transaction.</p>
          </div>
          <label class="cursor-pointer inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sm border border-tanzania-gold text-tanzania-gold font-semibold text-sm hover:bg-tanzania-gold hover:text-on-tanzania-gold transition-colors">
            <span class="material-symbols-outlined text-lg">upload_file</span>
            <span>Choose Backup File &amp; Restore</span>
            <input id="restore-file-input" type="file" accept="application/json,.json" class="hidden">
          </label>
        </div>
      </div>
    `;

    document.getElementById('download-backup-btn').addEventListener('click', async () => {
      try {
        const data = await api('/api/admin/backup');
        const blob = new Blob([JSON.stringify(data.backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `jnology-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        toast('Backup downloaded');
      } catch (err) { toast(err.message, 'error'); }
    });

    document.getElementById('restore-file-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        openConfirm('Restore Full Backup', 'This will replace existing portfolio content tables with the contents of this backup file. Continue?', async () => {
          await api('/api/admin/restore', { method: 'POST', body: JSON.stringify({ backup: json }) });
          toast('Backup restored successfully');
          renderBackup(container);
        });
      } catch (err) {
        toast(`Invalid JSON file: ${err.message}`, 'error');
      }
    });
  }

  async function renderHelpCenter(container) {
    const data = await api('/api/admin/help_articles');
    const articles = data.items || [];

    container.innerHTML = `
      <div class="flex flex-col gap-6 max-w-4xl">
        <div class="bg-dark-surface border border-dark-border rounded-md p-6">
          <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <span class="font-mono text-xs text-tanzania-green uppercase">JNOLOGY ADMIN DOCUMENTATION</span>
              <h3 class="font-display font-bold text-xl mt-1">Control, Monitoring &amp; Selected Code Guide</h3>
            </div>
            <button type="button" id="go-manage-help" class="px-3 py-1.5 rounded-sm bg-ocean-blue text-on-ocean-blue font-mono text-xs font-semibold">EDIT HELP ARTICLES →</button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
            <div class="p-3.5 rounded-sm bg-midnight-black border border-dark-border">
              <div class="text-tanzania-green font-bold mb-1">1. FULL DATA CONTROL</div>
              <p class="text-dark-muted font-body">Every module supports Add, Edit, Update, Hide/Publish, Single Delete, and Multi-Select Bulk Delete.</p>
            </div>
            <div class="p-3.5 rounded-sm bg-midnight-black border border-dark-border">
              <div class="text-ocean-blue font-bold mb-1">2. SELECTED CODE</div>
              <p class="text-dark-muted font-body">Select any rows and click "SELECTED CODE" to inspect/copy/download JSON, HTML, or SQL — or manage live &lt;head&gt;/&lt;body&gt; code snippets.</p>
            </div>
            <div class="p-3.5 rounded-sm bg-midnight-black border border-dark-border">
              <div class="text-tanzania-gold font-bold mb-1">3. LIVE SERVER MONITOR</div>
              <p class="text-dark-muted font-body">Overview polls Node.js uptime, RSS/Heap memory, SQLite size, latency, traffic views, and Audit Logs automatically.</p>
            </div>
          </div>
        </div>

        <div class="flex flex-col gap-3">
          ${articles.map((h) => `
            <details open class="bg-dark-surface border border-dark-border rounded-md p-4">
              <summary class="cursor-pointer font-display font-semibold text-base flex items-center justify-between">
                <span><span class="font-mono text-xs text-tanzania-gold mr-2">${esc(h.code)} · ${esc(h.audience.toUpperCase())}</span>${esc(h.question)}</span>
                <span class="font-mono text-xs text-dark-muted">${esc(h.category)}</span>
              </summary>
              <p class="text-sm text-dark-muted mt-3 pt-3 border-t border-dark-border leading-relaxed">${esc(h.answer)}</p>
            </details>
          `).join('')}
        </div>
      </div>
    `;

    document.getElementById('go-manage-help').addEventListener('click', () => navigate('help_articles'));
  }

  function openConfirm(title, message, onConfirm) {
    confirmCallback = onConfirm;
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    document.getElementById('confirm-modal').removeAttribute('hidden');
  }

  function wireGlobalEvents() {
    // Login form
    const loginForm = document.getElementById('login-form');
    const loginErr = document.getElementById('login-error');
    const togglePw = document.getElementById('toggle-login-pw');
    const pwInput = document.getElementById('login-password');
    if (togglePw && pwInput) {
      togglePw.addEventListener('click', () => {
        pwInput.type = pwInput.type === 'password' ? 'text' : 'password';
      });
    }
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginErr.setAttribute('hidden', '');
        try {
          const data = await api('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              identifier: document.getElementById('login-identifier').value.trim(),
              password: pwInput.value
            })
          });
          pwInput.value = '';
          showShell(data.admin);
        } catch (err) {
          loginErr.textContent = err.message;
          loginErr.removeAttribute('hidden');
        }
      });
    }

    // Sidebar navigation
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.getAttribute('data-nav')));
    });

    const sidebar = document.getElementById('admin-sidebar');
    document.getElementById('sidebar-open-btn')?.addEventListener('click', () => sidebar.classList.remove('-translate-x-full'));
    document.getElementById('sidebar-close-btn')?.addEventListener('click', () => sidebar.classList.add('-translate-x-full'));
    document.getElementById('refresh-now-btn')?.addEventListener('click', () => renderCurrentView());

    document.getElementById('logout-btn')?.addEventListener('click', async () => {
      if (isStaticMode) {
        sessionStorage.removeItem(GH_SESSION_KEY);
        ghAuth.token = '';
      } else {
        await api('/api/auth/logout', { method: 'POST', body: '{}' }).catch(() => {});
      }
      currentAdmin = null;
      showLogin();
    });

    // Static GitHub Pages CMS Login & Publish
    const staticForm = document.getElementById('static-token-form');
    const staticErr = document.getElementById('static-login-error');
    if (staticForm) {
      staticForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        staticErr.setAttribute('hidden', '');
        const repo = document.getElementById('gh-repo').value.trim();
        const branch = document.getElementById('gh-branch').value.trim() || 'main';
        const token = document.getElementById('gh-token').value.trim();
        try {
          const check = await fetch(`https://api.github.com/repos/${repo}`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' }
          });
          if (!check.ok) {
            const errBody = await check.json().catch(() => ({}));
            throw new Error(errBody.message || `Cannot access ${repo} (${check.status})`);
          }
          ghAuth = { repo, branch, token };
          sessionStorage.setItem(GH_SESSION_KEY, JSON.stringify(ghAuth));
          await ensureStaticDb();
          document.getElementById('gh-token').value = '';
          showShell({ full_name: 'GitHub Pages Admin', username: repo, role: 'github_pat' });
        } catch (err) {
          staticErr.textContent = err.message;
          staticErr.removeAttribute('hidden');
        }
      });
    }

    document.getElementById('enter-draft-btn')?.addEventListener('click', async () => {
      ghAuth = { repo: document.getElementById('gh-repo')?.value.trim() || 'Johnsamwe/johnsamwe', branch: 'main', token: '' };
      await ensureStaticDb();
      showShell({ full_name: 'Static Draft Admin', username: 'local_draft', role: 'draft_mode' });
    });

    document.getElementById('publish-github-btn')?.addEventListener('click', async () => {
      try {
        await publishToGitHub();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Editor modal close
    document.getElementById('editor-close')?.addEventListener('click', () => document.getElementById('editor-modal').setAttribute('hidden', ''));
    document.getElementById('editor-cancel')?.addEventListener('click', () => document.getElementById('editor-modal').setAttribute('hidden', ''));

    // Confirm modal
    document.getElementById('confirm-cancel')?.addEventListener('click', () => {
      confirmCallback = null;
      document.getElementById('confirm-modal').setAttribute('hidden', '');
    });
    document.getElementById('confirm-ok')?.addEventListener('click', async () => {
      const fn = confirmCallback;
      confirmCallback = null;
      document.getElementById('confirm-modal').setAttribute('hidden', '');
      if (fn) {
        try { await fn(); } catch (err) { toast(err.message, 'error'); }
      }
    });

    // Code Inspector Modal
    document.getElementById('code-modal-close')?.addEventListener('click', () => document.getElementById('code-modal').setAttribute('hidden', ''));
    document.querySelectorAll('.code-fmt-btn').forEach((b) => {
      b.addEventListener('click', () => loadCodeInspectorFormat(b.getAttribute('data-code-fmt')));
    });
    document.getElementById('code-copy-btn')?.addEventListener('click', () => {
      navigator.clipboard.writeText(document.getElementById('code-modal-output').textContent || '');
      toast('Selected code copied to clipboard');
    });
    document.getElementById('code-download-btn')?.addEventListener('click', () => {
      const content = document.getElementById('code-modal-output').textContent || '';
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jnology-${codeModalCollection}.${codeModalFormat}`;
      a.click();
      URL.revokeObjectURL(url);
    });

    // Bulk Action Bar
    document.getElementById('bulk-clear-btn')?.addEventListener('click', () => {
      selectedIds.clear();
      document.querySelectorAll('.row-checkbox, #col-select-all').forEach((c) => { c.checked = false; });
      updateBulkBar();
    });

    document.getElementById('bulk-code-btn')?.addEventListener('click', () => {
      if (!selectedIds.size) return;
      openCodeInspector(currentView, Array.from(selectedIds));
    });

    const runBulkPatch = async (enable) => {
      const ids = Array.from(selectedIds);
      if (!ids.length) return;
      let patch;
      if (currentView === 'code_snippets') patch = { is_active: enable ? 1 : 0 };
      else if (currentView === 'inquiries') patch = { status: enable ? 'read' : 'archived' };
      else patch = { is_visible: enable ? 1 : 0 };

      try {
        await api(`/api/admin/${currentView}/bulk-update`, {
          method: 'POST',
          body: JSON.stringify({ ids, patch })
        });
        toast(`Updated ${ids.length} selected record(s)`);
        renderCurrentView();
      } catch (err) { toast(err.message, 'error'); }
    };

    document.getElementById('bulk-publish-btn')?.addEventListener('click', () => runBulkPatch(true));
    document.getElementById('bulk-hide-btn')?.addEventListener('click', () => runBulkPatch(false));

    document.getElementById('bulk-delete-btn')?.addEventListener('click', () => {
      const ids = Array.from(selectedIds);
      if (!ids.length) return;
      openConfirm('Bulk Delete Records', `Permanently delete ${ids.length} selected record(s) from ${currentView}?`, async () => {
        await api(`/api/admin/${currentView}/bulk-delete`, {
          method: 'POST',
          body: JSON.stringify({ ids })
        });
        selectedIds.clear();
        updateBulkBar();
        toast(`Deleted ${ids.length} record(s)`);
        renderCurrentView();
      });
    });
  }

  async function bootstrap() {
    wireGlobalEvents();
    let serverAlive = false;
    try {
      const hResp = await fetch('api/health', { cache: 'no-store' });
      const ct = hResp.headers.get('content-type') || '';
      if (hResp.ok && ct.includes('application/json')) {
        const hData = await hResp.json();
        if (hData && hData.ok && hData.service === 'jnology-platform') {
          serverAlive = true;
        }
      }
    } catch {
      serverAlive = false;
    }

    if (serverAlive) {
      isStaticMode = false;
      try {
        const me = await api('/api/auth/me');
        showShell(me.admin);
      } catch {
        showLogin();
      }
      return;
    }

    // Static GitHub Pages Mode
    isStaticMode = true;
    const savedSession = sessionStorage.getItem(GH_SESSION_KEY);
    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession);
        if (parsed && parsed.repo && parsed.token) {
          ghAuth = parsed;
          await ensureStaticDb();
          showShell({ full_name: 'GitHub Pages Admin', username: parsed.repo, role: 'github_pat' });
          return;
        }
      } catch {
        sessionStorage.removeItem(GH_SESSION_KEY);
      }
    }
    showLogin();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
