"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — BASIC MODE ("Classic Desktop Application" skin)
// ═══════════════════════════════════════════════════════════════════════════════
// Renders the SGTX landing content as a Windows Classic–style desktop
// application (per the reference video: gray #D4D0C8 chrome, title bar with
// window buttons, menu bar with dropdowns + cascading submenus, beveled
// inset/outset panels, a status bar with a live clock, system fonts).
//
// Purpose:
//   1. A "basic/lightweight" presentation for low-power devices — this mode
//      renders NO WebGL canvas, NO postprocessing, NO framer-motion, NO
//      blur/transparency. Pure static DOM + CSS bevels.
//   2. A deliberate brand-consistent homage to institutional trade software.
//
// Interop with the modern page: the Portals menu dispatches the same
// open-portal flow (opens the shared PortalLauncher modal), and Sign In /
// Request Access use the same router navigation.
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useCallback, useRef, useSyncExternalStore, type CSSProperties } from "react";

interface BasicSGTXProps {
  onSwitchToModern: () => void;
  onNavigate: (route: string) => void;
  onOpenPortal: (n: number) => void;
  onExplorePortals: () => void;
}

// ─── Classic palette (from the reference video) ───────────────────────────────
const GRAY = "#D4D0C8"; // classic window gray
const GRAY_DARK = "#808080";
const NAVY = "#000080"; // classic selection/titlebar
const WHITE = "#FFFFFF";

// Classic Win9x bevels (98.css-style box shadows)
const BEVEL_OUT =
  "inset -1px -1px #0a0a0a, inset 1px 1px #ffffff, inset -2px -2px #808080, inset 2px 2px #dfdfdf";
const BEVEL_IN =
  "inset -1px -1px #ffffff, inset 1px 1px #0a0a0a, inset -2px -2px #dfdfdf, inset 2px 2px #808080";
const BEVEL_OUT_THIN = "inset -1px -1px #808080, inset 1px 1px #ffffff";
const BEVEL_IN_THIN = "inset -1px -1px #ffffff, inset 1px 1px #808080";

const FONT =
  'Tahoma, "MS Sans Serif", "Microsoft Sans Serif", Geneva, Verdana, sans-serif';

// ─── Data (mirrors the modern landing page content) ───────────────────────────
const PORTALS = [
  { n: 1, name: "Trader Portal — Buyer Mode" },
  { n: 2, name: "Trader Portal — Seller Mode" },
  { n: 3, name: "LSP Portal (Logistics Service Provider)" },
  { n: 4, name: "Shipping Line Portal" },
  { n: 5, name: "Laboratory Portal (ISO 17025)" },
  { n: 6, name: "QC Inspection Portal (ISO 17020)" },
  { n: 7, name: "Customs Broker Portal" },
  { n: 8, name: "Financier (Bank) Portal — ISO 20022" },
  { n: 9, name: "Financier (PFI) Portal — Private" },
  { n: 10, name: "Government Portal (Customs · Ports)" },
  { n: 11, name: "Admin Portal (Governance Authority)" },
  { n: 12, name: "Marketplace Partner Portal" },
];

const PLATFORM_STATS: Array<[string, string]> = [
  ["Portals", "12"],
  ["Freight modes", "5"],
  ["Jurisdictions", "35"],
  ["Funds held in custody", "0"],
  ["HS codes", "4,479"],
  ["Country flags", "249"],
  ["Constitutional points", "38"],
  ["Governor gates", "G1–G7"],
  ["Trade value routed", "$24B"],
  ["Countries covered", "212"],
];

const PAIN_POINTS: Array<[string, string]> = [
  ["Custodial risk", "Funds held by third-party escrow. Counterparty failure = capital trapped."],
  ["Opaque matching", "Public marketplaces rank and recommend. Trade intent leaks."],
  ["Jurisdictional chaos", "Different rules per country. Manual reconciliation across 200+ regimes."],
  ["Reconciliation gaps", "Carrier / bank / customs records never reconciled."],
];

