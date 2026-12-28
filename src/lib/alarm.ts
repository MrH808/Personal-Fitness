import { db, DEFAULT_SETTINGS } from './db'

/** Alarm sounds for the end of a rest. Files are made by scripts/make_sounds.py, all equally loud. */
export const ALARM_SOUNDS = [
  { id: 'beep', name: 'Beep', hint: 'Three high beeps' },
  { id: 'chime', name: 'Chime', hint: 'Two soft notes, like a doorbell' },
  { id: 'bell', name: 'Gym bell', hint: 'Two strikes of a round bell' },
  { id: 'marimba', name: 'Marimba', hint: 'Quick rising wooden notes' },
  { id: 'watch', name: 'Watch', hint: 'Short double beeps' },
  { id: 'soft', name: 'Soft tone', hint: 'Low, warm and calm' },
] as const
export type AlarmSound = (typeof ALARM_SOUNDS)[number]['id']

const VOLUME = 0.33

export async function chosenAlarm(): Promise<AlarmSound> {
  const id = ((await db.settings.get('settings')) ?? DEFAULT_SETTINGS).restSound
  return ALARM_SOUNDS.find((s) => s.id === id)?.id ?? 'beep'
}

let audio: AudioContext | null = null
let playing: AudioBufferSourceNode | null = null
const buffers = new Map<AlarmSound, Promise<AudioBuffer>>()

function load(id: AlarmSound) {
  let b = buffers.get(id)
  if (!b) {
    audio ??= new AudioContext()
    const ctx = audio
    b = fetch(`${import.meta.env.BASE_URL}sounds/${id}.wav`)
      .then((r) => { if (!r.ok) throw new Error(`sound ${id}: ${r.status}`); return r.arrayBuffer() })
      .then((data) => ctx.decodeAudioData(data))
    b.catch(() => buffers.delete(id)) // try again next time
    buffers.set(id, b)
  }
  return b
}

/** Call on a tap: browsers only allow sound after one. Also has the sound ready for when rest ends. */
export function prepareAlarm() {
  try {
    audio ??= new AudioContext()
    audio.resume()
    chosenAlarm().then(load).catch(() => {})
  } catch { /* audio not available */ }
}

export async function playAlarm(id?: AlarmSound) {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume()
    const buffer = await load(id ?? (await chosenAlarm()))
    try { playing?.stop() } catch { /* already ended */ }
    playing = audio.createBufferSource()
    playing.buffer = buffer
    const volume = audio.createGain()
    volume.gain.value = VOLUME
    playing.connect(volume).connect(audio.destination)
    playing.start()
  } catch { /* audio not available */ }
}
