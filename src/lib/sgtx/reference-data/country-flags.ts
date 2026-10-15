// @ts-nocheck
// SGTX — Country Flags Database
// All 249 ISO 3166-1 countries + territories with Unicode flag emoji sequences
// + fallback flag-image URLs (flagcdn.com — free CDN for flag SVGs)
// Source: https://en.wikipedia.org/wiki/ISO_3166-1
//         https://flagcdn.com/ (flag images)
// License: Public reference data; flag images CC-BY 4.0 flagcdn.com
//
// Used by:
//   - POL (Port of Loading) and POD (Port of Discharge) fields
//   - Any dashboard / table / form that shows a country / country-code reference
//   - Inline rendering next to port names, customs authorities, bank accounts, etc.
//
// Format notes:
//   - `emoji` is the Unicode regional-indicator pair (works on macOS, iOS, Android,
//     modern Windows 11 + most Linux desktops). Older Windows builds render these
//     as bare A-Z letters, so callers should prefer the `<CountryFlag />` React
//     component which renders the `flagUrl32` PNG by default and falls back to the
//     emoji on image-load error.
//   - `flagUrl*` point at flagcdn.com which serves CC-BY 4.0 flag SVGs/PNGs.
//     PNG sizes follow the `w{width}` convention (16, 32, 48, 64).

export interface CountryFlag {
  alpha2: string;      // ISO 3166-1 alpha-2 — "EG"
  alpha3: string;      // ISO 3166-1 alpha-3 — "EGY"
  numeric: string;     // ISO 3166-1 numeric — "818"
  name: string;        // Official short country name — "Egypt"
  emoji: string;       // Unicode flag emoji — "🇪🇬"
  emojiAlt: string;    // Alternative text for unsupported browsers — "🇪🇬 EG"
  flagUrl16: string;   // flagcdn.com 16x12 PNG URL
  flagUrl32: string;   // flagcdn.com 32x24 PNG URL
  flagUrl48: string;   // flagcdn.com 48x36 PNG URL
  flagUrl64: string;   // flagcdn.com 64x48 PNG URL
  flagUrlSvg: string;  // flagcdn.com SVG URL
  region: string;      // Continent / macro-region (UN M.49)
  subregion: string;   // UN M.49 sub-region
}

// Helper: convert ISO alpha-2 to Unicode regional indicator pair (emoji flag)
// e.g. "EG" → "🇪🇬" (U+1F1EA U+1F1EC)
function alpha2ToEmoji(alpha2: string): string {
  if (!alpha2 || alpha2.length !== 2) return "🏳️";
  const A = 0x1F1E6; // Regional indicator A
  const c1 = alpha2.toUpperCase().charCodeAt(0) - 65; // 0-25
  const c2 = alpha2.toUpperCase().charCodeAt(1) - 65;
  if (c1 < 0 || c1 > 25 || c2 < 0 || c2 > 25) return "🏳️";
  return String.fromCodePoint(A + c1) + String.fromCodePoint(A + c2);
}

// Internal factory — keeps the 249-row data table compact while still
// pre-computing every URL + emoji so consumers can do O(1) lookups.
function makeEntry(alpha2, alpha3, numeric, name, region, subregion): CountryFlag {
  const lower = alpha2.toLowerCase();
  const emoji = alpha2ToEmoji(alpha2);
  return {
    alpha2,
    alpha3,
    numeric,
    name,
    emoji,
    emojiAlt: `${emoji} ${alpha2}`,
    flagUrl16: `https://flagcdn.com/w16/${lower}.png`,
    flagUrl32: `https://flagcdn.com/w32/${lower}.png`,
    flagUrl48: `https://flagcdn.com/w48/${lower}.png`,
    flagUrl64: `https://flagcdn.com/w64/${lower}.png`,
    flagUrlSvg: `https://flagcdn.com/${lower}.svg`,
    region,
    subregion,
  };
}

