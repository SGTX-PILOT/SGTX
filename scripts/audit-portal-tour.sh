#!/bin/bash
# Session-5 audit portal tour — seeds a demo session per portal and screenshots.
# Usage: bash /home/z/my-project/scripts/audit-portal-tour.sh
set -uo pipefail
BASE="http://localhost:3000"
OUT="docs/evidence/session-5"

seed_session() {
  local portal="$1" tenant_override="${2:-}"
  local body="{\"portal_id\":\"$portal\""
  [ -n "$tenant_override" ] && body="$body,\"tenant_gtid\":\"$tenant_override\""
  body="$body}"
  agent-browser eval "(async () => {
    const r = await fetch('/api/v1/auth/demo-login', {method:'POST', headers:{'Content-Type':'application/json'}, body: '$body'});
    const j = await r.json();
    if (!j.session_token) return 'LOGIN_FAIL: ' + (j.error || JSON.stringify(j).slice(0, 120));
    document.cookie = 'sgtx-session=' + encodeURIComponent(j.session_token) + '; Path=/; Max-Age=3600; SameSite=Lax';
    localStorage.setItem('sgtx-session-token', j.session_token);
    window.__SGTX_CSRF__ = j.csrf_token;
    return 'OK ' + (j.tenant?.legal_name || '') + ' / ' + (j.employee?.role || '');
  })()"
}

visit() {
  local portal="$1" shot="$2" tenant_override="${3:-}"
  echo "=== $portal ==="
  seed_session "$portal" "$tenant_override"
  agent-browser open "$BASE/portal?portal_id=$portal" > /dev/null 2>&1
  sleep 6
  agent-browser wait --load networkidle > /dev/null 2>&1
  agent-browser screenshot "$OUT/$shot" > /dev/null 2>&1
  echo "shot: $shot"
}

visit trader-buyer 06-buyer-portal.png
visit trader-seller 07-seller-portal.png
visit cbr 08-cbr-portal.png
visit bank 09-bank-portal.png
visit pfi 10-pfi-portal.png
visit gov 11-gov-portal.png
visit admin 12-admin-portal.png
visit lab 13-lab-portal.png
visit qc 14-qc-portal.png
visit marketplace-partner 15-mp-portal.png
visit trader-buyer 16-buyer-rotterdam-canonical.png SGTX-EG-TRD-002140-B2C1
echo "TOUR DONE"
