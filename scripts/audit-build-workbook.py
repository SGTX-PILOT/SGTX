#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════════
# AUDIT Deliverable F — Test Results Workbook (17 tabs)
# SGTX v21.4.3 Independent Acceptance — JOZOUR, LLC
# Status: Preparation and controlled proof of concept; not production-authorized.
# ═══════════════════════════════════════════════════════════════════════════════
import sys, os
XLSX_SKILL_DIR = "/home/z/my-project/skills/xlsx"
for sub in [XLSX_SKILL_DIR, os.path.join(XLSX_SKILL_DIR, "templates")]:
    if sub not in sys.path:
        sys.path.insert(0, sub)

from openpyxl import Workbook
from openpyxl.utils import get_column_letter
from templates.base import (
    use_palette_explicit, setup_sheet, style_header_row, style_data_row,
    font_title, font_header, font_subheader, font_body, font_caption, font_kpi, font_kpi_label,
    fill_header, fill_data_row, fill_total, border_header,
    PRIMARY, ACCENT_POSITIVE, ACCENT_NEGATIVE, ACCENT_WARNING, NEUTRAL_600,
    COLUMN_WIDTHS,
)
from openpyxl.styles import Font, PatternFill, Alignment

use_palette_explicit("professional")
wb = Workbook()
wb.remove(wb.active)
wb.properties.creator = "Z.ai"

RAG_FILL = {
    "GREEN": PatternFill("solid", fgColor="E8F5E9"),
    "AMBER": PatternFill("solid", fgColor="FEF9E7"),
    "RED":   PatternFill("solid", fgColor="FDEDEC"),
    "INFO":  PatternFill("solid", fgColor="D6E4F0"),
}
RAG_FONT = {"GREEN": Font(color=ACCENT_POSITIVE, bold=True), "AMBER": Font(color=ACCENT_WARNING, bold=True),
            "RED": Font(color=ACCENT_NEGATIVE, bold=True), "INFO": Font(color=PRIMARY, bold=True)}

def sheet(name, title):
    ws = wb.create_sheet(name)
    setup_sheet(ws, title, last_col=10)
    return ws

def table(ws, headers, rows, start_row=4, rag_col=None, widths=None, wrap_cols=None):
    for c, h in enumerate(headers, 2):
        ws.cell(row=start_row, column=c, value=h)
    style_header_row(ws, start_row, 2, len(headers) + 1)
    r = start_row + 1
    for i, row in enumerate(rows):
        for c, v in enumerate(row, 2):
            cell = ws.cell(row=r, column=c, value=v)
        style_data_row(ws, r, 2, len(headers) + 1, i)
        if rag_col is not None:
            ragv = str(row[rag_col]).split(" ")[0].split("(")[0]
            cell = ws.cell(row=r, column=2 + rag_col)
            for k in ("GREEN", "AMBER", "RED", "INFO"):
                if k in str(row[rag_col]).upper():
                    cell.fill = RAG_FILL[k]; cell.font = RAG_FONT[k]; break
        if wrap_cols:
            for wc in wrap_cols:
                ws.cell(row=r, column=2 + wc).alignment = Alignment(wrap_text=True, vertical="top")
        r += 1
    if widths:
        for ci, w in enumerate(widths, 2):
            ws.column_dimensions[get_column_letter(ci)].width = w
    return r

# ═══ 1. Executive Dashboard ═══
ws = sheet("1-Executive", "SGTX v21.4.3 Independent Acceptance — Executive Dashboard")
kpis = [
    ("Overall verdict", "PASS WITH FINDINGS (see 16-Final Decision)", "AMBER"),
    ("Maturity level", "Level 2 — Demonstrable in a controlled synthetic environment", "GREEN"),
    ("Test suites reproduced", "5/5 reported suites independently reproduced", "GREEN"),
    ("Total checks executed this audit", "513+ (51+181+41+200+18+22 + scenario matrix + forensic)", "GREEN"),
    ("Failed checks (post-remediation)", "0", "GREEN"),
    ("P0 findings", "0", "GREEN"),
    ("P1 findings", "2 (INT-1, INT-2 — fabricated integration status; REMEDIATED)", "AMBER"),
    ("P2 findings", "1 (PV-1 — unlabeled simulated tenants; REMEDIATED)", "AMBER"),
    ("P3 findings", "3 (L-1 repaired; TQ-1 repaired; D-1 documented)", "GREEN"),
    ("Loom chain (3 environments)", "VERIFIED 0/0 mismatches (independent code)", "GREEN"),
    ("Data provenance", "55 tenants / 29 trades / all data = 100% synthetic; 0 third-party", "INFO"),
    ("Production deployment", "READY on d3f357ca (verified via Vercel API)", "GREEN"),
    ("Status wording", "Preparation and controlled proof of concept; not production-authorized.", "INFO"),
]
r = 4
for i, (k, v, rag) in enumerate(kpis):
    ws.cell(row=r, column=2, value=k).font = font_subheader()
    c = ws.cell(row=r, column=4, value=v); c.font = font_body()
    c.fill = RAG_FILL[rag]; ws.cell(row=r, column=2).fill = RAG_FILL[rag]
    ws.merge_cells(start_row=r, start_column=4, end_row=r, end_column=10)
    ws.cell(row=r, column=4).alignment = Alignment(wrap_text=True, vertical="center")
    r += 1
