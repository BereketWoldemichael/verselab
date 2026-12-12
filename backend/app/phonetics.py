"""Word-level phonetics: turn a word into sounds, count syllables, and build rhyme keys.

Rhyme is about *sound*, not spelling ("through" / "blue" rhyme, "cough" / "though" don't),
so everything here works on phonemes from the CMU Pronouncing Dictionary (~126k words).

CMU phonemes use ARPAbet. Vowels carry a stress digit: 0 = none, 1 = primary, 2 = secondary.
    money -> M AH1 N IY0
For words the dictionary doesn't know (slang, names), we fall back to a spelling heuristic
and mark the result as `guessed=True` so the UI can show it's an estimate.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache

import cmudict

_CMU = cmudict.dict()

# Common rap spellings CMU doesn't have, mapped to a word that sounds the same.
SLANG = {
    "finna": "fina", "tryna": "trying", "gotta": "gotta", "wanna": "wanna", "gonna": "gonna",
    "aint": "ain't", "yall": "y'all", "lil": "little", "bout": "about", "cause": "because",
    "cuz": "because", "em": "them", "til": "till", "nothin": "nothing", "somethin": "something",
    "tryin": "trying", "goin": "going", "doin": "doing", "comin": "coming", "runnin": "running",
    "gettin": "getting", "makin": "making", "takin": "taking", "livin": "living",
    "thinkin": "thinking", "ballin": "balling", "flexin": "flexing", "stuntin": "stunting",
}


def is_vowel(phoneme: str) -> bool:
    return phoneme[-1].isdigit()


def strip_stress(phoneme: str) -> str:
    return phoneme.rstrip("012")


@dataclass(frozen=True)
class WordSound:
    word: str               # normalized word, e.g. "money"
    phonemes: tuple         # ('M', 'AH1', 'N', 'IY0')
    guessed: bool           # True if not in the dictionary

    @property
    def syllables(self) -> int:
        return max(1, sum(is_vowel(p) for p in self.phonemes))

    @property
    def vowels(self) -> tuple:
        """Vowel sounds without stress, in order: money -> ('AH', 'IY')."""
        return tuple(strip_stress(p) for p in self.phonemes if is_vowel(p))

    def _last_stressed_index(self) -> int:
        idx = [i for i, p in enumerate(self.phonemes) if is_vowel(p) and p[-1] in "12"]
        if idx:
            return idx[-1]
        vowels = [i for i, p in enumerate(self.phonemes) if is_vowel(p)]
        return vowels[-1] if vowels else 0

    @property
    def rhyme_tail(self) -> tuple:
        """Perfect-rhyme key: every sound from the last stressed vowel to the end.
        money -> ('AH', 'N', 'IY'); honey -> same, so they rhyme perfectly."""
        return tuple(strip_stress(p) for p in self.phonemes[self._last_stressed_index():])

    @property
    def vowel_tail(self) -> tuple:
        """Slant-rhyme key (what rappers usually rhyme on): only the vowels from the
        last stressed vowel onward. money -> ('AH', 'IY'); hungry -> ('AH', 'IY')."""
        return tuple(strip_stress(p) for p in self.phonemes[self._last_stressed_index():] if is_vowel(p))


_WORD_RE = re.compile(r"[a-z]+(?:'[a-z]+)?")


def normalize(word: str) -> str:
    return re.sub(r"[^a-z']", "", word.lower()).strip("'")


# --- fallback for unknown words -------------------------------------------------------

_LETTER_VOWEL = {"a": "AE", "e": "EH", "i": "IH", "o": "AA", "u": "AH", "y": "IY"}
_DIGRAPH_VOWEL = {"ee": "IY", "ea": "IY", "oo": "UW", "ou": "AW", "ow": "OW", "ai": "EY",
                  "ay": "EY", "oa": "OW", "ie": "IY", "igh": "AY", "oi": "OY", "oy": "OY"}


def _guess_phonemes(word: str) -> tuple:
    """Rough spelling-to-sound guess. Good enough for syllable counts and vowel matching."""
    w = word.replace("'", "")
    if len(w) > 2 and w.endswith("e") and w[-2] not in "aeiouy":
        w = w[:-1]  # silent final e: "drake" -> "drak"
    out, i = [], 0
    while i < len(w):
        for dg in sorted(_DIGRAPH_VOWEL, key=len, reverse=True):
            if w.startswith(dg, i):
                out.append(_DIGRAPH_VOWEL[dg] + "1")
                i += len(dg)
                break
        else:
            ch = w[i]
            if ch in _LETTER_VOWEL and not (ch == "y" and i == 0):
                out.append(_LETTER_VOWEL[ch] + "1")
            else:
                out.append(ch.upper())
            i += 1
    if not any(is_vowel(p) for p in out):
        out.append("AH0")
    # only the last vowel keeps primary stress
    vow = [i for i, p in enumerate(out) if is_vowel(p)]
    out = [p[:-1] + ("1" if i == vow[-1] else "0") if is_vowel(p) else p for i, p in enumerate(out)]
    return tuple(out)


@lru_cache(maxsize=50_000)
def sound_of(raw: str) -> WordSound:
    word = normalize(raw)
    lookup = SLANG.get(word.replace("'", ""), word)
    if lookup in _CMU:
        return WordSound(word, tuple(_CMU[lookup][0]), guessed=False)
    if lookup.replace("'", "") in _CMU:
        return WordSound(word, tuple(_CMU[lookup.replace("'", "")][0]), guessed=False)
    return WordSound(word, _guess_phonemes(word), guessed=True)


def tokenize(line: str) -> list[str]:
    return _WORD_RE.findall(line.lower().replace("’", "'"))
