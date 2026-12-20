import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { RemoteRecord, SyncAdapter } from './adapter'

interface Row {
  id: string
  table_name: string
  record_id: string
  updated_at_client: number
  deleted: boolean
  data: Record<string, unknown>
  server_updated_at: string
}

export class SupabaseAdapter implements SyncAdapter {
  readonly name = 'Supabase'
  private sb: SupabaseClient

  constructor(url: string, anonKey: string) {
    this.sb = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'liftlog-auth' } })
  }

  async currentUser() {
    const { data } = await this.sb.auth.getSession()
    return data.session?.user.email ?? null
  }

  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  async signUp(email: string, password: string) {
    const { error } = await this.sb.auth.signUp({ email, password })
    if (error) throw error
  }

  async signOut() {
    await this.sb.auth.signOut()
  }

  async push(records: RemoteRecord[]) {
    if (!records.length) return
    const rows = records.map((r) => ({
      table_name: r.table,
      record_id: r.id,
      updated_at_client: r.updatedAt,
      deleted: r.deleted,
      data: r.data,
    }))
    // Last-write-wins is enforced server-side by the upsert_records function (see supabase/schema.sql).
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await this.sb.rpc('upsert_records', { records: rows.slice(i, i + 200) })
      if (error) throw error
    }
  }

  async pull(cursor: string | null) {
    const records: RemoteRecord[] = []
    let next = cursor
    for (;;) {
      let q = this.sb.from('records').select('*').order('server_updated_at', { ascending: true }).limit(1000)
      if (next) q = q.gt('server_updated_at', next)
      const { data, error } = await q
      if (error) throw error
      const rows = (data ?? []) as Row[]
      for (const r of rows)
        records.push({ table: r.table_name as RemoteRecord['table'], id: r.record_id, updatedAt: Number(r.updated_at_client), deleted: r.deleted, data: r.data })
      if (rows.length) next = rows[rows.length - 1].server_updated_at
      if (rows.length < 1000) break
    }
    return { records, cursor: next }
  }
}
