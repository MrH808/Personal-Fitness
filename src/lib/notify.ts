const KEY = 'liftlog-rest-notifications'

export const notificationsSupported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator
export const notificationsOn = () => notificationsSupported() && localStorage.getItem(KEY) === '1' && Notification.permission === 'granted'

export async function enableNotifications(on: boolean): Promise<boolean> {
  if (!on) {
    localStorage.removeItem(KEY)
    return false
  }
  if (!notificationsSupported()) return false
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') return false
  localStorage.setItem(KEY, '1')
  return true
}

/** Show (or replace) the single rest-timer notification. */
export async function showRestNotification(title: string, body: string, alert: boolean) {
  if (!notificationsOn()) return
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
  if (!notificationsSupported()) return
  try {
    const reg = await navigator.serviceWorker.ready
    ;(await reg.getNotifications({ tag: 'rest-timer' })).forEach((n) => n.close())
  } catch { /* ignore */ }
}
