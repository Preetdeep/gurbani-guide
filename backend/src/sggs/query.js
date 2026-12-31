// Turns a plain-language question into an FTS5 query over the translations.
const STOP = new Set(`a about above after again against all am an and any are as at be because been before being
below between both but by can could did do does doing down during each few for from further had has have having he
her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of
off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them
themselves then there these they this those through to too under until up very was we were what when where which while
who whom why will with would you your yours yourself yourselves gurbani guru granth sahib ji say says said tell teach
teaches teaching mean meaning means deal dealing handle cope feel feeling get got give make way ways want need please
help know does sikh sikhism`.split(/\s+/));

// Common words people use, mapped to the vocabulary the translations use.
const SYNONYMS = {
  anger: ['anger', 'wrath', 'krodh'], angry: ['anger', 'wrath'],
  ego: ['ego', 'egotism', 'haumai', 'pride'], pride: ['pride', 'egotism', 'ego'], arrogance: ['pride', 'egotism'],
  greed: ['greed', 'lobh'], lust: ['lust', 'sexual desire', 'kaam'], attachment: ['attachment', 'moh'],
  fear: ['fear', 'afraid', 'fearless'], anxiety: ['anxiety', 'worry', 'anxious'], anxious: ['anxiety', 'worry', 'anxious'], worried: ['anxiety', 'worry'], worry: ['anxiety', 'worry', 'anxious'],
  stress: ['anxiety', 'worry', 'pain'], sad: ['sorrow', 'pain', 'suffering'], sadness: ['sorrow', 'pain', 'suffering'],
  depression: ['sorrow', 'pain', 'suffering', 'despair'], grief: ['sorrow', 'grief', 'mourn'],
  death: ['death', 'die', 'dies', 'messenger of death'], dying: ['death', 'die'],
  god: ['god', 'lord', 'creator'], happiness: ['peace', 'bliss', 'joy', 'happiness'], happy: ['peace', 'bliss', 'joy'],
  peace: ['peace', 'tranquility', 'poise'], work: ['work', 'deeds', 'labor', 'actions'], job: ['work', 'labor', 'deeds'],
  money: ['wealth', 'money', 'riches', 'maya'], wealth: ['wealth', 'riches', 'maya'],
  meditation: ['meditate', 'meditation', 'naam', 'simran'], meditate: ['meditate', 'naam'],
  forgiveness: ['forgive', 'forgiveness'], forgive: ['forgive', 'forgiveness'],
  humility: ['humility', 'humble', 'meek'], humble: ['humility', 'humble'],
  love: ['love', 'beloved'], marriage: ['husband', 'bride', 'wife', 'marriage'], family: ['family', 'children', 'mother', 'father'],
  service: ['service', 'serve', 'seva'], seva: ['service', 'serve', 'seva'], truth: ['truth', 'true'],
  failure: ['failure', 'loss', 'lose'], success: ['success', 'fruitful', 'rewards'],
};

const tokenize = (s) => (s.toLowerCase().match(/[a-z']+/g) || []).map((w) => w.replace(/'s$|'/g, ''));
const GURMUKHI = /[\u0A00-\u0A7F]/;

function buildQuery(question, extraTerms = []) {
  if (GURMUKHI.test(question)) {
    const words = question.match(/[\u0A00-\u0A7F]+/g) || [];
    return {
      column: 'gurmukhi',
      phrase: `"${words.join(' ')}"`,
      match: words.map((w) => `"${w}"`).join(' OR '),
      terms: words,
    };
  }
  const words = tokenize(question).filter((w) => w.length > 2 && !STOP.has(w));
  const terms = new Set();
  for (const w of [...words, ...extraTerms.map((t) => t.toLowerCase())]) {
    (SYNONYMS[w] || [w]).forEach((t) => terms.add(t));
  }
  const list = [...terms].filter(Boolean).slice(0, 24);
  const match = list.map((t) => `"${t.replace(/"/g, '')}"`).join(' OR ');
  return { column: 'english', match, terms: list };
}

module.exports = { buildQuery, tokenize, GURMUKHI };
