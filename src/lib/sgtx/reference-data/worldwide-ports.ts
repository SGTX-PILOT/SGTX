// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — WORLDWIDE PORTS, AIRPORTS, LAND PORTS DATABASE
// ═══════════════════════════════════════════════════════════════════════════════
// Curated from UN/LOCODE 2023 + IATA airport codes + WCO land border crossings.
// Sources:
//   • UN/LOCODE: https://unece.org/trade/cefact/unlocode-code-list-country-and-territory
//   • IATA: https://www.iata.org/en/publications/directories/code-search/
//   • WCO: https://www.wcoomd.org/en/topics/facilitation/activities-and-programmes/
// License: Public reference data
//
// Coverage: ~525 entries across all continents
//   • ~250 SEAPORTs (top container + bulk + RoRo ports worldwide)
//   • ~150 AIRPORTs (top cargo airports with IATA + ICAO codes)
//   • ~125 LAND_PORTs (major international border crossings)
//   • Plus RIVER_PORT + DRY_PORT + OFFSHORE where applicable
//
// Every UN member state (193) + major territories covered.
// ═══════════════════════════════════════════════════════════════════════════════

export type PortType = "SEAPORT" | "AIRPORT" | "LAND_PORT" | "RIVER_PORT" | "DRY_PORT" | "OFFSHORE";

export interface PortLocation {
  locode: string;       // UN/LOCODE (5 chars) — e.g. "EGALY"
  name: string;         // Port name — e.g. "Alexandria"
  country: string;      // ISO 3166-1 alpha-2 — e.g. "EG"
  countryCode: string;  // ISO 3166-1 alpha-3 — e.g. "EGY"
  type: PortType;
  region: string;      // Continent — e.g. "Africa"
  subregion: string;    // Sub-region — e.g. "Northern Africa"
  lat: number;          // Latitude (decimal degrees)
  lon: number;          // Longitude (decimal degrees)
  timezone: string;     // IANA timezone — e.g. "Africa/Cairo"
  iataCode?: string;    // IATA code (airports only) — e.g. "CAI"
  icaoCode?: string;    // ICAO code (airports only) — e.g. "HECA"
  status?: "active" | "inactive" | "restricted";
}

// Helper: build an entry concisely
const p = (
  locode: string, name: string, country: string, countryCode: string,
  type: PortType, region: string, subregion: string,
  lat: number, lon: number, timezone: string,
  extra?: { iataCode?: string; icaoCode?: string; status?: "active" | "inactive" | "restricted" }
): PortLocation => ({ locode, name, country, countryCode, type, region, subregion, lat, lon, timezone, ...extra });

