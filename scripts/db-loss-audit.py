#!/usr/bin/env python3
"""SGTX data-loss audit: compares live DB vs safety snapshot row-by-row.
Flags any table missing from the live DB or with FEWER rows than the snapshot."""
import sqlite3, sys

def audit(path, label):
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    tables = [r[0] for r in con.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
    counts = {}
    for t in tables:
        counts[t] = con.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
    con.close()
    return counts

cur = audit("db/custom.db", "current")
snap = audit("db/backups/safety-snapshot.db", "snapshot")

losses = []
for t, n in snap.items():
    if t not in cur:
        losses.append(f"MISSING TABLE {t} (snapshot rows: {n})")
    elif cur[t] < n:
        losses.append(f"{t}: {n} -> {cur[t]} (lost {n - cur[t]})")

gains = [f"{t}(+{cur[t] - snap.get(t, 0)})" for t in cur if cur[t] > snap.get(t, 0)]

print(f"CURRENT : {len(cur)} tables / {sum(cur.values())} rows")
print(f"SNAPSHOT: {len(snap)} tables / {sum(snap.values())} rows")
if losses:
    print("LOSSES  :")
    for l in losses: print(f"  ✗ {l}")
    sys.exit(1)
else:
    print("LOSSES  : NONE — every snapshot table exists, no row count decreased")
print(f"GAINS   : {', '.join(gains) if gains else '(none)'}")
# integrity
con = sqlite3.connect("db/custom.db")
print("INTEGRITY:", con.execute("PRAGMA integrity_check").fetchone()[0])
