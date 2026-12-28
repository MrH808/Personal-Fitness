// Drives the debug build on an emulator: starts a rest in the live web app, then checks what Android shows.
import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { _android } from 'playwright-core'

const PKG = 'io.github.mrh808.liftlog'
const sh = (c) => execSync(`adb shell "${c}"`, { encoding: 'utf8' })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = (n) => writeFileSync(`${n}.png`, execSync('adb exec-out screencap -p', { maxBuffer: 5e7 }))
// each posted notification is one "NotificationRecord(... pkg=... channel=...)" line
const posted = () => sh('dumpsys notification --noredact').split('\n').filter((l) => l.includes('NotificationRecord(') && l.includes(`pkg=${PKG}`))
const find = (channel) => posted().find((l) => new RegExp(`channel=${channel}\\b`).test(l))
let failed = false
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!ok) failed = true }

execSync('adb install -r app-debug.apk', { stdio: 'inherit' })
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`)
sh(`am start -n ${PKG}/.MainActivity`)
let [device] = await _android.devices()
const attach = async () => {
  const p = await (await device.webView({ pkg: PKG }, { timeout: 60000 })).page()
  p.setDefaultTimeout(30000)
  return p
}
let page = await attach()
page.on('console', (m) => ['warning', 'error'].includes(m.type()) && console.log('page:', m.text()))
// the alarm chosen in Settings must reach the notification
const tab = (name) => page.getByRole('link', { name }).click()
await tab('Settings')
await page.getByText('Chime').click()
await tab('Workout')
await page.getByText('+ Start empty workout').click()
await page.getByText('+ Add exercise').click()
await page.fill('input[type=search]', 'crunch')
await page.locator('.ex-row').first().click()
await page.getByText(/^Add 1 exercise/).click()
await page.locator('table.sets input').first().fill('12')
const plugins = await page.evaluate(() => window.Capacitor.PluginHeaders.map((p) => p.name))
check('the app has the RestTimer plugin', plugins.includes('RestTimer'), plugins.join())

const left = () => page.evaluate(() => document.querySelector('.rest-bar')?.innerText.match(/\d+:\d\d/)?.[0] ?? null)
const secs = (t) => (t ? t.split(':').reduce((a, x) => a * 60 + +x, 0) : 0)

await page.locator('button.check').first().click()
await wait(2500)
check('countdown shows while resting', !!find('rest_running'))
shot('1-app-resting')

sh('input keyevent KEYCODE_HOME')
await wait(1500)
shot('2-home-screen')
sh('cmd statusbar expand-notifications')
await wait(2500)
shot('3-countdown')

// press the notification's own +15 button and see the app follow
const before = secs(await left())
// (by position on the Pixel 7 screen: uiautomator can't read a screen that keeps ticking)
sh('input tap 375 1047')
await wait(1500)
const after = secs(await left())
check('+15 s on the notification moves the timer in the app', after > before, `${before}s -> ${after}s`)
// tapping the countdown leads back to the workout, whatever page was open
// (by address: a page in the background can't be clicked)
await page.evaluate(() => { location.hash = '#/history' })
sh('input tap 390 939')
await wait(3000)
check('tapping the countdown opens the workout', page.url().endsWith('#/workout'), page.url())
shot('3b-after-tap')
sh('cmd statusbar collapse')

// shorten the rest to a few seconds from inside the app, then let it end in the background
sh(`am start -n ${PKG}/.MainActivity`)
await wait(1500)
while (secs(await left()) > 25) { await page.getByText('-15', { exact: true }).click(); await wait(200) }
sh('input keyevent KEYCODE_HOME')
const rest = secs(await left())
await wait(rest * 1000 + 1200)
shot('4-popup')
const over = find('rest_over_v2_chime')
check('"Rest is over" pops up with sound while in the background', !!over)
check('countdown is gone', !find('rest_running'))

// again with the app on screen: silent pop-up, because the app beeps itself
sh(`am start -n ${PKG}/.MainActivity`)
await wait(1500)
await page.getByText('+ Add set').first().click()
await page.locator('button.check').nth(1).click()
await wait(500)
check('starting a new rest clears the old message', !find('rest_over_v2_chime'))
while (secs(await left()) > 20) { await page.getByText('-15', { exact: true }).click(); await wait(200) }
await wait(secs(await left()) * 1000 + 1200)
shot('5-popup-app-open')
check('pop-up also shows with the app open', !!find('rest_over_app_open'))

// last: Android throws the app out of memory mid-rest; the pop-up must still come, and tapping it reopen the workout
await page.getByText('+ Add set').first().click()
await page.locator('button.check').nth(2).click()
await wait(500)
while (secs(await left()) > 20) { await page.getByText('-15', { exact: true }).click(); await wait(200) }
const last = secs(await left())
await tab('History')
sh('input keyevent KEYCODE_HOME')
await wait(1500)
sh(`am kill ${PKG}`)
await wait(1000)
check('app is out of memory', !sh(`pidof ${PKG} || true`).trim())
// a pop-up slides away after a few seconds, so act as soon as it's there
for (let i = 0; i < last * 2 + 20 && !find('rest_over_v2_chime'); i++) await wait(400)
await wait(700)
check('pop-up comes with the app closed', !!find('rest_over_v2_chime'))
sh('input tap 360 264')
await wait(6000)
shot('7-reopened')
;[device] = await _android.devices() // the old connection only knows the process that was closed
page = await attach()
await wait(2000)
check('tapping it reopens the workout', page.url().endsWith('#/workout'), page.url())
if (failed) console.log(posted().join('\n') || 'nothing posted', '\n', sh('logcat -d -s Capacitor:* Capacitor/Console:* AndroidRuntime:*').slice(-4000))
process.exit(failed ? 1 : 0)
