import { useSyncExternalStore } from 'react'
import { playAlarm, prepareAlarm } from './alarm'
import { clearRestNotification, onRestChanged, phonePlaysAlarm, showRestNotification, syncRest } from './notify'

const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })

interface RestState { endsAt: number | null; total: number }
/** The exercise whose set started the latest rest. */
let restedAfter: string | undefined
export const lastRestedExercise = () => restedAfter
let st: RestState = { endsAt: null, total: 0 }
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
let tick: ReturnType<typeof setInterval> | undefined
let endTimer: ReturnType<typeof setTimeout> | undefined

function finish() {
  if (!st.endsAt) return
  // coming back to the app long after rest ended: the notification already told you
  if (Date.now() - st.endsAt < 3000 && !(document.visibilityState === 'hidden' && phonePlaysAlarm())) {
    playAlarm()
    navigator.vibrate?.([200, 100, 200])
  }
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
  start(sec: number, exerciseUid?: string) {
    restedAfter = exerciseUid
    if (sec <= 0) return
    prepareAlarm()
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

export const isResting = () => st.endsAt !== null

export const useRestTimer = () =>
  useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f) },
    () => st,
  )
