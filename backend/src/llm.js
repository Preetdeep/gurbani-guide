// Optional LLM. Used only to pick search words and to explain lines already pulled from the database.
// It never supplies Gurbani: any Gurmukhi script in its output is removed before it reaches the user.
let client = null;
const enabled = () => Boolean(process.env.OPENAI_API_KEY);

function getClient() {
  if (!client) {
    const OpenAI = require('openai');
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, baseURL: process.env.OPENAI_BASE_URL || undefined });
  }
  return client;
}

async function json(system, user) {
  const res = await getClient().chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    temperature: 0.2,
    response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  });
  return JSON.parse(res.choices[0].message.content || '{}');
}

const stripGurmukhi = (s) => String(s || '').replace(/[\u0A00-\u0A7F]+/g, '').replace(/\s{2,}/g, ' ').trim();

async function searchTerms(question) {
  const out = await json(
    'You help search English translations of Sri Guru Granth Sahib Ji. Return JSON {"terms": [...]} with 4 to 8 single English words or short phrases that such translations would use for the theme of the question (for example anger -> "anger", "wrath"; ego -> "egotism", "pride"). No Gurmukhi.',
    question,
  );
  return Array.isArray(out.terms) ? out.terms.map(String).slice(0, 8) : [];
}

async function explain(question, candidates) {
  const passages = candidates.map((c, i) => {
    const lines = [...c.lines, ...(c.rahao ? [c.rahao] : [])].map((l) => `${l.citation}: ${l.english}`).join('\n');
    return `[${i + 1}] ${c.writer}, ${c.raag}\n${lines}`;
  }).join('\n\n');
  const out = await json(
    `You explain Sri Guru Granth Sahib Ji to a seeker. You are given numbered passages, each an English translation with its ang citation.
Rules:
- Choose up to 3 passages that actually speak to the question. Return their numbers in "picks", best first. If none fit, return an empty list.
- Write "explanation": 80 to 150 words in plain English on what the chosen passages say about the question, referring to them as [1], [2].
- Explain only what the passages say. Do not invent or quote other verses. Do not write any Gurmukhi. Do not attribute teachings to any scholar, kathakar or living person.
- Be humble: this is an explanation of translations, not an authoritative interpretation.
Return JSON {"picks": [numbers], "explanation": "..."}.`,
    `Question: ${question}\n\nPassages:\n${passages}`,
  );
  const picks = (Array.isArray(out.picks) ? out.picks : [])
    .map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= candidates.length);
  return { picks: [...new Set(picks)].slice(0, 3), explanation: stripGurmukhi(out.explanation) };
}

module.exports = { enabled, searchTerms, explain, stripGurmukhi };
