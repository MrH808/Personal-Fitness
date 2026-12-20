import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_SETTINGS } from './db'
import type { Workout } from './types'

export function useSettings() {
  return useLiveQuery(() => db.settings.get('settings'), []) ?? DEFAULT_SETTINGS
}

export function useActiveWorkout() {
  return useLiveQuery(async () => (await db.workouts.where('status').equals('active').filter((w) => !w.deleted).first()) ?? null, [])
}

/** Finished workouts, newest first. */
export function useWorkouts(): Workout[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.workouts.orderBy('startedAt').reverse().toArray()
    return all.filter((w) => w.status === 'done' && !w.deleted)
  }, [])
}

export function useRoutines() {
  return useLiveQuery(async () => (await db.routines.orderBy('name').toArray()).filter((r) => !r.deleted), [])
}
