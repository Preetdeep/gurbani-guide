require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const store = require('./sggs/store');
const { answer } = require('./answer');
const llm = require('./llm');

const app = express();
app.use(helmet({ contentSecurityPolicy: { directives: { 'script-src': ["'self'"] } } }));
app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, '../web')));

app.get('/health', (req, res) => {
  let data = null;
  try { data = store.meta(); } catch (e) { data = { error: e.message }; }
  res.json({ status: 'ok', data, explanations: llm.enabled() });
});

app.post('/api/ask', async (req, res, next) => {
  try { res.json(await answer(req.body && req.body.question)); } catch (e) { next(e); }
});

app.get('/api/shabad/:id', (req, res) => {
  const lines = store.getShabad(req.params.id);
  if (!lines.length) return res.status(404).json({ error: 'Shabad not found' });
  return res.json({ shabadId: req.params.id, lines });
});

app.get('/api/ang/:n', (req, res) => {
  const n = Number(req.params.n);
  if (!Number.isInteger(n) || n < 1 || n > 1430) return res.status(400).json({ error: 'Ang must be 1 to 1430' });
  return res.json({ ang: n, lines: store.getAng(n) });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message.includes('not found at') ? err.message : 'Something went wrong' });
});

if (require.main === module) {
  store.meta(); // fail fast if the database has not been built
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Gurbani Guide running at http://localhost:${PORT}`));
}

module.exports = app;
