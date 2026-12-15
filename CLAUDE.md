# CLAUDE.md - Touch Road Rentals

The direct-booking site of Touch Road Rentals: five cars, based in Destin, Florida. A customer picks
dates, sees the whole price and sends a request; the owner confirms on her phone; the customer pays a
deposit online; the owner sees it paid. The owners also rent these cars elsewhere, so the site never
confirms a booking by itself: every booking is a request the owner confirms, and the owner marks the
days a car is taken.

Stack: Vite + React 18 + TypeScript + Tailwind 3 in the browser; one Netlify Function for `/api/*`;
Netlify Blobs for storage; Netlify Forms for the email alert; web push for phone alerts; Stripe payment
links for deposits. No other backend and no other accounts.

## The laws

1. **Facts come only from the fact sources below.** Never type a phone number, email, price, count,
   place, add-on, rule or review inline anywhere else. Counts and prices are derived.
2. **Reviews are never edited, trimmed or tidied.** Name, date and words. No stars per review.
3. **Never on the site:** owner names, hours, years in business, trip counts, awards, age rules,
   mileage rules, delivery, response times, the name of any other rental platform (not even inside
   review text or data), any phone or email not in `src/site.config.ts`, any fee or rule not in the
   data, the words the audit bans, long dashes. Plain hyphens only.
4. **Approved copy** lives in `siteConfig.copy`. Tighten if you must; add no new claim.
5. **Prices are computed in one place:** `src/shared/pricing.ts` (through `quoteTrip` in
   `src/shared/state.ts`). The browser and the function import the same module; the server re-quotes
   every request and refuses a total that does not match.
6. **Photos:** every car image is that car's real photo. Crop and resize only. No readable licence
   plate, no people, no house numbers, no third party's phone number. No drawn cars, ever.
7. **The logo** (`src/assets/logo.jpg`) is used as it is: straight resizes only, on pure black, with
   room around it. Exactly twice per page: header and footer.
8. **Accessibility:** works with reduced motion, by keyboard, with visible focus and AA contrast
   (ratios recorded in `tailwind.config.js`).
9. **Speed:** first-load JS at most 200 KB gzipped (the lazy 3D chunk at most 250 KB, the owner chunk
   separate). Card photo on a phone at most 60 KB, gallery photo at most 200 KB, sizes always set.
   Phones: no blur filters or masks on large areas, no 3D transforms at rest, one WebGL context.
10. **Privacy:** customer details live only in the requests store and the owners' alert email (the
    `booking-request` form). Never in logs, the repo, analytics, stills or push messages. No secrets in
    the repo.
11. **Gates:** `npm run build`, `npm test`, `npm run lint` and `bash scripts/audit.sh` all pass.

## Fact sources

| What | Where |
| --- | --- |
| Name, phones (in order), email, pick-up spots, areas (in order), payment methods, deposit links, approved copy, preview switch | `src/site.config.ts` |
| The five cars: facts, starting prices and deposits, features, one line, add-ons, refuel, ratings (fixed as of 15 Dec 2026), photo order | `src/data/fleet.ts` |
| Add-ons and rules of the road | `src/data/fleet.ts` (`ADD_ONS`, `ROAD_RULES`) |
| The forty reviews | `src/data/reviews.ts` (checked word for word against `docs/BUILD-BRIEFS/reviews-source.txt`) |
| Default discount rules and their names | `src/shared/rules.ts` |

Live values (the owner's prices, floors, deposits, pauses, taken days, discount numbers, hidden
reviews) are stored in Netlify Blobs and changed in the owner app at `/owner`. The bundle paints from
the defaults in the files above; live state from `GET /api/state` lands on top.

## How to change things

- **A price, a deposit, a floor, a pause, a taken day, a discount number, a hidden review:** in the owner
  app (`/owner`). No code change. Starting values for a new deploy context come from `src/data/fleet.ts`
  and `src/shared/rules.ts`.
- **A car's facts:** edit its entry in `src/data/fleet.ts` (and the data test in
  `src/test/data.test.ts`). New photos go in `src/assets/cars/<id>/`; list them in `photoOrder` (lead
  first), add any crop to `scripts/media.mjs`, then run `node scripts/media.mjs` and commit
  `public/media/cars/**` and `src/media/manifest.ts`.
- **A new car:** add its id to `CarId` in `src/shared/types.ts`, its entry in `FLEET`, its photos, and
  its reviews row (can be empty) in `src/data/reviews.ts`.
- **An area:** edit `AREAS` in `src/site.config.ts` (order matters) and the data test.
- **A review:** add it to `src/data/reviews.ts` exactly as written by the renter, and to
  `docs/BUILD-BRIEFS/reviews-source.txt`. Never edit an existing one. To stop showing one, hide it in the
  owner app.
- **A phone, the email, a spot, a payment link:** `src/site.config.ts` only. The claims test and the
  audit fail on any phone or email that is not there.
- **Copy:** `siteConfig.copy` only.

## Environment variables (set in Netlify, never in the repo)

- `OWNER_PASSCODE`: the owner sign-in passcode. Missing means sign-in is closed.
- `STRIPE_WEBHOOK_SECRET`: the Stripe webhook signing secret (`whsec_...`). Missing means the webhook
  answers 503 and deposits are marked paid by hand in the owner app.

