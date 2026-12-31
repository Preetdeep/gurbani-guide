// Read-only access to data/sggs.sqlite, built from the Shabad OS database.
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');
const { buildQuery } = require('./query');

const DB_PATH = process.env.SGGS_DB_PATH || path.resolve(__dirname, '../../../data/sggs.sqlite');
const cleanTranslit = (s) => (s ? s.replace(/[;,.](?=\s|$)/g, '') : s);

let db;
function open() {
  if (db) return db;
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`Scripture database not found at ${DB_PATH}. Run: npm run build-db`);
  }
  db = new DatabaseSync(DB_PATH, { readOnly: true });
  return db;
}

function toLine(r) {
  return {
    id: r.id,
    shabadId: r.shabad_id,
    ang: r.ang,
    line: r.line,
    citation: `Ang ${r.ang}, line ${r.line}`,
    writer: r.writer,
    raag: r.raag,
    rahao: r.line_type === 3,
    gurmukhi: r.gurmukhi,
    transliteration: cleanTranslit(r.translit_en),
    english: r.en_ssk,
    englishAlt: r.en_mms,
    punjabi: r.pa_ss,
  };
}

function meta() {
  return Object.fromEntries(open().prepare('SELECT key, value FROM meta').all().map((m) => [m.key, m.value]));
}

/**
 * Finds the shabads that best match a question.
 * Returns up to `limit` shabads, each with its best matching lines and its Rahao line.
 */
function search(question, { limit = 3, linesPerShabad = 2, extraTerms = [] } = {}) {
  const q = buildQuery(question, extraTerms);
  if (!q.match) return { query: q, shabads: [] };
  const d = open();
  const col = q.column === 'gurmukhi' ? '{gurmukhi}' : '{english translit}';
  const find = d.prepare(`
    SELECT l.*, bm25(lines_fts, 1.0, 0.4, 1.0) AS score
    FROM lines_fts JOIN lines l ON l.rowid = lines_fts.rowid
    WHERE lines_fts MATCH ? AND l.line_type IN (3, 4)
    ORDER BY score LIMIT 400`);
  // Gurmukhi input: an exact phrase match wins over loose word matches.
  let hits = q.phrase ? find.all(`${col} : ${q.phrase}`) : [];
  if (!hits.length) hits = find.all(`${col} : (${q.match})`);

  // Group by shabad. A shabad scores by its best line plus a little for each further matching line.
  const groups = new Map();
  for (const h of hits) {
    const g = groups.get(h.shabad_id) || { shabadId: h.shabad_id, best: 0, lines: [] };
    g.lines.push(h);
    g.best += g.lines.length === 1 ? -h.score : -h.score * 0.25;
    groups.set(h.shabad_id, g);
  }
  const rahao = d.prepare('SELECT * FROM lines WHERE shabad_id = ? AND line_type = 3 LIMIT 1');
  const shabads = [...groups.values()]
    .sort((a, b) => b.best - a.best)
    .slice(0, limit)
    .map((g) => {
      const top = g.lines.slice(0, linesPerShabad).sort((a, b) => a.rowid - b.rowid);
      const r = rahao.get(g.shabadId);
      const first = top[0];
      return {
        shabadId: g.shabadId,
        writer: first.writer,
        raag: first.raag,
        ang: first.ang,
        score: Number(g.best.toFixed(3)),
        lines: top.map(toLine),
        // Show the Rahao (the shabad's central line) when it sits near the matched lines.
        rahao: r && !top.some((t) => t.id === r.id) && Math.abs(r.ang - first.ang) <= 2 ? toLine(r) : null,
      };
    });
  return { query: q, shabads };
}

function getShabad(shabadId) {
  return open().prepare('SELECT * FROM lines WHERE shabad_id = ? ORDER BY rowid').all(shabadId).map(toLine);
}

function getAng(ang) {
  return open().prepare('SELECT * FROM lines WHERE ang = ? ORDER BY rowid').all(Number(ang)).map(toLine);
}

/** True when `gurmukhi` is exactly the stored text of line `id`. Used to guard every quote. */
function isVerbatim(id, gurmukhi) {
  const r = open().prepare('SELECT gurmukhi FROM lines WHERE id = ?').get(id);
  return !!r && r.gurmukhi === gurmukhi;
}

module.exports = { search, getShabad, getAng, isVerbatim, meta, DB_PATH };
