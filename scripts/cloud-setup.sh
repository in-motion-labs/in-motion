#!/bin/sh
# Build the two public browser apps from a clean checkout.
set -eu
cd "$(dirname "$0")/.."
unset MOTION_SITE_URL MOTION_METRICS TRAVEL_SITE_URL

for app in web travel; do
  (
    cd "$app"
    npm ci --include=dev --no-audit --no-fund
    npm run build
    npm test
  )
done
