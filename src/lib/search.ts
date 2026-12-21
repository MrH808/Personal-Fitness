import type { Exercise } from './types'

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

// Common gym shorthand -> words that appear in exercise names
const ALIASES: Record<string, string> = {
  db: 'dumbbell', bb: 'barbell', kb: 'kettlebell', ez: 'ez bar', ohp: 'overhead press', rdl: 'romanian deadlift',
  bench: 'bench', bp: 'bench press', sldl: 'stiff leg deadlift', dl: 'deadlift', pullup: 'pull up', chinup: 'chin up',
  pushup: 'push up', situp: 'sit up', lat: 'lat', tri: 'triceps', bi: 'bicep', abs: 'crunch', squats: 'squat',
  curls: 'curl', hamstrings: 'hamstring', hammy: 'hamstring', quads: 'quadriceps', glute: 'glutes', rows: 'row', flyes: 'fly', flies: 'fly', dips: 'dip', lunges: 'lunge', treadmill: 'treadmill',
}

/** Smallest Damerau-Levenshtein distance between `q` and any substring of `t`. */
function fuzzyContains(q: string, t: string): number {
  const n = q.length
  const m = t.length
  if (!n) return 0
  let prev2 = new Array<number>(m + 1).fill(0)
  let prev = new Array<number>(m + 1).fill(0) // row 0: a match may start anywhere in t
  for (let i = 1; i <= n; i++) {
    const cur = new Array<number>(m + 1)
    cur[0] = i
    for (let j = 1; j <= m; j++) {
      const cost = q[i - 1] === t[j - 1] ? 0 : 1
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
      if (i > 1 && j > 1 && q[i - 1] === t[j - 2] && q[i - 2] === t[j - 1]) v = Math.min(v, prev2[j - 2] + 1)
      cur[j] = v
    }
    prev2 = prev
    prev = cur
  }
  return Math.min(...prev)
}

/** Full Damerau-Levenshtein (OSA) distance between two words. */
function osa(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

// The lifts most people mean when they type a general word like "squat" or "bench"
const POPULAR = new Set(['Barbell_Squat', 'Barbell_Bench_Press_-_Medium_Grip', 'Barbell_Deadlift', 'Standing_Military_Press', 'Bent_Over_Barbell_Row',
  'Pullups', 'Wide-Grip_Lat_Pulldown', 'Dumbbell_Bench_Press', 'Barbell_Curl', 'Dumbbell_Bicep_Curl', 'Triceps_Pushdown', 'Leg_Press', 'Romanian_Deadlift',
  'Dumbbell_Shoulder_Press', 'Side_Lateral_Raise', 'Seated_Cable_Rows', 'One-Arm_Dumbbell_Row', 'Barbell_Hip_Thrust', 'Plank', 'Pushups', 'Running_Outdoor'])

const allowed = (len: number) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3)

interface Indexed { ex: Exercise; compact: string; words: string[]; tags: string[] }
const indexCache = new WeakMap<Exercise[], Indexed[]>()

function index(list: Exercise[]): Indexed[] {
  let idx = indexCache.get(list)
  if (!idx) {
    idx = list.map((ex) => {
      // muscles and equipment are searchable too, so "hamstring curl machine" finds Seated Leg Curl
      const tagText = norm(`${ex.equipment ?? ''} ${(ex.primaryMuscles ?? []).join(' ')}`)
      const text = norm(`${ex.name} ${ex.originalName ?? ''} ${tagText}`)
      return { ex, compact: text.replace(/ /g, ''), words: norm(ex.name).split(' '), tags: tagText.split(' ').filter(Boolean) }
    })
    indexCache.set(list, idx)
  }
  return idx
}

/**
 * Typo-tolerant search: "benchpress", "bnech press" and "db row" all find what you mean.
 * Every query word must roughly appear in the exercise name; results are ranked by closeness.
 */
export function searchExercises(list: Exercise[], query: string): Exercise[] {
  const tokens = norm(query).split(' ').filter(Boolean).flatMap((t) => (ALIASES[t] ? norm(ALIASES[t]).split(' ') : [t]))
  if (!tokens.length) return list
  const scored: { ex: Exercise; score: number }[] = []
  for (const it of index(list)) {
    let total = 0
    let ok = true
    for (const t of tokens) {
      const d = t.length <= 2 ? (it.words.some((w) => w.startsWith(t)) ? 0 : 99) : fuzzyContains(t, it.compact)
      if (d > allowed(t.length)) { ok = false; break }
      // matching a whole word (even with a typo) ranks above matching inside another word
      const wordD = Math.min(...[...it.words, ...it.tags].map((w) => (w.startsWith(t) ? 0 : osa(t, w))))
      total += wordD <= allowed(t.length) ? wordD : d + 1.5
    }
    if (!ok) continue
    const first = it.words[0]?.startsWith(tokens[0]) || it.words.some((w) => w === tokens[0]) ? 0 : 1
    scored.push({ ex: it.ex, score: total * 10 + first * 3 + (it.ex.hidden ? 5 : 0) + (POPULAR.has(it.ex.id) ? -4 : 0) + it.ex.name.length * 0.05 })
  }
  return scored.sort((a, b) => a.score - b.score).map((s) => s.ex)
}
