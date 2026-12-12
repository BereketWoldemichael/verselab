"""Verse analysis: rhyme families, rhyme scheme, multisyllabic rhymes, and flow.

Pipeline (each step is a small pure function so it's easy to test):
    lyrics text
      -> parse_lines()        one "bar" per non-empty line, skipping [Chorus]-style headers
      -> word sounds          phonetics.sound_of() for every word
      -> rhyme_families()     group words that share a rhyme key, give each group a color id
      -> line_end_matches()   longest shared vowel run at the end of two lines (multis)
      -> rhyme_scheme()       AABB-style letters using union-find over matching line ends
      -> flow()               syllables per bar, and syllables/second if a BPM is given
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from .phonetics import WordSound, sound_of

# Words too common to count as intentional rhymes when they appear mid-line.
STOPWORDS = {
    "a", "an", "the", "i", "im", "i'm", "me", "my", "you", "your", "to", "of", "in", "on",
    "it", "is", "and", "but", "or", "for", "at", "with", "that", "this", "be", "we", "he",
    "she", "they", "them", "do", "so", "up", "all", "just", "like", "got", "get", "was", "are",
    "not", "no", "yeah", "uh", "oh", "ya", "yo",
}

HEADER_RE = re.compile(r"^\s*[\[(].*[\])]\s*$")   # [Chorus], (Verse 1)
WORD_RE = re.compile(r"[a-z]+(?:'[a-z]+)?")


@dataclass
class Word:
    text: str
    start: int            # character offsets inside the line, so the UI can highlight
    end: int
    sound: WordSound
    line: int
    family: int | None = None


@dataclass
class Line:
    index: int
    text: str
    words: list[Word] = field(default_factory=list)

    @property
    def syllables(self) -> int:
        return sum(w.sound.syllables for w in self.words)

    @property
    def vowel_stream(self) -> tuple:
        return tuple(v for w in self.words for v in w.sound.vowels)


def parse_lines(lyrics: str) -> list[Line]:
    lines: list[Line] = []
    for raw in lyrics.splitlines():
        if not raw.strip() or HEADER_RE.match(raw):
            continue
        line = Line(index=len(lines), text=raw.rstrip())
        lowered = line.text.lower().replace("’", "'")
        for m in WORD_RE.finditer(lowered):
            line.words.append(Word(m.group(), m.start(), m.end(), sound_of(m.group()), line.index))
        if line.words:
            lines.append(line)
    return lines


def rhyme_key(sound: WordSound) -> tuple:
    """Multi-syllable words rhyme on their vowel tail (money/hungry/honey).
    One-syllable words need the closing consonants too, otherwise every short-i word
    ("it", "in", "big") would land in one giant family."""
    return sound.vowel_tail if len(sound.vowel_tail) >= 2 else sound.rhyme_tail


def rhyme_families(lines: list[Line]) -> list[dict]:
    """Group words by rhyme key. A family needs at least two *different* words;
    repeating the same word isn't a rhyme."""
    groups: dict[tuple, list[Word]] = {}
    for line in lines:
        for i, w in enumerate(line.words):
            is_line_end = i == len(line.words) - 1
            if w.text in STOPWORDS and not is_line_end:
                continue
            groups.setdefault(rhyme_key(w.sound), []).append(w)

    families = []
    for key, words in groups.items():
        if len({w.text for w in words}) < 2:
            continue
        fid = len(families)
        for w in words:
            w.family = fid
        families.append({
            "id": fid,
            "sound": "-".join(key),
            "words": sorted({w.text for w in words}),
            "count": len(words),
        })
    families.sort(key=lambda f: -f["count"])
    return families


def shared_suffix(a: tuple, b: tuple) -> int:
    n = 0
    while n < min(len(a), len(b)) and a[-1 - n] == b[-1 - n]:
        n += 1
    return n


