# ENGINE-API brief

Read `00-COMMON.md` first. You own the backend: one Netlify Function serving `/api/*`, storage in
Netlify Blobs, owner sign-in, request lifecycle, deposits through the Stripe webhook, web push alerts,
and their tests. It must be right and it must fail closed everywhere. No other backend, no new
accounts, no Stripe API key (this project holds only the webhook signing secret).

## You own

- `netlify/functions/api.mts` (thin entry; keep `export const config = { path: '/api/*' }`)
- `src/server/**` (router, handlers, stores, auth, rate limits, stripe, push) and `src/server/*.test.ts`
- Read, do not edit: `src/shared/api.ts` (THE API TABLE: paths, bodies, responses, error codes and
  statuses), `src/shared/types.ts`, `src/server/storage.ts` (THE STORAGE LAYOUT and the `KV`
  interface; you may add to this file's exports but keep the layout), `src/shared/*` (pricing,
  availability, validate, messages, state: you must use these, never reimplement a price or a date rule),
  `src/data/fleet.ts`, `src/site.config.ts`.

`src/server/**` is type-checked by `tsconfig.functions.json` (Node types + DOM `Request`/`Response`).
Server tests run in the node environment (vite.config.ts sets it for `src/server/**`).

## Shape

- `src/server/router.ts`: `export async function handle(req: Request, deps: Deps): Promise<Response>`
  where `Deps = { stores: Stores; env: (name: string) => string | undefined; ip: string; now: () => Date;
  push: PushSender }`. Pure routing on `new URL(req.url).pathname` and method. Everything is testable by
  calling `handle` with an in-memory `Stores` (`src/server/memory.ts`) and a fake push sender.
- `src/server/blobs.ts`: the Netlify Blobs adapter: `getStore({ name: storeName(name, deployContext),
  consistency: 'strong' })` from `@netlify/blobs`, wrapped as `KV`. Store names carry the deploy context
  (`context.deploy.context`), so previews and local runs never touch production data.
- `netlify/functions/api.mts`: `export default async (req: Request, context: Context) => handle(req,
  {...})` with env from `Netlify.env.get(name)` (fall back to `process.env`), `ip` from `context.ip`.
  Modern Functions API (`import type { Config, Context } from '@netlify/functions'`).
- Responses: JSON, `Content-Type: application/json`, `Cache-Control: no-store`. Errors exactly
  `{ error: { code, message, field? } }` with the status from `API_ERRORS`. Unknown path → 404
  NOT_FOUND; wrong method → 405. Messages are plain, short, customer-safe sentences.
- Never log customer details. Log only codes and ids if you log at all.

## Public routes

- `GET /api/state` → `PublicState`: `today` (America/Chicago), `rules` (stored or `DEFAULT_RULES`),
  `hiddenReviews`, and per car: settings (stored or `defaultCarSettings`) + owner `prices` and `taken`
  (owner marks ∪ confirmed/paid request days) for the window `STATE_WINDOW` (31 days back, 366 ahead).
  Use `takenDays` from availability.ts. `Cache-Control: no-store`.
- `POST /api/requests` (body `RequestInput`):
  1. rate limit public writes per address (e.g. 6 per 10 minutes) → 429 RATE_LIMITED
  2. JSON parse (400 BAD_JSON), honeypot `website` non-empty → 400 SPAM (store nothing)
  3. `validateRequestInput` → 400 INVALID with `field`
  4. live state for the car; `rangeProblem` → its code (START_IN_PAST, TOO_LONG, DATES_TAKEN, CAR_PAUSED...)
  5. recompute the quote with `quote()` from shared pricing; if `!totalMatches(input.shownTotal, quote)`
     → 409 TOTAL_MISMATCH (the server never trusts a total from the browser). `totalMatches` is added to
     pricing.ts by ENGINE-RULES; if it is not there yet, compare `input.shownTotal === quote.total`.
  6. create `BookingRequest`: `id` = 32 random bytes as base64url (crypto.randomBytes / getRandomValues),
     `ref` = `TR-` + 5 chars from `23456789ABCDEFGHJKMNPQRSTVWXYZ` (unique among stored requests),
     status `requested`, the stored quote frozen, timestamps ISO.
  7. push alert to every subscribed device: `pushForNewRequest` (car, dates, ref; never customer
     details). A push failure never fails the request.
  8. 201 `CreateRequestResponse`.
- `GET /api/requests/:id` → `PublicRequestStatus` only (status and what the customer needs: no name,
  mobile, email or note). Unknown id → 404. Reject ids that are not 43-char base64url before touching
  storage.

## Owner sign-in (fail closed)

- One passcode in env `OWNER_PASSCODE` (set by the founders in Netlify; never in the repo). If the
  variable is missing or empty: `GET /api/owner/session` answers `{ signedIn: false, configured: false }`,
  login answers 503 OWNER_SIGNIN_CLOSED, every other owner route answers 503 OWNER_SIGNIN_CLOSED.
- Constant-time compare (hash both with SHA-256, then `timingSafeEqual`).
- At most 5 tries per 15 minutes per address (hash the IP; key layout in storage.ts). The 6th try is
  refused 429 TOO_MANY_TRIES even with the right passcode. A success clears that address's count.
- On success: cookie `tr_owner` (`OWNER_COOKIE`) = base64url payload `{ iat, exp }` + `.` + HMAC-SHA256
  signature with a secret created on first use (32 random bytes) and kept in the private blob
  `cookie-secret`. `HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000` (30 days). Logout
  clears it (`Max-Age=0`).
