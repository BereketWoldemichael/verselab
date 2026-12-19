# VerseLab

**Paste a rap verse and see every rhyme, multisyllabic rhyme, and how your flow sits on the beat.**

**[Try it live →](https://bereketwoldemichael.github.io/verselab/)**

![VerseLab screenshot](docs/screenshot.png)

Most rhyme tools match spelling. Rappers rhyme on *sound*, and usually on vowels ("money / hungry",
"gold chain / cold rain"). VerseLab converts every word to phonemes with the CMU Pronouncing
Dictionary (126k words) and analyzes the verse at the sound level.

## Features

- **Rhyme families**: words grouped by shared vowel sounds and color-coded, including slant rhymes
- **Rhyme scheme**: AABB / ABAB letters per bar, computed with union-find over matching line endings
- **Multisyllabic rhymes**: longest shared run of vowel sounds between nearby bars
- **Flow analysis**: syllables per bar, and syllables per second when you enter the beat's BPM
- **Verse stats**: rhyme density, average syllables per bar, vocabulary variety
- **Slang handling**: common rap spellings (finna, tryna, nothin) map to real pronunciations;
  unknown words fall back to a spelling-based estimate and are flagged in the UI

## Stack

| Layer | Tech |
|---|---|
| API | Python, FastAPI, Pydantic validation |
| Phonetics | CMU Pronouncing Dictionary (`cmudict`) |
| Frontend | React + Vite |
| Tests / CI | pytest, GitHub Actions (backend tests + frontend build on every push) |

## Two ways it runs

- **Live demo (in the browser):** the GitHub Pages build runs a JavaScript port of the
  analysis engine (`frontend/src/engine/`) with the CMU dictionary shipped as a static file
  (~860 KB gzipped). No server needed.
- **API (Python):** the original FastAPI service in `backend/`, used in local dev and
  available for any other client.

`frontend/tests/parity.test.mjs` runs both engines on 400+ verses (hand-written edge cases
plus random ones mixing dictionary words, slang, unknown words and headers) and fails if the
results differ in any field. Matching Python exactly meant reproducing its float rounding
(ties to even) and Python 3.12's compensated `sum()` in JavaScript. The test runs in CI.

## Run locally

```bash
# API (http://localhost:8000, docs at /docs)
cd backend
pip install -r requirements.txt -r requirements-dev.txt
uvicorn app.main:app --reload
pytest -q

# Frontend (http://localhost:5173, proxies /api to the API)
cd frontend
npm install
npm run dev
```

## API

`POST /api/analyze`

```json
{ "lyrics": "I been stacking up the money\nnow they acting funny", "bpm": 90 }
```

Returns each line with per-word rhyme family and character offsets, the rhyme scheme,
multisyllabic matches, rhyme families, flow per bar, and summary stats.

## Deploy

- **Static (current live demo):** `cd frontend && npm run build`, then copy `dist/` into any
  static host. The live demo is served from the `verselab/` folder of
  [bereketwoldemichael.github.io](https://github.com/BereketWoldemichael/bereketwoldemichael.github.io).
- **With the Python API:** deploy `backend/` to Render / Railway (start command
  `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, set `CORS_ORIGINS`), then build the
  frontend with `VITE_API_URL` set to the API URL.

## Roadmap

- Audio upload → transcription with Whisper, then the same analysis
- Internal (mid-bar) multisyllabic detection, not just line endings
- Compare two verses side by side
