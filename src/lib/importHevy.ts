import { db } from './db'
import { loadLibrary } from './exercises'
import type { BodyEntry, CustomExercise, SetEntry, SetType, TrackingType, Workout, WorkoutExercise } from './types'

/** Hevy exercise name -> exercise id in this app's library. */
const HEVY_MAP: Record<string, string> = {
  'Shoulder Press (Dumbbell)': 'Dumbbell_Shoulder_Press',
  'Lat Pulldown (Cable)': 'Wide-Grip_Lat_Pulldown',
  'Single Arm Lateral Raise (Cable)': 'Cable_Seated_Lateral_Raise',
  'Lateral Raise (Cable)': 'Cable_Seated_Lateral_Raise',
  'Incline Bench Press (Dumbbell)': 'Incline_Dumbbell_Press',
  'Seated Row (Machine)': 'Leverage_Iso_Row',
  'Chest Fly (Machine)': 'Butterfly',
  'Butterfly (Pec Deck)': 'Butterfly',
  'Preacher Curl (Machine)': 'Machine_Preacher_Curls',
  'Triceps Rope Pushdown': 'Triceps_Pushdown_-_Rope_Attachment',
  'Rear Delt Reverse Fly (Machine)': 'Reverse_Machine_Flyes',
  'Crunch': 'Crunches',
  'Crunch (Weighted)': 'Weighted_Crunches',
  'Leg Press Horizontal (Machine)': 'Leg_Press',
  'Leg Press (Machine)': 'Leg_Press',
  'Seated Palms Up Wrist Curl': 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench',
  'Lying Leg Raise': 'Flat_Bench_Lying_Leg_Raise',
  'Reverse Crunch': 'Reverse_Crunch',
  'Shrug (Dumbbell)': 'Dumbbell_Shrug',
  'Shrug (Barbell)': 'Barbell_Shrug',
  'Russian Twist (Bodyweight)': 'Russian_Twist',
  'Russian Twist (Weighted)': 'Russian_Twist',
  'Leg Extension (Machine)': 'Leg_Extensions',
  'Seated Leg Curl (Machine)': 'Seated_Leg_Curl',
  'Lying Leg Curl (Machine)': 'Lying_Leg_Curls',
  'Face Pull': 'Face_Pull',
  'Standing Calf Raise (Machine)': 'Standing_Calf_Raises',
  'Triceps Pushdown': 'Triceps_Pushdown',
  'Hip Abduction (Machine)': 'Thigh_Abductor',
  'Hip Adduction (Machine)': 'Thigh_Adductor',
  'Walking Lunge (Dumbbell)': 'Dumbbell_Lunges',
  'Lunge (Dumbbell)': 'Dumbbell_Lunges',
  'Chest Press (Machine)': 'Machine_Bench_Press',
  'Glute Bridge': 'Butt_Lift_Bridge',
  'Hip Thrust (Barbell)': 'Barbell_Hip_Thrust',
  'Plank': 'Plank',
  'Lateral Raise (Dumbbell)': 'Side_Lateral_Raise',
  'Dead Bug': 'Dead_Bug',
  'Treadmill': 'Running_Treadmill',
  'Running': 'Running_Outdoor',
  'Walking': 'Walking_Outdoor',
  'Seated Dip Machine': 'Dip_Machine',
  'Dumbbell Row': 'One-Arm_Dumbbell_Row',
  'Hammer Curl (Dumbbell)': 'Hammer_Curls',
  'Pull Up (Assisted)': 'Band_Assisted_Pull-Up',
  'Pull Up': 'Pullups',
  'Chin Up': 'Chin-Up',
  'Bicep Curl (Dumbbell)': 'Dumbbell_Bicep_Curl',
  'Bicep Curl (Barbell)': 'Barbell_Curl',
  'Bench Press (Barbell)': 'Barbell_Bench_Press_-_Medium_Grip',
  'Bench Press (Dumbbell)': 'Dumbbell_Bench_Press',
  'Incline Bench Press (Barbell)': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
  'Triceps Extension (Dumbbell)': 'Standing_Dumbbell_Triceps_Extension',
  'Overhead Triceps Extension (Cable)': 'Cable_Rope_Overhead_Triceps_Extension',
  'Push Up': 'Pushups',
  'Preacher Curl (Barbell)': 'Preacher_Curl',
  'Hanging Knee Raise': 'Wind_Sprints',
  'Hanging Leg Raise': 'Hanging_Leg_Raise',
  'Seated Shoulder Press (Machine)': 'Machine_Shoulder_Military_Press',
  'Squat (Barbell)': 'Barbell_Squat',
  'Deadlift (Barbell)': 'Barbell_Deadlift',
  'Romanian Deadlift (Barbell)': 'Romanian_Deadlift',
  'Romanian Deadlift (Dumbbell)': 'Stiff-Legged_Dumbbell_Deadlift',
  'Bent Over Row (Barbell)': 'Bent_Over_Barbell_Row',
  'Overhead Press (Barbell)': 'Standing_Military_Press',
  'Seated Cable Row - V Grip (Cable)': 'Seated_Cable_Rows',
  'Goblet Squat': 'Goblet_Squat',
  'Hack Squat (Machine)': 'Hack_Squat',
  'Bulgarian Split Squat': 'Split_Squat_with_Dumbbells',
  'Arnold Press (Dumbbell)': 'Arnold_Dumbbell_Press',
  'Skullcrusher (Barbell)': 'EZ-Bar_Skullcrusher',
}

