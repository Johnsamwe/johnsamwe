const fs = require('node:fs');
const path = require('node:path');
const { initDatabase } = require('../src/db');

function safeParse(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

const { db } = initDatabase();

const settingsRows = db.prepare('SELECT key, value FROM site_settings').all();
const settings = {};
for (const r of settingsRows) {
  settings[r.key] = safeParse(r.value, {});
}

const services = db.prepare('SELECT * FROM services ORDER BY sort_order ASC, id ASC').all()
  .map((s) => ({ ...s, bullets: safeParse(s.bullets_json, []) }));

const case_studies = db.prepare('SELECT * FROM case_studies ORDER BY sort_order ASC, id ASC').all()
  .map((c) => ({
    ...c,
    badges: safeParse(c.badges_json, []),
    features: safeParse(c.features_json, [])
  }));

const verifications = db.prepare('SELECT * FROM verifications ORDER BY sort_order ASC, id ASC').all();
const directory_entries = db.prepare('SELECT * FROM directory_entries ORDER BY sort_order ASC, id ASC').all();
const engagements = db.prepare('SELECT * FROM engagements ORDER BY sort_order ASC, id ASC').all();
const skills = db.prepare('SELECT * FROM skills ORDER BY sort_order ASC, id ASC').all()
  .map((sk) => ({ ...sk, tags: safeParse(sk.tags_json, []) }));
const code_snippets = db.prepare('SELECT * FROM code_snippets ORDER BY sort_order ASC, id ASC').all();
const help_articles = db.prepare('SELECT * FROM help_articles ORDER BY sort_order ASC, id ASC').all();

const snapshot = {
  version: '1.0',
  generated_at: new Date().toISOString(),
  settings,
  services,
  case_studies,
  verifications,
  directory_entries,
  engagements,
  skills,
  inquiries: [],
  payments: [],
  code_snippets,
  help_articles,
  audit_logs: []
};

const outDir = path.join(__dirname, '..', 'public', 'data');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'site-data.json');
fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');

console.log(`Exported static site snapshot to ${outFile}`);
console.log(`Counts -> services: ${services.length}, case_studies: ${case_studies.length}, verifications: ${verifications.length}, directory_entries: ${directory_entries.length}, engagements: ${engagements.length}, skills: ${skills.length}, code_snippets: ${code_snippets.length}, help_articles: ${help_articles.length}`);
db.close();