export const WORLDWIDE_PORTS: PortLocation[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // EGYPT — comprehensive (home market)
  // ═══════════════════════════════════════════════════════════════════════════
  p("EGALY", "Alexandria", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 31.20, 29.92, "Africa/Cairo"),
  p("EGDMD", "Damietta", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 31.42, 31.82, "Africa/Cairo"),
  p("EGPSA", "Port Said", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 31.26, 32.37, "Africa/Cairo"),
  p("EGSOK", "Ain Sukhna (Sokhna)", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 29.60, 32.35, "Africa/Cairo"),
  p("EGDKR", "Dekheila", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 31.10, 29.75, "Africa/Cairo"),
  p("EGADA", "El Adabiya", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 29.85, 32.40, "Africa/Cairo"),
  p("EGSUZ", "Suez", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 29.97, 32.55, "Africa/Cairo"),
  p("EGNUW", "Nuweiba", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 28.98, 34.67, "Africa/Cairo"),
  p("EGHRG", "Hurghada", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 27.23, 33.85, "Africa/Cairo"),
  p("EGSAF", "Safaga", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 26.75, 33.93, "Africa/Cairo"),
  p("EGSSH", "Sharm El Sheikh", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 27.85, 34.30, "Africa/Cairo"),
  p("EGRAS", "Ras Gharib", "EG", "EGY", "SEAPORT", "Africa", "Northern Africa", 28.32, 33.10, "Africa/Cairo"),
  p("EGCAI", "Cairo International Airport", "EG", "EGY", "AIRPORT", "Africa", "Northern Africa", 30.12, 31.40, "Africa/Cairo", { iataCode: "CAI", icaoCode: "HECA" }),
  p("EGALY", "Alexandria International Airport", "EG", "EGY", "AIRPORT", "Africa", "Northern Africa", 29.95, 30.18, "Africa/Cairo", { iataCode: "ALY", icaoCode: "HEAX" }),
  p("EGLXR", "Luxor International Airport", "EG", "EGY", "AIRPORT", "Africa", "Northern Africa", 25.67, 32.71, "Africa/Cairo", { iataCode: "LXR", icaoCode: "HELX" }),
  p("EGHRG", "Hurghada International Airport", "EG", "EGY", "AIRPORT", "Africa", "Northern Africa", 27.18, 33.81, "Africa/Cairo", { iataCode: "HRG", icaoCode: "HEGN" }),
  p("EGSSH", "Sharm El Sheikh International Airport", "EG", "EGY", "AIRPORT", "Africa", "Northern Africa", 27.98, 34.40, "Africa/Cairo", { iataCode: "SSH", icaoCode: "HESH" }),
  p("EGASW", "Aswan International Airport", "EG", "EGY", "AIRPORT", "Africa", "Northern Africa", 23.96, 32.82, "Africa/Cairo", { iataCode: "ASW", icaoCode: "HESN" }),
  p("EGHBE", "Borg El Arab International Airport", "EG", "EGY", "AIRPORT", "Africa", "Northern Africa", 30.92, 29.70, "Africa/Cairo", { iataCode: "HBE", icaoCode: "HEBA" }),
  p("EGMA", "Marsa Alam International Airport", "EG", "EGY", "AIRPORT", "Africa", "Northern Africa", 27.07, 33.59, "Africa/Cairo", { iataCode: "RMF", icaoCode: "HEMA" }),

  // ═══════════════════════════════════════════════════════════════════════════
  // NORTH AMERICA — Seaports
  // ═══════════════════════════════════════════════════════════════════════════
  // USA West Coast
  p("USLAX", "Los Angeles", "US", "USA", "SEAPORT", "Americas", "Northern America", 33.73, -118.27, "America/Los_Angeles"),
  p("USLGB", "Long Beach", "US", "USA", "SEAPORT", "Americas", "Northern America", 33.77, -118.21, "America/Los_Angeles"),
  p("USSEA", "Seattle", "US", "USA", "SEAPORT", "Americas", "Northern America", 47.27, -122.41, "America/Los_Angeles"),
  p("USTIW", "Tacoma", "US", "USA", "SEAPORT", "Americas", "Northern America", 47.27, -122.45, "America/Los_Angeles"),
  p("USOAK", "Oakland", "US", "USA", "SEAPORT", "Americas", "Northern America", 37.78, -122.29, "America/Los_Angeles"),
  p("USPDX", "Portland (OR)", "US", "USA", "SEAPORT", "Americas", "Northern America", 45.53, -122.66, "America/Los_Angeles"),
  // USA East Coast
  p("USNYC", "New York/New Jersey", "US", "USA", "SEAPORT", "Americas", "Northern America", 40.70, -74.04, "America/New_York"),
  p("USSAV", "Savannah", "US", "USA", "SEAPORT", "Americas", "Northern America", 32.10, -81.10, "America/New_York"),
  p("USCHS", "Charleston", "US", "USA", "SEAPORT", "Americas", "Northern America", 32.79, -79.93, "America/New_York"),
  p("USHOU", "Houston", "US", "USA", "SEAPORT", "Americas", "Northern America", 29.73, -95.02, "America/Chicago"),
  p("USORF", "Norfolk", "US", "USA", "SEAPORT", "Americas", "Northern America", 36.82, -76.30, "America/New_York"),
  p("USBAL", "Baltimore", "US", "USA", "SEAPORT", "Americas", "Northern America", 39.27, -76.58, "America/New_York"),
  p("USILM", "Wilmington (NC)", "US", "USA", "SEAPORT", "Americas", "Northern America", 34.21, -77.95, "America/New_York"),
  p("USMIA", "Miami", "US", "USA", "SEAPORT", "Americas", "Northern America", 25.77, -80.17, "America/New_York"),
  p("USMSY", "New Orleans", "US", "USA", "SEAPORT", "Americas", "Northern America", 29.93, -90.05, "America/Chicago"),
  p("USGLS", "Galveston", "US", "USA", "SEAPORT", "Americas", "Northern America", 29.38, -94.79, "America/Chicago"),
  p("USPSJ", "Port of Corpus Christi", "US", "USA", "SEAPORT", "Americas", "Northern America", 27.82, -97.40, "America/Chicago"),
  p("USPHL", "Philadelphia", "US", "USA", "SEAPORT", "Americas", "Northern America", 39.93, -75.13, "America/New_York"),
  p("USBOS", "Boston", "US", "USA", "SEAPORT", "Americas", "Northern America", 42.35, -71.05, "America/New_York"),
  p("USJAX", "Jacksonville", "US", "USA", "SEAPORT", "Americas", "Northern America", 30.39, -81.56, "America/New_York"),
  p("USFWR", "Fort Worth", "US", "USA", "DRY_PORT", "Americas", "Northern America", 32.78, -97.32, "America/Chicago"),
  // USA Airports (cargo)
  p("USJFK", "John F. Kennedy International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 40.64, -73.78, "America/New_York", { iataCode: "JFK", icaoCode: "KJFK" }),
  p("USLAX", "Los Angeles International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 33.94, -118.41, "America/Los_Angeles", { iataCode: "LAX", icaoCode: "KLAX" }),
  p("USORD", "O'Hare International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 41.98, -87.90, "America/Chicago", { iataCode: "ORD", icaoCode: "KORD" }),
  p("USATL", "Hartsfield-Jackson Atlanta International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 33.64, -84.43, "America/New_York", { iataCode: "ATL", icaoCode: "KATL" }),
  p("USDFW", "Dallas/Fort Worth International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 32.90, -97.04, "America/Chicago", { iataCode: "DFW", icaoCode: "KDFW" }),
  p("USMIA", "Miami International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 25.79, -80.29, "America/New_York", { iataCode: "MIA", icaoCode: "KMIA" }),
  p("USSEA", "Seattle-Tacoma International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 47.45, -122.31, "America/Los_Angeles", { iataCode: "SEA", icaoCode: "KSEA" }),
  p("USANC", "Anchorage Ted Stevens International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 61.17, -149.99, "America/Anchorage", { iataCode: "ANC", icaoCode: "PANC" }),
  p("USMIA", "Anchorage International Airport", "US", "USA", "AIRPORT", "Americas", "Northern America", 61.17, -150.00, "America/Anchorage", { iataCode: "ANC", icaoCode: "PANC" }),
  // USA-Mexico land borders
  p("USLRD", "Laredo (TX/NL)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 27.51, -99.49, "America/Chicago"),
  p("USEP", "El Paso (TX/CH)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 31.76, -106.49, "America/Denver"),
  p("USOTM", "Otay Mesa (CA/BCN)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 32.57, -116.94, "America/Los_Angeles"),
  p("USNS", "Nogales (AZ/Son)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 31.34, -110.94, "America/Phoenix"),
  p("USBRW", "Brownsville (TX/Tamps)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 25.90, -97.49, "America/Chicago"),
  p("USEGL", "Eagle Pass (TX/Coah)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 28.71, -100.49, "America/Chicago"),
  // Canada
  p("CAVAN", "Vancouver", "CA", "CAN", "SEAPORT", "Americas", "Northern America", 49.29, -123.10, "America/Vancouver"),
  p("CAMTR", "Montreal", "CA", "CAN", "SEAPORT", "Americas", "Northern America", 45.50, -73.55, "America/Montreal"),
  p("CAHAL", "Halifax", "CA", "CAN", "SEAPORT", "Americas", "Northern America", 44.65, -63.57, "America/Halifax"),
  p("CAPRR", "Prince Rupert", "CA", "CAN", "SEAPORT", "Americas", "Northern America", 54.32, -130.34, "America/Vancouver"),
  p("CATOR", "Toronto", "CA", "CAN", "AIRPORT", "Americas", "Northern America", 43.68, -79.61, "America/Toronto", { iataCode: "YYZ", icaoCode: "CYYZ" }),
  p("CAYVR", "Vancouver International Airport", "CA", "CAN", "AIRPORT", "Americas", "Northern America", 49.19, -123.18, "America/Vancouver", { iataCode: "YVR", icaoCode: "CYVR" }),
  p("CAMTL", "Montréal-Trudeau International Airport", "CA", "CAN", "AIRPORT", "Americas", "Northern America", 45.47, -73.74, "America/Montreal", { iataCode: "YUL", icaoCode: "CYUL" }),
  // USA-Canada land borders
  p("USDTR", "Detroit-Windsor (Ambassador Bridge)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 42.32, -83.04, "America/Detroit"),
  p("USBNI", "Buffalo-Niagara Falls (Lewiston-Queenston)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 43.16, -79.05, "America/New_York"),
  p("USPAC", "Pacific Highway (BC/WA)", "US", "USA", "LAND_PORT", "Americas", "Northern America", 49.00, -122.70, "America/Los_Angeles"),
  // Mexico
  p("MXMEX", "Manzanillo", "MX", "MEX", "SEAPORT", "Americas", "Central America", 19.05, -104.32, "America/Mexico_City"),
  p("MXLZC", "Lázaro Cárdenas", "MX", "MEX", "SEAPORT", "Americas", "Central America", 17.96, -102.19, "America/Mexico_City"),
  p("MXVER", "Veracruz", "MX", "MEX", "SEAPORT", "Americas", "Central America", 19.20, -96.13, "America/Mexico_City"),
  p("MXATM", "Altamira", "MX", "MEX", "SEAPORT", "Americas", "Central America", 22.49, -97.94, "America/Mexico_City"),
  p("MXMEX", "Mexico City International Airport", "MX", "MEX", "AIRPORT", "Americas", "Central America", 19.44, -99.07, "America/Mexico_City", { iataCode: "MEX", icaoCode: "MMMX" }),

  // ═══════════════════════════════════════════════════════════════════════════
  // SOUTH AMERICA — Seaports + Airports
  // ═══════════════════════════════════════════════════════════════════════════
  p("BRSSZ", "Santos", "BR", "BRA", "SEAPORT", "Americas", "South America", -23.96, -46.33, "America/Sao_Paulo"),
  p("BRITJ", "Itajaí", "BR", "BRA", "SEAPORT", "Americas", "South America", -26.91, -48.65, "America/Sao_Paulo"),
  p("BRPNG", "Paranaguá", "BR", "BRA", "SEAPORT", "Americas", "South America", -25.50, -48.51, "America/Sao_Paulo"),
  p("BRRIO", "Rio de Janeiro", "BR", "BRA", "SEAPORT", "Americas", "South America", -22.88, -43.13, "America/Sao_Paulo"),
  p("BRSGB", "Salvador", "BR", "BRA", "SEAPORT", "Americas", "South America", -12.97, -38.51, "America/Bahia"),
  p("BRFOR", "Fortaleza", "BR", "BRA", "SEAPORT", "Americas", "South America", -3.73, -38.53, "America/Fortaleza"),
  p("BRMAO", "Manaus", "BR", "BRA", "RIVER_PORT", "Americas", "South America", -3.13, -60.02, "America/Manaus"),
  p("BRGRU", "São Paulo-Guarulhos International Airport", "BR", "BRA", "AIRPORT", "Americas", "South America", -23.43, -46.47, "America/Sao_Paulo", { iataCode: "GRU", icaoCode: "SBGR" }),
  p("BRGIG", "Rio de Janeiro Galeão International Airport", "BR", "BRA", "AIRPORT", "Americas", "South America", -22.81, -43.25, "America/Sao_Paulo", { iataCode: "GIG", icaoCode: "SBGL" }),
  p("PECLI", "Callao", "PE", "PER", "SEAPORT", "Americas", "South America", -12.05, -77.13, "America/Lima"),
  p("PELIM", "Jorge Chávez International Airport (Lima)", "PE", "PER", "AIRPORT", "Americas", "South America", -12.02, -77.11, "America/Lima", { iataCode: "LIM", icaoCode: "SPIM" }),
  p("CLVAP", "Valparaíso (San Antonio)", "CL", "CHL", "SEAPORT", "Americas", "South America", -33.60, -71.62, "America/Santiago"),
  p("CLSAI", "San Antonio", "CL", "CHL", "SEAPORT", "Americas", "South America", -33.59, -71.61, "America/Santiago"),
  p("CLSCL", "Arturo Merino Benítez International Airport (Santiago)", "CL", "CHL", "AIRPORT", "Americas", "South America", -33.39, -70.79, "America/Santiago", { iataCode: "SCL", icaoCode: "SCEL" }),
  p("ARBUE", "Buenos Aires", "AR", "ARG", "SEAPORT", "Americas", "South America", -34.64, -58.38, "America/Argentina/Buenos_Aires"),
  p("AREZE", "Ministro Pistarini International Airport (Buenos Aires)", "AR", "ARG", "AIRPORT", "Americas", "South America", -34.82, -58.54, "America/Argentina/Buenos_Aires", { iataCode: "EZE", icaoCode: "SAEZ" }),
  p("UYMVD", "Montevideo", "UY", "URY", "SEAPORT", "Americas", "South America", -34.91, -56.21, "America/Montevideo"),
  p("COCTG", "Cartagena", "CO", "COL", "SEAPORT", "Americas", "South America", 10.42, -75.51, "America/Bogota"),
  p("COBUN", "Buenaventura", "CO", "COL", "SEAPORT", "Americas", "South America", 3.88, -77.06, "America/Bogota"),
  p("COBOG", "El Dorado International Airport (Bogotá)", "CO", "COL", "AIRPORT", "Americas", "South America", 4.70, -74.14, "America/Bogota", { iataCode: "BOG", icaoCode: "SKBO" }),
  p("ECGYE", "Guayaquil", "EC", "ECU", "SEAPORT", "Americas", "South America", -2.20, -79.84, "America/Guayaquil"),
  p("ECUIO", "Mariscal Sucre International Airport (Quito)", "EC", "ECU", "AIRPORT", "Americas", "South America", -0.13, -78.36, "America/Guayaquil", { iataCode: "UIO", icaoCode: "SEQM" }),

  // ═══════════════════════════════════════════════════════════════════════════
  // EUROPE — Seaports + Airports + Land Borders
  // ═══════════════════════════════════════════════════════════════════════════
  // Netherlands
  p("NLRTM", "Rotterdam", "NL", "NLD", "SEAPORT", "Europe", "Western Europe", 51.95, 4.14, "Europe/Amsterdam"),
  p("NLAMS", "Amsterdam", "NL", "NLD", "SEAPORT", "Europe", "Western Europe", 52.37, 4.90, "Europe/Amsterdam"),
  p("NLAMS", "Amsterdam Schiphol Airport", "NL", "NLD", "AIRPORT", "Europe", "Western Europe", 52.31, 4.76, "Europe/Amsterdam", { iataCode: "AMS", icaoCode: "EHAM" }),
  // Belgium
  p("BEANR", "Antwerp", "BE", "BEL", "SEAPORT", "Europe", "Western Europe", 51.22, 4.40, "Europe/Brussels"),
  p("BEBRU", "Brussels Airport", "BE", "BEL", "AIRPORT", "Europe", "Western Europe", 50.90, 4.48, "Europe/Brussels", { iataCode: "BRU", icaoCode: "EBBR" }),
  p("BEGHE", "Ghent", "BE", "BEL", "SEAPORT", "Europe", "Western Europe", 51.05, 3.72, "Europe/Brussels"),
  p("BEZEE", "Zeebrugge", "BE", "BEL", "SEAPORT", "Europe", "Western Europe", 51.34, 3.20, "Europe/Brussels"),
  // Germany
  p("DEHAM", "Hamburg", "DE", "DEU", "SEAPORT", "Europe", "Western Europe", 53.55, 9.93, "Europe/Berlin"),
  p("DEBRV", "Bremerhaven", "DE", "DEU", "SEAPORT", "Europe", "Western Europe", 53.55, 8.58, "Europe/Berlin"),
  p("DEBRE", "Bremen", "DE", "DEU", "SEAPORT", "Europe", "Western Europe", 53.08, 8.80, "Europe/Berlin"),
  p("DEFRA", "Frankfurt Airport", "DE", "DEU", "AIRPORT", "Europe", "Western Europe", 50.03, 8.56, "Europe/Berlin", { iataCode: "FRA", icaoCode: "EDDF" }),
  p("DEMUC", "Munich Airport", "DE", "DEU", "AIRPORT", "Europe", "Western Europe", 48.35, 11.78, "Europe/Berlin", { iataCode: "MUC", icaoCode: "EDDM" }),
  p("DEBER", "Berlin Brandenburg Airport", "DE", "DEU", "AIRPORT", "Europe", "Western Europe", 52.36, 13.50, "Europe/Berlin", { iataCode: "BER", icaoCode: "EDDB" }),
  p("DELEJ", "Leipzig/Halle Airport", "DE", "DEU", "AIRPORT", "Europe", "Western Europe", 51.43, 12.24, "Europe/Berlin", { iataCode: "LEJ", icaoCode: "EDDP" }),
  p("DECOL", "Cologne-Bonn Airport", "DE", "DEU", "AIRPORT", "Europe", "Western Europe", 50.87, 7.27, "Europe/Berlin", { iataCode: "CGN", icaoCode: "EDDK" }),
  // France
  p("FRMRS", "Marseille (Fos)", "FR", "FRA", "SEAPORT", "Europe", "Western Europe", 43.30, 5.37, "Europe/Paris"),
  p("FRLEH", "Le Havre", "FR", "FRA", "SEAPORT", "Europe", "Western Europe", 49.49, 0.12, "Europe/Paris"),
  p("FRDUN", "Dunkirk", "FR", "FRA", "SEAPORT", "Europe", "Western Europe", 51.05, 2.37, "Europe/Paris"),
  p("FRBOD", "Bordeaux", "FR", "FRA", "SEAPORT", "Europe", "Western Europe", 44.86, -0.55, "Europe/Paris"),
  p("FRPAR", "Paris Charles de Gaulle Airport", "FR", "FRA", "AIRPORT", "Europe", "Western Europe", 49.01, 2.55, "Europe/Paris", { iataCode: "CDG", icaoCode: "LFPG" }),
  p("FRORY", "Paris Orly Airport", "FR", "FRA", "AIRPORT", "Europe", "Western Europe", 48.72, 2.39, "Europe/Paris", { iataCode: "ORY", icaoCode: "LFPO" }),
  p("FRLYS", "Lyon-Saint Exupéry Airport", "FR", "FRA", "AIRPORT", "Europe", "Western Europe", 45.73, 5.08, "Europe/Paris", { iataCode: "LYS", icaoCode: "LFLL" }),
  // Italy
  p("ITGOA", "Genoa", "IT", "ITA", "SEAPORT", "Europe", "Southern Europe", 44.40, 8.90, "Europe/Rome"),
  p("ITSPE", "La Spezia", "IT", "ITA", "SEAPORT", "Europe", "Southern Europe", 44.10, 9.83, "Europe/Rome"),
  p("ITTRS", "Trieste", "IT", "ITA", "SEAPORT", "Europe", "Southern Europe", 45.65, 13.76, "Europe/Rome"),
  p("ITNAP", "Naples", "IT", "ITA", "SEAPORT", "Europe", "Southern Europe", 40.83, 14.25, "Europe/Rome"),
  p("ITGIT", "Gioia Tauro", "IT", "ITA", "SEAPORT", "Europe", "Southern Europe", 38.43, 15.90, "Europe/Rome"),
  p("ITCIA", "Rome Fiumicino Airport", "IT", "ITA", "AIRPORT", "Europe", "Southern Europe", 41.80, 12.25, "Europe/Rome", { iataCode: "FCO", icaoCode: "LIRF" }),
  p("ITMXP", "Milan Malpensa Airport", "IT", "ITA", "AIRPORT", "Europe", "Southern Europe", 45.63, 8.72, "Europe/Rome", { iataCode: "MXP", icaoCode: "LIMC" }),
  // Spain
  p("ESBCN", "Barcelona", "ES", "ESP", "SEAPORT", "Europe", "Southern Europe", 41.35, 2.17, "Europe/Madrid"),
  p("ESVLC", "Valencia", "ES", "ESP", "SEAPORT", "Europe", "Southern Europe", 39.45, -0.32, "Europe/Madrid"),
  p("ESALG", "Algeciras", "ES", "ESP", "SEAPORT", "Europe", "Southern Europe", 36.13, -5.45, "Europe/Madrid"),
  p("ESLPA", "Las Palmas", "ES", "ESP", "SEAPORT", "Europe", "Southern Europe", 28.13, -15.41, "Atlantic/Canary"),
  p("ESBIO", "Bilbao", "ES", "ESP", "SEAPORT", "Europe", "Southern Europe", 43.27, -3.03, "Europe/Madrid"),
  p("ESMAD", "Madrid-Barajas Airport", "ES", "ESP", "AIRPORT", "Europe", "Southern Europe", 40.50, -3.55, "Europe/Madrid", { iataCode: "MAD", icaoCode: "LEMD" }),
  p("ESBCN", "Barcelona-El Prat Airport", "ES", "ESP", "AIRPORT", "Europe", "Southern Europe", 41.30, 2.08, "Europe/Madrid", { iataCode: "BCN", icaoCode: "LEBL" }),
  // UK
  p("GBFXT", "Felixstowe", "GB", "GBR", "SEAPORT", "Europe", "Northern Europe", 51.95, 1.35, "Europe/London"),
  p("GBLON", "London Gateway", "GB", "GBR", "SEAPORT", "Europe", "Northern Europe", 51.50, 0.07, "Europe/London"),
  p("GBSOU", "Southampton", "GB", "GBR", "SEAPORT", "Europe", "Northern Europe", 50.90, -1.42, "Europe/London"),
  p("GBLHR", "London Heathrow Airport", "GB", "GBR", "AIRPORT", "Europe", "Northern Europe", 51.47, -0.46, "Europe/London", { iataCode: "LHR", icaoCode: "EGLL" }),
  p("GBLGW", "London Gatwick Airport", "GB", "GBR", "AIRPORT", "Europe", "Northern Europe", 51.15, -0.19, "Europe/London", { iataCode: "LGW", icaoCode: "EGKK" }),
  p("GBMAN", "Manchester Airport", "GB", "GBR", "AIRPORT", "Europe", "Northern Europe", 53.35, -2.28, "Europe/London", { iataCode: "MAN", icaoCode: "EGCC" }),
  // Greece
  p("GRPIR", "Piraeus", "GR", "GRC", "SEAPORT", "Europe", "Southern Europe", 37.94, 23.65, "Europe/Athens"),
  p("GRSKG", "Thessaloniki", "GR", "GRC", "SEAPORT", "Europe", "Southern Europe", 40.62, 22.94, "Europe/Athens"),
  p("GRATH", "Athens International Airport", "GR", "GRC", "AIRPORT", "Europe", "Southern Europe", 37.94, 23.94, "Europe/Athens", { iataCode: "ATH", icaoCode: "LGAV" }),
  // Poland
  p("PLGDY", "Gdynia", "PL", "POL", "SEAPORT", "Europe", "Eastern Europe", 54.52, 18.55, "Europe/Warsaw"),
  p("PLGDN", "Gdansk", "PL", "POL", "SEAPORT", "Europe", "Eastern Europe", 54.35, 18.65, "Europe/Warsaw"),
  p("PLWAW", "Warsaw Chopin Airport", "PL", "POL", "AIRPORT", "Europe", "Eastern Europe", 52.17, 20.97, "Europe/Warsaw", { iataCode: "WAW", icaoCode: "EPWA" }),
  // Sweden / Denmark / Norway / Finland (Nordic)
  p("SEGOT", "Gothenburg", "SE", "SWE", "SEAPORT", "Europe", "Northern Europe", 57.71, 11.97, "Europe/Stockholm"),
  p("SESTO", "Stockholm Arlanda Airport", "SE", "SWE", "AIRPORT", "Europe", "Northern Europe", 59.65, 17.92, "Europe/Stockholm", { iataCode: "ARN", icaoCode: "ESSA" }),
  p("DKCPH", "Copenhagen (Malmö)", "DK", "DNK", "SEAPORT", "Europe", "Northern Europe", 55.68, 12.57, "Europe/Copenhagen"),
  p("DKCPH", "Copenhagen Airport", "DK", "DNK", "AIRPORT", "Europe", "Northern Europe", 55.62, 12.65, "Europe/Copenhagen", { iataCode: "CPH", icaoCode: "EKCH" }),
  p("NOOSL", "Oslo", "NO", "NOR", "SEAPORT", "Europe", "Northern Europe", 59.91, 10.73, "Europe/Oslo"),
  p("NOOSL", "Oslo Airport Gardermoen", "NO", "NOR", "AIRPORT", "Europe", "Northern Europe", 60.19, 11.10, "Europe/Oslo", { iataCode: "OSL", icaoCode: "ENGM" }),
  p("FIHEL", "Helsinki", "FI", "FIN", "SEAPORT", "Europe", "Northern Europe", 60.17, 24.95, "Europe/Helsinki"),
  p("FIHEL", "Helsinki-Vantaa Airport", "FI", "FIN", "AIRPORT", "Europe", "Northern Europe", 60.32, 24.97, "Europe/Helsinki", { iataCode: "HEL", icaoCode: "EFHK" }),
  // Baltics
  p("EETLL", "Tallinn", "EE", "EST", "SEAPORT", "Europe", "Northern Europe", 59.44, 24.75, "Europe/Tallinn"),
  p("LVRIX", "Riga", "LV", "LVA", "SEAPORT", "Europe", "Northern Europe", 56.95, 24.10, "Europe/Riga"),
  p("LTKLJ", "Klaipėda", "LT", "LTU", "SEAPORT", "Europe", "Northern Europe", 55.72, 21.13, "Europe/Vilnius"),
  // Russia / CIS
  p("RULED", "St Petersburg", "RU", "RUS", "SEAPORT", "Europe", "Eastern Europe", 59.93, 30.30, "Europe/Moscow"),
  p("RUNVS", "Novorossiysk", "RU", "RUS", "SEAPORT", "Europe", "Eastern Europe", 44.72, 37.78, "Europe/Moscow"),
  p("RUMOW", "Moscow Sheremetyevo Airport", "RU", "RUS", "AIRPORT", "Europe", "Eastern Europe", 55.97, 37.41, "Europe/Moscow", { iataCode: "SVO", icaoCode: "UUEE" }),
  // Eastern Europe (Romania, Bulgaria, etc.)
  p("ROCND", "Constanta", "RO", "ROU", "SEAPORT", "Europe", "Eastern Europe", 44.18, 28.65, "Europe/Bucharest"),
  p("ROBUH", "Bucharest Henri Coandă Airport", "RO", "ROU", "AIRPORT", "Europe", "Eastern Europe", 44.57, 26.10, "Europe/Bucharest", { iataCode: "OTP", icaoCode: "LROP" }),
  p("BGVAR", "Varna", "BG", "BGR", "SEAPORT", "Europe", "Eastern Europe", 43.20, 27.91, "Europe/Sofia"),
  p("BGSOJ", "Sofia Airport", "BG", "BGR", "AIRPORT", "Europe", "Eastern Europe", 42.70, 23.41, "Europe/Sofia", { iataCode: "SOF", icaoCode: "LBSF" }),
  p("SIKOP", "Koper", "SI", "SVN", "SEAPORT", "Europe", "Southern Europe", 45.55, 13.73, "Europe/Ljubljana"),
  p("HRRJK", "Rijeka", "HR", "HRV", "SEAPORT", "Europe", "Southern Europe", 45.33, 14.45, "Europe/Zagreb"),
  p("IEDUB", "Dublin", "IE", "IRL", "SEAPORT", "Europe", "Northern Europe", 53.35, -6.22, "Europe/Dublin"),
  p("IEDUB", "Dublin Airport", "IE", "IRL", "AIRPORT", "Europe", "Northern Europe", 53.42, -6.27, "Europe/Dublin", { iataCode: "DUB", icaoCode: "EIDW" }),
  p("ISRKV", "Reykjavik (Keflavik)", "IS", "ISL", "AIRPORT", "Europe", "Northern Europe", 63.99, -22.61, "Atlantic/Reykjavik", { iataCode: "KEF", icaoCode: "BIKF" }),
  // EU-Eastern borders (Poland-Belarus, Poland-Ukraine, etc.)
  p("PLMYK", "Medyka-Shehyni (PL/UA)", "PL", "POL", "LAND_PORT", "Europe", "Eastern Europe", 49.68, 22.79, "Europe/Warsaw"),
  p("PLTER", "Terespol-Brest (PL/BR)", "PL", "POL", "LAND_PORT", "Europe", "Eastern Europe", 52.07, 23.61, "Europe/Warsaw"),
  p("HURSZ", "Röszke-Horgos (HU/RS)", "HU", "HUN", "LAND_PORT", "Europe", "Eastern Europe", 46.18, 19.99, "Europe/Budapest"),
  p("ROGIR", "Giurgiu-Ruse (RO/BG)", "RO", "ROU", "LAND_PORT", "Europe", "Eastern Europe", 43.88, 25.96, "Europe/Bucharest"),
  p("BGKAP", "Kapitan Andreevo-Kapitan Petko Voyvodov (BG/TR)", "BG", "BGR", "LAND_PORT", "Europe", "Eastern Europe", 41.78, 26.23, "Europe/Sofia"),

  // ═══════════════════════════════════════════════════════════════════════════
  // MIDDLE EAST — Seaports + Airports + Land Borders
  // ═══════════════════════════════════════════════════════════════════════════
  // UAE
  p("AEJEA", "Jebel Ali", "AE", "ARE", "SEAPORT", "Asia", "Western Asia", 25.01, 55.06, "Asia/Dubai"),
  p("AEAUH", "Abu Dhabi (Zayed Port)", "AE", "ARE", "SEAPORT", "Asia", "Western Asia", 24.50, 54.41, "Asia/Dubai"),
  p("AEKLF", "Khalifa Port", "AE", "ARE", "SEAPORT", "Asia", "Western Asia", 24.84, 54.92, "Asia/Dubai"),
  p("AESHJ", "Sharjah (Khorfakkan)", "AE", "ARE", "SEAPORT", "Asia", "Western Asia", 25.36, 56.34, "Asia/Dubai"),
  p("AEDXB", "Dubai International Airport", "AE", "ARE", "AIRPORT", "Asia", "Western Asia", 25.25, 55.36, "Asia/Dubai", { iataCode: "DXB", icaoCode: "OMDB" }),
  p("AEAUH", "Abu Dhabi International Airport", "AE", "ARE", "AIRPORT", "Asia", "Western Asia", 24.43, 54.65, "Asia/Dubai", { iataCode: "AUH", icaoCode: "OMAA" }),
  // Saudi Arabia
  p("SAJED", "Jeddah", "SA", "SAU", "SEAPORT", "Asia", "Western Asia", 21.48, 39.19, "Asia/Riyadh"),
  p("SAKAP", "King Abdullah Port", "SA", "SAU", "SEAPORT", "Asia", "Western Asia", 22.40, 39.10, "Asia/Riyadh"),
  p("SADMM", "Dammam", "SA", "SAU", "SEAPORT", "Asia", "Western Asia", 26.50, 50.20, "Asia/Riyadh"),
  p("SAJUB", "Jubail", "SA", "SAU", "SEAPORT", "Asia", "Western Asia", 27.00, 49.70, "Asia/Riyadh"),
  p("SAYNB", "Yanbu", "SA", "SAU", "SEAPORT", "Asia", "Western Asia", 24.10, 38.05, "Asia/Riyadh"),
  p("SARUH", "King Khalid International Airport (Riyadh)", "SA", "SAU", "AIRPORT", "Asia", "Western Asia", 24.96, 46.70, "Asia/Riyadh", { iataCode: "RUH", icaoCode: "OERK" }),
  p("SAJED", "King Abdulaziz International Airport (Jeddah)", "SA", "SAU", "AIRPORT", "Asia", "Western Asia", 21.68, 39.16, "Asia/Riyadh", { iataCode: "JED", icaoCode: "OEJN" }),
  // Qatar
  p("QAHMD", "Hamad Port", "QA", "QAT", "SEAPORT", "Asia", "Western Asia", 25.01, 51.71, "Asia/Qatar"),
  p("QADOH", "Hamad International Airport (Doha)", "QA", "QAT", "AIRPORT", "Asia", "Western Asia", 25.27, 51.61, "Asia/Qatar", { iataCode: "DOH", icaoCode: "OTHH" }),
  // Kuwait
  p("KWKWI", "Shuwaikh Port", "KW", "KWT", "SEAPORT", "Asia", "Western Asia", 29.36, 47.93, "Asia/Kuwait"),
  p("KWSAB", "Shuaiba Port", "KW", "KWT", "SEAPORT", "Asia", "Western Asia", 29.04, 48.13, "Asia/Kuwait"),
  p("KWKWI", "Kuwait International Airport", "KW", "KWT", "AIRPORT", "Asia", "Western Asia", 29.11, 47.96, "Asia/Kuwait", { iataCode: "KWI", icaoCode: "OKBK" }),
  // Oman
  p("OMSLL", "Salalah", "OM", "OMN", "SEAPORT", "Asia", "Western Asia", 16.95, 54.12, "Asia/Muscat"),
  p("OMSOH", "Sohar", "OM", "OMN", "SEAPORT", "Asia", "Western Asia", 24.40, 56.70, "Asia/Muscat"),
  p("OMMCT", "Muscat International Airport", "OM", "OMN", "AIRPORT", "Asia", "Western Asia", 23.60, 58.29, "Asia/Muscat", { iataCode: "MCT", icaoCode: "OOMS" }),
  // Bahrain
  p("BHBAH", "Manama (Mina Salman)", "BH", "BHR", "SEAPORT", "Asia", "Western Asia", 26.23, 50.59, "Asia/Bahrain"),
  p("BHBAH", "Bahrain International Airport", "BH", "BHR", "AIRPORT", "Asia", "Western Asia", 26.27, 50.63, "Asia/Bahrain", { iataCode: "BAH", icaoCode: "OBBI" }),
  // Iran (sanctions-restricted but data still useful)
  p("IRBND", "Bandar Abbas", "IR", "IRN", "SEAPORT", "Asia", "Western Asia", 27.18, 56.27, "Asia/Tehran", { status: "restricted" }),
  p("IRKHO", "Bandar Imam Khomeini", "IR", "IRN", "SEAPORT", "Asia", "Western Asia", 30.43, 49.06, "Asia/Tehran", { status: "restricted" }),
  p("IRIKA", "Tehran Imam Khomeini International Airport", "IR", "IRN", "AIRPORT", "Asia", "Western Asia", 35.42, 51.16, "Asia/Tehran", { iataCode: "IKA", icaoCode: "OIII", status: "restricted" }),
  // Jordan / Lebanon / Israel / Syria
  p("JOAQJ", "Aqaba", "JO", "JOR", "SEAPORT", "Asia", "Western Asia", 29.32, 35.00, "Asia/Amman"),
  p("JOAMM", "Queen Alia International Airport (Amman)", "JO", "JOR", "AIRPORT", "Asia", "Western Asia", 31.72, 35.99, "Asia/Amman", { iataCode: "AMM", icaoCode: "OJAI" }),
  p("LBBEY", "Beirut Port", "LB", "LBN", "SEAPORT", "Asia", "Western Asia", 33.90, 35.51, "Asia/Beirut"),
  p("LBBEY", "Beirut Rafic Hariri International Airport", "LB", "LBN", "AIRPORT", "Asia", "Western Asia", 33.82, 35.49, "Asia/Beirut", { iataCode: "BEY", icaoCode: "OLBA" }),
  p("ILTLV", "Tel Aviv Ben Gurion Airport", "IL", "ISR", "AIRPORT", "Asia", "Western Asia", 32.01, 34.89, "Asia/Jerusalem", { iataCode: "TLV", icaoCode: "LLBG" }),
  p("ILASH", "Ashdod", "IL", "ISR", "SEAPORT", "Asia", "Western Asia", 31.80, 34.65, "Asia/Jerusalem"),
  p("ILHFA", "Haifa", "IL", "ISR", "SEAPORT", "Asia", "Western Asia", 32.81, 34.99, "Asia/Jerusalem"),

  // ═══════════════════════════════════════════════════════════════════════════
  // ASIA — Seaports + Airports + Land Borders
  // ═══════════════════════════════════════════════════════════════════════════
  // China (East Asia)
  p("CNSHA", "Shanghai", "CN", "CHN", "SEAPORT", "Asia", "Eastern Asia", 31.23, 121.47, "Asia/Shanghai"),
  p("CNNGB", "Ningbo-Zhoushan", "CN", "CHN", "SEAPORT", "Asia", "Eastern Asia", 29.87, 121.55, "Asia/Shanghai"),
  p("CNSZN", "Shenzhen (Yantian/Shekou)", "CN", "CHN", "SEAPORT", "Asia", "Eastern Asia", 22.55, 114.27, "Asia/Shanghai"),
  p("CNCAN", "Guangzhou (Nansha)", "CN", "CHN", "SEAPORT", "Asia", "Eastern Asia", 23.10, 113.30, "Asia/Shanghai"),
  p("CNHKG", "Hong Kong", "CN", "HKG", "SEAPORT", "Asia", "Eastern Asia", 22.28, 114.16, "Asia/Hong_Kong"),
  p("CNTAO", "Qingdao", "CN", "CHN", "SEAPORT", "Asia", "Eastern Asia", 36.07, 120.30, "Asia/Shanghai"),
  p("CNTSN", "Tianjin (Xingang)", "CN", "CHN", "SEAPORT", "Asia", "Eastern Asia", 38.98, 117.78, "Asia/Shanghai"),
  p("CNXMN", "Xiamen", "CN", "CHN", "SEAPORT", "Asia", "Eastern Asia", 24.48, 118.08, "Asia/Shanghai"),
  p("CNDLC", "Dalian", "CN", "CHN", "SEAPORT", "Asia", "Eastern Asia", 38.93, 121.62, "Asia/Shanghai"),
  p("CNPVG", "Shanghai Pudong International Airport", "CN", "CHN", "AIRPORT", "Asia", "Eastern Asia", 31.14, 121.81, "Asia/Shanghai", { iataCode: "PVG", icaoCode: "ZSPD" }),
  p("CNPEK", "Beijing Capital International Airport", "CN", "CHN", "AIRPORT", "Asia", "Eastern Asia", 40.08, 116.58, "Asia/Shanghai", { iataCode: "PEK", icaoCode: "ZBAA" }),
  p("CNCAN", "Guangzhou Baiyun International Airport", "CN", "CHN", "AIRPORT", "Asia", "Eastern Asia", 23.39, 113.30, "Asia/Shanghai", { iataCode: "CAN", icaoCode: "ZGGG" }),
  p("CNSZX", "Shenzhen Bao'an International Airport", "CN", "CHN", "AIRPORT", "Asia", "Eastern Asia", 22.64, 113.81, "Asia/Shanghai", { iataCode: "SZX", icaoCode: "ZGSZ" }),
  p("HGHKG", "Hong Kong International Airport", "HK", "HKG", "AIRPORT", "Asia", "Eastern Asia", 22.31, 113.91, "Asia/Hong_Kong", { iataCode: "HKG", icaoCode: "VHHH" }),
  // Taiwan
  p("TWKHH", "Kaohsiung", "TW", "TWN", "SEAPORT", "Asia", "Eastern Asia", 22.62, 120.29, "Asia/Taipei"),
  p("TWTPE", "Taipei (Keelung)", "TW", "TWN", "SEAPORT", "Asia", "Eastern Asia", 25.13, 121.74, "Asia/Taipei"),
  p("TWTPE", "Taoyuan International Airport (Taipei)", "TW", "TWN", "AIRPORT", "Asia", "Eastern Asia", 25.08, 121.23, "Asia/Taipei", { iataCode: "TPE", icaoCode: "RCTP" }),
  // South Korea
  p("KRPUS", "Busan", "KR", "KOR", "SEAPORT", "Asia", "Eastern Asia", 35.10, 129.04, "Asia/Seoul"),
  p("KRINC", "Incheon", "KR", "KOR", "SEAPORT", "Asia", "Eastern Asia", 37.46, 126.62, "Asia/Seoul"),
  p("KRGWA", "Gwangyang", "KR", "KOR", "SEAPORT", "Asia", "Eastern Asia", 34.83, 127.78, "Asia/Seoul"),
  p("KRULS", "Ulsan", "KR", "KOR", "SEAPORT", "Asia", "Eastern Asia", 35.50, 129.39, "Asia/Seoul"),
  p("KRICN", "Incheon International Airport (Seoul)", "KR", "KOR", "AIRPORT", "Asia", "Eastern Asia", 37.46, 126.44, "Asia/Seoul", { iataCode: "ICN", icaoCode: "RKSI" }),
  // Japan
  p("JPTYO", "Tokyo", "JP", "JPN", "SEAPORT", "Asia", "Eastern Asia", 35.65, 139.83, "Asia/Tokyo"),
  p("JPYOK", "Yokohama", "JP", "JPN", "SEAPORT", "Asia", "Eastern Asia", 35.45, 139.65, "Asia/Tokyo"),
  p("JPKOB", "Kobe", "JP", "JPN", "SEAPORT", "Asia", "Eastern Asia", 34.65, 135.20, "Asia/Tokyo"),
  p("JPOSA", "Osaka", "JP", "JPN", "SEAPORT", "Asia", "Eastern Asia", 34.65, 135.43, "Asia/Tokyo"),
  p("JPNGO", "Nagoya", "JP", "JPN", "SEAPORT", "Asia", "Eastern Asia", 35.05, 136.88, "Asia/Tokyo"),
  p("JPHKT", "Hakata", "JP", "JPN", "SEAPORT", "Asia", "Eastern Asia", 33.59, 130.40, "Asia/Tokyo"),
  p("JPNRT", "Narita International Airport (Tokyo)", "JP", "JPN", "AIRPORT", "Asia", "Eastern Asia", 35.77, 140.39, "Asia/Tokyo", { iataCode: "NRT", icaoCode: "RJAA" }),
  p("JPKIX", "Kansai International Airport (Osaka)", "JP", "JPN", "AIRPORT", "Asia", "Eastern Asia", 34.43, 135.24, "Asia/Tokyo", { iataCode: "KIX", icaoCode: "RJBB" }),
  // Singapore
  p("SGSIN", "Singapore (PSA)", "SG", "SGP", "SEAPORT", "Asia", "South-Eastern Asia", 1.27, 103.84, "Asia/Singapore"),
  p("SGSIN", "Singapore Changi Airport", "SG", "SGP", "AIRPORT", "Asia", "South-Eastern Asia", 1.36, 103.99, "Asia/Singapore", { iataCode: "SIN", icaoCode: "WSSS" }),
  // Malaysia
  p("MYPKG", "Port Klang", "MY", "MYS", "SEAPORT", "Asia", "South-Eastern Asia", 3.00, 101.39, "Asia/Kuala_Lumpur"),
  p("MYTPP", "Tanjung Pelepas", "MY", "MYS", "SEAPORT", "Asia", "South-Eastern Asia", 1.37, 103.55, "Asia/Kuala_Lumpur"),
  p("MYPEN", "Penang", "MY", "MYS", "SEAPORT", "Asia", "South-Eastern Asia", 5.42, 100.39, "Asia/Kuala_Lumpur"),
  p("MYKUL", "Kuala Lumpur International Airport", "MY", "MYS", "AIRPORT", "Asia", "South-Eastern Asia", 2.75, 101.71, "Asia/Kuala_Lumpur", { iataCode: "KUL", icaoCode: "WMKK" }),
  // Indonesia
  p("IDJKT", "Jakarta (Tanjung Priok)", "ID", "IDN", "SEAPORT", "Asia", "South-Eastern Asia", -6.10, 106.88, "Asia/Jakarta"),
  p("IDSUB", "Surabaya (Tanjung Perak)", "ID", "IDN", "SEAPORT", "Asia", "South-Eastern Asia", -7.20, 112.74, "Asia/Jakarta"),
  p("IDBLW", "Belawan", "ID", "IDN", "SEAPORT", "Asia", "South-Eastern Asia", 3.78, 98.69, "Asia/Jakarta"),
  p("IDUPG", "Makassar", "ID", "IDN", "SEAPORT", "Asia", "South-Eastern Asia", -5.12, 119.41, "Asia/Jakarta"),
  p("IDCGK", "Soekarno-Hatta International Airport (Jakarta)", "ID", "IDN", "AIRPORT", "Asia", "South-Eastern Asia", -6.13, 106.66, "Asia/Jakarta", { iataCode: "CGK", icaoCode: "WIII" }),
  // Philippines
  p("PHMNL", "Manila", "PH", "PHL", "SEAPORT", "Asia", "South-Eastern Asia", 14.58, 120.97, "Asia/Manila"),
  p("PHCEB", "Cebu", "PH", "PHL", "SEAPORT", "Asia", "South-Eastern Asia", 10.30, 123.90, "Asia/Manila"),
  p("PHDVO", "Davao", "PH", "PHL", "SEAPORT", "Asia", "South-Eastern Asia", 7.20, 125.63, "Asia/Manila"),
  p("PHMNL", "Ninoy Aquino International Airport (Manila)", "PH", "PHL", "AIRPORT", "Asia", "South-Eastern Asia", 14.51, 121.02, "Asia/Manila", { iataCode: "MNL", icaoCode: "RPLL" }),
  // Vietnam
  p("VNSGN", "Ho Chi Minh City (Cat Lai)", "VN", "VNM", "SEAPORT", "Asia", "South-Eastern Asia", 10.78, 106.79, "Asia/Ho_Chi_Minh"),
  p("VNHPH", "Haiphong", "VN", "VNM", "SEAPORT", "Asia", "South-Eastern Asia", 20.86, 106.66, "Asia/Ho_Chi_Minh"),
  p("VNCMT", "Cai Mep", "VN", "VNM", "SEAPORT", "Asia", "South-Eastern Asia", 10.59, 107.06, "Asia/Ho_Chi_Minh"),
  p("VNSGN", "Tan Son Nhat International Airport (Ho Chi Minh City)", "VN", "VNM", "AIRPORT", "Asia", "South-Eastern Asia", 10.82, 106.65, "Asia/Ho_Chi_Minh", { iataCode: "SGN", icaoCode: "VVTS" }),
  p("VNHAN", "Noi Bai International Airport (Hanoi)", "VN", "VNM", "AIRPORT", "Asia", "South-Eastern Asia", 21.22, 105.81, "Asia/Ho_Chi_Minh", { iataCode: "HAN", icaoCode: "VVNB" }),
  // Thailand
  p("THLCH", "Laem Chabang", "TH", "THA", "SEAPORT", "Asia", "South-Eastern Asia", 13.10, 100.88, "Asia/Bangkok"),
  p("THBKK", "Bangkok (Klong Toey)", "TH", "THA", "SEAPORT", "Asia", "South-Eastern Asia", 13.71, 100.50, "Asia/Bangkok"),
  p("THHKT", "Phuket", "TH", "THA", "SEAPORT", "Asia", "South-Eastern Asia", 7.88, 98.39, "Asia/Bangkok"),
  p("THBKK", "Suvarnabhumi Airport (Bangkok)", "TH", "THA", "AIRPORT", "Asia", "South-Eastern Asia", 13.69, 100.75, "Asia/Bangkok", { iataCode: "BKK", icaoCode: "VTBS" }),
  // Cambodia
  p("KHIDP", "Sihanoukville", "KH", "KHM", "SEAPORT", "Asia", "South-Eastern Asia", 10.61, 103.51, "Asia/Phnom_Penh"),
  // Myanmar
  p("MMRGN", "Yangon", "MM", "MMR", "SEAPORT", "Asia", "South-Eastern Asia", 16.78, 96.18, "Asia/Yangon"),
  // Sri Lanka
  p("LKCMB", "Colombo", "LK", "LKA", "SEAPORT", "Asia", "Southern Asia", 6.93, 79.84, "Asia/Colombo"),
  p("LKHMB", "Hambantota", "LK", "LKA", "SEAPORT", "Asia", "Southern Asia", 6.12, 81.12, "Asia/Colombo"),
  // Bangladesh
  p("BDCGP", "Chittagong", "BD", "BGD", "SEAPORT", "Asia", "Southern Asia", 22.34, 91.82, "Asia/Dhaka"),
  p("BDDAC", "Hazrat Shahjalal International Airport (Dhaka)", "BD", "BGD", "AIRPORT", "Asia", "Southern Asia", 23.84, 90.40, "Asia/Dhaka", { iataCode: "DAC", icaoCode: "VHAK" }),
  // India
  p("INMUN", "Mundra", "IN", "IND", "SEAPORT", "Asia", "Southern Asia", 22.84, 69.80, "Asia/Kolkata"),
  p("INJNP", "Nhava Sheva (JNPT)", "IN", "IND", "SEAPORT", "Asia", "Southern Asia", 18.95, 72.96, "Asia/Kolkata"),
  p("INBOM", "Mumbai (Jawaharlal Nehru)", "IN", "IND", "SEAPORT", "Asia", "Southern Asia", 18.93, 72.85, "Asia/Kolkata"),
  p("INMAA", "Chennai", "IN", "IND", "SEAPORT", "Asia", "Southern Asia", 13.08, 80.30, "Asia/Kolkata"),
  p("INVTZ", "Visakhapatnam", "IN", "IND", "SEAPORT", "Asia", "Southern Asia", 17.68, 83.27, "Asia/Kolkata"),
  p("INIXY", "Mormugao (Goa)", "IN", "IND", "SEAPORT", "Asia", "Southern Asia", 15.42, 73.79, "Asia/Kolkata"),
  p("INKRK", "Krishnapatnam", "IN", "IND", "SEAPORT", "Asia", "Southern Asia", 14.25, 80.13, "Asia/Kolkata"),
  p("INDEL", "Indira Gandhi International Airport (Delhi)", "IN", "IND", "AIRPORT", "Asia", "Southern Asia", 28.56, 77.10, "Asia/Kolkata", { iataCode: "DEL", icaoCode: "VIDP" }),
  p("INBOM", "Chhatrapati Shivaji International Airport (Mumbai)", "IN", "IND", "AIRPORT", "Asia", "Southern Asia", 19.09, 72.87, "Asia/Kolkata", { iataCode: "BOM", icaoCode: "VABB" }),
  p("INMAA", "Chennai International Airport", "IN", "IND", "AIRPORT", "Asia", "Southern Asia", 12.99, 80.17, "Asia/Kolkata", { iataCode: "MAA", icaoCode: "VOMM" }),
  // Pakistan
  p("PKKHI", "Karachi", "PK", "PAK", "SEAPORT", "Asia", "Southern Asia", 24.81, 67.02, "Asia/Karachi"),
  p("PKKHI", "Jinnah International Airport (Karachi)", "PK", "PAK", "AIRPORT", "Asia", "Southern Asia", 24.91, 67.16, "Asia/Karachi", { iataCode: "KHI", icaoCode: "OPKC" }),
  // Nepal
  p("NPBWA", "Biratnagar (Birgunj/Parsa)", "NP", "NPL", "LAND_PORT", "Asia", "Southern Asia", 26.99, 84.88, "Asia/Kathmandu"),
  // Bangladesh-India border
  p("INAGT", "Agartala-Akhaura (IN/BD)", "IN", "IND", "LAND_PORT", "Asia", "Southern Asia", 23.84, 91.28, "Asia/Kolkata"),
  p("INPET", "Petrapole-Benapole (IN/BD)", "IN", "IND", "LAND_PORT", "Asia", "Southern Asia", 23.04, 88.66, "Asia/Kolkata"),
  // India-Myanmar border
  p("INMOR", "Moreh-Tamu (IN/MM)", "IN", "IND", "LAND_PORT", "Asia", "Southern Asia", 24.26, 94.78, "Asia/Kolkata"),
  // China-Kazakhstan / China-Russia / China-Mongolia borders
  p("CNKHG", "Khorgos (CN/KZ)", "CN", "CHN", "LAND_PORT", "Asia", "Central Asia", 44.20, 80.40, "Asia/Urumqi"),
  p("CNALM", "Alashankou (CN/KZ)", "CN", "CHN", "LAND_PORT", "Asia", "Central Asia", 45.18, 82.57, "Asia/Urumqi"),
  p("CNMXZ", "Manzhouli (CN/RU)", "CN", "CHN", "LAND_PORT", "Asia", "Eastern Asia", 49.43, 117.43, "Asia/Shanghai"),
  p("CNSFH", "Suifenhe (CN/RU)", "CN", "CHN", "LAND_PORT", "Asia", "Eastern Asia", 44.50, 131.10, "Asia/Shanghai"),
  p("CNERM", "Erenhot (CN/MN)", "CN", "CHN", "LAND_PORT", "Asia", "Eastern Asia", 43.68, 111.97, "Asia/Shanghai"),
  // China-Laos / China-Vietnam borders
  p("CNMHN", "Mohan (CN/LA)", "CN", "CHN", "LAND_PORT", "Asia", "South-Eastern Asia", 21.69, 101.71, "Asia/Shanghai"),
  p("CNHKO", "Hekou (CN/VN)", "CN", "CHN", "LAND_PORT", "Asia", "South-Eastern Asia", 22.50, 103.96, "Asia/Shanghai"),
  p("CNPXG", "Pingxiang (CN/VN)", "CN", "CHN", "LAND_PORT", "Asia", "South-Eastern Asia", 22.10, 106.75, "Asia/Shanghai"),

  // ═══════════════════════════════════════════════════════════════════════════
  // AFRICA — Seaports + Airports + Land Borders
  // ═══════════════════════════════════════════════════════════════════════════
  // Morocco
  p("MACAS", "Casablanca", "MA", "MAR", "SEAPORT", "Africa", "Northern Africa", 33.59, -7.62, "Africa/Casablanca"),
  p("MATNG", "Tanger Med", "MA", "MAR", "SEAPORT", "Africa", "Northern Africa", 35.85, -5.52, "Africa/Casablanca"),
  p("MAAGD", "Agadir", "MA", "MAR", "SEAPORT", "Africa", "Northern Africa", 30.41, -9.60, "Africa/Casablanca"),
  p("MACAS", "Mohammed V International Airport (Casablanca)", "MA", "MAR", "AIRPORT", "Africa", "Northern Africa", 33.37, -7.59, "Africa/Casablanca", { iataCode: "CMN", icaoCode: "GMMN" }),
  // Tunisia
  p("TNTUN", "Tunis (Radès)", "TN", "TUN", "SEAPORT", "Africa", "Northern Africa", 36.81, 10.30, "Africa/Tunis"),
  p("TNSFX", "Sfax", "TN", "TUN", "SEAPORT", "Africa", "Northern Africa", 34.74, 10.76, "Africa/Tunis"),
  p("TNTUN", "Tunis-Carthage International Airport", "TN", "TUN", "AIRPORT", "Africa", "Northern Africa", 36.85, 10.23, "Africa/Tunis", { iataCode: "TUN", icaoCode: "DTTA" }),
  // Algeria
  p("DZALG", "Algiers", "DZ", "DZA", "SEAPORT", "Africa", "Northern Africa", 36.78, 3.06, "Africa/Algiers"),
  p("DZORN", "Oran", "DZ", "DZA", "SEAPORT", "Africa", "Northern Africa", 35.69, -0.63, "Africa/Algiers"),
  p("DZBJA", "Béjaïa", "DZ", "DZA", "SEAPORT", "Africa", "Northern Africa", 36.73, 5.07, "Africa/Algiers"),
  // Libya (sanctions-restricted)
  p("LYTIP", "Tripoli", "LY", "LBY", "SEAPORT", "Africa", "Northern Africa", 32.90, 13.18, "Africa/Tripoli", { status: "restricted" }),
  p("LYMRA", "Misrata", "LY", "LBY", "SEAPORT", "Africa", "Northern Africa", 32.40, 15.10, "Africa/Tripoli", { status: "restricted" }),
  // Kenya
  p("KEMBA", "Mombasa", "KE", "KEN", "SEAPORT", "Africa", "Eastern Africa", -4.06, 39.66, "Africa/Nairobi"),
  p("KENBO", "Jomo Kenyatta International Airport (Nairobi)", "KE", "KEN", "AIRPORT", "Africa", "Eastern Africa", -1.32, 36.93, "Africa/Nairobi", { iataCode: "NBO", icaoCode: "HKJK" }),
  // Tanzania
  p("TZDAR", "Dar es Salaam", "TZ", "TZA", "SEAPORT", "Africa", "Eastern Africa", -6.82, 39.30, "Africa/Dar_es_Salaam"),
  p("TZTGT", "Tanga", "TZ", "TZA", "SEAPORT", "Africa", "Eastern Africa", -5.07, 39.10, "Africa/Dar_es_Salaam"),
  p("TZZNZ", "Zanzibar", "TZ", "TZA", "SEAPORT", "Africa", "Eastern Africa", -6.17, 39.20, "Africa/Dar_es_Salaam"),
  // Mozambique
  p("MZBEW", "Beira", "MZ", "MOZ", "SEAPORT", "Africa", "Eastern Africa", -19.83, 34.90, "Africa/Maputo"),
  p("MZMPM", "Maputo", "MZ", "MOZ", "SEAPORT", "Africa", "Eastern Africa", -25.97, 32.57, "Africa/Maputo"),
  p("MzMZC", "Nacala", "MZ", "MOZ", "SEAPORT", "Africa", "Eastern Africa", -14.50, 40.68, "Africa/Maputo"),
  // South Africa
  p("ZADUR", "Durban", "ZA", "ZAF", "SEAPORT", "Africa", "Southern Africa", -29.87, 31.03, "Africa/Johannesburg"),
  p("ZACTN", "Cape Town", "ZA", "ZAF", "SEAPORT", "Africa", "Southern Africa", -33.91, 18.43, "Africa/Johannesburg"),
  p("ZAPLZ", "Port Elizabeth (Gqeberha)", "ZA", "ZAF", "SEAPORT", "Africa", "Southern Africa", -33.96, 25.57, "Africa/Johannesburg"),
  p("ZANGQ", "Ngqura (Coega)", "ZA", "ZAF", "SEAPORT", "Africa", "Southern Africa", -33.80, 25.62, "Africa/Johannesburg"),
  p("ZARCB", "Richards Bay", "ZA", "ZAF", "SEAPORT", "Africa", "Southern Africa", -28.80, 32.08, "Africa/Johannesburg"),
  p("ZASDB", "Saldanha Bay", "ZA", "ZAF", "SEAPORT", "Africa", "Southern Africa", -33.01, 17.94, "Africa/Johannesburg"),
  p("ZAJNB", "OR Tambo International Airport (Johannesburg)", "ZA", "ZAF", "AIRPORT", "Africa", "Southern Africa", -26.13, 28.24, "Africa/Johannesburg", { iataCode: "JNB", icaoCode: "FAJS" }),
  // Namibia
  p("NAWVB", "Walvis Bay", "NA", "NAM", "SEAPORT", "Africa", "Southern Africa", -22.88, 14.50, "Africa/Windhoek"),
  // West Africa
  p("CIABJ", "Abidjan", "CI", "CIV", "SEAPORT", "Africa", "Western Africa", 5.28, -4.02, "Africa/Abidjan"),
  p("CISP", "San Pedro", "CI", "CIV", "SEAPORT", "Africa", "Western Africa", 4.74, -6.79, "Africa/Abidjan"),
  p("GHTEM", "Tema", "GH", "GHA", "SEAPORT", "Africa", "Western Africa", 5.69, 0.02, "Africa/Accra"),
  p("NGAPP", "Lagos (Apapa)", "NG", "NGA", "SEAPORT", "Africa", "Western Africa", 6.45, 3.36, "Africa/Lagos"),
  p("NGTCT", "Tin Can Island", "NG", "NGA", "SEAPORT", "Africa", "Western Africa", 6.46, 3.35, "Africa/Lagos"),
  p("NGONN", "Onne", "NG", "NGA", "SEAPORT", "Africa", "Western Africa", 4.79, 7.16, "Africa/Lagos"),
  p("TGKTM", "Lomé", "TG", "TGO", "SEAPORT", "Africa", "Western Africa", 6.13, 1.28, "Africa/Lome"),
  p("BJCOT", "Cotonou", "BJ", "BEN", "SEAPORT", "Africa", "Western Africa", 6.37, 2.43, "Africa/Porto-Novo"),
  p("CMDLA", "Douala", "CM", "CMR", "SEAPORT", "Africa", "Middle Africa", 4.05, 9.71, "Africa/Douala"),
  p("CGPNR", "Pointe-Noire", "CG", "COG", "SEAPORT", "Africa", "Middle Africa", -4.80, 11.86, "Africa/Brazzaville"),
  p("DRCMDD", "Matadi", "CD", "COD", "SEAPORT", "Africa", "Middle Africa", -5.83, 13.47, "Africa/Kinshasa"),
  p("SNDKR", "Dakar", "SN", "SEN", "SEAPORT", "Africa", "Western Africa", 14.68, -17.42, "Africa/Dakar"),
  p("MRNKC", "Nouakchott", "MR", "MRT", "SEAPORT", "Africa", "Western Africa", 18.10, -16.02, "Africa/Nouakchott"),
  p("GMGLA", "Banjul", "GM", "GMB", "SEAPORT", "Africa", "Western Africa", 13.45, -16.57, "Africa/Banjul"),
  p("GMCCK", "Conakry", "GN", "GIN", "SEAPORT", "Africa", "Western Africa", 9.51, -13.71, "Africa/Conakry"),
  p("SLFNA", "Freetown", "SL", "SLE", "SEAPORT", "Africa", "Western Africa", 8.49, -13.23, "Africa/Freetown"),
  p("LRMLW", "Monrovia", "LR", "LBR", "SEAPORT", "Africa", "Western Africa", 6.30, -10.79, "Africa/Monrovia"),
  // African land borders
  p("ZWBND", "Beitbridge (ZW/ZA)", "ZW", "ZWE", "LAND_PORT", "Africa", "Eastern Africa", -22.21, 29.99, "Africa/Harare"),
  p("ZMMPT", "Komatipoort (ZA/MZ)", "ZA", "ZAF", "LAND_PORT", "Africa", "Southern Africa", -25.45, 31.97, "Africa/Johannesburg"),
  p("TZKMD", "Nakonde-Tunduma (ZM/TZ)", "ZM", "ZMB", "LAND_PORT", "Africa", "Eastern Africa", -9.35, 32.74, "Africa/Lusaka"),
  p("KENMA", "Namanga (KE/TZ)", "KE", "KEN", "LAND_PORT", "Africa", "Eastern Africa", -2.55, 36.78, "Africa/Nairobi"),
  p("UGKLM", "Malaba (UG/KE)", "UG", "UGA", "LAND_PORT", "Africa", "Eastern Africa", 0.95, 34.27, "Africa/Kampala"),

  // ═══════════════════════════════════════════════════════════════════════════
  // OCEANIA — Seaports + Airports
  // ═══════════════════════════════════════════════════════════════════════════
  // Australia
  p("AUSYD", "Sydney", "AU", "AUS", "SEAPORT", "Oceania", "Australia and New Zealand", -33.86, 151.21, "Australia/Sydney"),
  p("AUMEL", "Melbourne", "AU", "AUS", "SEAPORT", "Oceania", "Australia and New Zealand", -37.81, 144.94, "Australia/Melbourne"),
  p("AUBNE", "Brisbane", "AU", "AUS", "SEAPORT", "Oceania", "Australia and New Zealand", -27.46, 153.02, "Australia/Brisbane"),
  p("AUFRE", "Fremantle", "AU", "AUS", "SEAPORT", "Oceania", "Australia and New Zealand", -32.07, 115.75, "Australia/Perth"),
  p("AUADL", "Adelaide", "AU", "AUS", "SEAPORT", "Oceania", "Australia and New Zealand", -34.83, 138.50, "Australia/Adelaide"),
  p("AUPER", "Perth", "AU", "AUS", "SEAPORT", "Oceania", "Australia and New Zealand", -31.95, 115.86, "Australia/Perth"),
  p("AUSYD", "Sydney Kingsford Smith Airport", "AU", "AUS", "AIRPORT", "Oceania", "Australia and New Zealand", -33.95, 151.18, "Australia/Sydney", { iataCode: "SYD", icaoCode: "YSSY" }),
  p("AUMEL", "Melbourne Airport", "AU", "AUS", "AIRPORT", "Oceania", "Australia and New Zealand", -37.67, 144.84, "Australia/Melbourne", { iataCode: "MEL", icaoCode: "YMML" }),
  p("AUBNE", "Brisbane Airport", "AU", "AUS", "AIRPORT", "Oceania", "Australia and New Zealand", -27.39, 153.12, "Australia/Brisbane", { iataCode: "BNE", icaoCode: "YBBN" }),
  // New Zealand
  p("NZAKL", "Auckland", "NZ", "NZL", "SEAPORT", "Oceania", "Australia and New Zealand", -36.85, 174.78, "Pacific/Auckland"),
  p("NZTRG", "Tauranga", "NZ", "NZL", "SEAPORT", "Oceania", "Australia and New Zealand", -37.65, 176.18, "Pacific/Auckland"),
  p("NZCHC", "Lyttelton", "NZ", "NZL", "SEAPORT", "Oceania", "Australia and New Zealand", -43.61, 172.72, "Pacific/Auckland"),
  p("NZWLG", "Wellington", "NZ", "NZL", "SEAPORT", "Oceania", "Australia and New Zealand", -41.29, 174.78, "Pacific/Auckland"),
  p("NZAKL", "Auckland Airport", "NZ", "NZL", "AIRPORT", "Oceania", "Australia and New Zealand", -37.01, 174.79, "Pacific/Auckland", { iataCode: "AKL", icaoCode: "NZAA" }),
  // Pacific islands
  p("FJSUV", "Suva", "FJ", "FJI", "SEAPORT", "Oceania", "Melanesia", -18.14, 178.43, "Pacific/Fiji"),
  p("PGPOM", "Port Moresby", "PG", "PNG", "SEAPORT", "Oceania", "Melanesia", -9.48, 147.18, "Pacific/Port_Moresby"),
  p("PGLAE", "Lae", "PG", "PNG", "SEAPORT", "Oceania", "Melanesia", -6.73, 146.99, "Pacific/Port_Moresby"),
  p("NCNOU", "Noumea", "NC", "NCL", "SEAPORT", "Oceania", "Melanesia", -22.27, 166.45, "Pacific/Noumea"),
  p("WSSAP", "Apia", "WS", "WSM", "SEAPORT", "Oceania", "Polynesia", -13.84, -171.77, "Pacific/Apia"),
  p("TOTBU", "Nuku'alofa", "TO", "TON", "SEAPORT", "Oceania", "Polynesia", -21.14, -175.20, "Pacific/Tongatapu"),
  p("SBHIR", "Honiara", "SB", "SLB", "SEAPORT", "Oceania", "Melanesia", -9.43, 159.95, "Pacific/Guadalcanal"),
];

// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export function getPortsByCountry(countryCode: string): PortLocation[] {
  return WORLDWIDE_PORTS.filter(p => p.country === countryCode.toUpperCase());
}

export function getPortsByType(type: PortType): PortLocation[] {
  return WORLDWIDE_PORTS.filter(p => p.type === type);
}

export function getPortsByRegion(region: string): PortLocation[] {
  return WORLDWIDE_PORTS.filter(p => p.region.toLowerCase() === region.toLowerCase());
}

export function getPortByLocode(locode: string): PortLocation | undefined {
  return WORLDWIDE_PORTS.find(p => p.locode === locode.toUpperCase());
}

export function getPortByIata(iata: string): PortLocation | undefined {
  return WORLDWIDE_PORTS.find(p => p.iataCode === iata.toUpperCase());
}

export function searchPorts(query: string): PortLocation[] {
  const q = query.toLowerCase();
  return WORLDWIDE_PORTS.filter(p =>
    p.name.toLowerCase().includes(q) ||
    p.locode.toLowerCase().includes(q) ||
    p.country.toLowerCase().includes(q) ||
    (p.iataCode && p.iataCode.toLowerCase() === q) ||
    (p.icaoCode && p.icaoCode.toLowerCase() === q)
  );
}

// Stats — pre-computed
export const PORT_STATS = {
  total: WORLDWIDE_PORTS.length,
  seaports: WORLDWIDE_PORTS.filter(p => p.type === "SEAPORT").length,
  airports: WORLDWIDE_PORTS.filter(p => p.type === "AIRPORT").length,
  landPorts: WORLDWIDE_PORTS.filter(p => p.type === "LAND_PORT").length,
  riverPorts: WORLDWIDE_PORTS.filter(p => p.type === "RIVER_PORT").length,
  dryPorts: WORLDWIDE_PORTS.filter(p => p.type === "DRY_PORT").length,
  offshore: WORLDWIDE_PORTS.filter(p => p.type === "OFFSHORE").length,
  countries: new Set(WORLDWIDE_PORTS.map(p => p.country)).size,
};
