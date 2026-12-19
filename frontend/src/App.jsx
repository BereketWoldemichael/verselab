import { useEffect, useState } from 'react'
import { analyzeVerse, preloadDictionary } from './api'
import { familyColor } from './colors'
import Verse from './components/Verse'
import FlowChart from './components/FlowChart'

const SAMPLE = `[Verse 1]
I been stacking up the money, now they acting funny
Came up from the bottom, never had a honey
Gold chain on my neck when I'm walking in the cold rain
Same pain, different day, but I'm still in my own lane`

function Stat({ label, value, hint }) {
  return (
    <div className="stat" title={hint}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

export default function App() {
  const [lyrics, setLyrics] = useState(SAMPLE)
  const [bpm, setBpm] = useState('90')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(null)

  // start downloading the dictionary right away so the first Analyze is instant
  useEffect(() => { preloadDictionary().catch(() => {}) }, [])

  async function run() {
    setLoading(true)
    setError('')
    try {
      setResult(await analyzeVerse(lyrics, bpm))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const s = result?.stats
  return (
    <main>
      <header>
        <h1>Verse<span>Lab</span></h1>
        <p>Paste a verse. See every rhyme, multi, and how your flow sits on the beat.</p>
      </header>

      <section className="input">
        <textarea value={lyrics} onChange={(e) => setLyrics(e.target.value)}
          placeholder="One bar per line…" spellCheck={false} />
        <div className="controls">
          <label>BPM <input type="number" min="41" max="219" value={bpm}
            onChange={(e) => setBpm(e.target.value)} placeholder="optional" /></label>
          <button onClick={run} disabled={loading || !lyrics.trim()}>
            {loading ? 'Analyzing…' : 'Analyze'}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </section>

      {result && (
        <>
          <section className="stats">
            <Stat label="bars" value={s.bars} />
            <Stat label="avg syllables / bar" value={s.avg_syllables_per_bar} />
            <Stat label="rhyme density" value={`${Math.round(s.rhyme_density * 100)}%`}
              hint="Share of syllables that are part of a rhyme" />
            <Stat label="longest multi" value={s.longest_multi ? `${s.longest_multi} syl` : '—'}
              hint="Longest run of matching vowel sounds at the end of two bars" />
            {result.flow.avg_syllables_per_second && (
              <Stat label="syllables / sec" value={result.flow.avg_syllables_per_second} />
            )}
          </section>

          <section className="panel">
            <h2>Rhymes</h2>
            <Verse lines={result.lines} active={active} onHover={setActive} />
            <div className="families">
              {result.families.map((f) => (
                <button key={f.id} className="chip" style={{ '--c': familyColor(f.id) }}
                  onMouseEnter={() => setActive(f.id)} onMouseLeave={() => setActive(null)}>
                  {f.words.join(' · ')} <small>{f.sound}</small>
                </button>
              ))}
            </div>
            {s.guessed_words.length > 0 && (
              <p className="note">Estimated pronunciation (not in dictionary): {s.guessed_words.join(', ')}</p>
            )}
          </section>

          <section className="panel">
            <h2>Flow</h2>
            <FlowChart flow={result.flow} />
          </section>
        </>
      )}
    </main>
  )
}
