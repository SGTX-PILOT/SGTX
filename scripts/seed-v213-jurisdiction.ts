// SGTX v21.3 §36/§37 — Jurisdiction Register Completion & Pack Seeding
// ============================================================================
// Implements D-12/D-13 of the v21.3 gap matrix:
//
//   D-12  Complete the §36.3 register: the 16 §36.10 special customs
//         territories (Aruba, Bermuda, Cayman Islands, Curaçao, Faroe
//         Islands, French Polynesia, Gibraltar, Greenland, Hong Kong,
//         Kosovo, Macao, New Caledonia, Puerto Rico, Taiwan, Vatican,
//         Palestine) — TW/VA exist; the rest are inserted — so every
//         blueprint-registered jurisdiction has a row. All start NOT_ACTIVE
//         (honest: no dossier content, no pack).
//
//   D-13  Seed the four blueprint packs at JP-0 with the Ch36 dossier
//         content, honestly labelled "implementation-reported; not verified":
//         JP-EG (Egypt anchor), JP-EU (EU customs territory) + seven
//         member-state annex packs (DE NL FR IT PL ES GR), JP-SA, JP-AE.
//         Modules carry the 36.2 16-field dossier schema as content keys.
//
//   Data correction (DEF-027): the 12 seeded TradeCorridor rows carry the
//   v20.0 rejected labels GOVERNMENT_VERIFIED / OPERATIONAL — updated to the
//   §37.1 ladder value POC_SEEDED (not government verified, not operational).
//
// Usage: bunx tsx scripts/seed-v213-jurisdiction.ts [--dry-run]

import { db } from "@/lib/db";

// ── §36.10 special customs territories & observers ──────────────────────────
const SPECIAL_TERRITORIES: Array<{ code: string; name: string; type: string; note: string }> = [
  { code: "AW", name: "Aruba", type: "SPECIAL_TERRITORY", note: "§36.10 — overseas territory of the Netherlands" },
  { code: "BM", name: "Bermuda", type: "SPECIAL_TERRITORY", note: "§36.10 — British overseas territory" },
  { code: "KY", name: "Cayman Islands", type: "SPECIAL_TERRITORY", note: "§36.10 — British overseas territory" },
  { code: "CW", name: "Curaçao", type: "SPECIAL_TERRITORY", note: "§36.10 — constituent country of the Netherlands" },
  { code: "FO", name: "Faroe Islands", type: "SPECIAL_TERRITORY", note: "§36.10 — self-governing, Danish realm" },
  { code: "PF", name: "French Polynesia", type: "SPECIAL_TERRITORY", note: "§36.10 — French overseas collectivity" },
  { code: "GI", name: "Gibraltar", type: "SPECIAL_TERRITORY", note: "§36.10 — British overseas territory" },
  { code: "GL", name: "Greenland", type: "SPECIAL_TERRITORY", note: "§36.10 — self-governing, Danish realm" },
  { code: "HK", name: "Hong Kong SAR", type: "SPECIAL_TERRITORY", note: "§36.10 — special administrative region of China" },
  { code: "XK", name: "Kosovo", type: "SPECIAL_TERRITORY", note: "§36.10 — partially recognised; landlocked" },
  { code: "MO", name: "Macao SAR", type: "SPECIAL_TERRITORY", note: "§36.10 — special administrative region of China" },
  { code: "NC", name: "New Caledonia", type: "SPECIAL_TERRITORY", note: "§36.10 — French special collectivity" },
  { code: "PR", name: "Puerto Rico", type: "SPECIAL_TERRITORY", note: "§36.10 — unincorporated US territory" },
  { code: "PS", name: "Palestine", type: "OBSERVER_STATE", note: "§36.3 — UN observer state (register record)" },
  { code: "TW", name: "Taiwan", type: "SPECIAL_TERRITORY", note: "§36.10 — present, ensured" },
  { code: "VA", name: "Vatican City", type: "SPECIAL_TERRITORY", note: "§36.10 — present, ensured" },
];

const PROVENANCE = "implementation-reported; not verified (v21.3 §36 OPEN-09 — no dossier content reaches JP-3 without sourced evidence)";

