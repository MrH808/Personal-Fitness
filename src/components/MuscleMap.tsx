import Model from 'react-body-highlighter'
import { MUSCLE_MAP } from '../lib/exercises'
import type { MuscleName } from '../lib/types'

type ModelData = { name: string; muscles: never[]; frequency?: number }

const toModel = (m: MuscleName[]) => [...new Set(m.flatMap((x) => MUSCLE_MAP[x] ?? []))] as never[]

/** Front and back body diagram; primary muscles bright, secondary muscles dimmer. */
export function MuscleMap({ primary, secondary = [] }: { primary: MuscleName[]; secondary?: MuscleName[] }) {
  const data: ModelData[] = [
    { name: 'secondary', muscles: toModel(secondary.filter((s) => !primary.includes(s))), frequency: 1 },
    { name: 'primary', muscles: toModel(primary), frequency: 3 },
  ]
  const colors = ['#5a4fa0', '#8a7be0', '#a898ff']
  return (
    <div>
      <div className="body-maps">
        <div><Model data={data} type="anterior" bodyColor="#2e2e38" highlightedColors={colors} /></div>
        <div><Model data={data} type="posterior" bodyColor="#2e2e38" highlightedColors={colors} /></div>
      </div>
      <div className="center small muted" style={{ marginTop: 6 }}>
        <span className="legend-dot" style={{ background: colors[2] }} />Primary
        <span className="legend-dot" style={{ background: colors[0], marginLeft: 12 }} />Secondary
      </div>
    </div>
  )
}

/** Heat map: value per muscle (e.g. sets this week), scaled into 5 shades. */
export function MuscleHeatMap({ values }: { values: Partial<Record<MuscleName, number>> }) {
  // sum per diagram region first (lats and middle back both map to the upper back)
  const perRegion = new Map<string, number>()
  for (const [m, v] of Object.entries(values))
    for (const r of MUSCLE_MAP[m as MuscleName] ?? []) perRegion.set(r, (perRegion.get(r) ?? 0) + (v ?? 0))
  const max = Math.max(1, ...perRegion.values())
  const shades = ['#3a3466', '#564b9c', '#7b6cd6', '#a898ff', '#ddd6ff']
  const data: ModelData[] = [...perRegion.entries()]
    .filter(([, v]) => v > 0)
    .map(([r, v]) => ({ name: r, muscles: [r] as never[], frequency: Math.max(1, Math.ceil((v / max) * 5)) }))
  return (
    <div>
      <div className="body-maps">
        <div><Model data={data} type="anterior" bodyColor="#2e2e38" highlightedColors={shades} /></div>
        <div><Model data={data} type="posterior" bodyColor="#2e2e38" highlightedColors={shades} /></div>
      </div>
      <div className="center tiny muted" style={{ marginTop: 6 }}>
        Less {shades.map((c) => <span key={c} className="legend-dot" style={{ background: c }} />)} More
      </div>
    </div>
  )
}