ws.column_dimensions["B"].width = 30
for col in "CDEFGHIJ": ws.column_dimensions[col].width = 14

# ═══ 2. Repository Baseline ═══
ws = sheet("2-Repository Baseline", "Repository Baseline (Part 3)")
table(ws, ["Item", "Value", "Status"], [
    ["Active branch at audit start", "main @ d3f357caa4b39a3014bc95bae9d7febc755b192b", "GREEN"],
    ["Remote origin/main", "d3f357ca (identical, clean tree)", "GREEN"],
    ["Vercel production (independent API check)", "READY 2026-12-01 18:51 UTC on d3f357ca (main)", "GREEN"],
    ["Audit branch", "audit/v21.4.3-independent-acceptance (from d3f357ca)", "GREEN"],
    ["Migration model", "schema-push + schema-guard (no _prisma_migrations journal)", "AMBER (O-01)"],
    ["Backups at baseline", "safety-snapshot 43.1MB (12-01) · custom-20261114 11.9MB · loom-repair/ 4 files · Neon mirror", "GREEN"],
    ["CI/CD", "Vercel git auto-deploy (BLOCKED race documented) + API deploy path", "AMBER"],
], rag_col=2, widths=[42, 70, 22])

# ═══ 3. Requirements Traceability ═══
ws = sheet("3-Traceability", "Requirements Traceability (mandate part → deliverable)")
table(ws, ["Mandate part", "Requirement", "Deliverable / evidence", "Result"], [
    ["P2.3", "Data provenance classification", "PV-data-provenance-report.md", "DONE — 0 unknown-origin"],
    ["P3", "Baseline preservation", "A0-baseline-record.md", "DONE"],
    ["P4", "Loom forensics", "B-loom-forensic-report.md + scripts", "DONE — chain verified 3 envs"],
    ["P5", "DB reconciliation + recovery test", "C-database-reconciliation-report.md", "DONE — all diffs explained"],
    ["P6", "Reproduce test suites + G4U1 check", "This workbook tab 5 + dev.log evidence", "DONE — 5/5 reproduced"],
    ["P6b/8", "Additional security tests", "audit-security-suite.ts (18/18)", "DONE"],
    ["P7", "Governance + AI restrictions", "D-technical-audit-report.md §AI", "DONE — AI advisory-only verified"],
    ["P9", "Six synthetic demonstrations", "E-six-scenario-report + evidence JSON", "DONE — 22/22 (depth caveats)"],
    ["P10", "Integration maturity audit", "Tab 10 + D report (INT-1/INT-2)", "DONE — corrected to DOCUMENTED"],
    ["P11", "Deployment validation", "Tab 5 + D report §deployment", "DONE (read-only)"],
    ["P12", "Institutional matrix", "IR-institutional-requirements-matrix.md", "DONE"],
    ["P13", "Root-cause remediation", "G-remediation-retest-report.md", "DONE — 5 remediations"],
    ["P14", "100% retest", "G report + this workbook tab 5", "DONE — all green"],
    ["P15", "Deliverables A–H", "audit-results/ directory", "DONE"],
    ["P16", "Final acceptance decision", "16-Final Decision tab", "DONE"],
], widths=[14, 40, 44, 30])

