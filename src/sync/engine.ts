import { useSyncExternalStore } from 'react'
import { db, onLocalChange } from '../lib/db'
import { SYNC_TABLES, type SyncMeta } from '../lib/types'
import type { RemoteRecord, SyncAdapter } from './adapter'
import { SupabaseAdapter } from './supabase'

const CFG_KEY = 'liftlog-sync-config'
const CURSOR_KEY = 'liftlog-sync-cursor'

export interface SyncConfig {
  provider: 'supabase'
  url: string
  anonKey: string
}

export interface SyncState {
  configured: boolean
  user: string | null
  status: 'idle' | 'syncing' | 'error' | 'offline'
  lastSync: number | null
  error: string | null
}

let state: SyncState = {
  configured: false,
  user: null,
  status: 'idle',
  lastSync: Number(localStorage.getItem('liftlog-last-sync')) || null,
  error: null,
}
const subs = new Set<() => void>()
const set = (p: Partial<SyncState>) => {
  state = { ...state, ...p }
  subs.forEach((f) => f())
}
export const useSyncState = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
  )

let adapter: SyncAdapter | null = null

export function getConfig(): SyncConfig | null {
  const env = import.meta.env
  if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY)
    return { provider: 'supabase', url: env.VITE_SUPABASE_URL, anonKey: env.VITE_SUPABASE_ANON_KEY }
  try {
    return JSON.parse(localStorage.getItem(CFG_KEY) || 'null')
  } catch {
    return null
  }
}

export function saveConfig(cfg: SyncConfig | null) {
  if (cfg) localStorage.setItem(CFG_KEY, JSON.stringify(cfg))
  else localStorage.removeItem(CFG_KEY)
  localStorage.removeItem(CURSOR_KEY)
  initSync()
}

function makeAdapter(cfg: SyncConfig): SyncAdapter {
  switch (cfg.provider) {
    case 'supabase':
      return new SupabaseAdapter(cfg.url, cfg.anonKey)
  }
}

export const getAdapter = () => adapter

export async function initSync() {
  const cfg = getConfig()
  adapter = cfg ? makeAdapter(cfg) : null
  set({ configured: !!adapter, user: adapter ? await adapter.currentUser().catch(() => null) : null, error: null })
  if (state.user) syncNow()
}

let running: Promise<void> | null = null
let again = false

export function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = doSync().finally(() => {
    running = null
    if (again) {
      again = false
      syncNow()
    }
  })
  return running
}

async function doSync() {
  if (!adapter || !state.user) return
  if (!navigator.onLine) return set({ status: 'offline' })
  set({ status: 'syncing', error: null })
  try {
    // 1. push local changes
    const outgoing: RemoteRecord[] = []
    const pushedVersions: { table: string; id: string; updatedAt: number }[] = []
    for (const table of SYNC_TABLES) {
      const dirty = (await db.table(table).where('dirty').equals(1).toArray()) as SyncMeta[]
      for (const rec of dirty) {
        const { dirty: _d, ...data } = rec
        void _d
        // An in-progress workout stays on this device until it is finished.
        if (table === 'workouts' && (rec as unknown as { status: string }).status === 'active') continue
        outgoing.push({ table, id: rec.id, updatedAt: rec.updatedAt, deleted: !!rec.deleted, data })
        pushedVersions.push({ table, id: rec.id, updatedAt: rec.updatedAt })
      }
    }
    await adapter.push(outgoing)
    // clear dirty flags unless the record changed again while uploading
    await db.transaction('rw', SYNC_TABLES.map((t) => db.table(t)), async () => {
      for (const p of pushedVersions) {
        const cur = (await db.table(p.table).get(p.id)) as SyncMeta | undefined
        if (cur && cur.updatedAt === p.updatedAt) await db.table(p.table).update(p.id, { dirty: 0 })
      }
    })

    // 2. pull remote changes
    const { records, cursor } = await adapter.pull(localStorage.getItem(CURSOR_KEY))
    if (records.length) {
      await db.transaction('rw', SYNC_TABLES.map((t) => db.table(t)), async () => {
        for (const r of records) {
          if (!SYNC_TABLES.includes(r.table)) continue
          const t = db.table(r.table)
          const local = (await t.get(r.id)) as SyncMeta | undefined
          if (local && local.updatedAt >= r.updatedAt) continue // local is newer or same
          await t.put({ ...r.data, id: r.id, updatedAt: r.updatedAt, deleted: r.deleted ? 1 : 0, dirty: 0 })
        }
      })
    }
    if (cursor) localStorage.setItem(CURSOR_KEY, cursor)
    const now = Date.now()
    localStorage.setItem('liftlog-last-sync', String(now))
    set({ status: 'idle', lastSync: now })
  } catch (e) {
    set({ status: 'error', error: e instanceof Error ? e.message : String(e) })
  }
}

// Auto sync: shortly after local edits, when coming online, when the app is reopened, and every 2 minutes.
let timer: ReturnType<typeof setTimeout> | undefined
onLocalChange(() => {
  clearTimeout(timer)
  timer = setTimeout(syncNow, 3000)
})
window.addEventListener('online', () => syncNow())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') syncNow()
})
setInterval(() => {
  if (document.visibilityState === 'visible') syncNow()
}, 120000)

export const getSyncState = () => state
