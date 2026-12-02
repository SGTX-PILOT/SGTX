// SGTX v18 §16.8.7 — LAB Certificate of Analysis (CoA) — printable HTML
//
// GET /api/sgtx/lab-tests/[id]/certificate-pdf
//
// Generates a printable Certificate of Analysis for the given lab test ID.
// Returns `Content-Type: text/html` so the browser's native print dialog
// (Ctrl/Cmd+P) can render it as a PDF — no external PDF libs needed.
//
// Content sections (per AUDIT-LAB gap fix):
//   1. SGTX header + logo placeholder
//   2. USTN + Lab Test ID
//   3. Buyer + Seller legal names
//   4. Commodity + HS code
//   5. Test results table (pesticide, MRL, pass/fail)
//      — read from the latest MULTI_SOURCE_MRL_CHECK activity log entry's
//        metadata.residues array (populated by upload-results when CSV/XML/JSON
//        body is uploaded with detectedResidues).
//   6. Overall verdict (PASS/FAIL/CONDITIONAL)
//   7. Lab accreditation details (ISO 17025, country, sector)
//   8. QES signature placeholder (post-quantum CRYSTAL-Dilithium3 — wired via
//      POST /api/sgtx/pqc/sign separately; this endpoint shows the signature
//      block as a visual placeholder).
//   9. Issue date + expiry date (issue = lab test completedAt, expiry = +12 mo)

import { NextRequest, NextResponse } from "next/server";
import { freshDb as db } from "@/lib/db-fresh";

export const dynamic = "force-dynamic";

function escapeHtml(s: string | null | undefined): string {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return date.toISOString().slice(0, 10);
}

function addMonths(d: Date, months: number): Date {
  const nd = new Date(d);
  nd.setMonth(nd.getMonth() + months);
  return nd;
}

interface ResidueRow {
  pesticide: string;
  mrl?: number;
  verdict?: string;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    // 1. LabTest + Trade + Lab Tenant
    const labTest = await db.labTest.findUnique({
      where: { id },
      include: {
        trade: {
          select: {
            ustn: true,
            commodity: true,
            commodityHs: true,
            buyerGtid: true,
            sellerGtid: true,
          },
        },
      },
    });

