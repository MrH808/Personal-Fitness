import { useSyncExternalStore } from 'react'
import { clearRestNotification, onRestChanged, showRestNotification, syncRest } from './notify'

const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })

interface RestState { endsAt: number | null; total: number }
let st: RestState = { endsAt: null, total: 0 }
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
let tick: ReturnType<typeof setInterval> | undefined
let endTimer: ReturnType<typeof setTimeout> | undefined
let audio: AudioContext | null = null

function beep() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    // extra harmonics make the beep carry on a phone speaker; the compressor stops them distorting
    const out = audio.createDynamicsCompressor()
    const volume = audio.createGain()
    volume.gain.value = 0.5
    out.connect(volume).connect(audio.destination)
    ;[880, 880, 1175].forEach((freq, i) => {
      const t = audio!.currentTime + i * 0.28
      for (const [harmonic, level] of [[1, 0.8], [2, 0.36], [3, 0.24]]) {
        const o = audio!.createOscillator()
        const g = audio!.createGain()
        o.frequency.value = freq * harmonic
        o.connect(g)
        g.connect(out)
        g.gain.setValueAtTime(0.001, t)
        g.gain.linearRampToValueAtTime(level, t + 0.005)
        g.gain.setValueAtTime(level, t + 0.17)
        g.gain.linearRampToValueAtTime(0.001, t + 0.2)
        o.start(t)
        o.stop(t + 0.21)
      }
    })
  } catch { /* audio not available */ }
  navigator.vibrate?.([200, 100, 200])
}

function finish() {
  if (!st.endsAt) return
  // coming back to the app long after rest ended: the notification already told you
  if (Date.now() - st.endsAt < 3000) beep()
  // while the app is in the background, tell the user with a phone notification
  if (document.visibilityState === 'hidden') showRestNotification('Rest is over', 'Time for your next set 💪', true)
  else clearRestNotification()
  st = { endsAt: null, total: 0 }
  clearInterval(tick)
  clearTimeout(endTimer)
  emit()
}

function loop() {
  clearInterval(tick)
  clearTimeout(endTimer)
  if (!st.endsAt) return
  tick = setInterval(() => {
    if (st.endsAt && Date.now() >= st.endsAt) finish()
    emit()
  }, 250)
  // a separate one-shot timer: background tabs throttle intervals more than timeouts
  endTimer = setTimeout(finish, st.endsAt - Date.now())
}

// Leaving the app mid-rest: post a quiet notification right away that says when rest ends.
document.addEventListener('visibilitychange', () => {
  if (!st.endsAt) return
  if (document.visibilityState === 'hidden') showRestNotification('Resting…', `Rest ends at ${clock(st.endsAt)}`, false)
  else {
    clearRestNotification()
    if (Date.now() >= st.endsAt) finish()
  }
})

// The Android notification has its own -15 / +15 / Skip buttons: follow what they did.
onRestChanged((endsAt) => {
  st = endsAt ? { endsAt, total: Math.max(st.total + (st.endsAt ? endsAt - st.endsAt : 0) / 1000, 1) } : { endsAt: null, total: 0 }
  loop()
  emit()
})

export const restTimer = {
  start(sec: number) {
    if (sec <= 0) return
    // unlock audio on a user gesture so the end beep can play
    try { audio ??= new AudioContext(); audio.resume() } catch { /* ignore */ }
    st = { endsAt: Date.now() + sec * 1000, total: sec }
    loop()
    emit()
    syncRest(st.endsAt)
  },
  add(sec: number) {
    if (!st.endsAt) return
    const endsAt = st.endsAt + sec * 1000
    st = endsAt <= Date.now() ? { endsAt: null, total: 0 } : { endsAt, total: Math.max(st.total + sec, 1) }
    loop()
    emit()
    syncRest(st.endsAt)
  },
  skip() {
    st = { endsAt: null, total: 0 }
    clearInterval(tick)
    clearTimeout(endTimer)
    clearRestNotification()
    emit()
    syncRest(null)
  },
}

export const useRestTimer = () =>
  useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f) },
    () => st,
  )
