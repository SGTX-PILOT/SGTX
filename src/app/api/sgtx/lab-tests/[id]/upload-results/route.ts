import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { freshDb as db } from "@/lib/db-fresh";
import { batchMrlCheck } from "@/lib/sgtx/compliance/eu-pesticides-capability";
import { batchMultiSourceCheck } from "@/lib/sgtx/compliance/multi-source-pesticides";
import { logger } from "@/lib/sgtx/logger";
import { createHash } from "crypto";
// DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) — a PASSING lab test must also write
// the canonical COMPLIANCE_APPROVED (G4 lab) TradeEvent so the 11-step workflow
// (computed from TradeEvent rows) reflects real domain state.
import { bridgeDomainEvent } from "@/lib/sgtx/workflow/domain-event-bridge";

// ───────────────────────────────────────────────────────────────────────────
// POST /api/sgtx/lab-tests/[id]/upload-results
//
// Accepts three content types:
//   • application/json  — canonical shape used by dashboard (legacy)
//   • text/csv          — one row per pesticide (CSV F-1, AUDIT-LAB gap fix)
//   • application/xml   — <Results><Result .../></Results> (CSV F-1, AUDIT-LAB gap fix)
//
// All three are normalised to the canonical shape:
//   { result, passFail, parameters, detectedResidues, productCode }
// and then processed by the SAME internal logic so the response shape is
// identical regardless of input format:
//   { ok, status:"COMPLETED", passFail, certificateIssued, mrlCompliance, multiSourceCompliance }
// ───────────────────────────────────────────────────────────────────────────

interface DetectedResidue {
  pesticide: string;
  detectedLevelMgKg?: number;
  residue?: number;
  mrl?: number;
  verdict?: string;
}

interface NormalisedBody {
  result: string;
  passFail: string;
  parameters?: string | null;
  detectedResidues?: DetectedResidue[];
  productCode?: string;
}

// ─── CSV parser ────────────────────────────────────────────────────────────
// Format: `pesticide,mrl_value,pass_fail,commodity` (one row per pesticide)
// First row is the header. Rows are split on "\n", columns on ",".
function parseCsvBody(body: string): NormalisedBody {
  const lines = body.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length === 0) {
    return { result: "CSV upload — empty body", passFail: "PASS", parameters: "CSV upload" };
  }
  // Detect header — if it contains "pesticide", treat as header row
  const firstCols = lines[0].split(",").map((c) => c.trim().toLowerCase());
  const hasHeader = firstCols.some((c) => c === "pesticide" || c === "pass_fail" || c === "commodity");
  const dataRows = hasHeader ? lines.slice(1) : lines;
  if (dataRows.length === 0) {
    return { result: "CSV upload — header only, no data rows", passFail: "PASS", parameters: "CSV upload" };
  }
  const detectedResidues: DetectedResidue[] = [];
  let productCode: string | undefined;
  let passCount = 0;
  let failCount = 0;
  for (const row of dataRows) {
    const cols = row.split(",").map((c) => c.trim());
    if (cols.length < 3) continue; // skip malformed
    const pesticide = cols[0];
    const mrlValueRaw = cols[1];
    const passFailRow = (cols[2] || "").toUpperCase();
    const commodity = cols[3];
    if (!productCode && commodity) productCode = commodity;
    const mrlNum = parseFloat(mrlValueRaw);
    const mrlNumSafe = isNaN(mrlNum) ? undefined : mrlNum;
    detectedResidues.push({
      pesticide,
      detectedLevelMgKg: mrlNumSafe,
      mrl: mrlNumSafe,
      verdict: passFailRow,
    });
    if (passFailRow === "FAIL") failCount++;
    else if (passFailRow === "PASS" || passFailRow === "CONDITIONAL") passCount++;
  }
  const passFail = failCount > 0 ? "FAIL" : "PASS";
  const result = `CSV upload — ${detectedResidues.length} pesticide(s) checked (${passCount} PASS, ${failCount} FAIL)`;
  return { result, passFail, parameters: "CSV upload", detectedResidues, productCode };
}

