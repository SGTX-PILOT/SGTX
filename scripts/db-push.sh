#!/bin/bash
cd /home/z/my-project
: "${TURSO_AUTH_TOKEN:?TURSO_AUTH_TOKEN env var required (hardcoded token was revoked — 401)}"
export DATABASE_URL="libsql://sgtx-fortleem.aws-us-east-1.turso.io?authToken=$TURSO_AUTH_TOKEN"
# Use prisma with the adapter via npx
npx prisma db push --schema prisma/schema.prisma --accept-data-loss 2>&1
