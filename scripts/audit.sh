#!/usr/bin/env bash
# Claims audit for Touch Road Rentals.
#
# Greps what ships for language this site is not allowed to use, long dashes,
# and any phone or email that is not in src/site.config.ts. The banned terms
# are assembled from fragments so this script never writes them itself.
# Exit 0 means clean.
set -uo pipefail
cd "$(dirname "$0")/.."

SCAN=(src public index.html netlify.toml scripts README.md netlify package.json)
SHIP=(src public index.html netlify.toml netlify)
SELF_TEST='claims.test.ts'
FAIL=0
GREP_OPTS=(--exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.netlify --exclude="$(basename "$0")" --exclude="$SELF_TEST")

count_and_print() {
  local label="$1" hits="$2" count
  count=$(printf '%s' "$hits" | grep -c . || true)
  printf '  %-34s %s\n' "$label" "$count"
  if [ "$count" != "0" ]; then FAIL=1; printf '%s\n' "$hits" | head -20; fi
}

echo "== 1. banned claim language =="
banned=(
  "insur""ance" "insur""ed" "insur""e" "cov""erage" "cov""ered"
  "protec""tion" "protec""t" "veri""fied" "veri""fy" "veri""fication"
  "backgro""und check" "guaran""tee" "vet""ted" "scree""ned" "trus""ted"
  "cert""ified" "lice""nsed" "peace of ""mind"
)
for term in "${banned[@]}"; do
  count_and_print "$term" "$(grep -rniIF "${GREP_OPTS[@]}" -- "$term" "${SCAN[@]}" 2>/dev/null || true)"
done

echo "== 2. old product phrases, never-on-site words =="
old=(
  "peer-to-""peer" "peer to ""peer" "market""place" "sample ""listing" "your neigh""bors"
  "host your ""car" "list your ""car" "golf ""cart" "commis""sion" "google ""play"
  "convert""ible" "years in ""business" "award""-winning" "open ""24/7" "free ""delivery" "we ""deliver"
)
for term in "${old[@]}"; do
  count_and_print "$term" "$(grep -rniIF "${GREP_OPTS[@]}" -- "$term" "${SCAN[@]}" 2>/dev/null || true)"
done

echo "== 3. other rental platforms =="
platforms=(
  "\\btu""ro\\b" "\\bget""around\\b" "\\bhyre""car\\b" "\\bzip""car\\b" "\\bher""tz\\b" "\\bav""is\\b"
  "\\bthrif""ty\\b" "\\bkay""ak\\b" "\\bexpe""dia\\b" "\\bprice""line\\b" "\\bair""bnb\\b" "\\bvr""bo\\b"
  "enter""prise rent" "ala""mo rent" "\\bsix""t\\b" "fox rent"" a car"
)
for term in "${platforms[@]}"; do
  count_and_print "$term" "$(grep -rniIP "${GREP_OPTS[@]}" -- "$term" "${SCAN[@]}" 2>/dev/null || true)"
done

echo "== 4. em dash and en dash =="
EM=$(printf '\xe2\x80\x94'); EN=$(printf '\xe2\x80\x93')
count_and_print "em-dash" "$(grep -rnIF --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.netlify -- "$EM" "${SCAN[@]}" 2>/dev/null || true)"
count_and_print "en-dash" "$(grep -rnIF --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.netlify -- "$EN" "${SCAN[@]}" 2>/dev/null || true)"

echo "== 5. contact details (only those in src/site.config.ts) =="
ALLOWED_EMAIL=$(grep -oE "EMAIL = '[^']+'" src/site.config.ts | sed -E "s/EMAIL = '([^']+)'/\1/")
mapfile -t ALLOWED_PHONES < <(grep -oE "display: '[^']+', e164: '[^']+'" src/site.config.ts | sed -E "s/display: '([^']+)', e164: '([^']+)'/\1\n\2/")
emails=$(grep -rnoIE --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.netlify --exclude='*.test.ts' --exclude='*.test.tsx' --exclude-dir=test \
  -- '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' "${SHIP[@]}" 2>/dev/null | grep -vF ":$ALLOWED_EMAIL" || true)
count_and_print "email not in config" "$emails"
phones=$(grep -rnoIE --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.netlify --exclude='*.test.ts' --exclude='*.test.tsx' --exclude-dir=test \
  -- '\(?[0-9]{3}\)?[-. ][0-9]{3}[-. ][0-9]{4}|\+1[0-9]{10}' "${SHIP[@]}" 2>/dev/null || true)
for p in "${ALLOWED_PHONES[@]}"; do phones=$(printf '%s\n' "$phones" | grep -vF ":$p" || true); done
count_and_print "phone not in config" "$phones"
count_and_print "Palm Street house number" "$(grep -rniIE "${GREP_OPTS[@]}" -- '[0-9]+ +palm +st' "${SCAN[@]}" 2>/dev/null || true)"

echo "== 6. approved copy present =="
required=(
  "Rent for less on the Emerald Coast."
  "The price you see is the price you drive."
  "Rent direct from a local fleet, not a counter."
  "BOOKING FEE \$0"
  "No counter, no lot, no fee stack."
  "These dates fill a gap between two trips, so they cost less."
  "Request sent. We confirm your dates by text or email."
  "We use your details only to handle this request."
  "Preview site - bookings open soon."
  "What renters say"
  "We send the exact address when we confirm your trip."
)
for term in "${required[@]}"; do
  n=$(grep -rlIF --exclude-dir=node_modules --exclude-dir=dist -- "$term" src 2>/dev/null | wc -l | tr -d ' ')
  printf '  %-62s %s file(s)\n' "$term" "$n"
  if [ "$n" = "0" ]; then FAIL=1; echo "  MISSING: $term"; fi
done

echo "== 7. preview switch matches netlify.toml =="
preview=$(grep -oE "preview: (true|false)" src/site.config.ts | head -1 | awk '{print $2}')
if grep -qF 'X-Robots-Tag = "noindex, nofollow"' netlify.toml; then header=true; else header=false; fi
printf '  preview=%s noindex-header=%s\n' "$preview" "$header"
if [ "$preview" != "$header" ]; then FAIL=1; echo "  MISMATCH"; fi

echo
if [ "$FAIL" = "0" ]; then echo "AUDIT CLEAN"; else echo "AUDIT FAILED"; fi
exit "$FAIL"
