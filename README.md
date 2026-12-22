# Lift Log

A personal workout tracker that installs on your phone and PC, works offline, and syncs between them through a free Supabase project. No subscriptions, no ads, and it doesn't use Claude once it's built.

## Features

- **Workout logging, Hevy-style:** routines, empty workouts, sets with weight and reps, warm-up / drop / failure sets, "Previous" values from your last session, supersets, per-exercise rest timer with sound and vibration, notes, keep-screen-on.
- **Strength and cardio:** weight and reps, bodyweight reps (with optional added weight), timed holds, distance and time with pace.
- **Exercise library:** about 900 exercises from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain) with demo photos, step-by-step instructions, and a front and back body map of primary and secondary muscles. Add your own custom exercises.
- **Analysis:** personal records, estimated 1RM trend, heaviest weight, session volume, weekly workouts / volume / time, week streak, muscle heat map and sets per muscle, cardio distance and pace, body weight and measurements.
- **Your data:** stored on the device first (IndexedDB), JSON backup and import, CSV export for Excel.

## Tech

React + TypeScript + Vite, installable PWA (vite-plugin-pwa), Dexie (IndexedDB), Recharts, react-body-highlighter.

Sync lives behind one small interface, `src/sync/adapter.ts`. `src/sync/supabase.ts` implements it today. Moving to a self-hosted server later means writing one new adapter class; nothing else changes.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Set up sync (once)

1. Create a free account at https://supabase.com and a new project.
2. In the project, open **SQL Editor**, paste the contents of `supabase/schema.sql`, and click **Run**.
3. Optional: under **Authentication > Sign In / Providers > Email**, turn off "Confirm email" so you can sign in straight away.
4. Open **Project Settings > API** and copy the **Project URL** and the **anon public** key.
5. In the app, go to **Settings > Sync between devices**, paste both, click **Connect**, then **Create account** (first device) or **Sign in** (other devices).

Instead of pasting them on each device, you can add them as repository secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY`; the deploy workflow builds them into the app. The anon key is designed to be public; Row Level Security in `schema.sql` keeps every user's data private.

### Keep the free project awake

Supabase pauses a free project when its database sees too little activity for a week. The **Keep Supabase awake** workflow prevents that by sending a few requests a day. Add two repository secrets for it: `KEEPALIVE_SUPABASE_URL` (the Project URL) and `KEEPALIVE_SUPABASE_KEY` (the anon or publishable key, never a secret or service_role key). These are only used by the workflow and are not built into the app. The run fails, and GitHub reports it, if the database can't be reached.

## Host it for free (GitHub Pages)

1. Push this repo to GitHub.
2. In the repo, go to **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` builds and publishes the app at https://mrh808.github.io/Personal-Fitness/ (the path is case-sensitive).

## Install it

- **Android (Chrome):** open the app's address, tap the menu (⋮), then **Install app** / **Add to Home screen**.
- **Windows (Chrome or Edge):** open the address and click the install icon at the right of the address bar.

Once installed it opens like a normal app and works without internet; changes sync when you're back online.
