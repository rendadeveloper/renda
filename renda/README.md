# Renda

A habit tracker that bends with your energy. Pick a routine for the day (High, Normal,
Low, or your own), and each habit can look different in each one, without ever being
counted twice.

Plain HTML, CSS and JavaScript. No frameworks, no build tools, nothing to install.

## Run it
1. Open this folder in VS Code.
2. Right-click `index.html` and choose **Open with Live Server** (the free "Live Server"
   extension). You can also just double-click `index.html`; everything works that way
   except Google sign-in.

Your data is saved in your browser. Use **Settings → Download a backup** now and then.

## What's where
```
index.html            the page; loads every script in the right order
css/
  themes.css          ALL colours (Blush and Mono). Edit or add themes here
  base.css            page layout, navigation (bottom bar on phones, sidebar on desktop)
  components.css      buttons, forms, cards, dialogs, the Home screen
  screens.css         Routines, Statistics, Settings, Welcome screens
js/
  config.js           the only file to edit to switch on cloud sync (optional)
  app.js              start-up
  core/               the rules, with no screens in them
    dates.js            all date handling (days are "YYYY-MM-DD" in your local time)
    scheduling.js       THE place that decides whether a habit is due on a date
    versions.js         which version of a habit belongs to which routine
    scoring.js          points rules (3 points, +1 for a higher-intensity version)
    router.js, theme.js, renda.js, ids.js
  storage/            saving: storage.js is the door, localAdapter.js writes to the browser
  features/           habits, routines, completions, statistics, check-in, reminders, cloud sync, merge
  ui/                 the screens and forms
tests/tests.html      open in a browser: every line should be green
supabase/schema.sql   database setup for optional sync
SETUP-SUPABASE.md     step-by-step guide for optional sync
DEPLOY.md             Git, GitHub and free hosting
```

## How it fits together
- Every file adds itself to one shared object called `Renda` (for example `Renda.dates`).
  That's why `index.html` loads the files in a fixed order, and why no build step is needed.
- **One underlying habit, many versions.** Completion, points and statistics always belong
  to the habit. A version is just how the habit looks in a particular routine.
- **One completion per habit per day**, however you switch routines.
- **History is never rewritten.** Editing a schedule, changing routines, pausing, archiving
  or deleting only affects days from today onward.
- Screens never ask "is this habit due?" themselves. They all call `scheduling.js`, so
  Home and Statistics always agree.

## Things you might want to change
| I want to... | Edit |
|---|---|
| Change colours or add a theme | `css/themes.css`, then the list in `js/core/theme.js` |
| Change the points | `js/core/scoring.js` (the two numbers at the top) |
| Change the default routines or categories | `js/storage/seed.js` (affects new users and "Erase all data") |
| Change how many days before insights appear | `MIN_DAYS` in `js/ui/statsScreen.js` |

## Checking nothing broke
Open `tests/tests.html` in the browser. It runs the scheduling, points, routine-switching,
statistics and saving rules against a temporary store, so it never touches your real data.

## Good to know
- Reminders and notifications only appear while Renda is open in a browser tab.
- Weeks start on Monday.
- A habit with a "times per week" goal is offered every day until the goal is met, and
  counts in the daily percentage only on the days it's completed. A day without it is
  never treated as missed.
- Optional accounts and sync: see `SETUP-SUPABASE.md`. Putting Renda online: see `DEPLOY.md`.
- Statistics look back about six months, with 8-week and 6-month bars per habit and a
  this-month-versus-last-month trend per category.
