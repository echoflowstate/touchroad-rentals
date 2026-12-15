# Common brief: read this first, every agent

You are one of seven agents building **Touch Road Rentals**, the real direct-booking site of one local
fleet of five cars in Destin, Florida. You own a set of files (your brief lists them). You read your
brief, this file, and the contract files named below. You do not read the whole repo.

## What the site is

A customer picks dates, sees the whole price, and sends a request. The owner gets an alert, confirms on
her phone, and the customer pays a deposit online. The owner sees it paid. The owners also rent these
cars elsewhere and no website can read that calendar, so the site never confirms a booking by itself:
every booking is a request the owner confirms, and the owner marks the days a car is taken.

## The bar

- Spectacular on the first build, and fast. Every screen is a designed moment. The best rental site this
  customer has ever opened on a phone. There is no second round for polish: ship it finished.
- Right. A beautiful page with a wrong total is a failure. Prices only ever come from
  `src/shared/pricing.ts` through `quoteTrip` in `src/shared/state.ts`.
- Premium and authentic, never AI slop. Do not design or model objects: no cars, trees, buildings, keys,
  figures, icons of cars. 3D means surface, light and material. Wherever a car appears it is that car's
  real photo (from `src/media/manifest.ts`). If a car has no usable photo, a calm panel with its name in
  type. Never a drawing.
- Designed to guide. One path: dates, car, price, request. The eye always knows the next step.
- Do better than directed, inside the facts and the laws.

## The idea: your touch is the headlights

The site is one coast road at dusk. Black asphalt, a worn white line, white sand blown across the
shoulder, the last orange light low in a deep blue sky. The visitor's touch is the headlight beam. Where
the beam falls, road paint and reflectors flash back, and so do the signs. Signs are how a road guides a
driver; here they guide the customer: where to go, what it costs, where the deal is.

**The light contract.** `src/world/beam.ts` writes on `<html>`: `--beam-x`, `--beam-y` (viewport px) and
`--beam-s` (0..1). `src/system/light.ts` (SYSTEM) gives lit elements their local `--lx`, `--ly` (px
inside the element) and `--ls` (strength by distance). Signs, plates, silver type and focus rings read
them, so the page and the road share one light.

## Rhythm, colour, type (tokens in `tailwind.config.js`, names are a contract)

- Dark road sections (`bg-asphalt`) and light sand sections (`bg-sand`) alternate. The world and the
  big moments sit on asphalt; photos and reading sit on sand. Header and footer are pure `bg-black`.
