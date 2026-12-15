# Touch Road Rentals

The direct-booking site of Touch Road Rentals, a local fleet of five cars based in Destin, Florida, on
the Emerald Coast.

A customer picks dates, sees the whole price (BOOKING FEE $0) and sends a request. The owner gets an
email and a phone alert, confirms the request in the owner app, and the customer pays the deposit online
through a payment link. The owner sees it paid. The site never confirms a booking by itself: the owners
also rent these cars elsewhere, so every booking is a request the owner confirms, and the owner marks
the days a car is taken.

## Running it

```bash
npm install
npm run dev                    # the site without the API (Vite, http://localhost:5173)
OWNER_PASSCODE=pick-one netlify dev --offline   # the whole site with functions and Blobs (http://localhost:8888)
npm test                       # rules, API, UI and claims tests
npm run lint
npm run build                  # type check + bundle into dist/
bash scripts/audit.sh          # claims audit: banned words, dashes, contacts, approved copy, preview switch
```

## How it fits together

- `src/site.config.ts`, `src/data/`: the only fact sources (business, cars, add-ons, rules of the road,
  reviews, approved copy, the preview switch).
- `src/shared/`: pure rules imported by both the browser and the function: dates (America/Chicago),
  pricing, availability, deals, validation, messages, the API table.
- `netlify/functions/api.mts` + `src/server/`: one Netlify Function at `/api/*`, storage in Netlify
  Blobs, owner sign-in, request lifecycle, Stripe webhook for deposits, web push.
- `src/world/`: the WebGL coast road at dusk (lazy) and the headlight beam that lights the signs.
- `src/system/`, `src/shop/`, `src/booking/`, `src/pages/`: the sign system, the storefront, the request
  flow and Trips.
- `src/owner/`: the owner app at `/owner`, installable to a phone's home screen, with push alerts.

Environment variables, how to change a price, a car, an area or a review, the going-live list and the
open questions for the owner are in [CLAUDE.md](CLAUDE.md).

## Proof

`proof/390/` and `proof/1440/` hold stills of every screen: the road with the beam in two places, the
fleet with and without dates, a deal card, a car page, the price calendar with taken and deal days, the
price box with a discount, each request step, sent, a failed send, Trips in every status, How it works,
Contact, the exit signs, header and footer, every owner screen, and home with reduced motion.

To make them again, start the whole site with `OWNER_PASSCODE=pick-one netlify dev --offline`, then run
`OWNER_PASSCODE=pick-one node scripts/shots.mjs`. The script fills the local store with test data
(Test Renter, a 555 number, an example.com address) and refuses any host but localhost.
