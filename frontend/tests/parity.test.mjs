// Parity test: the in-browser JavaScript engine must return exactly what the Python
// API returns. Runs both on hand-written verses plus a few hundred random ones.
//   node --test tests/   (needs python3 with backend/requirements.txt installed)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { setDictionary } from '../src/engine/phonetics.js'
import { analyze, pyRound } from '../src/engine/analyze.js'

const here = dirname(fileURLToPath(import.meta.url))
const backend = join(here, '..', '..', 'backend')
setDictionary(readFileSync(join(here, '..', 'public', 'cmudict.txt'), 'utf8'))

function pythonAnalyze(cases) {
  const code = `
import json, sys
sys.path.insert(0, ${JSON.stringify(backend)})
from app.analyze import analyze
cases = json.load(sys.stdin)
print(json.dumps([analyze(c["lyrics"], c["bpm"]) for c in cases]))`
  const out = execFileSync('python3', ['-c', code], { input: JSON.stringify(cases), maxBuffer: 1 << 28 })
  return JSON.parse(out.toString())
}

const HAND = [
  `[Verse 1]
I been stacking up the money, now they acting funny
Came up from the bottom, never had a honey
Gold chain on my neck when I'm walking in the cold rain
Same pain, different day, but I'm still in my own lane`,
  "I got the money\nthey acting funny\nwalking in the rain\nstaying in my lane",
  "go go\ngo go",
  "[Chorus]\n\nfirst bar\n(Verse 2)\nsecond bar\n",
  "finna tryna nothin somethin ballin flexin\nskrrtzoom yeet drake bape\nY'all ain't lil cuz",
  "Rock’n with the crew, they don't know what to do\r\nThrough the blue, it's true, I'm coming for you",
  "one two three four",
  "   \n\n  [only a header]  \n",
  "Hyphen-ated words & numbers 2 3 don't count\tTabs\there",
  "xyz bcd\nqwrtp",
]

function randomVerses(n) {
  let seed = 42
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
  const words = readFileSync(join(here, '..', 'public', 'cmudict.txt'), 'utf8')
    .split('\n').filter((_, i) => i % 97 === 0).map((l) => l.split(' ')[0]).filter(Boolean)
  const extra = ['money', 'honey', 'funny', 'rain', 'lane', 'chain', 'gold', 'cold', 'finna',
    'tryna', 'skrrt', 'yeet', 'the', 'I', "I'm", 'it', "'bout", '[Hook]', 'Ünïcode', '—', 'go']
  const out = []
  for (let v = 0; v < n; v++) {
    const bars = []
    const nb = 1 + Math.floor(rand() * 12)
    for (let b = 0; b < nb; b++) {
      const nw = Math.floor(rand() * 14)
      const ws = []
      for (let k = 0; k < nw; k++) ws.push(rand() < 0.4 ? extra[Math.floor(rand() * extra.length)] : words[Math.floor(rand() * words.length)])
      bars.push(ws.join(rand() < 0.1 ? ', ' : ' '))
    }
    out.push(bars.join(rand() < 0.1 ? '\r\n' : '\n'))
  }
  return out
}

test('JavaScript engine matches the Python API', () => {
  const bpms = [null, 90, 120, 73.5, 41, 219]
  const cases = [...HAND, ...randomVerses(400)].map((lyrics, i) => ({ lyrics, bpm: bpms[i % bpms.length] }))
  const expected = pythonAnalyze(cases)
  cases.forEach((c, i) => {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(analyze(c.lyrics, c.bpm))), expected[i],
      `mismatch on case ${i}: ${JSON.stringify(c).slice(0, 200)}`)
  })
})

test('pyRound rounds like Python', () => {
  assert.equal(pyRound(0.125, 2), 0.12)
  assert.equal(pyRound(0.375, 2), 0.38)
  assert.equal(pyRound(2.675, 2), 2.67) // 2.675 is slightly below in binary
  assert.equal(pyRound(4.88, 2), 4.88)
  assert.equal(pyRound(2.5, 0), 2)
})