- On dark, text is `text-line` or `text-silver`. `blue` (#0506DC, the logo blue) is the one action
  colour and is a FILL on dark, never small text on black: links and focus on dark use `blue-tint`.
  On sand, `text-blue` is fine.
- `sign-green` guide signs. `sign-yellow` for DEAL only. `sunset` for small accents only.
- Type: `font-display` = Overpass (signs, numbers, headlines; use `tabular-nums` for money),
  `font-sans` = Inter (body, forms). Plain hyphens only.
- AA contrast everywhere (ratios are in tailwind.config.js). Visible focus on every interactive element.

## Feel

Fast and physical. UI answers in 150 to 300 ms (`duration-150..300`, `ease-metal`). No scroll-jacking.
Odometer digits for money (`src/system/Odometer.tsx`). Plates settle like metal, not jelly: no bounce,
no overshoot. Cards lean toward the pointer on desktop only (`FINE_POINTER` in `src/system/motion.ts`).
Everything has a still state for reduced motion (`useReducedMotion`). Taps answer within 100 ms.

Phones: no `backdrop-filter`/blur filters or masks on large areas, no 3D transforms at rest, one WebGL
context for the whole site (WORLD owns it).

## Laws (all agents)

1. **Facts come only from** `src/site.config.ts`, `src/data/fleet.ts`, `src/data/reviews.ts`. Never type
   a phone number, email, price, count, place, add-on, rule or review inline. Counts and prices are
   derived (e.g. `FLEET.length`). Approved copy is in `siteConfig.copy`; use it as written (tighten only
   if you must, never add a claim). Fill templates with `fill()` from site.config.
2. **Never on the site:** owner names, hours, years in business, trip counts, awards, age rules, mileage
   rules, delivery, response times, any phone or email not in site.config, any fee or rule not in the
   data, the name of any other rental platform, long dashes (use a plain hyphen `-`).
3. **Words the audit bans, everywhere, including code, comments, identifiers, test names and
   docs-in-src:** the stems `insur*`, `coverage`, `covered` (so also *recovered*, *discovered*,
   *uncovered*), `protect*` (so no TypeScript `protected` keyword), `verify`, `verified`,
   `verification`, `background check`, `guarantee*`, `vetted`, `screened`, `trusted`, `certified`,
   `licensed`, `peace of mind`, `marketplace`, `peer-to-peer`, `sample listing`, `commission`,
   `convertible`, `golf cart`, `priceline` (case-insensitive; so not even an identifier like
   `priceLine`). Say *check*, *confirm*, *sign*, *match* instead. Run `bash scripts/audit.sh` before you
   finish.
4. Reviews are never edited, trimmed or tidied. Show name, date and words. No stars per review.
5. Reduced motion, keyboard, visible focus, AA contrast. Every control has an accessible name.
6. Speed budget: first-load JS at most 200 KB gzipped (the lazy 3D chunk at most 250 KB gz, the owner
   chunk separate). Card photo on a phone at most 60 KB, gallery photo at most 200 KB, width and height
   always set so nothing shifts.
7. Customer details (name, mobile, email, note) never go in logs, console output, analytics, push
   messages, screenshots or the repo.

## Contracts (read the ones your brief names; do not edit files you do not own)

| File | What it is | Owner |
| --- | --- | --- |
| `src/site.config.ts` | business facts, approved copy, preview switch, `fill()` | lead (read only) |
| `src/data/fleet.ts` | five cars, add-ons, rules of the road, `defaultCarSettings` | lead (read only) |
| `src/data/reviews.ts` | forty reviews, `reviewsFor`, `reviewDateLabel` | lead (read only) |
| `src/shared/types.ts` | every shared type; money in cents, dates `YYYY-MM-DD` | lead (read only) |
| `src/shared/api.ts` | API table, bodies, error codes and statuses | lead (read only) |
| `src/shared/dates.ts` `pricing.ts` `availability.ts` `rules.ts` `format.ts` `messages.ts` `validate.ts` `state.ts` `alert.ts` (+ new `deals.ts`) | pure rules, shared by browser and server | ENGINE-RULES |
| `src/server/**`, `netlify/functions/**` | the API | ENGINE-API |
| `src/world/**`, `scripts/poster.mjs` | the WebGL road, the beam, the poster | WORLD |
| `tailwind.config.js`, `src/index.css`, `src/system/**`, `src/pages/{HowItWorks,Contact,Privacy,NotFound}.tsx`, `public/` icons, og, site.webmanifest, `scripts/brand.mjs` | tokens, signs, shell, motion, info pages | SYSTEM |
| `src/pages/{Home,CarPage}.tsx`, `src/shop/**`, `src/media/**`, `scripts/media.mjs` | home, fleet, car page, gallery, price calendar, reviews, photos | SHOP |
| `src/booking/**`, `src/client/api.ts`, `src/pages/Trips.tsx` | request sheet, Trips, public API client, email alert post | BOOKING |
| `src/owner/**`, `public/owner-sw.js`, `public/owner.webmanifest`, `public/owner-icon-*.png` | owner app, push on the phone | OWNER |
| `src/App.tsx`, `src/main.tsx`, `src/state/**`, `src/client/http.ts`, `index.html`, `netlify.toml`, `vite.config.ts`, tsconfigs, `src/test/claims.test.ts`, `scripts/audit.sh`, `scripts/shots.mjs` | integration | lead |

If you need a change in a file you do not own, do not make it: write it under "Requests to the lead" in
your final report, and work around it in your own files meanwhile.

Shared state you will use:
- `useLive()` from `src/state/live.tsx`: `{ state: PublicState, status, refresh }`. Paints from the
  bundle defaults first; live state lands on top.
- `useTrip()` from `src/state/trip.tsx`: `{ start, end, spot, addOns, hasDates, setDates, setSpot,
  toggleAddOn, clearDates }` for the trip being planned.
- `quoteTrip(state, carId, start, end, addOns)` from `src/shared/state.ts` → `{ quote, problem }`.
- `apiFetch` and `ApiError` from `src/client/http.ts`.

## Working rules

- Work only in your files. Create new files only under your own directories.
- **Do not** run `npm install`, change `package.json`, run `git` commands that change anything (no
  add, commit, checkout, stash), or delete files you do not own. Everything you need is installed:
  react 18, react-router 6, tailwind 3, three 0.187 + @types/three, @netlify/blobs, @netlify/functions,
  web-push, sharp, playwright (Chromium is preinstalled: `chromium.launch()` needs no options),
  vitest + testing-library, eslint 9.
- Several agents run at once in this one working tree. Do not run `npm run build` into `dist/`. To
  check a production build, use `npx vite build --outDir /tmp/tr-<you>-dist`. To look at your work,
  run your own dev server on your own port (`npx vite --port <port> --strictPort`) and take
  screenshots with Playwright into `/tmp/tr-<you>/` (not into the repo). Ports: WORLD 5201,
  SYSTEM 5202, SHOP 5203, BOOKING 5204, OWNER 5205. Stop your servers when done.
- Other agents are editing their files while you work. If `tsc` shows errors only in files you do not
  own, ignore them. Your files must be clean:
  `npx tsc -p tsconfig.app.json --noEmit` (and `tsconfig.functions.json` for server code),
  `npx eslint <your paths> --max-warnings=0`, `npx vitest run <your test paths>`, `bash scripts/audit.sh`.
- Tests prove each rule in both directions where your brief asks. Test names and bodies obey the word
  ban too.
- No dead code, no commented-out code, no TODO placeholders left behind. Delete what you replace.
- Finish with a short report: what you built (files), what you tested and the results, any numbers
  (bundle sizes, frame times, image sizes), what you could not do, and "Requests to the lead".
