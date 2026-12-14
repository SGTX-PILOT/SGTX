// ═══════════════════════════════════════════════════════════════════════════════
// PORTAL WIZARDS — Blueprint contract tests (v21.2.10 §4.3, only source of truth)
// ═══════════════════════════════════════════════════════════════════════════════
// Validates that every registered individual portal wizard complies with the
// canonical wizard contract:
//   • §4.3.1  — exactly 6 steps in order with the blueprint one-click actions
//   • §4.3.9  — readiness = FIVE canonical categories with exact weights
//               (Company 35 / Banking 25 / Trade 20 / Security 15 / Legal 5)
//   • §4.3.9.3 — score = mandatory items ×100 with tier table
//               (100 full / 85–99 mostly / 70–84 partial / <70 blocked)
//   • threshold — readinessThreshold = 70 (blocked threshold)
//   • per-portal specifics (importer: import licence + CFR default + customs
//     broker optional item; exporter: export licence + EXW default + shipping
//     lines optional item)
// ═══════════════════════════════════════════════════════════════════════════════

import { describe, it, expect } from "vitest";
import { PORTAL_WIZARDS, getPortalWizard, individualWizardPortals } from "@/lib/sgtx/identity/wizards/registry";
import { computeReadinessResult, type PortalWizardDefinition } from "@/lib/sgtx/identity/wizards/types";
import { buildImporterKybDocs } from "@/lib/sgtx/identity/wizards/importer";
import { buildExporterKybDocs } from "@/lib/sgtx/identity/wizards/exporter";

const CANONICAL_STEPS = [
  { step: 1, action: "Confirm GTID" },
  { step: 2, action: "Verify & Continue" },
  { step: 3, action: "Submit Documents" },
  { step: 4, action: "Save Preferences" },
  { step: 5, action: "Save Resources" },
  { step: 6, action: "Complete & Go Live" },
];

const CANONICAL_READINESS: Record<string, number> = {
  company: 35,
  banking: 25,
  trade: 20,
  security: 15,
  legal: 5,
};

function expectCanonicalWizardContract(def: PortalWizardDefinition) {
  // §4.3.1 — six steps, blueprint order + one-click actions
  expect(def.steps).toHaveLength(6);
  CANONICAL_STEPS.forEach((expected, i) => {
    expect(def.steps[i].step).toBe(expected.step);
    expect(def.steps[i].oneClickAction).toBe(expected.action);
  });

  // §4.3.9 — five canonical readiness categories with exact weights
  expect(def.readiness).toHaveLength(5);
  const totalWeight = def.readiness.reduce((s, c) => s + c.weight, 0);
  expect(totalWeight).toBe(100);
  for (const cat of def.readiness) {
    expect(CANONICAL_READINESS[cat.id]).toBeDefined();
    expect(cat.weight).toBe(CANONICAL_READINESS[cat.id]);
    // Every category carries the per-item checklist (§4.3.9.2)
    expect((cat.items?.length ?? 0)).toBeGreaterThan(0);
  }

  // §4.3.9.3 — threshold is the blocked threshold (70)
  expect(def.readinessThreshold).toBe(70);

  // Every category item has a predicate and mandatory/optional marking
  for (const cat of def.readiness) {
    for (const item of cat.items ?? []) {
      expect(typeof item.satisfiedBy).toBe("function");
      expect(typeof item.mandatory).toBe("boolean");
    }
  }
}

describe("portal wizard registry", () => {
  it("registers all twelve portals (1–12, v21.2.10 §16.1.2)", () => {
    expect(individualWizardPortals().sort()).toEqual([
      "admin", "bank", "cbr", "exporter", "gov", "importer", "lab",
      "lsp", "marketplace-partner", "pfi", "qc", "ship",
    ]);
    expect(PORTAL_WIZARDS.importer.portalNumber).toBe(1);
    expect(PORTAL_WIZARDS.exporter.portalNumber).toBe(2);
    expect(PORTAL_WIZARDS.lsp.portalNumber).toBe(3);
    expect(PORTAL_WIZARDS.ship.portalNumber).toBe(4);
    expect(PORTAL_WIZARDS.lab.portalNumber).toBe(5);
    expect(PORTAL_WIZARDS.qc.portalNumber).toBe(6);
    expect(PORTAL_WIZARDS.cbr.portalNumber).toBe(7);
    expect(PORTAL_WIZARDS.bank.portalNumber).toBe(8);
    expect(PORTAL_WIZARDS.pfi.portalNumber).toBe(9);
    expect(PORTAL_WIZARDS.gov.portalNumber).toBe(10);
    expect(PORTAL_WIZARDS.admin.portalNumber).toBe(11);
    expect(PORTAL_WIZARDS["marketplace-partner"].portalNumber).toBe(12);
  });

  it("resolves alias keys", () => {
    expect(getPortalWizard("buyer")?.portalKey).toBe("importer");
    expect(getPortalWizard("trader-buyer")?.portalKey).toBe("importer");
    expect(getPortalWizard("seller")?.portalKey).toBe("exporter");
    expect(getPortalWizard("trader-seller")?.portalKey).toBe("exporter");
    expect(getPortalWizard("unknown-portal")).toBeNull();
  });
});

