# SYSTEM brief

Read `00-COMMON.md` first. You own the design system: tokens, type, the sign system, the site shell
(ribbon, header, footer, phone tab bar), motion utilities, shared sections used on several pages, the
info pages (How it works, Contact, Privacy, Not found), and the brand files made from the logo. Every
other UI agent builds on you, right now, against the props in the Phase 0 stubs. Keep every exported
name and prop working; you may add props and exports.

## You own

- `tailwind.config.js` (refine values; keep the token names; record every text pair's contrast ratio),
  `src/index.css`
- `src/system/**`: `signs.tsx`, `Sheet.tsx`, `SiteShell.tsx`, `Odometer.tsx`, `Logo.tsx`, `motion.ts`,
  and new: `light.ts` (beam → signs), `Button.tsx`, `sections.tsx` (shared sections below), `icons.tsx`
  (simple line glyphs: phone, message, mail, arrow, chevron, check, close, external; no car or object
  icons), tests `src/system/*.test.tsx`
- `src/pages/HowItWorks.tsx`, `src/pages/Contact.tsx`, `src/pages/Privacy.tsx`, `src/pages/NotFound.tsx`
- `public/favicon.png`, `public/apple-touch-icon.png`, `public/icon-192.png`, `public/icon-512.png`,
  `public/og.png`, `public/site.webmanifest`, and `scripts/brand.mjs` that makes them with sharp.
- Read: `src/site.config.ts`, `src/world/beam.ts` (the CSS variable contract), `src/data/fleet.ts`.

## Type

- `@fontsource-variable/overpass` (display, signs, numbers) and `@fontsource-variable/inter` (body,
  forms) are imported in `src/main.tsx` (lead). The family names are `'Overpass Variable'` and
  `'Inter Variable'`. Only the display face is preloaded (vite.config.ts does it).
- Overpass is drawn from US highway signs: use it at weight 700-800 for signs, 900 for prices, with open
  letter spacing on signs (`tracking-sign`) and `tabular-nums` for money. Headlines in Overpass 800,
  sentence case, tight leading, big (clamp ~2.4rem on a 390 phone to ~5.5rem at 1440). Body in Inter
  400/500 at 16-17px with 1.55 leading. Build a small type scale in `index.css` (`.t-display`, `.t-h2`,
  `.t-lede`, `.t-body`, `.t-small`, `.t-label` or Tailwind component classes) so pages are consistent.

## The sign system (`src/system/signs.tsx`)

Real sign proportions: rounded corners (`rounded-sign`), an inset border (a 2-3 px line set in from the
edge, white on green, black on white plates), open letter spacing, Overpass. A faint prismatic sheeting
texture (a very low-contrast repeating micro pattern, e.g. a fine diagonal or honeycomb from a tiny
inline SVG or repeating gradients) and a flare that follows the beam: a radial highlight at
`var(--lx) var(--ly)` whose opacity scales with `var(--ls)`, added with a pseudo-element. Static and
calm under reduced motion. Signs guide; they never decorate.

- `GuideSign` (green): directions and section heads. Title in white Overpass 800, optional `sub`, an
  optional arrow glyph (`arrow` prop; plain sign arrows drawn as simple paths), sizes sm/md/lg, optional
  `to` makes it a link. Used as section heads across the site.
- `ExitSign`: one green exit-tab sign per area (no exit numbers). Also export `AreaExits` (in
  `sections.tsx`) that hangs `siteConfig.areas` in order as a row of exit signs, wrapping on phones.
- `PricePlate`: white regulatory plate with a black inset border, set like a speed limit sign: small
  label on top (`PER DAY`, `TOTAL`), the amount huge in Overpass 900, optional crossed-out `was`, optional
  `foot`. `roll` makes the amount an `Odometer`. Sizes xs..lg; xs fits inside a fleet card corner.
- `FeePlate`: the `siteConfig.copy.feePlate` text (BOOKING FEE $0) as a plate. Read the text from config.
- `DealDiamond`: yellow diamond (a rotated square with a black inset border) reading DEAL. Only real deals
  get one: callers decide; you just draw it at xs/sm/md, with an accessible label.
- `MarkerPlate`: a small numbered plate that numbers sections (route-marker style).
- `FactPlate`: small plates for SEATS 6, BAGS 2, MPG 24 (light and dark tones).
- Plates settle like metal when they appear (opacity + 6 px rise, 200 ms, `ease-metal`, no bounce); still
  under reduced motion.

## Light (`src/system/light.ts`)

`useLit(ref)` (and a `lit` className) registers an element; one shared rAF loop (only while the beam
moves and the element is on screen: IntersectionObserver) reads `getBeam()` from `src/world/beam.ts`,
reads each registered element's rect, then writes `--lx`, `--ly` (px inside the element) and `--ls`
(strength fading with distance from the beam) on it. Reads first, then writes; no layout thrash. All
signs and plates use it. Focus rings and silver type can read the global `--beam-*` variables directly
(e.g. a focus ring whose glow brightens near the beam).

## Odometer (`src/system/Odometer.tsx`)

Money that rolls like a dash odometer when it changes: each digit is a vertical strip of 0-9 that
translates to the new digit (250-300 ms, ease-metal), the `$`, commas and cents settle in place; digits
that do not change do not move. `tabular-nums`, fixed widths so nothing shifts. Screen readers get the
final value (`aria-label` / a visually hidden text), not the rolling digits. Still under reduced motion.

## Sheet (`src/system/Sheet.tsx`)

Bottom sheet on phones (slides up 250 ms, drag handle look, rounded top, max 92vh, safe-area padding),
centered panel from md up. Focus trap, Escape and scrim close, scroll lock on the body, focus returns to
the opener, labelled by the title, `tone` light (sand) or dark (asphalt). No blur filters.

## Button (`src/system/Button.tsx`)

`Button` and `ButtonLink` (react-router) and `ExternalButton` (`<a>` for tel:, sms:, mailto:, https:).
Variants: `primary` (logo blue fill `bg-blue`, white text; pressed `blue-press`; the one action colour),
`secondary` (outline: on dark line white border; on sand asphalt border), `ghost`, `sign` (green). Sizes
sm/md/lg; full-width option; min touch target 44 px; visible focus ring (on dark use `blue-tint`/
`blue-glow`, 2 px offset; on sand use `blue`). Press feedback within 100 ms (a quick 1 px settle, no
scale bounce).

## SiteShell (`src/system/SiteShell.tsx`)

- Preview ribbon while `siteConfig.preview`: a thin bar above the header with
  `siteConfig.copy.ribbon`. Not yellow (yellow is deals only): asphalt-800 with a small sunset accent.
- Header: slim, pure `#000000`, the logo (`Logo`) on the left with room around it, desktop nav (Cars →
  `/#cars`, How it works, Trips, Contact), and a call button on the right (`tel:` the first phone from
  `siteConfig.phones`, labelled "Call"). On phones the header is not sticky: it scrolls away.
- Phone tab bar (below md): fixed to the bottom, pure black, four tabs (Cars, How it works, Trips,
  Contact) with simple glyphs and labels, current tab marked, safe-area inset. Leave room for it at the
  bottom of the page (`pb-[calc(64px+env(safe-area-inset-bottom))]` on phones). Expose a CSS variable
  `--tabbar-h` on `<html>` so SHOP's sticky request bar can sit above it.
- Footer: pure black, the logo (second and last time on the page), the two phones (call/text), the
  email, the two pick-up spots, links (Cars, How it works, Trips, Contact, Privacy) and a small "Owner"
  link to `/owner`. No owner names, no hours, no years, no social links.
- The logo appears exactly twice per page: header and footer. Write a test that renders the shell and
  counts exactly two logo images.
- Start the beam (`startBeam()` from `src/world/beam.ts`) once from the shell so signs are lit on every
  page.

## Logo and brand files

`src/assets/logo.jpg` (1548x472): silver car outline over a blue TOUCHROAD wordmark on pure black,
artwork to the edges. Use the file as it is: never redrawn, retyped, recoloured, cropped or stretched.
Straight resizes only (keep 1548:472), on pure black, with room around it (pad with black). The
`Logo` component sets width and height. `scripts/brand.mjs` (sharp) makes favicon (32 and 48 PNG),
apple-touch-icon (180), icon-192, icon-512, and og.png (1200x630): the logo scaled to fit on black with
padding, nothing else added. Delete nothing else in public.

## Shared sections (`src/system/sections.tsx`), used by SHOP on Home and by your pages

- `Steps`: the four steps (`siteConfig.copy.steps`) along a lane line: a painted dashed centre line runs
  through four marker plates; title in Overpass, body in Inter. Vertical on phones, horizontal on
  desktop. Under reduced motion it is still; otherwise the dashes draw in once when it scrolls in.
- `PickupSpots`: the two spots from `siteConfig.spots` (with the Palm Street note), as guide signs.
- `AreaExits`: the ten areas from `siteConfig.areas`, in order, as exit signs. No distances, no times.
- `ContactBand`: call and text both numbers (in order), email, as big buttons; `sms:`/`tel:`/`mailto:`
  hrefs from `src/shared/messages.ts` (`telHref`, `smsHref`, `mailtoHref`).
- `PayingNote`: `siteConfig.copy.paying` (names in type, no brand logos).

## Pages

- `/how-it-works`: Steps, the price promise (`copy.pricePromise` + FeePlate + why it costs less), how
  paying works (`copy.paying`, the deposit sentence pattern without an amount or with both car amounts
  derived from the data), pick-up spots, a guide sign back to the cars.
- `/contact`: ContactBand, the email, PickupSpots, AreaExits.
- `/privacy`: plain and factual, describing only what this build really does: the request form collects
  name, mobile, email, how you will pay the rest, an optional note, your dates, car, pick-up spot and
  add-ons; it goes to Touch Road Rentals to handle the request (stored by the site and sent to the
  owners as an email alert); this device keeps your details and your requests so you can see them in
  Trips, with a visible way to clear them; the deposit is paid on a payment provider's page; ask for
  deletion by email (`siteConfig.email`). Nothing about cookies beyond what is true (the owner sign-in
  uses one cookie; customers get none). No analytics claims.
- `NotFound`: a guide sign "Wrong turn" style message with a way back to the cars. (Keep it factual.)

## Tests

Logo exactly twice in the shell; tab bar has the four tabs in order; ribbon shows only while preview
is on; signs render accessible names; Odometer exposes the final value to assistive tech and does not
animate under reduced motion; Sheet traps focus, closes on Escape, returns focus.

## Done means

`npx vitest run src/system` green, tsc/eslint clean for your files, audit clean, contrast ratios
recorded in tailwind.config.js. Look at your work on port 5202 at 390 and 1440 wide; screenshots into
`/tmp/tr-system/`. Report what changed in the sign props (additions only).
