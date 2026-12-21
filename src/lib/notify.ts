const KEY = 'liftlog-rest-notifications'

// ---- Android app (Capacitor): native notifications that fire even while the app is asleep ----
interface LocalNotificationsPlugin {
  requestPermissions(): Promise<{ display: string }>
  schedule(o: { notifications: object[] }): Promise<unknown>
  cancel(o: { notifications: { id: number }[] }): Promise<void>
}
type Cap = { isNativePlatform?: () => boolean; registerPlugin?: (name: string) => unknown }
let nativePlugin: LocalNotificationsPlugin | null | undefined
function native(): LocalNotificationsPlugin | null {
  if (nativePlugin !== undefined) return nativePlugin
  const cap = (window as unknown as { Capacitor?: Cap }).Capacitor
  nativePlugin = cap?.isNativePlatform?.() && cap.registerPlugin ? (cap.registerPlugin('LocalNotifications') as LocalNotificationsPlugin) : null
  return nativePlugin
}
export const isAndroidApp = () => native() !== null
const REST_OVER_ID = 1
const RESTING_ID = 2

const webSupported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator
export const notificationsSupported = () => isAndroidApp() || webSupported()
export const notificationsOn = () =>
  localStorage.getItem(KEY) === '1' && (isAndroidApp() || (webSupported() && Notification.permission === 'granted'))

export async function enableNotifications(on: boolean): Promise<boolean> {
  if (!on) {
    localStorage.removeItem(KEY)
    return false
  }
  const n = native()
  if (n) {
    try {
      const perm = await n.requestPermissions()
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

/**
 * Android app only: book the "Rest is over" notification for the moment rest ends (null cancels it).
 * Android delivers it on time even if the app is in the background or the screen is off.
 */
let queue: Promise<void> = Promise.resolve()
export function scheduleRestEnd(endsAt: number | null) {
  const n = native()
  if (!n) return
  // run one after another so a quick -15/+15 can't leave an older time booked
  queue = queue.then(() => bookRestEnd(n, endsAt))
}
async function bookRestEnd(n: LocalNotificationsPlugin, endsAt: number | null) {
  try {
    await n.cancel({ notifications: [{ id: REST_OVER_ID }] })
    if (!endsAt || !notificationsOn() || endsAt <= Date.now()) return
    await n.schedule({
      notifications: [{ id: REST_OVER_ID, title: 'Rest is over', body: 'Time for your next set 💪', schedule: { at: new Date(endsAt), allowWhileIdle: true } }],
    })
  } catch { /* ignore */ }
}

/** Show (or replace) the single rest-timer notification. */
export async function showRestNotification(title: string, body: string, alert: boolean) {
  if (!notificationsOn()) return
  const n = native()
  if (n) {
    // the alert is already booked by scheduleRestEnd; only the quiet "Resting…" one is shown here
    if (!alert) {
      try { await n.schedule({ notifications: [{ id: RESTING_ID, title, body, silent: true }] }) } catch { /* ignore */ }
    }
    return
  }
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
  const n = native()
  if (n) {
    try { await n.cancel({ notifications: [{ id: RESTING_ID }] }) } catch { /* ignore */ }
    return
  }
  if (!webSupported()) return
  try {
    const reg = await navigator.serviceWorker.ready
    ;(await reg.getNotifications({ tag: 'rest-timer' })).forEach((x) => x.close())
  } catch { /* ignore */ }
}
