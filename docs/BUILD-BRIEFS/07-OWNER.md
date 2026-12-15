# OWNER brief

Read `00-COMMON.md` first. You own the owner app at `/owner`: its own lazy chunk, no 3D, made for a
phone in one hand. The owner signs in with the passcode, confirms requests, texts the customer the pay
link, marks the days a car is taken on a planner like the one she already uses for her other rentals,
sets prices, deposits and discount rules, hides reviews, and turns on alerts on her phone.

## You own

- `src/owner/**`: `OwnerApp.tsx` (default export, replace the placeholder; App mounts it at `/owner/*`
  outside the site shell), its screens, `src/owner/api.ts` (owner API client on `apiFetch`), tests
  `src/owner/*.test.tsx`
- `public/owner-sw.js` (service worker: push only, caches nothing), `public/owner.webmanifest`,
  `public/owner-icon-192.png`, `public/owner-icon-512.png`, `public/owner-apple-touch-icon.png` (the logo
  scaled to fit on black with padding, straight resize, made with sharp from `src/assets/logo.jpg` by a
  small script `scripts/owner-icons.mjs` you own)
- Read: `src/shared/api.ts` (THE API TABLE: every owner route, body and response), `src/shared/types.ts`,
  `src/shared/*` (`quote`, `takenDays`, `ownerTextToCustomer`, `smsHref`, `mailtoHref`, `money`,
  `dayLabel`, `shortDate`, `DISCOUNT_NAMES`, `LIMITS`, `validateCarPatch`, `validateRules`),
  `src/data/*`, `src/site.config.ts`, `src/system/*` (Button, Sheet, signs, Logo, icons), `src/media/manifest.ts`.

## App shape

- Its own shell: a slim black top bar with the logo (`Logo`, first of exactly two) and a sign-out
  button; bottom tab bar (phone-first, thumb reach): Requests, Calendar, Cars, Rules, Reviews, Alerts;
  the logo a second time, small, at the foot of the scroll. Routes under `/owner` (`/owner`,
  `/owner/calendar`, `/owner/cars`, `/owner/rules`, `/owner/reviews`, `/owner/alerts`).
- Dark (asphalt), large touch targets (min 44 px), big readable numbers in Overpass, AA contrast,
  keyboard and screen-reader friendly. No 3D, no world, no heavy motion: quick 150-200 ms feedback only.
- While on `/owner`, swap `<link rel="manifest">` to `/owner.webmanifest`, set `apple-mobile-web-app-
  capable`, `apple-mobile-web-app-title` (`siteConfig.ownerAppName`) and the apple-touch-icon to the
  owner icon, so "Add to Home Screen" installs it as its own app that opens on `/owner`. Restore on unmount.
- `meta name="robots" content="noindex"` while on `/owner`.

## Sign in

