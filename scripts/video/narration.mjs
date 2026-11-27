// ═══════════════════════════════════════════════════════════════════════════════
// SGTX EXPLAINER VIDEO — NARRATION + ON-SCREEN COPY (single source of truth)
// Two language versions: EN (en-US) + AR (Egyptian dialect VO, MSA-flavoured
// on-screen titles). All facts sourced from the home landing page
// (src/app/_components/pro/*) and prisma/schema.prisma — nothing invented.
// ═══════════════════════════════════════════════════════════════════════════════

export const VOICES = {
  en: { voice: "en-US-AndrewMultilingualNeural", rate: "+0%" }, // warm, confident — institutional tone
  ar: { voice: "ar-EG-SalmaNeural",              rate: "+6%" }, // authentic Egyptian Arabic voice
};

export const SCENES = [
  // ── S1 · COLD OPEN (dark sovereign) ─────────────────────────────────────────
  {
    id: "s1-cold-open",
    theme: "dark",
    padAfter: 1.0,
    vo: {
      en: "Twenty-four billion dollars in fresh produce crosses borders every year — on systems never built to trust each other. This is SGTX: sovereign, governed trade execution infrastructure.",
      ar: "كل سنة، أربعة وعشرين مليار دولار محاصيل طازجة بتعدي الحدود على أنظمة عمرها ما اتبنت تثق في بعضها. دي SGTX.",
    },
    onScreen: {
      eyebrow: { en: "Sovereign settlement infrastructure", ar: "بنية تحتية سيادية للتسوية" },
      wordmark: "SGTX",
      lines: {
        en: ["Trade without counterparties.", "Settle without custody.", "Govern without doubt."],
        ar: ["تِجارة من غير أطراف مجهولة.", "تسوية من غير حجز.", "حُكم من غير شك."],
      },
    },
  },

  // ── S2 · THE PROBLEM (light) ────────────────────────────────────────────────
  {
    id: "s2-problem",
    theme: "light",
    padAfter: 0.7,
    vo: {
      en: "Four structural failures hold trade back. Custodial risk: your capital trapped in third-party escrow. Opaque matching: your intent leaks to the world. Jurisdictional chaos: hundreds of regimes, reconciled by hand. And records that never line up — shipped, paid, cleared, never reconciled.",
      ar: "أربع مشاكل بتحكم التجارة: رأس المال محبوس عند طرف تالت، نيتك التجارية بتتسرب للسوق، مئات الأنظمة القانونية بتتطابق بإيد البني آدمين، وأرقام عمرها ما تتطابق: شحن، دفع، تخليص.",
    },
    onScreen: {
      index: "01",
      eyebrow: { en: "Why SGTX exists", ar: "لماذا SGTX" },
      title: { en: "Global trade is fragmented.", ar: "التجارة العالمية مبعثرة." },
      pains: [
        { icon: "lock",    t: { en: "Custodial risk",      ar: "المخاطرة الاحتياطية" },  d: { en: "Funds held by third-party escrow.",            ar: "أموال محتجزة لدى طرف ثالث." } },
        { icon: "eye",     t: { en: "Opaque matching",     ar: "مطابقة معتمة" },         d: { en: "Your trade intent leaks to the world.",        ar: "نواياك التجارية تتسرب للجميع." } },
        { icon: "globe",   t: { en: "Jurisdictional chaos", ar: "فوضى الاختصاصات" },     d: { en: "200+ regimes, reconciled by hand.",            ar: "أكثر من ٢٠٠ نظام قانوني تُطابق يدوياً." } },
        { icon: "activity",t: { en: "Reconciliation gaps", ar: "فجوات المطابقة" },       d: { en: "Shipped, paid, cleared — never reconciled.",   ar: "شحن، دفع، تخليص — لا شيء يتطابق." } },
      ],
    },
  },

  // ── S3 · THE ANSWER (light, converge) ───────────────────────────────────────
  {
    id: "s3-answer",
    theme: "light",
    padAfter: 0.7,
    vo: {
      en: "SGTX makes trade converge. Zero funds held — settlement runs bank to bank. Seven constitutional gates and thirty-eight immutable points govern every step. Thirty-five jurisdictions — and the strictest rule always wins. And one USTN ties every event, document, and payment together.",
      ar: "SGTX بتخلي التجارة تتقابل. صفر أموال محتجزة — التسوية بنك لبنيك. سبع بوابات دستورية وثمانية وتلاتين مادة بتحكم كل خطوة. خمس وتلاتين دولة — والأشدد هو اللي بيسود. ورقم واحد USTN بيربط كل حاجة.",
    },
    onScreen: {
      index: "01",
      eyebrow: { en: "The SGTX advantage", ar: "ميزة SGTX" },
      title: { en: "SGTX makes it converge.", ar: "SGTX بتوحّدها." },
      cards: [
        { icon: "lock",    t: { en: "Non-custodial by structure", ar: "غير احتجازي بالتصميم" }, d: { en: "Direct bank-to-bank ISO 20022 settlement.", ar: "تسوية ISO 20022 بنك إلى بنك." }, stat: "0",  statLabel: { en: "Funds in custody",    ar: "أموال في الحجز" } },
        { icon: "shield",  t: { en: "Governor-governed",          ar: "محكوم بالمحكم" },        d: { en: "OPA + WasmEdge enforced gates.",             ar: "بوابات مفروضة عبر OPA وWasmEdge." }, stat: "38", statLabel: { en: "Constitutional points", ar: "مادة دستورية" } },
        { icon: "globe",   t: { en: "Jurisdiction-aware",         ar: "واعٍ بالاختصاصات" },     d: { en: "The strictest rule always wins.",            ar: "الأشدد قانوناً هو السائد." }, stat: "35", statLabel: { en: "Jurisdictions",        ar: "دولة اختصاص" } },
        { icon: "database",t: { en: "USTN canonical tracking",    ar: "تتبع USTN الكنوني" },    d: { en: "One ID for events, docs and payments.",      ar: "معرّف واحد للأحداث والمستندات والمدفوعات." }, stat: "1",  statLabel: { en: "Canonical namespace",  ar: "مساحة أسماء واحدة" } },
      ],
    },
  },

  // ── S4 · HOW IT WORKS (light) ───────────────────────────────────────────────
  {
    id: "s4-how",
    theme: "light",
    padAfter: 0.7,
    vo: {
      en: "From intent to settlement: three governed transitions. Sign with qualified e-signature — the Governor locks the contract. The USTN is minted, and twelve portals orchestrate the flow across five freight modes. ISO 20022 instructions go direct to your bank — with SWIFT gpi tracking and over ninety-five percent auto-reconciliation. Zero custody.",
      ar: "من النية للتسوية، تلات انتقالات محكومة. توقيع إلكتروني مؤهل والمحكم يقفل العقد. الـ USTN بيتولد واتناشر بوابة توجّه الشغل. أوامر ISO 20022 بتروح بنكك على طول مع تتبع SWIFT gpi. صفر حجز.",
    },
    onScreen: {
      index: "02",
      eyebrow: { en: "How it works", ar: "كيف تعمل المنصة" },
      title: { en: "From intent to settlement.", ar: "من النية إلى التسوية." },
      sub:  { en: "Three governed transitions.", ar: "ثلاثة انتقالات محكومة." },
      steps: [
        { num: "01", gate: "G1", t: { en: "Trade intent",       ar: "نية التبادل" },   d: { en: "QES-signed contract, locked by the Governor.", ar: "عقد بتوقيع إلكتروني مؤهل، يقفله المحكم." }, detail: { en: "Request UUID → Contract ID",       ar: "طلب → عقد" } },
        { num: "02", gate: "G2", t: { en: "Governed execution", ar: "تنفيذ محكوم" },   d: { en: "12 portals orchestrate the flow.",            ar: "12 بوابة توجّه المسار." }, detail: { en: "USTN minted at contract lock",     ar: "USTN يُولد عند قفل العقد" } },
        { num: "03", gate: "G7", t: { en: "Bank settlement",    ar: "تسوية بنكية" },   d: { en: "ISO 20022 pain.001 direct to your bank.",     ar: "أوامر ISO 20022 لبنكك مباشرة." }, detail: { en: "≥ 95% auto-reconciliation",        ar: "تسوية آلية ≥ 95٪" } },
      ],
    },
  },

  // ── S5 · 12 PORTALS (light) ─────────────────────────────────────────────────
  {
    id: "s5-portals",
    theme: "light",
    padAfter: 0.7,
    vo: {
      en: "Twelve purpose-built portals — one platform. Buyer and seller. Logistics provider and shipping line. Laboratory and QC inspection. Customs broker. Bank and private financier. Government, admin, and marketplace partners. Every actor gets a portal built for exactly one job.",
      ar: "اتناشر بوابة كل واحدة لوظيفة واحدة: المشتري والبائع، اللوجستيات والشحن، المعمل والفحص، المخلص الجمركي، البنك والممول، الحكومة والإدارة وشركاء السوق.",
    },
    onScreen: {
      index: "03",
      eyebrow: { en: "The platform", ar: "المنصة" },
      title: { en: "Twelve portals. One platform.", ar: "اثنا عشر بوابة. منصة واحدة." },
      legend: [
        { label: { en: "Trade",        ar: "تجارة" },   color: "#059669" },
        { label: { en: "Logistics",    ar: "لوجستيات" }, color: "#0284c7" },
        { label: { en: "Verification", ar: "تحقق" },    color: "#7c3aed" },
        { label: { en: "Finance",      ar: "تمويل" },   color: "#d97706" },
        { label: { en: "Governance",   ar: "حوكمة" },   color: "#44403c" },
      ],
      portals: [
        { code: "TRD · BUY",  n: 1,  t: { en: "Buyer",               ar: "المشتري" },          role: { en: "Importers & procurement",   ar: "مستوردون ومشتريات" },          cat: "trade" },
        { code: "TRD · SELL", n: 2,  t: { en: "Seller",              ar: "البائع" },           role: { en: "Exporters & sales",         ar: "مصدرون ومبيعات" },             cat: "trade" },
        { code: "LSP",        n: 3,  t: { en: "Logistics Provider",  ar: "مزود اللوجستيات" },  role: { en: "Trucking · forwarding",     ar: "نقل ووساطة شحن" },             cat: "logistics" },
        { code: "SHIP",       n: 4,  t: { en: "Shipping Line",       ar: "خط الشحن" },         role: { en: "Ocean carriers · NVOCCs",   ar: "ناقلون بحريون" },              cat: "logistics" },
        { code: "LAB",        n: 5,  t: { en: "Laboratory",          ar: "المعمل" },           role: { en: "ISO 17025 accredited",      ar: "معامل معتمدة ISO 17025" },     cat: "verification" },
        { code: "QC",         n: 6,  t: { en: "QC Inspection",       ar: "فحص الجودة" },       role: { en: "ISO 17020 bodies",          ar: "جهات معتمدة ISO 17020" },      cat: "verification" },
        { code: "CBR",        n: 7,  t: { en: "Customs Broker",      ar: "المخلص الجمركي" },   role: { en: "Licensed brokers",          ar: "مخلصون مرخّصون" },             cat: "verification" },
        { code: "FIN · BANK", n: 8,  t: { en: "Financier — Bank",    ar: "البنك الممول" },     role: { en: "Banks · ISO 20022",         ar: "بنوك · ISO 20022" },           cat: "finance" },
        { code: "FIN · PVT",  n: 9,  t: { en: "Financier — PFI",     ar: "الممول الخاص" },     role: { en: "Private financiers",        ar: "ممولون من القطاع الخاص" },     cat: "finance" },
        { code: "GOV",        n: 10, t: { en: "Government",          ar: "الحكومة" },          role: { en: "Customs · ports · ministries", ar: "جمارك وموانئ ووزارات" },    cat: "governance" },
        { code: "ADM",        n: 11, t: { en: "Admin",               ar: "الإدارة" },          role: { en: "Governance Authority · multisig", ar: "سلطة الحوكمة · توقيع متعدد" }, cat: "governance" },
        { code: "MP",         n: 12, t: { en: "Marketplace Partner", ar: "شريك السوق" },       role: { en: "External platforms · APIs", ar: "منصات خارجية وواجهات API" },   cat: "governance" },
      ],
    },
  },

  // ── S6 · FREIGHT MODES (light) ──────────────────────────────────────────────
  {
    id: "s6-freight",
    theme: "light",
    padAfter: 0.7,
    vo: {
      en: "Ocean, air, rail, truck, multimodal — one canonical flow across all five freight modes, audited end to end.",
      ar: "بحري، جوي، سكك حديدية، بري، ومتعدد الوسائل — خط سير واحد لكل وسائل النقل الخمسة، متدقيق من أول نقطة لآخر نقطة.",
    },
    onScreen: {
      eyebrow: { en: "Freight modes", ar: "وسائل الشحن" },
      title: { en: "Five freight modes. One canonical flow.", ar: "خمس وسائل شحن. خط سير واحد." },
      modes: [
        { code: "OCEAN",      t: { en: "Ocean",      ar: "بحري" },          icon: "ship" },
        { code: "AIR",        t: { en: "Air",        ar: "جوي" },           icon: "plane" },
        { code: "RAIL",       t: { en: "Rail",       ar: "سكك حديدية" },    icon: "train" },
        { code: "TRUCK",      t: { en: "Truck",      ar: "بري" },           icon: "truck" },
        { code: "MULTIMODAL", t: { en: "Multimodal", ar: "متعدد الوسائل" }, icon: "route" },
      ],
      footer: { en: "Transport modes: OCEAN · AIR · RAIL · TRUCK · MULTIMODAL", ar: "أنماط النقل: OCEAN · AIR · RAIL · TRUCK · MULTIMODAL" },
    },
  },

  // ── S7 · THE GOVERNOR (dark) ────────────────────────────────────────────────
  {
    id: "s7-governor",
    theme: "dark",
    padAfter: 0.7,
    vo: {
      en: "And underneath it all, the Governor. Seven gates — from contract lock, to cargo verification, to settlement execution. Nothing moves without a verified proof.",
      ar: "وتحت كل ده، المحكم. سبع بوابات، من قفل العقد لحد تنفيذ التسوية. مفيش حاجة بتتحرك من غير إثبات موثق.",
    },
    onScreen: {
      eyebrow: { en: "The Governor", ar: "المحكم الدستوري" },
      title: { en: "Nothing moves without a verified proof.", ar: "لا شيء يتحرك بدون إثبات موثّق." },
      gates: [
        { g: "G1", t: { en: "Contract locked",     ar: "العقد مقفول" },     d: "QES · eIDAS" },
        { g: "G2", t: { en: "USTN minted",         ar: "USTN يُولد" },       d: "USTN-8F3A2C" },
        { g: "G3", t: { en: "Cargo verified",      ar: "الشحنة موثقة" },    d: "QC · AQL 1.0" },
        { g: "G5", t: { en: "Customs cleared",     ar: "التخليص تم" },      d: "Nafeza · EG" },
        { g: "G7", t: { en: "Settlement executed", ar: "التسوية نُفذت" },   d: "pain.001 · camt.054" },
      ],
      standards: ["ISO 20022", "SWIFT gpi", "QES · eIDAS", "OPA", "WasmEdge"],
    },
  },

  // ── S8 · NUMBERS (light) ────────────────────────────────────────────────────
  {
    id: "s8-numbers",
    theme: "light",
    padAfter: 0.7,
    vo: {
      en: "Twenty-four billion dollars routed. Two hundred twelve countries. Four thousand four hundred seventy-nine HS codes. Two hundred forty-nine flags. Zero funds in custody.",
      ar: "أربعة وعشرين مليار دولار اتحولت عبر المنصة. مائة واثنعش دولة. أربعة آلاف وأربعة مية وتسعة وسبعين كود HS. وصفر أموال في الحجز.",
    },
    onScreen: {
      eyebrow: { en: "The platform in numbers", ar: "المنصة بالأرقام" },
      stats: [
        { v: "$24B",  l: { en: "Trade value routed",   ar: "قيمة تجارة موجهة" } },
        { v: "212",   l: { en: "Countries covered",    ar: "دولة مغطاة" } },
        { v: "12",    l: { en: "Purpose-built portals", ar: "بوابة مخصصة" } },
        { v: "4,479", l: { en: "HS codes",             ar: "كود منسق HS" } },
        { v: "249",   l: { en: "Country flags",        ar: "علم دولة" } },
        { v: "0",     l: { en: "Funds in custody",     ar: "أموال في الحجز" }, accent: true },
      ],
    },
  },

  // ── S9 · CTA (dark sovereign) ───────────────────────────────────────────────
  {
    id: "s9-cta",
    theme: "dark",
    padAfter: 1.4,
    vo: {
      en: "Trade without counterparties. Settle without custody. Govern without doubt. SGTX. Request access today.",
      ar: "تداول من غير أطراف مجهولة. سوّي من غير حجز. احكم من غير شك. SGTX. اطلب دخولك النهارده.",
    },
    onScreen: {
      badge: { en: "Production · Non-custodial · Constitutionally bound", ar: "إنتاج · غير احتجازي · ملزم دستورياً" },
      wordmark: "SGTX",
      lines: {
        en: ["Trade without counterparties.", "Settle without custody.", "Govern without doubt."],
        ar: ["تِجارة من غير أطراف مجهولة.", "تسوية من غير حجز.", "حُكم من غير شك."],
      },
      cta: { en: "Request Access", ar: "اطلب دخولك" },
      trust: [
        { t: { en: "Non-custodial by structure", ar: "غير احتجازي بالتصميم" } },
        { t: { en: "Air-gap capable",            ar: "قابل للعزل الهوائي" } },
        { t: { en: "Self-hostable",              ar: "قابل للاستضافة الذاتية" } },
        { t: { en: "3-of-5 multisig governed",   ar: "محكوم بتوقيع ٣ من ٥" } },
      ],
      footer: "ISO 20022 · SWIFT gpi · QES · eIDAS · OPA · WasmEdge",
    },
  },
];
