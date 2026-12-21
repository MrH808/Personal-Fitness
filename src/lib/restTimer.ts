import { useSyncExternalStore } from 'react'
import { clearRestNotification, scheduleRestEnd, showRestNotification } from './notify'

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
    for (let i = 0; i < 3; i++) {
      const o = audio.createOscillator()
      const g = audio.createGain()
      o.frequency.value = 880
      o.connect(g)
      g.connect(audio.destination)
      const t = audio.currentTime + i * 0.25
      g.gain.setValueAtTime(0.25, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
      o.start(t)
      o.stop(t + 0.2)
    }
  } catch { /* audio not available */ }
  navigator.vibrate?.([200, 100, 200])
}

function finish() {
  if (!st.endsAt) return
  beep()
  // while the app is in the background, tell the user with a phone notification
  if (document.visibilityState === 'hidden') showRestNotification('Rest is over', 'Time for your next set 💪', true)
  else { clearRestNotification(); scheduleRestEnd(null) }
  st = { endsAt: null, total: 0 }
  clearInterval(tick)
  clearTimeout(endTimer)
  emit()
}

function loop() {
  clearInterval(tick)
  clearTimeout(endTimer)
  tick = setInterval(() => {
    if (st.endsAt && Date.now() >= st.endsAt) finish()
    emit()
  }, 250)
  // a separate one-shot timer: background tabs throttle intervals more than timeouts
  if (st.endsAt) endTimer = setTimeout(finish, st.endsAt - Date.now())
  scheduleRestEnd(st.endsAt)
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

export const restTimer = {
  start(sec: number) {
    if (sec <= 0) return
    // unlock audio on a user gesture so the end beep can play
    try { audio ??= new AudioContext(); audio.resume() } catch { /* ignore */ }
    st = { endsAt: Date.now() + sec * 1000, total: sec }
    loop()
    emit()
  },
  add(sec: number) {
    if (!st.endsAt) return
    const endsAt = st.endsAt + sec * 1000
    st = endsAt <= Date.now() ? { endsAt: null, total: 0 } : { endsAt, total: Math.max(st.total + sec, 1) }
    loop()
    emit()
  },
  skip() {
    st = { endsAt: null, total: 0 }
    clearInterval(tick)
    clearTimeout(endTimer)
    clearRestNotification()
    scheduleRestEnd(null)
    emit()
  },
}

export const useRestTimer = () =>
  useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f) },
    () => st,
  )
