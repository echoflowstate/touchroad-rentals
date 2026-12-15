# ENGINE-RULES brief

Read `00-COMMON.md` first. You own the pure shared rules: pricing, availability, dates, deals,
validation, formatting, messages, and their tests. The browser and the Netlify Functions both import
these modules, so the screen and the server can never disagree about a price. Being right is the whole
job: this business takes real requests and real deposits.

## You own

- `src/shared/dates.ts`, `pricing.ts`, `availability.ts`, `rules.ts`, `format.ts`, `messages.ts`,
  `validate.ts`, `state.ts`, `alert.ts`, and a new `src/shared/deals.ts`
- Tests: `src/shared/*.test.ts` and `src/test/data.test.ts`
- Read, do not edit: `src/shared/types.ts`, `src/shared/api.ts`, `src/site.config.ts`,
  `src/data/fleet.ts`, `src/data/reviews.ts`, `docs/BUILD-BRIEFS/reviews-source.txt`

The lead wrote first versions of every module in Phase 0. Treat them as drafts: read each against the
rules below, fix anything wrong, keep the exported names and signatures (other agents are building
against them right now). You may add exports. Keep everything pure: no DOM, no Node APIs, no `Date.now()`
inside rules (pass `today`/`now` in).

## The rules (from the owner's brief, exact)

PRICING
- Trip days = end minus start, at least 1. The trip uses the day prices of start through the day before
  end. (When end equals start, the single day priced is start.)
- Day price = the owner's price for that car and date, else the car's base price.
- Length discount by tier (defaults: 3+ days 10%, 7+ 15%, 14+ 20%, 21+ 25%, 30+ 50%).
- Gap deal (default 30%): when every day from start through end (both included) lies inside a run of at
  most 7 free days that has a taken day directly before it and directly after it.
- Only the biggest single discount applies. (Lead's decision: every qualifying tier and the gap deal are
  candidates; the biggest percent wins; on a tie the longer tier, then the gap deal.)
- Floor (default 45% of base): after the discount, the average price per day never drops below the car's
  floor; if it would, the discount shrinks to meet it. It never becomes negative and never raises a
  price above the subtotal.
- Add-ons are per trip and added after the discount. Refuel is per car (mirage $37, mustang $50,
  gladiator $55) and not offered on the Explorers; the quote silently drops add-ons a car does not offer
  (the server's validator refuses them; see validate.ts).
- The deposit is a separate line and is never added into the total.
- Booking fee is $0. Nothing is ever added at the end.
- Whole cents, round once (the discount).
- Discount names: 3+ day discount, Weekly discount, 2-week discount, 3-week discount, Monthly discount,
  Gap deal. Gap reason (approved copy): `siteConfig.copy.gapReason`. Length tier reason is derived from
  the rule (no new claim): e.g. `15% off trips of 7 days or more.`

AVAILABILITY
- Taken days of a car = days the owner marked + days of confirmed AND paid requests (start through end,
  both included).
- A request needs free days (start through end inclusive), a start of today or later (today =
  America/Chicago), and at most 90 days (end minus start <= 90). End may equal start (1 day).
- Sending a request does not take the days. Confirming does.
- A paused car is not offered.

## Add: `src/shared/deals.ts`

The site shows deals with a yellow DEAL diamond. Only real deals get one. Write:

```ts
export type DealReason = 'gap' | 'price'
/** Deal days for a car between from and to (inclusive): free days that sit in a gap
 *  (a free run of at most rules.gap.maxDays between two taken days, with rules.gap.pct > 0),
 *  or days whose owner price is below the base price. Taken days are never deal days. */
export function dealDays(state: PublicState, carId: CarId, from: ISODate, to: ISODate): Map<ISODate, DealReason>
/** True when this quote is a deal: it carries a discount of kind 'gap', or any day line is below the base price. */
export function isDealQuote(quote: Quote, settings: CarSettings): boolean
/** True when the car has any deal day in the next `days` days from state.today (default 60). */
export function hasUpcomingDeal(state: PublicState, carId: CarId, days?: number): boolean
```

(Length tiers are standard pricing, shown with their name and the crossed-out subtotal, not a DEAL
diamond. A gap deal or a lowered day price is a DEAL.)

## Tests: prove each rule in both directions

`src/shared/pricing.test.ts`, `availability.test.ts`, `deals.test.ts`, `dates.test.ts`,
`validate.test.ts`, `messages.test.ts`, and `src/test/data.test.ts`. Use fixed dates (e.g. today
`2027-03-01`), never the real clock.

Prices
- each tier at its edge and one day below it: 2 days → none, 3 → 10%; 6 → 10%, 7 → 15%; 13/14; 20/21;
  29/30 (30 days at 50% leaves 50% of base per day, above the default 45% floor, so no flooring by
  default; prove the exact cents).
- the gap deal inside a gap and one day outside it (a free run of exactly 7 → deal; 8 → none; a trip
  that touches a taken day → not requestable and no gap); gap needs a taken day on BOTH sides.
- biggest discount wins (gap 30% beats 3+ 10% and weekly 15%; a monthly 50% beats gap 30%); tie order.
- the floor holds (owner sets a high floor → discount shrinks exactly to the floor, `floored: true`;
  floor above subtotal average → discount 0 and null).
- owner day prices are used per date, base elsewhere; a custom price below base still counts.
- add-ons after the discount (discount never applies to add-ons); refuel per car; unknown/duplicate
  add-ons dropped.
- the deposit is never in the total (total = afterDiscount + addOnsTotal exactly).
- integer cents everywhere (property check over many random trips: all lines are integers, total
  matches the sum of parts, discount <= subtotal, average after discount >= floor whenever a discount
  applies).
- same-day trip (end = start) is 1 day priced at start.
- the server's mismatch rule: write `export function totalMatches(shown: number, quote: Quote): boolean`
  in pricing.ts (exact cents equality) and test that a total off by one cent does not match.

Availability
- a taken day cannot be requested and a free one can (owner mark; confirmed request; paid request;
  a requested-only request does NOT take days; declined does not).
- start before today is refused; today is allowed; 90 days allowed, 91 refused; end before start refused;
  paused car refused.
- `takenDays(..., exceptId)` leaves the request itself out (used at confirm).
- `todayInChicago` around midnight UTC (e.g. 2027-03-02T05:30Z is still 2027-03-01 in Chicago; DST days).

Data (`src/test/data.test.ts`)
- exactly these five cars with these exact facts (id, title, class, seats, bags, MPG, base price,
  deposit, rating, features, one line, add-ons, refuel), and `defaultCarSettings` floor = 45% of base.
- these ten areas in this order; the two phones in order; the email; the two spots; no house number.
- these forty reviews word for word: parse `docs/BUILD-BRIEFS/reviews-source.txt` (format: a car id
  line, then `Name | Month D, YYYY | text` lines) and compare every name, date and text to `REVIEWS`,
  character for character, in order, 8 per car, 40 total. Read the file with `node:fs` (this test runs
  in node: add `// @vitest-environment node` at the top).
- the deposit links are exactly the two in the brief; `depositLink` sets `client_reference_id` and
  `prefilled_email`.
- the ready-made texts fill exactly the approved templates.

## Done means

`npx vitest run src/shared src/test/data.test.ts` green, `npx tsc -p tsconfig.app.json --noEmit` and
`npx tsc -p tsconfig.functions.json --noEmit` clean for your files, eslint clean, audit clean. Report
every behaviour you changed from the lead's draft.