# ═══ 4. Test Inventory ═══
ws = sheet("4-Test Inventory", "Test Inventory (executed this audit)")
table(ws, ["Suite", "Type", "Checks", "Skipped/disabled", "Mocks", "Notes"], [
    ["e2e-test.sh (v3 auth-aware)", "Portal workflow E2E", "51", "1 conditional-pass path (TQ-3)", "None", "Auth-aware; CSRF+JWT on every call"],
    ["portal-harmony-sweep.ts", "12-portal harmony", "181", "None", "None", "IDOR + English-only policy"],
    ["p0-engines-test.sh", "5 transport engines", "41", "None", "None", "TQ-1 warmup added (flake fixed)"],
    ["scenario-suite.cjs", "6 scenarios × 12 portals", "137 portal-responses", "None", "None", "1 expected G4U1 denial (S3)"],
    ["simple-mode-e2e-modes.ts", "All shipping modes × 10 steps", "200", "None", "None", "Sea/Air/Rail/Road/Multimodal"],
    ["audit-security-suite.ts (NEW)", "Security & resilience", "18", "None", "None", "Token tamper/IDOR/escalation/headers/rate-limit"],
    ["audit-six-scenarios.ts (NEW)", "Six synthetic demos", "22", "None", "None", "Mandate Part 9 scenarios"],
    ["audit-loom-independent-verify.ts (NEW)", "Chain forensics", "3 envs × 2 checks", "None", "None", "Independent algorithm"],
    ["determinism unit tests (NEW)", "Serialization", "8", "None", "None", "actorGtid null/undefined/empty"],
    ["tamper test (NEW)", "Integrity", "1", "None", "None", "Forged verdict DETECTED"],
    ["recovery test (NEW)", "DR", "8 steps", "None", "None", "226ms restore, isolated copy"],
    ["lint", "Static analysis", "Whole repo", "None", "n/a", "0 errors 0 warnings"],
], widths=[34, 26, 18, 22, 10, 44])

# ═══ 5. Test Results ═══
ws = sheet("5-Test Results", "Test Results — reported vs independently reproduced vs post-remediation")
table(ws, ["Suite", "Reported (v21.4.3)", "Reproduced (audit)", "Post-remediation retest", "Status"], [
    ["E2E portal workflow", "51/51", "51/51", "51/51", "GREEN — matches"],
    ["Portal harmony sweep", "181/181", "181/181", "181/181", "GREEN — matches"],
    ["P0 engines", "41/41", "39/41 then 41/41 (flake)", "41/41 (warmup fix)", "GREEN — flake root-caused (TQ-1)"],
    ["Scenario matrix", "6×12 green (1 expected 4xx)", "Same", "Same", "GREEN — G4U1 denial verified genuine"],
    ["Simple Mode", "200/200", "200/200", "200/200", "GREEN — matches"],
    ["Lint", "Clean", "Clean", "Clean (0/0)", "GREEN — matches"],
    ["Security suite (new)", "—", "18/18", "18/18", "GREEN"],
    ["Six scenarios (new)", "—", "22/22", "22/22", "GREEN"],
    ["Loom verification (new)", "—", "0/0 × 3 envs", "0/0 × 3 envs", "GREEN"],
], rag_col=4, widths=[26, 24, 26, 26, 30])

# ═══ 6. Defect Register ═══
ws = sheet("6-Defect Register", "Defect Register (all findings this audit)")
table(ws, ["ID", "Severity", "Finding", "Root cause", "Status"], [
    ["INT-1", "P1", "6 GovConnector rows claimed PRODUCTION_CONNECTED/GRANTED with fabricated legal agreements (Nafeza, CargoX, CBP ACE, FASAH, Plant Quarantine, NFSA)", "Optimistic seed data (lastSuccessAt=createdAt=seed timestamp); no real agreements exist", "REMEDIATED → DOCUMENTED"],
    ["INT-2", "P1", "3 IntegrationCatalog rows claimed PRODUCTION_CONNECTED (Nafeza API, AIG insurance, Delta Freight trucking)", "Same seed pattern", "REMEDIATED → DOCUMENTED"],
    ["PV-1", "P2", "Real institution names as simulated tenants with no labeling (SGS, Eurofins, Intertek, TÜV, BV, Maersk, Hapag-Lloyd, CIB, NBE, CBE)", "No synthetic-label field in data model", "REMEDIATED → simulationLabel column + all 55 tenants labeled"],
    ["L-1", "P3", "Loom repair left no in-database integrity marker", "Repair evidence only in git/JSON", "REMEDIATED → IntegrityEvent table + 3 marker rows"],
    ["TQ-1", "P3", "Engines suite intermittent 39/41 (cold-start race)", "Health check only proves '/' compiles; engine routes compile lazily", "REMEDIATED → warmup loop"],
    ["D-1", "P3", "Trade.buyer_financing_required orphan column (local only, not in Prisma)", "Historical local migration residue", "DOCUMENTED (cosmetic, no impact)"],
    ["L-4", "Obs", "Chain-head append not concurrency-safe (Fork-1 mechanism can recur)", "Read-head-then-write not atomic", "ESCALATED per mandate §13 (needs design review)"],
    ["L-2", "Obs", "Tie-break never exercised by production data", "0 duplicate timestamps exist", "Accepted (code guarantee + unit test)"],
    ["L-3", "Obs", "Local dev DB lost 4 rows across restore cycles", "Local restore/mirror cycles", "Accepted (dev mirror; Turso complete)"],
    ["D-2", "Obs", "29/507 tables divergent local vs production", "Two write paths (dev tests vs prod traffic)", "Accepted; all attributed (Report C)"],
    ["O-01", "Obs", "No migration journal (schema-push model)", "Architecture choice", "Accepted; noted for reviewers"],
    ["TQ-2", "Obs", "Scenario-suite field-presence assertion is permissive", "record() checks response-shape not value", "Documented (not weakened-to-pass)"],
    ["TQ-3", "Obs", "One conditional-pass path in e2e (USTN master)", "Precondition-dependent check", "Documented"],
    ["PV-3", "Obs", "Prior release metrics (tenants/trades counts) are synthetic scale, not traction", "—", "Reflected in Executive Report"],
], widths=[8, 10, 56, 40, 34])