`GET /api/owner/session` first. `configured: false` → "Sign-in is closed: the owner passcode is not set
on the site yet." and nothing else. Otherwise a single passcode field (`type="password"`,
`autocomplete="current-password"`) and "Sign in". Errors in plain words: WRONG_PASSCODE ("That passcode
is not right."), TOO_MANY_TRIES ("Too many tries. Wait 15 minutes and try again."), NETWORK. Signed-in
state comes only from the server (the cookie is HttpOnly). Any 401 later → back to sign in.

## Requests (`/owner`)

New ones on top (sort by createdAt desc; group: Requested, Confirmed, Deposit paid, Declined). Each card:
ref, status, car (thumb + title), dates (`dayLabel`), days, spot, add-ons, the stored quote total and
deposit, how they will pay the rest, name, mobile (tap to call/text), email, note, received time.
Actions with clear states:
- **Confirm** (requested) → on 409 DATES_TAKEN show the server's message plainly. After Confirm:
  "Text customer" opens her own texting app (`smsHref(customer mobile, ownerTextToCustomer(request))`)
  and "Email customer" does the same by mail (`mailtoHref(email, subject, same text)`). Keep these two
  buttons on every confirmed card.
- **Decline** (requested or confirmed), **Mark deposit paid** (confirmed), **Delete** (any; confirm step:
  "Delete this request and its customer details?").
- Pull to refresh is not needed: a Refresh button, and refresh on focus.

## Calendar (`/owner/calendar`)

Cars down the side (thumb + short name), days across (from today, scrolling right for 12 months; month
labels; weekends subtly marked; today marked), like a paper rental planner. Each day cell shows its
price (owner price or base, whole dollars) and whether it is taken (owner mark: solid fill; taken by a
confirmed/paid request: a different fill with the request's ref on long-press/tooltip; requested-only
days: a subtle outline, still free). Data: `GET /api/state` (prices, taken, settings) plus
`GET /api/owner/requests` (to tell owner marks from request days and show refs). Use `PublicState`
`prices`; owner marks = taken minus request days.
- Select days by tap, or by drag along a row (pointer events; touch drag along the row selects, a
  vertical move scrolls), shift-click ranges on desktop, keyboard (arrows, Space). Selection is per car
  (one row at a time).
- Then an action bar: **Taken**, **Free**, **Set price** (a number field in dollars; sent as cents),
  **Base price** (clear custom prices). POST `/api/owner/days`. Request days cannot be freed here: say
  "Decline or delete the request to free these days."
- Sticky first column and month header; smooth on a phone; virtualize or keep the DOM light (5 cars x
  366 days: render cells cheaply, no heavy per-cell components).

## Cars (`/owner/cars`)

Per car: base price (dollars), floor (dollars; show the default 45% of base as a hint), deposit
(100 or 150, segmented), paused (switch: "Paused cars are not offered on the site"). Save per car with
PATCH; show saved state. Validate with `validateCarPatch`.

## Rules (`/owner/rules`)

The discount numbers: each length tier's days and percent with its fixed name (`DISCOUNT_NAMES`), the
gap deal percent and its max gap days, with a live example ("A 7-day trip on the 2025 Explorer: $X
instead of $Y") computed with the shared `quote()`. PUT with `validateRules`. A "Back to defaults"
button fills `DEFAULT_RULES` (still needs Save).

## Reviews (`/owner/reviews`)

All forty reviews by car (name, date, words exactly) with a Show/Hide switch each (PUT
`/api/owner/reviews/:id`). Hidden ones are marked.

## Alerts (`/owner/alerts`)

"Turn on alerts on this phone". iPhones allow web push only for an installed web app, so explain "Add to
Home Screen" first: detect iOS Safari not in standalone (`navigator.standalone` / display-mode) and show
the steps (Share, then Add to Home Screen, then open Touch Road Owner from the home screen and come back
here). Then: register `/owner-sw.js` (scope `/owner`), `Notification.requestPermission()`, get the
VAPID key (`GET /api/owner/push/key`), `pushManager.subscribe({ userVisibleOnly: true,
applicationServerKey })`, POST subscribe. Show the state (on, off, blocked by the browser, not
supported). "Send a test" (POST test, shows "Sent to N devices"). "Turn off on this phone" unsubscribes
(both browser and server).

`public/owner-sw.js`: handles `push` (show the notification with title/body/tag from the JSON payload,
icon the owner icon) and `notificationclick` (focus an open `/owner` window or open the payload url).
It caches nothing: no fetch handler at all. `public/owner.webmanifest`: name
`siteConfig.ownerAppName` ("Touch Road Owner"), short_name "TR Owner", `start_url: "/owner"`,
`scope: "/owner"`, `display: "standalone"`, background and theme `#000000`, the owner icons.

## Tests (`src/owner/*.test.tsx`, mock fetch)

Sign-in closed message when not configured; wrong passcode message; too many tries message; requests
sorted newest first; Confirm then Text customer href is `sms:` with the approved template filled and the
deposit link with client_reference_id; Email customer is a mailto with the same text; a 409 on confirm
shows the clash message; calendar: selecting days and pressing Taken posts the right DaysBody (cents for
Set price); request days cannot be freed; cars form sends cents and deposit 100/150; rules form
validates; reviews toggle posts hidden; the service worker file has a push handler and no fetch handler;
manifest start_url and scope are /owner.

## Done means

Every owner screen working at 390 wide (dev server on port 5205; mock `/api/*` with Playwright
`page.route`; screenshots into `/tmp/tr-owner/`), tests green, tsc/eslint clean for your files, audit
clean. Report the owner chunk size from `npx vite build --outDir /tmp/tr-owner-dist`.
