// ═══════════════════════════════════════════════════════════════════════════════
// COCKPIT-Phase 6: Arabic-first i18n dictionary for the cockpit routes.
// ═════════════════════════════════════════════════════════════════════════════════
//
// The legacy `src/lib/i18n/dictionary.ts` has ~20 keys for the landing page +
// portal headers. The cockpit rebuild adds ~80 more keys for the 7 nav
// items, the home questions, the wizard steps, and the role-gated sections.
//
// This module is a SEPARATE dictionary so we don't change the legacy type
// signature (which would ripple through the legacy components). The cockpit
// routes use `useCockpitLocale()` which merges the two dictionaries.
//
// Arabic translations are written for RTL layout. GTID/USTN codes stay LTR
// (wrapped in <span dir="ltr"> in the components).
//
// Law #6: WCAG 2.2 AA — every string goes through i18n keys, no hardcoded
// English text in the cockpit routes.

export type CockpitLocale = "en" | "ar" | "fr";

export const COCKPIT_LOCALE_LABELS: Record<CockpitLocale, string> = {
  en: "English",
  ar: "العربية",
  fr: "Français",
};

export const COCKPIT_LOCALE_ORDER: CockpitLocale[] = ["en", "ar", "fr"];

export const RTL_COCKPIT_LOCALES: CockpitLocale[] = ["ar"];

// All cockpit keys. Adding a new key requires adding it to this union AND
// to every locale below (the `t()` function falls back to English if a
// key is missing from a non-English locale). English is the working language
// of the platform (zh locale removed per language policy).
export type CockpitKey =
  // Top nav
  | "nav.home"
  | "nav.trades"
  | "nav.operations"
  | "nav.money"
  | "nav.trust"
  | "nav.network"
  | "nav.admin"
  // Common
  | "common.back"
  | "common.continue"
  | "common.cancel"
  | "common.save"
  | "common.saving"
  | "common.saved"
  | "common.loading"
  | "common.loadingSession"
  | "common.signOut"
  | "common.userMenu"
  | "common.open"
  | "common.verify"
  | "common.track"
  | "common.search"
  // Login
  | "login.title"
  | "login.subtitle"
  | "login.email"
  | "login.password"
  | "login.signIn"
  | "login.signingIn"
  | "login.demoLogin"
  | "login.backHome"
  | "login.alreadyOnboarded"
  | "login.beginOnboarding"
  | "login.drafts"
  // Join
  | "join.title"
  | "join.backHome"
  | "join.alreadyOnboarded"
  | "join.loading"
  // Home
  | "home.welcome"
  | "home.subtitle"
  | "home.needsAttention"
  | "home.happeningNow"
  | "home.blocked"
  | "home.needsApproval"
  | "home.recentChanges"
  | "home.activeTradesCount"
  | "home.noUrgent"
  | "home.noBlockers"
  | "home.noApprovals"
  | "home.noActivity"
  // Trades list
  | "trades.title"
  | "trades.subtitle"
  | "trades.newTrade"
  | "trades.filter.active"
  | "trades.filter.drafts"
  | "trades.filter.history"
  | "trades.filter.all"
  | "trades.searchPlaceholder"
  | "trades.empty"
  | "trades.emptyFiltered"
  // Wizard
  | "wizard.title"
  | "wizard.subtitle"
  | "wizard.step1"
  | "wizard.step2"
  | "wizard.step3"
  | "wizard.step4"
  | "wizard.step5"
  | "wizard.step6"
  | "wizard.step1.title"
  | "wizard.step1.desc"
  | "wizard.step2.title"
  | "wizard.step2.desc"
  | "wizard.step3.title"
  | "wizard.step3.desc"
  | "wizard.step4.title"
  | "wizard.step4.desc"
  | "wizard.step5.title"
  | "wizard.step5.desc"
  | "wizard.step6.title"
  | "wizard.step6.desc"
  | "wizard.submit"
  | "wizard.draftRestored"
  // Trade workspace
  | "trade.nextAction"
  | "trade.summary"
  | "trade.timeline"
  | "trade.activity"
  | "trade.notFound"
  | "trade.notFoundDesc"
  | "trade.backToTrades"
  | "trade.allTrades"
  | "trade.showExpert"
  | "trade.hideExpert"
  | "trade.tab.documents"
  | "trade.tab.payments"
  | "trade.tab.compliance"
  | "trade.tab.messages"
  | "trade.tab.details"
  | "trade.perspective.buyer"
  | "trade.perspective.seller"
  | "trade.perspective.observer"
  // Operations
  | "ops.title"
  | "ops.subtitle"
  | "ops.activeTrades"
  | "ops.shipments"
  | "ops.assignedJobs"
  | "ops.bookings"
  | "ops.testRequests"
  | "ops.inspections"
  | "ops.declarations"
  | "ops.nationalFlow"
  | "ops.pendingClearances"
  // Money
  | "money.title"
  | "money.subtitle"
  | "money.outstanding"
  | "money.paid"
  | "money.opportunities"
  | "money.yourBids"
  | "money.activeLoans"
  | "money.crossBorder"
  | "money.fxAlerts"
  // Trust
  | "trust.title"
  | "trust.subtitle"
  | "trust.yourPassport"
  | "trust.verifyByGtid"
  | "trust.kybTier"
  | "trust.trustScore"
  | "trust.lifecycle"
  | "trust.type"
  | "trust.country"
  | "trust.sanctionsCleared"
  | "trust.sanctionsHit"
  // Network
  | "net.title"
  | "net.subtitle"
  | "net.savedContacts"
  | "net.corridors"
  | "net.noContacts"
  | "net.noContactsDesc"
  // Footer
  | "footer.nonCustodial"
  | "footer.aiGoverned"
  | "footer.sovereign";

