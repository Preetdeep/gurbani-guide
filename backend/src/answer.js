const store = require('./sggs/store');
const llm = require('./llm');

const NO_LLM_NOTE = 'These are the closest lines by keyword. Add an OPENAI_API_KEY to get a short explanation.';

/**
 * Answers a question with lines quoted exactly from the database.
 * Shape: { question, passages: [{ n, writer, raag, ang, lines, rahao }], explanation, note, mode }
 */
async function answer(question) {
  const q = String(question || '').trim().slice(0, 500);
  if (!q) return { question: q, passages: [], explanation: null, note: 'Ask a question.', mode: 'empty' };

  let passages;
  let explanation = null;
  let note = null;
  let mode = 'keyword';

  if (llm.enabled()) {
    try {
      const extra = await llm.searchTerms(q);
      const candidates = store.search(q, { limit: 8, extraTerms: extra }).shabads;
      const { picks, explanation: text } = await llm.explain(q, candidates);
      passages = picks.map((n) => candidates[n - 1]);
      // The model cites candidate numbers; renumber them to match the passages shown.
      const renum = new Map(picks.map((n, i) => [n, i + 1]));
      explanation = text
        ? text.replace(/\[(\d+)\]/g, (m, n) => (renum.has(Number(n)) ? `[${renum.get(Number(n))}]` : '')).replace(/\s{2,}/g, ' ').trim()
        : null;
      mode = 'llm';
      if (!passages.length) note = 'I could not find lines that speak directly to this. Try other words.';
    } catch (err) {
      console.error('LLM step failed, falling back to keyword search:', err.message);
      note = 'The explanation service failed, so these are keyword matches only.';
    }
  }
  if (!passages) {
    passages = store.search(q, { limit: 3 }).shabads;
    if (!note) note = passages.length ? NO_LLM_NOTE : 'No matching lines found. Try other words.';
  }

  // Guard: every quoted line must be byte-for-byte what the database holds.
  for (const p of passages) {
    for (const l of [...p.lines, ...(p.rahao ? [p.rahao] : [])]) {
      if (!store.isVerbatim(l.id, l.gurmukhi)) throw new Error(`Quote check failed for line ${l.id}`);
    }
  }
  return { question: q, passages: passages.map((p, i) => ({ n: i + 1, ...p })), explanation, note, mode };
}

module.exports = { answer };