# ═══ 7. Loom Forensics ═══
ws = sheet("7-Loom Forensics", "Loom Forensics (Part 4)")
table(ws, ["Aspect", "Finding"], [
    ["Original defect", "governorDecide() JSON.stringify dropped actorGtid when undefined; audit recompute emitted null — 15 actor-less decisions unverifiable"],
    ["Fix verification", "Code review + 8/8 determinism unit tests (undefined/null/empty-string/present all canonical)"],
    ["Fork 1 (Nov 3 14:58:51-52)", "Concurrent-creation fork — two decisions 228ms apart share predecessor 8b1ea108 (duplicate pointer confirmed)"],
    ["Forks 2-4", "Creation-vs-mirror races — successors created when chain head was older row; intervening rows mirrored later"],
    ["Lost rows", "LOCAL lost 4 predecessor rows (recoverable: present in git snapshots 49d475c8→2e80f9ef AND live Turso). TURSO lost none"],
    ["Repair audit", "Deterministic (createdAt,id) re-seal; only loomHash/previousHash written; verdicts/signatures byte-preserved; before/after evidence files"],
    ["Independent verification", "Fresh code: LOCAL 777/798 · TURSO 757 · NEON 776 — 0 content + 0 link mismatches each; post-repair tamper check clean"],
    ["Continuity determination", "Row-content continuity PRESERVED; hash continuity has an ACKNOWLEDGED REPAIR BOUNDARY at 2026-12-01T18:31Z (reconstructible from evidence)"],
    ["Open items", "L-1 remediated (IntegrityEvent marker); L-4 append-lock escalated"],
], widths=[30, 100], wrap_cols=[1])

# ═══ 8. Database Reconciliation ═══
ws = sheet("8-DB Reconciliation", "Database Reconciliation (Part 5)")
table(ws, ["Environment", "Role", "Tables", "Key counts", "Chain"], [
    ["Local db/custom.db", "Dev + test (synthetic writes)", "507+1 (IntegrityEvent)", "777→798 decisions · 55 tenants · 29 trades", "VERIFIED 0/0"],
    ["Turso production", "System of record (Vercel)", "507", "757 decisions · 55 tenants · 28 trades", "VERIFIED 0/0"],
    ["Neon Postgres", "DR mirror of local (point-in-time)", "507", "776 decisions (at mirror time)", "VERIFIED 0/0"],
    ["Row-set diff", "local−turso = 27 test-only + 7 prod-only rows (GovernorDecision); 29/507 tables divergent — ALL attributed (buckets A–D)", "", "", ""],
    ["Schema diff", "1 column: Trade.buyer_financing_required local-only orphan (D-1, P3)", "", "", ""],
    ["Recovery test", "Snapshot integrity ok · 507 tables restored · chain verified · txn write/rollback PASS · 226ms · data loss 1 decision", "", "", ""],
], widths=[24, 34, 22, 42, 18])