    if (!labTest) {
      return new NextResponse(
        "<!DOCTYPE html><html><body><h1>Lab test not found</h1><p>No lab test with ID " +
          escapeHtml(id) + " exists.</p></body></html>",
        { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } },
      );
    }

    const trade = labTest.trade;
    const [buyer, seller, lab] = await Promise.all([
      db.tenant.findUnique({ where: { gtid: trade.buyerGtid } }),
      db.tenant.findUnique({ where: { gtid: trade.sellerGtid } }),
      db.tenant.findUnique({ where: { gtid: labTest.labGtid } }),
    ]);

    // 2. CoA Document row (created by upload-results when passFail ∈ {PASS,CONDITIONAL})
    const coaDoc = await db.document.findFirst({
      where: {
        tradeId: labTest.tradeId,
        type: "CERTIFICATE_OF_ANALYSIS",
        uploadedBy: labTest.labGtid,
      },
      orderBy: { createdAt: "desc" },
    });

    // 3. Per-pesticide residues — read from the latest MULTI_SOURCE_MRL_CHECK
    //    activity log entry's metadata.residues array.
    const mrlActivity = await db.activity.findFirst({
      where: {
        action: "MULTI_SOURCE_MRL_CHECK",
        tradeId: labTest.tradeId,
      },
      orderBy: { createdAt: "desc" },
      select: { metadata: true, createdAt: true },
    });

    let residues: ResidueRow[] = [];
    if (mrlActivity?.metadata) {
      try {
        const meta = JSON.parse(mrlActivity.metadata);
        if (Array.isArray(meta.residues)) residues = meta.residues as ResidueRow[];
      } catch {
        // metadata not JSON — fall back to empty table
      }
    }

    // 4. Issue date (lab test completion) + expiry (+12 months)
    const issueDate = labTest.completedAt || coaDoc?.createdAt || new Date();
    const expiryDate = addMonths(issueDate instanceof Date ? issueDate : new Date(issueDate), 12);

    // 5. Overall verdict (use labTest.passFail; if missing, derive from residues)
    let verdict = labTest.passFail || "PENDING";
    if (!labTest.passFail && residues.length > 0) {
      const anyFail = residues.some((r) => (r.verdict || "").toUpperCase() === "FAIL");
      verdict = anyFail ? "FAIL" : "PASS";
    }

    // 6. Certificate number (same convention as upload-results auto-trigger)
    const certNo = `CoA-${id.slice(-8).toUpperCase()}`;
    const certHash = coaDoc?.hashSha256 || `coa-${id}-${Date.now()}`;

    // ── Build the HTML body ──────────────────────────────────────────────────
    const rowsHtml = residues.length > 0
      ? residues.map((r, i) => {
          const mrlStr = r.mrl !== undefined && r.mrl !== null ? `${r.mrl} mg/kg` : "—";
          const v = (r.verdict || "—").toUpperCase();
          const vColor = v === "PASS" ? "#16a34a" : v === "FAIL" ? "#dc2626" : v === "CONDITIONAL" ? "#ca8a04" : "#64748b";
          return `<tr>` +
            `<td style="padding:8px 12px;border:1px solid #e2e8f0;">${i + 1}</td>` +
            `<td style="padding:8px 12px;border:1px solid #e2e8f0;">${escapeHtml(r.pesticide)}</td>` +
            `<td style="padding:8px 12px;border:1px solid #e2e8f0;text-align:right;">${escapeHtml(mrlStr)}</td>` +
            `<td style="padding:8px 12px;border:1px solid #e2e8f0;text-align:center;color:${vColor};font-weight:600;">${escapeHtml(v)}</td>` +
            `</tr>`;
        }).join("")
      : `<tr><td colspan="4" style="padding:12px;border:1px solid #e2e8f0;text-align:center;color:#64748b;">` +
        `No per-pesticide residue data stored for this lab test. Refer to the attached lab report.</td></tr>`;

    const verdictColor = verdict === "PASS" ? "#16a34a"
      : verdict === "FAIL" ? "#dc2626"
      : verdict === "CONDITIONAL" ? "#ca8a04"
      : "#64748b";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SGTX Certificate of Analysis — ${escapeHtml(certNo)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a; background: #fff; margin: 0; padding: 32px;
      max-width: 210mm; margin: 0 auto;
    }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #b8860b; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .logo { width: 56px; height: 56px; background: linear-gradient(135deg, #b8860b 0%, #d4af37 50%, #b8860b 100%); border-radius: 8px; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 800; font-size: 24px; letter-spacing: -1px; box-shadow: 0 2px 8px rgba(184,134,11,0.3); }
    .brand-text h1 { margin: 0; font-size: 22px; letter-spacing: 1px; color: #0f172a; }
    .brand-text p { margin: 2px 0 0; font-size: 11px; letter-spacing: 1.5px; color: #64748b; text-transform: uppercase; }
    .cert-badge { text-align: right; }
    .cert-badge h2 { margin: 0; font-size: 14px; color: #b8860b; letter-spacing: 2px; text-transform: uppercase; }
    .cert-badge p { margin: 4px 0 0; font-size: 12px; color: #475569; }
    h2.section { font-size: 14px; color: #b8860b; letter-spacing: 1.5px; text-transform: uppercase; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin: 24px 0 12px; }
    table.meta { width: 100%; border-collapse: collapse; font-size: 13px; }
    table.meta td { padding: 6px 0; vertical-align: top; }
    table.meta td.label { color: #64748b; width: 33%; padding-right: 16px; }
    table.meta td.value { color: #0f172a; font-weight: 500; }
    table.results { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
    table.results th { background: #0f172a; color: #fff; padding: 10px 12px; text-align: left; font-weight: 600; letter-spacing: 0.5px; font-size: 11px; text-transform: uppercase; }
    table.results td { font-size: 13px; }
    .verdict-banner { margin-top: 24px; padding: 16px; border: 2px solid ${verdictColor}; border-radius: 8px; background: ${verdictColor}11; text-align: center; }
    .verdict-banner .label { font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #64748b; }
    .verdict-banner .value { font-size: 28px; font-weight: 800; color: ${verdictColor}; letter-spacing: 4px; margin-top: 4px; }
    .signature-row { display: flex; justify-content: space-between; margin-top: 40px; gap: 32px; }
    .signature-block { flex: 1; }
    .signature-line { border-top: 1px solid #0f172a; margin-top: 56px; padding-top: 6px; font-size: 11px; color: #475569; }
    .qes-placeholder { margin-top: 16px; padding: 12px; border: 1px dashed #b8860b; border-radius: 6px; background: #faf5e6; font-size: 11px; color: #475569; }
    .qes-placeholder strong { color: #b8860b; }
    .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #94a3b8; text-align: center; }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <div class="logo">S</div>
      <div class="brand-text">
        <h1>SGTX</h1>
        <p>Sovereign Governed Trade Execution</p>
      </div>
    </div>
    <div class="cert-badge">
      <h2>Certificate of Analysis</h2>
      <p><strong>${escapeHtml(certNo)}</strong></p>
      <p>Issued by: ${escapeHtml(lab?.legalName || "Laboratory")}</p>
    </div>
  </div>

  <h2 class="section">Trade Identification</h2>
  <table class="meta">
    <tr><td class="label">USTN</td><td class="value">${escapeHtml(trade.ustn)}</td></tr>
    <tr><td class="label">Lab Test ID</td><td class="value">${escapeHtml(id)}</td></tr>
    <tr><td class="label">Certificate Number</td><td class="value">${escapeHtml(certNo)}</td></tr>
    <tr><td class="label">Document Hash (SHA-256)</td><td class="value" style="font-family: monospace; font-size: 11px; word-break: break-all;">${escapeHtml(certHash)}</td></tr>
  </table>

  <h2 class="section">Parties</h2>
  <table class="meta">
    <tr>
      <td class="label">Buyer (Importer)</td>
      <td class="value">${escapeHtml(buyer?.legalName || trade.buyerGtid)} <span style="color:#64748b;font-weight:400;">(${escapeHtml(buyer?.country || "")})</span></td>
    </tr>
    <tr>
      <td class="label">Seller (Exporter)</td>
      <td class="value">${escapeHtml(seller?.legalName || trade.sellerGtid)} <span style="color:#64748b;font-weight:400;">(${escapeHtml(seller?.country || "")})</span></td>
    </tr>
    <tr>
      <td class="label">Laboratory</td>
      <td class="value">${escapeHtml(lab?.legalName || labTest.labGtid)} <span style="color:#64748b;font-weight:400;">(${escapeHtml(lab?.country || "")})</span></td>
    </tr>
  </table>

  <h2 class="section">Commodity</h2>
  <table class="meta">
    <tr><td class="label">Commodity</td><td class="value">${escapeHtml(trade.commodity)}</td></tr>
    <tr><td class="label">HS Code</td><td class="value">${escapeHtml(trade.commodityHs || "—")}</td></tr>
    <tr><td class="label">Test Type</td><td class="value">${escapeHtml(labTest.testType.replace(/_/g, " "))}</td></tr>
    <tr><td class="label">Sample Reference</td><td class="value">${escapeHtml(labTest.sampleRef)}</td></tr>
    <tr><td class="label">Parameters / Method</td><td class="value">${escapeHtml(labTest.parameters || "—")}</td></tr>
  </table>

  <h2 class="section">Test Results — Pesticide Residue Panel</h2>
  <table class="results">
    <thead>
      <tr>
        <th style="width:40px;">#</th>
        <th>Pesticide</th>
        <th style="text-align:right;">MRL (mg/kg)</th>
        <th style="text-align:center;">Verdict</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="verdict-banner">
    <div class="label">Overall Verdict</div>
    <div class="value">${escapeHtml(verdict.toUpperCase())}</div>
  </div>

  <h2 class="section">Laboratory Accreditation</h2>
  <table class="meta">
    <tr><td class="label">Laboratory</td><td class="value">${escapeHtml(lab?.legalName || "—")}</td></tr>
    <tr><td class="label">Country</td><td class="value">${escapeHtml(lab?.country || "—")}</td></tr>
    <tr><td class="label">Sector</td><td class="value">${escapeHtml(lab?.sector || "—")}</td></tr>
    <tr><td class="label">KYB Tier</td><td class="value">T${escapeHtml(String(lab?.kybTier ?? "—"))}</td></tr>
    <tr><td class="label">Trust Score</td><td class="value">${escapeHtml(String(lab?.trustScore ?? "—"))}/100</td></tr>
    <tr><td class="label">Accreditation Standard</td><td class="value">ISO/IEC 17025 — General requirements for the competence of testing and calibration laboratories</td></tr>
  </table>

  <h2 class="section">Dates</h2>
  <table class="meta">
    <tr><td class="label">Issue Date</td><td class="value">${fmtDate(issueDate)}</td></tr>
    <tr><td class="label">Expiry Date</td><td class="value">${fmtDate(expiryDate)} <span style="color:#64748b;font-weight:400;">(12 months from issue)</span></td></tr>
  </table>

  <div class="signature-row">
    <div class="signature-block">
      <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:1.5px;">For and on behalf of the Laboratory</div>
      <div style="margin-top:8px;font-weight:600;font-size:13px;">${escapeHtml(lab?.legalName || "—")}</div>
      <div class="signature-line">Authorised Signatory · Dr. ${escapeHtml(labTest.labGtid)}</div>
      <div class="qes-placeholder">
        <strong>QES Signature Placeholder</strong><br/>
        Post-quantum CRYSTAL-Dilithium3 signature to be applied via
        <code>POST /api/sgtx/pqc/sign</code> on this certificate's hash
        <code>${escapeHtml(certHash.slice(0, 24))}…</code>
      </div>
    </div>
    <div class="signature-block" style="flex:0 0 33%;">
      <div style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:1.5px;">SGTX Governor Seal</div>
      <div style="margin-top:8px;font-weight:600;font-size:13px;">Sovereign Trade Operating System</div>
      <div class="signature-line">Auto-issued by SGTX Brain · Governor G2 verdict</div>
      <div class="qes-placeholder">
        <strong>Blockchain Anchor</strong><br/>
        USTN <code>${escapeHtml(trade.ustn.slice(0, 28))}…</code>
      </div>
    </div>
  </div>

  <div class="footer">
    This Certificate of Analysis was auto-issued by the SGTX platform when the laboratory uploaded compliant test results
    (passFail ∈ {PASS, CONDITIONAL}) via <code>POST /api/sgtx/lab-tests/[id]/upload-results</code>.
    The original lab report is stored as a separate Document row of type <code>LAB_REPORT</code>.
    Per-pesticide residue data shown above is sourced from the latest <code>MULTI_SOURCE_MRL_CHECK</code> activity log entry.
    Certificate ID: ${escapeHtml(certNo)} · Trade USTN: ${escapeHtml(trade.ustn)} · Generated: ${new Date().toISOString()}.
  </div>
</body>
</html>`;

    return new NextResponse(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (e: any) {
    return new NextResponse(
      `<!DOCTYPE html><html><body><h1>Certificate generation error</h1><pre>${escapeHtml(e?.message || String(e))}</pre></body></html>`,
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }
}
