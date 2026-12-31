#!/usr/bin/env node
/**
 * Builds data/sggs.sqlite from the official Shabad OS database.
 *
 * 1. Downloads the pinned @shabados/database release from npm (npm pack, no install scripts run).
 * 2. Reads Sri Guru Granth Sahib Ji lines (source_id 1) with their translations.
 * 3. Converts Gurmukhi to Unicode with Shabad OS's own gurmukhi-utils.
 * 4. Writes a compact SQLite file with an FTS5 search index.
 *
 * The scripture text is copied as stored; nothing is rewritten.
 * Usage: node scripts/build-sggs-db.js   (run from repo root or anywhere)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

process.removeAllListeners('warning'); // hide node:sqlite experimental warning
const { DatabaseSync } = require('node:sqlite');
const { toUnicode, stripVishraams } = require('../backend/node_modules/gurmukhi-utils');

const SHABADOS_VERSION = process.env.SHABADOS_DB_VERSION || '4.8.7';
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'sggs.sqlite');

// translation_sources ids in the Shabad OS database (SGGS only)
const TR = { SANT_SINGH_KHALSA: 1, MANMOHAN_SINGH_EN: 2, SAHIB_SINGH_PA: 6 };
const LANG = { ENGLISH: 1, HINDI: 4 };

function fetchShabadOs() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shabados-'));
  console.log(`Downloading @shabados/database@${SHABADOS_VERSION} ...`);
  const tgz = execFileSync('npm', ['pack', `@shabados/database@${SHABADOS_VERSION}`, '--silent'], {
    cwd: dir, encoding: 'utf8', shell: process.platform === 'win32',
  }).trim().split('\n').pop();
  execFileSync('tar', ['xzf', tgz, 'package/build/database.sqlite', 'package/LICENSE.md', 'package/docs/licensing.md'], { cwd: dir });
  return { dir, file: path.join(dir, 'package', 'build', 'database.sqlite') };
}

function main() {
  const src = process.argv[2] ? { file: path.resolve(process.argv[2]) } : fetchShabadOs();
  const db = new DatabaseSync(src.file, { readOnly: true });

  const rows = db.prepare(`
    SELECT l.id, l.shabad_id, l.source_page AS ang, l.source_line AS line, l.gurmukhi, l.type_id, l.order_id,
           w.name_english AS writer, sec.name_english AS raag
    FROM lines l
    JOIN shabads s ON s.id = l.shabad_id
    JOIN writers w ON w.id = s.writer_id
    JOIN sections sec ON sec.id = s.section_id
    WHERE s.source_id = 1
    ORDER BY l.order_id`).all();

  const tr = db.prepare(`SELECT t.line_id, t.translation_source_id AS sid, t.translation FROM translations t
    JOIN lines l ON l.id = t.line_id JOIN shabads s ON s.id = l.shabad_id
    WHERE s.source_id = 1 AND t.translation_source_id IN (1,2,6)`).all();
  const tl = db.prepare(`SELECT t.line_id, t.language_id AS lid, t.transliteration FROM transliterations t
    JOIN lines l ON l.id = t.line_id JOIN shabads s ON s.id = l.shabad_id
    WHERE s.source_id = 1 AND t.language_id IN (1,4)`).all();

  const trMap = new Map();
  for (const t of tr) {
    if (!trMap.has(t.line_id)) trMap.set(t.line_id, {});
    trMap.get(t.line_id)[t.sid] = t.translation;
  }
  const tlMap = new Map();
  for (const t of tl) {
    if (!tlMap.has(t.line_id)) tlMap.set(t.line_id, {});
    tlMap.get(t.line_id)[t.lid] = t.transliteration;
  }
  db.close();

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  if (fs.existsSync(OUT)) fs.unlinkSync(OUT);
  const out = new DatabaseSync(OUT);
  out.exec(`
    PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE lines (
      rowid INTEGER PRIMARY KEY, id TEXT UNIQUE, shabad_id TEXT, ang INTEGER, line INTEGER,
      line_type INTEGER, writer TEXT, raag TEXT,
      gurmukhi TEXT NOT NULL, gurmukhi_ascii TEXT NOT NULL,
      translit_en TEXT, translit_hi TEXT,
      en_ssk TEXT, en_mms TEXT, pa_ss TEXT
    );
    CREATE INDEX lines_shabad ON lines(shabad_id);
    CREATE INDEX lines_ang ON lines(ang, line);
    CREATE VIRTUAL TABLE lines_fts USING fts5(
      english, translit, gurmukhi, content='lines', content_rowid='rowid',
      tokenize = 'porter unicode61 remove_diacritics 0'
    );`);

  const ins = out.prepare(`INSERT INTO lines (rowid,id,shabad_id,ang,line,line_type,writer,raag,gurmukhi,gurmukhi_ascii,
    translit_en,translit_hi,en_ssk,en_mms,pa_ss) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insFts = out.prepare('INSERT INTO lines_fts (rowid, english, translit, gurmukhi) VALUES (?,?,?,?)');

  out.exec('BEGIN');
  rows.forEach((r, i) => {
    const t = trMap.get(r.id) || {};
    const x = tlMap.get(r.id) || {};
    const uni = toUnicode(stripVishraams(r.gurmukhi));
    const rowid = i + 1;
    ins.run(rowid, r.id, r.shabad_id, r.ang, r.line, r.type_id, r.writer, r.raag, uni, r.gurmukhi,
      x[LANG.ENGLISH] || null, x[LANG.HINDI] || null,
      t[TR.SANT_SINGH_KHALSA] || null, t[TR.MANMOHAN_SINGH_EN] || null, t[TR.SAHIB_SINGH_PA] || null);
    insFts.run(rowid, [t[TR.SANT_SINGH_KHALSA], t[TR.MANMOHAN_SINGH_EN]].filter(Boolean).join(' \n '),
      x[LANG.ENGLISH] || '', uni);
  });
  const meta = out.prepare('INSERT INTO meta VALUES (?,?)');
  meta.run('source', `@shabados/database@${SHABADOS_VERSION}`);
  meta.run('built_at', new Date().toISOString());
  meta.run('line_count', String(rows.length));
  out.exec('COMMIT');
  out.exec("INSERT INTO lines_fts(lines_fts) VALUES('optimize'); VACUUM;");
  out.close();

  const angs = new Set(rows.map((r) => r.ang));
  console.log(`Wrote ${OUT}`);
  console.log(`  ${rows.length} lines across ${angs.size} angs (expected 1430)`);
  if (src.dir) fs.rmSync(src.dir, { recursive: true, force: true });
}

main();
