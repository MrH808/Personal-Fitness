import { useEffect, useRef, useState } from 'react'
import { ALARM_SOUNDS, playAlarm, type AlarmSound } from '../lib/alarm'
import { androidAppVersion, BUILD } from '../lib/update'
import { save } from '../lib/db'
import { exportCSV, exportJSON, importJSON } from '../lib/backup'
import { importHevyFiles } from '../lib/importHevy'
import { syncNow as syncAfterImport } from '../sync/engine'
import { useExercises } from '../lib/exercises'
import { useSettings } from '../lib/hooks'
import { fromDisplayWeight, toDisplayWeight } from '../lib/stats'
import { getAdapter, getConfig, saveConfig, syncNow, useSyncState, initSync } from '../sync/engine'
import { NumInput } from '../components/inputs'
import { enableNotifications, notificationsOn, notificationsSupported } from '../lib/notify'

export default function SettingsPage() {
  const settings = useSettings()
  const { byId } = useExercises()
  const file = useRef<HTMLInputElement>(null)
  const hevy = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  return (
    <div className="stack">
      <h1>Settings</h1>

      <div className="card stack">
        <h3>Preferences</h3>
        <label className="field"><span>Weight unit</span>
          <select value={settings.unit} onChange={(e) => save('settings', { ...settings, unit: e.target.value as 'kg' | 'lbs' })}>
            <option value="kg">Kilograms (kg)</option>
            <option value="lbs">Pounds (lbs)</option>
          </select>
        </label>
        <label className="field"><span>Default rest timer (seconds)</span>
          <NumInput decimal={false} value={settings.defaultRestSec} onChange={(v) => v != null && save('settings', { ...settings, defaultRestSec: v })} />
        </label>
        <RestNotifyToggle />
        <AlarmPicker value={settings.restSound ?? 'beep'} onPick={(restSound) => save('settings', { ...settings, restSound })} />
        <label className="field"><span>Weekly goal (workouts per week)</span>
          <NumInput decimal={false} value={settings.weeklyGoal ?? 3} onChange={(v) => v != null && v > 0 && v <= 14 && save('settings', { ...settings, weeklyGoal: v })} />
        </label>
        <label className="field"><span>Body weight ({settings.unit}), used for bodyweight exercise volume</span>
          <NumInput value={toDisplayWeight(settings.bodyweightKg, settings)} onChange={(v) => save('settings', { ...settings, bodyweightKg: fromDisplayWeight(v, settings) })} />
        </label>
      </div>

      <SyncCard />

      <div className="card stack">
        <h3>Backup and export</h3>
        <p className="small muted" style={{ margin: 0 }}>Your data lives on this device. Keep a backup file now and then, especially before switching phones.</p>
        <div className="grid2">
          <button onClick={exportJSON}>Export backup (JSON)</button>
          <button onClick={() => file.current?.click()}>Import backup</button>
        </div>
        <button onClick={() => exportCSV(byId, settings)}>Export workouts (CSV for Excel)</button>
        <button className="primary" disabled={busy} onClick={() => hevy.current?.click()}>{busy ? 'Importing…' : 'Import from Hevy (CSV)'}</button>
        <p className="tiny muted" style={{ margin: 0 }}>Pick workout_data.csv and/or measurement_data.csv from Hevy's export. Importing the same file twice won't create duplicates.</p>
        <input ref={hevy} type="file" accept=".csv,text/csv" multiple hidden onChange={async (e) => {
          const fs = [...(e.target.files ?? [])]
          e.target.value = ''
          if (!fs.length) return
          setBusy(true); setMsg('')
          try {
            const r = await importHevyFiles(fs)
            setMsg(`Imported ${r.workouts} workouts (${r.sets} sets) and ${r.body} body measurements.` +
              (r.customExercises.length ? ` Added as custom exercises: ${r.customExercises.join(', ')}.` : ''))
            syncAfterImport()
          } catch (err) { setMsg(String(err instanceof Error ? err.message : err)) }
          setBusy(false)
        }} />
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          try { setMsg(`Imported ${await importJSON(f)} records.`) } catch (err) { setMsg(String(err instanceof Error ? err.message : err)) }
          e.target.value = ''
        }} />
        {msg && <div className="small">{msg}</div>}
      </div>

      <div className="card small muted">
        <h3 style={{ color: 'var(--text)' }}>About</h3>
        Lift Log runs entirely on your devices and works offline. Exercise library: free-exercise-db (public domain). Body diagram: react-body-highlighter (MIT).
      </div>
      <VersionLine />
    </div>
  )
}

