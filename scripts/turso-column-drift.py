#!/usr/bin/env python3
"""SGTX — comprehensive schema ↔ Turso column-level drift auditor (session 10).

Detects EVERY column-level drift between prisma/schema.prisma and the Turso
production DB: schema columns missing on Turso (breaks SELECTs — the
RoadCorridor.totalDistanceKm class of bug) and Turso-only columns (safe for
reads; only an INSERT-without-default issue).

Generates the exact ALTER TABLE statements to reconcile Turso.
"""
import json
import re
import urllib.request

env = open("/home/z/my-project/.env").read()
TURSO_TOKEN = [l.split("=", 1)[1] for l in env.splitlines() if l.startswith("TURSO_AUTH_TOKEN=")][0]
TURSO_URL = "https://sgtx-fortleem.aws-us-east-1.turso.io/v2/pipeline"


def _turso_call(requests, timeout=60):
    body = json.dumps({"requests": requests}).encode()
    req = urllib.request.Request(
        TURSO_URL, data=body,
        headers={"Authorization": "Bearer " + TURSO_TOKEN, "Content-Type": "application/json"},
        method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read())


def turso_query(sql):
    d = _turso_call([{"type": "execute", "stmt": {"sql": sql}}])
    r = d["results"][0]
    if r["type"] != "ok":
        raise RuntimeError(str(r.get("error", {}).get("message"))[:200])
    res = r["response"]["result"]
    return [[c["value"] for c in row] for row in res.get("rows", [])]


def turso_table_columns_batch(tables):
    """Fetch pragma_table_info for MANY tables in batched pipeline calls.
    Returns {table: [colnames]}."""
    out = {}
    BATCH = 40
    for i in range(0, len(tables), BATCH):
        chunk = tables[i:i + BATCH]
        reqs = [{"type": "execute", "stmt": {"sql": "SELECT name FROM pragma_table_info('" + t + "')"}}
                for t in chunk]
        d = _turso_call(reqs, timeout=90)
        for t, r in zip(chunk, d["results"]):
            if r["type"] == "ok":
                res = r["response"]["result"]
                out[t] = [row[0]["value"] for row in res.get("rows", [])]
            else:
                out[t] = None
    return out


# ── Parse Prisma schema ──
schema = open("/home/z/my-project/prisma/schema.prisma").read()

# Extract model blocks with @@map awareness
model_blocks = re.findall(r"^model (\w+) \{(.*?)^\}", schema, re.M | re.S)
models = {}
for name, body in model_blocks:
    mapped = re.search(r'@@map\("(\w+)"\)', body)
    table = mapped.group(1) if mapped else name
    cols = {}
    for line in body.splitlines():
        line = line.strip()
        # skip directives/comments/relation-only fields
        if not line or line.startswith("//") or line.startswith("@@") or line.startswith("///"):
            continue
        m = re.match(r"^(\w+)\s+([A-Za-z\?\[\]]+)(.*)$", line)
        if not m:
            continue
        fname, ftype, rest = m.group(1), m.group(2), m.group(3)
        # Skip Prisma relation fields (they have @relation and no DB column)
        if "@relation" in rest:
            continue
        is_id = "@id" in rest or "@primaryKey" in rest
        is_unique = "@unique" in rest or (is_id and "@default" not in rest)
        # Prisma scalar types → SQLite DDL types
        base = ftype.rstrip("?[]")
        SCALAR_TYPES = {"String", "Int", "Float", "Boolean", "DateTime", "Json", "Bytes", "Decimal", "BigInt"}
        # CRITICAL: non-scalar base type = IMPLICIT RELATION field (no @relation
        # directive) — has NO DB column. Must skip or we generate phantom ALTERs.
        if base not in SCALAR_TYPES:
            continue
        sqltype = {
            "String": "TEXT", "Int": "INTEGER", "Float": "REAL",
            "Boolean": "BOOLEAN", "DateTime": "DATETIME", "Json": "TEXT",
            "Bytes": "BLOB", "Decimal": "REAL", "BigInt": "INTEGER",
        }.get(base, "TEXT")
        nullable = ftype.endswith("?")
        # has default?
        has_default = "@default" in rest
        cols[fname] = {
            "sqltype": sqltype, "nullable": nullable, "is_id": is_id,
            "has_default": has_default or is_id,  # ids always have client default (cuid)
        }
    models[table] = {"model": name, "cols": cols}