export const COUNTRY_FLAGS: CountryFlag[] = [
  makeEntry("AD", "AND", "020", "Andorra", "Europe", "Southern Europe"),
  makeEntry("AE", "ARE", "784", "United Arab Emirates", "Asia", "Western Asia"),
  makeEntry("AF", "AFG", "004", "Afghanistan", "Asia", "Southern Asia"),
  makeEntry("AG", "ATG", "028", "Antigua and Barbuda", "Americas", "Caribbean"),
  makeEntry("AI", "AIA", "660", "Anguilla", "Americas", "Caribbean"),
  makeEntry("AL", "ALB", "008", "Albania", "Europe", "Southern Europe"),
  makeEntry("AM", "ARM", "051", "Armenia", "Asia", "Western Asia"),
  makeEntry("AO", "AGO", "024", "Angola", "Africa", "Sub-Saharan Africa"),
  makeEntry("AQ", "ATA", "010", "Antarctica", "Antarctica", "Antarctica"),
  makeEntry("AR", "ARG", "032", "Argentina", "Americas", "South America"),
  makeEntry("AS", "ASM", "016", "American Samoa", "Oceania", "Polynesia"),
  makeEntry("AT", "AUT", "040", "Austria", "Europe", "Western Europe"),
  makeEntry("AU", "AUS", "036", "Australia", "Oceania", "Australia and New Zealand"),
  makeEntry("AW", "ABW", "533", "Aruba", "Americas", "Caribbean"),
  makeEntry("AX", "ALA", "248", "Åland Islands", "Europe", "Northern Europe"),
  makeEntry("AZ", "AZE", "031", "Azerbaijan", "Asia", "Western Asia"),
  makeEntry("BA", "BIH", "070", "Bosnia and Herzegovina", "Europe", "Southern Europe"),
  makeEntry("BB", "BRB", "052", "Barbados", "Americas", "Caribbean"),
  makeEntry("BD", "BGD", "050", "Bangladesh", "Asia", "Southern Asia"),
  makeEntry("BE", "BEL", "056", "Belgium", "Europe", "Western Europe"),
  makeEntry("BF", "BFA", "854", "Burkina Faso", "Africa", "Sub-Saharan Africa"),
  makeEntry("BG", "BGR", "100", "Bulgaria", "Europe", "Eastern Europe"),
  makeEntry("BH", "BHR", "048", "Bahrain", "Asia", "Western Asia"),
  makeEntry("BI", "BDI", "108", "Burundi", "Africa", "Sub-Saharan Africa"),
  makeEntry("BJ", "BEN", "204", "Benin", "Africa", "Sub-Saharan Africa"),
  makeEntry("BL", "BLM", "652", "Saint Barthélemy", "Americas", "Caribbean"),
  makeEntry("BM", "BMU", "060", "Bermuda", "Americas", "Northern America"),
  makeEntry("BN", "BRN", "096", "Brunei Darussalam", "Asia", "South-Eastern Asia"),
  makeEntry("BO", "BOL", "068", "Bolivia (Plurinational State of)", "Americas", "South America"),
  makeEntry("BQ", "BES", "535", "Bonaire, Sint Eustatius and Saba", "Americas", "Caribbean"),
  makeEntry("BR", "BRA", "076", "Brazil", "Americas", "South America"),
  makeEntry("BS", "BHS", "044", "Bahamas", "Americas", "Caribbean"),
  makeEntry("BT", "BTN", "064", "Bhutan", "Asia", "Southern Asia"),
  makeEntry("BV", "BVT", "074", "Bouvet Island", "Africa", "Sub-Saharan Africa"),
  makeEntry("BW", "BWA", "072", "Botswana", "Africa", "Sub-Saharan Africa"),
  makeEntry("BY", "BLR", "112", "Belarus", "Europe", "Eastern Europe"),
  makeEntry("BZ", "BLZ", "084", "Belize", "Americas", "Central America"),
  makeEntry("CA", "CAN", "124", "Canada", "Americas", "Northern America"),
  makeEntry("CC", "CCK", "166", "Cocos (Keeling) Islands", "Oceania", "Australia and New Zealand"),
  makeEntry("CD", "COD", "180", "Congo, Democratic Republic of the", "Africa", "Sub-Saharan Africa"),
  makeEntry("CF", "CAF", "140", "Central African Republic", "Africa", "Sub-Saharan Africa"),
  makeEntry("CG", "COG", "178", "Congo", "Africa", "Sub-Saharan Africa"),
  makeEntry("CH", "CHE", "756", "Switzerland", "Europe", "Western Europe"),
  makeEntry("CI", "CIV", "384", "Côte d'Ivoire", "Africa", "Sub-Saharan Africa"),
  makeEntry("CK", "COK", "184", "Cook Islands", "Oceania", "Polynesia"),
  makeEntry("CL", "CHL", "152", "Chile", "Americas", "South America"),
  makeEntry("CM", "CMR", "120", "Cameroon", "Africa", "Sub-Saharan Africa"),
  makeEntry("CN", "CHN", "156", "China", "Asia", "Eastern Asia"),
  makeEntry("CO", "COL", "170", "Colombia", "Americas", "South America"),
  makeEntry("CR", "CRI", "188", "Costa Rica", "Americas", "Central America"),
  makeEntry("CU", "CUB", "192", "Cuba", "Americas", "Caribbean"),
  makeEntry("CV", "CPV", "132", "Cabo Verde", "Africa", "Sub-Saharan Africa"),
  makeEntry("CW", "CUW", "531", "Curaçao", "Americas", "Caribbean"),
  makeEntry("CX", "CXR", "162", "Christmas Island", "Oceania", "Australia and New Zealand"),
  makeEntry("CY", "CYP", "196", "Cyprus", "Asia", "Western Asia"),
  makeEntry("CZ", "CZE", "203", "Czechia", "Europe", "Eastern Europe"),
  makeEntry("DE", "DEU", "276", "Germany", "Europe", "Western Europe"),
  makeEntry("DJ", "DJI", "262", "Djibouti", "Africa", "Sub-Saharan Africa"),
  makeEntry("DK", "DNK", "208", "Denmark", "Europe", "Northern Europe"),
  makeEntry("DM", "DMA", "212", "Dominica", "Americas", "Caribbean"),
  makeEntry("DO", "DOM", "214", "Dominican Republic", "Americas", "Caribbean"),
  makeEntry("DZ", "DZA", "012", "Algeria", "Africa", "Northern Africa"),
  makeEntry("EC", "ECU", "218", "Ecuador", "Americas", "South America"),
  makeEntry("EE", "EST", "233", "Estonia", "Europe", "Northern Europe"),
  makeEntry("EG", "EGY", "818", "Egypt", "Africa", "Northern Africa"),
  makeEntry("EH", "ESH", "732", "Western Sahara", "Africa", "Northern Africa"),
  makeEntry("ER", "ERI", "232", "Eritrea", "Africa", "Sub-Saharan Africa"),
  makeEntry("ES", "ESP", "724", "Spain", "Europe", "Southern Europe"),
  makeEntry("ET", "ETH", "231", "Ethiopia", "Africa", "Sub-Saharan Africa"),
  makeEntry("FI", "FIN", "246", "Finland", "Europe", "Northern Europe"),
  makeEntry("FJ", "FJI", "242", "Fiji", "Oceania", "Melanesia"),
  makeEntry("FK", "FLK", "238", "Falkland Islands (Malvinas)", "Americas", "South America"),
  makeEntry("FM", "FSM", "583", "Micronesia (Federated States of)", "Oceania", "Micronesia"),
  makeEntry("FO", "FRO", "234", "Faroe Islands", "Europe", "Northern Europe"),
  makeEntry("FR", "FRA", "250", "France", "Europe", "Western Europe"),
  makeEntry("GA", "GAB", "266", "Gabon", "Africa", "Sub-Saharan Africa"),
  makeEntry("GB", "GBR", "826", "United Kingdom", "Europe", "Northern Europe"),
  makeEntry("GD", "GRD", "308", "Grenada", "Americas", "Caribbean"),
  makeEntry("GE", "GEO", "268", "Georgia", "Asia", "Western Asia"),
  makeEntry("GF", "GUF", "254", "French Guiana", "Americas", "South America"),
  makeEntry("GG", "GGY", "831", "Guernsey", "Europe", "Northern Europe"),
  makeEntry("GH", "GHA", "288", "Ghana", "Africa", "Sub-Saharan Africa"),
  makeEntry("GI", "GIB", "292", "Gibraltar", "Europe", "Southern Europe"),
  makeEntry("GL", "GRL", "304", "Greenland", "Americas", "Northern America"),
  makeEntry("GM", "GMB", "270", "Gambia", "Africa", "Sub-Saharan Africa"),
  makeEntry("GN", "GIN", "324", "Guinea", "Africa", "Sub-Saharan Africa"),
  makeEntry("GP", "GLP", "312", "Guadeloupe", "Americas", "Caribbean"),
  makeEntry("GQ", "GNQ", "226", "Equatorial Guinea", "Africa", "Sub-Saharan Africa"),
  makeEntry("GR", "GRC", "300", "Greece", "Europe", "Southern Europe"),
  makeEntry("GS", "SGS", "239", "South Georgia and the South Sandwich Islands", "Americas", "South America"),
  makeEntry("GT", "GTM", "320", "Guatemala", "Americas", "Central America"),
  makeEntry("GU", "GUM", "316", "Guam", "Oceania", "Micronesia"),
  makeEntry("GW", "GNB", "624", "Guinea-Bissau", "Africa", "Sub-Saharan Africa"),
  makeEntry("GY", "GUY", "328", "Guyana", "Americas", "South America"),
  makeEntry("HK", "HKG", "344", "Hong Kong", "Asia", "Eastern Asia"),
  makeEntry("HM", "HMD", "334", "Heard Island and McDonald Islands", "Oceania", "Australia and New Zealand"),
  makeEntry("HN", "HND", "340", "Honduras", "Americas", "Central America"),
  makeEntry("HR", "HRV", "191", "Croatia", "Europe", "Southern Europe"),
  makeEntry("HT", "HTI", "332", "Haiti", "Americas", "Caribbean"),
  makeEntry("HU", "HUN", "348", "Hungary", "Europe", "Eastern Europe"),
  makeEntry("ID", "IDN", "360", "Indonesia", "Asia", "South-Eastern Asia"),
  makeEntry("IE", "IRL", "372", "Ireland", "Europe", "Northern Europe"),
  makeEntry("IL", "ISR", "376", "Israel", "Asia", "Western Asia"),
  makeEntry("IM", "IMN", "833", "Isle of Man", "Europe", "Northern Europe"),
  makeEntry("IN", "IND", "356", "India", "Asia", "Southern Asia"),
  makeEntry("IO", "IOT", "086", "British Indian Ocean Territory", "Africa", "Sub-Saharan Africa"),
  makeEntry("IQ", "IRQ", "368", "Iraq", "Asia", "Western Asia"),
  makeEntry("IR", "IRN", "364", "Iran (Islamic Republic of)", "Asia", "Southern Asia"),
  makeEntry("IS", "ISL", "352", "Iceland", "Europe", "Northern Europe"),
  makeEntry("IT", "ITA", "380", "Italy", "Europe", "Southern Europe"),
  makeEntry("JE", "JEY", "832", "Jersey", "Europe", "Northern Europe"),
  makeEntry("JM", "JAM", "388", "Jamaica", "Americas", "Caribbean"),
  makeEntry("JO", "JOR", "400", "Jordan", "Asia", "Western Asia"),
  makeEntry("JP", "JPN", "392", "Japan", "Asia", "Eastern Asia"),
  makeEntry("KE", "KEN", "404", "Kenya", "Africa", "Sub-Saharan Africa"),
  makeEntry("KG", "KGZ", "417", "Kyrgyzstan", "Asia", "Central Asia"),
  makeEntry("KH", "KHM", "116", "Cambodia", "Asia", "South-Eastern Asia"),
  makeEntry("KI", "KIR", "296", "Kiribati", "Oceania", "Micronesia"),
  makeEntry("KM", "COM", "174", "Comoros", "Africa", "Sub-Saharan Africa"),
  makeEntry("KN", "KNA", "659", "Saint Kitts and Nevis", "Americas", "Caribbean"),
  makeEntry("KP", "PRK", "408", "Korea (Democratic People's Republic of)", "Asia", "Eastern Asia"),
  makeEntry("KR", "KOR", "410", "Korea (Republic of)", "Asia", "Eastern Asia"),
  makeEntry("KW", "KWT", "414", "Kuwait", "Asia", "Western Asia"),
  makeEntry("KY", "CYM", "136", "Cayman Islands", "Americas", "Caribbean"),
  makeEntry("KZ", "KAZ", "398", "Kazakhstan", "Asia", "Central Asia"),
  makeEntry("LA", "LAO", "418", "Lao People's Democratic Republic", "Asia", "South-Eastern Asia"),
  makeEntry("LB", "LBN", "422", "Lebanon", "Asia", "Western Asia"),
  makeEntry("LC", "LCA", "662", "Saint Lucia", "Americas", "Caribbean"),
  makeEntry("LI", "LIE", "438", "Liechtenstein", "Europe", "Western Europe"),
  makeEntry("LK", "LKA", "144", "Sri Lanka", "Asia", "Southern Asia"),
  makeEntry("LR", "LBR", "430", "Liberia", "Africa", "Sub-Saharan Africa"),
  makeEntry("LS", "LSO", "426", "Lesotho", "Africa", "Sub-Saharan Africa"),
  makeEntry("LT", "LTU", "440", "Lithuania", "Europe", "Northern Europe"),
  makeEntry("LU", "LUX", "442", "Luxembourg", "Europe", "Western Europe"),
  makeEntry("LV", "LVA", "428", "Latvia", "Europe", "Northern Europe"),
  makeEntry("LY", "LBY", "434", "Libya", "Africa", "Northern Africa"),
  makeEntry("MA", "MAR", "504", "Morocco", "Africa", "Northern Africa"),
  makeEntry("MC", "MCO", "492", "Monaco", "Europe", "Western Europe"),
  makeEntry("MD", "MDA", "498", "Moldova (Republic of)", "Europe", "Eastern Europe"),
  makeEntry("ME", "MNE", "499", "Montenegro", "Europe", "Southern Europe"),
  makeEntry("MF", "MAF", "663", "Saint Martin (French part)", "Americas", "Caribbean"),
  makeEntry("MG", "MDG", "450", "Madagascar", "Africa", "Sub-Saharan Africa"),
  makeEntry("MH", "MHL", "584", "Marshall Islands", "Oceania", "Micronesia"),
  makeEntry("MK", "MKD", "807", "North Macedonia", "Europe", "Southern Europe"),
  makeEntry("ML", "MLI", "466", "Mali", "Africa", "Sub-Saharan Africa"),
  makeEntry("MM", "MMR", "104", "Myanmar", "Asia", "South-Eastern Asia"),
  makeEntry("MN", "MNG", "496", "Mongolia", "Asia", "Eastern Asia"),
  makeEntry("MO", "MAC", "446", "Macao", "Asia", "Eastern Asia"),
  makeEntry("MP", "MNP", "580", "Northern Mariana Islands", "Oceania", "Micronesia"),
  makeEntry("MQ", "MTQ", "474", "Martinique", "Americas", "Caribbean"),
  makeEntry("MR", "MRT", "478", "Mauritania", "Africa", "Sub-Saharan Africa"),
  makeEntry("MS", "MSR", "500", "Montserrat", "Americas", "Caribbean"),
  makeEntry("MT", "MLT", "470", "Malta", "Europe", "Southern Europe"),
  makeEntry("MU", "MUS", "480", "Mauritius", "Africa", "Sub-Saharan Africa"),
  makeEntry("MV", "MDV", "462", "Maldives", "Asia", "Southern Asia"),
  makeEntry("MW", "MWI", "454", "Malawi", "Africa", "Sub-Saharan Africa"),
  makeEntry("MX", "MEX", "484", "Mexico", "Americas", "Northern America"),
  makeEntry("MY", "MYS", "458", "Malaysia", "Asia", "South-Eastern Asia"),
  makeEntry("MZ", "MOZ", "508", "Mozambique", "Africa", "Sub-Saharan Africa"),
  makeEntry("NA", "NAM", "516", "Namibia", "Africa", "Sub-Saharan Africa"),
  makeEntry("NC", "NCL", "540", "New Caledonia", "Oceania", "Melanesia"),
  makeEntry("NE", "NER", "562", "Niger", "Africa", "Sub-Saharan Africa"),
  makeEntry("NF", "NFK", "574", "Norfolk Island", "Oceania", "Australia and New Zealand"),
  makeEntry("NG", "NGA", "566", "Nigeria", "Africa", "Sub-Saharan Africa"),
  makeEntry("NI", "NIC", "558", "Nicaragua", "Americas", "Central America"),
  makeEntry("NL", "NLD", "528", "Netherlands", "Europe", "Western Europe"),
  makeEntry("NO", "NOR", "578", "Norway", "Europe", "Northern Europe"),
  makeEntry("NP", "NPL", "524", "Nepal", "Asia", "Southern Asia"),
  makeEntry("NR", "NRU", "520", "Nauru", "Oceania", "Micronesia"),
  makeEntry("NU", "NIU", "570", "Niue", "Oceania", "Polynesia"),
  makeEntry("NZ", "NZL", "554", "New Zealand", "Oceania", "Australia and New Zealand"),
  makeEntry("OM", "OMN", "512", "Oman", "Asia", "Western Asia"),
  makeEntry("PA", "PAN", "591", "Panama", "Americas", "Central America"),
  makeEntry("PE", "PER", "604", "Peru", "Americas", "South America"),
  makeEntry("PF", "PYF", "258", "French Polynesia", "Oceania", "Polynesia"),
  makeEntry("PG", "PNG", "598", "Papua New Guinea", "Oceania", "Melanesia"),
  makeEntry("PH", "PHL", "608", "Philippines", "Asia", "South-Eastern Asia"),
  makeEntry("PK", "PAK", "586", "Pakistan", "Asia", "Southern Asia"),
  makeEntry("PL", "POL", "616", "Poland", "Europe", "Eastern Europe"),
  makeEntry("PM", "SPM", "666", "Saint Pierre and Miquelon", "Americas", "Northern America"),
  makeEntry("PN", "PCN", "612", "Pitcairn", "Oceania", "Polynesia"),
  makeEntry("PR", "PRI", "630", "Puerto Rico", "Americas", "Caribbean"),
  makeEntry("PS", "PSE", "275", "Palestine, State of", "Asia", "Western Asia"),
  makeEntry("PT", "PRT", "620", "Portugal", "Europe", "Southern Europe"),
  makeEntry("PW", "PLW", "585", "Palau", "Oceania", "Micronesia"),
  makeEntry("PY", "PRY", "600", "Paraguay", "Americas", "South America"),
  makeEntry("QA", "QAT", "634", "Qatar", "Asia", "Western Asia"),
  makeEntry("RE", "REU", "638", "Réunion", "Africa", "Sub-Saharan Africa"),
  makeEntry("RO", "ROU", "642", "Romania", "Europe", "Eastern Europe"),
  makeEntry("RS", "SRB", "688", "Serbia", "Europe", "Southern Europe"),
  makeEntry("RU", "RUS", "643", "Russian Federation", "Europe", "Eastern Europe"),
  makeEntry("RW", "RWA", "646", "Rwanda", "Africa", "Sub-Saharan Africa"),
  makeEntry("SA", "SAU", "682", "Saudi Arabia", "Asia", "Western Asia"),
  makeEntry("SB", "SLB", "090", "Solomon Islands", "Oceania", "Melanesia"),
  makeEntry("SC", "SYC", "690", "Seychelles", "Africa", "Sub-Saharan Africa"),
  makeEntry("SD", "SDN", "729", "Sudan", "Africa", "Northern Africa"),
  makeEntry("SE", "SWE", "752", "Sweden", "Europe", "Northern Europe"),
  makeEntry("SG", "SGP", "702", "Singapore", "Asia", "South-Eastern Asia"),
  makeEntry("SH", "SHN", "654", "Saint Helena, Ascension and Tristan da Cunha", "Africa", "Sub-Saharan Africa"),
  makeEntry("SI", "SVN", "705", "Slovenia", "Europe", "Southern Europe"),
  makeEntry("SJ", "SJM", "744", "Svalbard and Jan Mayen", "Europe", "Northern Europe"),
  makeEntry("SK", "SVK", "703", "Slovakia", "Europe", "Eastern Europe"),
  makeEntry("SL", "SLE", "694", "Sierra Leone", "Africa", "Sub-Saharan Africa"),
  makeEntry("SM", "SMR", "674", "San Marino", "Europe", "Southern Europe"),
  makeEntry("SN", "SEN", "686", "Senegal", "Africa", "Sub-Saharan Africa"),
  makeEntry("SO", "SOM", "706", "Somalia", "Africa", "Sub-Saharan Africa"),
  makeEntry("SR", "SUR", "740", "Suriname", "Americas", "South America"),
  makeEntry("SS", "SSD", "728", "South Sudan", "Africa", "Sub-Saharan Africa"),
  makeEntry("ST", "STP", "678", "Sao Tome and Principe", "Africa", "Sub-Saharan Africa"),
  makeEntry("SV", "SLV", "222", "El Salvador", "Americas", "Central America"),
  makeEntry("SX", "SXM", "534", "Sint Maarten (Dutch part)", "Americas", "Caribbean"),
  makeEntry("SY", "SYR", "760", "Syrian Arab Republic", "Asia", "Western Asia"),
  makeEntry("SZ", "SWZ", "748", "Eswatini", "Africa", "Sub-Saharan Africa"),
  makeEntry("TC", "TCA", "796", "Turks and Caicos Islands", "Americas", "Caribbean"),
  makeEntry("TD", "TCD", "144", "Chad", "Africa", "Sub-Saharan Africa"),
  makeEntry("TF", "ATF", "260", "French Southern Territories", "Africa", "Sub-Saharan Africa"),
  makeEntry("TG", "TGO", "768", "Togo", "Africa", "Sub-Saharan Africa"),
  makeEntry("TH", "THA", "764", "Thailand", "Asia", "South-Eastern Asia"),
  makeEntry("TJ", "TJK", "762", "Tajikistan", "Asia", "Central Asia"),
  makeEntry("TK", "TKL", "772", "Tokelau", "Oceania", "Polynesia"),
  makeEntry("TL", "TLS", "626", "Timor-Leste", "Asia", "South-Eastern Asia"),
  makeEntry("TM", "TKM", "795", "Turkmenistan", "Asia", "Central Asia"),
  makeEntry("TN", "TUN", "788", "Tunisia", "Africa", "Northern Africa"),
  makeEntry("TO", "TON", "776", "Tonga", "Oceania", "Polynesia"),
  makeEntry("TR", "TUR", "792", "Türkiye", "Asia", "Western Asia"),
  makeEntry("TT", "TTO", "780", "Trinidad and Tobago", "Americas", "Caribbean"),
  makeEntry("TV", "TUV", "798", "Tuvalu", "Oceania", "Polynesia"),
  makeEntry("TW", "TWN", "158", "Taiwan (Province of China)", "Asia", "Eastern Asia"),
  makeEntry("TZ", "TZA", "834", "Tanzania, United Republic of", "Africa", "Sub-Saharan Africa"),
  makeEntry("UA", "UKR", "804", "Ukraine", "Europe", "Eastern Europe"),
  makeEntry("UG", "UGA", "800", "Uganda", "Africa", "Sub-Saharan Africa"),
  makeEntry("UM", "UMI", "581", "United States Minor Outlying Islands", "Americas", "Northern America"),
  makeEntry("US", "USA", "840", "United States of America", "Americas", "Northern America"),
  makeEntry("UY", "URY", "858", "Uruguay", "Americas", "South America"),
  makeEntry("UZ", "UZB", "860", "Uzbekistan", "Asia", "Central Asia"),
  makeEntry("VA", "VAT", "336", "Holy See", "Europe", "Southern Europe"),
  makeEntry("VC", "VCT", "670", "Saint Vincent and the Grenadines", "Americas", "Caribbean"),
  makeEntry("VE", "VEN", "862", "Venezuela (Bolivarian Republic of)", "Americas", "South America"),
  makeEntry("VG", "VGB", "092", "Virgin Islands (British)", "Americas", "Caribbean"),
  makeEntry("VI", "VIR", "850", "Virgin Islands (U.S.)", "Americas", "Caribbean"),
  makeEntry("VN", "VNM", "704", "Viet Nam", "Asia", "South-Eastern Asia"),
  makeEntry("VU", "VUT", "548", "Vanuatu", "Oceania", "Melanesia"),
  makeEntry("WF", "WLF", "876", "Wallis and Futuna", "Oceania", "Polynesia"),
  makeEntry("WS", "WSM", "882", "Samoa", "Oceania", "Polynesia"),
  makeEntry("YE", "YEM", "887", "Yemen", "Asia", "Western Asia"),
  makeEntry("YT", "MYT", "175", "Mayotte", "Africa", "Sub-Saharan Africa"),
  makeEntry("ZA", "ZAF", "710", "South Africa", "Africa", "Sub-Saharan Africa"),
  makeEntry("ZM", "ZMB", "894", "Zambia", "Africa", "Sub-Saharan Africa"),
  makeEntry("ZW", "ZWE", "716", "Zimbabwe", "Africa", "Sub-Saharan Africa"),
];

