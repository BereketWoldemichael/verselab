from fastapi.testclient import TestClient

from app.analyze import analyze, parse_lines, shared_suffix
from app.main import app
from app.phonetics import sound_of


def test_syllables_from_dictionary():
    assert sound_of("money").syllables == 2
    assert sound_of("cat").syllables == 1
    assert sound_of("Unbelievable").syllables == 5


def test_unknown_word_is_guessed_not_crashing():
    s = sound_of("skrrtzoom")
    assert s.guessed and s.syllables >= 1


def test_slang_maps_to_real_pronunciation():
    assert not sound_of("finna").guessed
    assert not sound_of("tryna").guessed


def test_perfect_and_slant_keys():
    assert sound_of("money").rhyme_tail == sound_of("honey").rhyme_tail
    # slant rhyme: same vowels, different consonants
    assert sound_of("money").vowel_tail == sound_of("hungry").vowel_tail


def test_headers_and_blank_lines_skipped():
    lines = parse_lines("[Chorus]\n\nfirst bar\n(Verse 2)\nsecond bar\n")
    assert [l.text for l in lines] == ["first bar", "second bar"]


def test_shared_suffix():
    assert shared_suffix(("A", "B", "C"), ("X", "B", "C")) == 2
    assert shared_suffix(("A",), ("B",)) == 0


def test_couplets_get_aabb():
    r = analyze("I got the money\nthey acting funny\nwalking in the rain\nstaying in my lane")
    assert [l["scheme"] for l in r["lines"]] == ["A", "A", "B", "B"]


def test_multisyllabic_match():
    r = analyze("rocking my gold chain\nwalking in the cold rain")
    assert r["stats"]["longest_multi"] >= 2


def test_same_word_twice_is_not_a_rhyme():
    r = analyze("go go\ngo go")
    assert r["families"] == []


def test_flow_with_bpm():
    r = analyze("one two three four", bpm=120)  # 4 syllables in a 2-second bar
    assert r["flow"]["seconds_per_bar"] == 2.0
    assert r["flow"]["bars"][0]["syllables_per_second"] == 2.0


def test_api_roundtrip_and_validation():
    c = TestClient(app)
    assert c.get("/api/health").json() == {"status": "ok"}
    ok = c.post("/api/analyze", json={"lyrics": "money\nhoney", "bpm": 90})
    assert ok.status_code == 200 and ok.json()["stats"]["bars"] == 2
    assert c.post("/api/analyze", json={"lyrics": ""}).status_code == 422
    assert c.post("/api/analyze", json={"lyrics": "hi", "bpm": 1000}).status_code == 422
