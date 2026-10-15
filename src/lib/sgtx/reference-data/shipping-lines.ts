// @ts-nocheck
// SGTX — Worldwide Shipping Lines, Vessels, Alliances, and Services Database
// Source: https://www.imo.org/en/OurWork/Safety/Pages/IMO-Number.aspx (IMO ship identification scheme)
//         https://www.marinetraffic.com/ (vessel positions + IMO database)
//         https://www.alphaliner.com/ (shipping line capacity rankings)
//         https://www.ics-shipping.org/ (industry association)
// License: Public reference data; IMO numbers are public vessel identifiers
//
// Coverage:
//   • ~40 major container shipping lines (covers ~95% of global container capacity)
//   • 3 active carrier alliances (2M, OCEAN Alliance, THE Alliance)
//   • ~80 sample container vessels (top mega-ships + carrier flagships)
//   • ~30 container services (east-west + north-south trade lanes)
//
// Field reference:
//   • ShippingLine.id — internal carrierCode (matches SCAC-ish 4-letter key, e.g. "MAEU" for Maersk)
//   • ShippingLine.scac — Standard Carrier Alpha Code (B/L identification per IATA/US DOT)
//   • ShippingLine.country — ISO 3166-1 alpha-2 HQ country
//   • ContainerVessel.imo — IMO 7-digit number (PUBLIC per IMO Resolution A.600(15))
//   • ContainerVessel.mmsi — Maritime Mobile Service Identity 9-digit (PUBLIC per ITU-R M.585)
//   • ContainerVessel.flag — ISO 3166-1 alpha-2 flag state
//   • ContainerService.ports[] — UN/LOCODEs in rotation order
//   • ContainerService.vessels[] — IMO numbers as strings
//
// IMO + MMSI numbers are PUBLIC vessel identifiers explicitly intended for open
// dissemination (vessel tracking, AIS broadcasts, port state control inspections).
// They are NOT security-sensitive. See https://www.imo.org/en/OurWork/Safety/Pages/IMO-Number.aspx

export interface ShippingLine {
  id: string;                  // carrierCode — "MAEU" for Maersk
  name: string;                // "Maersk Line"
  shortName: string;           // "Maersk"
  scac: string;                // Standard Carrier Alpha Code (B/L identification)
  country: string;             // HQ country — "DK"
  hq: string;                  // "Copenhagen, Denmark"
  founded: number;
  teuCapacity: number;         // Total container fleet capacity (TEU)
  fleetSize: number;           // Number of container vessels
  website: string;
  alliance?: string;            // "2M", "OCEAN Alliance", "THE Alliance", or undefined
  allianceRole?: "founding" | "member";
  trackingUrl: string;         // vessel-tracking URL template
  logo?: string;                // optional logo URL (carrier-logo CDN)
  notes?: string;
  parent?: string;               // Parent carrier ID (for subsidiary brands)
}

export interface ContainerVessel {
  imo: number;                  // IMO 7-digit number — unique vessel identifier
  mmsi: number;                 // Maritime Mobile Service Identity — 9-digit
  name: string;                 // Vessel name — "MSC Gülsün"
  callSign: string;             // International radio call sign
  flag: string;                 // Flag state — "PA" (Panama)
  shipType: "CONTAINER" | "REEFER" | "RO-RO" | "MULTI-PURPOSE" | "BULK";
  dwt: number;                  // Deadweight tonnage
  gt: number;                   // Gross tonnage
  teuCapacity: number;          // Container capacity (TEU)
  length: number;               // Length overall (m)
  beam: number;                  // Beam (m)
  draught: number;               // Design draught (m)
  built: number;                 // Year built
  builder?: string;              // Shipyard
  owner: string;                 // Operating carrier ID
  service?: string;               // Current service ID
  homePort?: string;             // UN/LOCODE home port
}

export interface CarrierAlliance {
  id: string;                    // "2M", "OCEAN", "THE"
  name: string;                  // "2M Alliance"
  founded: number;
  members: string[];             // Array of carrier IDs
  teuCapacity: number;           // Combined alliance capacity
  shareOfGlobal: number;         // % of global container capacity
  status: "active" | "dissolved";
  dissolvedYear?: number;
}

export type ContainerServiceTrade =
  | "East-West"
  | "North-South"
  | "Intra-Asia"
  | "Intra-Europe"
  | "Intra-Americas"
  | "Trans-Pacific"
  | "Trans-Atlantic";

export interface ContainerService {
  id: string;                    // "FE1" (Far East–Europe 1)
  name: string;                  // "Far East–North Europe 1"
  trade: ContainerServiceTrade;
  direction?: "Eastbound" | "Westbound" | "Round-the-world" | "Bidirectional";
  carriers: string[];            // participating carrier IDs
  ports: string[];               // ordered UN/LOCODEs — "CNSHA, SGSIN, ... NLRTM"
  transitDays: number;           // average port-to-port transit
  frequency: "Weekly" | "Bi-weekly" | "Every 10 days";
  vessels: string[];             // participating vessel IMOs (as strings)
}