def line_end_matches(lines: list[Line], window: int = 4) -> dict[int, dict]:
    """For each line, the nearby line whose ending shares the most vowel sounds.
    A match of 2+ syllables is a multisyllabic rhyme ("gold chain" / "cold rain")."""
    best: dict[int, dict] = {}
    for i, a in enumerate(lines):
        for j in range(max(0, i - window), min(len(lines), i + window + 1)):
            if i == j:
                continue
            n = shared_suffix(a.vowel_stream, lines[j].vowel_stream)
            if n >= 2 and n > best.get(i, {}).get("length", 0):
                best[i] = {"line": j, "length": n}
    return best


def rhyme_scheme(lines: list[Line], matches: dict[int, dict]) -> list[str]:
    """Letters like AABB. Two lines share a letter if their last words are in the same
    rhyme family or their endings form a multisyllabic match. Union-find joins chains."""
    parent = list(range(len(lines)))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        parent[find(a)] = find(b)

    by_family: dict[int, int] = {}
    for line in lines:
        fam = line.words[-1].family
        if fam is not None:
            if fam in by_family:
                union(line.index, by_family[fam])
            by_family[fam] = line.index
    for i, m in matches.items():
        union(i, m["line"])

    letters, out = {}, []
    for line in lines:
        root = find(line.index)
        if root not in letters:
            n = len(letters)
            letters[root] = chr(65 + n % 26) + ("" if n < 26 else str(n // 26))
        out.append(letters[root])
    return out


def flow(lines: list[Line], bpm: float | None) -> dict:
    """Assumes one line = one bar of 4 beats (the usual way verses are written out).
    At 90 BPM a bar lasts 4 * 60 / 90 = 2.67 seconds."""
    sec_per_bar = 240.0 / bpm if bpm else None
    bars = []
    for line in lines:
        s = line.syllables
        bar = {"line": line.index, "syllables": s}
        if sec_per_bar:
            bar["syllables_per_second"] = round(s / sec_per_bar, 2)
        # 16 syllables per bar = one per 16th note, the classic "on beat" rap pocket
        bar["pace"] = ("laid-back" if s <= 8 else "steady" if s <= 13 else
                       "on-beat 16ths" if s <= 18 else "double-time")
        bars.append(bar)
    result = {"bpm": bpm, "seconds_per_bar": round(sec_per_bar, 3) if sec_per_bar else None,
              "bars": bars}
    if sec_per_bar and bars:
        result["avg_syllables_per_second"] = round(
            sum(b["syllables_per_second"] for b in bars) / len(bars), 2)
    return result


def analyze(lyrics: str, bpm: float | None = None) -> dict:
    lines = parse_lines(lyrics)
    families = rhyme_families(lines)
    matches = line_end_matches(lines)
    scheme = rhyme_scheme(lines, matches)

    all_words = [w for l in lines for w in l.words]
    total_syll = sum(w.sound.syllables for w in all_words)
    rhyming_syll = sum(w.sound.syllables for w in all_words if w.family is not None)

    return {
        "lines": [{
            "index": l.index,
            "text": l.text,
            "syllables": l.syllables,
            "scheme": scheme[l.index],
            "multi": matches.get(l.index),
            "words": [{"text": w.text, "start": w.start, "end": w.end,
                       "syllables": w.sound.syllables, "family": w.family,
                       "guessed": w.sound.guessed} for w in l.words],
        } for l in lines],
        "families": families,
        "flow": flow(lines, bpm),
        "stats": {
            "bars": len(lines),
            "total_syllables": total_syll,
            "avg_syllables_per_bar": round(total_syll / len(lines), 1) if lines else 0,
            # share of syllables that sit inside a rhyme; a common way to compare verses
            "rhyme_density": round(rhyming_syll / total_syll, 3) if total_syll else 0,
            "longest_multi": max((m["length"] for m in matches.values()), default=0),
            "unique_word_ratio": round(len({w.text for w in all_words}) / len(all_words), 3)
            if all_words else 0,
            "guessed_words": sorted({w.text for w in all_words if w.sound.guessed}),
        },
    }
