# VerseLab walkthrough (read this before you put it on your resume)

Go through this top to bottom with the code open. By the end you should be able to explain
every file and answer the interview questions at the bottom without looking.

---

## 1. The big picture

```
Browser (React)                    FastAPI server (Python)
---------------                    -----------------------
textarea + BPM  --POST /api/analyze-->  main.py      validates input (Pydantic)
                                         analyze.py   all the logic
                                         phonetics.py word -> sounds
colored verse   <-------- JSON ---------
+ stats + chart
```

The server does all the analysis. The frontend only displays JSON. Keeping logic out of
`main.py` means it can be tested without starting a server (`tests/test_analyze.py` does that).

---

## 2. phonetics.py: turning words into sounds

**Problem:** spelling lies. "through" and "blue" rhyme, "cough" and "though" don't.

**Solution:** look up each word in the CMU Pronouncing Dictionary, which gives phonemes:

```
money -> M AH1 N IY0
honey -> HH AH1 N IY0
```

Vowels end in a digit for stress (1 = primary, 2 = secondary, 0 = none). From that we get:

| Property | What it is | money |
|---|---|---|
| `syllables` | number of vowel sounds | 2 |
| `vowels` | vowel sounds in order | AH, IY |
| `rhyme_tail` | every sound from the **last stressed vowel** to the end. Equal tails = perfect rhyme | AH N IY |
| `vowel_tail` | only the vowels in that tail. Equal = slant rhyme (what rappers mostly use) | AH IY |

"money" and "hungry" have different `rhyme_tail`s but the same `vowel_tail`, which is why they
sound like they rhyme in a verse.

**Unknown words** (slang, names): first check the `SLANG` map (finna → "fina"), then fall back
to `_guess_phonemes`, which reads vowel letters and digraphs (ee, ou, igh…) as sounds. It's
rough, so these words are marked `guessed=True` and shown with a dotted underline.

**`@lru_cache`** on `sound_of` means each word is only looked up once. Verses repeat a lot of
words, so this is a cheap speedup.

---

## 3. analyze.py: the pipeline

### parse_lines
One line = one bar. Skips blank lines and headers like `[Chorus]` (regex `HEADER_RE`). For each
word it stores the **character offsets** (`start`, `end`) so the frontend can highlight the exact
text, punctuation and capitalization included.

### rhyme_key + rhyme_families
Every word gets a key:
- 2+ syllables → `vowel_tail` (slant rhymes allowed)
- 1 syllable → `rhyme_tail` (needs the consonants too, or "it / in / big" would all match)

Words with the same key form a **family** (one color in the UI). Rules:
- Stopwords ("the", "my", "I") are skipped mid-line because they aren't intentional rhymes
- A family needs 2+ **different** words, since "go / go" isn't a rhyme

### line_end_matches: multisyllabic rhymes
Each line becomes one long `vowel_stream` (all its vowel sounds in order). For two lines,
`shared_suffix` counts how many vowels match **from the end backwards**:

```
"...walking in the cold rain"  ->  ... AO IH IH AH OW EY
"...still in my own lane"      ->  ... IH IH AY OW EY
                                                  ^^^^^ 2 match -> 2-syllable multi
```

It only compares lines within 4 bars of each other (`window=4`), since rhymes are local.

### rhyme_scheme: union-find
Two lines share a letter if their last words are in the same family OR they have a multi
match. Union-find is used because matches chain: if line 1 matches 3 and 3 matches 5, all
three should be "A" even though 1 and 5 were never compared. `find` uses path compression.

### flow
Assumes 1 line = 1 bar = 4 beats. At BPM b, one bar lasts `4 * 60 / b` seconds.
`syllables / seconds_per_bar` = syllables per second. 16 syllables per bar = one per
16th note, the classic on-beat pocket (dashed line in the chart).

### stats
**Rhyme density** = syllables inside a rhyme family ÷ total syllables. This is a common way
people compare how "dense" a rapper's rhymes are.

---

## 4. main.py: the API

- `AnalyzeRequest` (Pydantic) rejects empty lyrics, lyrics over 20k characters, and BPM outside
  40–220, returning **422** automatically
- CORS allows the frontend origin (set by the `CORS_ORIGINS` environment variable in production)
- FastAPI auto-generates docs at `/docs`

---

## 5. frontend/

| File | Job |
|---|---|
| `src/api.js` | `fetch` to the API. `VITE_API_URL` env var for production; in dev, Vite proxies `/api` to port 8000 (`vite.config.js`) |
| `src/App.jsx` | State: lyrics, bpm, result, loading, error, `active` (hovered family). Renders stats, verse, chips, flow |
| `components/Verse.jsx` | Rebuilds each line from the original text using word offsets; wraps rhyming words in colored spans. Hovering a word dims other families |
| `components/FlowChart.jsx` | Plain-div bar chart; bar height = syllables / max. Colors by pace |
| `colors.js` | Family id → color (cycles through 12) |

---

## 6. Make it yours (do at least two before listing it)

These are real improvements, and doing them is what makes this *your* project:

1. **Internal multis**: right now multis are only found at line endings. Use a sliding window
   over each `vowel_stream` to find 3+ vowel runs that repeat anywhere in nearby lines.
2. **Audio upload**: add `POST /api/transcribe` that takes an audio file, runs Whisper, and
   returns text to feed into `analyze()`.
3. **Better slang**: when a word is `guessed`, let the user type how it sounds ("drip" = "drip")
   and save it.
4. **Deploy it**: API on Render, frontend on Vercel. Put the live link in the README and on your
   resume.
5. **Use it on your own verses**: screenshot the results for your README.

Commit each change separately with clear messages.

---

## 7. Interview questions you should be able to answer

- **Why phonemes instead of spelling?** Rhyme is about sound; spelling is inconsistent in English.
- **What's the difference between perfect and slant rhyme in your code?** `rhyme_tail` vs `vowel_tail`.
- **Why union-find for the scheme?** Rhyme matches are transitive and chain across lines; union-find groups them in near-linear time.
- **Time complexity?** Parsing and families are O(words). Line matching is O(lines × window × syllables), effectively linear because the window is fixed at 4.
- **What happens with words not in the dictionary?** Slang map, then heuristic guess, flagged in the UI.
- **How do you know it works?** 11 pytest tests covering syllables, slang, perfect vs slant keys, AABB, multis, flow math, and API validation; CI runs them on every push.
- **What would you improve?** See section 6, or audio, internal multis, user-taught pronunciations.
- **Hardest part?** Pick something you actually worked on in section 6.