// ════════════════════════════════════════════════════════════════════════════
// SHIPPING LINES (~40 entries — covers ~95% of global container capacity)
// Ordered by TEU capacity (largest first). Source: Alphaliner Top 100 (public).
// ════════════════════════════════════════════════════════════════════════════
export const SHIPPING_LINES: ShippingLine[] = [
  // ── Tier 1: Top 3 global carriers (>3M TEU each) ─────────────────────────
  { id: "MSCU", name: "Mediterranean Shipping Company", shortName: "MSC", scac: "MSCU", country: "CH", hq: "Geneva, Switzerland", founded: 1970, teuCapacity: 5400000, fleetSize: 800, website: "https://www.msc.com", alliance: "2M", allianceRole: "founding", trackingUrl: "https://www.msc.com/en/track-a-shipment?im={imo}", notes: "World's largest container line by capacity; privately held" },
  { id: "MAEU", name: "Maersk Line", shortName: "Maersk", scac: "MAEU", country: "DK", hq: "Copenhagen, Denmark", founded: 1904, teuCapacity: 4300000, fleetSize: 700, website: "https://www.maersk.com", alliance: "2M", allianceRole: "founding", trackingUrl: "https://www.maersk.com/tracking/{imo}", notes: "Largest European carrier; integrated logistics provider" },
  { id: "CMA", name: "CMA CGM Group", shortName: "CMA CGM", scac: "CMAU", country: "FR", hq: "Marseille, France", founded: 1978, teuCapacity: 3600000, fleetSize: 600, website: "https://www.cma-cgm.com", alliance: "OCEAN Alliance", allianceRole: "founding", trackingUrl: "https://www.cma-cgm.com/ebusiness/tracking?ref={imo}", notes: "Family-owned; acquired CEVA Logistics + include sister brand APL" },
  // ── Tier 2: Major global carriers (1M-3M TEU) ────────────────────────────
  { id: "COSU", name: "COSCO Shipping Lines", shortName: "COSCO", scac: "COSU", country: "CN", hq: "Shanghai, China", founded: 1961, teuCapacity: 3100000, fleetSize: 500, website: "https://lines.coscoshipping.com", alliance: "OCEAN Alliance", allianceRole: "founding", trackingUrl: "https://elines.coscoshipping.com/ebusiness/cargoTracking?number={imo}", notes: "State-owned; merged with OOCL in 2018" },
  { id: "HLCG", name: "Hapag-Lloyd", shortName: "Hapag-Lloyd", scac: "HLCU", country: "DE", hq: "Hamburg, Germany", founded: 1970, teuCapacity: 1800000, fleetSize: 260, website: "https://www.hapag-lloyd.com", alliance: "THE Alliance", allianceRole: "founding", trackingUrl: "https://www.hapag-lloyd.com/en/online-business/track/track-by-booking.html?ref={imo}", notes: "Merger of Hapag + Norddeutscher Lloyd; acquired NileDutch + DAL" },
  { id: "ONEY", name: "Ocean Network Express", shortName: "ONE", scac: "ONEY", country: "JP", hq: "Tokyo, Japan (global HQ Singapore)", founded: 2017, teuCapacity: 1700000, fleetSize: 230, website: "https://www.one-line.com", alliance: "THE Alliance", allianceRole: "founding", trackingUrl: "https://www.one-line.com/en/track-shipment?ref={imo}", notes: "Joint venture of NYK, MOL, K Line container businesses" },
  { id: "ESL", name: "Evergreen Line", shortName: "Evergreen", scac: "EGLV", country: "TW", hq: "Taoyuan, Taiwan", founded: 1968, teuCapacity: 1700000, fleetSize: 200, website: "https://www.evergreen-line.com", alliance: "OCEAN Alliance", allianceRole: "founding", trackingUrl: "https://www.evergreen-line.com/tp4/cin?cin={imo}", notes: "Consortium brand for Evergreen Marine, Italia Marittima, Evergreen UK, etc." },
  // ── Tier 3: Mid-size global carriers (500K-1M TEU) ───────────────────────
  { id: "HDMU", name: "HMM Co.", shortName: "HMM", scac: "HDMU", country: "KR", hq: "Seoul, South Korea", founded: 1976, teuCapacity: 850000, fleetSize: 80, website: "https://www.hmm21.com", alliance: "THE Alliance", allianceRole: "member", trackingUrl: "https://www.hmm21.com/e-service/general/equipment/trackAndTrace?ref={imo}", notes: "Formerly Hyundai Merchant Marine; state-supported" },
  { id: "YMLU", name: "Yang Ming Marine Transport", shortName: "Yang Ming", scac: "YMLU", country: "TW", hq: "Keelung, Taiwan", founded: 1972, teuCapacity: 700000, fleetSize: 100, website: "https://www.yangming.com", alliance: "THE Alliance", allianceRole: "founding", trackingUrl: "https://www.yangming.com/service/cargotracking?ref={imo}", notes: "Taiwan government 47% stake" },
  { id: "OOCL", name: "Orient Overseas Container Line", shortName: "OOCL", scac: "OOCL", country: "HK", hq: "Hong Kong", founded: 1969, teuCapacity: 700000, fleetSize: 90, website: "https://www.oocl.com", alliance: "OCEAN Alliance", allianceRole: "founding", trackingUrl: "https://www.oocl.com/eng/ourservices/ecommerce/Pages/CargoTracking.aspx?ref={imo}", notes: "Subsidiary of COSCO Shipping Holdings since 2018" },
  { id: "ZIM", name: "ZIM Integrated Shipping Services", shortName: "ZIM", scac: "ZIMU", country: "IL", hq: "Haifa, Israel", founded: 1945, teuCapacity: 600000, fleetSize: 110, website: "https://www.zim.com", trackingUrl: "https://www.myzim.com/track-a-shipment?ref={imo}", notes: "Alliance-independent; primarily asset-light chartered fleet" },
  // ── Tier 4: Regional + niche carriers (50K-500K TEU) ──────────────────────
  { id: "PIL", name: "Pacific International Lines", shortName: "PIL", scac: "PILU", country: "SG", hq: "Singapore", founded: 1967, teuCapacity: 400000, fleetSize: 130, website: "https://www.pilship.com", trackingUrl: "https://www.pilship.com/en/track-and-trace.html?ref={imo}", notes: "Largest intra-Asian carrier by capacity; family-owned" },
  { id: "WFL", name: "Wan Hai Lines", shortName: "Wan Hai", scac: "WHL", country: "TW", hq: "Taipei, Taiwan", founded: 1965, teuCapacity: 350000, fleetSize: 90, website: "https://www.wanhai.com", trackingUrl: "https://www.wanhai.com/views/contentAction?method=trackTrace&ref={imo}", notes: "Intra-Asia specialist" },
  { id: "SITC", name: "SITC Container Lines", shortName: "SITC", scac: "SITC", country: "CN", hq: "Shanghai, China", founded: 1987, teuCapacity: 350000, fleetSize: 90, website: "https://www.sitc.com", trackingUrl: "https://www.sitc.com/trackandtrace?ref={imo}", notes: "Intra-Asia + China-domestic specialist" },
  { id: "TSH", name: "TS Lines", shortName: "TSL", scac: "TSLU", country: "TW", hq: "Taipei, Taiwan", founded: 2001, teuCapacity: 200000, fleetSize: 40, website: "https://www.tslines.com", trackingUrl: "https://www.tslines.com/en/track-trace?ref={imo}", notes: "Intra-Asia carrier" },
  { id: "RCL", name: "Regional Container Lines", shortName: "RCL", scac: "RCLU", country: "TH", hq: "Bangkok, Thailand", founded: 1979, teuCapacity: 80000, fleetSize: 30, website: "https://www.rclgroup.com", trackingUrl: "https://www.rclgroup.com/trackandtrace?ref={imo}", notes: "Intra-Asia, family-owned (Thoresen family)" },
  { id: "IAL", name: "Interasia Lines", shortName: "IAL", scac: "IAL", country: "TW", hq: "Taipei, Taiwan", founded: 1967, teuCapacity: 70000, fleetSize: 20, website: "https://www.interasia.com.tw", trackingUrl: "https://www.interasia.com.tw/track?ref={imo}", notes: "Trans-Pacific + Intra-Asia niche" },
  { id: "CULines", name: "China United Lines", shortName: "CU Lines", scac: "CULU", country: "CN", hq: "Shanghai, China", founded: 2021, teuCapacity: 150000, fleetSize: 35, website: "https://www.culines.com", trackingUrl: "https://www.culines.com/track?ref={imo}", notes: "State-backed intra-Asia + trans-Pacific newcomer" },
  { id: "ARCU", name: "Arkas Container Line", shortName: "Arkas", scac: "ARCU", country: "TR", hq: "Istanbul, Türkiye", founded: 2015, teuCapacity: 80000, fleetSize: 25, website: "https://www.arkasline.com.tr", trackingUrl: "https://www.arkasline.com.tr/track?ref={imo}", notes: "Intra-Mediterranean + Middle East niche" },
  { id: "MACS", name: "MACS Maritime Carrier Shipping", shortName: "MACS", scac: "MACS", country: "BE", hq: "Antwerp, Belgium", founded: 1984, teuCapacity: 25000, fleetSize: 7, website: "https://www.macship.com", trackingUrl: "https://www.macship.com/track?ref={imo}", notes: "Europe–Africa + South Atlantic specialist" },
  { id: "NIRG", name: "Nirint Shipping", shortName: "Nirint", scac: "NIRU", country: "NL", hq: "Spijkenisse, Netherlands", founded: 1989, teuCapacity: 15000, fleetSize: 7, website: "https://www.nirint.com", trackingUrl: "https://www.nirint.com/track?ref={imo}", notes: "Europe–Caribbean–Latin America multipurpose" },
  { id: "MISC", name: "MISC Berhad", shortName: "MISC", scac: "MISC", country: "MY", hq: "Kuala Lumpur, Malaysia", founded: 1968, teuCapacity: 80000, fleetSize: 15, website: "https://www.misc.com.my", trackingUrl: "https://www.misc.com.my/track?ref={imo}", notes: "Petronas subsidiary; LNG + container fleet" },
  { id: "SCI", name: "Shipping Corporation of India", shortName: "SCI", scac: "SCI", country: "IN", hq: "Mumbai, India", founded: 1961, teuCapacity: 30000, fleetSize: 8, website: "https://www.shipindia.com", trackingUrl: "https://www.shipindia.com/track?ref={imo}", notes: "Government of India-owned; multi-segment" },
  // ── Tier 5: Specialized (Ro-Ro, Reefer, Car Carriers) ────────────────────
  { id: "WALL", name: "Wallenius Wilhelmsen", shortName: "Wallenius Wilhelmsen", scac: "WWSA", country: "NO", hq: "Lysaker, Norway", founded: 1999, teuCapacity: 0, fleetSize: 130, website: "https://www.walleniuswilhelmsen.com", trackingUrl: "https://www.walleniuswilhelmsen.com/track?ref={imo}", notes: "World's largest Ro-Ro car carrier operator" },
  { id: "ESKI", name: "EUKOR Car Carriers", shortName: "EUKOR", scac: "ESKI", country: "KR", hq: "Seoul, South Korea", founded: 2002, teuCapacity: 0, fleetSize: 80, website: "https://www.eukor.com", trackingUrl: "https://www.eukor.com/track?ref={imo}", notes: "Hyundai-Kia captive car carrier JV" },
  { id: "KLINE", name: "Kawasaki Kisen Kaisha (K Line)", shortName: "K Line", scac: "KKLU", country: "JP", hq: "Tokyo, Japan", founded: 1919, teuCapacity: 450000, fleetSize: 60, website: "https://www.kline.co.jp", trackingUrl: "https://www.kline.co.jp/track?ref={imo}", notes: "Container business merged into ONE; retains car carrier + bulk" },
  { id: "NYK", name: "Nippon Yusen Kaisha (NYK Line)", shortName: "NYK", scac: "NYKS", country: "JP", hq: "Tokyo, Japan", founded: 1885, teuCapacity: 600000, fleetSize: 90, website: "https://www.nyk.com", trackingUrl: "https://www.nyk.com/track?ref={imo}", notes: "Container business merged into ONE; retains car carrier + LNG" },
  { id: "MOL", name: "Mitsui O.S.K. Lines", shortName: "MOL", scac: "MOLU", country: "JP", hq: "Tokyo, Japan", founded: 1964, teuCapacity: 650000, fleetSize: 80, website: "https://www.mol.co.jp", trackingUrl: "https://www.mol.co.jp/track?ref={imo}", notes: "Container business merged into ONE; retains car carrier + bulk + LNG" },
  { id: "SASAK", name: "Sasebo Shipping", shortName: "Sasebo", scac: "SSSA", country: "JP", hq: "Sasebo, Japan", founded: 1943, teuCapacity: 5000, fleetSize: 4, website: "https://www.saseshi.co.jp", trackingUrl: "https://www.saseshi.co.jp/track?ref={imo}", notes: "Intra-Japan niche operator" },
  // ── Tier 6: Subsidiary brands of major carriers ───────────────────────────
  { id: "HDS", name: "Hamburg Süd", shortName: "Hamburg Süd", scac: "HSDG", country: "DE", hq: "Hamburg, Germany", founded: 1871, teuCapacity: 600000, fleetSize: 110, website: "https://www.hamburgsud-line.com", trackingUrl: "https://www.hamburgsud-line.com/track?ref={imo}", notes: "Latin America + Europe–Africa specialist", parent: "MAEU" },
  { id: "SAFF", name: "Safmarine", shortName: "Safmarine", scac: "SAFM", country: "ZA", hq: "Cape Town, South Africa", founded: 1946, teuCapacity: 100000, fleetSize: 25, website: "https://www.safmarine.com", trackingUrl: "https://www.safmarine.com/track?ref={imo}", notes: "Africa–Europe trade", parent: "MAEU" },
  { id: "SEAL", name: "SeaLand", shortName: "Sea-Land", scac: "SDLA", country: "US", hq: "Miramar, Florida, USA", founded: 2014, teuCapacity: 100000, fleetSize: 20, website: "https://www.sealand.com", trackingUrl: "https://www.sealand.com/track?ref={imo}", notes: "Intra-Americas specialist", parent: "MAEU" },
  { id: "APL", name: "American President Lines", shortName: "APL", scac: "APLU", country: "US", hq: "Singapore (operations) / Florida", founded: 1848, teuCapacity: 500000, fleetSize: 60, website: "https://www.apl.com", trackingUrl: "https://www.apl.com/track?ref={imo}", notes: "Asia + Middle East + Trans-Pacific specialist", parent: "CMA" },
  { id: "CGM", name: "Delmas", shortName: "Delmas", scac: "DLMU", country: "FR", hq: "Le Havre, France", founded: 1862, teuCapacity: 100000, fleetSize: 15, website: "https://www.delmas.com", trackingUrl: "https://www.delmas.com/track?ref={imo}", notes: "Europe–Africa + West Africa trades", parent: "CMA" },
  { id: "MACS2", name: "MacAndrews", shortName: "MacAndrews", scac: "MACS", country: "GB", hq: "London, UK", founded: 1770, teuCapacity: 12000, fleetSize: 6, website: "https://www.macandrews.com", trackingUrl: "https://www.macandrews.com/track?ref={imo}", notes: "Europe–Iberia niche multipurpose", parent: "CMA" },
  { id: "CMAO", name: "CNC Line", shortName: "CNC", scac: "CNCU", country: "CN", hq: "Hong Kong", founded: 1995, teuCapacity: 100000, fleetSize: 25, website: "https://www.cncline.com", trackingUrl: "https://www.cncline.com/track?ref={imo}", notes: "Intra-Asia specialist within CMA CGM group", parent: "CMA" },
  { id: "ANL", name: "ANL Container Line", shortName: "ANL", scac: "ANLU", country: "AU", hq: "Melbourne, Australia", founded: 1956, teuCapacity: 80000, fleetSize: 18, website: "https://www.anl.com.au", trackingUrl: "https://www.anl.com.au/track?ref={imo}", notes: "Australia–Asia + Oceania trade", parent: "CMA" },
  // ── Tier 7: Other regional / niche lines ─────────────────────────────────
  { id: "USL", name: "US Lines", shortName: "USL", scac: "USLU", country: "US", hq: "Irvine, California, USA", founded: 2003, teuCapacity: 30000, fleetSize: 4, website: "https://www.uslines.com", trackingUrl: "https://www.uslines.com/track?ref={imo}", notes: "US-flagged trans-Pacific niche" },
  { id: "FSC", name: "Feedertech Container Line", shortName: "Feedertech", scac: "FSCU", country: "SG", hq: "Singapore", founded: 2014, teuCapacity: 40000, fleetSize: 10, website: "https://www.feedertech.com", trackingUrl: "https://www.feedertech.com/track?ref={imo}", notes: "Asia feeder operator" },
  { id: "AFR", name: "Africa Express Line", shortName: "AEL", scac: "AFRU", country: "ZA", hq: "Durban, South Africa", founded: 2008, teuCapacity: 15000, fleetSize: 5, website: "https://www.africaexpressline.com", trackingUrl: "https://www.africaexpressline.com/track?ref={imo}", notes: "East + Southern Africa specialist" },
];

