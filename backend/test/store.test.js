const test = require('node:test');
const assert = require('node:assert');
const store = require('../src/sggs/store');
const { answer } = require('../src/answer');

delete process.env.OPENAI_API_KEY;

test('database holds the full Granth', () => {
  const m = store.meta();
  assert.ok(Number(m.line_count) > 60000);
  assert.strictEqual(store.getAng(1430).length > 0, true);
});

test('Mool Mantar is stored correctly in Unicode', () => {
  const first = store.getAng(1)[0];
  assert.strictEqual(first.gurmukhi, 'ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ ਅਕਾਲ ਮੂਰਤਿ ਅਜੂਨੀ ਸੈਭੰ ਗੁਰ ਪ੍ਰਸਾਦਿ ॥');
  assert.strictEqual(first.citation, 'Ang 1, line 1');
});

test('Gurmukhi phrase finds its exact line', () => {
  const r = store.search('ਹਉਮੈ ਦੀਰਘ ਰੋਗੁ');
  assert.strictEqual(r.shabads[0].lines[0].citation, 'Ang 466, line 18');
});

test('English question returns cited, verbatim lines without an LLM', async () => {
  const a = await answer('How do I deal with anger?');
  assert.strictEqual(a.mode, 'keyword');
  assert.ok(a.passages.length > 0);
  for (const p of a.passages) {
    for (const l of p.lines) {
      assert.match(l.citation, /^Ang \d+, line \d+$/);
      assert.ok(store.isVerbatim(l.id, l.gurmukhi));
    }
  }
});

test('LLM output is stripped of Gurmukhi', () => {
  const { stripGurmukhi } = require('../src/llm');
  assert.strictEqual(stripGurmukhi('This line ਹਉਮੈ means ego [1]'), 'This line means ego [1]');
});