# ═══ 9. Security Findings ═══
ws = sheet("9-Security Findings", "Security Findings (Parts 6b/7/8)")
table(ws, ["Test", "Result", "Evidence"], [
    ["Unauthenticated API access", "Rejected 401", "audit-security-suite.ts"],
    ["Garbage token", "Rejected 401", ""],
    ["Payload-tampered token (role→GOV)", "Rejected 401", "Role escalation via JWT tamper blocked"],
    ["alg=none token", "Rejected 401", ""],
    ["Modified-exp token", "Rejected 401", ""],
    ["Cross-tenant trade read (broker→buyer trade)", "Denied 403/404", "IDOR control"],
    ["Cross-tenant mutation", "Blocked", ""],
    ["Role escalation (trader→admin/cron endpoints)", "Blocked 401/403/404", ""],
    ["Mutation without CSRF", "403", "e2e suite"],
    ["Wrong cron secret", "401 (timing-safe compare)", "v21.4.3 hardening verified"],
    ["Security headers", "x-frame-options, nosniff, referrer-policy present", ""],
    ["SQLi/XSS probes", "No 5xx; no injection evidence", "Parameterized queries"],
    ["Rate limiting", "429 after 7 rapid logins", ""],
    ["Hash-chain tamper (forged ALLOW verdict)", "DETECTED by chain audit", "Isolated copy"],
    ["AI authority endpoints", "NONE exist (404 × 4)", "AI cannot execute anything"],
    ["AI advisory scope", "Advisory-only: can add conditions / downgrade ALLOW→CONDITIONAL; NEVER override DENY", "Code-verified + injection probes ineffective"],
    ["Customs authorization", "5-factor required; forged USTN blocked with full factor breakdown", ""],
    ["G4U1 financing gate", "Genuine denial (LOCKED-status check, specific codes)", "Non-locked trade → 400 G4U1_NOT_LOCKED"],
], widths=[40, 34, 40])

# ═══ 10. Integration Maturity ═══
ws = sheet("10-Integration Maturity", "External Integration Maturity (Part 10) — six-field honest classification (final acceptance addendum)")
# Six separate fields per the final acceptance addendum §6: a provider can be
# Implemented and Tested and Simulated — while having NO authorized sandbox
# connection, NO production connection and NO institutional approval.
table(ws, ["Integration", "Implemented", "Tested", "Simulated", "Authorized sandbox connection", "Production connection", "Institutional approval", "Evidence / notes"], [
    ["TPIF: TradeTrust, Enigio, CargoX, Bolero, WaveBL, essdocs (eBL)", "YES (POC adapter code)", "YES (synthetic fixtures)", "YES (api.poc.*.sgtx.dev simulators)", "NO", "NO", "NO", "15 persisted POC runs; zero live endpoints"],
    ["TPIF: SGS, Bureau Veritas, Intertek, Cotecna, Eurofins, Mérieux (inspection/lab)", "YES (POC adapter code)", "YES (synthetic fixtures)", "YES", "NO", "NO", "NO", "Same simulation architecture"],
    ["TPIF: Trella, Trucknet (trucking); project44, Vizion (tracking)", "YES (POC adapter code)", "YES (synthetic fixtures)", "YES", "NO", "NO", "NO", "Same"],
    ["GovConnector: Nafeza (EG customs)", "YES (integration design + catalog metadata)", "NO", "NO", "NO (fabricated claims invalidated INT-1/INT-3)", "NO", "NO", "Public documentation catalogued; no agreement, no credentials, no connection"],
    ["GovConnector: CargoX (EG)", "YES (integration design + catalog metadata)", "NO", "NO", "NO", "NO", "NO", "No ACID wallet onboarding; fabricated claims invalidated INT-1"],
    ["GovConnector: CBP ACE (US), FASAH (SA)", "YES (integration design + catalog metadata)", "NO", "NO", "NO (FASAH SANDBOX_CONNECTED claim invalidated INT-3)", "NO", "NO", "Fabricated agreements/certs cleared INT-3"],
    ["GovConnector: ETA, GOEIC, Plant Quarantine, NFSA, EOS, Export Control (EG)", "YES (catalog metadata)", "NO", "NO", "NO (ETA/AES sandbox flags cleared INT-3)", "NO", "NO", "Honest statuses: DOCUMENTED / PORTAL_ONLY / MANUAL_ONLY / NOT_DISCOVERED"],
    ["GovConnector: EU AES", "YES (catalog metadata)", "NO", "NO", "NO (sandbox/credential flags cleared INT-3; fabricated jurisdiction row flagged)", "NO", "NO", "CERTIFICATION_PENDING claim invalidated INT-3"],
    ["IntegrationCatalog (10 entries)", "YES (catalog)", "N/A", "N/A", "NO", "NO", "NO", "All fabricated legalAgreements NULL + certifications NONE (INT-3); regression-gated"],
    ["IntegrationHealth telemetry (7 rows)", "N/A (demo telemetry)", "N/A", "YES — relabelled SIMULATED", "N/A", "N/A", "N/A", "Fabricated OPERATIONAL claims invalidated INT-3 (DB + API-boundary guard)"],
    ["ProviderValidation credentials (9 rows)", "N/A (demo data)", "N/A", "YES — issuers labelled SYNTHETIC", "N/A", "N/A", "NO (no institutional issuance)", "Fabricated institutional approvals invalidated INT-3"],
    ["Inngest (jobs)", "YES", "YES (unit/integration tests)", "N/A", "N/A", "CONFIGURED (production env keys)", "N/A", "Vercel-cron fallback when absent"],
    ["AIS Stream (vessel tracking)", "YES", "YES", "N/A", "N/A", "CONFIGURED", "N/A", "Used by tracking features"],
    ["ALL external providers — live endpoint calls", "N/A", "N/A", "N/A", "N/A", "ZERO — no live provider endpoint contacted", "N/A", "Mandate §10 respected; verified by tests + blocked-surfaces suite"],
], widths=[46, 18, 16, 16, 26, 24, 18, 40], wrap_cols=[0, 4, 5, 7])