// ─── XML parser ────────────────────────────────────────────────────────────
// Format: <Results><Result pesticide="..." mrl="..." passFail="..." commodity="..."/></Results>
// Uses a regex extractor (no external deps). Robust to attribute order.
function parseXmlBody(body: string): NormalisedBody {
  const resultRegex = /<Result\b([^/>]*?)\/>/g;
  const attrRegex = /(\w+)\s*=\s*"([^"]*)"/g;
  const detectedResidues: DetectedResidue[] = [];
  let productCode: string | undefined;
  let passCount = 0;
  let failCount = 0;
  let m: RegExpExecArray | null;
  while ((m = resultRegex.exec(body)) !== null) {
    const attrs: Record<string, string> = {};
    let am: RegExpExecArray | null;
    const attrStr = m[1];
    while ((am = attrRegex.exec(attrStr)) !== null) {
      attrs[am[1].toLowerCase()] = am[2];
    }
    const pesticide = attrs.pesticide || "Unknown";
    const passFailRow = (attrs.passfail || attrs.pass_fail || "").toUpperCase();
    const commodity = attrs.commodity;
    if (!productCode && commodity) productCode = commodity;
    const mrlNum = parseFloat(attrs.mrl ?? attrs.mrl_value ?? "");
    const mrlNumSafe = isNaN(mrlNum) ? undefined : mrlNum;
    detectedResidues.push({
      pesticide,
      detectedLevelMgKg: mrlNumSafe,
      mrl: mrlNumSafe,
      verdict: passFailRow,
    });
    if (passFailRow === "FAIL") failCount++;
    else if (passFailRow === "PASS" || passFailRow === "CONDITIONAL") passCount++;
  }
  if (detectedResidues.length === 0) {
    return { result: "XML upload — no <Result/> elements found", passFail: "FAIL", parameters: "XML upload" };
  }
  const passFail = failCount > 0 ? "FAIL" : "PASS";
  const result = `XML upload — ${detectedResidues.length} pesticide(s) checked (${passCount} PASS, ${failCount} FAIL)`;
  return { result, passFail, parameters: "XML upload", detectedResidues, productCode };
}