describe("importer wizard (portal #1) — blueprint contract", () => {
  const wiz = PORTAL_WIZARDS.importer;

  it("satisfies the canonical wizard contract", () => {
    expectCanonicalWizardContract(wiz);
  });

  it("is buyer-scoped (TRD, BUY mode)", () => {
    expect(wiz.entityType).toBe("TRD");
    expect(wiz.traderMode).toBe("BUY");
  });

  it("§4.3.5 — default incoterm is the blueprint example (CFR)", () => {
    const incotermField = wiz.steps[3].fields.find((f) => f.name === "defaultIncoterm");
    expect(incotermField?.defaultValue).toBe("CFR");
  });

  it("§4.3.3 — collects the import licence (TRD-only field)", () => {
    const licence = wiz.steps[1].fields.find((f) => f.name === "importLicenceNumber");
    expect(licence).toBeDefined();
    expect(licence?.required).toBe(true);
  });

  it("§4.3.6 — buyer resources: commodities with packaging, ports, logistics providers", () => {
    const resources = wiz.steps[4].fields;
    const commodities = resources.find((f) => f.name === "commodities");
    expect(commodities?.type).toBe("hs-commodities");
    expect(commodities?.withPackaging).toBe(true);
    expect(resources.find((f) => f.name === "importPorts")?.type).toBe("ports");
    expect(resources.find((f) => f.name === "logisticsProviders")).toBeDefined();
  });

  it("§4.3.9.2 — buyer optional trade item is customs broker", () => {
    const trade = wiz.readiness.find((c) => c.id === "trade");
    const broker = trade?.items?.find((i) => i.id === "trade.customs_broker");
    expect(broker).toBeDefined();
    expect(broker?.mandatory).toBe(false);
  });

  it("§4.3.4 — KYB doc set is importer-flavoured (import licence, no export licence)", () => {
    const eg = buildImporterKybDocs("EG").map((d) => d.key);
    expect(eg).toContain("import_licence_cert");
    expect(eg).not.toContain("export_licence_cert");
    expect(eg).toContain("ubo_declaration");
    // sanctions self-declaration merges onto the jurisdiction doc key
    expect(eg).toContain("sanctions_self_declaration");
  });

  it("§4.3.9.2 — legal acknowledgements are mandatory step-6 fields", () => {
    const sandboxFields = wiz.steps[5].fields.map((f) => f.name);
    expect(sandboxFields).toContain("termsAccepted");
    expect(sandboxFields).toContain("privacyAccepted");
    expect(sandboxFields).toContain("feeScheduleAcknowledged");
  });
});

describe("exporter wizard (portal #2) — blueprint contract", () => {
  const wiz = PORTAL_WIZARDS.exporter;

  it("satisfies the canonical wizard contract", () => {
    expectCanonicalWizardContract(wiz);
  });

  it("is seller-scoped (TRD, SELL mode)", () => {
    expect(wiz.entityType).toBe("TRD");
    expect(wiz.traderMode).toBe("SELL");
  });

  it("§4.3.3 — collects the export licence (TRD-only field)", () => {
    const licence = wiz.steps[1].fields.find((f) => f.name === "exportLicenceNumber");
    expect(licence).toBeDefined();
    expect(licence?.required).toBe(true);
  });

  it("§4.3.6 — seller resources: packing options, EXW margin, shipping lines, lab contacts", () => {
    const names = wiz.steps[4].fields.map((f) => f.name);
    expect(names).toContain("packingOptions");
    expect(names).toContain("exwMargin");
    expect(names).toContain("shippingLines");
    expect(names).toContain("labContacts");
  });

  it("§4.3.9.2 — seller optional trade item is shipping lines", () => {
    const trade = wiz.readiness.find((c) => c.id === "trade");
    const lines = trade?.items?.find((i) => i.id === "trade.shipping_lines");
    expect(lines).toBeDefined();
    expect(lines?.mandatory).toBe(false);
  });

  it("§4.3.4 — KYB doc set is exporter-flavoured (export licence)", () => {
    const eg = buildExporterKybDocs("EG").map((d) => d.key);
    expect(eg).toContain("export_licence_cert");
  });

  it("cites the v21.2.10 blueprint as only source of truth", () => {
    expect(wiz.blueprintRefs.every((r) => r.startsWith("v21.2.10"))).toBe(true);
  });
});