function SyncCard() {
  const s = useSyncState()
  const cfg = getConfig()
  const [url, setUrl] = useState(cfg?.url ?? '')
  const [key, setKey] = useState(cfg?.anonKey ?? '')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const envConfigured = !!import.meta.env.VITE_SUPABASE_URL

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(''); setInfo('')
    try { await fn() } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
    setBusy(false)
  }

  return (
    <div className="card stack">
      <div className="row between">
        <h3 style={{ margin: 0 }}>Sync between devices</h3>
        <span className={`badge${s.status === 'error' ? ' gold' : ''}`}>
          {!s.configured ? 'Off' : !s.user ? 'Signed out' : s.status === 'syncing' ? 'Syncing…' : s.status === 'error' ? 'Error' : s.status === 'offline' ? 'Offline' : 'On'}
        </span>
      </div>

      {!s.configured && (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            Connect a free Supabase project to sync your phone and PC. Paste its Project URL and anon public key (Supabase dashboard → Project Settings → API). Do this once on each device.
          </p>
          <label className="field"><span>Project URL</span><input placeholder="https://xxxx.supabase.co" value={url} onChange={(e) => setUrl(e.target.value.trim())} /></label>
          <label className="field"><span>Anon public key</span><input value={key} onChange={(e) => setKey(e.target.value.trim())} /></label>
          <button className="primary" disabled={!url || !key} onClick={() => saveConfig({ provider: 'supabase', url, anonKey: key })}>Connect</button>
        </>
      )}

      {s.configured && !s.user && (
        <>
          <p className="small muted" style={{ margin: 0 }}>Sign in with the same account on every device. First time? Create an account.</p>
          <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
          <input type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
          <div className="grid2">
            <button className="primary" disabled={busy || !email || !pw} onClick={() => run(async () => { await getAdapter()!.signIn(email, pw); await initSync() })}>Sign in</button>
            <button disabled={busy || !email || pw.length < 6} onClick={() => run(async () => {
              await getAdapter()!.signUp(email, pw)
              await initSync()
              if (!useSyncStateSnapshot().user) setInfo('Account created. If Supabase asks you to confirm your email, click the link in the email, then sign in here.')
            })}>Create account</button>
          </div>
          {!envConfigured && <button className="ghost small" onClick={() => saveConfig(null)}>Use a different Supabase project</button>}
        </>
      )}

      {s.configured && s.user && (
        <>
          <div className="small">Signed in as <strong>{s.user}</strong></div>
          <div className="small muted">{s.lastSync ? `Last synced ${new Date(s.lastSync).toLocaleString()}` : 'Not synced yet'}</div>
          {s.error && <div className="small" style={{ color: 'var(--bad)' }}>{s.error}</div>}
          <div className="grid2">
            <button className="primary" disabled={s.status === 'syncing'} onClick={() => syncNow()}>Sync now</button>
            <button onClick={() => run(async () => { await getAdapter()!.signOut(); await initSync() })}>Sign out</button>
          </div>
        </>
      )}
      {err && <div className="small" style={{ color: 'var(--bad)' }}>{err}</div>}
      {info && <div className="small">{info}</div>}
    </div>
  )
}

// read current state outside React render
import { getSyncState as useSyncStateSnapshot } from '../sync/engine'

function VersionLine() {
  const [android, setAndroid] = useState<string | null>(null)
  useEffect(() => { androidAppVersion().then(setAndroid) }, [])
  return <div className="tiny muted center">Version {BUILD}{android && <><br />Android app {android}</>}</div>
}

function AlarmPicker({ value, onPick }: { value: string; onPick: (id: AlarmSound) => void }) {
  return (
    <div role="radiogroup" aria-label="Alarm sound">
      <div className="small muted">Alarm sound when rest is over. Tap one to hear it and use it.</div>
      {ALARM_SOUNDS.map((s) => (
        <label key={s.id} className="sound-row">
          <input type="radio" name="alarm" checked={value === s.id} onChange={() => onPick(s.id)} onClick={() => playAlarm(s.id)} />
          <span className="grow">{s.name}<span className="tiny muted" style={{ display: 'block' }}>{s.hint}</span></span>
        </label>
      ))}
    </div>
  )
}

function RestNotifyToggle() {
  const [on, setOn] = useState(notificationsOn())
  const [note, setNote] = useState('')
  if (!notificationsSupported()) return <div className="small muted">Rest notifications aren't supported in this browser.</div>
  return (
    <div>
      <label className="row between" style={{ cursor: 'pointer' }}>
        <span>Notify me when rest is over</span>
        <input type="checkbox" style={{ width: 22, height: 22 }} checked={on} onChange={async (e) => {
          const ok = await enableNotifications(e.target.checked)
          setOn(ok)
          setNote(e.target.checked && !ok ? 'Notifications are blocked. Allow them for this app in your phone or browser settings, then try again.' : '')
        }} />
      </label>
      <div className="tiny muted" style={{ marginTop: 4 }}>{note || 'Shows the rest countdown at the top of your phone and pops up when rest is over.'}</div>
    </div>
  )
}
