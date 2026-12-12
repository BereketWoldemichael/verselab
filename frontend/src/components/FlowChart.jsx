// Bar chart of syllables per bar. The dashed line marks 16 syllables: one per 16th note,
// the classic "on the beat" rap pocket.
export default function FlowChart({ flow }) {
  const max = Math.max(20, ...flow.bars.map((b) => b.syllables))
  return (
    <div className="flow">
      <div className="flow-bars">
        <div className="pocket" style={{ bottom: `${(16 / max) * 100}%` }}><span>16</span></div>
        {flow.bars.map((b) => (
          <div key={b.line} className={`fbar ${b.pace.replace(/\W+/g, '-')}`}
            style={{ height: `${(b.syllables / max) * 100}%` }}
            title={`Bar ${b.line + 1}: ${b.syllables} syllables${b.syllables_per_second ? `, ${b.syllables_per_second}/sec` : ''} (${b.pace})`} />
        ))}
      </div>
      <div className="flow-axis"><span>bar 1</span><span>bar {flow.bars.length}</span></div>
    </div>
  )
}