describe("every registered portal — canonical contract sweep (1–12)", () => {
  const EXPECTED_TYPES: Record<string, string> = {
    importer: "TRD", exporter: "TRD", lsp: "LSP", ship: "SHIP", lab: "LAB",
    qc: "QC", cbr: "CBR", bank: "BANK", pfi: "PFI", gov: "GOV", admin: "ADM",
    "marketplace-partner": "MP",
  };

  for (const [key, entityType] of Object.entries(EXPECTED_TYPES)) {
    it(`${key} (#${PORTAL_WIZARDS[key].portalNumber}) satisfies the canonical wizard contract`, () => {
      const def = PORTAL_WIZARDS[key];
      expect(def.entityType).toBe(entityType);
      expect(def.totalSteps).toBe(6);
      expectCanonicalWizardContract(def);
      // §4.3.4 — every portal carries its own KYB document set builder
      expect(typeof def.kybDocs).toBe("function");
      // non-marketplace rule on every wizard
      expect(def.nonMarketplaceRule.length).toBeGreaterThan(10);
    });
  }

  it("trader modes: importer BUY, exporter SELL, all others undefined", () => {
    expect(PORTAL_WIZARDS.importer.traderMode).toBe("BUY");
    expect(PORTAL_WIZARDS.exporter.traderMode).toBe("SELL");
    for (const key of ["lsp", "ship", "lab", "qc", "cbr", "bank", "pfi", "gov", "admin", "marketplace-partner"]) {
      expect(PORTAL_WIZARDS[key].traderMode).toBeUndefined();
    }
  });
});

describe("computeReadinessResult — §4.3.9.3 deterministic scoring", () => {
  const wiz = PORTAL_WIZARDS.importer;

  it("empty values → Not Ready, trade blocked (only the vacuous MFA item passes)", () => {
    const r = computeReadinessResult(wiz.readiness, {});
    // MFA is "if tenant policy requires" — default policy doesn't require it,
    // so that single mandatory item is vacuously satisfied (1/14 → 7%).
    expect(r.completedMandatory).toBe(1);
    expect(r.scorePct).toBe(7);
    expect(r.tier).toBe("NOT_READY");
    expect(r.canCreateTrade).toBe(false);
  });

  it("all mandatory items → 100% Fully Ready", () => {
    const values: Record<string, unknown> = {
      country: "EG",
      countryDocValues: { commercial_register: "123", tax_card: "456" },
      officeAddress: { address: "Port Said St", city: "Alexandria" },
      legalNameEn: "Mediterranean Import Co.",
      contactEmail: "info@example.com",
      contactPhone: "201001234567",
      documents: [
        { key: "commercial_register", fileName: "cr.pdf" },
        { key: "ubo_declaration", fileName: "ubo.pdf" },
        { key: "import_licence_cert", fileName: "imp.pdf" },
        { key: "sanctions_declaration", fileName: "sanc.pdf" },
      ],
      commodities: [{ name: "Frozen Strawberries", hsCode: "081110", packaging: "Cartons 10 kg" }],
      importPorts: ["EGDAM"],
      defaultIncoterm: "CFR",
      __passkeyEnrolled: true,
      termsAccepted: true,
      privacyAccepted: true,
      feeScheduleAcknowledged: true,
    };
    const r = computeReadinessResult(wiz.readiness, values);
    expect(r.scorePct).toBe(100);
    expect(r.tier).toBe("FULLY_READY");
    expect(r.canCreateTrade).toBe(true);
  });

  it("tier boundaries follow the §4.3.9.3 table", () => {
    // Directly probe the tier function through a synthetic category set.
    const mk = (completed: number, total: number) => {
      const items = Array.from({ length: total }, (_, i) => ({
        id: `i${i}`,
        name: `item ${i}`,
        mandatory: true,
        satisfiedBy: () => i < completed,
      }));
      return [
        {
          id: "x",
          name: "X",
          description: "",
          weight: 100,
          mandatory: true,
          satisfiedBy: () => completed === total,
          items,
        },
      ];
    };
    // 13/13 → 100
    expect(computeReadinessResult(mk(13, 13), {}).tier).toBe("FULLY_READY");
    // 85–99 band: 11/13 ≈ 84.6 → rounds to 85? Math.round(84.615)=85 → MOSTLY
    const eleven = computeReadinessResult(mk(11, 13), {});
    expect(eleven.scorePct).toBe(85);
    expect(eleven.tier).toBe("MOSTLY_READY");
    expect(eleven.canCreateTrade).toBe(true);
    // 70–84 band: 10/13 ≈ 76.9 → PARTIALLY with limitation note
    const ten = computeReadinessResult(mk(10, 13), {});
    expect(ten.scorePct).toBe(77);
    expect(ten.tier).toBe("PARTIALLY_READY");
    expect(ten.canCreateTrade).toBe(true);
    expect(ten.limitation).toContain("pre-approved corridors");
    // <70: 9/13 ≈ 69.2 → NOT_READY, blocked
    const nine = computeReadinessResult(mk(9, 13), {});
    expect(nine.scorePct).toBe(69);
    expect(nine.tier).toBe("NOT_READY");
    expect(nine.canCreateTrade).toBe(false);
  });
});
