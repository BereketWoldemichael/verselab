// Two ways to analyze a verse:
// - Server: if VITE_API_URL is defined (dev sets it to '' so /api goes through the Vite
//   proxy to FastAPI), POST to the Python API.
// - In-browser: otherwise (the GitHub Pages build), run the JavaScript port of the same
//   engine. tests/parity.test.mjs checks both give identical results.
import { analyze } from './engine/analyze.js'
import { setDictionary, dictionaryLoaded } from './engine/phonetics.js'

const API = import.meta.env.VITE_API_URL
const useServer = API !== undefined

let dictPromise = null
export function preloadDictionary() {
  if (useServer || dictionaryLoaded()) return Promise.resolve()
  dictPromise ??= fetch(`${import.meta.env.BASE_URL}cmudict.txt`)
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load the pronunciation dictionary (${r.status})`)
      return r.text()
    })
    .then(setDictionary)
    .catch((e) => { dictPromise = null; throw e })
  return dictPromise
}

// Same limits the API enforces with Pydantic (lyrics 1–20,000 chars, 40 < BPM < 220).
function validate(lyrics, bpm) {
  if (lyrics.length < 1 || lyrics.length > 20000 || (bpm !== null && !(bpm > 40 && bpm < 220))) {
    throw new Error('Check your lyrics and BPM (40–220).')
  }
}

export async function analyzeVerse(lyrics, bpm) {
  const b = bpm ? Number(bpm) : null
  if (!useServer) {
    validate(lyrics, b)
    await preloadDictionary()
    return analyze(lyrics, b)
  }
  const res = await fetch(`${API}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lyrics, bpm: b }),
  })
  if (!res.ok) throw new Error(res.status === 422 ? 'Check your lyrics and BPM (40–220).' : `Server error ${res.status}`)
  return res.json()
}