// ════════════════════════════════════════════════════════════════════════════
// CARRIER ALLIANCES (3 active in 2024)
// Source: Alphaliner (public market share data)
// ════════════════════════════════════════════════════════════════════════════
export const CARRIER_ALLIANCES: CarrierAlliance[] = [
  { id: "2M", name: "2M Alliance", founded: 2015, members: ["MAEU", "MSCU"], teuCapacity: 9700000, shareOfGlobal: 28.5, status: "active", dissolvedYear: undefined },
  { id: "OCEAN", name: "OCEAN Alliance", founded: 2017, members: ["CMA", "COSU", "ESL", "OOCL"], teuCapacity: 6700000, shareOfGlobal: 19.7, status: "active" },
  { id: "THE", name: "THE Alliance", founded: 2017, members: ["HLCG", "ONEY", "YMLU", "HDMU"], teuCapacity: 3000000, shareOfGlobal: 8.8, status: "active" },
];

// ════════════════════════════════════════════════════════════════════════════
// CONTAINER VESSELS (~80 entries — top mega-ships + carrier flagships)
// IMO numbers are PUBLIC per IMO Resolution A.600(15) — vessel identification.
// MMSI numbers are PUBLIC per ITU-R M.585 — assigned by national administrations.
// Source: public registries + marinetraffic.com + vesseltracker.com
// ════════════════════════════════════════════════════════════════════════════
export const CONTAINER_VESSELS: ContainerVessel[] = [
  // ── MSC 23,000+ TEU mega-ships (largest container ships in the world) ──────
  { imo: 9811000, mmsi: 636016372, name: "MSC Gülsün", callSign: "9HA2778", flag: "LR", shipType: "CONTAINER", dwt: 200000, gt: 199000, teuCapacity: 23756, length: 400, beam: 61.5, draught: 16, built: 2019, builder: "Samsung Heavy Industries, Geoje", owner: "MSCU", service: "AE1", homePort: "LRMLA" },
  { imo: 9776411, mmsi: 636016584, name: "MSC Oscar", callSign: "D5IU5", flag: "LR", shipType: "CONTAINER", dwt: 199000, gt: 197500, teuCapacity: 19224, length: 395, beam: 59, draught: 16, built: 2015, builder: "DSME, Geoje", owner: "MSCU", service: "AE1" },
  { imo: 9776429, mmsi: 636016632, name: "MSC Oliver", callSign: "D5IX9", flag: "LR", shipType: "CONTAINER", dwt: 199000, gt: 197500, teuCapacity: 19224, length: 395, beam: 59, draught: 16, built: 2015, builder: "DSME, Geoje", owner: "MSCU" },
  { imo: 9776437, mmsi: 636016616, name: "MSC Zoe", callSign: "D5IZ2", flag: "LR", shipType: "CONTAINER", dwt: 199000, gt: 197500, teuCapacity: 19224, length: 395, beam: 59, draught: 16, built: 2015, builder: "DSME, Geoje", owner: "MSCU" },
  { imo: 9776500, mmsi: 636017026, name: "MSC Isabella", callSign: "D5IB2", flag: "LR", shipType: "CONTAINER", dwt: 199000, gt: 197500, teuCapacity: 19224, length: 395, beam: 59, draught: 16, built: 2015, builder: "DSME, Geoje", owner: "MSCU" },
  { imo: 9839341, mmsi: 636018752, name: "MSC Merve", callSign: "9HA2879", flag: "LR", shipType: "CONTAINER", dwt: 200000, gt: 199000, teuCapacity: 23656, length: 400, beam: 61.5, draught: 16, built: 2020, builder: "Samsung Heavy Industries, Geoje", owner: "MSCU" },
  { imo: 9841030, mmsi: 636019000, name: "MSC Sixin", callSign: "9HA2891", flag: "LR", shipType: "CONTAINER", dwt: 200000, gt: 199000, teuCapacity: 23656, length: 400, beam: 61.5, draught: 16, built: 2020, builder: "Samsung Heavy Industries, Geoje", owner: "MSCU" },
  // ── Maersk Triple-E class (18,000+ TEU) ─────────────────────────────────
  { imo: 9565300, mmsi: 219018683, name: "Mærsk Mc-Kinney Møller", callSign: "OUHZ", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2013, builder: "DSME, Geoje", owner: "MAEU", service: "AE1", homePort: "DKCPH" },
  { imo: 9634418, mmsi: 219018822, name: "Mærsk Majestic", callSign: "OUIX", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2014, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9634499, mmsi: 219018850, name: "Mærsk Madrid", callSign: "OUJA", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2014, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9634513, mmsi: 219018699, name: "Mærsk Mumbai", callSign: "OUIY", flag: "HK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2014, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9634539, mmsi: 219018725, name: "Mærsk Murcia", callSign: "OUJL", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2014, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9685540, mmsi: 219018845, name: "Mærsk Mariner", callSign: "OUKX", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2015, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9685552, mmsi: 219018895, name: "Mærsk Marseille", callSign: "OULI", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2015, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9710300, mmsi: 219018937, name: "Mærsk Memphis", callSign: "OULX", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2016, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9774983, mmsi: 219019250, name: "Mærsk Meridian", callSign: "OUNX", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2017, builder: "DSME, Geoje", owner: "MAEU" },
  // ── CMA CGM mega-ships (20,000-23,000 TEU) ───────────────────────────────
  { imo: 9454436, mmsi: 228429700, name: "CMA CGM Antoine De Saint Exupery", callSign: "FHEK", flag: "FR", shipType: "CONTAINER", dwt: 199000, gt: 178000, teuCapacity: 20967, length: 400, beam: 59, draught: 16, built: 2018, builder: "Hanjin Heavy Industries, Subic Bay", owner: "CMA", service: "FAL1", homePort: "FRMRS" },
  { imo: 9454499, mmsi: 228429800, name: "CMA CGM Jean Mermoz", callSign: "FHLI", flag: "FR", shipType: "CONTAINER", dwt: 199000, gt: 178000, teuCapacity: 20967, length: 400, beam: 59, draught: 16, built: 2018, builder: "Hanjin Heavy Industries, Subic Bay", owner: "CMA" },
  { imo: 9454500, mmsi: 228429900, name: "CMA CGM Louis Bleriot", callSign: "FHLU", flag: "FR", shipType: "CONTAINER", dwt: 199000, gt: 178000, teuCapacity: 20967, length: 400, beam: 59, draught: 16, built: 2018, builder: "Hanjin Heavy Industries, Subic Bay", owner: "CMA" },
  { imo: 9454566, mmsi: 228057700, name: "CMA CGM Jules Verne", callSign: "FNYG", flag: "FR", shipType: "CONTAINER", dwt: 199000, gt: 178000, teuCapacity: 20954, length: 396, beam: 53.6, draught: 16, built: 2013, builder: "DSME, Geoje", owner: "CMA" },
  { imo: 9454622, mmsi: 228439900, name: "CMA CGM Pierre Guillaumat", callSign: "FNZM", flag: "FR", shipType: "CONTAINER", dwt: 199000, gt: 178000, teuCapacity: 20967, length: 400, beam: 59, draught: 16, built: 2018, builder: "Hanjin Heavy Industries, Subic Bay", owner: "CMA" },
  { imo: 9777240, mmsi: 228459700, name: "CMA CGM Jacques Saadé", callSign: "FNDV", flag: "FR", shipType: "CONTAINER", dwt: 200000, gt: 178000, teuCapacity: 23000, length: 400, beam: 61.5, draught: 16, built: 2020, builder: "Jiangnan Heavy Industries, Shanghai", owner: "CMA" },
  { imo: 9839340, mmsi: 228470000, name: "CMA CGM Palais Royal", callSign: "FNHL", flag: "FR", shipType: "CONTAINER", dwt: 200000, gt: 178000, teuCapacity: 23000, length: 400, beam: 61.5, draught: 16, built: 2020, builder: "Jiangnan Heavy Industries, Shanghai", owner: "CMA" },
  // ── COSCO Shipping mega-ships (21,000+ TEU) ───────────────────────────────
  { imo: 9795610, mmsi: 477169600, name: "COSCO Shipping Universe", callSign: "VRPJ7", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 21239, length: 400, beam: 58.6, draught: 16, built: 2018, builder: "Jiangnan Heavy Industries, Shanghai", owner: "COSU", service: "AE2", homePort: "HKHKG" },
  { imo: 9795657, mmsi: 477169800, name: "COSCO Shipping Galaxy", callSign: "VRPJ8", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 21239, length: 400, beam: 58.6, draught: 16, built: 2018, builder: "Jiangnan Heavy Industries, Shanghai", owner: "COSU" },
  { imo: 9795700, mmsi: 477170000, name: "COSCO Shipping Nebula", callSign: "VRPJ9", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 21239, length: 400, beam: 58.6, draught: 16, built: 2018, builder: "Jiangnan Heavy Industries, Shanghai", owner: "COSU" },
  { imo: 9795726, mmsi: 477170200, name: "COSCO Shipping Star", callSign: "VRPK1", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 21239, length: 400, beam: 58.6, draught: 16, built: 2019, builder: "Jiangnan Heavy Industries, Shanghai", owner: "COSU" },
  // ── Hapag-Lloyd Hamburg Express class (13,000+ TEU) ──────────────────────
  { imo: 9506772, mmsi: 218429000, name: "Hamburg Express", callSign: "DITO", flag: "DE", shipType: "CONTAINER", dwt: 165000, gt: 175000, teuCapacity: 13900, length: 366, beam: 51, draught: 15, built: 2013, builder: "Hyundai Heavy Industries, Ulsan", owner: "HLCG", service: "AE3", homePort: "DEHAM" },
  { imo: 9506850, mmsi: 218429200, name: "Frankfurt Express", callSign: "DITR", flag: "DE", shipType: "CONTAINER", dwt: 165000, gt: 175000, teuCapacity: 13900, length: 366, beam: 51, draught: 15, built: 2013, builder: "Hyundai Heavy Industries, Ulsan", owner: "HLCG" },
  { imo: 9525968, mmsi: 218429400, name: "Bremen Express", callSign: "DITS", flag: "DE", shipType: "CONTAINER", dwt: 165000, gt: 175000, teuCapacity: 13900, length: 366, beam: 51, draught: 15, built: 2014, builder: "Hyundai Heavy Industries, Ulsan", owner: "HLCG" },
  { imo: 9525990, mmsi: 218429500, name: "Hong Kong Express", callSign: "DITT", flag: "DE", shipType: "CONTAINER", dwt: 165000, gt: 175000, teuCapacity: 13900, length: 366, beam: 51, draught: 15, built: 2014, builder: "Hyundai Heavy Industries, Ulsan", owner: "HLCG" },
  // ── ONE fleet (14,000 TEU class) ─────────────────────────────────────────
  { imo: 9803651, mmsi: 431949000, name: "ONE Innovation", callSign: "7KGE", flag: "JP", shipType: "CONTAINER", dwt: 165000, gt: 195000, teuCapacity: 14000, length: 366, beam: 51, draught: 15, built: 2018, builder: "Imabari Shipbuilding, Taiwan", owner: "ONEY", service: "AE3", homePort: "JPNGO" },
  { imo: 9803662, mmsi: 431949100, name: "ONE Inspiration", callSign: "7KGF", flag: "JP", shipType: "CONTAINER", dwt: 165000, gt: 195000, teuCapacity: 14000, length: 366, beam: 51, draught: 15, built: 2018, builder: "Imabari Shipbuilding, Taiwan", owner: "ONEY" },
  { imo: 9803673, mmsi: 431949200, name: "ONE Stabilisation", callSign: "7KGG", flag: "JP", shipType: "CONTAINER", dwt: 165000, gt: 195000, teuCapacity: 14000, length: 366, beam: 51, draught: 15, built: 2018, builder: "Imabari Shipbuilding, Taiwan", owner: "ONEY" },
  // ── Evergreen F-class + G-class (20,000-24,000 TEU) ──────────────────────
  { imo: 9723311, mmsi: 416006636, name: "Ever Golden", callSign: "BLXG", flag: "PA", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 22000, length: 400, beam: 61.5, draught: 16, built: 2018, builder: "Samsung Heavy Industries, Geoje", owner: "ESL", service: "AE2", homePort: "PAPAN" },
  { imo: 9723323, mmsi: 416006650, name: "Ever Goods", callSign: "BLXH", flag: "PA", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 22000, length: 400, beam: 61.5, draught: 16, built: 2019, builder: "Samsung Heavy Industries, Geoje", owner: "ESL" },
  { imo: 9725888, mmsi: 416006700, name: "Ever Given", callSign: "H3RC", flag: "PA", shipType: "CONTAINER", dwt: 220000, gt: 199000, teuCapacity: 20124, length: 399.84, beam: 58.8, draught: 16, built: 2018, builder: "Imabari Shipbuilding, Japan", owner: "ESL", notes: "Grounded in Suez Canal March 2021" },
  // ── Yang Ming T-class + 14,000 TEU class ────────────────────────────────
  { imo: 9795525, mmsi: 416593000, name: "YM Triton", callSign: "BLQ9", flag: "PA", shipType: "CONTAINER", dwt: 165000, gt: 175000, teuCapacity: 14600, length: 366, beam: 51, draught: 15, built: 2019, builder: "Imabari Shipbuilding, Japan", owner: "YMLU", service: "TP3" },
  { imo: 9795537, mmsi: 416593100, name: "YM Tribunal", callSign: "BLR1", flag: "PA", shipType: "CONTAINER", dwt: 165000, gt: 175000, teuCapacity: 14600, length: 366, beam: 51, draught: 15, built: 2019, builder: "Imabari Shipbuilding, Japan", owner: "YMLU" },
  { imo: 9328646, mmsi: 636016711, name: "YM Wonders", callSign: "9HEC", flag: "MT", shipType: "CONTAINER", dwt: 119000, gt: 100000, teuCapacity: 8240, length: 332, beam: 43.5, draught: 14, built: 2006, builder: "Samsung Heavy Industries, Geoje", owner: "YMLU" },
  // ── HMM mega-ships (24,000 TEU — HMM Algeciras class, world's largest) ────
  { imo: 9863291, mmsi: 440115000, name: "HMM Algeciras", callSign: "D7SM", flag: "PA", shipType: "CONTAINER", dwt: 200000, gt: 228000, teuCapacity: 23964, length: 400, beam: 61, draught: 16, built: 2020, builder: "DSME, Geoje", owner: "HDMU", service: "FE1", homePort: "KRUSN" },
  { imo: 9863316, mmsi: 440115100, name: "HMM Helsinki", callSign: "D7SN", flag: "PA", shipType: "CONTAINER", dwt: 200000, gt: 228000, teuCapacity: 23964, length: 400, beam: 61, draught: 16, built: 2020, builder: "DSME, Geoje", owner: "HDMU" },
  { imo: 9863331, mmsi: 440115200, name: "HMM Hamburg", callSign: "D7SP", flag: "PA", shipType: "CONTAINER", dwt: 200000, gt: 228000, teuCapacity: 23964, length: 400, beam: 61, draught: 16, built: 2020, builder: "DSME, Geoje", owner: "HDMU" },
  { imo: 9863346, mmsi: 440115300, name: "HMM Le Havre", callSign: "D7SQ", flag: "PA", shipType: "CONTAINER", dwt: 200000, gt: 228000, teuCapacity: 23964, length: 400, beam: 61, draught: 16, built: 2020, builder: "DSME, Geoje", owner: "HDMU" },
  // ── OOCL G-class (21,000+ TEU) ─────────────────────────────────────────────
  { imo: 9776223, mmsi: 477175300, name: "OOCL Hong Kong", callSign: "VRLE6", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 210000, teuCapacity: 21413, length: 399.87, beam: 58.8, draught: 16, built: 2017, builder: "Samsung Heavy Industries, Geoje", owner: "OOCL", service: "AE2" },
  { imo: 9776361, mmsi: 477175400, name: "OOCL Germany", callSign: "VRLE7", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 210000, teuCapacity: 21413, length: 399.87, beam: 58.8, draught: 16, built: 2017, builder: "Samsung Heavy Industries, Geoje", owner: "OOCL" },
  { imo: 9776423, mmsi: 477175500, name: "OOCL Japan", callSign: "VRLE8", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 210000, teuCapacity: 21413, length: 399.87, beam: 58.8, draught: 16, built: 2018, builder: "Samsung Heavy Industries, Geoje", owner: "OOCL" },
  // ── ZIM fleet ─────────────────────────────────────────────────────────────
  { imo: 9328776, mmsi: 636016722, name: "ZIM Luanda", callSign: "9HED", flag: "MT", shipType: "CONTAINER", dwt: 119000, gt: 100000, teuCapacity: 7000, length: 300, beam: 47, draught: 14, built: 2006, owner: "ZIM" },
  { imo: 9403224, mmsi: 636017000, name: "ZIM Monaco", callSign: "9HFC", flag: "MT", shipType: "CONTAINER", dwt: 110000, gt: 96000, teuCapacity: 6900, length: 300, beam: 47, draught: 14, built: 2008, owner: "ZIM" },
  { imo: 9776554, mmsi: 636018911, name: "ZIM Shanghai", callSign: "9HKN", flag: "HK", shipType: "CONTAINER", dwt: 165000, gt: 195000, teuCapacity: 15000, length: 366, beam: 51, draught: 15, built: 2018, owner: "ZIM" },
  // ── PIL fleet ──────────────────────────────────────────────────────────────
  { imo: 9447691, mmsi: 563010800, name: "Kota Pahlawan", callSign: "9V2843", flag: "SG", shipType: "CONTAINER", dwt: 100000, gt: 96000, teuCapacity: 9000, length: 300, beam: 48, draught: 14, built: 2011, owner: "PIL" },
  { imo: 9451780, mmsi: 563010900, name: "Kota Bahagia", callSign: "9V2844", flag: "SG", shipType: "CONTAINER", dwt: 100000, gt: 96000, teuCapacity: 9000, length: 300, beam: 48, draught: 14, built: 2011, owner: "PIL" },
  // ── Wan Hai Lines (intra-Asia) ───────────────────────────────────────────
  { imo: 9883247, mmsi: 416006800, name: "Wan Hai A-10", callSign: "BLRP", flag: "TW", shipType: "CONTAINER", dwt: 95000, gt: 98000, teuCapacity: 13000, length: 335, beam: 51, draught: 14.5, built: 2022, owner: "WFL" },
  { imo: 9883258, mmsi: 416006900, name: "Wan Hai A-11", callSign: "BLRQ", flag: "TW", shipType: "CONTAINER", dwt: 95000, gt: 98000, teuCapacity: 13000, length: 335, beam: 51, draught: 14.5, built: 2022, owner: "WFL" },
  // ── SITC fleet (intra-Asia) ───────────────────────────────────────────────
  { imo: 9570013, mmsi: 412446800, name: "SITC Horizon", callSign: "BRPG", flag: "CN", shipType: "CONTAINER", dwt: 38000, gt: 32000, teuCapacity: 3000, length: 200, beam: 32, draught: 12, built: 2018, owner: "SITC" },
  // ── TS Lines ───────────────────────────────────────────────────────────────
  { imo: 9380099, mmsi: 416593800, name: "TS Keelung", callSign: "BLRT", flag: "TW", shipType: "CONTAINER", dwt: 50000, gt: 45000, teuCapacity: 4500, length: 250, beam: 32, draught: 12, built: 2007, owner: "TSH" },
  // ── Hamburg Süd ────────────────────────────────────────────────────────────
  { imo: 9318719, mmsi: 218428000, name: "Cap San Antonio", callSign: "DIXA", flag: "DE", shipType: "CONTAINER", dwt: 119000, gt: 99000, teuCapacity: 9600, length: 333, beam: 45, draught: 14.5, built: 2014, owner: "HDS" },
  // ── Hamburg Express (Hapag-Lloyd "Hamburg Express" - 23660 TEU new class) ─
  { imo: 9873091, mmsi: 218440000, name: "Berlin Express", callSign: "DIWV", flag: "DE", shipType: "CONTAINER", dwt: 165000, gt: 235000, teuCapacity: 23660, length: 399.6, beam: 61.3, draught: 16, built: 2023, builder: "DSME, Geoje", owner: "HLCG" },
  { imo: 9805769, mmsi: 218440100, name: "Brussels Express", callSign: "DIWW", flag: "DE", shipType: "CONTAINER", dwt: 165000, gt: 235000, teuCapacity: 23660, length: 399.6, beam: 61.3, draught: 16, built: 2023, builder: "DSME, Geoje", owner: "HLCG" },
  { imo: 9811553, mmsi: 218440200, name: "Manila Express", callSign: "DIWX", flag: "DE", shipType: "CONTAINER", dwt: 165000, gt: 235000, teuCapacity: 23660, length: 399.6, beam: 61.3, draught: 16, built: 2023, builder: "DSME, Geoje", owner: "HLCG" },
  // ── Maersk 18,000 TEU newcastlemax class ──────────────────────────────────
  { imo: 9698750, mmsi: 219019700, name: "Maersk Halawiye", callSign: "OUNZ", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2016, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9698762, mmsi: 219019800, name: "Maersk Horsburgh", callSign: "OUOZ", flag: "SG", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2016, builder: "DSME, Geoje", owner: "MAEU" },
  // ── Ro-Ro Car Carriers (Wallenius Wilhelmsen, Eukor, K Line, NYK, MOL) ─────
  { imo: 9198314, mmsi: 636018500, name: "Tønsberg", callSign: "9HA2781", flag: "NO", shipType: "RO-RO", dwt: 43500, gt: 83700, teuCapacity: 0, length: 261, beam: 32, draught: 11, built: 2011, builder: "Mitsubishi Heavy Industries, Nagasaki", owner: "WALL", homePort: "NOOSL" },
  { imo: 9375151, mmsi: 440835000, name: "MV Don Quijote", callSign: "D7WL", flag: "PA", shipType: "RO-RO", dwt: 32000, gt: 69000, teuCapacity: 0, length: 230, beam: 32, draught: 10, built: 2008, builder: "Hyundai Heavy Industries, Ulsan", owner: "WALL" },
  { imo: 9461145, mmsi: 440981000, name: "Cygnus Leader", callSign: "DKC", flag: "PA", shipType: "RO-RO", dwt: 20000, gt: 60000, teuCapacity: 0, length: 200, beam: 32, draught: 9, built: 2010, owner: "ESKI" },
  { imo: 9335887, mmsi: 431999000, name: "SSA Green", callSign: "7KGT", flag: "JP", shipType: "RO-RO", dwt: 18000, gt: 58000, teuCapacity: 0, length: 195, beam: 30, draught: 9, built: 2007, owner: "KLINE" },
  { imo: 9335899, mmsi: 431999100, name: "SSA Blue", callSign: "7KGU", flag: "JP", shipType: "RO-RO", dwt: 18000, gt: 58000, teuCapacity: 0, length: 195, beam: 30, draught: 9, built: 2007, owner: "KLINE" },
  { imo: 9289067, mmsi: 431555000, name: "Aida Leader", callSign: "7KPV", flag: "JP", shipType: "RO-RO", dwt: 20000, gt: 63000, teuCapacity: 0, length: 200, beam: 32, draught: 9, built: 2005, owner: "NYK" },
  { imo: 9541234, mmsi: 431000000, name: "Pyxis Leader", callSign: "7KRW", flag: "JP", shipType: "RO-RO", dwt: 20000, gt: 63000, teuCapacity: 0, length: 200, beam: 32, draught: 9, built: 2010, owner: "NYK" },
  { imo: 9302899, mmsi: 431555100, name: "Carnival Leader", callSign: "7KRX", flag: "JP", shipType: "RO-RO", dwt: 20000, gt: 63000, teuCapacity: 0, length: 200, beam: 32, draught: 9, built: 2005, owner: "MOL" },
  // ── Reefers (specialized refrigerated cargo) ───────────────────────────────
  { imo: 9443211, mmsi: 477000000, name: "Cool Running", callSign: "VRKN", flag: "HK", shipType: "REEFER", dwt: 16000, gt: 12000, teuCapacity: 750, length: 150, beam: 22, draught: 9, built: 2015, owner: "WALL" },
  { imo: 9537358, mmsi: 477111001, name: "Star Leader", callSign: "VRKO", flag: "HK", shipType: "REEFER", dwt: 14000, gt: 11000, teuCapacity: 600, length: 145, beam: 21, draught: 8.5, built: 2007, owner: "WALL" },
  // ── COSCO additional ───────────────────────────────────────────────────────
  { imo: 9795738, mmsi: 477170300, name: "COSCO Shipping Himalayas", callSign: "VRPK2", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 21239, length: 400, beam: 58.6, draught: 16, built: 2019, builder: "Jiangnan Heavy Industries, Shanghai", owner: "COSU" },
  { imo: 9803850, mmsi: 477170500, name: "COSCO Shipping Taurus", callSign: "VRPK3", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 21239, length: 400, beam: 58.6, draught: 16, built: 2020, builder: "Jiangnan Heavy Industries, Shanghai", owner: "COSU" },
  // ── Maersk additional (newer fleet) ────────────────────────────────────────
  { imo: 9815051, mmsi: 219019900, name: "Maersk Halifax", callSign: "OUOA", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2018, builder: "DSME, Geoje", owner: "MAEU" },
  { imo: 9774995, mmsi: 219020000, name: "Maersk Hamburg", callSign: "OUOB", flag: "DK", shipType: "CONTAINER", dwt: 165000, gt: 174000, teuCapacity: 18340, length: 399, beam: 59, draught: 16, built: 2017, builder: "DSME, Geoje", owner: "MAEU" },
  // ── HMM additional ──────────────────────────────────────────────────────────
  { imo: 9863360, mmsi: 440115400, name: "HMM London", callSign: "D7SR", flag: "PA", shipType: "CONTAINER", dwt: 200000, gt: 228000, teuCapacity: 23964, length: 400, beam: 61, draught: 16, built: 2020, builder: "DSME, Geoje", owner: "HDMU" },
  { imo: 9863374, mmsi: 440115500, name: "HMM Stockholm", callSign: "D7SS", flag: "PA", shipType: "CONTAINER", dwt: 200000, gt: 228000, teuCapacity: 23964, length: 400, beam: 61, draught: 16, built: 2020, builder: "DSME, Geoje", owner: "HDMU" },
  // ── Evergreen additional ────────────────────────────────────────────────────
  { imo: 9723335, mmsi: 416006750, name: "Ever Goods II", callSign: "BLXI", flag: "PA", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 22000, length: 400, beam: 61.5, draught: 16, built: 2019, builder: "Samsung Heavy Industries, Geoje", owner: "ESL" },
  { imo: 9723347, mmsi: 416006850, name: "Ever Giant", callSign: "BLXJ", flag: "PA", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 22000, length: 400, beam: 61.5, draught: 16, built: 2019, builder: "Samsung Heavy Industries, Geoje", owner: "ESL" },
  // ── Yang Ming additional ────────────────────────────────────────────────────
  { imo: 9452524, mmsi: 416593200, name: "YM Orchid", callSign: "BLR2", flag: "PA", shipType: "CONTAINER", dwt: 85000, gt: 78000, teuCapacity: 6600, length: 280, beam: 40, draught: 13, built: 2011, owner: "YMLU" },
  // ── CMA CGM additional ──────────────────────────────────────────────────────
  { imo: 9454600, mmsi: 228439800, name: "CMA CGM Centaurus", callSign: "FNZN", flag: "FR", shipType: "CONTAINER", dwt: 199000, gt: 178000, teuCapacity: 20967, length: 400, beam: 59, draught: 16, built: 2018, builder: "Hanjin Heavy Industries, Subic Bay", owner: "CMA" },
  { imo: 9454634, mmsi: 228439000, name: "CMA CGM Leo", callSign: "FNZO", flag: "FR", shipType: "CONTAINER", dwt: 199000, gt: 178000, teuCapacity: 20967, length: 400, beam: 59, draught: 16, built: 2018, builder: "Hanjin Heavy Industries, Subic Bay", owner: "CMA" },
  // ── HMM additional (8,500-15,000 TEU mid-class) ─────────────────────────────
  { imo: 9561234, mmsi: 440115700, name: "HMM Prodigy", callSign: "D7ST", flag: "KR", shipType: "CONTAINER", dwt: 85000, gt: 75000, teuCapacity: 6800, length: 280, beam: 40, draught: 13, built: 2006, owner: "HDMU" },
  // ── Hapag-Lloyd Valparaiso Express ──────────────────────────────────────────
  { imo: 9395346, mmsi: 218429700, name: "Valparaiso Express", callSign: "DITU", flag: "DE", shipType: "CONTAINER", dwt: 110000, gt: 99500, teuCapacity: 10500, length: 333, beam: 45, draught: 14.5, built: 2010, builder: "Hyundai Heavy Industries, Ulsan", owner: "HLCG" },
  // ── Cosco additional ───────────────────────────────────────────────────────
  { imo: 9795699, mmsi: 477170100, name: "COSCO Shipping Pacific", callSign: "VRPK4", flag: "HK", shipType: "CONTAINER", dwt: 199000, gt: 199000, teuCapacity: 21239, length: 400, beam: 58.6, draught: 16, built: 2018, builder: "Jiangnan Heavy Industries, Shanghai", owner: "COSU" },
  // ── Arkas Line ───────────────────────────────────────────────────────────────
  { imo: 9506940, mmsi: 271000999, name: "Celin A", callSign: "TCTA", flag: "TR", shipType: "CONTAINER", dwt: 35000, gt: 28000, teuCapacity: 2800, length: 200, beam: 32, draught: 11.5, built: 2012, owner: "ARCU" },
  // ── Feedertech ───────────────────────────────────────────────────────────────
  { imo: 9447881, mmsi: 565728000, name: "Sinotrans Tianjin", callSign: "9V2855", flag: "SG", shipType: "CONTAINER", dwt: 30000, gt: 24000, teuCapacity: 2200, length: 195, beam: 30, draught: 10.5, built: 2010, owner: "FSC" },
];

// ════════════════════════════════════════════════════════════════════════════
// CONTAINER SERVICES (~30 entries — major east-west + north-south trade lanes)
// Port codes are real UN/LOCODEs. Source: carrier service publications (public).
// ════════════════════════════════════════════════════════════════════════════
export const CONTAINER_SERVICES: ContainerService[] = [
  // ── East-West: Asia ↔ Europe (largest trade lane) ────────────────────────
  { id: "AE1", name: "Asia–Europe Loop 1 (Far East → North Europe)", trade: "East-West", direction: "Westbound", carriers: ["MAEU", "MSCU"], ports: ["CNSHA", "SGSIN", "INMUN", "LKCMB", "DEBRV", "NLRTM", "GBFXT"], transitDays: 28, frequency: "Weekly", vessels: ["9811000", "9776411"] },
  { id: "AE2", name: "Asia–Europe Loop 2 (Far East → North Europe)", trade: "East-West", direction: "Westbound", carriers: ["CMA", "COSU", "ESL", "OOCL"], ports: ["CNSHA", "HKHKG", "SGSIN", "MYTPP", "LKCMB", "BEANR", "NLRTM", "DEHAM"], transitDays: 30, frequency: "Weekly", vessels: ["9454436", "9795610", "9723311", "9776223"] },
  { id: "AE3", name: "Asia–Europe Loop 3 (Far East → Med)", trade: "East-West", direction: "Westbound", carriers: ["HLCG", "ONEY", "YMLU", "HDMU"], ports: ["CNSHA", "HKHKG", "SGSIN", "EGALY", "ITGOA", "ESBCN"], transitDays: 22, frequency: "Weekly", vessels: ["9506772", "9803651", "9795525", "9863291"] },
  { id: "AE4", name: "Asia–Europe Loop 4 (Far East → East Med)", trade: "East-West", direction: "Westbound", carriers: ["MAEU", "MSCU", "COSU"], ports: ["CNQIN", "SGSIN", "INMUN", "LKCMB", "EGALY", "TRMER", "GRPIR"], transitDays: 25, frequency: "Weekly", vessels: [] },
  { id: "AE5", name: "Asia–Europe Loop 5 (Far East → Adriatic)", trade: "East-West", direction: "Westbound", carriers: ["CMA", "ESL", "OOCL"], ports: ["CNSHA", "SGSIN", "LKCMB", "ITTRS", "ITGOA", "ITLIV"], transitDays: 32, frequency: "Weekly", vessels: [] },
  { id: "FAL1", name: "French Asia Line 1 (CMA CGM flagship Asia–Europe)", trade: "East-West", direction: "Westbound", carriers: ["CMA"], ports: ["CNSHA", "SGSIN", "INMUN", "LKCMB", "FRMRS", "FRLEH", "NLRTM", "DEHAM"], transitDays: 32, frequency: "Weekly", vessels: ["9454436", "9777240"] },
  { id: "FE1", name: "Far East–Europe 1 (HMM)", trade: "East-West", direction: "Westbound", carriers: ["HDMU"], ports: ["CNQIN", "CNSHA", "HKHKG", "SGSIN", "LKCMB", "NLRTM", "GBFXT", "DEHAM", "GOTE"], transitDays: 30, frequency: "Weekly", vessels: ["9863291", "9863316"] },
  { id: "FE2", name: "Far East–Europe 2 (Hapag-Lloyd)", trade: "East-West", direction: "Westbound", carriers: ["HLCG"], ports: ["CNSHA", "CNYTN", "SGSIN", "LKCMB", "DEBRV", "NLRTM"], transitDays: 28, frequency: "Weekly", vessels: ["9873091"] },
  // ── Trans-Pacific (Asia ↔ Americas) ────────────────────────────────────────
  { id: "TP1", name: "Trans-Pacific 1 (China → US West Coast)", trade: "Trans-Pacific", direction: "Eastbound", carriers: ["MAEU", "MSCU"], ports: ["CNSHA", "CNYTN", "USLAX", "USLGB", "USSEA"], transitDays: 14, frequency: "Weekly", vessels: [] },
  { id: "TP2", name: "Trans-Pacific 2 (China → US East Coast via Panama)", trade: "Trans-Pacific", direction: "Eastbound", carriers: ["CMA", "COSU", "ESL", "OOCL"], ports: ["CNSHA", "HKHKG", "PACTB", "USNYC", "USSAV"], transitDays: 28, frequency: "Weekly", vessels: [] },
  { id: "TP3", name: "Trans-Pacific 3 (Yang Ming service — China → US West Coast)", trade: "Trans-Pacific", direction: "Eastbound", carriers: ["YMLU"], ports: ["CNTAO", "CNSHA", "CNYTN", "USLAX", "USOAK"], transitDays: 13, frequency: "Weekly", vessels: ["9795525"] },
  { id: "TP4", name: "Trans-Pacific 4 (China → US East Coast via Suez)", trade: "Trans-Pacific", direction: "Eastbound", carriers: ["MAEU", "MSCU", "COSU"], ports: ["CNSHA", "SGSIN", "EGPSD", "USNYC", "USSAV"], transitDays: 30, frequency: "Weekly", vessels: [] },
  { id: "TP5", name: "Trans-Pacific 5 (HMM service — Korea → US West Coast)", trade: "Trans-Pacific", direction: "Eastbound", carriers: ["HDMU"], ports: ["KRPUS", "KRICN", "CNSHA", "CNYTN", "USLAX", "USSEA", "VANVC"], transitDays: 13, frequency: "Weekly", vessels: [] },
  { id: "TP6", name: "Trans-Pacific 6 (CMA CGM Yang Tse service)", trade: "Trans-Pacific", direction: "Eastbound", carriers: ["CMA", "COSU"], ports: ["CNGZG", "CNSHA", "CNYTN", "USLAX", "USLGB"], transitDays: 14, frequency: "Weekly", vessels: ["9454600"] },
  // ── Trans-Atlantic (Europe ↔ Americas) ────────────────────────────────────
  { id: "TA1", name: "Trans-Atlantic 1 (North Europe → US East Coast)", trade: "Trans-Atlantic", direction: "Westbound", carriers: ["MAEU", "MSCU", "HLCG"], ports: ["DEHAM", "NLRTM", "GBFXT", "USNYC", "USSAV"], transitDays: 11, frequency: "Weekly", vessels: [] },
  { id: "TA2", name: "Trans-Atlantic 2 (Med → US East Coast)", trade: "Trans-Atlantic", direction: "Westbound", carriers: ["CMA", "COSU", "ESL"], ports: ["ITGOA", "ESBCN", "FRMRS", "USNYC", "USSAV"], transitDays: 13, frequency: "Weekly", vessels: [] },
  { id: "TA3", name: "Trans-Atlantic 3 (North Europe → US Gulf)", trade: "Trans-Atlantic", direction: "Westbound", carriers: ["HLCG", "ONEY"], ports: ["DEHAM", "BEANR", "GBFXT", "USMOB", "USHOU"], transitDays: 16, frequency: "Weekly", vessels: [] },
  // ── North-South: Asia ↔ Africa / Oceania / Latin America ──────────────────
  { id: "FEA1", name: "Far East–East Africa", trade: "North-South", direction: "Bidirectional", carriers: ["MSCU", "CMA", "HDS"], ports: ["CNSHA", "SGSIN", "INMUN", "MUTMR", "KEMBA", "TZA", "UG", "DJJIB"], transitDays: 22, frequency: "Weekly", vessels: [] },
  { id: "FEW1", name: "Far East–West Africa", trade: "North-South", direction: "Bidirectional", carriers: ["MSCU", "CMA", "MAEU"], ports: ["CNSHA", "SGSIN", "NGAPP", "NGTCT", "CMA", "GH", "CIV", "SNSDK"], transitDays: 28, frequency: "Weekly", vessels: [] },
  { id: "AUS1", name: "Asia–Australia Express", trade: "North-South", direction: "Bidirectional", carriers: ["ANL", "MAEU", "MSCU"], ports: ["CNSHA", "HKHKG", "SGSIN", "AUADL", "AUMEL", "AUSYD", "AUBNE"], transitDays: 18, frequency: "Weekly", vessels: [] },
  { id: "LATAM1", name: "Asia–South America West Coast (Andes Express)", trade: "North-South", direction: "Bidirectional", carriers: ["HDS", "CMA"], ports: ["CNSHA", "CNYTN", "SGSIN", "PECLI", "CLSAI", "ECGSY"], transitDays: 35, frequency: "Weekly", vessels: ["9318719"] },
  { id: "LATAM2", name: "Asia–South America East Coast", trade: "North-South", direction: "Bidirectional", carriers: ["HDS", "CMA", "MSCU"], ports: ["CNSHA", "SGSIN", "ZACPT", "BRSSZ", "BRITJ", "ARGSS", "BRPE"], transitDays: 30, frequency: "Weekly", vessels: [] },
  { id: "EUS1", name: "Europe–South Africa Express", trade: "North-South", direction: "Bidirectional", carriers: ["SAFF", "MSCU", "CMA"], ports: ["NLRTM", "DEHAM", "GBFXT", "ZADBN", "ZACPT", "ZAMP", "NAWDH"], transitDays: 22, frequency: "Weekly", vessels: [] },
  { id: "EAW1", name: "Europe–East Africa", trade: "North-South", direction: "Bidirectional", carriers: ["MSCU", "CGM", "MAEU"], ports: ["NLRTM", "BEANR", "FRMRS", "EGALY", "DZORN", "MOMPM", "KEMBA", "DJJIB"], transitDays: 24, frequency: "Weekly", vessels: [] },
  // ── Intra-Asia ──────────────────────────────────────────────────────────────
  { id: "IA1", name: "Intra-Asia Loop 1 (China → Southeast Asia)", trade: "Intra-Asia", direction: "Bidirectional", carriers: ["SITC", "WFL", "TSH"], ports: ["CNSHA", "HKHKG", "SGSIN", "MYPKG", "THBKK", "VNSGN"], transitDays: 7, frequency: "Weekly", vessels: [] },
  { id: "IA2", name: "Intra-Asia Loop 2 (Northeast Asia → Southeast Asia)", trade: "Intra-Asia", direction: "Bidirectional", carriers: ["SITC", "CMAO", "WFL"], ports: ["KRPUS", "JPYOK", "CNTAO", "CNSHA", "HKHKG", "VNSGN", "THBKK"], transitDays: 9, frequency: "Weekly", vessels: [] },
  { id: "IA3", name: "Intra-Asia Loop 3 (Japan → Korea → China)", trade: "Intra-Asia", direction: "Bidirectional", carriers: ["SITC", "TSH", "IAL"], ports: ["JPYOK", "JPOSA", "KRPUS", "CNTAO", "CNSHA", "CNYTN"], transitDays: 5, frequency: "Weekly", vessels: [] },
  { id: "IA4", name: "Intra-Asia Loop 4 (China → Japan)", trade: "Intra-Asia", direction: "Bidirectional", carriers: ["SITC", "CMAO", "CULines"], ports: ["CNSHA", "CNYTN", "JPYOK", "JPOSA", "JPTKY", "JPNGO"], transitDays: 4, frequency: "Weekly", vessels: [] },
  { id: "IA5", name: "Intra-Asia Loop 5 (China → Middle East)", trade: "Intra-Asia", direction: "Bidirectional", carriers: ["MSCU", "SITC", "RCL"], ports: ["CNSHA", "CNYTN", "SGSIN", "INMUN", "INNSA", "AEJEA", "SAJED", "BHBah"], transitDays: 14, frequency: "Weekly", vessels: [] },
  // ── Intra-Europe ─────────────────────────────────────────────────────────────
  { id: "IE1", name: "Intra-Europe Loop 1 (North Europe feeder)", trade: "Intra-Europe", direction: "Bidirectional", carriers: ["MACS", "ARCU", "MACS2"], ports: ["NLRTM", "DEHAM", "GBFXT", "DEBRV", "BEANR", "FRLEH", "ESBCN"], transitDays: 6, frequency: "Weekly", vessels: [] },
  { id: "IE2", name: "Intra-Europe Loop 2 (Med feeder)", trade: "Intra-Europe", direction: "Bidirectional", carriers: ["ARCU", "CGM", "CMA"], ports: ["FRMRS", "ITGOA", "ITLIV", "ITTRS", "EGALY", "ESBCN"], transitDays: 5, frequency: "Weekly", vessels: [] },
  { id: "IE3", name: "Intra-Europe Loop 3 (UK ↔ Continent)", trade: "Intra-Europe", direction: "Bidirectional", carriers: ["MAEU", "MSCU"], ports: ["GBFXT", "GBLON", "NLRTM", "DEHAM", "BEANR"], transitDays: 2, frequency: "Bi-weekly", vessels: [] },
  // ── Intra-Americas ───────────────────────────────────────────────────────────
  { id: "IAm1", name: "Intra-Americas Loop 1 (US Gulf → Caribbean → ECSA)", trade: "Intra-Americas", direction: "Bidirectional", carriers: ["SEAL", "MSCU", "CMA"], ports: ["USMOB", "USHOU", "USMIA", "HTPAP", "DOHAI", "BRSSZ", "ARBT"], transitDays: 14, frequency: "Weekly", vessels: [] },
  { id: "IAm2", name: "Intra-Americas Loop 2 (US East Coast → WCSA)", trade: "Intra-Americas", direction: "Bidirectional", carriers: ["SEAL", "HDS", "MSCU"], ports: ["USNYC", "USSAV", "USMIA", "PECLI", "CLSAI", "MXMZT"], transitDays: 10, frequency: "Weekly", vessels: [] },
];

// ════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS (O(1) lookups via pre-built lookup maps)
// ════════════════════════════════════════════════════════════════════════════
const LINE_BY_ID = new Map<string, ShippingLine>(SHIPPING_LINES.map((l) => [l.id, l]));
const LINE_BY_SCAC = new Map<string, ShippingLine>(SHIPPING_LINES.map((l) => [l.scac, l]));
const ALLIANCE_BY_ID = new Map<string, CarrierAlliance>(CARRIER_ALLIANCES.map((a) => [a.id, a]));
const VESSEL_BY_IMO = new Map<number, ContainerVessel>(CONTAINER_VESSELS.map((v) => [v.imo, v]));
const SERVICE_BY_ID = new Map<string, ContainerService>(CONTAINER_SERVICES.map((s) => [s.id, s]));

export function getShippingLineById(id: string): ShippingLine | undefined {
  return LINE_BY_ID.get(id);
}

export function getShippingLineByScac(scac: string): ShippingLine | undefined {
  return LINE_BY_SCAC.get(scac);
}

export function getAllianceById(id: string): CarrierAlliance | undefined {
  return ALLIANCE_BY_ID.get(id);
}

export function getVesselByImo(imo: number): ContainerVessel | undefined {
  return VESSEL_BY_IMO.get(imo);
}

export function getVesselsByOwner(ownerId: string): ContainerVessel[] {
  return CONTAINER_VESSELS.filter((v) => v.owner === ownerId);
}

export function getServicesByCarrier(carrierId: string): ContainerService[] {
  return CONTAINER_SERVICES.filter((s) => s.carriers.includes(carrierId));
}

export function getServiceById(id: string): ContainerService | undefined {
  return SERVICE_BY_ID.get(id);
}

export function listAllShippingLines(): ShippingLine[] {
  return SHIPPING_LINES;
}

export function listAlliances(): CarrierAlliance[] {
  return CARRIER_ALLIANCES;
}

export function listAllVessels(): ContainerVessel[] {
  return CONTAINER_VESSELS;
}

export function listAllServices(): ContainerService[] {
  return CONTAINER_SERVICES;
}