- Every owner route checks the cookie (signature + expiry) → 401 UNAUTHORIZED, AND the Origin:
  non-GET requests must carry an `Origin` equal to the request's own origin (`new URL(req.url).origin`)
  or 403 BAD_ORIGIN; GET requests with an `Origin` must match too, and a `Sec-Fetch-Site` header, when
  present, must be `same-origin` or `none`. Login also checks the Origin.
- `GET /api/owner/session` never 401s: it says `{ signedIn, configured }`.

## Owner routes (all in `API` in src/shared/api.ts)

- list requests (newest first), confirm, decline, mark paid, delete.
  - confirm: only from `requested` (or idempotent if already confirmed); re-check the dates against the
    taken set built WITHOUT this request (`takenDays(carId, ownerTaken, requests, id)`); a clash →
    409 DATES_TAKEN with a clear message naming the first clashing date (and the other request's `ref`
    when the clash is a request). Confirming takes the days (they show as taken in `/api/state`).
  - decline: from requested or confirmed → declined (frees days). Paid cannot be declined (409 WRONG_STATE).
  - mark paid: from confirmed → paid, `paidBy: 'owner'` (idempotent on paid).
  - delete: removes the blob (frees days). The owner can always delete.
- update a car: PATCH with `validateCarPatch` (base price, floor, deposit 100 or 150, paused).
- set days: POST `DaysBody` with `validateDaysBody`: taken / free / price / base on a list of days. Store
  marks per car in `days/<carId>`. Keep the stored lists sorted and drop marks more than 60 days in the past.
- rules: PUT with `validateRules`. reviews: PUT `{ hidden }` per review id (only known ids from
  `src/data/reviews.ts`).
- push: `GET key` (VAPID public key; keys created on first use with `web-push`'s `generateVAPIDKeys()`
  and kept in the private blob `vapid`), subscribe (store per device under `push/<sha256(endpoint)>`),
  unsubscribe, test (send `pushTest()` to every device, answer `{ sent }`). VAPID subject:
  `mailto:` + `siteConfig.email`. Remove a subscription when sending answers 404 or 410.
  `PushSender` is an interface so tests use a fake; the real one wraps `web-push`'s `sendNotification`.

## Deposits: `POST /api/stripe/webhook`

- Env `STRIPE_WEBHOOK_SECRET` (the signing secret only). Missing → 503 WEBHOOK_NOT_CONFIGURED.
- Check Stripe's signature yourself with node crypto (no Stripe package): header `Stripe-Signature:
  t=<ts>,v1=<hex>[,v1=...]`; signed payload is `` `${t}.${rawBody}` `` (raw text, read once with
  `req.text()`); expected = HMAC-SHA256(secret, payload) hex; constant-time compare against any v1;
  reject timestamps older than 300 s. Bad → 400 BAD_SIGNATURE, nothing changes.
- On `checkout.session.completed` with `data.object.payment_status === 'paid'`, a known request id in
  `data.object.client_reference_id`, `currency === 'usd'` and `amount_total === request.quote.deposit`
  (cents): mark it paid (`paidBy: 'stripe'`, `paidAt`) when its status is `confirmed` (already paid:
  no change). Then push `pushForPaid`. Any other event, a wrong amount, a wrong currency, an unknown id,
  or a request not in `confirmed`: change nothing, answer 200 `{ received: true }` (so Stripe does not
  retry forever). Never 500 on a malformed event body after a good signature: answer 400 BAD_JSON.

## Privacy and safety

Customer details live only in the requests store. Not in logs, not in push payloads, not in error
messages. No secrets in the repo: only the two variable names. Fail closed: any thrown error in a route
→ 500 SERVER with a plain message and no stack.

## Tests (`src/server/*.test.ts`), each rule both ways

- Requests: a valid request is stored with status requested and its quote; the server rejects a total
  that does not match (off by one cent); honeypot → SPAM and nothing stored; rate limit (7th write in the
  window refused); taken day cannot be requested, a free one can; start in the past refused; 91 days
  refused; paused car refused; GET by id returns status without name/mobile/email/note; bad id → 404.
- Availability through the API: confirm takes the days (state shows them taken); a requested-only
  request does not; a clash at confirm is refused with DATES_TAKEN (two requests for the same days: the
  first confirms, the second is refused); decline and delete free the days.
- Owner: wrong passcode fails (401); the sixth try is blocked (429) even with the right passcode; a
  success sets an HttpOnly Secure SameSite=Strict cookie; no cookie means every owner route is 401; a
  tampered cookie is 401; an expired cookie is 401; a missing OWNER_PASSCODE closes sign-in (503) and
  every owner route; a bad Origin on a POST is 403.
- Webhook: a good signature with the right amount marks paid and pushes; a bad signature changes
  nothing (400); a wrong amount changes nothing; an unknown id changes nothing; wrong currency changes
  nothing; a missing secret answers 503; a stale timestamp is refused.
- Push: payload carries car, dates and ref and none of the customer's name, mobile, email or note; a
  410 from the sender removes that subscription.
- State: store names carry the deploy context (`tr-production-requests` vs `tr-deploy-preview-requests`
  vs `tr-dev-requests`); state window; hidden reviews; settings override defaults.

## Done means

`npx vitest run src/server` green; `npx tsc -p tsconfig.functions.json --noEmit` clean; eslint clean on
`src/server netlify`; audit clean (remember: no "verify"/"verified" anywhere: say "check the
signature"). Report the route list you implemented and anything you could not do.
