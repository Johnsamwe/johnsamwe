const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'jnology.db');

function toNum(val) {
  return typeof val === 'bigint' ? Number(val) : Number(val || 0);
}

function initDatabase(customPath = DB_PATH) {
  const targetPath = customPath || DB_PATH;
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  createSchema(db);
  seedIfEmpty(db);

  return { db, dbPath: targetPath };
}

function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'super_admin',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      ip TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      tone TEXT NOT NULL DEFAULT 'green',
      icon TEXT NOT NULL DEFAULT 'language',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      bullets_json TEXT NOT NULL DEFAULT '[]',
      stack TEXT NOT NULL DEFAULT '',
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS case_studies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_label TEXT NOT NULL,
      slug TEXT NOT NULL,
      category TEXT NOT NULL,
      badges_json TEXT NOT NULL DEFAULT '[]',
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      problem TEXT NOT NULL DEFAULT '',
      solution TEXT NOT NULL DEFAULT '',
      features_json TEXT NOT NULL DEFAULT '[]',
      stack TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PORTFOLIO ARCHIVE',
      domain TEXT NOT NULL DEFAULT '',
      demo_url TEXT NOT NULL DEFAULT '',
      repo_url TEXT NOT NULL DEFAULT '',
      show_link INTEGER NOT NULL DEFAULT 1,
      image_url TEXT NOT NULL DEFAULT '',
      image_caption TEXT NOT NULL DEFAULT '',
      placeholder_icon TEXT NOT NULL DEFAULT 'photo_library',
      placeholder_path TEXT NOT NULL DEFAULT '',
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_code TEXT NOT NULL,
      badge TEXT NOT NULL DEFAULT 'VERIFIED',
      tone TEXT NOT NULL DEFAULT 'green',
      quote TEXT NOT NULL,
      client_name TEXT NOT NULL,
      organization TEXT NOT NULL DEFAULT '',
      position TEXT NOT NULL DEFAULT '',
      project_ref TEXT NOT NULL DEFAULT '',
      record_date TEXT NOT NULL DEFAULT '',
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS directory_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_key TEXT NOT NULL UNIQUE,
      display_id TEXT NOT NULL,
      dir_name TEXT NOT NULL,
      tree_tag TEXT NOT NULL DEFAULT '',
      tone TEXT NOT NULL DEFAULT 'green',
      status TEXT NOT NULL DEFAULT 'PORTFOLIO ARCHIVE',
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT '',
      stack TEXT NOT NULL DEFAULT '',
      updated_label TEXT NOT NULL DEFAULT '2026',
      repo_info TEXT NOT NULL DEFAULT 'Available on request',
      target_link TEXT NOT NULL DEFAULT '#services',
      image_url TEXT NOT NULL DEFAULT '',
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS engagements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      badge TEXT NOT NULL DEFAULT 'ENGAGEMENT',
      tone TEXT NOT NULL DEFAULT 'green',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      deliverables TEXT NOT NULL DEFAULT '',
      ideal_client TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT 'DISCUSS YOUR PROJECT',
      service_select TEXT NOT NULL DEFAULT '',
      price_tzs TEXT NOT NULL DEFAULT 'Custom Quote (TZS)',
      price_usd TEXT NOT NULL DEFAULT 'Custom Quote (USD)',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cat_code TEXT NOT NULL,
      tone TEXT NOT NULL DEFAULT 'green',
      icon TEXT NOT NULL DEFAULT 'code',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      service TEXT NOT NULL,
      budget TEXT NOT NULL DEFAULT '',
      currency TEXT NOT NULL DEFAULT 'TZS',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      admin_notes TEXT NOT NULL DEFAULT '',
      ip TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      email_status TEXT NOT NULL DEFAULT 'pending',
      email_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS code_snippets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'html',
      category TEXT NOT NULL DEFAULT 'seo',
      inject_location TEXT NOT NULL DEFAULT 'none',
      code TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 0,
      is_selected INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS help_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'both',
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      url TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      uploaded_by TEXT NOT NULL DEFAULT 'Admin',
      data_base64 TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS traffic_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      path TEXT NOT NULL DEFAULT '/',
      target TEXT NOT NULL DEFAULT '',
      visitor_hash TEXT NOT NULL DEFAULT '',
      referrer TEXT NOT NULL DEFAULT '',
      device_type TEXT NOT NULL DEFAULT 'desktop',
      status_code INTEGER NOT NULL DEFAULT 200,
      latency_ms REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER,
      admin_name TEXT NOT NULL DEFAULT 'System',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      ip TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference TEXT NOT NULL,
      idempotency_key TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL DEFAULT 'mixx_by_yas',
      purpose TEXT NOT NULL DEFAULT 'Advance / Support Payment',
      amount INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'TZS',
      phone TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '',
      customer_email TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      failure_reason TEXT NOT NULL DEFAULT '',
      livemode INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS server_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe schema migrations for existing DBs
  const mediaCols = db.prepare('PRAGMA table_info(media_files)').all().map((c) => c.name);
  if (!mediaCols.includes('data_base64')) {
    db.exec("ALTER TABLE media_files ADD COLUMN data_base64 TEXT NOT NULL DEFAULT '';");
  }
  const dirCols = db.prepare('PRAGMA table_info(directory_entries)').all().map((c) => c.name);
  if (!dirCols.includes('image_url')) {
    db.exec("ALTER TABLE directory_entries ADD COLUMN image_url TEXT NOT NULL DEFAULT '';");
  }
  const inqCols = db.prepare('PRAGMA table_info(inquiries)').all().map((c) => c.name);
  if (!inqCols.includes('email_status')) {
    db.exec("ALTER TABLE inquiries ADD COLUMN email_status TEXT NOT NULL DEFAULT 'pending';");
  }
  if (!inqCols.includes('email_error')) {
    db.exec("ALTER TABLE inquiries ADD COLUMN email_error TEXT NOT NULL DEFAULT '';");
  }
  const caseCols = db.prepare('PRAGMA table_info(case_studies)').all().map((c) => c.name);
  if (!caseCols.includes('show_link')) {
    db.exec('ALTER TABLE case_studies ADD COLUMN show_link INTEGER NOT NULL DEFAULT 1;');
  }
  const idRow = db.prepare("SELECT value FROM site_settings WHERE key = 'identity_card'").get();
  if (idRow && idRow.value && idRow.value.includes('lh3.googleusercontent.com/aida/')) {
    try {
      const parsed = JSON.parse(idRow.value);
      parsed.portrait_url = 'assets/image/jnology-logo.jpg';
      db.prepare("UPDATE site_settings SET value = ?, updated_at = ? WHERE key = 'identity_card'")
        .run(JSON.stringify(parsed), new Date().toISOString());
    } catch {
      // Ignore parse errors
    }
  }
}

