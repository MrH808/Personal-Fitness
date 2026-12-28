import { chosenAlarm } from './alarm'

const KEY = 'liftlog-rest-notifications' // '1' on, '0' turned off, absent = never chosen

// ---- Android app (Capacitor) ----
// The page is loaded from the web, so it only has the bridge the app injects: nativePromise,
// nativeCallback and PluginHeaders. (registerPlugin belongs to @capacitor/core, which isn't bundled.)
interface Bridge {
  isNativePlatform?: () => boolean
  PluginHeaders?: { name: string }[]
  nativePromise?: (plugin: string, method: string, options?: object) => Promise<unknown>
  nativeCallback?: (plugin: string, method: string, options: object, callback: (data: unknown) => void) => unknown
}
const bridge = () => {
  const cap = (window as unknown as { Capacitor?: Bridge }).Capacitor
  return cap?.isNativePlatform?.() && cap.nativePromise ? cap : null
}
const hasPlugin = (name: string) => !!bridge()?.PluginHeaders?.some((p) => p.name === name)
const call = (plugin: string, method: string, options: object = {}) => bridge()!.nativePromise!(plugin, method, options)

const isAndroidApp = () => hasPlugin('LocalNotifications')
/** Newer Android app: live countdown notification with buttons (see android-app/java). */
const hasRestTimer = () => hasPlugin('RestTimer')

const webSupported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator
export const notificationsSupported = () => isAndroidApp() || webSupported()
export const notificationsOn = () =>
  localStorage.getItem(KEY) === '1' && (isAndroidApp() || (webSupported() && Notification.permission === 'granted'))

export async function enableNotifications(on: boolean): Promise<boolean> {
  if (!on) {
    localStorage.setItem(KEY, '0')
    syncRest(null)
    return false
  }
  if (isAndroidApp()) {
    try {
      const perm = (await call('LocalNotifications', 'requestPermissions')) as { display: string }
      if (perm.display !== 'granted') return false
    } catch { return false }
  } else {
    if (!webSupported()) return false
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
    if (perm !== 'granted') return false
  }
  localStorage.setItem(KEY, '1')
  return true
}

// The first Android app (1.0.3) has no RestTimer: book a plain pop-up through LocalNotifications.
const OVER_ID = 1
const OVER_CHANNEL = 'rest-over'
async function bookPopup(endsAt: number | null) {
  await call('LocalNotifications', 'cancel', { notifications: [{ id: OVER_ID }] })
  if (!endsAt) return
  // importance 5 is what makes Android pop it up over other apps
  await call('LocalNotifications', 'createChannel', { id: OVER_CHANNEL, name: 'Rest is over', importance: 5, vibration: true })
  await call('LocalNotifications', 'schedule', {
    notifications: [{
      id: OVER_ID, title: 'Rest is over', body: 'Time for your next set 💪', channelId: OVER_CHANNEL, autoCancel: true,
      schedule: { at: new Date(endsAt).toISOString(), allowWhileIdle: true },
    }],
  })
}

let phoneAudible = false
/** True when the rest-over notification itself will be heard, so the page needn't play the alarm in the background too. */
export const phonePlaysAlarm = () => phoneAudible

let latest = 0
let queue: Promise<void> = Promise.resolve()
/**
 * Android app: show the countdown and book the "Rest is over" pop-up for endsAt; null removes both.
 * Android runs them from here, so they work with the app in the background or the screen off.
 */
export function syncRest(endsAt: number | null) {
  if (!isAndroidApp()) return
  const mine = ++latest
  // one after another, and only the newest, so quick -15/+15 taps can't leave an older time booked
  queue = queue.then(async () => {
    if (mine !== latest) return
    try {
      // first rest ever: ask for permission here, where it's clear what it's for
      if (endsAt && localStorage.getItem(KEY) === null && !(await enableNotifications(true))) localStorage.setItem(KEY, '0')
      if (mine !== latest) return
      phoneAudible = false
      const at = endsAt && endsAt > Date.now() && notificationsOn() ? endsAt : null
      if (!hasRestTimer()) await bookPopup(at)
      else if (at) {
        const r = (await call('RestTimer', 'start', { endsAt: at, sound: await chosenAlarm() })) as { audible?: boolean } | undefined
        phoneAudible = !!r?.audible
      }
      else await call('RestTimer', 'stop')
    } catch (e) { console.warn('rest notification failed', e) }
  })
}

/** Android app: the -15 / +15 / Skip buttons on the notification. Null means skipped. */
export function onRestChanged(cb: (endsAt: number | null) => void) {
  if (hasRestTimer()) bridge()!.nativeCallback!('RestTimer', 'addListener', { eventName: 'change' }, (d) => cb((d as { endsAt?: number } | null)?.endsAt || null))
}

/** Android app: the countdown or the "Rest is over" pop-up was tapped. Also fires when that tap started the app. */
export function onRestTapped(cb: () => void) {
  if (hasRestTimer()) bridge()!.nativeCallback!('RestTimer', 'addListener', { eventName: 'open' }, cb)
}

/** Browser version: show (or replace) the single rest-timer notification. */
export async function showRestNotification(title: string, body: string, alert: boolean) {
  if (isAndroidApp() || !notificationsOn()) return
  try {
    const reg = await navigator.serviceWorker.ready
    await reg.showNotification(title, {
      body,
      tag: 'rest-timer',
      icon: `${import.meta.env.BASE_URL}icon-192.png`,
      badge: `${import.meta.env.BASE_URL}icon-192.png`,
      silent: !alert,
      renotify: alert,
      vibrate: alert ? [300, 120, 300] : undefined,
    } as NotificationOptions)
  } catch { /* notifications unavailable */ }
}

export async function clearRestNotification() {
  if (isAndroidApp() || !webSupported()) return
  try {
    const reg = await navigator.serviceWorker.ready
    ;(await reg.getNotifications({ tag: 'rest-timer' })).forEach((x) => x.close())
  } catch { /* ignore */ }
}