function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const [head, ...body] = rows.filter((r) => r.some((x) => x !== ''))
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])))
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }
/** "18 Dec 2026, 18:11" (Hevy) or ISO -> local timestamp */
function parseDate(s: string): number {
  const m = s.match(/^(\d{1,2}) (\w{3})\w* (\d{4}),? (\d{1,2}):(\d{2})/)
  if (m) return new Date(+m[3], MONTHS[m[2].toLowerCase()], +m[1], +m[4], +m[5]).getTime()
  const t = Date.parse(s)
  if (isNaN(t)) throw new Error(`Unrecognised date: ${s}`)
  return t
}

const num = (s: string) => (s === '' || s == null ? undefined : Number(s))
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const SET_TYPES: Record<string, SetType> = { normal: 'normal', warmup: 'warmup', dropset: 'drop', failure: 'failure' }

export interface ImportResult { workouts: number; sets: number; body: number; customExercises: string[] }

async function importWorkouts(rows: Record<string, string>[], res: ImportResult) {
  const library = await loadLibrary()
  const known = new Set(library.map((e) => e.id))
  const groups = new Map<string, Record<string, string>[]>()
  for (const r of rows) {
    const k = `${r.start_time}|${r.title}`
    groups.set(k, [...(groups.get(k) ?? []), r])
  }
  const customs = new Map<string, CustomExercise>()
  const workouts: Workout[] = []
  for (const rs of groups.values()) {
    const start = parseDate(rs[0].start_time)
    const end = rs[0].end_time ? parseDate(rs[0].end_time) : start + 3600000
    const exercises: WorkoutExercise[] = []
    let cur: WorkoutExercise | null = null
    let curTitle = ''
    for (const r of rs) {
      // a new exercise block starts when the title changes or set_index resets to 0
      if (!cur || r.exercise_title !== curTitle || r.set_index === '0') {
        let id = HEVY_MAP[r.exercise_title]
        if (!id || !known.has(id)) {
          id = `c_hevy_${slug(r.exercise_title)}`
          if (!customs.has(id)) {
            const tracking: TrackingType = rs.some((x) => x.exercise_title === r.exercise_title && x.distance_km) ? 'distance_duration'
              : rs.some((x) => x.exercise_title === r.exercise_title && x.duration_seconds && !x.reps) ? 'duration'
              : rs.some((x) => x.exercise_title === r.exercise_title && x.weight_kg) ? 'weight_reps' : 'bodyweight_reps'
            customs.set(id, {
              id, name: r.exercise_title, category: tracking === 'distance_duration' ? 'cardio' : 'strength', equipment: 'other', level: 'beginner',
              force: null, mechanic: null, primaryMuscles: [], secondaryMuscles: [], instructions: [], images: [], tracking, updatedAt: 0,
            })
          }
        }
        cur = {
          uid: `hevy_${start}_${exercises.length}`, exerciseId: id, restSec: 90, sets: [],
          notes: r.exercise_notes || undefined,
          supersetId: r.superset_id ? `hevy_ss_${start}_${r.superset_id}` : null,
        }
        curTitle = r.exercise_title
        exercises.push(cur)
      }
      const set: SetEntry = {
        uid: `hevy_${start}_${exercises.length}_${cur.sets.length}`,
        type: SET_TYPES[r.set_type] ?? 'normal',
        weight: num(r.weight_kg),
        reps: num(r.reps),
        distanceKm: num(r.distance_km),
        durationSec: num(r.duration_seconds),
        rpe: num(r.rpe),
        done: true,
      }
      cur.sets.push(set)
      res.sets++
    }
    workouts.push({
      // fixed id: importing the same file again updates instead of duplicating
      id: `hevy_${start}`, name: rs[0].title || 'Workout', startedAt: start, endedAt: end, status: 'done',
      notes: rs[0].description || undefined, exercises, updatedAt: Date.now(), deleted: 0, dirty: 1,
    })
  }
  const now = Date.now()
  await db.transaction('rw', db.workouts, db.customExercises, async () => {
    for (const c of customs.values()) {
      const existing = await db.customExercises.get(c.id)
      if (!existing || existing.deleted) await db.customExercises.put({ ...c, updatedAt: now, deleted: 0, dirty: 1 })
    }
    await db.workouts.bulkPut(workouts)
  })
  res.workouts += workouts.length
  res.customExercises.push(...[...customs.values()].map((c) => c.name))
}

