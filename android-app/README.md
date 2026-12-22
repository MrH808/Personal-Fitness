# Lift Log for Android

A small Capacitor app that opens the live web app (https://mrh808.github.io/Personal-Fitness/)
in its own window, so changes to the web app show up without reinstalling.

`java/` adds a small plugin for the rest timer: a notification that counts down with -15 s, +15 s
and Skip buttons, then a "Rest is over" pop-up with sound. Both work with the app in the background.
`test/rest-timer.mjs` checks this on an emulator after every build.

The APK is built by `.github/workflows/android.yml` (run it from the Actions tab) and
published as a GitHub Release.

Signing: if the repository secrets `ANDROID_KEYSTORE_B64` and `ANDROID_KEYSTORE_PASSWORD`
(alias `liftlog`) are set, builds are signed with that key and install over each other.
Without them each build gets a new key, so installing a newer APK means uninstalling the old
one first (your workouts come back from sync).
