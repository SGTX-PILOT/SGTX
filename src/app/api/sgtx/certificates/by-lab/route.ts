// @ts-nocheck
// SGTX v18 §16.8.7 — LAB Certificates (Auto-Triggered)
//
// GET /api/sgtx/certificates/by-lab?labGtid=<gtid>
//   Returns certificates of origin tied to USTNs that this laboratory has
//   issued lab tests for. When a lab result is compliant (PASS), a certificate
//   may be auto-triggered downstream — this endpoint surfaces those certs.
//
//   Also returns lab-issued Certificate-of-Analysis rows from the Document
//   table (the auto-triggered CoA created by POST /api/sgtx/lab-tests/[id]/upload-results
//   when passFail ∈ {PASS, CONDITIONAL}). These are surfaced in the `labDocs`
//   field so the dashboard can show both chamber-issued CertificateOfOrigin
//   (EUR.1, GSP, etc.) AND the lab's own auto-issued CoA.
//
//   Response shape:
//   {
//     ok: true,
//     count: N,                       — total certs (CoO + lab-issued docs)
//     certificates: CertificateOfOrigin[],
//     labDocs: LabDocSummary[]        — Document rows of type CERTIFICATE_OF_ANALYSIS
//   }
//
//   Where LabDocSummary = {
//     id, tradeId, ustn?, type, title, status, uploadedBy,
//     hashSha256?, verifiedAt?, createdAt
//   }

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

// Document types that represent lab-issued certificates (not just any upload).
const LAB_CERT_DOC_TYPES = new Set([
  "CERTIFICATE_OF_ANALYSIS",
  "PHYTOSANITARY_CERTIFICATE",
  "HEALTH_CERTIFICATE",
  "LAB_REPORT",
]);

export async function GET(req: NextRequest) {
  try {
    const labGtid = req.nextUrl.searchParams.get("labGtid");
    if (!labGtid) {
      return NextResponse.json(
        { ok: false, error: "labGtid required" },
        { status: 400 },
      );
    }

    // 1. Find all USTNs this lab has tests for.
    const tests = await db.labTest.findMany({
      where: { labGtid },
      select: { trade: { select: { ustn: true, id: true } } },
      take: 500,
    });
    const ustns = Array.from(
      new Set(
        tests
          .map((t: any) => t?.trade?.ustn)
          .filter((u: any) => typeof u === "string" && u.length > 0),
      ),
    );

    // 2a. Look up chamber-issued certificates of origin by USTN.
    const certificates = ustns.length === 0 ? [] : await db.certificateOfOrigin.findMany({
      where: { ustn: { in: ustns } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    // 2b. Look up lab-issued certificate Documents (CoA, PHY, HLT, LAB_REPORT).
    // These are created by POST /api/sgtx/lab-tests/[id]/upload-results when
    // passFail ∈ {PASS, CONDITIONAL} — they live in the Document table, not
    // CertificateOfOrigin. Filter by uploadedBy = labGtid AND type in the
    // cert-doc-types set so we don't surface arbitrary uploads.
    const labDocsRaw = await db.document.findMany({
      where: {
        uploadedBy: labGtid,
        type: { in: Array.from(LAB_CERT_DOC_TYPES) },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { trade: { select: { ustn: true } } },
    }).catch((e: any) => {
      logger.warn("[certificates/by-lab/GET] labDocs query failed", { error: e?.message });
      return [];
    });

    const labDocs = labDocsRaw.map((d: any) => ({
      id: d.id,
      tradeId: d.tradeId,
      ustn: d.trade?.ustn ?? null,
      type: d.type,
      title: d.title,
      status: d.status,
      uploadedBy: d.uploadedBy,
      hashSha256: d.hashSha256 ?? null,
      verifiedAt: d.verifiedAt ?? null,
      createdAt: d.createdAt,
    }));

    return NextResponse.json({
      ok: true,
      count: certificates.length + labDocs.length,
      certificates,
      labDocs,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error("[certificates/by-lab/GET] error:", { msg, raw: String(e) });
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
