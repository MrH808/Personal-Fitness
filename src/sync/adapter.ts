import type { SyncTable } from '../lib/types'

/** One record as it travels between device and server. */
export interface RemoteRecord {
  table: SyncTable
  id: string
  updatedAt: number
  deleted: boolean
  data: Record<string, unknown>
}

/**
 * The only thing the app knows about the sync backend.
 * Supabase today; a self-hosted server (PocketBase, self-hosted Supabase, a tiny Node API...)
 * only needs a new class implementing this interface.
 */
export interface SyncAdapter {
  readonly name: string
  /** Signed-in user's label (email), or null if not signed in. */
  currentUser(): Promise<string | null>
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Upload changed records. The server keeps the one with the newest updatedAt. */
  push(records: RemoteRecord[]): Promise<void>
  /** Records changed on the server after `cursor`; returns the new cursor. */
  pull(cursor: string | null): Promise<{ records: RemoteRecord[]; cursor: string | null }>
}
