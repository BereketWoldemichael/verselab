// One color per rhyme family; cycles if a verse has more families than colors.
const PALETTE = ['#f59e0b', '#38bdf8', '#f472b6', '#4ade80', '#a78bfa', '#fb7185',
  '#facc15', '#2dd4bf', '#fb923c', '#818cf8', '#e879f9', '#a3e635']
export const familyColor = (id) => (id == null ? null : PALETTE[id % PALETTE.length])