// ---------------------------------------------------------------------------
// Lookup helpers — O(1) maps built once on module load.
// ---------------------------------------------------------------------------

const BY_ALPHA2: Record<string, CountryFlag> = (() => {
  const m: Record<string, CountryFlag> = {};
  for (const c of COUNTRY_FLAGS) m[c.alpha2] = c;
  return m;
})();

const BY_ALPHA3: Record<string, CountryFlag> = (() => {
  const m: Record<string, CountryFlag> = {};
  for (const c of COUNTRY_FLAGS) m[c.alpha3] = c;
  return m;
})();

const BY_NUMERIC: Record<string, CountryFlag> = (() => {
  const m: Record<string, CountryFlag> = {};
  for (const c of COUNTRY_FLAGS) m[c.numeric] = c;
  return m;
})();

/** Resolve a flag entry by ISO 3166-1 alpha-2 code (case-insensitive). */
export function getFlagByAlpha2(alpha2: string): CountryFlag | undefined {
  if (!alpha2) return undefined;
  return BY_ALPHA2[alpha2.toUpperCase()];
}

/** Resolve a flag entry by ISO 3166-1 alpha-3 code (case-insensitive). */
export function getFlagByAlpha3(alpha3: string): CountryFlag | undefined {
  if (!alpha3) return undefined;
  return BY_ALPHA3[alpha3.toUpperCase()];
}

