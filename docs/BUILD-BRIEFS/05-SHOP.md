# SHOP brief

Read `00-COMMON.md` first. You own the storefront: the home page, the fleet, the car page with its
gallery, price calendar and price box, the reviews, and the photo pipeline. This is where the customer
decides. One path: dates, car, price, request. The eye always knows the next step.

## You own

- `src/pages/Home.tsx`, `src/pages/CarPage.tsx` (replace the placeholders; default exports stay)
- `src/shop/**` (all storefront components and their tests `src/shop/*.test.tsx`)
- `scripts/media.mjs` and its outputs: `public/media/cars/**` and the generated `src/media/manifest.ts`
  (keep `src/media/types.ts`'s `CarPhoto`/`CarMedia` contract; you may add fields)
- Read: `src/shared/*` (`quoteTrip`, `RANGE_PROBLEM_TEXT`, `deals.ts` from ENGINE-RULES: `dealDays`,
  `isDealQuote`, `hasUpcomingDeal`; if deals.ts is not there yet, build against those signatures and
  check back), `src/state/live.tsx`, `src/state/trip.tsx`, `src/system/*` (signs, Button, Sheet,
  Odometer, sections: `Steps`, `PickupSpots`, `AreaExits`, `ContactBand`, `PayingNote`), `src/world/RoadStage.tsx`,
  `src/booking/RequestSheet.tsx` (props contract), `src/data/*`, `src/site.config.ts`.
- The old site had an accessible range picker you may adapt:
  `git show 835c5d9:src/components/DateRangeField.tsx` and `git show 835c5d9:src/lib/calendar.ts`
  (read-only via git show; do not restore old files).

## Photos (`scripts/media.mjs`, sharp)

Originals are in `src/assets/cars/<id>/`. They are AVIF inside a `.jpg` name: read them by content
(sharp does). Never edit them. Write AVIF and WebP at the widths you need, never wider than the source,
metadata stripped, into `public/media/cars/<id>/<photo>-<kind>-<w>.<hash8>.<ext>` (content hash in the
name: the lead serves `/media/*` as immutable), and generate a typed `src/media/manifest.ts`
(`export const CAR_MEDIA: CarMedia`) in `photoOrder` order (from `src/data/fleet.ts`), lead first.
Commit-ready outputs (the lead commits).

- Crop and resize only. No grading, sharpening, background removal or upscaling. A UI scrim over a photo
  is fine.
- No readable licence plate, no people, no house numbers, no third party's phone number in anything shown.
- Every card uses one aspect ratio, 5:3 (the originals are 1080x648 or 1242x745, already 5:3), with the
  whole car in frame. Gallery slides may show a different crop letterboxed on black.
- explorer-2024: lead 2c. 3c: crop away the top-left (a house number "21" sits near x 185, y 62 of the
  1242x745 original). 1c is 480 px wide: left out (fleet.ts lists only 2c, 3c).
- explorer-2025: lead 4d, then 8d, 3d, 1d, 5d, 6d, 7d, and 2d cropped at the right edge (a readable
  rear plate starts near x 1035 of 1080).
- mustang-2021: lead 3g, then 1g, 2g, 4g. All night shots; show them as they are.
- mirage-2023: lead 2f, then 1f. 3f is left out (a plate and a phone number).
- gladiator-2023: lead 1e, then 6e, 2e, 3e, 4e, 5e. 7e only cropped above the bumper so the plate and
  the dealer plate frame are gone.
- Look at every output you crop (render a contact sheet into `/tmp/tr-shop/`) and confirm no plate number,
  house number, person or phone number is readable. Report the final list.
- Sizes: `card` at 400/640/960 (a phone card at most 60 KB), `full` at up to the source width (at most
  200 KB each), `thumb` at 160/320. AVIF quality ~50, WebP ~72. Report the largest file per kind.
- Alt text: factual, from the data: `2024 Ford Explorer ST-Line, front three-quarter view` etc.
- If a car had no usable photo the UI shows a calm panel with its name in type (build that fallback).

## Home (`/`)

1. **Hero** (on asphalt, the world behind): `RoadStage` fills the hero behind the content. Then the
   headline (`copy.headline`, the biggest type on the site), the price promise (`copy.pricePromise`,
   silver), the hero line (`copy.hero` with `{count}` = cars currently offered, derived), and the
   **trip sign**: a large green guide sign that holds Pick-up (the two spots, segmented), Dates (one field
   that opens a range calendar: a sheet on phones, a popover on desktop; today or later, at most 90 days)
   and a blue "Show cars" button that takes them to the fleet (`#cars`) with totals. Dates first is the
   whole idea of the page. The five cars sit inside the first phone screen (390x844) as a row of small
   real photos (thumbs, with the day price or the total for the chosen dates on a tiny plate), each a
   link to its car page. The hero stays short: everything above fits one phone screen; on desktop the
   headline and trip sign sit left, the road breathes on the right.
2. **The fleet** (`id="cars"`, on sand): guide sign "Cars" heading; chips: the classes the fleet has
   (`FLEET_CLASSES`), "Seats 6+", "Deals" (toggle, `aria-pressed`). Five large cards: real lead photo
   (5:3), title, class, small fact plates (SEATS, BAGS, MPG), the one line, and the day price on a white
   `PricePlate`. Once dates are chosen, every card shows the total for those dates (`quoteTrip`), the old
   total crossed out when a discount applies, and the discount name and reason; a `DealDiamond` only on a
   real deal (`isDealQuote`); a car taken on those dates says so plainly (`RANGE_PROBLEM_TEXT`) and moves
   down. Sorted by total (without dates: by day price). Paused cars are not offered (not shown). Cards
   lean toward the pointer on desktop only (max ~3 degrees, flat at rest). Card → `/car/:id`.
3. **The promise** (on asphalt): `copy.pricePromise`, the `FeePlate`, and why it costs less
   (`copy.whyTitle`, `copy.whyBody`), plus `copy.directLine`. Signs catch the beam here.
4. **How it works**: `Steps` from SYSTEM (four steps along a lane line).
5. **What renters say** (`copy.reviewsHeading`, on sand): reviews (name, date via `reviewDateLabel`, the
   words exactly; no stars per review), grouped or filterable by car, each car's average and count
   (`rating` in fleet.ts: e.g. "4.97 from 144 ratings"; a single star glyph next to the average is fine).
   Hidden reviews (`state.hiddenReviews`) are not shown. Never edit, trim or tidy a review: if you clamp
   long ones visually, a "Read all" expands to the full words.
6. **Pick-up and areas**: `PickupSpots`, then `AreaExits`.
7. **Contact band**: `ContactBand`. (Footer is SYSTEM's shell.)

## Car page (`/car/:id`)

Unknown id → a calm "not found" with a sign back to the cars. Paused car → shown, with "not taking
requests right now" and no request button.

- **Gallery** (on asphalt; the night Mustang shots look right on black): swipe with CSS scroll snap
  (`snap-x snap-mandatory`), a counter (`3 / 7`), thumbnails, prev/next buttons on desktop, full screen
  on tap (a dialog: swipe, arrows, Escape, focus managed). Lead photo with `fetchpriority="high"`, the
  rest lazy. `width`/`height` always set.
- **Title block**: title, class, `line`, average rating and count.
- **The price calendar** (on sand): every day shows its price (`$54`); taken days are struck through
  and cannot be chosen; deal days carry a small yellow diamond (`dealDays`); past days are disabled.
  Choose start and end by tap or by drag; the keyboard works (roving tabindex grid: arrows, Home/End,
  PageUp/PageDown by month, Enter/Space to pick, Escape to clear the half-picked range). A range that
  would cross a taken day is refused with a plain message and keeps the start. It shows the customer
  where the cheap days are (lower prices visibly lighter/greener than base; the selected range drawn as
  a lane). Two months side by side on desktop, one scrolling month list on phones. Dates go into
  `useTrip().setDates`, so they carry across the site. `role="grid"` with full ARIA labels
  ("Saturday, December 20, $54, deal" / "taken").
- **The price box**: day lines (group consecutive equal prices: `4 days x $54`; custom prices listed),
  the subtotal crossed out when a discount applies, the discount name, its reason and amount, the add-ons
  (toggle the ones this car offers right here; `useTrip().toggleAddOn`; `copy.addOnsNote`), the total
  as an `Odometer` that rolls when dates change, the `FeePlate`, and the deposit line
  (`depositLine(settings.deposit)` from pricing.ts) as a separate line that is clearly not in the total,
  and `copy.paying`. A blue "Request these dates" button opens BOOKING's `RequestSheet`
  (`<RequestSheet carId open onClose onChangeDates />`; `onChangeDates` scrolls to the calendar). On
  desktop the box is sticky in a right column; on phones a request bar with the total stays on screen
  above the tab bar (`bottom: var(--tabbar-h)`), and its button opens the same sheet. Without dates the
  bar says "Pick your dates" and scrolls to the calendar.
- **Facts** (fact plates), **features**, **the one line**, **add-ons** (from data, with prices; refuel
  shows its detail line), **rules of the road** (`ROAD_RULES`, as written), **this car's reviews** and
  its average.

## Feel

Fast and physical; the eye always knows the next step: after dates, the fleet; after a car, its price;
after the price, the request. Plates settle like metal. Totals roll. Taps answer within 100 ms. Still
under reduced motion. Nothing shifts as live state lands (reserve space).

## Tests (`src/shop/*.test.tsx`)

Fleet sorted by total; a taken car says so and moves down; paused car not offered; chips filter (class,
seats 6+, deals); card shows crossed-out total and reason when a discount applies and no diamond for a
length tier, a diamond for a gap deal; calendar: taken day not selectable, a range across a taken day
refused, keyboard selection works, deal days labelled; price box: total equals `quoteTrip(...).quote.total`,
deposit shown separately and not added; reviews: every visible review is word for word from the data
and hidden ones are gone. Build a `PublicState` in tests with `defaultState(today)` and mutate it.

## Done means

Home and car page done at 390 and 1440 (dev server on port 5203, screenshots into `/tmp/tr-shop/`),
media generated, tests green, tsc/eslint clean for your files, audit clean. Report photo sizes, the
photos used and left out, and anything you need from the lead.
