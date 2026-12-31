# Gurbani Guide

Ask a question in English or Gurmukhi and get the lines of Sri Guru Granth Sahib Ji that speak to it, quoted exactly as they stand in the Shabad OS database, each with its ang and line number. If an LLM key is set, the app also picks the most relevant passages and adds a short plain-English explanation of them.

The model never writes Gurbani. Every quoted line comes straight from the database and is checked against it before it is shown, and any Gurmukhi script in the model's explanation is removed.

## Run it locally

Needs Node.js 22.5 or newer (for the built-in SQLite module).

```bash
cd backend
npm run setup     # installs dependencies and builds data/sggs.sqlite (about 10 seconds, ~60 MB)
npm start         # http://localhost:3000
```

Optional: copy `backend/.env.example` to `backend/.env` and set `OPENAI_API_KEY` to turn on explanations. Without a key the app still works and returns the closest lines by keyword.

## Where the data comes from

`scripts/build-sggs-db.js` downloads the official [`@shabados/database`](https://github.com/shabados/database) release from npm (pinned to 4.8.7), reads all 60,555 lines of Sri Guru Granth Sahib Ji across 1,430 angs, converts the Gurmukhi to Unicode with Shabad OS's own [`gurmukhi-utils`](https://github.com/shabados/gurmukhi-utils), and writes `data/sggs.sqlite` with a full-text index.

Each line carries: Gurmukhi (Unicode and the original ASCII), English transliteration, the English translation by Dr. Sant Singh Khalsa, the English translation by Bhai Manmohan Singh, and the Punjabi teeka by Prof. Sahib Singh.

The built database is not committed. Shabad OS marks Gurbani itself as public domain, but states that translations and other supporting text are "subject to their respective source copyrights, some by other authors" (see `docs/licensing.md` in the [Shabad OS database repository](https://github.com/shabados/database)). Downloading at setup keeps this repository clear of that question. Credit Shabad OS and the translators wherever the app is shown publicly.

BaniDB is a second official source with a public API. It is not used yet; Shabad OS was chosen because the full database can be downloaded and searched offline.

## API

| Method | Path | Returns |
|---|---|---|
| POST | `/api/ask` with `{"question": "..."}` | `{ passages, explanation, note, mode }` |
| GET | `/api/shabad/:id` | every line of one shabad |
| GET | `/api/ang/:n` | every line on ang `n` (1 to 1430) |
| GET | `/health` | database version and whether explanations are on |

Each line in a response has `citation` ("Ang 466, line 18"), `gurmukhi`, `transliteration`, `english`, `englishAlt`, `punjabi`, `writer`, `raag` and `rahao`.

## Deploy

Any Node host works. On Render, for example, create a Web Service from this repository with:

- Build command: `cd backend && npm run setup`
- Start command: `cd backend && npm start`
- Environment: `NODE_VERSION=22`, and `OPENAI_API_KEY` if you want explanations

`render.yaml` holds the same settings.

## What changed in v2

- Loaded the full Granth from Shabad OS in place of the 22 hand-entered verses.
- Replaced the Supabase and embeddings pipeline with a local SQLite full-text index. No database account needed.
- Removed the WhatsApp bot. It used `whatsapp-web.js`, an unofficial client that WhatsApp bans numbers for. A WhatsApp channel, if wanted later, should use Meta's official WhatsApp Cloud API.
- Kathakar teachings are no longer used in answers. `data/kathakar-profiles.json` is kept for reference only; teachings should be added back only from recorded, citable katha.

## Tests

```bash
cd backend && npm test
```

## License

Code: MIT. Scripture and translations: see Shabad OS licensing above.
