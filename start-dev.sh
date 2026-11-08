#!/bin/bash
# SGTX dev launcher — with pre-boot DB ensure (root-cause fix 2026-11-08).
# Before each (re)start, ensure-db.sh guarantees db/custom.db exists by
# restoring from the durable git-committed safety-snapshot when the sandbox
# recycle has wiped it. This closes the window where the auto-hydrate
# (instrumentation.ts) would bail with "tenant-table-missing" because the
# file was absent. Belt-and-braces alongside the in-process hydrate.
cd /home/z/my-project
while true; do
  bash scripts/ensure-db.sh >> /home/z/my-project/dev.log 2>&1 || true
  ./node_modules/.bin/next dev -p 3000 > /home/z/my-project/dev.log 2>&1
  echo "[$(date)] Next died, restarting in 3s..." >> /home/z/my-project/dev.log
  sleep 3
done