# ═══ 11. Portal & Route Coverage ═══
ws = sheet("11-Portal Coverage", "Portal and Route Coverage")
table(ws, ["Portal", "Workflow gates", "Simple Mode role", "Harmony result"], [
    ["1 Buyer (trader-buyer)", "G0, G2, G7", "IMPORTER", "GREEN"],
    ["2 Seller (trader-seller)", "G1", "EXPORTER", "GREEN"],
    ["3 LSP", "G3", "LOGISTICS fallback", "GREEN"],
    ["4 Shipping Line (ship)", "G5", "—", "GREEN"],
    ["5 Laboratory (lab)", "G4", "—", "GREEN"],
    ["6 QC Inspection (qc)", "G4B", "—", "GREEN"],
    ["7 Customs Broker (cbr)", "G4, G6", "CUSTOMS_BROKER", "GREEN"],
    ["8 Financier/Bank (bank)", "G4U1 financing", "—", "GREEN"],
    ["9 Government (gov)", "supervision", "—", "GREEN"],
    ["10 Port/Terminal (terminal)", "supervision", "—", "GREEN"],
    ["11 Insurance (insurance)", "supervision", "—", "GREEN"],
    ["12 Admin (admin)", "platform ops", "—", "GREEN"],
    ["Chain intact", "11 steps G0→G7, unique event types, full bindings", "", "GREEN"],
], widths=[30, 26, 24, 16])

# ═══ 12. Synthetic Scenario Results ═══
ws = sheet("12-Scenario Results", "Six Synthetic Scenario Results (Part 9) — ALL PARTICIPANTS SYNTHETIC")
table(ws, ["Scenario", "Checks", "Result", "Depth caveat"], [
    ["S1 Agri QC + bank visibility", "10", "PASS", "Bank visibility requires party linkage (403 non-party = correct privacy posture); no real bank"],
    ["S2 Bank payment-status reconciliation", "5", "PASS", "Simulated bank responses only; no funds, no settlement, no real payment instruction"],
    ["S3 Maritime milestones + exceptions", "4", "PASS", "Surface-level; deep lifecycle covered by engines suite (41/41)"],
    ["S4 Customs Egypt ACI/ACID", "4", "PASS", "ACID scoped to imports; declaration generation gated (no real submission possible)"],
    ["S5 eBL control evidence", "3", "PASS", "Rulebook + POC surfaces; no live registry (TradeTrust/Enigio not connected)"],
    ["S6 Combined exception + recovery", "3", "PASS", "Unauthorized actor blocked; global chain integrity verified"],
], widths=[34, 10, 12, 60], wrap_cols=[3])

# ═══ 13. Institutional Requirements ═══
ws = sheet("13-Institutional Req", "Institutional Requirements (Part 12) — full matrix in IR-*.md")
table(ws, ["Institution", "Contact status", "Key question", "SGTX demonstration", "Gap"], [
    ["ITFA (Casterman)", "Meeting Dec 1", "Bank visibility; compliance evidence; agri-trade; correlation", "S1/S2 + Loom tamper detection + USTN correlation", "No real bank participation"],
    ["BAFT (Kaitz)", "Meeting Dec 1", "One bank-owned workflow", "S2 simulated end-to-end", "Bank must own workflow"],
    ["BIMCO (Fakinos)", "Scheduled Dec 2 — NOT YET HELD", "Maritime semantics; milestones; exceptions", "S3 + engines 41/41", "No carrier/port connection"],
    ["Kheprix (Peter)", "Invited Dec 3, RSVP pending", "API/webhook/EDI; sandbox", "API 51/51; isolation verified", "No authorized sandbox"],
    ["Enigio (Collin)", "Intro Nov 12; NDA UNSIGNED", "trace:original", "eBL model + POC adapter", "No NDA, no integration — claim nothing"],
    ["ADSPM (Mega)", "Tech pack provided", "PCS reconciliation; IAM; GDPR", "S3 + jurisdiction model + security 18/18", "No PCS participant"],
    ["Banks (Citi EG, FAB, BofA, BNY, EBRD, Afrexim)", "Discovery approaches ONLY", "—", "S2 shape only", "Everything real must wait for a bank"],
], widths=[26, 26, 34, 34, 26], wrap_cols=[2, 3])

