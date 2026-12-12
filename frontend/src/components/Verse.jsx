import { familyColor } from '../colors'

// Rebuilds each line from the original text, wrapping rhyming words in colored spans
// using the character offsets the API returns.
function HighlightedLine({ line, active, onHover }) {
  const parts = []
  let cursor = 0
  line.words.forEach((w, i) => {
    if (w.start > cursor) parts.push(line.text.slice(cursor, w.start))
    const color = familyColor(w.family)
    const dim = active != null && w.family !== active
    parts.push(
      color ? (
        <span key={i} className="rhyme" style={{ '--c': color, opacity: dim ? 0.35 : 1 }}
          onMouseEnter={() => onHover(w.family)} onMouseLeave={() => onHover(null)}
          title={`${w.syllables} syllable${w.syllables > 1 ? 's' : ''}${w.guessed ? ' (estimated)' : ''}`}>
          {line.text.slice(w.start, w.end)}
        </span>
      ) : (
        <span key={i} className={w.guessed ? 'guessed' : undefined}>{line.text.slice(w.start, w.end)}</span>
      ),
    )
    cursor = w.end
  })
  parts.push(line.text.slice(cursor))
  return parts
}

export default function Verse({ lines, active, onHover }) {
  return (
    <ol className="verse">
      {lines.map((l) => (
        <li key={l.index}>
          <span className="scheme">{l.scheme}</span>
          <span className="text"><HighlightedLine line={l} active={active} onHover={onHover} /></span>
          <span className="meta">
            {l.syllables}
            {l.multi && <em title={`${l.multi.length}-syllable rhyme with bar ${l.multi.line + 1}`}> ×{l.multi.length}</em>}
          </span>
        </li>
      ))}
    </ol>
  )
}
