# BOOKING brief

Read `00-COMMON.md` first. You own the request: the one sheet with three short steps, the sent and
failed states, this device's Trips with live status and the deposit link, the public API client, and the
email alert post. Never show "sent" for something that was not sent.

## You own

- `src/booking/**`: `RequestSheet.tsx` (replace the placeholder; keep the export and props), the steps,
  the sent/failed screens, the device store, tests `src/booking/*.test.tsx`
- `src/client/api.ts` (public API client: `getState`, `createRequest`, `getRequestStatus`, built on
  `apiFetch` from `src/client/http.ts`)
- `src/pages/Trips.tsx`
- Read: `src/shared/*` (types, api, `quoteTrip`, `validateRequestInput`, `isMobile`, `isEmail`,
  `customerTextToOwner`, `smsHref`, `telHref`, `depositLink`, `depositAmountOf`, `alertFormFields`,
  `encodeForm`, `ALERT_FIELDS`, `RANGE_PROBLEM_TEXT`), `src/state/live.tsx`, `src/state/trip.tsx`,
  `src/system/*` (Sheet, Button, signs, Odometer, PayingNote), `src/media/manifest.ts` (car thumbs),
  `src/site.config.ts`, `index.html` (the hidden form, lead-owned).

## The request sheet (`<RequestSheet carId open onClose onChangeDates />`)

One sheet, three short steps, with a step marker (1 Trip, 2 You, 3 Send) drawn as lane markers. Reads
dates, spot and add-ons from `useTrip()` and live state from `useLive()`.

1. **Trip**: the car (thumb + title), the dates (with "Change dates" → `onChangeDates`), the pick-up
   spot (the two spots; Palm Street shows its note), the add-ons this car offers (toggle;
   `copy.addOnsNote`). The running total (Odometer) stays visible.
2. **You**: name, mobile (`inputmode="tel"`, `autocomplete="tel"`), email (`autocomplete="email"`), how
   you will pay the rest (PayPal, Venmo, Zelle, Apple Pay: names in type, no logos; from
   `siteConfig.payRest`), an optional note with the hint `copy.noteHint`. Inline errors from
   `validateRequestInput` (the same rules the server uses), shown on blur and on Next, announced to
   screen readers. A visually hidden honeypot input named `website` (`tabindex=-1`,
   `autocomplete="off"`, `aria-hidden`), sent as `website`.
   Remember the customer's details on this device (localStorage `siteConfig.storageKeys.details`: name,
   mobile, email, payRest; never the note) and show a visible "Clear my details" link that wipes them.
3. **Send**: the full quote (day lines, discount with name and reason, add-ons, total, BOOKING FEE $0
   plate, the deposit as a separate line `depositLine(...)`, and `copy.paying`), the summary (car, dates,
   spot, name, mobile, email), `copy.underForm` under the button, and a blue "Send request" button.
   - The quote shown is computed from live state at that moment (`quoteTrip`); `shownTotal` is that
     total. Before sending, refresh live state; if the dates became taken or the total changed, show the
     new total plainly and ask them to send again (never send a total they did not see).
   - On API success (201): store the trip on this device (see Trips), then post the email alert to
     Netlify Forms: `fetch('/', { method: 'POST', headers: { 'Content-Type':
     'application/x-www-form-urlencoded' }, body: encodeForm(alertFormFields(...)) })` using the
     server's returned `ref` and quote. A failed form post never changes what the customer sees (the
     request is already stored): swallow it silently.
   - Then the **sent** screen: `copy.sent`, plus `copy.sentPreviewNote` while `siteConfig.preview`, the
     reference big on a plate, what happens next (the steps 2-4 from `copy.steps`), a "Text us too"
     button that opens the customer's texting app with `customerTextToOwner(...)` to the first phone
     (`smsHref`), and a link to Trips.
   - On failure: say so plainly ("Your request was not sent."), the reason in plain words (map
     `ApiError.code`: DATES_TAKEN, TOTAL_MISMATCH, START_IN_PAST, RATE_LIMITED, NETWORK, INVALID with its
     field...), call and text links for both phones, and a "Try again" button. Never show sent for
     something that was not sent. Keep their typed details.
- Keyboard: the sheet traps focus (SYSTEM's Sheet); Enter on a field moves on; each step heading gets
  focus on step change. Totals roll; still under reduced motion.

## Trips (`/trips`)

This device's requests (localStorage `siteConfig.storageKeys.trips`: id, ref, carId, start, end, spot,
total, deposit, email, createdAt; nothing else) with live status from `GET /api/requests/:id`
(on open, on focus, and every 30 s while visible while any is requested or confirmed):

- **Requested**: a white plate "Requested", the ref, car thumb, dates, spot, total.
- **Confirmed**: a green sign "Confirmed", and a blue "Pay deposit" button: the link for that request's
  deposit amount (`depositLink(depositAmountOf(deposit), id, email)`, which sets client_reference_id
  and prefilled_email), plus `copy.paying`.
- **Deposit paid**: "Deposit paid".
- **Declined**: "Declined", calm, with call/text links.
- When the payment page returns here (`/trips?deposit=done`): show `copy.tripsDepositReturn` ("Thanks -
  we are checking your payment") at the top until a confirmed trip turns paid (poll every 5 s for up to
  2 minutes, then every 30 s).
- An unknown id (404, deleted by the owner) shows "This request is no longer on file" with a remove button.
- Empty state: a guide sign to the cars. A "Clear this device" control removes the stored trips and
  details (with a confirm step).

## Tests (`src/booking/*.test.tsx`), both directions

- A failed send never shows "Request sent" (mock fetch: network error; 409 DATES_TAKEN; 409
  TOTAL_MISMATCH; 500) and shows the plain failure with call/text links; a successful send shows
  `copy.sent` and the ref, stores the trip, and posts the alert form with exactly `ALERT_FIELDS`.
- A failed alert form post still shows sent.
- The hidden form in `index.html` has exactly the fields in `ALERT_FIELDS` (parse the file with `node:fs`
  read + DOMParser; the form is named `booking-request`, has `data-netlify="true"` and
  `netlify-honeypot="bot-field"`).
- Preview: while `siteConfig.preview` the sent screen includes `copy.sentPreviewNote`; the alert subject
  starts with `[Preview]`.
- Details are remembered and "Clear my details" wipes them; the note is never stored.
- Trips shows each status correctly; "Pay deposit" href has the right amount's link with
  client_reference_id = id and prefilled_email; `?deposit=done` shows the checking message until paid.
- Validation errors block Next and are announced.

## Done means

Tests green, tsc/eslint clean for your files, audit clean. Look at every step at 390 and 1440 (dev server
on port 5204; mock `/api/*` with Playwright `page.route` since the function is not running under Vite;
screenshots into `/tmp/tr-booking/`). Report the flow and anything you need from the lead.