const ADVANTAGES: Array<[string, string]> = [
  ["Non-custodial by structure", "Zero funds held. Direct bank-to-bank ISO 20022 settlement."],
  ["Governor-governed", "G1–G7 constitutional gates + 38 immutable points."],
  ["Jurisdiction-aware", "35 jurisdictions with country-specific rails. Strictest rule wins."],
  ["USTN canonical tracking", "One Universal Shipment Tracking Number ties every event together."],
];

const STEPS: Array<[string, string, string]> = [
  ["01", "Trade Intent", "Buyer and seller meet (already-known counterparties, never matched). Negotiate. Sign contract with QES."],
  ["02", "Governed Execution", "12 portals orchestrate physical + financial flow. 5 freight modes. 7 Governor gates. Every action audited on the Loom."],
  ["03", "Bank Settlement", "ISO 20022 pain.001 instructions direct to bank. SWIFT gpi tracking. camt.054 reconciliation proofs. Zero custody."],
];

// ─── Tiny classic primitives ──────────────────────────────────────────────────

/** Classic beveled push button with press-state bevel flip. */
function WinButton({
  label,
  onClick,
  style,
  title,
}: {
  label: string;
  onClick?: () => void;
  style?: CSSProperties;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      style={{
        fontFamily: FONT,
        fontSize: 11,
        padding: "3px 10px",
        background: GRAY,
        boxShadow: BEVEL_OUT,
        color: "#000",
        cursor: "pointer",
        ...style,
      }}
      onMouseDown={(e) => {
        (e.currentTarget as HTMLButtonElement).style.boxShadow = BEVEL_IN;
      }}
      onMouseUp={(e) => {
        (e.currentTarget as HTMLButtonElement).style.boxShadow = BEVEL_OUT;
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.boxShadow = BEVEL_OUT;
      }}
    >
      {label}
    </button>
  );
}

/** Title-bar window control (min / max / close glyph buttons). */
function TitleBarBtn({
  glyph,
  onClick,
  title,
}: {
  glyph: string;
  onClick?: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      style={{
        width: 18,
        height: 16,
        marginLeft: 2,
        background: GRAY,
        boxShadow: BEVEL_OUT_THIN,
        fontFamily: FONT,
        fontSize: 10,
        fontWeight: 700,
        lineHeight: "14px",
        color: "#000",
        cursor: "pointer",
        flexShrink: 0,
      }}
    >
      {glyph}
    </button>
  );
}

