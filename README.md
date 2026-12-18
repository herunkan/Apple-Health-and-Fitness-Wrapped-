# Apple Watch Year Wrap

A Spotify Wrapped / Strava Year in Sport style year in review for Apple Watch users.
Drop in your Apple Health `export.zip` and get your year: workouts, rings, steps,
VO2 max, sleep and weight, compared with last year and with public norms.

**Private by design:** the file is read inside your browser. Nothing is uploaded,
and there is no server.

> Status: v1 features are in: parser, stats screen, story, poster, PNG export
> a sample-data demo, and fastest 1 km / 5 km from GPX routes. Live at
> https://herunkan.github.io/Apple-Health-and-Fitness-Wrapped-/

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/herunkan/Apple-Health-and-Fitness-Wrapped-.git
cd Apple-Health-and-Fitness-Wrapped-
npm install      # downloads the libraries listed in package.json
npm run dev      # starts the site at http://localhost:5173
```

Then drop your `export.zip` on the page, or press **Try with sample data**. To get it: Health app on iPhone, tap your
picture, **Export All Health Data**.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the site locally and reloads when you edit code |
| `npm test` | Runs the unit tests |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Builds the static site into `dist/` |
| `npm run parse -- export.zip 2026` | Runs the same parser from the terminal and prints that year's numbers |

## How it works

A Health export is often about 1 GB of XML, too much to load at once. So the app
streams it once, keeps only small daily totals, and computes the year from those.

```
export.zip
  │  src/parser/parseInWorker.ts   start a Web Worker (a background thread) so the page stays smooth
  ▼
src/parser/parseExport.ts          unzip in chunks (fflate), find export.xml, decode to text
  ▼
src/parser/xmlScanner.ts           pull out one tag at a time, never the whole document
  ▼
src/parser/aggregator.ts           keep only what we need, as daily rows (see "Data rules")
  ▼
HealthModel (src/parser/types.ts)  a few thousand rows of plain JSON
  ▼
src/metrics/summary.ts             pure functions: the numbers for one year
  ▼
src/metrics/persona.ts             up to 3 personas (rules + strength scores)
  ▼
src/components/*                   React UI: stats grid and the story player
```

### The story

`src/components/story/` holds the full-screen, tap-through 9:16 story. `cards.tsx`
builds the chapters from the spec plus a "You vs last year" card, and skips any
card without enough data.

- **Turning point:** compares each month's average with the month before
  (exercise minutes a day, workouts a week, distance a week, steps a day,
  sleep a night) and shows the biggest change of 60% or more. Months need 20+
  tracked days, and growth from a tiny base doesn't count.
- **Personas:** every persona the year qualifies for, strongest first, up to 3.
Tap right or press → for next, tap left or ← for back, hold or Space to pause,
Esc to close. With "reduce motion" turned on, cards don't animate or advance
on their own.

On a 2.1 million record (990 MB) export this takes about 12 seconds in Chrome.

### Sharing

- **Story cards** save as 1080 x 1920 PNGs (the download button on each card).
  On a phone this opens the share sheet.
- **Poster:** one 1080 x 1920 page with the whole year (hero stats, heatmap,
  sport mix by month, VO2 max / sleep / steps, records, personas).
- **Weight** is shown by default. One "Show my weight" switch (on the results
  page and the poster) hides it from the stats, the story and the poster.
- Images are made in the browser with `html-to-image` (`src/export/`). Nothing
  is uploaded.

### Sample data

`src/demo/generateDemo.ts` makes two made-up years from a fixed seed (a morning
runner who adds strength training in April). No real person's data is in the repo.

### Data rules

- **Dates** use the time zone each sample was recorded in, not your browser's.
- **Steps** from iPhone and Watch are de-duplicated: for each hour we keep the
  device with more steps.
- **Nested records:** Apple repeats records inside `<Workout>` at the top level,
  so nested copies are skipped.
- **Sleep** is grouped into sessions, each night belongs to the morning you woke
  up, and Watch nights with stages beat iPhone "In bed" estimates.
- **Tracked days** are days a watch was worn (some Stand or Exercise data).
- **Last year** comparisons show only when the year before has 60+ tracked days.
  When the two years cover very different spans (for example the watch arrived
  in September), totals are compared at the same daily pace.
- **Thin data:** a card is hidden instead of shown empty (for example fewer than 3
  VO2 max readings or 14 nights of sleep).

### Public norms

- VO2 max: FRIEND registry percentiles (Kaminsky et al., Mayo Clin Proc 2015)
- Sleep: 7-hour adult guideline, CDC NCHS Data Brief 559
- Steps: 7,000 a day (Ding et al., Lancet Public Health 2025)

## Tech

React + TypeScript + Vite. TypeScript is JavaScript with types, which catch
mistakes before the code runs. Vite runs the dev server and builds the static site.
Tests use Vitest.

Not medical advice.