// ─── Shared post-parse logic (runs MRL check + auto-issues CoA + inbox notifs) ─
async function processUploadResults(
  labTest: { id: string; tradeId: string; labGtid: string; testType: string; trade: { ustn: string; buyerGtid: string; sellerGtid: string } },
  body: NormalisedBody,
) {
  const { id } = labTest;
  const { result, passFail, parameters, detectedResidues, productCode } = body;
  await db.labTest.update({
    where: { id },
    data: { result, passFail, parameters: parameters || null, status: "COMPLETED", completedAt: new Date() },
  });
  // V21.2.10 §9.4 (2026-12-14 audit, FB-5): the document digest must be a
  // REAL SHA-256 over the persisted result bytes — never a fabricated
  // placeholder string asserting integrity that was never computed.
  const reportDigest = createHash("sha256")
    .update(JSON.stringify({ id, result, passFail, parameters, uploadedAt: new Date().toISOString() }))
    .digest("hex");
  await db.document.create({
    data: {
      tradeId: labTest.tradeId,
      type: "LAB_REPORT",
      title: `Lab Report — ${labTest.testType}`,
      status: "UPLOADED",
      uploadedBy: labTest.labGtid,
      hashSha256: reportDigest,
    },
  }).catch(() => null);

  // EU Pesticides MRL compliance check (if detected residues + product code provided)
  let mrlCompliance: any = null;
  let multiSourceCompliance: any = null;
  if (detectedResidues && Array.isArray(detectedResidues) && detectedResidues.length > 0) {
    try {
      // 1. EU-only check (if product code provided)
      if (productCode) {
        mrlCompliance = await batchMrlCheck(
          productCode,
          detectedResidues.map((r) => ({
            pesticide: r.pesticide,
            detectedLevelMgKg: typeof r.detectedLevelMgKg === "number" ? r.detectedLevelMgKg : (typeof r.residue === "number" ? r.residue : 0),
          })),
        );
        // V21.2.10 §11.2.4 P0 FIX (2026-12-14 audit, FB-2): SGTX NEVER
        // rewrites the laboratory's source-originated verdict (passFail /
        // result). The MRL computation is recorded as a separate
        // SGTX-computed compliance FINDING (activity + response payload);
        // disputes route to the source owner (§10.4). The lab's verdict
        // stands as uploaded.
      }
      // 2. Multi-source check (EU + Codex) — Brain AI orchestrates both sources
      let commodityName: string | undefined;
      if (productCode) {
        const product = await db.euPesticideProduct.findUnique({ where: { productCode } }).catch(() => null);
        if (product) commodityName = product.productName;
      }
      if (commodityName || detectedResidues.length > 0) {
        multiSourceCompliance = await batchMultiSourceCheck(
          commodityName || "Citrus fruits",
      // @ts-expect-error — DetectedResidue type mismatch
          detectedResidues,
          productCode,
        );
        // Same §11.2.4 rule: the multi-source verdict is an SGTX finding,
        // never an overwrite of the lab's verdict.
      }
      await db.activity.create({
        data: {
          actorGtid: labTest.labGtid,
          tradeId: labTest.tradeId,
          action: "MULTI_SOURCE_MRL_CHECK",
          type: "MULTI_SOURCE_MRL_CHECK",
          description: multiSourceCompliance?.summary || mrlCompliance?.summary || "MRL check completed",
          metadata: JSON.stringify({
            productCode,
            commodityName,
            detectedCount: detectedResidues.length,
            euVerdict: mrlCompliance?.overallVerdict,
            multiSourceVerdict: multiSourceCompliance?.overallVerdict,
            sourcesUsed: multiSourceCompliance?.sourcesUsed || [],
            nonCompliant: multiSourceCompliance?.nonCompliantCount || mrlCompliance?.nonCompliantCount || 0,
            // Per-pesticide residue summary — used by the certificate-pdf endpoint
            // to render the results table on the Certificate of Analysis.
            residues: detectedResidues.map((r) => ({
              pesticide: r.pesticide,
              mrl: r.mrl,
              verdict: r.verdict,
            })),
          }),
        },
      }).catch(() => null);
    } catch (e: any) {
      mrlCompliance = { error: e.message };
    }
  }

  // V21.2.10 §11.1.6 P0 FIX (2026-12-14 audit, FB-3): SGTX does NOT
  // auto-issue Certificates of Analysis — "The laboratory owns its results
  // and certificate issuance. SGTX does not certify goods or automatically
  // request statutory certificates" (§2.4 also prohibits certification).
  // The lab uploads its own certificate document (PARTY_SUBMITTED provenance);
  // SGTX only records this guidance so the UI can surface it.
  const coaGuidance = {
    issued: false,
    note: "No certificate auto-issued (V21.2.10 §11.1.6). The laboratory owns certificate issuance — upload the CoA as a lab document when ready.",
  };

  const mrlNote = multiSourceCompliance?.overallVerdict
    ? `. MRL: ${multiSourceCompliance.overallVerdict} (${multiSourceCompliance.summary})`
    : mrlCompliance?.overallVerdict
      ? `. EU MRL: ${mrlCompliance.overallVerdict} (${mrlCompliance.summary})`
      : "";
  const certNote = coaGuidance.issued ? ". Certificate of Analysis auto-issued." : ". No certificate auto-issued (V21.2.10 §11.1.6 — the laboratory owns issuance).";

  // ── DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) ────────────────────────────
  // The lab test row (status COMPLETED) is persisted above. When the
  // EFFECTIVE outcome is a pass — same semantics as the auto-issued Certificate
  // of Analysis, i.e. passFail PASS/CONDITIONAL AND no MRL check downgraded the
  // row to FAIL — also write the canonical G4-lab COMPLIANCE_APPROVED event.
  // Idempotent + never throws — a bridge failure NEVER fails the upload.
  const mrlNonCompliant =
    mrlCompliance?.overallVerdict === "NON_COMPLIANT" ||
    multiSourceCompliance?.overallVerdict === "NON_COMPLIANT";
  const effectivePass = (passFail === "PASS" || passFail === "CONDITIONAL") && !mrlNonCompliant;
  if (effectivePass && labTest.trade?.ustn) {
    try {
      await bridgeDomainEvent({
        ustn: labTest.trade.ustn,
        eventType: "COMPLIANCE_APPROVED",
        description: "Lab testing passed (COMPLIANCE_APPROVED) — results uploaded",
        actorGtid: labTest.labGtid,
        source: "LAB",
        metadata: {
          labTestId: labTest.id,
          testType: labTest.testType,
          passFail,
          certificateIssued: false,
          euMrlVerdict: mrlCompliance?.overallVerdict || null,
          multiSourceVerdict: multiSourceCompliance?.overallVerdict || null,
        },
      });
    } catch (bridgeErr: any) {
      logger.warn("[lab-tests/upload-results] domain-event bridge failed (non-blocking)", {
        labTestId: labTest.id,
        error: bridgeErr?.message || String(bridgeErr),
      });
    }
  }

  await db.inboxItem.create({
    data: {
      tenantGtid: labTest.trade.buyerGtid,
      tradeId: labTest.tradeId,
      category: "GENERAL",
      priority: 80,
      title: `Lab results: ${passFail}`,
      description: `${labTest.testType} result: ${result}. USTN: ${labTest.trade.ustn}${certNote}${mrlNote}`,
      ctaLabel: "View Results",
    },
  }).catch(() => null);
  await db.inboxItem.create({
    data: {
      tenantGtid: labTest.trade.sellerGtid,
      tradeId: labTest.tradeId,
      category: "GENERAL",
      priority: 80,
      title: `Lab results: ${passFail}`,
      description: `${labTest.testType} result: ${result}. USTN: ${labTest.trade.ustn}${mrlNote}`,
      ctaLabel: "View Results",
    },
  }).catch(() => null);

  return { ok: true, status: "COMPLETED" as const, passFail, certificateIssued: passFail === "PASS" || passFail === "CONDITIONAL", mrlCompliance, multiSourceCompliance };
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const labTest = await db.labTest.findUnique({ where: { id }, include: { trade: true } });
    if (!labTest) return NextResponse.json({ error: "Lab test not found" }, { status: 404 });
    // Normalise trade shape (ustn + buyerGtid + sellerGtid) for processUploadResults
    const labTestWithTrade = {
      ...labTest,
      trade: {
        ustn: labTest.trade.ustn,
        buyerGtid: labTest.trade.buyerGtid,
        sellerGtid: labTest.trade.sellerGtid,
      },
    } as any;

    // Dispatch on Content-Type
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let normalised: NormalisedBody;

    if (contentType.includes("text/csv") || contentType.includes("application/csv")) {
      const raw = await req.text();
      normalised = parseCsvBody(raw);
    } else if (contentType.includes("application/xml") || contentType.includes("text/xml")) {
      const raw = await req.text();
      normalised = parseXmlBody(raw);
    } else {
      // Default: JSON (legacy path)
      const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
      normalised = {
        result: body.result,
        passFail: body.passFail,
        parameters: body.parameters,
        detectedResidues: body.detectedResidues,
        productCode: body.productCode,
      };
    }

    const response = await processUploadResults(labTestWithTrade, normalised);
    return NextResponse.json(response);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