async function importMeasurements(rows: Record<string, string>[], res: ImportResult) {
  const avg = (a?: number, b?: number) => (a != null && b != null ? (a + b) / 2 : a ?? b)
  const entries: BodyEntry[] = rows.map((r) => {
    const date = parseDate(r.date)
    return {
      id: `hevy_m_${date}`, date, updatedAt: Date.now(), deleted: 0, dirty: 1,
      weightKg: num(r.weight_kg), bodyFatPct: num(r.fat_percent), waistCm: num(r.waist_cm), chestCm: num(r.chest_cm),
      armCm: avg(num(r.left_bicep_cm), num(r.right_bicep_cm)), thighCm: avg(num(r.left_thigh_cm), num(r.right_thigh_cm)),
    } as BodyEntry
  }).filter((e) => e.weightKg != null || e.bodyFatPct != null || e.waistCm != null || e.chestCm != null)
  await db.body.bulkPut(entries)
  res.body += entries.length
  // latest body weight feeds bodyweight-exercise volume
  const latest = [...entries].filter((e) => e.weightKg).sort((a, b) => b.date - a.date)[0]
  if (latest) {
    const s = (await db.settings.get('settings')) ?? { id: 'settings', unit: 'kg' as const, defaultRestSec: 90, updatedAt: 0 }
    await db.settings.put({ ...s, bodyweightKg: latest.weightKg, updatedAt: Date.now(), dirty: 1 })
  }
}

/** Import Hevy's workout_data.csv and/or measurement_data.csv (detected by their columns). */
export async function importHevyFiles(files: File[]): Promise<ImportResult> {
  const res: ImportResult = { workouts: 0, sets: 0, body: 0, customExercises: [] }
  for (const f of files) {
    const rows = parseCSV(await f.text())
    if (!rows.length) continue
    if ('exercise_title' in rows[0] && 'start_time' in rows[0]) await importWorkouts(rows, res)
    else if ('weight_kg' in rows[0] && 'date' in rows[0]) await importMeasurements(rows, res)
    else throw new Error(`${f.name} doesn't look like a Hevy export (workout_data.csv or measurement_data.csv).`)
  }
  return res
}