/** Resolve a flag entry by ISO 3166-1 numeric code (e.g. "818" for Egypt). */
export function getFlagByNumeric(numeric: string): CountryFlag | undefined {
  if (!numeric) return undefined;
  // Normalise leading zeros ("18" → "018" → match "018"); ISO codes are 3-digit
  const padded = numeric.padStart(3, "0");
  return BY_NUMERIC[padded] ?? BY_NUMERIC[numeric];
}

/** Shortcut — return just the emoji for an alpha-2 code (or 🏳️ on miss). */
export function getFlagEmoji(alpha2: string): string {
  const f = getFlagByAlpha2(alpha2);
  return f ? f.emoji : alpha2ToEmoji(alpha2);
}

/** Shortcut — return a flagcdn.com URL for an alpha-2 code at the requested size. */
export function getFlagUrl(
  alpha2: string,
  size: 16 | 32 | 48 | 64 | "svg" = 32,
): string {
  const f = getFlagByAlpha2(alpha2);
  if (f) {
    if (size === "svg") return f.flagUrlSvg;
    if (size === 16) return f.flagUrl16;
    if (size === 48) return f.flagUrl48;
    if (size === 64) return f.flagUrl64;
    return f.flagUrl32;
  }
  // Fallback to computing URL on the fly for codes we may not have in the
  // master list (e.g. custom / user-supplied territories).
  const lower = (alpha2 || "").toLowerCase();
  if (lower.length !== 2) return "";
  if (size === "svg") return `https://flagcdn.com/${lower}.svg`;
  return `https://flagcdn.com/w${size}/${lower}.png`;
}
