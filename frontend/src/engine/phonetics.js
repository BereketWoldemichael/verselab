// JavaScript port of backend/app/phonetics.py, so VerseLab can run entirely in the browser.
// It must give the same results as the Python version: tests/parity.test.mjs checks that.
//
// Rhyme is about *sound*, not spelling, so words are looked up in the CMU Pronouncing
// Dictionary (ARPAbet phonemes; vowels end in a stress digit 0/1/2):
//     money -> M AH1 N IY0
// Unknown words (slang, names) fall back to a spelling guess and are marked guessed.

let DICT = null // Map word -> phoneme array, filled by loadDictionary()

/** Parse the "word PH1 PH2 ..." text file (public/cmudict.txt). */
export function setDictionary(text) {
  DICT = new Map()
  for (const line of text.split('\n')) {
    if (!line) continue
    const parts = line.split(' ')
    DICT.set(parts[0], parts.slice(1))
  }
  CACHE.clear()
}

export const dictionaryLoaded = () => DICT !== null

// Common rap spellings CMU doesn't have, mapped to a word that sounds the same.
const SLANG = {
  finna: 'fina', tryna: 'trying', gotta: 'gotta', wanna: 'wanna', gonna: 'gonna',
  aint: "ain't", yall: "y'all", lil: 'little', bout: 'about', cause: 'because',
  cuz: 'because', em: 'them', til: 'till', nothin: 'nothing', somethin: 'something',
  tryin: 'trying', goin: 'going', doin: 'doing', comin: 'coming', runnin: 'running',
  gettin: 'getting', makin: 'making', takin: 'taking', livin: 'living',
  thinkin: 'thinking', ballin: 'balling', flexin: 'flexing', stuntin: 'stunting',
}

export const isVowel = (p) => /[0-9]$/.test(p)
export const stripStress = (p) => p.replace(/[012]+$/, '')

export class WordSound {
  constructor(word, phonemes, guessed) {
    this.word = word
    this.phonemes = phonemes
    this.guessed = guessed
    const ph = phonemes
    this.syllables = Math.max(1, ph.filter(isVowel).length)
    this.vowels = ph.filter(isVowel).map(stripStress)
    let last = -1
    ph.forEach((p, i) => { if (isVowel(p) && /[12]$/.test(p)) last = i })
    if (last === -1) {
      ph.forEach((p, i) => { if (isVowel(p)) last = i })
      if (last === -1) last = 0
    }
    const tail = ph.slice(last)
    this.rhymeTail = tail.map(stripStress) // perfect rhyme key: money -> AH N IY
    this.vowelTail = tail.filter(isVowel).map(stripStress) // slant key: money -> AH IY
  }
}

export function normalize(word) {
  return word.toLowerCase().replace(/[^a-z']/g, '').replace(/^'+|'+$/g, '')
}

// --- fallback for unknown words ---------------------------------------------------
const LETTER_VOWEL = { a: 'AE', e: 'EH', i: 'IH', o: 'AA', u: 'AH', y: 'IY' }
// Longest first, then the same order as the Python dict (its sort is stable).
const DIGRAPHS = [
  ['igh', 'AY'], ['ee', 'IY'], ['ea', 'IY'], ['oo', 'UW'], ['ou', 'AW'], ['ow', 'OW'],
  ['ai', 'EY'], ['ay', 'EY'], ['oa', 'OW'], ['ie', 'IY'], ['oi', 'OY'], ['oy', 'OY'],
]

function guessPhonemes(word) {
  let w = word.replace(/'/g, '')
  if (w.length > 2 && w.endsWith('e') && !'aeiouy'.includes(w[w.length - 2])) {
    w = w.slice(0, -1) // silent final e: "drake" -> "drak"
  }
  let out = []
  let i = 0
  while (i < w.length) {
    const dg = DIGRAPHS.find(([d]) => w.startsWith(d, i))
    if (dg) {
      out.push(dg[1] + '1')
      i += dg[0].length
    } else {
      const ch = w[i]
      if (ch in LETTER_VOWEL && !(ch === 'y' && i === 0)) out.push(LETTER_VOWEL[ch] + '1')
      else out.push(ch.toUpperCase())
      i += 1
    }
  }
  if (!out.some(isVowel)) out.push('AH0')
  // only the last vowel keeps primary stress
  let lastV = -1
  out.forEach((p, j) => { if (isVowel(p)) lastV = j })
  out = out.map((p, j) => (isVowel(p) ? p.slice(0, -1) + (j === lastV ? '1' : '0') : p))
  return out
}

const CACHE = new Map()

export function soundOf(raw) {
  if (!DICT) throw new Error('Dictionary not loaded')
  let s = CACHE.get(raw)
  if (s) return s
  const word = normalize(raw)
  const bare = word.replace(/'/g, '')
  const lookup = Object.hasOwn(SLANG, bare) ? SLANG[bare] : word
  if (DICT.has(lookup)) s = new WordSound(word, DICT.get(lookup), false)
  else if (DICT.has(lookup.replace(/'/g, ''))) s = new WordSound(word, DICT.get(lookup.replace(/'/g, '')), false)
  else s = new WordSound(word, guessPhonemes(word), true)
  CACHE.set(raw, s)
  return s
}