print(f"Schema models parsed: {len(models)}")

# ── Get Turso table columns ──
turso_tables = set(r[0] for r in turso_query(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_turso_%'"))

missing_tables = sorted(set(models.keys()) - turso_tables)
extra_tables = sorted(turso_tables - set(models.keys()))
print(f"Turso tables: {len(turso_tables)} | missing tables: {len(missing_tables)} | extra: {len(extra_tables)}")

# ── Column-level drift per table ──
alters = []
missing_col_report = []
extra_col_report = []
checked = 0
common_tables = sorted(set(models.keys()) & turso_tables)
print(f"Fetching column info for {len(common_tables)} tables (batched)...")
turso_cols_map = turso_table_columns_batch(common_tables)
for table in common_tables:
    checked += 1
    info = models[table]
    if turso_cols_map.get(table) is None:
        print(f"  WARN {table}: pragma failed")
        continue
    turso_colnames = set(turso_cols_map[table])
    schema_colnames = set(info["cols"].keys())
    missing_on_turso = schema_colnames - turso_colnames
    extra_on_turso = turso_colnames - schema_colnames
    for col in sorted(missing_on_turso):
        c = info["cols"][col]
        if col in ("trade", "steps", "manifest", "transportGraph", "driver", "vehicle", "graph"):
            continue  # pure relation fields already skipped, but belt+braces
        # NOT NULL columns need a DEFAULT to ALTER ADD on SQLite
        if c["nullable"] or c["has_default"] or c["is_id"]:
            nulls = ""
            default = ""
            if not c["nullable"]:
                # required column: give type-appropriate default
                default = {
                    "TEXT": " ''", "INTEGER": " 0", "REAL": " 0.0",
                    "BOOLEAN": " false", "DATETIME": " CURRENT_TIMESTAMP",
                }.get(c["sqltype"], " ''")
            alters.append(f'ALTER TABLE "{table}" ADD COLUMN "{col}" ' + c["sqltype"] + default + ";")
            missing_col_report.append(f"{table}.{col} ({c['sqltype']}{' NOT NULL' if not c['nullable'] else ''})")
        else:
            # NOT NULL without default — needs explicit default; use zero-value
            default = {"TEXT": " ''", "INTEGER": " 0", "REAL": " 0.0",
                       "BOOLEAN": " false", "DATETIME": " CURRENT_TIMESTAMP"}.get(c["sqltype"], " ''")
            alters.append(f'ALTER TABLE "{table}" ADD COLUMN "{col}" ' + c["sqltype"] + " NOT NULL DEFAULT" + default + ";")
            missing_col_report.append(f"{table}.{col} ({c['sqltype']} NOT NULL + default)")
    for col in sorted(extra_on_turso):
        extra_col_report.append(f"{table}.{col}")

print(f"\nColumn drift checked on {checked} tables:")
print(f"  Schema columns MISSING on Turso: {len(missing_col_report)}")
for c in missing_col_report[:60]:
    print(f"    - {c}")
print(f"  Turso-only columns (harmless for reads): {len(extra_col_report)}")
for c in extra_col_report[:20]:
    print(f"    + {c}")

open("/tmp/turso-column-alters.sql", "w").write("\n".join(alters))
json.dump({"missing_tables": missing_tables, "extra_tables": extra_tables,
           "missing_cols": missing_col_report, "extra_cols": extra_col_report},
          open("/tmp/turso-column-drift.json", "w"), indent=1)
print(f"\n✓ {len(alters)} ALTER statements → /tmp/turso-column-alters.sql")
