// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — TECHNOLOGY PROVIDER INTEGRATION FRAMEWORK (TPIF) — PROVIDER REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════
// The canonical registry of commercial technology providers that SGTX is
// designed to integrate — electronic bill of lading (eBL) platforms, pre-
// shipment inspection (PSI) bodies, laboratory networks, trucking marketplaces
// and tracking/visibility networks.
//
// DESIGN CONTRACT (v21.4 — 2026-12-01, COO/CTO/PM directive):
//   • NONE of these providers is live-integrated yet. Every provider ships a
//     POC ADAPTER — a faithful simulation of its real API contract (request
//     shape, response shape, artifact format, latency class) so end-to-end
//     orchestration can be demonstrated TODAY while production keys are
//     being obtained from each provider.
//   • The registry is code-defined and canonical (same pattern as the
//     Jurisdiction Fabric seed) — no DB drift possible. POC run EVIDENCE is
//     persisted (TechProviderPocRun); the registry itself is read-only.
//   • Selection is JURISDICTION-DRIVEN: the orchestrator picks providers by
//     the legal regime that governs each workflow step (export jurisdiction,
//     import jurisdiction, carrier jurisdiction, financing jurisdiction) —
//     never a hard-coded vendor.
//
// Integration lifecycle per provider (mirrors IntegrationCatalog §3):
//   POC_READY (this session) → CONTACTED → SANDBOX_CONNECTED →
//   CERTIFICATION_PENDING → PRODUCTION_READY → PRODUCTION_CONNECTED
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Provider categories ─────────────────────────────────────────────────────

export type ProviderCategory =
  | "EBL"          // Electronic bill of lading / transferable documents
  | "INSPECTION"   // Pre-shipment inspection & conformity certification
  | "LAB"          // Laboratory testing & analysis networks
  | "TRUCKING"     // Land-transport carrier marketplaces
  | "TRACKING";    // Multimodal shipment visibility networks

export interface CategoryMeta {
  key: ProviderCategory;
  label: string;
  shortLabel: string;
  description: string;
  accent: string;
}

export const PROVIDER_CATEGORIES: CategoryMeta[] = [
  {
    key: "EBL",
    label: "eBL & Transferable Documents",
    shortLabel: "eBL",
    description:
      "Electronic bills of lading and transferable records — issuance, title transfer, surrender and verification under MLETR-aligned national laws.",
    accent: "#22d3ee",
  },
  {
    key: "INSPECTION",
    label: "Inspection & Conformity",
    shortLabel: "Inspection",
    description:
      "Pre-shipment inspection, certificates of conformity and mandatory PSI programs appointed by national standards bodies.",
    accent: "#fbbf24",
  },
  {
    key: "LAB",
    label: "Laboratory Testing",
    shortLabel: "Lab",
    description:
      "Accredited laboratory networks for pesticide residues, microbiology, mycotoxins and food-safety certification at origin.",
    accent: "#34d399",
  },
  {
    key: "TRUCKING",
    label: "Trucking & Land Transport",
    shortLabel: "Trucking",
    description:
      "Carrier marketplaces for pre-carriage and last-mile trucking with verified drivers, live GPS and digital proof of delivery.",
    accent: "#fb7185",
  },
  {
    key: "TRACKING",
    label: "Tracking & Visibility",
    shortLabel: "Tracking",
    description:
      "Multimodal shipment visibility — ocean, air, rail and road milestone events normalised into the SGTX event spine.",
    accent: "#a78bfa",
  },
];

// ─── Registry entry shape ────────────────────────────────────────────────────

export type ProviderStatus =
  | "POC_READY"        // simulated adapter complete — end-to-end demonstrable
  | "CONTRACT_DRAFT"   // commercial conversation started, adapter ready
  | "NOT_INTEGRATED";  // registry-only (recognised, no adapter yet)

export interface ProviderEndpoint {
  verb: "GET" | "POST" | "PUT" | "PATCH";
  path: string;
  purpose: string;
}