function seedIfEmpty(db) {
  const now = new Date().toISOString();

  // 1. Seed default admin if none exists
  const adminCount = Number(db.prepare('SELECT COUNT(*) AS c FROM admins').get().c || 0);
  if (adminCount === 0) {
    db.prepare(`
      INSERT INTO admins (username, email, full_name, role, password_hash, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      'admin',
      'admin@jnology.tz',
      'John Samweli Semkuruto',
      'super_admin',
      hashPassword('Admin@JNOLOGY2026'),
      now,
      now
    );
  }

  // 2. Seed site settings if empty
  const settingsCount = Number(db.prepare('SELECT COUNT(*) AS c FROM site_settings').get().c || 0);
  if (settingsCount === 0) {
    const defaultSettings = {
      brand: {
        name: 'JNOLOGY',
        region: 'TANZANIA',
        logo_url: 'assets/image/jnology-logo.jpg',
        tagline: 'AFRICAN ROOTS · GLOBAL TECHNOLOGY · DIGITAL FUTURE',
        page_title: 'JNOLOGY — Tanzanian Technology & Software Solutions | John Samweli Semkuruto',
        meta_description: 'JNOLOGY is a Tanzanian technology consultancy and software engineering portfolio by John Samweli Semkuruto. Custom business systems, web applications, database engineering, and IT solutions.'
      },
      hero: {
        eyebrow: 'JNOLOGY / INDEPENDENT TECHNOLOGY PROFESSIONAL / TANZANIA',
        headline_prefix: 'SYSTEMS THAT KEEP BUSINESSES',
        headline_highlight: 'RUNNING.',
        subtitle: 'I design, develop, and implement digital systems that help businesses operate efficiently, solve complex problems, and grow through technology.',
        capabilities: [
          { label: 'SOFTWARE DEVELOPMENT', tone: 'green' },
          { label: 'BUSINESS SYSTEMS', tone: 'ocean' },
          { label: 'IT & DIGITAL SOLUTIONS', tone: 'gold' }
        ],
        primary_cta_label: 'EXPLORE MY WORK',
        primary_cta_href: '#case-studies',
        secondary_cta_label: 'START A PROJECT',
        secondary_cta_href: '#contact',
        meta_location: 'TANZANIA, EAST AFRICA',
        meta_specialization: 'SOFTWARE & SYSTEMS',
        meta_brand: 'JNOLOGY'
      },
      identity_card: {
        header_label: 'CONSULTANT RECORD',
        region_code: 'EAC · TZ',
        brand_label: 'JNOLOGY',
        full_name: 'John Samweli Semkuruto',
        role_title: 'Independent Technology Professional',
        availability_text: 'ACCEPTING PROJECTS',
        portrait_url: 'assets/image/jnology-logo.jpg',
        specialization: 'Software & Business Systems',
        location: 'Tanzania, East Africa',
        verified_skills: 'PHP · JS · MySQL · APIs',
        portfolio_id: 'JNL-TZ-2026-001',
        footer_tagline: 'AFRICAN ROOTS · GLOBAL TECH'
      },
      ticker: {
        items: [
          'WEB DEVELOPMENT',
          'BUSINESS SYSTEMS',
          'DATABASE ENGINEERING',
          'API & SYSTEM INTEGRATION',
          'IT INFRASTRUCTURE',
          'DIGITAL EXPERIENCE'
        ],
        right_label: 'TANZANIA · EAST AFRICA'
      },
      about: {
        section_label: 'SECTION 07 / PROFILE RECORD',
        ref_code: 'REF | BIO-2026',
        paragraphs: [
          'My foundation in Information Technology began with hands-on troubleshooting, networking, and system support — understanding how real-world hardware, connectivity, and day-to-day operations depend on reliable infrastructure.',
          'From there I moved into full web and systems development — building corporate websites, custom business systems, inventory platforms, and database-driven applications for organizations that had outgrown paper records and fragmented spreadsheets.',
          'Today I operate under JNOLOGY — designing, developing, and implementing dependable software and IT solutions across Tanzania and East Africa. Technology should not simply look impressive; it should solve meaningful problems, simplify operations, and create measurable value.'
        ]
      },
      entry_history: {
        title: 'ENTRY HISTORY',
        status_label: 'ENTRY STATUS | CURRENT & ACTIVE',
        rows: [
          { label: 'STARTED IN', value: 'General IT Support' },
          { label: 'FOUNDATION', value: 'Networking & Infrastructure' },
          { label: 'EVOLVED TO', value: 'Web & Database Engineering' },
          { label: 'SPECIALIZED', value: 'Custom Business Systems' },
          { label: 'OPERATES AS', value: 'JNOLOGY' },
          { label: 'FOUNDER', value: 'John Samweli Semkuruto' },
          { label: 'BASED IN', value: 'EAC · Tanzania' },
          { label: 'WORKS ACROSS', value: 'East Africa' }
        ]
      },
      contact: {
        phone_display: '+255 673 374 041 (0673374041)',
        whatsapp_label: 'WhatsApp: 0673 374 041',
        whatsapp_url: 'https://wa.me/255673374041',
        email: 'jnology3@gmail.com',
        location_title: 'JNOLOGY — Software & Systems',
        location_sub: 'East Africa Community · Tanzania',
        hours_days: 'Monday – Friday',
        hours_time: '08:00 – 17:30 EAT',
        linkedin_label: 'LinkedIn (add URL)',
        linkedin_url: '',
        github_label: 'GitHub (add URL)',
        github_url: ''
      },
      footer: {
        copyright: 'Copyright © 2026 John Samweli Semkuruto — JNOLOGY | All Rights Reserved',
        end_marker: '* * * END OF DOCUMENT * * *'
      },
      section_visibility: {
        services: true,
        case_studies: true,
        verifications: true,
        directory: true,
        pricing: true,
        skills: true,
        about: true,
        contact: true
      },
      system: {
        maintenance_mode: false,
        maintenance_message: 'JNOLOGY is performing scheduled system updates. Please email jnology3@gmail.com for urgent project inquiries.',
        enable_help_widget: true,
        default_currency: 'TZS'
      }
    };

    const insertSetting = db.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)');
    for (const [k, v] of Object.entries(defaultSettings)) {
      insertSetting.run(k, JSON.stringify(v), now);
    }
  }

  // 3. Seed Services
  if (Number(db.prepare('SELECT COUNT(*) AS c FROM services').get().c || 0) === 0) {
    const services = [
      {
        code: '01 — WEB',
        tone: 'green',
        icon: 'language',
        title: 'WEB DEVELOPMENT',
        description: 'Corporate websites, landing pages, responsive websites, and custom web applications engineered for speed and clarity.',
        bullets: ['Corporate & institutional websites', 'Responsive custom web applications', 'SEO & performance optimization'],
        stack: 'HTML5 · CSS3 · JS · PHP',
        sort_order: 1
      },
      {
        code: '02 — SYSTEMS',
        tone: 'green',
        icon: 'inventory_2',
        title: 'CUSTOM BUSINESS SYSTEMS',
        description: 'Inventory systems, CRM, POS, booking platforms, business management applications, and administrative dashboards.',
        bullets: ['Inventory, POS & CRM platforms', 'Booking & operations dashboards', 'Role-based admin workflows'],
        stack: 'PHP · MYSQL · JS',
        sort_order: 2
      },
      {
        code: '03 — DATA',
        tone: 'ocean',
        icon: 'database',
        title: 'DATABASE ENGINEERING',
        description: 'Database architecture, MySQL, SQL, data management, query optimization, and secure data integration.',
        bullets: ['Relational schema architecture', 'SQL optimization & indexing', 'Secure backup & data integrity'],
        stack: 'MYSQL · SQL · PDO',
        sort_order: 3
      },
      {
        code: '04 — INFRA',
        tone: 'green',
        icon: 'dns',
        title: 'IT INFRASTRUCTURE & SUPPORT',
        description: 'IT troubleshooting, network configuration, system maintenance, server support, and dependable technical assistance.',
        bullets: ['Network & workstation setup', 'Server deployment & maintenance', 'Ongoing technical troubleshooting'],
        stack: 'LINUX · NETWORKING · DNS',
        sort_order: 4
      },
      {
        code: '05 — APIS',
        tone: 'ocean',
        icon: 'hub',
        title: 'API & SYSTEM INTEGRATION',
        description: 'REST APIs, payment gateway integration, third-party services, notifications, and reliable system connectivity.',
        bullets: ['RESTful API design & consumption', 'Payment & SMS/email gateways', 'Cross-platform data synchronization'],
        stack: 'REST · JSON · WEBHOOKS',
        sort_order: 5
      },
      {
        code: '06 — UX/UI',
        tone: 'gold',
        icon: 'design_services',
        title: 'UI/UX & DIGITAL EXPERIENCE',
        description: 'Interface design, user experience, operational dashboards, responsive layouts, and cohesive digital product experiences.',
        bullets: ['Responsive interface architecture', 'Data-clear operational dashboards', 'Accessible user-centered flows'],
        stack: 'UI SYSTEMS · RESPONSIVE',
        sort_order: 6
      }
    ];
    const stmt = db.prepare(`
      INSERT INTO services (code, tone, icon, title, description, bullets_json, stack, is_visible, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const s of services) {
      stmt.run(s.code, s.tone, s.icon, s.title, s.description, JSON.stringify(s.bullets), s.stack, s.sort_order, now, now);
    }
  }

  // 4. Seed Case Studies
  if (Number(db.prepare('SELECT COUNT(*) AS c FROM case_studies').get().c || 0) === 0) {
    const cases = [
      {
        case_label: 'CASE 01',
        slug: 'champion-tour',
        category: 'tourism',
        badges: ['TOURISM & HOSPITALITY', 'PLATFORM BUILD'],
        title: 'CHAMPION TOUR',
        summary: 'A tourism and hospitality digital platform designed to connect travelers with Tanzanian destinations, hotels, attractions, restaurants, and booking workflows.',
        problem: 'Fragmented tourism listings and manual booking inquiries made it difficult for operators and visitors to coordinate stays, attractions, and dining in one place.',
        solution: 'Structured web platform organizing discovery across hotels, attractions, and restaurants alongside booking-related workflows and administrative management views.',
        features: ['Tourism Discovery', 'Hotels & Stays', 'Attractions & Dining', 'Booking Flows', 'User Dashboards'],
        stack: 'PHP · MySQL · HTML5 · CSS3 · JS',
        status: 'PORTFOLIO ARCHIVE',
        domain: 'champion-tour.jnology.tz',
        image_caption: 'FIG 01.1 — TOURISM & HOSPITALITY PLATFORM',
        placeholder_icon: 'photo_library',
        placeholder_path: 'assets/images/projects/champion-tour.png',
        sort_order: 1
      },
      {
        case_label: 'CASE 02',
        slug: 'jnology-mall',
        category: 'marketplace',
        badges: ['DIGITAL MARKETPLACE', 'E-COMMERCE'],
        title: 'JNOLOGY MALL',
        summary: 'A database-driven digital marketplace platform connecting buyers and sellers with structured product catalogs, order management, and seller dashboards.',
        problem: 'Local merchants needed a unified digital storefront to manage product listings, track orders, and reach buyers without relying solely on manual chat threads.',
        solution: 'Relational MySQL architecture supporting separate buyer browsing, cart/order flows, and seller inventory & order management dashboards.',
        features: ['Buyer & Seller Portals', 'Product Management', 'Order Tracking', 'Database-Driven'],
        stack: 'PHP · MySQL · JS · HTML5 · CSS3',
        status: 'PORTFOLIO ARCHIVE',
        domain: 'mall.jnology.tz',
        image_caption: 'FIG 02.1 — MULTI-VENDOR MARKETPLACE',
        placeholder_icon: 'storefront',
        placeholder_path: 'assets/images/projects/jnology-mall.png',
        sort_order: 2
      },
      {
        case_label: 'CASE 03',
        slug: 'digital-center',
        category: 'business',
        badges: ['BUSINESS SYSTEMS'],
        title: 'JNOLOGY DIGITAL CENTER',
        summary: 'A digital services and business management platform built to organize client service requests, operational workflows, and administrative records.',
        problem: 'Service requests and operational tasks tracked across disconnected notebooks and spreadsheets created delays and poor visibility.',
        solution: 'Centralized web-based business management system structuring service intake, status tracking, and database-backed operational reporting.',
        features: ['Service Intake', 'Status Tracking', 'Admin Records'],
        stack: 'PHP · MySQL · REST APIs · JS',
        status: 'PORTFOLIO ARCHIVE',
        domain: 'digital-center.jnology.tz',
        image_caption: 'FIG 03.1 — DIGITAL SERVICES MANAGEMENT',
        placeholder_icon: 'dashboard',
        placeholder_path: 'assets/images/projects/digital-center.png',
        sort_order: 3
      },
      {
        case_label: 'CASE 04',
        slug: 'vijana-hub',
        category: 'community',
        badges: ['COMMUNITY PLATFORM'],
        title: 'VIJANA COMMUNITY HUB',
        summary: 'A community-focused digital platform built to connect members, share opportunities, and coordinate initiatives online.',
        problem: 'Community initiatives lacked a dedicated, structured digital space for member engagement and resource sharing.',
        solution: 'Responsive web platform with structured community feeds, member-oriented navigation, and clean information hierarchy.',
        features: ['Community Feeds', 'Opportunity Sharing', 'Member Directory'],
        stack: 'HTML5 · CSS3 · JS · PHP · MySQL',
        status: 'PORTFOLIO ARCHIVE',
        domain: 'vijana-hub.jnology.tz',
        image_caption: 'FIG 04.1 — COMMUNITY DIGITAL PLATFORM',
        placeholder_icon: 'groups',
        placeholder_path: 'assets/images/projects/vijana-community.png',
        sort_order: 4
      }
    ];
    const stmt = db.prepare(`
      INSERT INTO case_studies (
        case_label, slug, category, badges_json, title, summary, problem, solution, features_json,
        stack, status, domain, demo_url, repo_url, image_url, image_caption, placeholder_icon, placeholder_path,
        is_visible, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '', ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const c of cases) {
      stmt.run(
        c.case_label, c.slug, c.category, JSON.stringify(c.badges), c.title, c.summary, c.problem, c.solution,
        JSON.stringify(c.features), c.stack, c.status, c.domain, c.image_caption, c.placeholder_icon, c.placeholder_path,
        c.sort_order, now, now
      );
    }
  }

  // 5. Seed Verifications
  if (Number(db.prepare('SELECT COUNT(*) AS c FROM verifications').get().c || 0) === 0) {
    const stmt = db.prepare(`
      INSERT INTO verifications (record_code, badge, tone, quote, client_name, organization, position, project_ref, record_date, is_visible, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    stmt.run(
      'RECORD / VER-01',
      'EDITABLE SLOT',
      'green',
      '[Editable Client Verification Slot] — Replace with a verified client statement detailing the business problem solved, system reliability, and collaboration experience.',
      'Client Name',
      'Organization',
      'Position',
      'Project Relationship',
      'Date',
      1, now, now
    );
    stmt.run(
      'RECORD / VER-02',
      'EDITABLE SLOT',
      'ocean',
      '[Editable Client Verification Slot] — Add verified feedback from a web development, database engineering, or business system deployment.',
      'Client Name',
      'Organization',
      'Position',
      'Project Relationship',
      'Date',
      2, now, now
    );
  }

  // 6. Seed Directory Entries
  if (Number(db.prepare('SELECT COUNT(*) AS c FROM directory_entries').get().c || 0) === 0) {
    const dirs = [
      ['champion-tour', 'ID: PRJ-01', 'champion-tour/', 'TOURISM PLATFORM', 'green', 'PORTFOLIO ARCHIVE', 'Tourism and hospitality discovery platform covering hotels, attractions, restaurants, and booking workflows.', 'Tourism & Hospitality', 'PHP · MySQL · HTML5 · CSS3 · JS', '2026', 'Available on request', '#case-champion-tour', 1],
      ['jnology-mall', 'ID: PRJ-02', 'jnology-mall/', 'MARKETPLACE', 'green', 'PORTFOLIO ARCHIVE', 'Multi-vendor digital marketplace with buyer browsing, product management, order tracking, and seller dashboards.', 'Digital Marketplace', 'PHP · MySQL · JS · HTML5 · CSS3', '2026', 'Available on request', '#case-jnology-mall', 2],
      ['digital-center', 'ID: PRJ-03', 'digital-center/', 'BUSINESS SYSTEM', 'green', 'PORTFOLIO ARCHIVE', 'Digital services and business management platform organizing client requests and operational workflows.', 'Business Systems', 'PHP · MySQL · REST APIs · JS', '2026', 'Available on request', '#case-digital-center', 3],
      ['vijana-community', 'ID: PRJ-04', 'vijana-community/', 'COMMUNITY HUB', 'green', 'PORTFOLIO ARCHIVE', 'Community-focused digital platform built for member engagement, opportunity sharing, and coordination.', 'Community Platform', 'HTML5 · CSS3 · JS · PHP · MySQL', '2026', 'Available on request', '#case-vijana-hub', 4],
      ['web-applications', 'ID: DIR-05', 'web-applications/', 'CLIENT WEBSITES', 'ocean', 'ACTIVE CAPABILITY', 'Corporate websites, landing pages, and responsive custom web applications engineered for businesses.', 'Web Development', 'HTML5 · CSS3 · JavaScript · PHP', '2026', 'Private / Client Repos', '#services', 5],
      ['business-systems', 'ID: DIR-06', 'business-systems/', 'INVENTORY & POS', 'ocean', 'ACTIVE CAPABILITY', 'Inventory, POS, CRM, and operational management dashboards backed by relational MySQL schemas.', 'Business Systems', 'PHP · MySQL · Admin Dashboards', '2026', 'Private / Client Repos', '#services', 6],
      ['technologies', 'ID: DIR-07', 'technologies/', 'PHP · MYSQL · JS', 'gold', 'CORE STACK', 'Core production technologies across frontend, backend, database engineering, and system integration.', 'Technical Profile', 'PHP · JS · MySQL · REST APIs · Linux', '2026', 'N/A', '#skills', 7],
      ['documentation', 'ID: DIR-08', 'documentation/', 'SPECS & GUIDES', 'gold', 'ENGINEERING STANDARDS', 'Architecture specifications, database schemas, deployment guides, and handover documentation.', 'Advisory & Handover', 'Markdown · SQL · Architecture Docs', '2026', 'Included per engagement', '#pricing', 8],
      ['deployments', 'ID: DIR-09', 'deployments/', 'LINUX & HOSTING', 'gold', 'INFRASTRUCTURE', 'Linux server configuration, hosting setup, DNS management, backups, and ongoing maintenance.', 'IT Infrastructure', 'Linux · Apache/Nginx · MySQL · Git', '2026', 'Managed per client', '#services', 9]
    ];
    const stmt = db.prepare(`
      INSERT INTO directory_entries (entry_key, display_id, dir_name, tree_tag, tone, status, description, category, stack, updated_label, repo_info, target_link, is_visible, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const d of dirs) {
      stmt.run(...d, now, now);
    }
  }

  // 7. Seed Engagements / Pricing
  if (Number(db.prepare('SELECT COUNT(*) AS c FROM engagements').get().c || 0) === 0) {
    const stmt = db.prepare(`
      INSERT INTO engagements (code, badge, tone, title, description, deliverables, ideal_client, cta_label, service_select, price_tzs, price_usd, is_featured, is_visible, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    stmt.run(
      'ENG-01', 'ADVISORY', 'green', 'CONSULTATION & TECHNICAL ADVISORY',
      'For businesses needing technical guidance, planning, system architecture, and infrastructure assessment.',
      'System audit, technical roadmap, stack & database recommendations',
      'Organizations planning digital transformation or rescuing stalled projects',
      'DISCUSS YOUR PROJECT', 'Consultation & Technical Advisory',
      'From TZS 350,000 / scope', 'From USD 150 / scope', 0, 1, now, now
    );
    stmt.run(
      'ENG-02', 'CORE DELIVERY', 'green', 'PROJECT-BASED DEVELOPMENT',
      'For clients needing websites, custom web applications, business systems, or third-party integrations delivered end-to-end.',
      'Written scope, UI/UX, full-stack build, database setup, testing & handover',
      'Businesses launching a new platform, portal, or internal operations system',
      'REQUEST A PROPOSAL', 'Project-Based Development',
      'Custom Quote (TZS)', 'Custom Quote (USD)', 1, 2, now, now
    );
    stmt.run(
      'ENG-03', 'RETAINER', 'ocean', 'ONGOING SUPPORT & MAINTENANCE',
      'For clients requiring continuous technical support, system maintenance, monitoring, backups, and iterative improvements.',
      'Security updates, database backups, uptime checks & feature enhancements',
      'Teams operating live web applications or business-critical systems',
      'DISCUSS YOUR PROJECT', 'Ongoing Support & Maintenance',
      'Monthly Retainer (TZS)', 'Monthly Retainer (USD)', 0, 3, now, now
    );
  }

  // 8. Seed Skills
  if (Number(db.prepare('SELECT COUNT(*) AS c FROM skills').get().c || 0) === 0) {
    const skills = [
      ['CAT-01 / FRONTEND', 'green', 'web', 'FRONTEND DEVELOPMENT', 'Semantic HTML5, modern CSS3, responsive layout architecture, and interactive JavaScript interfaces.', ['HTML5', 'CSS3', 'JavaScript', 'Responsive UI'], 1],
      ['CAT-02 / BACKEND', 'green', 'terminal', 'BACKEND DEVELOPMENT', 'Server-side PHP application architecture, authentication, business logic, and modular system design.', ['PHP 8+', 'Business Logic', 'App Architecture'], 2],
      ['CAT-03 / DATABASE', 'ocean', 'storage', 'DATABASE ENGINEERING', 'Relational data modeling, MySQL administration, SQL querying, and data integrity across business records.', ['MySQL', 'SQL', 'Schema Design'], 3],
      ['CAT-04 / INFRASTRUCTURE', 'green', 'router', 'IT & INFRASTRUCTURE', 'Practical networking, IT support, hardware/software troubleshooting, and Linux server fundamentals.', ['Networking', 'IT Support', 'Server Admin'], 4],
      ['CAT-05 / TOOLING', 'gold', 'build', 'DEVELOPMENT TOOLS', 'Daily engineering workflow using version control, local server stacks, and Linux environments.', ['VS Code', 'Git & GitHub', 'XAMPP', 'Linux'], 5],
      ['CAT-06 / INTEGRATION', 'ocean', 'api', 'SYSTEM INTEGRATION', 'Connecting applications via REST APIs, third-party services, notification channels, and payment workflows.', ['REST APIs', 'Third-Party APIs', 'Payments'], 6]
    ];
    const stmt = db.prepare(`
      INSERT INTO skills (cat_code, tone, icon, title, description, tags_json, is_visible, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const sk of skills) {
      stmt.run(sk[0], sk[1], sk[2], sk[3], sk[4], JSON.stringify(sk[5]), sk[6], now, now);
    }
  }

  // 9. Seed Starter Code Snippets (Selected Code & Injections)
  if (Number(db.prepare('SELECT COUNT(*) AS c FROM code_snippets').get().c || 0) === 0) {
    const snippets = [
      {
        title: 'JNOLOGY Schema.org JSON-LD',
        slug: 'jnology-schema-jsonld',
        language: 'html',
        category: 'seo',
        inject_location: 'head',
        code: `<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "ProfessionalService",\n  "name": "JNOLOGY",\n  "founder": "John Samweli Semkuruto",\n  "areaServed": "Tanzania, East Africa",\n  "email": "jnology3@gmail.com",\n  "description": "Custom business systems, web applications, database engineering, and IT solutions."\n}\n</script>`,
        description: 'Structured SEO metadata injected into the public <head> so search engines index JNOLOGY services accurately.',
        is_active: 1,
        is_selected: 1,
        sort_order: 1
      },
      {
        title: 'Smooth Section Highlight CSS',
        slug: 'smooth-section-highlight-css',
        language: 'css',
        category: 'ui-enhancement',
        inject_location: 'head',
        code: `<style>\n  :target { scroll-margin-top: 76px; }\n</style>`,
        description: 'Ensures anchor links (#services, #case-studies, etc.) land cleanly below the sticky top navigation bar.',
        is_active: 1,
        is_selected: 1,
        sort_order: 2
      },
      {
        title: 'Custom Telemetry Hook Template',
        slug: 'custom-telemetry-hook-template',
        language: 'javascript',
        category: 'analytics',
        inject_location: 'none',
        code: `// Example external hook (inactive by default)\nwindow.addEventListener('jnology:inquiry', function (e) {\n  console.info('New inquiry submitted:', e.detail);\n});`,
        description: 'Reusable client-side hook template for connecting third-party analytics or CRM pixels when needed.',
        is_active: 0,
        is_selected: 0,
        sort_order: 3
      }
    ];
    const stmt = db.prepare(`
      INSERT INTO code_snippets (title, slug, language, category, inject_location, code, description, is_active, is_selected, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const sn of snippets) {
      stmt.run(sn.title, sn.slug, sn.language, sn.category, sn.inject_location, sn.code, sn.description, sn.is_active, sn.is_selected, sn.sort_order, now, now);
    }
  }

  // 10. Seed Help & FAQ Articles
  if (Number(db.prepare('SELECT COUNT(*) AS c FROM help_articles').get().c || 0) === 0) {
    const helpItems = [
      {
        code: 'HLP-01',
        category: 'Client Engagement',
        question: 'How do I start a software or website project with JNOLOGY?',
        answer: 'Use the "Start a Project" inquiry form at the bottom of the portfolio or select any service card to pre-fill your request. Describe your goals, preferred currency (TZS or USD), and timeline, and JNOLOGY will respond with a structured scope and quotation.',
        audience: 'public',
        sort_order: 1
      },
      {
        code: 'HLP-02',
        category: 'Pricing & Currency',
        question: 'Can project quotations be issued in TZS or USD?',
        answer: 'Yes. In the Engagements & Pricing section you can switch between TZS (Tanzanian Shillings) and USD (United States Dollars) before sending your inquiry. Every proposal includes clear deliverables and milestones.',
        audience: 'public',
        sort_order: 2
      },
      {
        code: 'HLP-03',
        category: 'Support & Maintenance',
        question: 'Does JNOLOGY provide post-launch hosting, backups, and maintenance?',
        answer: 'Yes. Through the Ongoing Support & Maintenance retainer (ENG-03), JNOLOGY provides server monitoring, database backups, security patches, and iterative feature updates.',
        audience: 'both',
        sort_order: 3
      },
      {
        code: 'HLP-04',
        category: 'Admin Control',
        question: 'How do I edit, update, or delete portfolio data and selected code?',
        answer: 'In the Admin Dashboard (/admin), open any module (Services, Case Studies, Verifications, Directory, Pricing, Skills, Inquiries, Code Snippets, or Help & FAQ). Use row checkboxes to select one or multiple records, then use the Bulk Bar to Publish, Hide, View/Export Selected Code (JSON/HTML/SQL), or Delete.',
        audience: 'admin',
        sort_order: 4
      },
      {
        code: 'HLP-05',
        category: 'Server & Backups',
        question: 'How is the JNOLOGY server monitored and backed up?',
        answer: 'The Node.js server continuously records HTTP latency, error counts, SQLite DB size, memory usage, page views, and Admin Audit Logs. You can download a full JSON backup anytime from System -> Backup & Restore and restore it in one click.',
        audience: 'admin',
        sort_order: 5
      }
    ];
    const stmt = db.prepare(`
      INSERT INTO help_articles (code, category, question, answer, audience, is_visible, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const h of helpItems) {
      stmt.run(h.code, h.category, h.question, h.answer, h.audience, h.sort_order, now, now);
    }
  }
}

module.exports = {
  initDatabase,
  toNum,
  DB_PATH
};
