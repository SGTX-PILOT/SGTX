#!/usr/bin/env python3
"""SGTX — Turso DDL → Prisma schema converter (session 10).

Root-cause fix: 23 tables exist in the Turso production DB but are missing
from the repo's prisma/schema.prisma. The lib code (classification, tariff,
sps, tbt, license, permit, sanctions, jurisdiction-fabric engines) calls
db.<model> against them — with the models absent from the schema, the Prisma
client has no such property and every call silently fails (wrapped in
try/catch) or crashes.

This script reads the DDL extracted from Turso (/tmp/turso-ddl.json) and
converts it to idiomatic Prisma model syntax, ready to append to
prisma/schema.prisma.
"""
import json
import re
import sys

DDL_PATH = "/tmp/turso-ddl.json"

TYPE_MAP = {
    "TEXT": "String",
    "INTEGER": "Int",
    "INT": "Int",
    "REAL": "Float",
    "BOOLEAN": "Boolean",
    "DATETIME": "DateTime",
    "DATE": "DateTime",
    "FLOAT": "Float",
    "BLOB": "Bytes",
}


def parse_column(line):
    """Parse a column definition line from SQLite DDL."""
    line = line.strip().rstrip(",")
    m = re.match(r"^(\w+)\s+([A-Za-z]+)(.*)$", line)
    if not m:
        return None
    name, sqltype, rest = m.group(1), m.group(2).upper(), m.group(3)
    prisma_type = TYPE_MAP.get(sqltype, "String")
    is_null = True  # SQLite default nullable
    if "NOT NULL" in rest.upper():
        is_null = False
    is_pk = "PRIMARY KEY" in rest.upper()
    is_unique = "UNIQUE" in rest.upper()

    default = None
    dm = re.search(r"DEFAULT\s+('(?:[^']*)'|[\-\d.]+|CURRENT_TIMESTAMP|CURRENT_DATE|CURRENT_TIME)\s*($|,)", rest, re.I)
    if dm:
        default = dm.group(1)

    directives = []
    if is_pk:
        # Prisma-level cuid default so db.create() works without explicit ids
        # (DB-level: id is TEXT PRIMARY KEY supplied by client — additive, no DDL change)
        directives.append("@id @default(cuid())")
        if default and default.upper() in ("CURRENT_TIMESTAMP", "CURRENT_DATE", "CURRENT_TIME"):
            # PK with timestamp default — rare; keep @default(now()) instead of cuid
            directives = ["@id @default(autoincrement())" if prisma_type == "Int" else "@id @default(cuid())"]
    else:
        if not is_null:
            pass  # required field in Prisma
        else:
            prisma_type += "?"
        if is_unique:
            directives.append("@unique")
        if default is not None:
            if default.upper() in ("CURRENT_TIMESTAMP", "CURRENT_DATE", "CURRENT_TIME"):
                directives.append("@default(now())")
            else:
                dv = default.strip("'")
                # boolean defaults
                if prisma_type == "Boolean":
                    if dv in ("1", "0", "true", "false", "TRUE", "FALSE"):
                        directives.append(f"@default({'true' if dv in ('1','true','TRUE') else 'false'})")
                elif prisma_type == "Int":
                    directives.append(f"@default({dv})")
                elif prisma_type == "Float":
                    directives.append(f"@default({dv})")
                else:
                    directives.append(f'@default("{dv}")')

    # Prisma doesn't allow @default(now()) together with plain String id etc — handled above
    return name, prisma_type, " ".join(directives)


def convert_ddl(table_name, ddl):
    """Convert one CREATE TABLE statement to a Prisma model block."""
    # Extract body between outer parens
    body_m = re.search(r"\((.*)\)\s*$", ddl, re.S)
    if not body_m:
        # try multiline: CREATE TABLE X (\n ... \n)
        body_m = re.search(r"\(\s*(.*?)\s*\)", ddl, re.S)
        if not body_m:
            return None
    body = body_m.group(1)

    # Split on commas at top level (not inside parens)
    parts = []
    depth = 0
    current = []
    for ch in body:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append("".join(current))
            current = []
        else:
            current.append(ch)
    if current:
        parts.append("".join(current))

    columns = []
    indexes = []
    fks = []
    uniques = []
    for part in parts:
        p = part.strip()
        if p.upper().startswith("PRIMARY KEY"):
            continue
        if p.upper().startswith("FOREIGN KEY"):
            fm = re.search(r"FOREIGN KEY\s*\((\w+)\)\s*REFERENCES\s+(\w+)\s*\((\w+)\)(.*)", p, re.I)
            if fm:
                fks.append((fm.group(1), fm.group(2), fm.group(3), fm.group(4) or ""))
            continue
        if p.upper().startswith("UNIQUE"):
            um = re.search(r"UNIQUE\s*\(([^)]+)\)", p, re.I)
            if um:
                uniques.append([c.strip() for c in um.group(1).split(",")])
            continue
        if p.upper().startswith("CREATE TABLE"):
            continue
        col = parse_column(p)
        if col:
            columns.append(col)

    # Detect inline UNIQUE in column defs -> handled by parse_column
    # Build model text
    lines = [f"model {table_name} {{"]
    for name, ptype, directives in columns:
        if directives:
            lines.append(f"  {name:<32} {ptype:<10} {directives}".rstrip())
        else:
            lines.append(f"  {name:<32} {ptype}".rstrip())
    for uq in uniques:
        if len(uq) == 1:
            continue  # handled per-column
        lines.append(f"  @@unique([{', '.join(uq)}])")
    # FK comments for traceability (Prisma relations added separately if needed)
    for fk_col, fk_table, fk_ref, fk_action in fks:
        action = fk_action.strip()
        comment = f"FK → {fk_table}.{fk_ref}" + (f" {action}" if action else "")
        # find the column line and append comment
        for i, l in enumerate(lines):
            if l.strip().startswith(fk_col):
                if "//" not in l:
                    lines[i] = l.rstrip() + f" // {comment}"
                break
    if fks:
        lines.append(f"  // Relations: add @relation fields when both sides are in the schema")
    lines.append("}")
    return "\n".join(lines)


def main():
    ddl_map = json.load(open(DDL_PATH))
    out = []
    out.append("// ═════════════════════════════════════════════════════════════════════════════════════")
    out.append("// REGULATORY / COMPLIANCE ENGINE TABLES — restored from Turso production DB (session 10)")
    out.append("// Root cause: these tables exist in production (Turso) with live data but were")
    out.append("// missing from the repo schema after the schema-truncation incident. The lib")
    out.append("// engines (classification, tariff, sps, tbt, license, permit, sanctions,")
    out.append("// jurisdiction-fabric, single-window, origin-rule, controlled-goods) reference")
    out.append("// db.<model> against them — restored here verbatim from the Turso DDL so the")
    out.append("// Prisma client resolves them and the features work again.")
    out.append("// ═══════════════════════════════════════════════════════════════════════════════════")
    out.append("")

    for table, ddl in ddl_map.items():
        if not ddl:
            print(f"SKIP {table}: no DDL", file=sys.stderr)
            continue
        model = convert_ddl(table, ddl)
        if model:
            out.append(model)
            out.append("")
        else:
            print(f"WARN {table}: conversion failed", file=sys.stderr)

    result = "\n".join(out)
    with open("/tmp/schema-patch-models.prisma", "w") as f:
        f.write(result)
    print(f"✓ Converted {len(ddl_map)} models → /tmp/schema-patch-models.prisma")
    print(f"  Total lines: {len(result.splitlines())}")


if __name__ == "__main__":
    main()
