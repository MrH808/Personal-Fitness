import { isResting } from './restTimer'

/**
 * Picks up new versions by itself. Phones keep the app in memory for days, so opening it often just
 * brings back the old page: look for an update each time it comes to the front, and reload once the
 * new version is downloaded, at a moment when that doesn't interrupt anything.
 */
export function watchForUpdates() {
  if (!('serviceWorker' in navigator)) return
  let ready = false
  let touched = false // since the app last came to the front
  let hadController = !!navigator.serviceWorker.controller

  const reloadIfQuiet = () => {
    // a routine, a past workout or an open dialog may hold edits that aren't saved yet
    const editing = /^#\/(routines|history)\/./.test(location.hash) || !!document.querySelector('.modal-bg')
    if (ready && !editing && !isResting() && (document.visibilityState === 'hidden' || !touched)) location.reload()
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // the very first install takes control too, but the page is already current then
    if (hadController) ready = true
    hadController = true
    reloadIfQuiet()
  })
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touched = true }, { capture: true, passive: true })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      touched = false
      navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => { /* offline */ })
    }
    reloadIfQuiet()
  })
}

/** For Settings: which web version is running, and which Android app it runs in. */
declare const __BUILD__: string
export const BUILD = __BUILD__
export async function androidAppVersion(): Promise<string | null> {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; nativePromise?: (p: string, m: string, o: object) => Promise<{ version?: string }> } }).Capacitor
  if (!cap?.isNativePlatform?.() || !cap.nativePromise) return null
  return cap.nativePromise('App', 'getInfo', {}).then((i) => i.version ?? null, () => null)
}