Everything else is created on first use and kept in a private blob: the cookie signing secret and the
VAPID keys for web push. Blob store names carry the deploy context (`tr-production-*`,
`tr-deploy-preview-*`, `tr-dev-*`), so previews and local runs never touch production data.

## Commands

```bash
npm install
npm run dev          # Vite only (no /api): http://localhost:5173
npm test             # vitest: rules, API, UI, claims
npm run lint
npm run build        # type check (app, functions, config) + bundle
bash scripts/audit.sh
node scripts/media.mjs     # regenerate car photos and src/media/manifest.ts
node scripts/brand.mjs     # favicon, touch icons, og.png from the logo
node scripts/owner-icons.mjs   # the owner app's home-screen icons from the logo
node scripts/poster.mjs    # re-render the road posters from the live scene (name frames to render only
                     # those, e.g. road-m; frames and horizons in src/world/poster/frames.json)
node scripts/hero-check.mjs   # after npm run build: the home hero at 390x664, 390x844, 360x640 (ROAD
                     # band, nothing over it, fold, horizon, entrance timing) and md+ boxes against
                     # scripts/hero-check.baseline.json (recorded on main; --record rewrites it)
OWNER_PASSCODE=choose-one node scripts/shots.mjs   # proof stills into proof/390, proof/360, proof/1440
                     # (needs the site running under netlify dev with the same passcode; it wipes and
                     # refills the LOCAL store with test data, and refuses any host but localhost;
                     # PROOF_OUT=dir writes elsewhere, to copy back only some stills)
```

Running the whole site locally, functions and Blobs included:

```bash
OWNER_PASSCODE=choose-one netlify dev --offline     # http://localhost:8888
```

## The hero on phones (the windshield)

Below md the hero is three bands: SKY (headline, price promise), ROAD (a clear band: no text, control or
image over it; 110 to 300 px, the room left on the first screen in svh), DASH (the compact trip sign in
the thumb zone, the cars, then the hero line). The sizes are in `src/shop/shop.css`. RoadStage measures
the band on resize and puts the horizon a quarter of the way down it, in the live scene, the phone poster
(`road-m`) and the light's rest; the light sweeps the band once per visit. The scrim is at most 0.12 over
the band; the words' AA ratios on the sky are in `tailwind.config.js`. From md up nothing changes:
`node scripts/hero-check.mjs` checks all of it, including the entrance (headline by 500 ms, trip sign by
900 ms, cars by 1200 ms after hero mount).

## Map

```
src/site.config.ts       facts and approved copy, preview switch
src/data/                the five cars, add-ons, rules of the road, the forty reviews
src/shared/              pure rules shared by browser and function: dates, pricing, availability,
                         deals, validation, messages, API table, types
src/server/              the API: router, Blobs stores, owner sign-in, requests, Stripe webhook, push
netlify/functions/api.mts  the one function at /api/*
src/world/               the WebGL road (lazy), the beam (light contract), the poster
src/client/ src/state/   browser API calls; live state and the picked trip
src/system/              tokens in use: signs, plates, shell, sheet, odometer, shared sections, reveal
src/shop/ src/pages/     home, fleet, car page, gallery, price calendar, reviews, info pages
src/booking/             request sheet, sent and failed states, Trips, email alert post
src/owner/               the owner app at /owner (lazy), push on the phone; public/owner-sw.js
scripts/                 audit, media, brand, owner-icons, poster, shots, hero-check
proof/390 proof/360 proof/1440   the proof stills (test data only)
docs/BUILD-BRIEFS/       the build briefs and the reviews source text
```

## Going live

1. Set `siteConfig.preview = false` in `src/site.config.ts` and remove the `X-Robots-Tag` block in
   `netlify.toml` (a test fails if the two disagree). robots.txt is already open.
2. Connect the owners' own domain in Netlify.
3. Set `OWNER_PASSCODE` and `STRIPE_WEBHOOK_SECRET` in Netlify (production context).
4. Payment links: make sure `DEPOSIT_LINKS` in `src/site.config.ts` are the owners' own Stripe payment
   links for $100 and $150; in Stripe, set each link's after-payment redirect to
   `https://<their domain>/trips?deposit=done`, and add a webhook endpoint
   `https://<their domain>/api/stripe/webhook` for `checkout.session.completed`.
5. The owner has said yes to showing these reviews (and to the ratings as of 15 Dec 2026).
6. In Netlify, turn on form notifications for the `booking-request` form to
   touchroadrentals@gmail.com (Forms are detected from the hidden form in `index.html`).
7. On the owner's phone: open `/owner`, Add to Home Screen, open it from the home screen, sign in, turn
   on alerts, send a test.

## Open questions for the owner

- What the deposit is for, and whether it is returned (and when).
- Phone order: which number is first.
- The Palm Street address (the site only says "We send the exact address when we confirm your trip").
- Delivery: offered or not (the site says nothing about delivery today).
- Rental terms and age rules (none are on the site).
- Daylight photos for the Mustang, the 2024 Explorer and the Mirage.
- SMS alerts in addition to email and web push.
- Collecting their own new reviews from direct renters.