/** Status bar cell (inset panel). */
function StatusCell({
  children,
  grow = false,
  style,
}: {
  children: React.ReactNode;
  grow?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        padding: "2px 6px",
        boxShadow: BEVEL_IN_THIN,
        background: GRAY,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        ...(grow ? { flex: 1 } : {}),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Classic fieldset group ("GroupBox") for content panels. */
function GroupBox({
  legend,
  children,
  style,
}: {
  legend: string;
  children: React.ReactNode;
  style?: CSSProperties;
}) {
  return (
    <fieldset
      style={{
        border: `1px solid ${GRAY_DARK}`,
        boxShadow: "1px 1px 0 #fff",
        background: GRAY,
        padding: "10px 12px 12px",
        margin: 0,
        ...style,
      }}
    >
      <legend
        style={{
          fontFamily: FONT,
          fontSize: 11,
          fontWeight: 700,
          color: NAVY,
          padding: "0 4px",
        }}
      >
        {legend}
      </legend>
      {children}
    </fieldset>
  );
}

// ─── Menu system ──────────────────────────────────────────────────────────────

interface MenuItem {
  label: string;
  action?: () => void;
  sub?: MenuItem[];
  separatorBefore?: boolean;
}

interface MenuDef {
  label: string;
  items: MenuItem[];
}

function MenuSeparator() {
  return (
    <div
      style={{
        height: 2,
        borderTop: `1px solid ${GRAY_DARK}`,
        borderBottom: "1px solid #fff",
        margin: "3px 1px",
      }}
    />
  );
}

/** One dropdown menu attached to the menu bar, with cascading submenus. */
function Menu({
  def,
  open,
  anyOpen,
  onOpen,
  onClose,
}: {
  def: MenuDef;
  open: boolean;
  /** True when ANY menu in the bar is currently open (enables hover-switch). */
  anyOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const [openSub, setOpenSub] = useState<number | null>(null);

  return (
    <div
      className="relative"
      onMouseDown={(e) => {
        e.preventDefault();
        if (open) onClose();
        else onOpen();
      }}
      onMouseEnter={() => {
        // Classic Windows behavior: hovering another menu label while a
        // dropdown is already open SWITCHES to it. Plain hover with nothing
        // open must NOT open the menu (otherwise the following click lands
        // as a close-toggle and the menu can never stay open).
        if (anyOpen && !open) onOpen();
      }}
    >
      <div
        style={{
          fontFamily: FONT,
          fontSize: 11,
          padding: "3px 8px",
          color: "#000",
          cursor: "default",
          userSelect: "none",
          whiteSpace: "nowrap",
          ...(open ? { background: NAVY, color: WHITE } : {}),
        }}
      >
        {def.label}
      </div>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            zIndex: 50,
            minWidth: 230,
            background: WHITE,
            boxShadow: BEVEL_OUT_THIN,
            border: `1px solid ${GRAY_DARK}`,
            padding: "2px 0",
          }}
        >
          {def.items.map((item, i) => {
            if (item.separatorBefore) return <MenuSeparator key={`sep-${i}`} />;
            const hasSub = !!item.sub;
            const hovered = openSub === i;
            return (
              <div
                key={item.label}
                onMouseEnter={() => setOpenSub(hasSub ? i : null)}
                onClick={() => {
                  if (!hasSub && item.action) {
                    item.action();
                    onClose();
                  }
                }}
                style={{
                  position: "relative",
                  fontFamily: FONT,
                  fontSize: 11,
                  padding: "4px 20px 4px 22px",
                  color: "#000",
                  cursor: "default",
                  whiteSpace: "nowrap",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 24,
                  ...(hovered ? { background: NAVY, color: WHITE } : {}),
                }}
              >
                <span>{item.label}</span>
                {hasSub && <span style={{ fontSize: 9 }}>▸</span>}

                {hasSub && hovered && (
                  <div
                    style={{
                      position: "absolute",
                      left: "100%",
                      top: -3,
                      zIndex: 51,
                      minWidth: 210,
                      background: WHITE,
                      boxShadow: BEVEL_OUT_THIN,
                      border: `1px solid ${GRAY_DARK}`,
                      padding: "2px 0",
                    }}
                  >
                    {item.sub!.map((sub, j) =>
                      sub.separatorBefore ? (
                        <MenuSeparator key={`subsep-${j}`} />
                      ) : (
                        <div
                          key={sub.label}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (sub.action) {
                              sub.action();
                              onClose();
                            }
                          }}
                          style={{
                            fontFamily: FONT,
                            fontSize: 11,
                            padding: "4px 20px",
                            color: "#000",
                            cursor: "default",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {sub.label}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Live clock (external store) ─────────────────────────────────────────────
// The status-bar clock as useSyncExternalStore over a 1s interval — the
// canonical React pattern for time displays (no setState-in-effect, SSR-safe
// with an empty-string server snapshot, re-renders only when the second
// changes because the snapshot is a second-resolution string).
function subscribeClock(onChange: () => void): () => void {
  const id = setInterval(onChange, 1000);
  return () => clearInterval(id);
}

function formatClock(d: Date): string {
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function getClockSnapshot(): string {
  return formatClock(new Date());
}

function getClockServerSnapshot(): string {
  return "";
}

// ─── Main component ─────────────────────────────────────────────────────────────────

export function BasicSGTX({
  onSwitchToModern,
  onNavigate,
  onOpenPortal,
  onExplorePortals,
}: BasicSGTXProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const clock = useSyncExternalStore(subscribeClock, getClockSnapshot, getClockServerSnapshot);

  // Close menus on outside click / Escape
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setAboutOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const closeMenus = useCallback(() => setOpenMenu(null), []);

  const MENUS: MenuDef[] = [
    {
      label: "File",
      items: [
        { label: "Sign In…", action: () => onNavigate("/login") },
        { label: "Request Access…", action: () => onNavigate("/join") },
        { label: "Admin Console", action: () => onNavigate("/login?next=/admin"), separatorBefore: true },
        { label: "Exit to Modern UI", action: onSwitchToModern, separatorBefore: true },
      ],
    },
    {
      label: "Portals",
      items: [
        { label: "Explore All 12 Portals…", action: onExplorePortals },
        ...PORTALS.map((p) => ({
          label: `${p.n}. ${p.name}`,
          action: () => onOpenPortal(p.n),
        })),
      ],
    },
    {
      label: "Trades",
      items: [
        {
          label: "New",
          sub: [
            { label: "Buyer's 13-Section Request", action: () => onOpenPortal(1) },
            { label: "Seller EXW Lock + Logistics", action: () => onOpenPortal(2) },
            { label: "Negotiation to Lock", action: () => onOpenPortal(1) },
          ],
        },
        { label: "Active Trades", action: () => onNavigate("/login?next=/trades") },
        { label: "USTN Lookup…", action: onExplorePortals },
        { label: "Distressed Cargo Monitor", action: () => onOpenPortal(3), separatorBefore: true },
      ],
    },
    {
      label: "Money",
      items: [
        {
          label: "ISO 20022",
          sub: [
            { label: "pain.001 — Credit Transfer" },
            { label: "camt.054 — Reconciliation" },
            { label: "SWIFT gpi Tracking" },
          ],
        },
        { label: "Bank Settlement Portal", action: () => onOpenPortal(8) },
        { label: "Private Financing (PFI)", action: () => onOpenPortal(9) },
        { label: "Money Overview", action: () => onNavigate("/login?next=/money"), separatorBefore: true },
      ],
    },
    {
      label: "Reports",
      items: [
        { label: "Trade Ledger (Loom)" },
        { label: "Governor Audit Log" },
        { label: "Reconciliation Proofs", separatorBefore: true },
        { label: "Jurisdiction Coverage — 35" },
        { label: "HS Code Registry — 4,479" },
      ],
    },
    {
      label: "View",
      items: [
        { label: "Switch to Modern UI", action: onSwitchToModern },
        {
          label: "Refresh (F5)",
          separatorBefore: true,
          action: () => {
            if (typeof window !== "undefined") window.location.reload();
          },
        },
      ],
    },
    {
      label: "Help",
      items: [{ label: "About SGTX…", action: () => setAboutOpen(true) }],
    },
  ];

  const clockLabel = clock || "\u00a0"; // keep status cell height before hydration

  return (
    <div
      ref={rootRef}
      className="flex-1 min-h-screen flex flex-col select-none"
      style={{ background: GRAY, fontFamily: FONT, fontSize: 11, color: "#000" }}
    >
      {/* ── Title bar ─────────────────────────────────────────────────────── */}
      <div
        className="flex items-center justify-between"
        style={{
          height: 26,
          background: "linear-gradient(90deg, #000080 0%, #1084d0 100%)",
          padding: "0 3px",
        }}
      >
        <div className="flex items-center gap-1.5" style={{ minWidth: 0 }}>
          <img
            src="/brand/jozour-sgtx-lockup-transparent.png"
            alt=""
            style={{ height: 15, width: 15, objectFit: "contain" }}
          />
          <span
            style={{
              color: WHITE,
              fontWeight: 700,
              fontSize: 11,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            SGTX — Sovereign Governed Trade Execution&nbsp;&nbsp;[v13.1]
          </span>
        </div>
        <div className="flex items-center flex-shrink-0">
          <TitleBarBtn glyph="_" title="Minimize" />
          <TitleBarBtn glyph="□" title="Maximize" />
          <TitleBarBtn glyph="×" title="Close — switch to Modern UI" onClick={onSwitchToModern} />
        </div>
      </div>

      {/* ── Menu bar ──────────────────────────────────────────────────────── */}
      <div
        className="flex items-center flex-wrap"
        style={{
          background: GRAY,
          borderBottom: `1px solid ${GRAY_DARK}`,
          padding: "1px 2px",
        }}
      >
        {MENUS.map((m) => (
          <Menu
            key={m.label}
            def={m}
            open={openMenu === m.label}
            anyOpen={openMenu !== null}
            onOpen={() => setOpenMenu(m.label)}
            onClose={closeMenus}
          />
        ))}
      </div>

      {/* ── Toolbar ───────────────────────────────────────────────────────── */}
      <div
        className="flex items-center gap-1.5 flex-wrap"
        style={{ padding: "4px", borderBottom: "1px solid #fff" }}
      >
        <WinButton label="Sign In" onClick={() => onNavigate("/login")} />
        <WinButton label="Request Access" onClick={() => onNavigate("/join")} />
        <div
          style={{
            width: 4,
            alignSelf: "stretch",
            margin: "2px",
            boxShadow: BEVEL_IN_THIN,
          }}
        />
        <WinButton label="Explore Portals" onClick={onExplorePortals} />
        <div style={{ flex: 1 }} />
        <WinButton
          label="⇄ Modern UI"
          onClick={onSwitchToModern}
          title="Switch back to the modern cinematic interface"
        />
      </div>

      {/* ── Content area ──────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto" style={{ padding: 12 }}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 max-w-[1200px] mx-auto">
          {/* Welcome */}
          <GroupBox legend="Welcome" style={{ gridColumn: "1 / -1" }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
              Global Trade. Governed. Settled. On Your Terms.
            </div>
            <p style={{ margin: 0, lineHeight: 1.6 }}>
              Sovereign Governed Trade Execution Infrastructure. Non-custodial.
              Non-marketplace. Constitutionally bound. Every irreversible action
              passes through the Governor. Trade without counterparties. Settle
              without custody. Govern without doubt.
            </p>
          </GroupBox>

          {/* Platform data — classic table */}
          <GroupBox legend="Platform Data">
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontFamily: FONT,
                fontSize: 11,
              }}
            >
              <tbody>
                {PLATFORM_STATS.map(([k, v], i) => (
                  <tr key={k} style={{ background: i % 2 ? "#ECE9E0" : WHITE }}>
                    <td
                      style={{
                        border: `1px solid ${GRAY_DARK}`,
                        padding: "3px 8px",
                        fontWeight: 600,
                      }}
                    >
                      {k}
                    </td>
                    <td
                      style={{
                        border: `1px solid ${GRAY_DARK}`,
                        padding: "3px 8px",
                        textAlign: "right",
                        fontVariantNumeric: "tabular-nums",
                        color: v === "0" ? "#008000" : "#000",
                        fontWeight: v === "0" ? 700 : 400,
                      }}
                    >
                      {v === "0" ? "0 (by design)" : v}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </GroupBox>

          {/* Why SGTX — pain / advantages */}
          <GroupBox legend="Why SGTX Exists">
            <div style={{ display: "grid", gap: 10 }}>
              <div>
                <div style={{ fontWeight: 700, color: "#800000", marginBottom: 4 }}>
                  ▼ The Pain
                </div>
                {PAIN_POINTS.map(([t, d]) => (
                  <div key={t} style={{ marginBottom: 6, lineHeight: 1.5 }}>
                    <span style={{ fontWeight: 600 }}>• {t}:</span> {d}
                  </div>
                ))}
              </div>
              <div>
                <div style={{ fontWeight: 700, color: NAVY, marginBottom: 4 }}>
                  ▼ The SGTX Advantage
                </div>
                {ADVANTAGES.map(([t, d]) => (
                  <div key={t} style={{ marginBottom: 6, lineHeight: 1.5 }}>
                    <span style={{ fontWeight: 600 }}>• {t}:</span> {d}
                  </div>
                ))}
              </div>
            </div>
          </GroupBox>

          {/* How it works — numbered list */}
          <GroupBox legend="How It Works — Three Governed Transitions">
            <ol style={{ margin: 0, paddingLeft: 22, lineHeight: 1.7 }}>
              {STEPS.map(([, t, d]) => (
                <li key={t} style={{ marginBottom: 4 }}>
                  <span style={{ fontWeight: 700 }}>{t}</span> — {d}
                </li>
              ))}
            </ol>
          </GroupBox>

          {/* Access panel */}
          <GroupBox legend="Access">
            <p style={{ margin: "0 0 8px", lineHeight: 1.5 }}>
              Request access to the constitutional operating system for global
              trade. One GTID, one USTN, zero custody, twelve purpose-built
              portals.
            </p>
            <div className="flex gap-2 flex-wrap">
              <WinButton label="Request Access…" onClick={() => onNavigate("/join")} />
              <WinButton label="Explore the 12 Portals…" onClick={onExplorePortals} />
              <WinButton label="Sign In…" onClick={() => onNavigate("/login")} />
            </div>
          </GroupBox>
        </div>
      </div>

      {/* ── Status bar ────────────────────────────────────────────────────── */}
      <div
        className="flex items-center gap-1 flex-wrap"
        style={{
          padding: "2px 3px",
          background: GRAY,
          borderTop: "1px solid #fff",
        }}
      >
        <StatusCell>SGTX v13.1</StatusCell>
        <StatusCell>User: Guest</StatusCell>
        <StatusCell style={{ color: "#008000" }}>Connection: Online</StatusCell>
        <StatusCell grow>Non-custodial · Governor-governed · Loom-audited</StatusCell>
        <StatusCell style={{ fontVariantNumeric: "tabular-nums" }}>{clockLabel}</StatusCell>
      </div>

      {/* ── About dialog (classic modal) ──────────────────────────────────── */}
      {aboutOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.25)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div style={{ width: 380, maxWidth: "90vw", background: GRAY, boxShadow: BEVEL_OUT, padding: 3 }}>
            {/* Dialog title bar */}
            <div
              className="flex items-center justify-between"
              style={{
                background: "linear-gradient(90deg, #000080, #1084d0)",
                padding: "2px 3px",
                marginBottom: 8,
              }}
            >
              <span style={{ color: WHITE, fontWeight: 700, fontSize: 11 }}>About SGTX</span>
              <TitleBarBtn glyph="×" title="Close" onClick={() => setAboutOpen(false)} />
            </div>
            <div style={{ padding: "4px 12px 12px", fontFamily: FONT, fontSize: 11, lineHeight: 1.7 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>
                SGTX — Sovereign Governed Trade Execution
              </div>
              <div>Version 13.1 · Blueprint v13.1 FINAL</div>
              <div style={{ marginTop: 8 }}>
                Non-custodial infrastructure for sovereign trade execution.
                Direct bank settlement via ISO 20022. AI-governed by
                constitutional policy.
              </div>
              <div style={{ marginTop: 8, color: "#404040" }}>
                12 portals · 5 freight modes · 35 jurisdictions · 0 funds in custody (by design)
              </div>
              <div style={{ marginTop: 8, color: "#808080" }}>
                © {new Date().getFullYear()} SGTX · Strictest-rule jurisdiction
              </div>
              <div style={{ textAlign: "center", marginTop: 14 }}>
                <WinButton label="OK" onClick={() => setAboutOpen(false)} style={{ minWidth: 72 }} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BasicSGTX;
