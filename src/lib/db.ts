import Dexie, { type EntityTable } from 'dexie'
import type { BodyEntry, CustomExercise, Routine, Settings, SyncMeta, SyncTable, Workout } from './types'

export class AppDB extends Dexie {
  workouts!: EntityTable<Workout, 'id'>
  routines!: EntityTable<Routine, 'id'>
  customExercises!: EntityTable<CustomExercise, 'id'>
  body!: EntityTable<BodyEntry, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor() {
    super('liftlog')
    this.version(1).stores({
      workouts: 'id, startedAt, status, updatedAt, dirty, deleted',
      routines: 'id, name, updatedAt, dirty, deleted',
      customExercises: 'id, name, updatedAt, dirty, deleted',
      body: 'id, date, updatedAt, dirty, deleted',
      settings: 'id, updatedAt, dirty',
    })
  }
}

export const db = new AppDB()

export const uid = () => crypto.randomUUID()

type Listener = () => void
const changeListeners = new Set<Listener>()
export const onLocalChange = (fn: Listener) => {
  changeListeners.add(fn)
  return () => changeListeners.delete(fn)
}
const notify = () => changeListeners.forEach((f) => f())

/** Save a record, stamping it for sync. */
export async function save<T extends SyncMeta>(table: SyncTable, rec: T): Promise<T> {
  const r = { ...rec, updatedAt: Date.now(), dirty: 1 as const, deleted: rec.deleted ?? 0 }
  await (db.table(table) as Dexie.Table<T, string>).put(r)
  notify()
  return r
}

/** Soft delete so the deletion syncs to other devices. */
export async function remove(table: SyncTable, id: string) {
  const t = db.table(table)
  const rec = await t.get(id)
  if (!rec) return
  await t.put({ ...rec, deleted: 1, updatedAt: Date.now(), dirty: 1 })
  notify()
}

export const DEFAULT_SETTINGS: Settings = { id: 'settings', unit: 'kg', defaultRestSec: 90, updatedAt: 0 }

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
}