type CockpitDict = Record<CockpitLocale, Partial<Record<CockpitKey, string>>>;

export const cockpitDict: CockpitDict = {
  en: {
    "nav.home": "Home",
    "nav.trades": "Trades",
    "nav.operations": "Operations",
    "nav.money": "Money",
    "nav.trust": "Trust",
    "nav.network": "Network",
    "nav.admin": "Admin",
    "common.back": "Back",
    "common.continue": "Continue",
    "common.cancel": "Cancel",
    "common.save": "Save",
    "common.saving": "Saving…",
    "common.saved": "Saved",
    "common.loading": "Loading…",
    "common.loadingSession": "Loading session…",
    "common.signOut": "Sign out",
    "common.userMenu": "User menu",
    "common.open": "Open",
    "common.verify": "Verify",
    "common.track": "Track",
    "common.search": "Search",
    "login.title": "Sign in to SGTX",
    "login.subtitle": "Use your work email and password.",
    "login.email": "Work email",
    "login.password": "Password",
    "login.signIn": "Sign in",
    "login.signingIn": "Signing in as",
    "login.demoLogin": "Demo login — click any portal",
    "login.backHome": "← Back to home",
    "login.alreadyOnboarded": "Already onboarded? Sign in",
    "login.beginOnboarding": "Begin onboarding",
    "login.drafts": "drafts",
    "join.title": "Join SGTX",
    "join.backHome": "← Back to home",
    "join.alreadyOnboarded": "Already onboarded? Sign in",
    "join.loading": "Loading onboarding…",
    "home.welcome": "Welcome back",
    "home.subtitle": "Here's what needs your attention today.",
    "home.needsAttention": "Needs your attention",
    "home.happeningNow": "Happening now",
    "home.blocked": "Blocked",
    "home.needsApproval": "Needs your approval",
    "home.recentChanges": "Recent changes",
    "home.activeTradesCount": "active trades in execution",
    "home.noUrgent": "No urgent items. You're all caught up.",
    "home.noBlockers": "No blockers. All trades are on track.",
    "home.noApprovals": "Nothing pending your approval right now.",
    "home.noActivity": "No recent activity.",
    "trades.title": "Trades",
    "trades.subtitle": "total",
    "trades.newTrade": "New trade request",
    "trades.filter.active": "active",
    "trades.filter.drafts": "drafts",
    "trades.filter.history": "history",
    "trades.filter.all": "all",
    "trades.searchPlaceholder": "Search by commodity, USTN, or counterparty…",
    "trades.empty": "You don't have any trades yet. Start by creating a new trade request.",
    "trades.emptyFiltered": "No trades match this filter.",
    "wizard.title": "New trade request",
    "wizard.subtitle": "6 steps · save-draft automatic · resumable from drafts",
    "wizard.step1": "Trade need",
    "wizard.step2": "Commercial terms",
    "wizard.step3": "Logistics",
    "wizard.step4": "Compliance",
    "wizard.step5": "Finance",
    "wizard.step6": "Review",
    "wizard.step1.title": "What are you trading?",
    "wizard.step1.desc": "Tell us the product, quantity, and where it needs to go.",
    "wizard.step2.title": "Commercial terms",
    "wizard.step2.desc": "Who is the counterparty? What are the price, Incoterm, and payment terms?",
    "wizard.step3.title": "Logistics",
    "wizard.step3.desc": "How will the goods be transported?",
    "wizard.step4.title": "Compliance (auto-generated)",
    "wizard.step4.desc": "The platform determines the required documents based on the destination jurisdiction.",
    "wizard.step5.title": "Finance (optional)",
    "wizard.step5.desc": "Do you need financing for this trade?",
    "wizard.step6.title": "Review and submit",
    "wizard.step6.desc": "Read the summary below. The platform generates the USTN, contract, and document requirements automatically.",
    "wizard.submit": "Create trade request",
    "wizard.draftRestored": "Draft restored",
    "trade.nextAction": "Next action",
    "trade.summary": "Summary",
    "trade.timeline": "Timeline",
    "trade.activity": "Recent activity",
    "trade.notFound": "Trade not found",
    "trade.notFoundDesc": "No trade with this USTN is visible to your tenant.",
    "trade.backToTrades": "Back to trades",
    "trade.allTrades": "All trades",
    "trade.showExpert": "Show expert view",
    "trade.hideExpert": "Hide expert view",
    "trade.tab.documents": "Documents",
    "trade.tab.payments": "Payments",
    "trade.tab.compliance": "Compliance",
    "trade.tab.messages": "Messages",
    "trade.tab.details": "Details",
    "trade.perspective.buyer": "Buyer",
    "trade.perspective.seller": "Seller",
    "trade.perspective.observer": "Observer",
    "ops.title": "Operations",
    "ops.subtitle": "Your operational queue. Each item links to the trade it belongs to.",
    "ops.activeTrades": "Your active trades",
    "ops.shipments": "Shipments",
    "ops.assignedJobs": "Assigned jobs",
    "ops.bookings": "Bookings & B/L",
    "ops.testRequests": "Test requests",
    "ops.inspections": "Inspections",
    "ops.declarations": "Customs declarations",
    "ops.nationalFlow": "National trade flow",
    "ops.pendingClearances": "Pending clearances",
    "money.title": "Money",
    "money.subtitle": "Your financial position — invoices, financing, settlement.",
    "money.outstanding": "Outstanding invoices",
    "money.paid": "Paid / settled",
    "money.opportunities": "Financing opportunities (open RFQs)",
    "money.yourBids": "Your bids",
    "money.activeLoans": "Active loans",
    "money.crossBorder": "Cross-border flow",
    "money.fxAlerts": "FX / settlement alerts",
    "trust.title": "Trust",
    "trust.subtitle": "Your trust passport and public GTID verification.",
    "trust.yourPassport": "Your trust passport",
    "trust.verifyByGtid": "Verify a tenant by GTID",
    "trust.kybTier": "KYB tier",
    "trust.trustScore": "Trust score",
    "trust.lifecycle": "Lifecycle",
    "trust.type": "Type",
    "trust.country": "Country",
    "trust.sanctionsCleared": "✓ Sanctions cleared",
    "trust.sanctionsHit": "✗ Sanctions hit",
    "net.title": "Network",
    "net.subtitle": "Your counterparties and the trade corridors you've used.",
    "net.savedContacts": "Saved contacts",
    "net.corridors": "Trade corridors",
    "net.noContacts": "No saved contacts yet.",
    "net.noContactsDesc": "When you create a trade request, the counterparty is added to your network automatically.",
    "footer.nonCustodial": "Non-Custodial",
    "footer.aiGoverned": "AI-Governed",
    "footer.sovereign": "Sovereign",
  },
  ar: {
    "nav.home": "الرئيسية",
    "nav.trades": "الصفقات",
    "nav.operations": "العمليات",
    "nav.money": "المالية",
    "nav.trust": "الثقة",
    "nav.network": "الشبكة",
    "nav.admin": "الإدارة",
    "common.back": "رجوع",
    "common.continue": "متابعة",
    "common.cancel": "إلغاء",
    "common.save": "حفظ",
    "common.saving": "جارٍ الحفظ…",
    "common.saved": "تم الحفظ",
    "common.loading": "جارٍ التحميل…",
    "common.loadingSession": "جارٍ تحميل الجلسة…",
    "common.signOut": "تسجيل الخروج",
    "common.userMenu": "قائمة المستخدم",
    "common.open": "فتح",
    "common.verify": "تحقق",
    "common.track": "تتبع",
    "common.search": "بحث",
    "login.title": "تسجيل الدخول إلى SGTX",
    "login.subtitle": "استخدم بريد العمل وكلمة المرور.",
    "login.email": "بريد العمل",
    "login.password": "كلمة المرور",
    "login.signIn": "تسجيل الدخول",
    "login.signingIn": "تسجيل الدخول ك",
    "login.demoLogin": "تسجيل تجريبي — اختر أي بوابة",
    "login.backHome": "→ العودة للرئيسية",
    "login.alreadyOnboarded": "تم التسجيل بالفعل؟ سجّل الدخول",
    "login.beginOnboarding": "ابدأ التسجيل",
    "login.drafts": "المسودات",
    "join.title": "الانضمام إلى SGTX",
    "join.backHome": "→ العودة للرئيسية",
    "join.alreadyOnboarded": "تم التسجيل بالفعل؟ سجّل الدخول",
    "join.loading": "جارٍ تحميل التسجيل…",
    "home.welcome": "مرحبًا بعودتك",
    "home.subtitle": "إليك ما يحتاج اهتمامك اليوم.",
    "home.needsAttention": "بحاجة إلى اهتمامك",
    "home.happeningNow": "يحدث الآن",
    "home.blocked": "محظور",
    "home.needsApproval": "بحاجة إلى موافقتك",
    "home.recentChanges": "التغييرات الأخيرة",
    "home.activeTradesCount": "صفقات نشطة قيد التنفيذ",
    "home.noUrgent": "لا توجد أمور عاجلة. أنت على اطلاع بكل شيء.",
    "home.noBlockers": "لا توجد حواجز. جميع الصفقات على المسار الصحيح.",
    "home.noApprovals": "لا ي شيء بانتظار موافقتك الآن.",
    "home.noActivity": "لا يوجد نشاط reciente.",
    "trades.title": "الصفقات",
    "trades.subtitle": "الإجمالي",
    "trades.newTrade": "طلب صفقة جديد",
    "trades.filter.active": "نشط",
    "trades.filter.drafts": "مسودات",
    "trades.filter.history": "السجل",
    "trades.filter.all": "الكل",
    "trades.searchPlaceholder": "ابحث بالسلعة أو USTN أو الطرف المقابل…",
    "trades.empty": "ليس لديك أي صفقات بعد. ابدأ بإنشاء طلب صفقة جديد.",
    "trades.emptyFiltered": "لا توجد صفقات تطابق هذا التصفية.",
    "wizard.title": "طلب صفقة جديد",
    "wizard.subtitle": "6 خطوات · حفظ تلقائي · قابل للاستئناف من المسودات",
    "wizard.step1": "الحاجة",
    "wizard.step2": "الشروط التجارية",
    "wizard.step3": "الخدمات اللوجستية",
    "wizard.step4": "الامتثال",
    "wizard.step5": "التمويل",
    "wizard.step6": "المراجعة",
    "wizard.step1.title": "ماذا تتداول؟",
    "wizard.step1.desc": "أخبرنا بالمنتج والكمية وإلى أين يذهب.",
    "wizard.step2.title": "الشروط التجارية",
    "wizard.step2.desc": "من هو الطرف المقابل؟ ما هي السعر وشروط الإنكوترم والدفع؟",
    "wizard.step3.title": "الخدمات اللوجستية",
    "wizard.step3.desc": "كيف سيتم نقل البضائع؟",
    "wizard.step4.title": "الامتثال (مولّد تلقائيًا)",
    "wizard.step4.desc": "تحدد المنصة المستندات المطلوبة بناءً على الوجهة.",
    "wizard.step5.title": "التمويل (اختياري)",
    "wizard.step5.desc": "هل تحتاج إلى تمويل لهذه الصفقة؟",
    "wizard.step6.title": "المراجعة والإرسال",
    "wizard.step6.desc": "اقرأ الملخص أدناه. تُنشئ المنصة USTN والعقد ومتطلبات المستندات تلقائيًا.",
    "wizard.submit": "إنشاء طلب الصفقة",
    "wizard.draftRestored": "تمت استعادة المسودة",
    "trade.nextAction": "الإجراء التالي",
    "trade.summary": "ملخص",
    "trade.timeline": "الخط الزمني",
    "trade.activity": "النشاط الأخير",
    "trade.notFound": "الصفقة غير موجودة",
    "trade.notFoundDesc": "لا توجد صفقة بهذا USTN مرئية لمستأجرك.",
    "trade.backToTrades": "العودة إلى الصفقات",
    "trade.allTrades": "كل الصفقات",
    "trade.showExpert": "إظهار العرض المتقدم",
    "trade.hideExpert": "إخفاء العرض المتقدم",
    "trade.tab.documents": "المستندات",
    "trade.tab.payments": "المدفوعات",
    "trade.tab.compliance": "الامتثال",
    "trade.tab.messages": "الرسائل",
    "trade.tab.details": "التفاصيل",
    "trade.perspective.buyer": "المشتري",
    "trade.perspective.seller": "البائع",
    "trade.perspective.observer": "مراقب",
    "ops.title": "العمليات",
    "ops.subtitle": "قائمة العمليات الخاصة بك. كل عنصر يربط بالصفقة التي ينتمي إليها.",
    "ops.activeTrades": "صفقاتك النشطة",
    "ops.shipments": "الشحنات",
    "ops.assignedJobs": "المهام المسندة",
    "ops.bookings": "الحجوزات وبوليصة الشحن",
    "ops.testRequests": "طلبات الاختبار",
    "ops.inspections": "التفتيشات",
    "ops.declarations": "البيانات الجمركية",
    "ops.nationalFlow": "تدفق التجارة الوطني",
    "ops.pendingClearances": "التخليصات المعلقة",
    "money.title": "المالية",
    "money.subtitle": "مركزك المالي — الفواتير والتمويل والتسوية.",
    "money.outstanding": "الفواتير المستحقة",
    "money.paid": "مدفوعة / مسواة",
    "money.opportunities": "فرص التمويل (طلبات مفتوحة)",
    "money.yourBids": "عروضك",
    "money.activeLoans": "القروض النشطة",
    "money.crossBorder": "التدفق العابر للحدود",
    "money.fxAlerts": "تنبيهات الفوركس / التسوية",
    "trust.title": "الثقة",
    "trust.subtitle": "جواز ثقتك والتحقق العام من GTID.",
    "trust.yourPassport": "جواز الثقة الخاص بك",
    "trust.verifyByGtid": "تحقق من مستأجر عبر GTID",
    "trust.kybTier": "مستوى KYB",
    "trust.trustScore": "درجة الثقة",
    "trust.lifecycle": "دورة الحياة",
    "trust.type": "النوع",
    "trust.country": "الدولة",
    "trust.sanctionsCleared": "✓ خلو العقوبات",
    "trust.sanctionsHit": "✗ مخالفة للعقوبات",
    "net.title": "الشبكة",
    "net.subtitle": "الأطراف المقابلة وممرات التجارة التي استخدمتها.",
    "net.savedContacts": "جهات الاتصال المحفوظة",
    "net.corridors": "ممرات التجارة",
    "net.noContacts": "لا توجد جهات اتصال محفوظة بعد.",
    "net.noContactsDesc": "عند إنشاء طلب صفقة، تُضاف الجهة المقابلة إلى شبكتك تلقائيًا.",
    "footer.nonCustodial": "غير أمين",
    "footer.aiGoverned": "محكوم بالذكاء",
    "footer.sovereign": "سيادي",
  },
  fr: {
    "nav.home": "Accueil",
    "nav.trades": "Transactions",
    "nav.operations": "Opérations",
    "nav.money": "Finances",
    "nav.trust": "Confiance",
    "nav.network": "Réseau",
    "nav.admin": "Admin",
    "common.back": "Retour",
    "common.continue": "Continuer",
    "common.cancel": "Annuler",
    "common.save": "Enregistrer",
    "common.saving": "Enregistrement…",
    "common.saved": "Enregistré",
    "common.loading": "Chargement…",
    "common.loadingSession": "Chargement de session…",
    "common.signOut": "Déconnexion",
    "common.userMenu": "Menu utilisateur",
    "common.open": "Ouvrir",
    "common.verify": "Vérifier",
    "common.track": "Suivre",
    "common.search": "Rechercher",
    "login.title": "Se connecter à SGTX",
    "login.subtitle": "Utilisez votre e-mail professionnel et votre mot de passe.",
    "login.email": "E-mail professionnel",
    "login.password": "Mot de passe",
    "login.signIn": "Se connecter",
    "login.signingIn": "Connexion en tant que",
    "login.demoLogin": "Connexion démo — cliquez sur un portail",
    "login.backHome": "← Retour à l'accueil",
    "login.alreadyOnboarded": "Déjà inscrit ? Se connecter",
    "login.beginOnboarding": "Commencer l'inscription",
    "login.drafts": "brouillons",
    "join.title": "Rejoindre SGTX",
    "join.backHome": "← Retour à l'accueil",
    "join.alreadyOnboarded": "Déjà inscrit ? Se connecter",
    "join.loading": "Chargement de l'inscription…",
    "home.welcome": "Bon retour",
    "home.subtitle": "Voici ce qui nécessite votre attention aujourd'hui.",
    "home.needsAttention": "Nécessite votre attention",
    "home.happeningNow": "En cours",
    "home.blocked": "Bloqué",
    "home.needsApproval": "Nécessite votre approbation",
    "home.recentChanges": "Changements récents",
    "home.activeTradesCount": "transactions actives en exécution",
    "home.noUrgent": "Aucun élément urgent. Vous êtes à jour.",
    "home.noBlockers": "Aucun blocage. Toutes les transactions sont sur la bonne voie.",
    "home.noApprovals": "Rien en attente de votre approbation.",
    "home.noActivity": "Aucune activité récente.",
    "trades.title": "Transactions",
    "trades.subtitle": "total",
    "trades.newTrade": "Nouvelle demande de transaction",
    "trades.filter.active": "actives",
    "trades.filter.drafts": "brouillons",
    "trades.filter.history": "historique",
    "trades.filter.all": "toutes",
    "trades.searchPlaceholder": "Rechercher par produit, USTN ou contrepartie…",
    "trades.empty": "Vous n'avez pas encore de transactions. Commencez par créer une demande.",
    "trades.emptyFiltered": "Aucune transaction ne correspond à ce filtre.",
    "wizard.title": "Nouvelle demande de transaction",
    "wizard.subtitle": "6 étapes · sauvegarde automatique · reprise depuis les brouillons",
    "wizard.step1": "Besoin",
    "wizard.step2": "Conditions",
    "wizard.step3": "Logistique",
    "wizard.step4": "Conformité",
    "wizard.step5": "Financement",
    "wizard.step6": "Révision",
    "wizard.step1.title": "Que négociez-vous ?",
    "wizard.step1.desc": "Dites-nous le produit, la quantité et la destination.",
    "wizard.step2.title": "Conditions commerciales",
    "wizard.step2.desc": "Qui est la contrepartie ? Prix, Incoterm et modalités de paiement.",
    "wizard.step3.title": "Logistique",
    "wizard.step3.desc": "Comment les marchandises seront-elles transportées ?",
    "wizard.step4.title": "Conformité (générée automatiquement)",
    "wizard.step4.desc": "La plateforme détermine les documents requis selon la destination.",
    "wizard.step5.title": "Financement (optionnel)",
    "wizard.step5.desc": "Avez-vous besoin de financement pour cette transaction ?",
    "wizard.step6.title": "Révision et envoi",
    "wizard.step6.desc": "Lisez le résumé. La plateforme génère l'USTN, le contrat et les documents requis.",
    "wizard.submit": "Créer la demande",
    "wizard.draftRestored": "Brouillon restauré",
    "trade.nextAction": "Action suivante",
    "trade.summary": "Résumé",
    "trade.timeline": "Chronologie",
    "trade.activity": "Activité récente",
    "trade.notFound": "Transaction introuvable",
    "trade.notFoundDesc": "Aucune transaction avec cet USTN visible pour votre tenant.",
    "trade.backToTrades": "Retour aux transactions",
    "trade.allTrades": "Toutes les transactions",
    "trade.showExpert": "Afficher la vue expert",
    "trade.hideExpert": "Masquer la vue expert",
    "trade.tab.documents": "Documents",
    "trade.tab.payments": "Paiements",
    "trade.tab.compliance": "Conformité",
    "trade.tab.messages": "Messages",
    "trade.tab.details": "Détails",
    "trade.perspective.buyer": "Acheteur",
    "trade.perspective.seller": "Vendeur",
    "trade.perspective.observer": "Observateur",
    "ops.title": "Opérations",
    "ops.subtitle": "Votre file d'opérations. Chaque élément renvoie à sa transaction.",
    "ops.activeTrades": "Vos transactions actives",
    "ops.shipments": "Expéditions",
    "ops.assignedJobs": "Tâches assignées",
    "ops.bookings": "Réservations & B/L",
    "ops.testRequests": "Demandes d'analyse",
    "ops.inspections": "Inspections",
    "ops.declarations": "Déclarations douanières",
    "ops.nationalFlow": "Flux commercial national",
    "ops.pendingClearances": "Dédouanements en attente",
    "money.title": "Finances",
    "money.subtitle": "Votre position financière — factures, financement, règlement.",
    "money.outstanding": "Factures en attente",
    "money.paid": "Payées / réglées",
    "money.opportunities": "Opportunités de financement (RFQ ouvertes)",
    "money.yourBids": "Vos offres",
    "money.activeLoans": "Prêts actifs",
    "money.crossBorder": "Flux transfrontalier",
    "money.fxAlerts": "Alertes FX / règlement",
    "trust.title": "Confiance",
    "trust.subtitle": "Votre passeport de confiance et vérification GTID publique.",
    "trust.yourPassport": "Votre passeport de confiance",
    "trust.verifyByGtid": "Vérifier un tenant par GTID",
    "trust.kybTier": "Niveau KYB",
    "trust.trustScore": "Score de confiance",
    "trust.lifecycle": "Cycle de vie",
    "trust.type": "Type",
    "trust.country": "Pays",
    "trust.sanctionsCleared": "✓ Sanctions levées",
    "trust.sanctionsHit": "✗ Sanctions touchées",
    "net.title": "Réseau",
    "net.subtitle": "Vos contreparties et les corridors commerciaux utilisés.",
    "net.savedContacts": "Contacts enregistrés",
    "net.corridors": "Corridors commerciaux",
    "net.noContacts": "Aucun contact enregistré.",
    "net.noContactsDesc": "Lorsque vous créez une demande, la contrepartie est ajoutée automatiquement.",
    "footer.nonCustodial": "Non-custodial",
    "footer.aiGoverned": "Gouverné par IA",
    "footer.sovereign": "Souverain",
  },
};