# ═══ 14. Meeting & Outreach Status ═══
ws = sheet("14-Meetings", "Meeting and Outreach Status (as of audit)")
table(ws, ["Entry", "Type", "Status", "May be claimed as"], [
    ["ITFA — André Casterman", "Meeting", "Completed Dec 1, 2026", "Discovery discussion ONLY"],
    ["BAFT — Matthew Kaitz", "Meeting", "Completed Dec 1, 2026", "Discovery discussion ONLY"],
    ["BIMCO — George Fakinos", "Meeting", "Scheduled Dec 2 11:00 Cairo (not verified held)", "Nothing yet"],
    ["Kheprix — Peter", "Invited", "Dec 3 12:00 Cairo; RSVP pending", "Nothing"],
    ["Enigio — Gunnar Collin", "Intro + NDA proposed", "NDA UNSIGNED (proposed Nov 27)", "Nothing — no partnership/integration"],
    ["ADSPM — Mario Paolo Mega", "Tech pack", "Provided; no PoC commitment", "Nothing"],
    ["Citi Egypt, FAB, BofA, BNY, EBRD, Afreximbank", "Discovery approaches", "Varies", "NOT customers/relationships/approvals"],
    ["CargoX, Portbase, edoxOnline, ICE DT, Bolero, FIATA, Dubai Trade/Chambers, UK MAIH/MCA, Egypt Trust, QCAP, SGS, INSW, Malaysia Customs, Nigeria SW, HKSTP, IPCSA, DIAN", "Catalogued contacts", "Various; declined/deferred respected", "DOCUMENTED metadata only (post INT-1)"],
], widths=[46, 20, 34, 34], wrap_cols=[0])

# ═══ 15. Data Provenance ═══
ws = sheet("15-Data Provenance", "Data Provenance (Part 2.3)")
table(ws, ["Category", "Count", "Classification"], [
    ["Tenants total", "55", "37 seed/demo + 3 e2e/test + 11 institution-named SIMULATIONS + 1 internal (jozour) + dev fixtures — ALL SYNTHETIC"],
    ["Named-institution simulations", "11", "SGS/Eurofins/Intertek/TÜV/BV Egypt, Maersk ×2, Hapag-Lloyd Northern, CIB, NBE, CBE — labeled post PV-1"],
    ["Trades", "29 (local) / 28 (prod)", "100% synthetic — demo tenant pairs; PEND-series = test-suite generated"],
    ["Pending inbox items", "121 local / 132 prod", "Platform-generated notifications on synthetic trades"],
    ["POC runs", "15 local / 22 prod", "TPIF simulations by design"],
    ["Actual third-party data", "0", "NO external onboarding path exercised; no real customer ever registered"],
    ["Unknown-origin records", "0", "All attributed (Report PV)"],
    ["Prior metrics caveat", "—", "Tenant/trade counts are synthetic scale indicators — NOT commercial traction"],
], widths=[28, 22, 90], wrap_cols=[2])

# ═══ 16. Remediation Roadmap ═══
ws = sheet("16-Remediation", "Remediation and Retest (Parts 13-14) — audit branch")
table(ws, ["Finding", "Remediation", "Retest result", "Remaining"], [
    ["INT-1 (P1)", "6 GovConnector rows → DOCUMENTED, fabricated agreements cleared, evidence JSON", "audit API GREEN; no functional regression", "None (monitor for re-seeding)"],
    ["INT-2 (P1)", "3 IntegrationCatalog rows → DOCUMENTED", "Same", "None"],
    ["PV-1 (P2)", "Tenant.simulationLabel column + 55 rows labeled SYNTHETIC (schema updated)", "e2e 51/51, harmony 181/181 post-change", "UI surfacing of label (future, optional)"],
    ["L-1 (P3)", "IntegrityEvent table + 3 marker rows (repair boundary, corrections)", "Schema-guard consistent (508 tables)", "None"],
    ["TQ-1 (P3)", "Engines test warmup loop", "41/41 twice post-fix", "None"],
    ["L-4 (Obs)", "ESCALATED — chain-head append lock needs concurrency design review (mandate §13 stop-and-escalate)", "Documented in roadmap", "Design review → transactional append or mutex"],
    ["FULL RETEST", "All suites re-run post-remediation", "51/51 · 181/181 · 41/41 · 200/200 · 18/18 · 22/22 · 0/0×3 · lint clean · audit GREEN", "—"],
], widths=[16, 56, 44, 34], wrap_cols=[1, 2])

