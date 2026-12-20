import { useSyncExternalStore } from 'react'

interface RestState { endsAt: number | null; total: number }
let st: RestState = { endsAt: null, total: 0 }
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
let tick: ReturnType<typeof setInterval> | undefined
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

function loop() {
  clearInterval(tick)
  tick = setInterval(() => {
    if (st.endsAt && Date.now() >= st.endsAt) {
      beep()
      st = { endsAt: null, total: 0 }
      clearInterval(tick)
    }
    emit()
  }, 250)
}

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
    emit()
  },
  skip() {
    st = { endsAt: null, total: 0 }
    clearInterval(tick)
    emit()
  },
}

export const useRestTimer = () =>
  useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f) },
    () => st,
  )
