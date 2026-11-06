// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 — C-03 regression: payment must NOT trigger
// customs-document submission; GGOV4 rejects fabricated ACIDs.
//
// DB access is replaced with an in-memory test double (clearly labelled).
// No live provider calls occur anywhere in these tests.
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect, vi, beforeEach } from "vitest";

// ── TEST DOUBLE: in-memory database (labelled — never a real provider) ────────
vi.mock("@/lib/db", () => {
  const state: Record<string, any> = {};
  const makeTable = (name: string) => ({
    findUnique: vi.fn(async ({ where }: any) => state[name]?.[JSON.stringify(where)] ?? null),
    create: vi.fn(async ({ data }: any) => {
      const row = { id: `${name}-1`, ...data };
      state[name] = state[name] ?? {};
      state[name][JSON.stringify({ id: row.id })] = row;
      state[name][JSON.stringify({ ustn: row.ustn })] = row; // OneClickTrigger lookup by ustn
      return row;
    }),
    update: vi.fn(async ({ where, data }: any) => {
      state[name] = state[name] ?? {};
      const key = JSON.stringify(where);
      state[name][key] = { ...(state[name][key] ?? { id: where.id, ustn: where.ustn }), ...data };
      return state[name][key];
    }),
    upsert: vi.fn(async ({ where, create }: any) => {
      state[name] = state[name] ?? {};
      const key = JSON.stringify(where);
      if (!state[name][key]) state[name][key] = { id: `${name}-u`, ...create };
      return state[name][key];
    }),
  });
  return {
    db: {
      oneClickTrigger: makeTable("oneClickTrigger"),
      integrationConnectorLog: makeTable("integrationConnectorLog"),
      governorDecision: makeTable("governorDecision"),
      govOperationJournal: makeTable("govOperationJournal"),
      bankSettlementInstruction: makeTable("bankSettlementInstruction"),
      tenant: makeTable("tenant"),
      tradeReadiness: makeTable("tradeReadiness"),
      certificate: makeTable("certificate"),
    },
  };
});

import { orchestrateStage1Payment } from "@/lib/sgtx/gov/oneclick";
import { governorPrescreenGov } from "@/lib/sgtx/gov/governor";

describe("C-03 regression: Stage 1 payment orchestration does NOT submit customs documents", () => {
  beforeEach(() => {
    delete process.env.SGTX_CARGOX_ACI_MODE;
    delete process.env.SGTX_NAFEZA_MODE;
  });

  it("records ACID_PENDING and does NOT trigger CargoX or NAFEZA", async () => {
    const result = await orchestrateStage1Payment({
      ustn: "SGTX-EG-26-F3A-1",
      tradeData: {
        shipper: { taxId: "T1", name: "Exporter", country: "DE" },
        consignee: { taxId: "T2", name: "Importer", country: "EG" },
        goodsValue: 1000,
        currency: "USD",
        containers: ["MSCU1234567"],
        invoice: { number: "INV-1", value: 1000, currency: "USD" },
      },
      skipCbeSettlement: true,
    });

    // Payment/settlement orchestration completes…
    expect(["COMPLETED", "PARTIAL", "FAILED"]).toContain(result.orchestrationStatus);

    // …but NO customs-document submission happened:
    expect(result.aciWorkflowState).toBe("ACID_PENDING");
    expect(result.cargox).toBeDefined();
    expect(result.cargox?.status).toBe("NOT_TRIGGERED");
    expect(result.nafeza?.status).toBe("EXTERNAL_IMPORTER_PROCESS");

    // Truthful separation notice is present (C-03.3):
    expect(result.customsDocumentNotice).toMatch(/Payment confirmed/i);
    expect(result.customsDocumentNotice).toMatch(/not yet confirmed/i);
  });

  it("never fabricates an ACID in the orchestration result (C-01 regression)", async () => {
    const result = await orchestrateStage1Payment({
      ustn: "SGTX-EG-26-F3A-2",
      skipCbeSettlement: true,
    });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toMatch(/ACID-\d+/);
    expect(serialized).not.toMatch(/ACI\d{8}-\d{4}/);
  });

  it("does not call the ETA step unless explicitly requested", async () => {
    const result = await orchestrateStage1Payment({
      ustn: "SGTX-EG-26-F3A-3",
      invoiceData: { supplier: { name: "S", taxId: "T" } },
      skipCbeSettlement: true,
    });
    expect(result.eta).toBeUndefined();
  });
});

describe("GGOV4 (corrected): governor gate validates NAFEZA-issued 19-digit ACIDs only", () => {
  it("DENIES the previously-accepted fabricated ACID-<epoch> pattern", async () => {
    const result = await governorPrescreenGov({
      ustn: "SGTX-EG-26-F3A-1",
      acid: "ACID-1765000000000",
    });
    expect(result.verdict).toBe("DENY");
    expect(result.conditions.join(" ")).toMatch(/fabricated pattern/);
  });

  it("DENIES the previously-accepted ACIYYYYMMDD-NNNN pattern", async () => {
    const result = await governorPrescreenGov({
      ustn: "SGTX-EG-26-F3A-1",
      acid: "ACI20261107-0001",
    });
    expect(result.verdict).toBe("DENY");
    expect(result.conditions.join(" ")).toMatch(/fabricated pattern/);
  });

  it("DENIES a non-string (numeric) ACID — leading zeros must be preserved", async () => {
    const result = await governorPrescreenGov({
      ustn: "SGTX-EG-26-F3A-1",
      acid: 1234567890123456789 as unknown as string,
    });
    expect(result.verdict).toBe("DENY");
    expect(result.conditions.join(" ")).toMatch(/19-digit string/);
  });

  it("ACCEPTS a NAFEZA-issued 19-digit ACID", async () => {
    const result = await governorPrescreenGov({
      ustn: "SGTX-EG-26-F3A-1",
      acid: "1234567890123456789",
    });
    expect(result.verdict).not.toBe("DENY");
  });

  it("Amendment 4: DENIES a malformed USTN (external identifiers are not USTNs)", async () => {
    const result = await governorPrescreenGov({
      ustn: "1234567890123456789", // a NAFEZA ACID is NOT a USTN
    });
    expect(result.verdict).toBe("DENY");
    expect(result.conditions.join(" ")).toMatch(/not canonically valid/i);
  });

  it("Amendment 4: ACCEPTS a canonical v18 USTN", async () => {
    const result = await governorPrescreenGov({ ustn: "SGTX-EG-26-F3A-12" });
    expect(result.verdict).not.toBe("DENY");
  });
});
