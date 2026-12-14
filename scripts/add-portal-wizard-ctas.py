#!/usr/bin/env python3
"""Add the per-portal 'Join as …' wizard CTA to each portal-workflow component.

Mirrors the verified seller pattern (portal-workflow-seller.tsx):
  - Link import from next/link
  - UserPlus in the lucide import block
  - CTA pill after the 'Open Interactive Workflow' button
"""
import re
import sys

PORTALS = [
    ("buyer", "trader-buyer", "Importer", "blue"),
    ("lsp", "lsp", "LSP", "cyan"),
    ("ship", "ship", "Carrier", "sky"),
    ("lab", "lab", "Laboratory", "indigo"),
    ("qc", "qc", "QC Inspector", "teal"),
    ("cbr", "cbr", "Customs Broker", "amber"),
    ("fin", "bank", "Bank", "emerald"),
    ("pfi", "pfi", "Private Financier", "rose"),
    ("gov", "gov", "Regulator", "yellow"),
    ("adm", "admin", "Platform Admin", "purple"),
    ("mp", "marketplace-partner", "Partner", "fuchsia"),
]

BUTTON_MARK = """            {showFullWorkflow ? <>Collapse Workflow</> : <><Zap className="w-3.5 h-3.5" /> Open Interactive Workflow</>}
          </button>"""

def cta(key: str, role: str, color: str) -> str:
    return (
        BUTTON_MARK
        + f"""
          {{/* PORTAL-WIZARD — this portal's individual onboarding wizard */}}
          <Link
            href="/join?portal={key}"
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-full border border-{color}-400/40 bg-{color}-500/10 hover:bg-{color}-500/25 transition-all"
          >
            <UserPlus className="w-3.5 h-3.5" /> Join as {role}
          </Link>"""
    )

def main() -> int:
    base = "src/app/_components/landing"
    failures = []
    for slug, key, role, color in PORTALS:
        path = f"{base}/portal-workflow-{slug}.tsx"
        with open(path, "r", encoding="utf-8") as fh:
            src = fh.read()
        orig = src

        if 'href="/join?portal=' in src:
            print(f"skip {slug} (CTA already present)")
            continue

        # 1. Link import
        if 'from "next/link"' not in src:
            src = src.replace(
                'import { useState } from "react";',
                'import { useState } from "react";\nimport Link from "next/link";',
                1,
            )
            if 'from "next/link"' not in src:
                failures.append(f"{slug}: could not add Link import")
                continue

        # 2. UserPlus icon
        if "UserPlus" not in src:
            src = src.replace(
                '} from "lucide-react";',
                '  UserPlus,\n} from "lucide-react";',
                1,
            )
            if "UserPlus" not in src:
                failures.append(f"{slug}: could not add UserPlus import")
                continue

        # 3. CTA after the workflow button
        if BUTTON_MARK not in src:
            failures.append(f"{slug}: workflow button marker not found")
            continue
        src = src.replace(BUTTON_MARK, cta(key, role, color), 1)

        if src != orig:
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(src)
            print(f"patched {slug} -> /join?portal={key} ({role})")
        else:
            failures.append(f"{slug}: no changes")

    if failures:
        print("FAILURES:", failures)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
