#!/usr/bin/env bash
# CERT-32: Secrets scan — rejects committed credentials.
# Invoked by CI (`.github/workflows/ci.yml`) AND by `bun run cert:secrets-scan`.
# Exits non-zero if any source file contains a credential literal.

set -e
cd "$(dirname "$0")/../.."

echo "=== CERT-32 Secrets Scan ==="

# 1. Turso JWT literal
if rg -n 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9\.eyJhIjoicnci' \
        --type-add 'cfg:*.{ts,js,json,sh,env}' -t cfg \
        src/ prisma.config.ts 2>/dev/null; then
  echo "::error::CERT-32 FAIL: Turso JWT literal found in source."
  exit 1
fi

# 2. GitHub PAT
if rg -n 'ghp_[A-Za-z0-9]{36}' src/ prisma.config.ts 2>/dev/null; then
  echo "::error::CERT-32 FAIL: GitHub PAT literal found in source."
  exit 1
fi

# 3. Vercel token
if rg -n 'vcp_[A-Za-z0-9]{40,}' src/ prisma.config.ts 2>/dev/null; then
  echo "::error::CERT-32 FAIL: Vercel token literal found in source."
  exit 1
fi

# 4. AWS access key
if rg -n 'AKIA[0-9A-Z]{16}' src/ prisma.config.ts 2>/dev/null; then
  echo "::error::CERT-32 FAIL: AWS access key literal found in source."
  exit 1
fi

# 5. TradeTrust verifier shared secret literal (CERT-33)
# The secret must be resolved from env or the verifier's .env file — never
# hardcoded in source. This pattern catches any 64-hex-char literal assigned
# to the shared-secret variable in .ts/.js source files (excluding .env files
# which are the legitimate storage location).
if rg -n 'SGTX_TRADETRUST_VERIFIER_SHARED_SECRET\s*[?:=]+\s*"[a-f0-9]{64}"' \
        --type-add 'src:*.{ts,tsx,js,jsx}' -t src \
        src/ 2>/dev/null; then
  echo "::error::CERT-33 FAIL: TradeTrust verifier shared-secret literal found in source code."
  echo "   The secret must be read from env or mini-services/tradetrust-verifier/.env — never hardcoded."
  exit 1
fi

# 6. Direct 64-hex-char secret literal in trustvc-adapter (belt-and-suspenders)
if rg -n '"bf3507908daa1bf154ec62e184fe58e48fe38b49fa30645f521948d854ca5655"' \
        --type-add 'src:*.{ts,tsx,js,jsx}' -t src \
        src/ 2>/dev/null; then
  echo "::error::CERT-33 FAIL: Known-leaked verifier secret literal found in source."
  exit 1
fi

echo "✅ CERT-32/33: no credential literals found in source."
