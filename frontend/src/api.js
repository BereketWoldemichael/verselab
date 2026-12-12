// VITE_API_URL is set at build time for production (e.g. https://verselab-api.onrender.com).
const BASE = import.meta.env.VITE_API_URL ?? ''

export async function analyzeVerse(lyrics, bpm) {
  const res = await fetch(`${BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lyrics, bpm: bpm ? Number(bpm) : null }),
  })
  if (!res.ok) throw new Error(res.status === 422 ? 'Check your lyrics and BPM (40–220).' : `Server error ${res.status}`)
  return res.json()
}
