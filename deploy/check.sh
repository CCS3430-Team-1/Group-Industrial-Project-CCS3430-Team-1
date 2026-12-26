#!/usr/bin/env bash
# Checks a running site from the outside: HTTPS, security headers, content and the API.
# Usage: ./check.sh donate.example.org staff.example.org
# SKIP_VIVA=1 leaves out the check that Viva accepts our merchant ID and API key.
set -uo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 <donation site> <staff site>   (without https://)" >&2
  exit 2
fi
public=$1 staff=$2 failed=0

check() { # name, command...
  if "${@:2}" >/dev/null 2>&1; then echo "ok      $1"; else echo "FAILED  $1"; failed=1; fi
}
status() { [[ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$2")" == "$1" ]]; }
header() { curl -sI --max-time 15 "$1" | tr -d '\r' | grep -iq "^$2"; }

for site in "$public" "$staff"; do
  # curl refuses a certificate that is not valid.
  check "$site: opens over HTTPS" status 200 "https://$site/"
  check "$site: HTTP is redirected" header "http://$site/" "location: https://$site/"
  check "$site: HSTS" header "https://$site/" "strict-transport-security: max-age=31536000"
  check "$site: Content-Security-Policy" header "https://$site/" "content-security-policy: .*frame-ancestors 'none'"
  check "$site: X-Content-Type-Options" header "https://$site/" "x-content-type-options: nosniff"
  check "$site: Referrer-Policy" header "https://$site/" "referrer-policy: strict-origin-when-cross-origin"
  check "$site: API and database are up" status 200 "https://$site/api/v1/health"
done
check "page content in English" status 200 "https://$public/api/v1/content?locale=en"
check "page content in Greek" status 200 "https://$public/api/v1/content?locale=el"
check "donations are closed without a login" status 401 "https://$staff/api/v1/admin/donations"
if [[ -z "${SKIP_VIVA:-}" ]]; then
  check "Viva accepts the merchant ID and API key" status 200 "https://$public/api/v1/webhooks/viva"
fi

if [[ $failed -eq 0 ]]; then echo "All good."; else echo "Something is wrong, see docs/deployment.md, \"If something is wrong\"."; fi
exit $failed
