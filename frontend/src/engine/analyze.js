// JavaScript port of backend/app/analyze.py (same pipeline, same output shape):
//   parseLines -> rhymeFamilies -> lineEndMatches -> rhymeScheme (union-find) -> flow
// tests/parity.test.mjs runs both versions on the same verses and checks they agree.
import { soundOf } from './phonetics.js'

// Words too common to count as intentional rhymes when they appear mid-line.
const STOPWORDS = new Set([
  'a', 'an', 'the', 'i', 'im', "i'm", 'me', 'my', 'you', 'your', 'to', 'of', 'in', 'on',
  'it', 'is', 'and', 'but', 'or', 'for', 'at', 'with', 'that', 'this', 'be', 'we', 'he',
  'she', 'they', 'them', 'do', 'so', 'up', 'all', 'just', 'like', 'got', 'get', 'was', 'are',
  'not', 'no', 'yeah', 'uh', 'oh', 'ya', 'yo',
])

const HEADER_RE = /^\s*[[(].*[\])]\s*$/ // [Chorus], (Verse 1)
const WORD_RE = /[a-z]+(?:'[a-z]+)?/g
// Same line breaks as Python's str.splitlines()
const LINE_BREAK = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/

/** Python's round(): ties go to the even digit (round(0.125, 2) == 0.12). */
export function pyRound(x, digits = 0) {
  // toFixed rounds the exact binary value correctly, but breaks exact ties upward.
  // A tie only happens when the exact expansion is "...5000…", so check for that.
  const exact = Math.abs(x).toFixed(digits + 60)
  const rest = exact.slice(exact.length - 60)
  if (/^50*$/.test(rest)) {
    const down = exact.slice(0, exact.length - 60).replace(/\.$/, '')
    const lastDigit = Number(down[down.length - 1])
    const step = 10 ** -digits
    const v = lastDigit % 2 === 0 ? Number(down) : Number(down) + step
    return Math.sign(x) * Number(v.toFixed(digits))
  }
  return Number(x.toFixed(digits))
}

/** Python 3.12+ sum() over floats: Neumaier compensated summation. */
export function pySum(xs) {
  let total = 0
  let c = 0
  for (const x of xs) {
    const t = total + x
    c += Math.abs(total) >= Math.abs(x) ? (total - t) + x : (x - t) + total
    total = t
  }
  return c && Number.isFinite(c) ? total + c : total
}

export function parseLines(lyrics) {
  const lines = []
  for (const raw of lyrics.split(LINE_BREAK)) {
    if (!raw.trim() || HEADER_RE.test(raw)) continue
    const line = { index: lines.length, text: raw.trimEnd(), words: [] }
    const lowered = line.text.toLowerCase().replace(/’/g, "'")
    for (const m of lowered.matchAll(WORD_RE)) {
      line.words.push({
        text: m[0], start: m.index, end: m.index + m[0].length,
        sound: soundOf(m[0]), line: line.index, family: null,
      })
    }
    if (line.words.length) lines.push(line)
  }
  return lines
}

const lineSyllables = (l) => l.words.reduce((n, w) => n + w.sound.syllables, 0)
const vowelStream = (l) => l.words.flatMap((w) => w.sound.vowels)

/** Multi-syllable words rhyme on their vowel tail; one-syllable words also need the
 *  closing consonants, or every short-i word would land in one giant family. */
export const rhymeKey = (s) => (s.vowelTail.length >= 2 ? s.vowelTail : s.rhymeTail)

export function rhymeFamilies(lines) {
  const groups = new Map() // insertion-ordered, like a Python dict
  for (const line of lines) {
    line.words.forEach((w, i) => {
      const isLineEnd = i === line.words.length - 1
      if (STOPWORDS.has(w.text) && !isLineEnd) return
      const key = rhymeKey(w.sound).join('-')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(w)
    })
  }
  const families = []
  for (const [key, words] of groups) {
    const unique = [...new Set(words.map((w) => w.text))].sort()
    if (unique.length < 2) continue
    const id = families.length
    for (const w of words) w.family = id
    families.push({ id, sound: key, words: unique, count: words.length })
  }
  families.sort((a, b) => b.count - a.count) // stable, like Python's sort
  return families
}

export function sharedSuffix(a, b) {
  let n = 0
  while (n < Math.min(a.length, b.length) && a[a.length - 1 - n] === b[b.length - 1 - n]) n++
  return n
}

/** For each line, the nearby line whose ending shares the most vowel sounds. */
export function lineEndMatches(lines, window = 4) {
  const best = new Map()
  const streams = lines.map(vowelStream)
  lines.forEach((_, i) => {
    for (let j = Math.max(0, i - window); j < Math.min(lines.length, i + window + 1); j++) {
      if (i === j) continue
      const n = sharedSuffix(streams[i], streams[j])
      if (n >= 2 && n > (best.get(i)?.length ?? 0)) best.set(i, { line: j, length: n })
    }
  })
  return best
}

/** Letters like AABB, joining lines with union-find. */
export function rhymeScheme(lines, matches) {
  const parent = lines.map((_, i) => i)
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  const union = (a, b) => { parent[find(a)] = find(b) }

  const byFamily = new Map()
  for (const line of lines) {
    const fam = line.words[line.words.length - 1].family
    if (fam !== null) {
      if (byFamily.has(fam)) union(line.index, byFamily.get(fam))
      byFamily.set(fam, line.index)
    }
  }
  for (const [i, m] of matches) union(i, m.line)

  const letters = new Map()
  return lines.map((line) => {
    const root = find(line.index)
    if (!letters.has(root)) {
      const n = letters.size
      letters.set(root, String.fromCharCode(65 + (n % 26)) + (n < 26 ? '' : String(Math.floor(n / 26))))
    }
    return letters.get(root)
  })
}

/** One line = one bar of 4 beats. At 90 BPM a bar lasts 240 / 90 = 2.67 seconds. */
export function flow(lines, bpm) {
  const secPerBar = bpm ? 240 / bpm : null
  const bars = lines.map((line) => {
    const s = lineSyllables(line)
    const bar = { line: line.index, syllables: s }
    if (secPerBar) bar.syllables_per_second = pyRound(s / secPerBar, 2)
    bar.pace = s <= 8 ? 'laid-back' : s <= 13 ? 'steady' : s <= 18 ? 'on-beat 16ths' : 'double-time'
    return bar
  })
  const result = { bpm: bpm ?? null, seconds_per_bar: secPerBar ? pyRound(secPerBar, 3) : null, bars }
  if (secPerBar && bars.length) {
    result.avg_syllables_per_second = pyRound(
      pySum(bars.map((b) => b.syllables_per_second)) / bars.length, 2)
  }
  return result
}

export function analyze(lyrics, bpm = null) {
  const lines = parseLines(lyrics)
  const families = rhymeFamilies(lines)
  const matches = lineEndMatches(lines)
  const scheme = rhymeScheme(lines, matches)

  const allWords = lines.flatMap((l) => l.words)
  const totalSyll = allWords.reduce((n, w) => n + w.sound.syllables, 0)
  const rhymingSyll = allWords.reduce((n, w) => n + (w.family !== null ? w.sound.syllables : 0), 0)
  const unique = new Set(allWords.map((w) => w.text))

  return {
    lines: lines.map((l) => ({
      index: l.index,
      text: l.text,
      syllables: lineSyllables(l),
      scheme: scheme[l.index],
      multi: matches.get(l.index) ?? null,
      words: l.words.map((w) => ({
        text: w.text, start: w.start, end: w.end, syllables: w.sound.syllables,
        family: w.family, guessed: w.sound.guessed,
      })),
    })),
    families,
    flow: flow(lines, bpm),
    stats: {
      bars: lines.length,
      total_syllables: totalSyll,
      avg_syllables_per_bar: lines.length ? pyRound(totalSyll / lines.length, 1) : 0,
      rhyme_density: totalSyll ? pyRound(rhymingSyll / totalSyll, 3) : 0,
      longest_multi: Math.max(0, ...[...matches.values()].map((m) => m.length)),
      unique_word_ratio: allWords.length ? pyRound(unique.size / allWords.length, 3) : 0,
      guessed_words: [...new Set(allWords.filter((w) => w.sound.guessed).map((w) => w.text))].sort(),
    },
  }
}
