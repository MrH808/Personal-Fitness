# Lift Log for Android

A small Capacitor app that opens the live web app (https://mrh808.github.io/Personal-Fitness/)
in its own window, so changes to the web app show up without reinstalling. It adds native
"rest is over" notifications that fire even when the app is in the background.

The APK is built by `.github/workflows/android.yml` (run it from the Actions tab) and
published as a GitHub Release.

Signing: if the repository secrets `ANDROID_KEYSTORE_B64` and `ANDROID_KEYSTORE_PASSWORD`
(alias `liftlog`) are set, builds are signed with that key and install over each other.
Without them each build gets a new key, so installing a newer APK means uninstalling the old
one first (your workouts come back from sync).
