# VerseLab

**Paste a rap verse and see every rhyme, multisyllabic rhyme, and how your flow sits on the beat.**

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

- **API** → Render / Railway: start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`,
  set `CORS_ORIGINS` to your frontend URL.
- **Frontend** → Vercel / Netlify: root `frontend`, build `npm run build`, output `dist`,
  set `VITE_API_URL` to the API URL.

## Roadmap

- Audio upload → transcription with Whisper, then the same analysis
- Internal (mid-bar) multisyllabic detection, not just line endings
- Compare two verses side by side