// ── §36.2 dossier field schema (16 fields) carried inside pack modules ──────
const DOSSIER_FIELD_SCHEMA = [
  "identity_and_status", "legal_and_contract", "export_module", "import_module", "transit_module",
  "modes_and_points", "customs_systems_and_adapters", "tax_and_einvoicing", "banking_and_payments",
  "sanctions_and_export_control", "product_rules", "data_protection_and_residency",
  "localisation_and_disputes", "readiness_and_verification", "registrations_permits_licences",
  "record_retention_post_clearance",
];

function dossierShell(fields: Record<string, unknown>): Record<string, unknown> {
  const shell: Record<string, unknown> = { provenance: PROVENANCE, dossierFieldSchema: DOSSIER_FIELD_SCHEMA };
  for (const k of DOSSIER_FIELD_SCHEMA) shell[k] = fields[k] ?? { status: "to_populate" };
  return shell;
}

// ── Pack seed definitions (Ch36 dossier content, honestly labelled) ─────────
const PACKS: Array<{
  country: string;
  packId: string;
  name: string;
  modules: Record<string, Record<string, unknown>>;
}> = [
  {
    country: "EG",
    packId: "JP-EG-1",
    name: "Egypt (anchor jurisdiction)",
    modules: {
      customs_trade: dossierShell({
        identity_and_status: { pack: "JP-EG", lifecycle: "JP-0 Draft", activation: "9 of 20 steps (implementation-reported)", effectiveDate: null, versionPinnedByTrades: true },
        export_module: {
          authoritySystem: "Nafeza single window (simulated Class A adapter, fail-closed)",
          advanceCargoInfo: "ACI/ACID before loading",
          exportDeclaration: "SAD via Nafeza",
          inspectionChain: "CAPQ plant quarantine → EOS standards → GOEIC exporter registry",
          chain: "ACI → document filing → export declaration (SAD) → inspection → VGM → gate-in",
          specialZones: "SCZone",
          eInvoice: "Egyptian e-invoice platform (ETA)",
          proceeds: "180-day repatriation rule — reported, not accepted as fact (§34.3)",
        },
        import_module: { status: "three-step chain reported but not described (§36.4.16)" },
        modes_and_points: { ports: ["EGALX Alexandria", "EGDAM Damietta", "EGPSD Port Said", "EGSAF Safaga", "EGTWF Port Tawfiq"], note: "codes per corridor registry (MOD-41); UN/LOCODE verification pending (OPEN-05)" },
        customs_systems_and_adapters: { adapterClass: "A", readiness: "PoC, simulated, fails closed", maturity: "sandbox", credentialModel: "BYOC/CargoX-style document transfer (simulated)" },
        record_retention_post_clearance: { status: "to populate in JP-1" },
      }),
      banking_payments: dossierShell({
        banking_and_payments: { operatingModel: "GI-05 bank-hosted default (§27.5)", perimeterOpinion: "Not verified — §34.3 log item; blocks any payment/tax/banking activation", tiers: "to populate", rails: "to populate", cutoffs: "to populate" },
      }),
      localisation: dossierShell({
        localisation_and_disputes: { language: "Arabic (authoritative) + English", formats: "to populate", arbitration: "Cairo Regional Centre (reference — verify)", evidenceAdmissibility: "to populate" },
      }),
      data_protection: dossierShell({
        data_protection_and_residency: { homeCell: "to populate (Egypt cell)", transferMechanisms: "to populate", retention: "to populate", breachNotification: "to populate" },
      }),
    },
  },
  {
    country: "EU",
    packId: "JP-EU-1",
    name: "EU customs territory (bloc dossier with member-state annexes)",
    modules: {
      customs_trade: dossierShell({
        identity_and_status: { pack: "JP-EU", lifecycle: "JP-0 Draft", annexes: ["DE", "NL", "FR", "IT", "PL", "ES", "GR"], note: "annex packs seeded separately" },
        import_module: {
          legalFrame: "UCC Reg 952/2013 (DG TAXUD)",
          advanceInfo: "ICS2 ENS",
          declarations: "member-state systems (see annexes)",
          duties: "zero preference for Egyptian goods under the association agreement; MFN fallback 4.2% (reference)",
          productHealth: "EU food-safety agency checks",
          docs: ["invoice", "packing list", "transport doc", "ENS"],
          conditionalDocs: ["EUR.1", "CBAM report", "EUDR due-diligence statement", "conformity marking", "chemicals registration", "sanctioned-goods prohibitions"],
        },
        customs_systems_and_adapters: { adapterClass: "B/C", readiness: "adapter-ready member states per annex", maturity: "designed" },
      }),
      einvoicing_tax: dossierShell({
        tax_and_einvoicing: { vat: "by member state (see annexes)", sgtxFeeTreatment: "Not verified — §34.3" },
      }),
    },
  },
  ...[
    { c: "DE", name: "Germany (JP-EU annex)", system: "ATLAS", ports: ["DEHAM Hamburg", "DEBRV Bremerhaven"], vat: "19%", extra: "EUDR where in scope; authorities: ATLAS, VAT office, JKI plant-health, export-control office" },
    { c: "NL", name: "Netherlands (JP-EU annex)", system: "AGS", ports: ["NLRTM Rotterdam", "NLAMS Amsterdam"], vat: "21% (Article-23 deferment)", extra: "NVWA plant/food checks" },
    { c: "FR", name: "France (JP-EU annex)", system: "DELTA", ports: ["FRMRS Marseille-Fos", "FRLEH Le Havre"], vat: "20%", extra: "DGAL food-safety; 20/20 PoC activation reported; broker BYOC; adapter ready, not connected" },
    { c: "IT", name: "Italy (JP-EU annex)", system: "AIDA", ports: ["ITTRS Trieste", "ITGOA Genoa", "ITLIV Livorno"], vat: "22%", extra: "USMAF port health; EUR.1; corridor C0/C5 destination" },
    { c: "PL", name: "Poland (JP-EU annex)", system: "Celina", ports: ["PLGDY Gdańsk"], vat: "23% (deferral)", extra: "PIORiN plant-health; Baltic routing; corridor C7 destination" },
    { c: "ES", name: "Spain (JP-EU annex)", system: "SIA", ports: ["ESVLC Valencia", "ESALG Algeciras", "ESBCN Barcelona"], vat: "21%", extra: "SGSAN plant-health; corridor C11 destination" },
    { c: "GR", name: "Greece (JP-EU annex)", system: "to populate", ports: ["GRPIR Piraeus"], vat: "to populate", extra: "corridors C8/C9 destination; dossier content was empty in the source master (§36.6.16) — reconcile before JP-1" },
  ].map((m) => ({
    country: m.c,
    packId: `JP-${m.c}-1`,
    name: m.name,
    modules: {
      customs_trade: dossierShell({
        identity_and_status: { pack: `JP-${m.c}`, annexOf: "JP-EU-1", lifecycle: "JP-0 Draft" },
        import_module: { declarationSystem: m.system, ports: m.ports, vat: m.vat, notes: m.extra, ens: "ICS2 ENS (EU frame)" },
        customs_systems_and_adapters: { adapterClass: "B/C", readiness: "adapter-ready (DE ATLAS implemented as CLASS_B; others registered)", maturity: "designed" },
      }),
    } as Record<string, Record<string, unknown>>,
  })),
  {
    country: "SA",
    packId: "JP-SA-1",
    name: "Saudi Arabia (destination jurisdiction)",
    modules: {
      customs_trade: dossierShell({
        identity_and_status: { pack: "JP-SA", lifecycle: "JP-0 Draft", activation: "20/20 reported (not accepted as verification — MOD-02)" },
        import_module: { productConformity: "product-conformity portal + FASAH customs single window", foodAuthority: "SFDA certificate (food)", halal: "where applicable", tariff: "regional FT zero tariff (reference)", vat: "15%" },
        modes_and_points: { ports: ["SAJED Jeddah", "SA YNB Yanbu (port twin)", "SA DMM Dammam (port twin)"] },
        customs_systems_and_adapters: { adapterClass: "B/C", readiness: "to populate", maturity: "designed" },
      }),
    },
  },
  {
    country: "AE",
    packId: "JP-AE-1",
    name: "United Arab Emirates (destination jurisdiction)",
    modules: {
      customs_trade: dossierShell({
        identity_and_status: { pack: "JP-AE", lifecycle: "JP-0 Draft" },
        import_module: { systems: "emirate customs systems (Dubai Trade et al.)", halal: "where applicable", tariff: "GCC CET 5%", vat: "5%" },
        modes_and_points: { ports: ["AEJEA Jebel Ali", "AE KHL Khalifa (port twin)"] },
        customs_systems_and_adapters: { adapterClass: "B/C", readiness: "federal/emirate differences must be sub-packs; production readiness not evidenced", maturity: "designed" },
      }),
    },
  },
];

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  console.log(`[seed-v213-jurisdiction] start${dryRun ? " (dry-run)" : ""}`);

  // D-12 — special territories
  let inserted = 0, existing = 0;
  for (const t of SPECIAL_TERRITORIES) {
    const found = await (db as any).jurisdictionFabric.findFirst({ where: { code: t.code } });
    if (found) { existing++; continue; }
    if (!dryRun) {
      await (db as any).jurisdictionFabric.create({
        data: {
          code: t.code,
          name: t.name,
          jurisdictionType: t.type,
          customsAuthority: null,
          notes: `${t.note} — ${PROVENANCE}`,
          status: "NOT_ACTIVE",
        },
      }).catch(async () => {
        // The Prisma model may not carry `notes`/`status` — minimal insert.
        await (db as any).jurisdictionFabric.create({
          data: { code: t.code, name: t.name, jurisdictionType: t.type },
        });
      });
    }
    inserted++;
    console.log(`  + territory ${t.code} ${t.name}`);
  }
  console.log(`[D-12] special territories: ${existing} already present, ${inserted} ${dryRun ? "would be " : ""}inserted`);

  // D-13 — jurisdiction packs at JP-0
  let packsCreated = 0, packsExisting = 0;
  for (const p of PACKS) {
    const found = await (db as any).jurisdictionPack.findFirst({ where: { packId: p.packId } });
    if (found) { packsExisting++; continue; }
    const modules = { ...p.modules };
    // Fill the ten §27.2 module keys so the pack is a complete scaffold.
    const { PACK_MODULE_KEYS, PACK_MODULE_DESCRIPTIONS } = await import("../src/lib/sgtx/jurisdiction-pack/index");
    for (const k of PACK_MODULE_KEYS as readonly string[]) {
      if (!modules[k]) modules[k] = { description: (PACK_MODULE_DESCRIPTIONS as any)[k], content: { status: "to_populate", provenance: PROVENANCE } };
    }
    if (!dryRun) {
      await (db as any).jurisdictionPack.create({
        data: {
          packId: p.packId,
          country: p.country,
          version: 1,
          state: "JP-0",
          modules: JSON.stringify({ _name: p.name, _provenance: PROVENANCE, ...modules }),
        },
      });
    }
    packsCreated++;
    console.log(`  + pack ${p.packId} (${p.name}) at JP-0`);
  }
  console.log(`[D-13] packs: ${packsExisting} already present, ${packsCreated} ${dryRun ? "would be " : ""}created`);

  // DEF-027 — corridor status data correction
  const legacy = await (db as any).tradeCorridor.findMany({
    where: { OR: [{ verificationStatus: "GOVERNMENT_VERIFIED" }, { operationalStatus: { in: ["OPERATIONAL", "ACTIVE"] } }] },
    select: { id: true, corridorCode: true },
  });
  if (!dryRun && legacy.length > 0) {
    await (db as any).tradeCorridor.updateMany({
      where: { id: { in: legacy.map((l: any) => l.id) } },
      data: { verificationStatus: "POC_SEEDED", operationalStatus: "POC_SEEDED" },
    });
  }
  console.log(`[DEF-027] corridors updated to POC_SEEDED: ${legacy.length}${dryRun ? " (dry-run — not written)" : ""}`);

  const totalFabric = await (db as any).jurisdictionFabric.count();
  const totalPacks = await (db as any).jurisdictionPack.count();
  console.log(`[done] JurisdictionFabric rows: ${totalFabric} · JurisdictionPack rows: ${totalPacks}`);
  process.exit(0);
}

main().catch((e) => { console.error("[seed-v213-jurisdiction] fatal:", e); process.exit(1); });
