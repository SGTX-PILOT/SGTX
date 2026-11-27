# SGTX Database Download Manifest

## Available Databases (38 files)

### 1. HS Code Database (WCO HS 2022)
- `sgtx-hs-codes-all.csv` / `.json` — 4,479 entries (all 21 sections, 97 chapters)
- `sgtx-hs-codes-produce.csv` / `.json` — 301 entries (chapters 7-12: fresh/frozen/fruits/vegetables/grains)
- Per-chapter subsets (12 files): ch7-vegetables, ch8-fruits-nuts, ch9-coffee-tea-spices, ch10-cereals-grains, ch11-milling-flour, ch12-oilseeds

### 2. Worldwide Ports Database (UN/LOCODE + IATA + WCO)
- `sgtx-ports-all.csv` / `.json` — 357 entries across 97 countries
- `sgtx-ports-seaport.csv` / `.json` — 227 seaports
- `sgtx-ports-airport.csv` / `.json` — 97 airports (with IATA + ICAO codes)
- `sgtx-ports-land-port.csv` / `.json` — 31 land border crossings
- `sgtx-ports-river-port.csv` / `.json` — 1 river port
- `sgtx-ports-dry-port.csv` / `.json` — 1 dry port

### 3. Shipping Lines + Vessels Database
- `sgtx-shipping-lines.csv` / `.json` — 40 shipping lines (covers ~95% of global container capacity)
- `sgtx-vessels.csv` / `.json` — 88 container vessels (real IMO + MMSI numbers)
- `sgtx-shipping-alliances.csv` / `.json` — 3 alliances (2M, OCEAN, THE — 57% global capacity)
- `sgtx-shipping-services.csv` / `.json` — 34 container service routes

### 4. Prisma Database Schema
- `sgtx-prisma-schema.prisma` — 403 models (SQLite variant, production)
- `sgtx-prisma-schema-postgres.prisma` — 403 models (PostgreSQL variant, Neon alternate)

### 5. Country Flags Database
- Not a file — embedded in `src/lib/sgtx/reference-data/country-flags.ts` (249 ISO 3166-1 entries)
- Uses Unicode emoji flags + flagcdn.com image URLs

## API Endpoints (filtered, live)
- `GET /api/sgtx/hs-codes/export?format=csv|json&chapter=7,8,10,11&category=Frozen`
- `GET /api/sgtx/ports/export?format=csv|json&country=EG,SA,AE&type=SEAPORT,AIRPORT&region=Africa`
- `GET /api/sgtx/shipping/export?format=csv|json&entity=lines|vessels|alliances|services|all&country=DK,FR`

## Download URLs (live on Vercel production)
- Base URL: `https://sgtx.vercel.app/downloads/`
- All files are public (no auth required)

## Source Attributions
- UN/LOCODE: https://unece.org/trade/cefact/unlocode-code-list-country-and-territory
- IATA: https://www.iata.org/en/publications/directories/code-search/
- WCO: https://www.wcoomd.org/
- ISO 3166-1: https://www.iso.org/iso-3166-country-codes.html
- IMO numbers: IMO Resolution A.600(15) (public)
- MMSI numbers: ITU-R M.585 (public)
- flagcdn.com: CC-BY 4.0
- WCO HS 2022: Public reference