# ═══ 17. Open Decisions ═══
ws = sheet("17-Open Decisions", "Open Decisions (for JOZOUR management)")
table(ws, ["#", "Decision", "Owner", "Impact"], [
    ["1", "Merge audit branch to main (remediations INT-1/INT-2/PV-1/L-1/TQ-1)", "JOZOUR", "Honest integration status + labeling in mainline"],
    ["2", "Whether to sync remediated statuses/labels to production Turso (currently local-only)", "JOZOUR", "Prod still carries fabricated statuses until synced"],
    ["3", "L-4 chain-head append lock design (transactional append vs mutex)", "CTO", "Prevents future concurrent-creation forks"],
    ["4", "Vercel git auto-deploy BLOCKED race — dashboard fix vs continue API-deploy workaround", "CTO", "Deployment reliability"],
    ["5", "Migration journal adoption (O-01) for institutional reviewability", "CTO", "Audit-friendliness"],
    ["6", "When to pursue first authorized sandbox (requires a real institution)", "Management", "Only path beyond Level 2 maturity"],
    ["7", "External communication policy — enforce synthetic-only claims (PV-3)", "Management", "Reputational protection"],
], widths=[5, 66, 14, 44], wrap_cols=[1])

# footer note on every sheet
for wsx in wb.worksheets:
    wsx.cell(row=wsx.max_row + 2, column=2, value="Status: Preparation and controlled proof of concept; not production-authorized.").font = font_caption()

out = "/home/z/my-project/audit-results/F-test-results-workbook.xlsx"
# ═══ 18. Final Acceptance Closure (addendum) ═══
ws = sheet("18-Final Closure", "Final Acceptance Addendum — Closure Evidence (2026-12-01)")
table(ws, ["Requirement", "Status", "Evidence"], [
    ["§1 L-4 Loom concurrency — elevated P1, resolved", "CLOSED", "Atomic append primitive (unique seq + previousHash, retry, phantom-commit read-back, FULL-checkpoint durability); all 20 append sites unified; isolated stress suite 5/5 × 3 consecutive PASS; live chain 793 decisions verified; production migration script ready (deferred per §7)"],
    ["§2 Fabricated integration/agreement records invalidated", "CLOSED (local + code; production sync deferred per §7)", "INT-3: catalog agreements/certs cleared, FASAH sandbox claim corrected, GovConnector flags+agreements cleared, IntegrationHealth SIMULATED (DB + API guard), ProviderValidation issuers SYNTHETIC; 16 regression tests; forensic evidence remediation-int3.json"],
    ["§3 Git branch-switching permanently corrected", "CLOSED", "In-repo mutations removed (git-guard/restore-env read-only); external harness auto-checkout blocked by tracked dirty sentinel; 5 restart tests + 10 P0 clean starts + 4 explicit restart tests — branch unchanged every time; reflog evidence in branch-guard-log.jsonl"],
    ["§4 Database reconciliation dispositions", "CLOSED", "29/29 divergent tables INTENTIONAL; 0 unresolved; 1 cosmetic defect documented (Trade orphan column); jurisdiction-absent safety 6/6 PASS; no exact-sync claim"],
    ["§5 Repeatable test stability", "CLOSED", "P0 410/410 across 10 consecutive clean server starts (zero intermittent failures); full battery after final changes: vitest 167/0, e2e 51/51, harmony 181/181, scenarios all-green, simple-mode 200/200, lint clean"],
    ["§6 Evidence package agreement", "THIS WORKBOOK + addenda", "Six-field separation on tab 10; documents A/B/C/D/G/FINAL-DECISION updated; neutral synthetic participant identities (PV-1 labels)"],
    ["§7 Restrictions respected", "CONFIRMED", "No banks/clients/institutions/providers contacted; no real data; no deploy, no merge to main, no production DB modification, no production migration; no new product features (only narrowly-scoped defect fixes: governor logger import, restore-env bootstrap order)"],
], widths=[46, 30, 80], wrap_cols=[0, 2])

wb.save(out)
print("saved:", out)
print("tabs:", len(wb.sheetnames), wb.sheetnames)