export interface MandatoryScheme {
  country: string;   // ISO-3166 alpha-2
  scheme: string;    // e.g. "NAFEZA ACID (Egypt advance cargo info)"
  note?: string;
}

export interface TechProvider {
  key: string;
  name: string;
  category: ProviderCategory;
  hq: string;
  founded: number;
  tagline: string;
  /** Legal instruments that make the provider's documents admissible. */
  legalBasis: string[];
  /** ISO alpha-2 codes where the provider operates / is recognised. */
  jurisdictions: string[];
  /** Schemes where the provider is a legally appointed channel. */
  mandatoryIn: MandatoryScheme[];
  capabilities: string[];
  integration: {
    style: string;       // "REST · signed JWT", "REST · wallet keys", …
    authModel: string;
    sandbox: string;     // simulated base URL the POC adapter exposes
    endpoints: ProviderEndpoint[];
  };
  pocAdapter: boolean;
  status: ProviderStatus;
  accent: string;
  website: string;
}

// ─── The registry — 16 providers, 5 categories ───────────────────────────────

export const TECH_PROVIDERS: TechProvider[] = [
  // ══════════════════════ EBL & TRANSFERABLE DOCUMENTS (6) ═══════════════════
  {
    key: "tradetrust",
    name: "TradeTrust",
    category: "EBL",
    hq: "Singapore",
    founded: 2020,
    tagline: "Open-source framework for transferable documents on the OpenAttestation / TrustVC stack.",
    legalBasis: [
      "UNCITRAL MLETR (Singapore Electronic Transactions Act 2010, s.8B — transferable electronic documents)",
      "Singapore IMDA / MPA digitalPORT@SG eBL pilots",
    ],
    jurisdictions: ["SG", "MY", "TH", "ID", "VN", "PH", "AU", "NZ", "GB"],
    mandatoryIn: [],
    capabilities: [
      "Issue wrapped eBL (document store + token registry)",
      "Title transfer with holder-of-key proof",
      "Surrender to carrier for telex-release equivalent",
      "Cryptographic verification (merkle root + DID)",
    ],
    integration: {
      style: "REST · signed JWT (OpenAttestation v4)",
      authModel: "Ethereum key-pair wallet signature + OAuth2 client credentials",
      sandbox: "https://api.poc.tradetrust.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/documents/wrap", purpose: "Wrap trade document into a transferable record" },
        { verb: "POST", path: "/documents/:id/transfer", purpose: "Transfer title to next holder" },
        { verb: "POST", path: "/documents/:id/surrender", purpose: "Surrender eBL to carrier" },
        { verb: "GET", path: "/documents/:id/verify", purpose: "Verify merkle root + signature" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#22d3ee",
    website: "https://tradetrust.io",
  },
  {
    key: "enigio",
    name: "Enigio (trace:original)",
    category: "EBL",
    hq: "Stockholm, Sweden",
    founded: 2018,
    tagline: "A single digital original document — blockchain-anchored, works offline, no vendor lock-in.",
    legalBasis: [
      "UNCITRAL MLETR (Sweden — eIDAS recognition of transferable electronic documents)",
      "EU eIDAS No 910/2014 (advanced electronic seals)",
    ],
    jurisdictions: ["SE", "DE", "NL", "FR", "ES", "IT", "PL", "FI", "GB", "CH", "US", "SG", "AE"],
    mandatoryIn: [],
    capabilities: [
      "Create trace:original digital original (JSON + PDF/A-3 embedded)",
      "Anchoring proof hash on public blockchain",
      "Instant transfer of possession — no central registry required",
      "Verify authenticity offline with public key",
    ],
    integration: {
      style: "REST · signed payload (trace:original SDK)",
      authModel: "X.509 e-seal (qualified) + HMAC request signing",
      sandbox: "https://api.poc.enigio.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/originals", purpose: "Create a trace:original eBL" },
        { verb: "POST", path: "/originals/:anchorId/transfer", purpose: "Transfer the original to a new holder" },
        { verb: "GET", path: "/originals/:anchorId/validate", purpose: "Validate chain of custody + anchor" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#2dd4bf",
    website: "https://enigio.com",
  },
  {
    key: "cargox",
    name: "CargoX (Ultra)",
    category: "EBL",
    hq: "Zug, Switzerland / Ljubljana, Slovenia",
    founded: 2018,
    tagline: "Blockchain document transfer (BDT) — the appointed channel for Egypt's NAFEZA ACID advance cargo regime.",
    legalBasis: [
      "Egypt Customs Law 207/2020 + NAFEZA ministerial decrees (BDT submission mandatory for ACID)",
      "MLETR-aligned recognition via Swiss e-signature law (ZertES)",
    ],
    jurisdictions: ["EG", "CH", "SI", "IT", "GR", "TR", "CY", "HR", "RS"],
    mandatoryIn: [
      {
        country: "EG",
        scheme: "NAFEZA ACID — Advance Cargo Information Declaration",
        note: "Egyptian importers obtain an ACID number; export documents MUST be lodged via CargoX BDT before loading.",
      },
    ],
    capabilities: [
      "BDT document lodging to NAFEZA ACID",
      "eBL issuance + transfer (Ethereum public blockchain notarisation)",
      "Company wallet identity verification",
      "Document-level status webhooks to SGTX",
    ],
    integration: {
      style: "REST · wallet keys (CargoX Identity API)",
      authModel: "Blockchain key-pair + CargoX company wallet challenge",
      sandbox: "https://api.poc.cargox.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/bdt/documents", purpose: "Upload + notarise a BDT document for ACID" },
        { verb: "POST", path: "/bdt/documents/:docId/submit/nafeza", purpose: "Submit document to NAFEZA ACID" },
        { verb: "GET", path: "/bdt/documents/:docId/status", purpose: "Track NAFEZA acceptance" },
        { verb: "POST", path: "/ebl/:docId/transfer", purpose: "Transfer eBL title" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#fbbf24",
    website: "https://cargox.io",
  },
  {
    key: "bolero",
    name: "Bolero International",
    category: "EBL",
    hq: "London, UK / Singapore",
    founded: 1998,
    tagline: "The original electronic title record network — deep bank and carrier adoption for LC-backed trades.",
    legalBasis: [
      "UNCITRAL MLETR (UK Electronic Trade Documents Act 2023)",
      "ICC UCP 600 / URBPO banking practice alignment",
    ],
    jurisdictions: ["GB", "SG", "HK", "DE", "FR", "NL", "US", "CN", "JP", "KR"],
    mandatoryIn: [],
    capabilities: [
      "Electronic title records (ETR) for eBL with bank-friendly rulesets",
      "LC documentary presentation matching",
      "Title transfer + pledge to financing bank",
    ],
    integration: {
      style: "REST · mTLS + OAuth2",
      authModel: "Mutual TLS client certificate + bearer token",
      sandbox: "https://api.poc.bolero.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/etr", purpose: "Create an electronic title record" },
        { verb: "POST", path: "/etr/:id/transfer", purpose: "Transfer or pledge the title" },
        { verb: "GET", path: "/etr/:id", purpose: "Fetch title + lien status" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#7dd3fc",
    website: "https://bolero.net",
  },
  {
    key: "wavebl",
    name: "WaveBL",
    category: "EBL",
    hq: "Tel Aviv, Israel",
    founded: 2018,
    tagline: "Peer-to-peer eBL network adopted by major carriers — MLETR-native, no central intermediary.",
    legalBasis: [
      "UNCITRAL MLETR (Israel Electronic Signatures Law 5761-2001)",
    ],
    jurisdictions: ["IL", "GR", "TR", "EG", "IT", "ES", "NL", "DE", "IN", "CN", "KR", "JP", "US", "GB"],
    mandatoryIn: [],
    capabilities: [
      "Carrier-issued eBL distribution (MSC, ZIM, Hapag pilots live)",
      "Instant title transfer between network members",
      "Surrender / switch bill operations",
    ],
    integration: {
      style: "REST · signed JWT",
      authModel: "Ed25519 wallet signature per transaction",
      sandbox: "https://api.poc.wavebl.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/ebl/import", purpose: "Import carrier eBL into SGTX custody" },
        { verb: "POST", path: "/ebl/:id/transfer", purpose: "Transfer title" },
        { verb: "POST", path: "/ebl/:id/surrender", purpose: "Surrender at destination" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#60a5fa",
    website: "https://wavebl.com",
  },
  {
    key: "essdocs",
    name: "essDOCS (CargoDocs)",
    category: "EBL",
    hq: "New York, US / London, UK",
    founded: 2005,
    tagline: "CargoDocs eBL — dominant in bulk agri and energy trades with blended digital/paper workflows.",
    legalBasis: [
      "UNCITRAL MLETR (US ESIGN + UCC Article 7 record-and-agree rules)",
    ],
    jurisdictions: ["US", "GB", "CH", "SG", "AE", "BR", "AR", "ZA"],
    mandatoryIn: [],
    capabilities: [
      "Bulk eBL (cargo co-mingling + partial discharge)",
      "eDocs for charter-party-linked shipments",
      "Bank presentation channel",
    ],
    integration: {
      style: "REST · OAuth2 client-credentials",
      authModel: "OAuth2 + per-trade consent tokens",
      sandbox: "https://api.poc.essdocs.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/cargodocs", purpose: "Issue a CargoDocs eBL" },
        { verb: "POST", path: "/cargodocs/:id/discharge", purpose: "Partial/full discharge of bulk cargo" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#f59e0b",
    website: "https://essdocs.com",
  },

  // ══════════════════════ INSPECTION & CONFORMITY (4) ═══════════════════════
  {
    key: "sgs",
    name: "SGS",
    category: "INSPECTION",
    hq: "Geneva, Switzerland",
    founded: 1878,
    tagline: "World's largest inspection body — appointed on Kenya PVoC, Egypt GOEIC, Iraq COI and 40+ PSI regimes.",
    legalBasis: [
      "Appointed inspector under KEBS PVoC (Kenya), GOEIC (Egypt), COSQC COI (Iraq)",
      "ISO/IEC 17020 accredited inspection body",
    ],
    jurisdictions: ["CH", "KE", "EG", "IQ", "TZ", "UG", "NG", "GH", "DZ", "SA", "AE", "IN", "PK", "BR", "TR", "VN", "TH", "ID"],
    mandatoryIn: [
      { country: "KE", scheme: "KEBS PVoC — Pre-Export Verification of Conformity" },
      { country: "EG", scheme: "GOEIC — General Organization for Export and Import Control inspection" },
      { country: "IQ", scheme: "COSQC COI — Certificate of Inspection" },
    ],
    capabilities: [
      "Pre-shipment inspection (PSI) + CoC issuance",
      "PVoC conformity certificates",
      "Loading supervision + container sealing",
      "Photos + sampling embedded in report",
    ],
    integration: {
      style: "REST · OAuth2",
      authModel: "OAuth2 client credentials + per-office scopes",
      sandbox: "https://api.poc.sgs.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/inspections", purpose: "Book a PSI / PVoC inspection job" },
        { verb: "GET", path: "/inspections/:jobId", purpose: "Fetch inspection status" },
        { verb: "GET", path: "/certificates/:certId", purpose: "Fetch issued CoC (signed PDF + JSON)" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#fbbf24",
    website: "https://sgs.com",
  },
  {
    key: "bureau-veritas",
    name: "Bureau Veritas",
    category: "INSPECTION",
    hq: "Neuilly-sur-Seine, France",
    founded: 1828,
    tagline: "Global PSI provider — lead verifier for Saudi Saber and GCC conformity programs.",
    legalBasis: [
      "Appointed conformity body under SASO Saber (Saudi Arabia), KUCAS (Kuwait)",
      "ISO/IEC 17020 accredited",
    ],
    jurisdictions: ["FR", "SA", "KW", "QA", "OM", "BH", "AE", "EG", "DZ", "MA", "TN", "CN", "IN", "TR"],
    mandatoryIn: [
      { country: "SA", scheme: "SASO Saber — Product conformity certificate (PCoC + SCoC)" },
      { country: "KW", scheme: "KUCAS — Kuwait Conformity Assurance Scheme" },
    ],
    capabilities: [
      "Saber PCoC/SCoC certification for Saudi imports",
      "PSI + CoC for GCC",
      "CE marking technical file review",
    ],
    integration: {
      style: "REST · OAuth2",
      authModel: "OAuth2 + API-key per certification scheme",
      sandbox: "https://api.poc.bv.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/certification-requests", purpose: "Open a Saber/CoC certification request" },
        { verb: "GET", path: "/certificates/:id", purpose: "Fetch issued certificate" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#34d399",
    website: "https://group.bureauveritas.com",
  },
  {
    key: "intertek",
    name: "Intertek",
    category: "INSPECTION",
    hq: "London, UK",
    founded: 1885,
    tagline: "PSI and conformity leader — appointed on Saber, PVoC and Gulf-wide schemes with 1,000+ labs.",
    legalBasis: [
      "Appointed body under SASO Saber (Saudi Arabia), KEBS PVoC (Kenya)",
      "ISO/IEC 17020 / 17025 accredited",
    ],
    jurisdictions: ["GB", "SA", "AE", "EG", "KE", "TZ", "NG", "QA", "KW", "OM", "CN", "IN", "HK", "VN"],
    mandatoryIn: [
      { country: "SA", scheme: "SASO Saber — alternate appointed body" },
    ],
    capabilities: [
      "Saber certification + shipment CoC",
      "PVoC inspections",
      "Trade-in-services verification (Egypt TIV)",
    ],
    integration: {
      style: "REST · API key + HMAC",
      authModel: "HMAC-SHA256 request signing",
      sandbox: "https://api.poc.intertek.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/jobs", purpose: "Book inspection / certification job" },
        { verb: "GET", path: "/jobs/:jobId/result", purpose: "Fetch result + certificate" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#f87171",
    website: "https://intertek.com",
  },
  {
    key: "cotecna",
    name: "Cotecna",
    category: "INSPECTION",
    hq: "Geneva, Switzerland",
    founded: 1974,
    tagline: "PSI specialist for agri commodities — strong in West Africa, MENA and Latin America corridors.",
    legalBasis: [
      "Appointed PSI body — Guinea, Senegal, Congo PSI; GOEIC (Egypt) appointed",
      "ISO/IEC 17020 accredited",
    ],
    jurisdictions: ["CH", "EG", "SN", "GN", "CG", "CD", "CI", "BF", "ML", "VE", "CO", "EC", "PK"],
    mandatoryIn: [
      { country: "EG", scheme: "GOEIC — alternate appointed inspection body" },
    ],
    capabilities: [
      "Agri PSI (quantity + quality + supervision)",
      "Fumigation certification",
      "Scanning + risk profiling services for customs",
    ],
    integration: {
      style: "REST · API key",
      authModel: "Static API key + IP allow-list",
      sandbox: "https://api.poc.cotecna.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/inspections", purpose: "Book agri inspection" },
        { verb: "GET", path: "/inspections/:id/report", purpose: "Fetch signed inspection report" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#c084fc",
    website: "https://cotecna.com",
  },

  // ══════════════════════ LABORATORY TESTING (2) ════════════════════════════
  {
    key: "eurofins",
    name: "Eurofins",
    category: "LAB",
    hq: "Luxembourg",
    founded: 1987,
    tagline: "Global laboratory network — pesticide residues, mycotoxins, microbiology with worldwide report reciprocity.",
    legalBasis: [
      "ISO/IEC 17025 accredited laboratories",
      "EU Regulation 396/2005 MRL analytical scope (pesticides)",
    ],
    jurisdictions: ["LU", "DE", "FR", "ES", "IT", "NL", "BE", "PL", "GB", "US", "CA", "BR", "EG", "MA", "TR", "IN", "CN", "VN", "TH", "AU"],
    mandatoryIn: [],
    capabilities: [
      "Pesticide multi-residue panels (600+ analytes)",
      "Mycotoxin screening (aflatoxin, ochratoxin)",
      "Microbiology + water activity",
      "eCertification (signed PDF + structured JSON results)",
    ],
    integration: {
      style: "REST · OAuth2 (LIMS bridge)",
      authModel: "OAuth2 client credentials per lab site",
      sandbox: "https://api.poc.eurofins.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/orders", purpose: "Create a testing order (sample registration)" },
        { verb: "GET", path: "/orders/:orderId", purpose: "Track sample + analysis progress" },
        { verb: "GET", path: "/orders/:orderId/certificate", purpose: "Fetch signed certificate of analysis" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#34d399",
    website: "https://eurofins.com",
  },
  {
    key: "merieux",
    name: "Mérieux NutriSciences",
    category: "LAB",
    hq: "Lyon, France",
    founded: 1967,
    tagline: "Food-safety specialist — 100+ labs for microbiology, allergens and shelf-life validation.",
    legalBasis: [
      "ISO/IEC 17025 accredited laboratories",
      "AOAC / ISO validated methods for food safety",
    ],
    jurisdictions: ["FR", "IT", "ES", "BR", "US", "MX", "IN", "CN", "SG", "AU"],
    mandatoryIn: [],
    capabilities: [
      "Food microbiology + environmental monitoring",
      "Allergen + GMO screening",
      "Shelf-life challenge studies",
    ],
    integration: {
      style: "REST · API key",
      authModel: "API key + HMAC payload signature",
      sandbox: "https://api.poc.merieux.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/analyses", purpose: "Register a food-safety analysis" },
        { verb: "GET", path: "/analyses/:id/result", purpose: "Fetch result + CoA" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#a3e635",
    website: "https://mxns.com",
  },

  // ══════════════════════ TRUCKING & LAND TRANSPORT (2) ═════════════════════
  {
    key: "trella",
    name: "Trella",
    category: "TRUCKING",
    hq: "Cairo, Egypt",
    founded: 2019,
    tagline: "MENA's leading trucking marketplace — 25,000+ verified carriers across Egypt, KSA, UAE and Pakistan.",
    legalBasis: [
      "Egypt MOT road-freight brokerage licensing",
      "KSA TGA (Transport General Authority) carrier registry",
    ],
    jurisdictions: ["EG", "SA", "AE", "PK"],
    mandatoryIn: [],
    capabilities: [
      "Instant truck booking + marketplace pricing",
      "Verified carriers with GPS tracking",
      "Digital proof of delivery (ePOD with photo + signature)",
      "Live driver assignment webhooks",
    ],
    integration: {
      style: "REST · OAuth2",
      authModel: "OAuth2 (shipper account) + webhook HMAC",
      sandbox: "https://api.poc.trella.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/loads", purpose: "Post a load (origin, destination, cargo, container)" },
        { verb: "GET", path: "/loads/:loadId", purpose: "Track driver assignment + GPS" },
        { verb: "POST", path: "/loads/:loadId/pod", purpose: "Receive digital proof of delivery" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#fb7185",
    website: "https://trella.app",
  },
  {
    key: "trucknet",
    name: "Trucknet Africa",
    category: "TRUCKING",
    hq: "Cairo, Egypt / Dubai, UAE",
    founded: 2017,
    tagline: "Cross-border African road-freight network — Egypt–GCC–East Africa corridors with bonded trucking.",
    legalBasis: [
      "Egypt MOT + COMESA corridor carrier aggregation",
    ],
    jurisdictions: ["EG", "SA", "AE", "JO", "SD", "ET", "KE"],
    mandatoryIn: [],
    capabilities: [
      "Cross-border road freight booking",
      "Reefer trucking for perishables",
      "Customs-transit (TIR-style) documentation support",
    ],
    integration: {
      style: "REST · API key",
      authModel: "Static API key + bearer token",
      sandbox: "https://api.poc.trucknet.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/shipments", purpose: "Book cross-border road shipment" },
        { verb: "GET", path: "/shipments/:id/milestones", purpose: "Fetch road milestones" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#f472b6",
    website: "https://trucknet.io",
  },

  // ══════════════════════ TRACKING & VISIBILITY (2) ═════════════════════════
  {
    key: "project44",
    name: "project44",
    category: "TRACKING",
    hq: "Chicago, US",
    founded: 2014,
    tagline: "The multimodal visibility standard — 250+ carrier EDI/API connections normalised into one event model.",
    legalBasis: [
      "Commercial SaaS (data-processing agreement)",
    ],
    jurisdictions: ["US", "CA", "GB", "DE", "NL", "FR", "ES", "IT", "PL", "SG", "CN", "JP", "KR", "AU", "IN", "AE", "SA", "EG", "ZA", "BR", "MX"],
    mandatoryIn: [],
    capabilities: [
      "Ocean + air + rail + road milestone unification",
      "Predictive ETA (ML)",
      "Exception webhooks → SGTX event spine",
    ],
    integration: {
      style: "REST · API key (sub-domain scoped)",
      authModel: "Bearer API key per SGTX tenant",
      sandbox: "https://api.poc.p44.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/tracking/containers", purpose: "Subscribe container to tracking" },
        { verb: "GET", path: "/tracking/containers/:id/events", purpose: "Fetch normalised milestone events" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#a78bfa",
    website: "https://project44.com",
  },
  {
    key: "vizion",
    name: "Vizion API",
    category: "TRACKING",
    hq: "Austin, US",
    founded: 2017,
    tagline: "Ocean container tracking by bill of lading number — carrier-grade events without EDI projects.",
    legalBasis: [
      "Commercial SaaS (data-processing agreement)",
    ],
    jurisdictions: ["US", "CA", "GB", "DE", "NL", "SG", "CN", "KR", "EG", "SA", "AE", "IN", "BR", "ZA", "AU"],
    mandatoryIn: [],
    capabilities: [
      "Track by B/L or container number",
      "Vessel + port-call events",
      "Terminal gate-in/gate-out events",
    ],
    integration: {
      style: "REST · API key + webhooks",
      authModel: "Bearer API key + HMAC webhook signature",
      sandbox: "https://api.poc.vizion.sgtx.dev/v1 (simulated)",
      endpoints: [
        { verb: "POST", path: "/subscribe/bl", purpose: "Subscribe a B/L for milestone webhooks" },
        { verb: "GET", path: "/events/bl/:blNumber", purpose: "Fetch milestone history" },
      ],
    },
    pocAdapter: true,
    status: "POC_READY",
    accent: "#818cf8",
    website: "https://vizionapi.com",
  },
];

// ─── Lookups ─────────────────────────────────────────────────────────────────

export function getProvider(key: string): TechProvider | undefined {
  return TECH_PROVIDERS.find((p) => p.key === key);
}

export function providersByCategory(category: ProviderCategory): TechProvider[] {
  return TECH_PROVIDERS.filter((p) => p.category === category);
}

export function providerStats() {
  const byCategory = PROVIDER_CATEGORIES.map((c) => ({
    category: c.key,
    label: c.label,
    accent: c.accent,
    count: TECH_PROVIDERS.filter((p) => p.category === c.key).length,
  }));
  const jurisdictions = new Set<string>();
  for (const p of TECH_PROVIDERS) for (const j of p.jurisdictions) jurisdictions.add(j);
  return {
    total: TECH_PROVIDERS.length,
    pocReady: TECH_PROVIDERS.filter((p) => p.status === "POC_READY").length,
    byCategory,
    jurisdictionCount: jurisdictions.size,
    jurisdictions: [...jurisdictions].sort(),
    mandatorySchemes: TECH_PROVIDERS.flatMap((p) =>
      p.mandatoryIn.map((m) => ({ ...m, provider: p.name, providerKey: p.key })),
    ),
  };
}
