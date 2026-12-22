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
const [device] = await _android.devices()
const page = await (await device.webView({ pkg: PKG }, { timeout: 60000 })).page()
page.setDefaultTimeout(30000)
page.on('console', (m) => ['warning', 'error'].includes(m.type()) && console.log('page:', m.text()))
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
sh('uiautomator dump /sdcard/ui.xml')
const xml = sh('cat /sdcard/ui.xml')
const b = xml.match(/text=.\+15 s.[^>]*?bounds=.\[(\d+),(\d+)\]\[(\d+),(\d+)\]/)
check('countdown has a +15 s button', !!b)
if (b) {
  sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`)
  await wait(1500)
  const after = secs(await left())
  check('+15 s on the notification moves the timer in the app', after > before, `${before}s -> ${after}s`)
}
sh('cmd statusbar collapse')

// shorten the rest to a few seconds from inside the app, then let it end in the background
sh(`am start -n ${PKG}/.MainActivity`)
await wait(1500)
while (secs(await left()) > 25) { await page.getByText('-15', { exact: true }).click(); await wait(200) }
sh('input keyevent KEYCODE_HOME')
const rest = secs(await left())
await wait(rest * 1000 + 1200)
shot('4-popup')
const over = find('rest_over_loud')
check('"Rest is over" pops up with sound while in the background', !!over)
check('countdown is gone', !find('rest_running'))

// again with the app on screen: silent pop-up, because the app beeps itself
sh(`am start -n ${PKG}/.MainActivity`)
await wait(1500)
await page.getByText('+ Add set').first().click()
await page.locator('button.check').nth(1).click()
await wait(500)
check('starting a new rest clears the old message', !find('rest_over_loud'))
while (secs(await left()) > 20) { await page.getByText('-15', { exact: true }).click(); await wait(200) }
await wait(secs(await left()) * 1000 + 1200)
shot('5-popup-app-open')
check('pop-up also shows with the app open', !!find('rest_over_app_open'))
if (failed) console.log(posted().join('\n') || 'nothing posted', '\n', sh('logcat -d -s Capacitor:* Capacitor/Console:* AndroidRuntime:*').slice(-4000))
process.exit(failed ? 1 : 0)
