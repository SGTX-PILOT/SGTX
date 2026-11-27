"use client";

// ═══════════════════════════════════════════════════════════════════════════
// SGTX — 2026-11-18 Innovation Cycle surfaces
// ═══════════════════════════════════════════════════════════════════════════
//
// Five portal screens born from the consensus research cycle
// (docs/strategy/INNOVATION-ROADMAP-2026-11-18.md):
//
//   TrustNetworkScreen    — lights up THREE dark assets: trust-flywheel,
//                           party-standing (11-state machine) + TRI passport
//                           leaderboard. Tabs: trader-buyer, trader-seller.
//   ConsensusQuorumScreen — the cross-portal k-of-n consensus protocol:
//                           policies, network stats, per-trade quorum state,
//                           manual counterparty signoff. Tabs: buyer, LSP, bank.
//   FraudRadarScreen      — deterministic TBML graph radar (cycles, dual
//                           invoicing, value mismatch, phantom corroboration,
//                           velocity). Tabs: gov, bank, admin.
//   EsgCarbonScreen       — per-trade carbon ledger (SGTX-CARBON-2.0, ISO
//                           14083/GLEC-aligned, CBAM flags). Tabs: buyer,
//                           seller, ship.
//   AisLiveScreen         — live AIS vessel tracking from the :3006
//                           mini-service (wss://stream.aisstream.io). Tab: ship.
// ═══════════════════════════════════════════════════════════════════════════

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SectionHeader } from "@/components/sgtx/widgets";
import { fetchWithAuth, useSession } from "@/lib/cockpit/session";
import {
  Network, Gavel, Leaf, Radar, Ship as ShipIcon, Loader2, RefreshCw,
  ShieldCheck, AlertTriangle, CheckCircle2, Users, Anchor, TrendingUp,
  Fingerprint, CircleDot, Play, ChevronRight, Globe2, Landmark,
  // 2026-11-18 INNOVATION CYCLE 2 — icons for the N1–N10 engine screens.
  Route, Vault, Rewind, FileCheck, HandCoins, Sprout, ScrollText, Star,
} from "lucide-react";

// ============ helpers ============

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(+d) ? "—" : d.toLocaleString();
}

function quorumColor(met: boolean | null | undefined): string {
  if (met === true) return "#16a34a";
  if (met === false) return "#d97706";
  return "#6b7280";
}

function severityColor(sev: string): string {
  switch (sev) {
    case "CRITICAL": return "#dc2626";
    case "HIGH": return "#ea580c";
    case "MEDIUM": return "#d97706";
    case "LOW": return "#6b7280";
    default: return "#6b7280";
  }
}

function riskScoreColor(score: number): string {
  if (score >= 75) return "#dc2626";
  if (score >= 50) return "#ea580c";
  if (score >= 25) return "#d97706";
  return "#16a34a";
}

// ═══════════════════════════════════════════════════════════════════════════
// 1) TRUST NETWORK — flywheel + party-standing + TRI leaderboard
// ═══════════════════════════════════════════════════════════════════════════

export function TrustNetworkScreen({ tenantGtid }: { tenantGtid: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["trust-network", tenantGtid],
    queryFn: async () =>
      (await fetch(`/api/sgtx/trust-network?gtid=${encodeURIComponent(tenantGtid)}`)).json(),
  });

  if (isLoading) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">Loading trust network…</Card>;
  }

  const standing = data?.standing;
  const flywheel = data?.flywheel;
  const leaderboard: any[] = data?.leaderboard || [];

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Trust Network"
        subtitle="Trust Flywheel · 11-state Party Standing · TRI Passport leaderboard — the platform's three trust engines, one network view"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Party standing (11-state machine over real Invoice history) */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Fingerprint className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">Your Financial Standing</h3>
            {standing && (
              <Badge
                variant="outline"
                className="text-[0.6rem] ml-auto"
                style={{
                  color: standing.onServiceHold ? "#dc2626" : "#16a34a",
                  borderColor: `${standing.onServiceHold ? "#dc2626" : "#16a34a"}55`,
                }}
              >
                {standing.state || "NO_HISTORY"}
              </Badge>
            )}
          </div>
          {standing ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Open invoices</p>
                  <p className="font-semibold">{standing.metrics?.openInvoices ?? "—"}</p>
                </div>
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Overdue</p>
                  <p className="font-semibold text-amber-500">{standing.metrics?.overdueInvoices ?? 0}</p>
                </div>
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Disputed</p>
                  <p className="font-semibold">{standing.metrics?.disputedInvoices ?? 0}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Total due (USD)</p>
                  <p className="font-semibold">{(standing.metrics?.totalOutstandingUsd ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Service hold</p>
                  <p className="font-semibold" style={{ color: standing.onServiceHold ? "#dc2626" : "#16a34a" }}>
                    {standing.onServiceHold ? "ON HOLD" : "CLEAR"}
                  </p>
                </div>
              </div>
              <p className="text-[0.6rem] text-muted-foreground leading-relaxed pt-1 border-t border-border">
                Standing is derived from your live Invoice history (payer buckets, overdue and
                disputed state). Holds gate new credit, dispatch and release actions platform-wide.
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No standing history for this tenant yet.</p>
          )}
        </Card>

        {/* Trust flywheel (7-layer moat engine) */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">Network Trust Flywheel</h3>
            {flywheel && (
              <Badge variant="outline" className="text-[0.6rem] ml-auto">
                {flywheel.status || "PLANNED"}
              </Badge>
            )}
          </div>
          {flywheel ? (
            <div className="space-y-2 text-xs">
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Events</p>
                  <p className="font-semibold">{flywheel.metrics?.tradeMemoryEvents ?? 0}</p>
                </div>
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Passports</p>
                  <p className="font-semibold">{flywheel.metrics?.trustPassports ?? 0}</p>
                </div>
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Graph nodes</p>
                  <p className="font-semibold">{flywheel.metrics?.graphNodes ?? 0}</p>
                </div>
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Graph edges</p>
                  <p className="font-semibold">{flywheel.metrics?.graphEdges ?? 0}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(flywheel.layers || []).map((l: any, i: number) => (
                  <Badge key={i} variant="outline" className="text-[0.55rem]">
                    {l.name || l.layer || l}
                  </Badge>
                ))}
              </div>
              <p className="text-[0.6rem] text-muted-foreground leading-relaxed pt-1 border-t border-border">
                The flywheel compounds with every completed trade: memory events feed TRI passports,
                passports densify the trade graph, and the graph deepens the moat.
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Flywheel status unavailable.</p>
          )}
        </Card>
      </div>

      {/* TRI passport leaderboard */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Network className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">TRI Passport Leaderboard</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{leaderboard.length} passports</Badge>
        </div>
        {leaderboard.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No trust passports issued in the network yet — passports generate from live trade history.
          </p>
        ) : (
          <div className="space-y-1.5">
            {leaderboard.map((p: any, i: number) => (
              <div key={i} className="flex items-center gap-3 p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors">
                <span className="text-[0.6rem] font-mono text-muted-foreground w-6">{`#${i + 1}`}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{p.legalName || p.tenantGtid}</p>
                  <p className="text-[0.55rem] text-muted-foreground font-mono truncate">{p.tenantGtid}</p>
                </div>
                <div className="hidden sm:flex items-center gap-1.5">
                  <div className="w-16 sm:w-24 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, (p.triScore || 0) / 10)}%`, background: "#16a34a" }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums">{p.triScore ?? 0}</span>
                </div>
                <Badge variant="outline" className="text-[0.55rem] hidden md:inline-flex">{p.triStatus || "—"}</Badge>
              </div>
            ))}
          </div>
        )}
        <p className="text-[0.6rem] text-muted-foreground mt-3 pt-2 border-t border-border">
          TRI = Trust & Reliability Index (0-1000) across settlement reliability, compliance health,
          documentation quality, financing performance and dispute resolution.
        </p>
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 2) CONSENSUS QUORUM — cross-portal k-of-n signoff protocol
// ═══════════════════════════════════════════════════════════════════════════

export function ConsensusQuorumScreen({ tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const [drillUstn, setDrillUstn] = useState("");
  const [signing, setSigning] = useState<string | null>(null);

  const { data: net } = useQuery({
    queryKey: ["consensus-net"],
    queryFn: async () => (await fetch("/api/sgtx/consensus")).json(),
  });

  const { data: trade, refetch: refetchTrade } = useQuery({
    queryKey: ["consensus-trade", drillUstn],
    queryFn: async () =>
      drillUstn ? (await fetch(`/api/sgtx/consensus?ustn=${encodeURIComponent(drillUstn)}`)).json() : null,
    enabled: !!drillUstn,
  });

  const sign = async (milestoneKey: string) => {
    if (!drillUstn) return;
    setSigning(milestoneKey);
    try {
      await fetchWithAuth("/api/sgtx/consensus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "signoff",
          ustn: drillUstn,
          milestoneKey,
          signerGtid: tenantGtid,
          note: "Corroborated from the consensus panel",
        }),
      });
      await refetchTrade();
      qc.invalidateQueries({ queryKey: ["consensus-net"] });
    } catch {
      /* surfaced by query refetch */
    } finally {
      setSigning(null);
    }
  };

  const stats = net?.stats;

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Cross-Portal Consensus Quorum"
        subtitle={`k-of-n multi-party signoff protocol — ${net?.mode === "BINDING" ? "BINDING mode (unmet quorum blocks advances)" : "ADVISORY mode (unilateral advances are surfaced, not blocked)"}`}
      />

      {/* Network stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Signoffs (30d)</p>
          <p className="text-lg font-semibold tabular-nums">{stats?.signoffsRecorded30d ?? 0}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Quorum-met advances</p>
          <p className="text-lg font-semibold tabular-nums text-green-600">{stats?.quorumMet30d ?? 0}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Unilateral advances</p>
          <p className="text-lg font-semibold tabular-nums text-amber-600">{stats?.unilateralAdvances30d ?? 0}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Avg quorum strength</p>
          <p className="text-lg font-semibold tabular-nums">{stats?.averageQuorumStrength ?? 100}%</p>
        </Card>
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Protocol mode</p>
          <p className={`text-lg font-semibold ${net?.mode === "BINDING" ? "text-red-500" : "text-muted-foreground"}`}>{net?.mode || "ADVISORY"}</p>
        </Card>
      </div>

      {/* Policies */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Quorum Policies</h3>
        </div>
        <div className="space-y-2">
          {(net?.policies || []).map((p: any) => (
            <div key={p.key} className="p-2.5 rounded-lg border border-border/50">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium">{p.label}</span>
                <code className="text-[0.55rem] text-muted-foreground">{p.key}</code>
                <div className="ml-auto flex gap-1">
                  {Object.entries(p.requires || {}).map(([bucket, n]: any) => (
                    <Badge key={bucket} variant="outline" className="text-[0.55rem]">{`${bucket} ×${n}`}</Badge>
                  ))}
                </div>
              </div>
              <p className="text-[0.6rem] text-muted-foreground mt-1 leading-relaxed">{p.description}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Recent quorum activity */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <CircleDot className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Recent Quorum Activity (30d)</h3>
        </div>
        {(stats?.recent || []).length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No milestone advances in the last 30 days — the quorum ledger populates from live trade
            activity (historical milestone confirmations count as implied signoffs).
          </p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {(stats?.recent || []).map((r: any, i: number) => (
              <button
                key={i}
                className="w-full flex items-center gap-2 p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors text-left"
                onClick={() => setDrillUstn(r.ustn)}
              >
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate w-40 sm:w-64">{r.ustn}</code>
                <span className="text-[0.6rem] hidden sm:inline">{r.milestoneKey}</span>
                <Badge
                  variant="outline"
                  className="text-[0.55rem] ml-auto"
                  style={{ color: quorumColor(r.met), borderColor: `${quorumColor(r.met)}55` }}
                >
                  {r.met ? `${r.signature} quorum` : `${r.signature} unilateral`}
                </Badge>
                <ChevronRight className="w-3 h-3 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Drill-down */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Gavel className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Trade Consensus State</h3>
        </div>
        <div className="flex gap-2 items-end mb-3">
          <div className="flex-1">
            <Label className="text-xs">USTN</Label>
            <Input
              value={drillUstn}
              onChange={(e) => setDrillUstn(e.target.value)}
              placeholder="SGTX-… (click any row above to drill in)"
              className="font-mono text-xs"
            />
          </div>
        </div>
        {drillUstn && (
          <>
            {trade?.error ? (
              <p className="text-xs text-red-400">{trade.error}</p>
            ) : trade ? (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="outline" className="text-[0.6rem]">{trade.tradeStatus}</Badge>
                  <Badge variant="outline" className="text-[0.6rem]" style={{ color: quorumColor(trade.consensusStrength >= 100) }}>
                    {`Consensus strength ${trade.consensusStrength ?? "—"}%`}
                  </Badge>
                </div>
                <div className="space-y-2">
                  {(trade.policies || []).map((p: any) => (
                    <div key={p.milestoneKey} className="p-2.5 rounded-lg border border-border/50">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium">{p.label}</span>
                        {p.reached && (
                          <Badge
                            variant="outline"
                            className="text-[0.55rem]"
                            style={{ color: quorumColor(p.met), borderColor: `${quorumColor(p.met)}55` }}
                          >
                            {p.met ? `${p.signature} ✓` : `${p.signature} pending`}
                          </Badge>
                        )}
                        {!p.reached && (
                          <Badge variant="outline" className="text-[0.55rem] text-muted-foreground">not reached</Badge>
                        )}
                        {p.reached && !p.met && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 ml-auto text-[0.6rem]"
                            disabled={signing === p.milestoneKey}
                            onClick={() => sign(p.milestoneKey)}
                          >
                            {signing === p.milestoneKey ? (
                              <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 mr-1" />
                            )}
                            Sign as {p.pendingRoles?.join("/") || "counterparty"}
                          </Button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {(p.buckets || []).map((b: any) => (
                          <Badge key={b.bucket} variant="outline" className="text-[0.55rem]"
                            style={{ color: quorumColor(b.met), borderColor: `${quorumColor(b.met)}44` }}>
                            {`${b.bucket} ${b.satisfied}/${b.required}`}
                            {b.signers.length > 0 && ` · ${(b.signers || []).map((s: any) => s.role).join("+")}`}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Loading trade consensus…</p>
            )}
          </>
        )}
        {!drillUstn && (
          <p className="text-xs text-muted-foreground">
            Enter a USTN or click a row above to inspect per-milestone quorum state and corroborate
            pending advances from this portal.
          </p>
        )}
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 3) FRAUD RADAR — deterministic TBML graph radar
// ═══════════════════════════════════════════════════════════════════════════

const PATTERN_META: Record<string, { label: string; desc: string }> = {
  CIRCULAR_TRADE: { label: "Circular Trade", desc: "Cycle in the buyer→seller graph — classic TBML value-transfer vehicle" },
  DUAL_INVOICE: { label: "Dual Invoicing", desc: "Near-duplicate invoice amounts between the same payer/payee pair" },
  VALUE_MISMATCH: { label: "Value Mismatch", desc: "Invoice totals deviate ≥50% from declared trade value (over/under-invoicing)" },
  PHANTOM_CORROBORATION: { label: "Phantom Corroboration", desc: "Departed shipments with zero customs and zero QC corroboration" },
  VELOCITY_ANOMALY: { label: "Velocity Anomaly", desc: "Trade-creation velocity far above the network mean (structuring)" },
};

export function FraudRadarScreen() {
  const qc = useQueryClient();
  const [scanning, setScanning] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["fraud-radar"],
    queryFn: async () => (await fetch("/api/sgtx/fraud-radar")).json(),
  });

  const runScan = async () => {
    setScanning(true);
    try {
      await fetchWithAuth("/api/sgtx/fraud-radar", { method: "POST" });
      qc.invalidateQueries({ queryKey: ["fraud-radar"] });
    } catch {
      /* surfaced by query refetch */
    } finally {
      setScanning(false);
    }
  };

  if (isLoading) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">Loading fraud radar…</Card>;
  }

  const scan = data?.scan;
  const findings: any[] = data?.findings || [];

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Trade Fraud Radar"
        subtitle="Deterministic TBML graph analytics — circular trades, dual invoicing, value mismatch, phantom corroboration, velocity anomalies. Zero-random scoring over live network data."
      />

      <div className="flex flex-wrap items-center gap-3">
        <Card className="p-4 flex items-center gap-4">
          <div className="relative w-20 h-20">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeWidth="10" className="text-muted" />
              <circle
                cx="50" cy="50" r="42" fill="none"
                stroke={scan ? riskScoreColor(scan.riskScore) : "#16a34a"}
                strokeWidth="10" strokeLinecap="round"
                strokeDasharray={`${(scan ? scan.riskScore : 0) * 2.6} 264`}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-xl font-bold tabular-nums">
              {scan ? scan.riskScore : 0}
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold">Network Risk Score</p>
            <p className="text-[0.6rem] text-muted-foreground">
              {scan ? `Scan ${scan.scanId}` : "No scan yet — run the first network scan"}
            </p>
            <p className="text-[0.6rem] text-muted-foreground">
              {scan ? fmtDate(scan.ranAt) : ""}
            </p>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3 flex-1 min-w-[220px]">
          <Card className="p-3">
            <p className="text-[0.6rem] text-muted-foreground">Findings</p>
            <p className="text-lg font-semibold tabular-nums">{scan?.findingsCount ?? 0}</p>
          </Card>
          <Card className="p-3">
            <p className="text-[0.6rem] text-muted-foreground">Trades scanned</p>
            <p className="text-lg font-semibold tabular-nums">{scan?.tradesScanned ?? 0}</p>
          </Card>
          <Card className="p-3">
            <p className="text-[0.6rem] text-muted-foreground">Tenants scanned</p>
            <p className="text-lg font-semibold tabular-nums">{scan?.tenantsScanned ?? 0}</p>
          </Card>
          <Card className="p-3 flex items-center">
            <Button size="sm" className="w-full h-full" onClick={runScan} disabled={scanning}>
              {scanning ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Radar className="w-3.5 h-3.5 mr-1.5" />}
              Run Network Scan
            </Button>
          </Card>
        </div>
      </div>

      {/* Findings */}
      <div className="space-y-2">
        {findings.length === 0 ? (
          <Card className="p-6 text-center text-xs text-muted-foreground">
            {scan
              ? "No TBML findings on the last scan — the network graph is clean across circular-trade, dual-invoice, value, corroboration and velocity checks."
              : "No scan has been run yet. Click \"Run Network Scan\" to execute the deterministic five-pattern analysis over live network data."}
          </Card>
        ) : (
          findings.map((f: any, i: number) => {
            const meta = PATTERN_META[f.pattern] || { label: f.pattern, desc: "" };
            return (
              <Card key={i} className="p-3">
                <div className="flex items-center gap-2 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" style={{ color: severityColor(f.severity) }} />
                  <span className="text-xs font-semibold">{meta.label}</span>
                  <Badge variant="outline" className="text-[0.55rem]" style={{ color: severityColor(f.severity), borderColor: `${severityColor(f.severity)}55` }}>
                    {f.severity} · {f.riskPoints} pts
                  </Badge>
                  {f.ustn && <code className="text-[0.55rem] text-muted-foreground font-mono ml-auto">{f.ustn.slice(0, 32)}</code>}
                </div>
                <p className="text-[0.65rem] text-foreground/85 leading-relaxed">{f.detail}</p>
              </Card>
            );
          })
        )}
      </div>

      {/* Pattern legend */}
      <Card className="p-3">
        <p className="text-[0.6rem] font-semibold mb-1.5 text-muted-foreground">Detection patterns (FATF TBML typology aligned)</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
          {Object.entries(PATTERN_META).map(([k, m]) => (
            <p key={k} className="text-[0.55rem] text-muted-foreground leading-relaxed">
              <span className="font-semibold text-foreground/80">{m.label}:</span> {m.desc}.
            </p>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 4) ESG CARBON LEDGER
// ═══════════════════════════════════════════════════════════════════════════

export function EsgCarbonScreen({ tenantGtid: _tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const [computing, setComputing] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["esg-ledger"],
    queryFn: async () => (await fetch("/api/sgtx/esg")).json(),
  });

  const compute = async () => {
    setComputing(true);
    try {
      await fetchWithAuth("/api/sgtx/esg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      qc.invalidateQueries({ queryKey: ["esg-ledger"] });
    } catch {
      /* surfaced by query refetch */
    } finally {
      setComputing(false);
    }
  };

  if (isLoading) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">Loading carbon ledger…</Card>;
  }

  const t = data?.totals;
  const entries: any[] = data?.entries || [];

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Carbon & ESG Ledger"
        subtitle="Per-trade transport + embedded emissions — SGTX-CARBON-2.0 (ISO 14083 / GLEC-aligned) with EU CBAM Annex I goods flags"
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Trades on ledger</p>
          <p className="text-lg font-semibold tabular-nums">{t?.trades ?? 0}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Transport CO2e (kg)</p>
          <p className="text-lg font-semibold tabular-nums">{(t?.totalTransportKg ?? 0).toLocaleString()}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Embedded CO2e (kg)</p>
          <p className="text-lg font-semibold tabular-nums">{(t?.totalProductionKg ?? 0).toLocaleString()}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">CBAM trades</p>
          <p className="text-lg font-semibold tabular-nums text-amber-600">{t?.cbamTrades ?? 0}</p>
        </Card>
        <Card className="p-3 flex items-center">
          <Button size="sm" className="w-full h-full" onClick={compute} disabled={computing}>
            {computing ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Play className="w-3.5 h-3.5 mr-1.5" />}
            {entries.length === 0 ? "Compute Ledger" : "Recompute Ledger"}
          </Button>
        </Card>
      </div>

      {(data?.byMode || []).length > 0 && (
        <Card className="p-3">
          <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">Emissions by transport mode</p>
          <div className="space-y-1.5">
            {(data?.byMode || []).map((m: any) => (
              <div key={m.mode} className="flex items-center gap-2">
                <span className="text-[0.65rem] font-medium w-16">{m.mode}</span>
                <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-green-600"
                    style={{ width: `${Math.min(100, (m.transportKg / Math.max(1, data.byMode[0].transportKg)) * 100)}%` }}
                  />
                </div>
                <span className="text-[0.65rem] tabular-nums w-28 text-right">{m.transportKg.toLocaleString()} kg · {m.trades} trades</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Leaf className="w-4 h-4 text-green-600" />
          <h3 className="font-semibold text-sm">Ledger Entries</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`intensity ${(t?.kgPerTonneShipped ?? 0).toLocaleString()} kg/t shipped`}</Badge>
        </div>
        {entries.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            The carbon ledger is empty — click "Compute Ledger" to calculate and persist per-trade
            emissions for every contracted/in-execution/delivered/settled trade using the canonical
            SGTX-CARBON-2.0 model.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {entries.map((e: any) => (
              <div key={e.ustn} className="p-2.5 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors">
                <div className="flex items-center gap-2">
                  <code className="text-[0.55rem] font-mono text-muted-foreground truncate">{e.ustn}</code>
                  <Badge variant="outline" className="text-[0.55rem]">{e.transportMode}</Badge>
                  <span className="text-[0.55rem] text-muted-foreground ml-auto">{e.originCountry} → {e.destCountry}</span>
                </div>
                <div className="flex items-center gap-2 mt-1 text-[0.65rem]">
                  <span className="tabular-nums font-semibold">{e.transportKg.toLocaleString()} kg transport</span>
                  {e.productionKg > 0 && (
                    <span className="tabular-nums text-muted-foreground">+ {e.productionKg.toLocaleString()} kg embedded</span>
                  )}
                  <span className="tabular-nums text-muted-foreground">{e.weightTons.toFixed(1)} t</span>
                  {e.cbamApplicable && (
                    <Badge variant="outline" className="text-[0.55rem] text-amber-500 border-amber-500/40 ml-auto">
                      CBAM · {e.cbamGood}
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-[0.6rem] text-muted-foreground mt-3 pt-2 border-t border-border">
          Transport = Scope 1+2+3 of moving the goods (IMO EEXI 2025 / IEA grid factors). Embedded =
          production emissions — the CBAM-relevant figure for EU-bound Annex I goods.
        </p>
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 5) AIS LIVE TRACKING — :3006 mini-service → wss://stream.aisstream.io
// ═══════════════════════════════════════════════════════════════════════════

export function AisLiveScreen() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["ais-vessels"],
    queryFn: async () => (await fetch("/api/sgtx/ais/vessels")).json(),
    refetchInterval: 15000,
    retry: false,
  });

  const vessels: any[] = data?.vessels || [];
  const connected: boolean = data?.connected === true;

  if (isLoading) {
    return <Card className="p-8 text-center text-sm text-muted-foreground">Connecting to AIS stream…</Card>;
  }

  if (error || data?.error) {
    return (
      <div className="space-y-4">
        <SectionHeader
          title="AIS Live Vessel Tracking"
          subtitle="Real-time positions from the always-on AIS mini-service (wss://stream.aisstream.io)"
        />
        <Card className="p-8 text-center">
          <Anchor className="w-8 h-8 mx-auto mb-3 text-amber-500" />
          <p className="text-sm font-medium">AIS mini-service unreachable</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto leading-relaxed">
            The live vessel feed (port 3006) is not responding. Start it with{" "}
            <code className="font-mono text-[0.6rem]">bun run dev</code> inside{" "}
            <code className="font-mono text-[0.6rem]">mini-services/ais-stream</code> — the feed
            auto-reconnects and this panel polls every 15 seconds.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="AIS Live Vessel Tracking"
        subtitle="Real-time positions from the always-on AIS mini-service (wss://stream.aisstream.io) · refreshes every 15s"
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Vessels tracked</p>
          <p className="text-lg font-semibold tabular-nums">{data?.count ?? vessels.length}</p>
        </Card>
        <Card className="p-3">
          <p className="text-[0.6rem] text-muted-foreground">Stream</p>
          <p className={`text-lg font-semibold ${connected ? "text-green-600" : "text-muted-foreground"}`}>
            {connected ? "LIVE" : "RECONNECTING"}
          </p>
        </Card>
        <Card className="p-3 col-span-2">
          <p className="text-[0.6rem] text-muted-foreground">Source</p>
          <p className="text-xs font-mono">wss://stream.aisstream.io → corridor boxes → :3006 → /api/sgtx/ais/vessels</p>
        </Card>
      </div>

      {vessels.length === 0 ? (
        <Card className="p-8 text-center text-xs text-muted-foreground">
          The DE↔EG corridor radar is warming up — the corridor boxes are live but no
          vessels have crossed them yet. The feed is always-on (no MMSI subscription
          needed) and this panel polls every 15 seconds as ships enter the boxes.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {vessels.map((v: any) => (
            <Card key={v.mmsi} className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <ShipIcon className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold">{v.name || `MMSI ${v.mmsi}`}</span>
                {v.watched && (
                  <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#16a34a", borderColor: "#16a34a55" }}>
                    WATCHED
                  </Badge>
                )}
                <Badge variant="outline" className="text-[0.55rem] ml-auto font-mono">{v.mmsi}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Position</p>
                  <p className="font-mono tabular-nums">{`${v.lat?.toFixed(4) || "—"}, ${v.lng?.toFixed(4) || "—"}`}</p>
                </div>
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">Speed / Heading</p>
                  <p className="font-mono tabular-nums">{`${v.speed?.toFixed(1) ?? "—"} kn / ${v.heading?.toFixed(0) ?? "—"}°`}</p>
                </div>
                {v.destination && (
                  <div className="col-span-2">
                    <p className="text-[0.6rem] text-muted-foreground">Destination</p>
                    <p className="font-mono text-[0.65rem]">{v.destination}</p>
                  </div>
                )}
                <div className="col-span-2">
                  <p className="text-[0.6rem] text-muted-foreground">Last position report</p>
                  <p className="text-[0.65rem]">{fmtDate(v.timestamp)}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// 2026-11-18 INNOVATION CYCLE 2 — N1–N10 engine surfaces
// ═══════════════════════════════════════════════════════════════════════════
//
// Ten portal screens born from the Cycle-2 engine build. Every engine lives on
// /api/sgtx/* behind session auth (all fetches go through fetchWithAuth) and
// every screen follows the Cycle-1 pattern: stats grid → list → per-trade
// drilldown → action buttons with query invalidation + loading/error/empty
// states.
//
//   TrustQuorumScreen       N1  trust-weighted quorum lanes (FAST/STANDARD/FULL)
//   FinancingAuctionScreen  N2  cargo-state-aware financing reverse auction
//   BpoFinalityScreen       N3  bank payment obligation finality (SIMULATION)
//   SagaScreen              N4  compensating transactions (3 sagas + journal)
//   CreditInsuranceScreen   N5  band-driven trade credit insurance quotes
//   DocComplianceScreen     N6  document rule battery + severity findings
//   EarlyPayScreen          N7  dynamic-discounting early-pay marketplace
//   AgriTraceScreen         N8  8-stage agri traceability chain
//   EblRulebookScreen       N9  MLETR/DSUA rulebook + custody simulation
//   ReputationScreen        N10 counterparty reputation vector + recompute
// ═══════════════════════════════════════════════════════════════════════════

// ============ Cycle-2 helpers ============

async function authGet(url: string): Promise<any> {
  const res = await fetchWithAuth(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.error) {
    throw new Error(body?.error || `HTTP ${res.status}`);
  }
  return body;
}

async function authPost(url: string, payload: unknown): Promise<any> {
  const res = await fetchWithAuth(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.error) {
    throw new Error(body?.error || `HTTP ${res.status}`);
  }
  return body;
}

function fmtUsd(n?: number | null): string {
  if (n === null || n === undefined || isNaN(+n)) return "—";
  return `$${(+n).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function fmtRequires(req?: Record<string, number> | null): string {
  if (!req) return "—";
  return Object.entries(req).map(([b, c]) => `${b} ×${c}`).join(" + ");
}

function laneColor(lane?: string): string {
  switch (lane) {
    case "FAST": return "#16a34a";
    case "STANDARD": return "#d97706";
    case "FULL": return "#dc2626";
    default: return "#6b7280";
  }
}

function riskBandColor(band?: string): string {
  switch (band) {
    case "LOW": return "#16a34a";
    case "MEDIUM": return "#d97706";
    case "HIGH": return "#ea580c";
    case "UNINSURABLE": return "#dc2626";
    default: return "#6b7280";
  }
}

function auctionStatusColor(status?: string): string {
  switch (status) {
    case "OPEN": return "#16a34a";
    case "AWARDED": return "#ca8a04";
    case "CANCELLED":
    case "EXPIRED": return "#6b7280";
    default: return "#6b7280";
  }
}

function bpoStatusColor(status?: string): string {
  switch (status) {
    case "PAID": return "#16a34a";
    case "OBLIGATED":
    case "IRREVOCABLE": return "#0891b2";
    case "PRECONDITION": return "#d97706";
    default: return "#6b7280";
  }
}

function matchStateColor(state?: string): string {
  switch (state) {
    case "MATCHED": return "#16a34a";
    case "MISMATCHED": return "#dc2626";
    default: return "#6b7280";
  }
}

function freshnessColor(state?: string): string {
  switch (state) {
    case "FRESH": return "#16a34a";
    case "FINAL": return "#0891b2";
    default: return "#6b7280";
  }
}

function stepStateColor(state?: string): string {
  switch (state) {
    case "EXECUTED": return "#16a34a";
    case "FAILED": return "#dc2626";
    case "PENDING": return "#d97706";
    default: return "#6b7280";
  }
}

function offerStatusColor(status?: string): string {
  switch (status) {
    case "OFFERED": return "#16a34a";
    case "ACCEPTED": return "#d97706";
    case "SETTLED": return "#0891b2";
    case "WITHDRAWN": return "#dc2626";
    default: return "#6b7280";
  }
}

function docSeverityColor(sev?: string): string {
  switch (sev) {
    case "ERROR": return "#dc2626";
    case "WARN": return "#d97706";
    default: return "#6b7280";
  }
}

function basisColor(basis?: string): string {
  switch (basis) {
    case "MLETR": return "#16a34a";
    case "ESIGN_UETA":
    case "SUB_NATIONAL": return "#d97706";
    default: return "#6b7280";
  }
}

function evidenceSourceColor(src?: string): string {
  switch (src) {
    case "PLATFORM": return "#16a34a";
    case "CALLER": return "#0891b2";
    case "DEMO_SEED": return "#d97706";
    default: return "#6b7280";
  }
}

function StatCard({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <Card className="p-3">
      <p className="text-[0.6rem] text-muted-foreground">{label}</p>
      <p className={`text-lg font-semibold tabular-nums ${tone || ""}`}>{value}</p>
    </Card>
  );
}

function LoadingCard({ label }: { label: string }) {
  return <Card className="p-8 text-center text-sm text-muted-foreground">{label}</Card>;
}

function EngineErrorCard({ message }: { message: string }) {
  return (
    <Card className="p-8 text-center">
      <AlertTriangle className="w-8 h-8 mx-auto mb-3 text-amber-500" />
      <p className="text-sm font-medium">Engine unreachable</p>
      <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto leading-relaxed">{message}</p>
    </Card>
  );
}

function SimBanner({ title, note }: { title: string; note: string }) {
  return (
    <Card className="p-3 border-amber-500/40 bg-amber-500/5">
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-amber-600">{title}</p>
          <p className="text-[0.65rem] text-muted-foreground leading-relaxed">{note}</p>
        </div>
      </div>
    </Card>
  );
}

function ActionFeedback({ error, message }: { error?: string | null; message?: string | null }) {
  if (!error && !message) return null;
  return (
    <div
      className={`text-[0.65rem] leading-relaxed rounded-lg border p-2 ${
        error ? "border-red-500/40 text-red-500" : "border-green-500/40 text-green-600"
      }`}
    >
      {error || message}
    </div>
  );
}

function UstnLoader({
  draft, setDraft, onLoad, placeholder, label = "USTN",
}: {
  draft: string;
  setDraft: (v: string) => void;
  onLoad: () => void;
  placeholder?: string;
  label?: string;
}) {
  return (
    <div className="flex gap-2 items-end mb-3">
      <div className="flex-1">
        <Label className="text-xs">{label}</Label>
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          className="font-mono text-xs"
        />
      </div>
      <Button size="sm" variant="outline" className="h-8" onClick={onLoad}>
        <ChevronRight className="w-3.5 h-3.5 mr-1" />
        Load
      </Button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N1) TRUST-WEIGHTED QUORUM LANES — dyad trust routes each trade into a
//     FAST / STANDARD / FULL lane that reshapes the k-of-n requirements.
// ═══════════════════════════════════════════════════════════════════════════

export function TrustQuorumScreen({ tenantGtid: _tenantGtid }: { tenantGtid: string }) {
  const { token } = useSession();
  const [draftUstn, setDraftUstn] = useState("");
  const [ustn, setUstn] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-trust-quorum-net"],
    queryFn: () => authGet("/api/sgtx/trust-quorum"),
    enabled: !!token,
  });

  const { data: trade, isLoading: tradeLoading, error: tradeError } = useQuery({
    queryKey: ["sgtx-trust-quorum-trade", ustn],
    queryFn: () => authGet(`/api/sgtx/trust-quorum?ustn=${encodeURIComponent(ustn)}`),
    enabled: !!ustn && !!token,
  });

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading trust-quorum lanes…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader
          title="Trust-Weighted Quorum Lanes"
          subtitle="N1 — dyad trust routes each BUYER×SELLER pair into a FAST / STANDARD / FULL quorum lane"
        />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const recent: any[] = stats?.recentActivity30d || [];
  const lanes = data?.laneDefinitions || {};
  const laneStats = stats?.laneCountsAllTrades || {};
  const avgByLane = stats?.averageDyadTrustByLane || {};
  const flywheelLayers: any[] = data?.flywheel?.layers || [];

  const loadTrade = (u: string) => {
    const v = u.trim();
    setDraftUstn(v);
    setUstn(v);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Trust-Weighted Quorum Lanes"
        subtitle="N1 — dyad trust (0–100) routes each BUYER×SELLER pair into a FAST / STANDARD / FULL lane; the lane re-shapes the k-of-n milestone requirements"
      />

      {/* Lane definitions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {(["FAST", "STANDARD", "FULL"] as const).map((lane) => (
          <Card key={lane} className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Route className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">{`${lane} lane`}</h3>
              <Badge
                variant="outline"
                className="text-[0.6rem] ml-auto"
                style={{ color: laneColor(lane), borderColor: `${laneColor(lane)}55` }}
              >
                {`${laneStats[lane] ?? 0} trades`}
              </Badge>
            </div>
            <p className="text-[0.65rem] text-muted-foreground leading-relaxed">{lanes[lane] || "—"}</p>
            <p className="text-[0.6rem] text-muted-foreground mt-2 pt-1.5 border-t border-border">
              {`Avg dyad trust on this lane: `}
              <span className="font-semibold tabular-nums">{avgByLane[lane] ?? "—"}</span>/100
            </p>
          </Card>
        ))}
      </div>

      {/* Network stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Trades on the network" value={stats?.tradesTotal ?? 0} />
        <StatCard label="Distinct dyads" value={stats?.distinctDyads ?? 0} />
        <StatCard label="Avg dyad trust" value={`${stats?.averageDyadTrust ?? 0}/100`} />
        <StatCard label="Trades w/ quorum activity" value={stats?.tradesWithQuorumActivity ?? 0} />
      </div>

      {/* Flywheel */}
      {flywheelLayers.length > 0 && (
        <Card className="p-3">
          <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">Trust flywheel feeding the lanes</p>
          <div className="flex flex-wrap gap-1.5">
            {flywheelLayers.map((l: any) => (
              <Badge
                key={l.code}
                variant="outline"
                className="text-[0.55rem]"
                style={{ color: l.status === "ACTIVE" ? "#16a34a" : "#6b7280", borderColor: l.status === "ACTIVE" ? "#16a34a44" : undefined }}
              >
                {`${l.code} · ${l.status}`}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {/* Recent activity */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <CircleDot className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Recent Lane Activity (30d)</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${recent.length} events`}</Badge>
        </div>
        {recent.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No quorum-lane activity in the last 30 days — signoffs and lane assignments appear here as
            trades advance through their milestones.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {recent.map((r: any, i: number) => (
              <button
                key={i}
                className="w-full flex items-center gap-2 p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors text-left"
                onClick={() => loadTrade(r.ustn)}
              >
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate w-40 sm:w-64">{r.ustn}</code>
                <span className="text-[0.6rem] hidden sm:inline truncate">{r.milestoneKey}</span>
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: laneColor(r.lane), borderColor: `${laneColor(r.lane)}55` }}>
                  {r.lane}
                </Badge>
                <Badge variant="outline" className="text-[0.55rem] ml-auto">{r.kind}</Badge>
                <span className="text-[0.55rem] text-muted-foreground hidden md:inline">{r.actorRole}</span>
                <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Per-trade drilldown */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Fingerprint className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Trade Lane Drilldown</h3>
        </div>
        <UstnLoader
          draft={draftUstn}
          setDraft={setDraftUstn}
          onLoad={() => setUstn(draftUstn.trim())}
          placeholder="SGTX-… (click any row above to drill in)"
        />
        {ustn && (
          tradeError ? (
            <p className="text-xs text-red-500">{(tradeError as Error).message}</p>
          ) : tradeLoading || !trade ? (
            <p className="text-xs text-muted-foreground">Loading trade lane state…</p>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-lg border border-border/50 bg-muted/20">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <Badge variant="outline" className="text-[0.6rem]">{trade.tradeStatus}</Badge>
                  <Badge variant="outline" className="text-[0.6rem]">{`phase ${trade.phase ?? "—"}`}</Badge>
                  <span className="text-[0.6rem] text-muted-foreground font-mono truncate hidden sm:inline">
                    {`${trade.buyerGtid || "—"} × ${trade.sellerGtid || "—"}`}
                  </span>
                  <Badge
                    variant="outline"
                    className="text-[0.6rem] ml-auto"
                    style={{ color: laneColor(trade.lane), borderColor: `${laneColor(trade.lane)}55` }}
                  >
                    {`${trade.lane || "—"} lane`}
                  </Badge>
                </div>
                <div className="flex items-start gap-3 flex-wrap sm:flex-nowrap">
                  <div className="min-w-0">
                    <p className="text-[0.6rem] text-muted-foreground">Dyad trust score</p>
                    <p className="text-2xl font-bold tabular-nums" style={{ color: riskBandColor(trade.dyadTrust?.band) }}>
                      {trade.dyadTrust?.score0to100 ?? "—"}
                      <span className="text-sm font-normal text-muted-foreground">/100</span>
                    </p>
                    <Badge
                      variant="outline"
                      className="text-[0.6rem] mt-1.5"
                      style={{ color: riskBandColor(trade.dyadTrust?.band), borderColor: `${riskBandColor(trade.dyadTrust?.band)}55` }}
                    >
                      {`${trade.dyadTrust?.band || "—"} band`}
                    </Badge>
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    {(trade.dyadTrust?.components || []).map((c: any) => (
                      <div key={c.key} className="flex items-center gap-2">
                        <span className="text-[0.55rem] w-32 truncate text-muted-foreground">{c.key}</span>
                        <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-green-600" style={{ width: `${Math.min(100, c.score || 0)}%` }} />
                        </div>
                        <span className="text-[0.55rem] tabular-nums text-muted-foreground w-24 text-right">
                          {`${c.score} · w${Math.round((c.weight || 0) * 100)}%`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                {(trade.dyadTrust?.explanation || []).slice(0, 2).map((line: string, i: number) => (
                  <p key={i} className="text-[0.6rem] text-muted-foreground leading-relaxed mt-2">{line}</p>
                ))}
              </div>

              <div className="space-y-2">
                {(trade.policies || []).map((p: any) => (
                  <div key={p.milestoneKey} className="p-2.5 rounded-lg border border-border/50">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium">{p.label}</span>
                      <code className="text-[0.55rem] text-muted-foreground">{p.milestoneKey}</code>
                      {p.fastLaneEligible && (
                        <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#16a34a", borderColor: "#16a34a55" }}>
                          FAST-LANE ELIGIBLE
                        </Badge>
                      )}
                      {p.reached ? (
                        <Badge
                          variant="outline"
                          className="text-[0.55rem] ml-auto"
                          style={{ color: quorumColor(p.met), borderColor: `${quorumColor(p.met)}55` }}
                        >
                          {p.met ? `${p.signature} quorum ✓` : `${p.signature} pending`}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[0.55rem] ml-auto text-muted-foreground">not reached</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[0.65rem] flex-wrap">
                      <span className="text-muted-foreground">original</span>
                      <code className="text-[0.55rem]">{fmtRequires(p.originalRequires)}</code>
                      <ChevronRight className="w-3 h-3 text-muted-foreground" />
                      <span className="text-muted-foreground">adjusted</span>
                      <code className="text-[0.55rem] font-semibold">{fmtRequires(p.adjustedRequires)}</code>
                      {(p.extraRequirements || []).map((x: any, xi: number) => (
                        <Badge key={xi} variant="outline" className="text-[0.55rem]" style={{ color: "#ea580c", borderColor: "#ea580c55" }}>
                          {`extra ${x?.bucket ?? "?"} +${x?.add ?? "?"} — ${x?.reason ?? ""}`}
                        </Badge>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {(p.buckets || []).map((b: any) => (
                        <Badge
                          key={b.bucket}
                          variant="outline"
                          className="text-[0.55rem]"
                          style={{ color: quorumColor(b.met), borderColor: `${quorumColor(b.met)}44` }}
                        >
                          {`${b.bucket} ${b.satisfied}/${b.required}`}
                          {b.signers?.length > 0 && ` · ${(b.signers || []).map((s: any) => s.role).join("+")}`}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
        {!ustn && (
          <p className="text-xs text-muted-foreground">
            Enter a USTN or click a row above to inspect the dyad trust score, its four weighted components
            and the original-vs-adjusted quorum requirements per milestone.
          </p>
        )}
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N2) FINANCING AUCTION — cargo-state-aware reverse auction. Buyers request
//     financing here; banks and private financiers bid APR with the cargo
//     state ladder adjusting the published spread.
// ═══════════════════════════════════════════════════════════════════════════

export function FinancingAuctionScreen({ tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const { token } = useSession();
  const [selectedAuctionId, setSelectedAuctionId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [openUstn, setOpenUstn] = useState("");
  const [openAmount, setOpenAmount] = useState("100000");
  const [openTenor, setOpenTenor] = useState("90");
  const [bidApr, setBidApr] = useState("6.0");
  const [bidFinancier, setBidFinancier] = useState(tenantGtid);
  const [bidAmount, setBidAmount] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-financing-auction"],
    queryFn: () => authGet("/api/sgtx/financing-auction"),
    enabled: !!token,
  });

  const auctions: any[] = data?.auctions || [];
  const selected =
    auctions.find((a: any) => a.auctionId === selectedAuctionId) ||
    auctions.find((a: any) => a.status === "OPEN") ||
    auctions[0] ||
    null;
  const selectedUstn: string = selected?.ustn || "";

  const { data: cargo } = useQuery({
    queryKey: ["sgtx-financing-auction-cargo", selectedUstn],
    queryFn: () => authGet(`/api/sgtx/financing-auction?ustn=${encodeURIComponent(selectedUstn)}`),
    enabled: !!selectedUstn && !!token,
  });

  const doAction = async (label: string, payload: Record<string, unknown>) => {
    setBusy(label);
    setActionError(null);
    setActionMsg(null);
    try {
      const resp = await authPost("/api/sgtx/financing-auction", payload);
      if (label === "open") {
        setActionMsg(`Auction ${resp?.auction?.auctionId || "—"} opened for ${resp?.auction?.ustn || "the trade"}.`);
      } else if (label === "bid") {
        setActionMsg(`Bid submitted on ${resp?.auction?.auctionId || payload.auctionId || "—"}${resp?.bid?.matchScore !== undefined ? ` · criteria fit ${resp.bid.matchScore}%` : ""}.`);
      } else if (label === "award") {
        setActionMsg(`Auction ${resp?.auction?.auctionId || payload.auctionId || "—"} awarded${resp?.auction?.winnerApr !== undefined && resp.auction.winnerApr !== null ? ` at ${resp.auction.winnerApr}% APR` : ""}.`);
      }
      await qc.invalidateQueries({ queryKey: ["sgtx-financing-auction"] });
      await qc.invalidateQueries({ queryKey: ["sgtx-financing-auction-cargo"] });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading financing auctions…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader
          title="Financing Auction"
          subtitle="N2 — cargo-state-aware reverse auction for trade finance"
        />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const ladder = data?.stateAdjustLadder || {};
  const cargoState = cargo?.cargoState;

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Financing Auction — Cargo-State-Aware Pricing"
        subtitle="N2 — reverse auction for trade finance: financiers bid APR, cargo state (QC / lab / customs / disputes / holds) adjusts the published spread in bps, best match score wins. Buyers request financing; banks and private financiers bid."
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Auctions" value={stats?.totalAuctions ?? 0} />
        <StatCard label="Open" value={stats?.open ?? 0} tone="text-green-600" />
        <StatCard label="Awarded" value={stats?.awarded ?? 0} tone="text-amber-600" />
        <StatCard label="Bids placed" value={stats?.totalBids ?? 0} />
        <StatCard label="Avg winning APR" value={`${stats?.avgWinningApr ?? 0}%`} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Requested volume" value={fmtUsd(stats?.totalRequestedVolumeUsd)} />
        <StatCard label="Awarded volume" value={fmtUsd(stats?.totalAwardedVolumeUsd)} />
        <StatCard label="Avg state adjust" value={`${(stats?.avgStateAdjustBps ?? 0) > 0 ? "+" : ""}${stats?.avgStateAdjustBps ?? 0} bps`} />
        <StatCard label="Pricing model" value={<span className="text-xs">{data?.pricingModel || "CARGO_STATE_AWARE"}</span>} />
      </div>

      {/* State-adjust ladder */}
      <Card className="p-3">
        <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">Cargo-state adjust ladder (bps off base APR)</p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(ladder).map(([k, v]: any) => (
            <Badge key={k} variant="outline" className="text-[0.55rem]" style={{ color: v < 0 ? "#16a34a" : "#dc2626", borderColor: v < 0 ? "#16a34a44" : "#dc262644" }}>
              {`${k}: ${v > 0 ? "+" : ""}${v} bps`}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Auction list */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Gavel className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Auction Book</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${auctions.length} auctions`}</Badge>
        </div>
        {auctions.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No financing auctions yet — buyers open auctions from the request side below; banks and private
            financiers then bid APR against the cargo state.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {auctions.map((a: any) => (
              <button
                key={a.auctionId}
                className={`w-full flex items-center gap-2 p-2 rounded-lg border transition-colors text-left ${
                  selected?.auctionId === a.auctionId ? "border-primary/40 bg-primary/5" : "border-border/50 hover:bg-muted/40"
                }`}
                onClick={() => setSelectedAuctionId(a.auctionId)}
              >
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate w-32">{a.auctionId}</code>
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate hidden sm:block w-40">{a.ustn}</code>
                <span className="text-[0.65rem] tabular-nums font-semibold">{fmtUsd(a.amountUsd)}</span>
                <span className="text-[0.55rem] text-muted-foreground hidden md:inline">{`${a.tenorDays ?? "—"}d`}</span>
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: (a.stateAdjustBps ?? 0) < 0 ? "#16a34a" : (a.stateAdjustBps ?? 0) > 0 ? "#dc2626" : "#6b7280" }}>
                  {`${(a.stateAdjustBps ?? 0) > 0 ? "+" : ""}${a.stateAdjustBps ?? 0} bps`}
                </Badge>
                <span className="text-[0.55rem] text-muted-foreground">{`${a.bidCount ?? (a.bids || []).length} bids`}</span>
                <Badge variant="outline" className="text-[0.55rem] ml-auto" style={{ color: auctionStatusColor(a.status), borderColor: `${auctionStatusColor(a.status)}55` }}>
                  {a.status}
                </Badge>
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Selected auction detail */}
      {selected && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <Landmark className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">{`Auction ${selected.auctionId}`}</h3>
            <Badge variant="outline" className="text-[0.6rem]" style={{ color: auctionStatusColor(selected.status), borderColor: `${auctionStatusColor(selected.status)}55` }}>
              {selected.status}
            </Badge>
            {selected.status === "AWARDED" && (
              <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#ca8a04", borderColor: "#ca8a0455" }}>
                {`won by ${selected.winnerGtid || "—"} @ ${selected.winnerApr ?? "—"}% APR · award score ${selected.awardScore ?? "—"}`}
              </Badge>
            )}
            <code className="text-[0.55rem] font-mono text-muted-foreground truncate ml-auto">{selected.ustn}</code>
          </div>
          <div className="text-[0.65rem] text-muted-foreground mb-3">
            {`Opened ${fmtDate(selected.openedAt)} · closes ${fmtDate(selected.closesAt)} · ${fmtUsd(selected.amountUsd)} over ${selected.tenorDays ?? "—"} days`}
          </div>

          {/* Bids table */}
          <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">Bids (match score = cargo-state alignment)</p>
          {(selected.bids || []).length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">No bids on this auction yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(selected.bids || []).map((b: any) => (
                <div key={b.id || b.financierGtid} className="p-2 rounded-lg border border-border/50">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-[0.55rem] font-mono truncate w-40">{b.financierGtid}</code>
                    <Badge variant="outline" className="text-[0.55rem]">{b.financierRole}</Badge>
                    <span className="text-[0.65rem] tabular-nums font-semibold ml-auto">{`${b.apr}% APR`}</span>
                    <span className="text-[0.65rem] tabular-nums text-muted-foreground">{fmtUsd(b.amountUsd)}</span>
                    <Badge variant="outline" className="text-[0.55rem] text-muted-foreground" title="Deterministic criteria-fit percentage (data only — awards are price-first per v21.3 DEF-005)">
                      {`criteria fit ${b.matchScore}%`}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-[0.55rem]"
                      style={{ color: b.status === "WON" ? "#16a34a" : b.status === "LOST" ? "#dc2626" : "#6b7280" }}
                    >
                      {b.status}
                    </Badge>
                  </div>
                  {b.conditions && <p className="text-[0.55rem] text-muted-foreground mt-1 leading-relaxed">{b.conditions}</p>}
                  <p className="text-[0.55rem] text-muted-foreground mt-0.5">{fmtDate(b.submittedAt)}</p>
                </div>
              ))}
            </div>
          )}

          {/* Cargo-state snapshot */}
          <p className="text-[0.6rem] font-semibold mb-2 mt-3 text-muted-foreground">Cargo-state snapshot (pricing inputs)</p>
          {!cargoState ? (
            <p className="text-xs text-muted-foreground py-2">Cargo state not captured for this auction.</p>
          ) : (
            <div className="space-y-2">
              <div className="text-[0.65rem]">
                <span className="font-medium">{cargoState?.trade?.commodity || "—"}</span>
                <span className="text-muted-foreground">{` · ${fmtUsd(cargoState?.trade?.tradeValueUsd)} · ${cargoState?.trade?.status || "—"} · health ${cargoState?.trade?.healthScore ?? "—"}`}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(cargoState?.qcVerdicts || []).map((q: any, i: number) => (
                  <Badge key={i} variant="outline" className="text-[0.55rem]" style={{ color: q.verdict === "PASS" ? "#16a34a" : "#dc2626", borderColor: q.verdict === "PASS" ? "#16a34a44" : "#dc262644" }}>
                    {`QC ${q.verdict}`}
                  </Badge>
                ))}
                {cargoState?.qcVerdicts?.length === 0 && (
                  <Badge variant="outline" className="text-[0.55rem] text-muted-foreground">QC no verdicts</Badge>
                )}
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: cargoState?.labCertified ? "#16a34a" : "#6b7280" }}>
                  {`LAB certified ×${cargoState?.labCertified ?? 0}`}
                </Badge>
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: cargoState?.customsState?.cleared ? "#16a34a" : "#d97706" }}>
                  {`CUSTOMS ${cargoState?.customsState?.held ? "HELD" : cargoState?.customsState?.cleared ? "CLEARED" : "—"}`}
                </Badge>
                {cargoState?.triBuyer != null && (
                  <Badge variant="outline" className="text-[0.55rem]">{`TRI buyer ${cargoState.triBuyer}`}</Badge>
                )}
                {cargoState?.triSeller != null && (
                  <Badge variant="outline" className="text-[0.55rem]">{`TRI seller ${cargoState.triSeller}`}</Badge>
                )}
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: cargoState?.invoiceHealth?.healthy ? "#16a34a" : "#d97706" }}>
                  {`invoices ${cargoState?.invoiceHealth?.paidCount ?? 0}/${cargoState?.invoiceHealth?.invoiceCount ?? 0} paid`}
                </Badge>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Open Auction</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Buyer side — request financing on a trade.</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">USTN</Label>
              <Input value={openUstn} onChange={(e) => setOpenUstn(e.target.value)} placeholder="SGTX-…" className="font-mono text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Amount (USD)</Label>
                <Input value={openAmount} onChange={(e) => setOpenAmount(e.target.value)} className="text-xs tabular-nums" />
              </div>
              <div>
                <Label className="text-xs">Tenor (days)</Label>
                <Input value={openTenor} onChange={(e) => setOpenTenor(e.target.value)} className="text-xs tabular-nums" />
              </div>
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === "open" || !openUstn.trim()}
              onClick={() =>
                doAction("open", {
                  action: "open",
                  ustn: openUstn.trim(),
                  amountUsd: Number(openAmount) || undefined,
                  tenorDays: Number(openTenor) || undefined,
                })
              }
            >
              {busy === "open" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Gavel className="w-3.5 h-3.5 mr-1.5" />}
              Open Auction
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Place Bid</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">
            {`Financier side — bids on ${selected?.auctionId || "—"}${selected?.status === "OPEN" ? " (OPEN)" : ""}.`}
          </p>
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Financier GTID</Label>
                <Input value={bidFinancier} onChange={(e) => setBidFinancier(e.target.value)} className="font-mono text-[0.65rem]" />
              </div>
              <div>
                <Label className="text-xs">APR %</Label>
                <Input value={bidApr} onChange={(e) => setBidApr(e.target.value)} className="text-xs tabular-nums" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Amount (USD)</Label>
              <Input
                value={bidAmount}
                onChange={(e) => setBidAmount(e.target.value)}
                placeholder={String(selected?.amountUsd ?? "")}
                className="text-xs tabular-nums"
              />
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === "bid" || !selected || selected.status !== "OPEN" || !bidFinancier.trim()}
              onClick={() =>
                doAction("bid", {
                  action: "bid",
                  auctionId: selected?.auctionId,
                  financierGtid: bidFinancier.trim(),
                  apr: Number(bidApr),
                  amountUsd: Number(bidAmount || selected?.amountUsd || 0),
                })
              }
            >
              {busy === "bid" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Landmark className="w-3.5 h-3.5 mr-1.5" />}
              Place Bid
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Award</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">
            {`Close ${selected?.auctionId || "—"} — best match score wins (needs ≥1 bid and OPEN status).`}
          </p>
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            disabled={busy === "award" || !selected || selected.status !== "OPEN" || (selected.bids || []).length === 0}
            onClick={() => doAction("award", { action: "award", auctionId: selected?.auctionId })}
          >
            {busy === "award" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />}
            Award Auction
          </Button>
          <p className="text-[0.55rem] text-muted-foreground mt-3 pt-2 border-t border-border leading-relaxed">
            Match score blends the bid APR against the cargo-state ladder (QC verdicts, lab certification,
            customs state, invoice health) and the trade's fraud-radar findings.
          </p>
        </Card>
      </div>

      <ActionFeedback error={actionError} message={actionMsg} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N3) BPO FINALITY — bank payment obligations matched against the milestone
//     vector with a finality cut-off. Deterministic SIMULATION surface.
// ═══════════════════════════════════════════════════════════════════════════

export function BpoFinalityScreen({ tenantGtid: _tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const { token } = useSession();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [createUstn, setCreateUstn] = useState("");
  const [createAmount, setCreateAmount] = useState("50000");
  const [createCutOff, setCreateCutOff] = useState("72");

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-bpo"],
    queryFn: () => authGet("/api/sgtx/bpo"),
    enabled: !!token,
  });

  const obligations: any[] = data?.obligations || [];
  const selected = obligations.find((o: any) => o.obligationId === selectedId) || obligations[0] || null;

  const doAction = async (label: string, payload: Record<string, unknown>) => {
    setBusy(label);
    setActionError(null);
    setActionMsg(null);
    try {
      const resp = await authPost("/api/sgtx/bpo", payload);
      if (label === "create") {
        setActionMsg(`Obligation ${resp?.obligation?.obligationId || resp?.obligationId || "—"} created (status ${resp?.obligation?.status || "PRECONDITION"}).`);
      } else if (label === "evaluate") {
        setActionMsg(`Data match evaluated: state ${resp?.obligation?.dataMatchState || resp?.dataMatchState || "—"} · score ${resp?.obligation?.matchScore ?? resp?.matchScore ?? "—"}.`);
      } else if (label === "obligate") {
        setActionMsg(`Obligation ${payload.obligationId || "—"} is now irrevocable (OBLIGATED).`);
      } else if (label === "settle") {
        setActionMsg(`Obligation ${payload.obligationId || "—"} settled — payment recorded (PAID).`);
      }
      await qc.invalidateQueries({ queryKey: ["sgtx-bpo"] });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading BPO obligations…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Bank Payment Obligation — Finality" subtitle="N3 — milestone-vector matched irrevocable payment obligations" />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const byStatus = stats?.byStatus || {};
  const byMatch = stats?.byDataMatchState || {};

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Bank Payment Obligation — Finality Engine"
        subtitle="N3 — BPOs match the milestone vector (delivery, customs, settlement stages) with an irrevocable finality cut-off"
      />

      <SimBanner
        title="SIMULATION — deterministic demo ledger"
        note="The BPO engine runs as a deterministic simulation over the demo milestone vector: obligation rows, match evidence and finality states are demo data, not a live SWIFT-connected instrument. Evaluate → Obligate → Settle walk the state machine end-to-end."
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Obligations" value={stats?.totalObligations ?? 0} />
        <StatCard label="Obligated USD" value={fmtUsd(stats?.obligatedUsd)} tone="text-cyan-600" />
        <StatCard label="Paid USD" value={fmtUsd(stats?.paidUsd)} tone="text-green-600" />
        <StatCard label="Open exposure USD" value={fmtUsd(stats?.openExposureUsd)} tone="text-amber-600" />
        <StatCard label="Avg match score" value={stats?.averageMatchScore ?? 0} />
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(byStatus).map(([s, n]: any) => (
            <Badge key={s} variant="outline" className="text-[0.55rem]" style={{ color: bpoStatusColor(s), borderColor: `${bpoStatusColor(s)}44` }}>
              {`${s} ×${n}`}
            </Badge>
          ))}
          <span className="mx-1 text-border">|</span>
          {Object.entries(byMatch).map(([s, n]: any) => (
            <Badge key={s} variant="outline" className="text-[0.55rem]" style={{ color: matchStateColor(s), borderColor: `${matchStateColor(s)}44` }}>
              {`match ${s} ×${n}`}
            </Badge>
          ))}
          <span className="ml-auto text-[0.55rem] text-muted-foreground">
            {`vector policies: ${(data?.mechanism?.vectorPolicies || []).join(" · ") || "—"} · cut-off ${data?.mechanism?.defaultCutOffHours ?? "—"}h`}
          </span>
        </div>
      </Card>

      {/* Obligation list */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Vault className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Obligation Book</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${obligations.length} obligations`}</Badge>
        </div>
        {obligations.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No BPO obligations yet — create one below against a trade USTN, then Evaluate → Obligate → Settle.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {obligations.map((o: any) => (
              <button
                key={o.obligationId}
                className={`w-full flex items-center gap-2 p-2 rounded-lg border transition-colors text-left ${
                  selected?.obligationId === o.obligationId ? "border-primary/40 bg-primary/5" : "border-border/50 hover:bg-muted/40"
                }`}
                onClick={() => setSelectedId(o.obligationId)}
              >
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate w-32">{o.obligationId}</code>
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate hidden sm:block w-40">{o.ustn}</code>
                <span className="text-[0.65rem] tabular-nums font-semibold">{fmtUsd(o.amountUsd)}</span>
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: bpoStatusColor(o.status), borderColor: `${bpoStatusColor(o.status)}55` }}>
                  {o.status}
                </Badge>
                <Badge variant="outline" className="text-[0.55rem] hidden sm:inline-flex" style={{ color: matchStateColor(o.dataMatchState), borderColor: `${matchStateColor(o.dataMatchState)}44` }}>
                  {o.dataMatchState}
                </Badge>
                {o.freshness && (
                  <Badge variant="outline" className="text-[0.55rem] ml-auto" style={{ color: freshnessColor(o.freshness.state), borderColor: `${freshnessColor(o.freshness.state)}44` }}>
                    {`${o.freshness.state}${typeof o.freshness.cutOffInHours === "number" ? ` ${o.freshness.cutOffInHours >= 0 ? "+" : ""}${o.freshness.cutOffInHours.toFixed(1)}h` : ""}`}
                  </Badge>
                )}
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Detail */}
      {selected && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">{`Obligation ${selected.obligationId}`}</h3>
            <Badge variant="outline" className="text-[0.6rem]" style={{ color: bpoStatusColor(selected.status), borderColor: `${bpoStatusColor(selected.status)}55` }}>
              {selected.status}
            </Badge>
            <Badge variant="outline" className="text-[0.6rem]" style={{ color: matchStateColor(selected.dataMatchState), borderColor: `${matchStateColor(selected.dataMatchState)}55` }}>
              {`data match ${selected.dataMatchState} · score ${selected.matchScore ?? "—"}`}
            </Badge>
            <code className="text-[0.55rem] font-mono text-muted-foreground truncate ml-auto">{selected.ustn}</code>
          </div>
          <div className="text-[0.65rem] text-muted-foreground mb-3">
            {`${fmtUsd(selected.amountUsd)} · created ${fmtDate(selected.createdAt)} · cut-off ${fmtDate(selected.cutOffAt)}${
              selected.paidAt ? ` · paid ${fmtDate(selected.paidAt)}` : ""
            }${selected.irrevocableAt ? ` · irrevocable ${fmtDate(selected.irrevocableAt)}` : ""}`}
          </div>
          {selected.freshness?.description && (
            <p className="text-[0.6rem] text-muted-foreground mb-3">{selected.freshness.description}</p>
          )}

          <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">Milestone vector (policy / required / met / signers)</p>
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {((selected.matchEvidence?.policies || []) as any[]).map((p: any) => (
              <div key={p.policy} className="p-2 rounded-lg border border-border/50">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium">{p.label || p.policy}</span>
                  <code className="text-[0.55rem] text-muted-foreground">{p.policy}</code>
                  <Badge variant="outline" className="text-[0.55rem] ml-auto" style={{ color: quorumColor(p.met), borderColor: `${quorumColor(p.met)}55` }}>
                    {`${p.signoffs}/${p.required} ${p.met ? "met ✓" : "unmet"}`}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {(p.buckets || []).map((b: any) => (
                    <Badge key={b.bucket} variant="outline" className="text-[0.55rem]" style={{ color: quorumColor(b.met), borderColor: `${quorumColor(b.met)}44` }}>
                      {`${b.bucket} ${b.satisfied}/${b.required}`}
                      {(b.signers || []).length > 0 && ` · ${(b.signers || []).join("+")}`}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
            {!selected.matchEvidence && (
              <p className="text-xs text-muted-foreground py-2">
                Not evaluated yet — run Evaluate to compute the milestone-vector match evidence for this obligation.
              </p>
            )}
          </div>
          {selected.matchEvidence?.evaluatedAt && (
            <p className="text-[0.6rem] text-muted-foreground mt-2 pt-1.5 border-t border-border">
              {`Match evidence evaluated ${fmtDate(selected.matchEvidence.evaluatedAt)} (snapshot ${fmtDate(selected.milestoneVector?.snapshotAt)} · trade ${selected.milestoneVector?.tradeStatus || "—"} phase ${selected.milestoneVector?.tradePhase ?? "—"}).`}
            </p>
          )}
        </Card>
      )}

      {/* Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Create Obligation</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Open a new BPO against a trade (defaults to the trade value).</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">USTN</Label>
              <Input value={createUstn} onChange={(e) => setCreateUstn(e.target.value)} placeholder="SGTX-…" className="font-mono text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Amount (USD)</Label>
                <Input value={createAmount} onChange={(e) => setCreateAmount(e.target.value)} className="text-xs tabular-nums" />
              </div>
              <div>
                <Label className="text-xs">Cut-off (hours)</Label>
                <Input value={createCutOff} onChange={(e) => setCreateCutOff(e.target.value)} className="text-xs tabular-nums" />
              </div>
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === "create" || !createUstn.trim()}
              onClick={() =>
                doAction("create", {
                  action: "create",
                  ustn: createUstn.trim(),
                  amountUsd: Number(createAmount) || undefined,
                  cutOffHours: Number(createCutOff) || undefined,
                })
              }
            >
              {busy === "create" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Vault className="w-3.5 h-3.5 mr-1.5" />}
              Create BPO
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Lifecycle</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">
            {`Acts on ${selected?.obligationId || "—"} (click a row above to switch).`}
          </p>
          <div className="grid grid-cols-3 gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy === "evaluate" || !selected || selected.status !== "PRECONDITION"}
              onClick={() => selected && doAction("evaluate", { action: "evaluate", obligationId: selected.obligationId })}
            >
              {busy === "evaluate" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
              Evaluate
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy === "obligate" || !selected || selected.dataMatchState !== "MATCHED" || selected.status !== "PRECONDITION"}
              onClick={() => selected && doAction("obligate", { action: "obligate", obligationId: selected.obligationId })}
            >
              {busy === "obligate" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />}
              Obligate
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy === "settle" || !selected || selected.status !== "OBLIGATED"}
              onClick={() => selected && doAction("settle", { action: "settle", obligationId: selected.obligationId })}
            >
              {busy === "settle" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />}
              Settle
            </Button>
          </div>
          <p className="text-[0.55rem] text-muted-foreground mt-3 pt-2 border-t border-border leading-relaxed">
            Evaluate recomputes the data match against the live milestone vector; Obligate turns a MATCHED
            obligation irrevocable (past the cut-off it can no longer become irrevocable); Settle records
            payment against an OBLIGATED row.
          </p>
        </Card>
      </div>

      <ActionFeedback error={actionError} message={actionMsg} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N4) SAGA ORCHESTRATOR — compensating transactions (customs rejection
//     rollback, settlement reversal, cold-chain breach) on the event spine.
// ═══════════════════════════════════════════════════════════════════════════

function SagaStepCard({ step }: { step: any }) {
  const state = stepStateColor(step.state);
  const payloadSummary =
    step.payload?.summary || (step.payload?.error ? step.payload.error : null);
  return (
    <div className="p-2.5 rounded-lg border border-border/50">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-medium">{step.label || step.stepKey}</span>
        <code className="text-[0.55rem] text-muted-foreground">{step.stepKey}</code>
        <Badge variant="outline" className="text-[0.55rem]" style={{ color: step.action === "COMPENSATE" ? "#d97706" : "#6b7280" }}>
          {step.action}
        </Badge>
        <Badge variant="outline" className="text-[0.55rem] ml-auto" style={{ color: state, borderColor: `${state}55` }}>
          {step.state}
        </Badge>
      </div>
      {step.summary && <p className="text-[0.6rem] text-muted-foreground mt-1 leading-relaxed">{step.summary}</p>}
      {payloadSummary && (
        <p className="text-[0.55rem] text-foreground/75 mt-1 leading-relaxed font-mono break-all">{payloadSummary}</p>
      )}
      {step.payload && !payloadSummary && (
        <p className="text-[0.55rem] text-muted-foreground mt-1 font-mono break-all">
          {JSON.stringify(step.payload).slice(0, 240)}
        </p>
      )}
      {step.executedAt && <p className="text-[0.55rem] text-muted-foreground mt-1">{fmtDate(step.executedAt)}</p>}
    </div>
  );
}

export function SagaScreen() {
  const qc = useQueryClient();
  const { token } = useSession();
  const [draftUstn, setDraftUstn] = useState("");
  const [ustn, setUstn] = useState("");
  const [sagaName, setSagaName] = useState("CUSTOMS_REJECTION_ROLLBACK");
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<any>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-saga"],
    queryFn: () => authGet("/api/sgtx/saga"),
    enabled: !!token,
  });

  const { data: tradeData, refetch: refetchTrade } = useQuery({
    queryKey: ["sgtx-saga-trade", ustn],
    queryFn: () => authGet(`/api/sgtx/saga?ustn=${encodeURIComponent(ustn)}`),
    enabled: !!ustn && !!token,
  });

  const runSaga = async () => {
    setRunning(true);
    setRunError(null);
    setRunResult(null);
    try {
      const resp = await authPost("/api/sgtx/saga", { action: "run", ustn: ustn.trim(), sagaName });
      setRunResult(resp);
      await refetchTrade();
      await qc.invalidateQueries({ queryKey: ["sgtx-saga"] });
    } catch (e) {
      setRunError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading saga registry…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Saga Compensation Orchestrator" subtitle="N4 — compensating transactions sealed on the canonical event spine" />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const registry: any[] = data?.registry || [];
  const recent: any[] = data?.recent || [];
  const runs: any[] = tradeData?.runs || [];

  const loadTrade = (u: string) => {
    const v = u.trim();
    setDraftUstn(v);
    setUstn(v);
    setRunResult(null);
    setRunError(null);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Saga Compensation Orchestrator"
        subtitle="N4 — compensating transactions for customs rejections, settlement failures and cold-chain breaches; real DB compensations with idempotent journal rows sealed on the canonical event spine"
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Sagas registered" value={stats?.sagasRegistered ?? registry.length} />
        <StatCard label="Trades touched" value={stats?.tradesTouched ?? 0} />
        <StatCard label="Steps executed" value={stats?.stepsExecuted ?? 0} tone="text-green-600" />
        <StatCard label="Steps failed" value={stats?.stepsFailed ?? 0} tone="text-red-600" />
        <StatCard label="Spine compensation events" value={stats?.spineCompensationEvents ?? 0} />
      </div>

      {/* Registry */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {registry.map((s: any) => (
          <Card key={s.name} className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Rewind className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">{s.label || s.name}</h3>
            </div>
            <p className="text-[0.65rem] text-muted-foreground leading-relaxed mb-2">{s.description}</p>
            <p className="text-[0.6rem] text-muted-foreground mb-2">
              <span className="font-semibold">Trigger:</span> {s.trigger?.description || "—"}
            </p>
            <div className="flex flex-wrap gap-1 mb-2">
              {(s.trigger?.eventTypes || []).map((t: string) => (
                <Badge key={t} variant="outline" className="text-[0.55rem]">{t}</Badge>
              ))}
            </div>
            <div className="space-y-1 border-t border-border pt-2">
              {(s.steps || []).map((st: any) => (
                <div key={st.key} className="flex items-start gap-1.5">
                  <Badge variant="outline" className="text-[0.5rem] mt-0.5 shrink-0" style={{ color: "#d97706", borderColor: "#d9770644" }}>
                    {st.action}
                  </Badge>
                  <div className="min-w-0">
                    <p className="text-[0.6rem] font-medium truncate">{st.label}</p>
                    <p className="text-[0.55rem] text-muted-foreground leading-relaxed">{st.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>

      {/* Recent runs */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <CircleDot className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Recent Runs (journal)</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${recent.length} runs`}</Badge>
        </div>
        {recent.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No saga runs journaled yet — run a saga against a trade below to execute and record its
            compensation steps.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {recent.map((r: any, i: number) => (
              <button
                key={i}
                className="w-full flex items-center gap-2 p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors text-left"
                onClick={() => loadTrade(r.ustn)}
              >
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate w-40 sm:w-64">{r.ustn}</code>
                <span className="text-[0.6rem] hidden sm:inline truncate">{r.sagaName}</span>
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: stepStateColor(r.executed > 0 ? "EXECUTED" : "SKIPPED") }}>
                  {`${r.executed} executed`}
                </Badge>
                {r.failed > 0 && (
                  <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#dc2626", borderColor: "#dc262644" }}>
                    {`${r.failed} failed`}
                  </Badge>
                )}
                <span className="text-[0.55rem] text-muted-foreground ml-auto hidden md:inline">{fmtDate(r.lastStepAt)}</span>
                <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Run a saga */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Play className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Run a Saga</h3>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 items-end mb-3">
          <div className="flex-1">
            <Label className="text-xs">USTN</Label>
            <Input
              value={draftUstn}
              onChange={(e) => setDraftUstn(e.target.value)}
              placeholder="SGTX-… (click any row above to drill in)"
              className="font-mono text-xs"
            />
          </div>
          <div className="w-full sm:w-72">
            <Label className="text-xs">Saga</Label>
            <Select value={sagaName} onValueChange={setSagaName}>
              <SelectTrigger className="text-xs">
                <SelectValue placeholder="Pick a saga" />
              </SelectTrigger>
              <SelectContent>
                {registry.map((s: any) => (
                  <SelectItem key={s.name} value={s.name}>{s.label || s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button size="sm" className="h-8" disabled={running || !draftUstn.trim()} onClick={runSaga}>
            {running ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Play className="w-3.5 h-3.5 mr-1.5" />}
            Run Saga
          </Button>
        </div>
        <ActionFeedback error={runError} message={null} />
        {runResult && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="outline" className="text-[0.6rem]" style={{ color: stepStateColor(runResult.outcome === "FAILED" ? "FAILED" : "EXECUTED") }}>
                {`outcome ${runResult.outcome}`}
              </Badge>
              <span className="text-[0.6rem] text-muted-foreground">{`${runResult.sagaName} on ${runResult.ustn} · ${fmtDate(runResult.finishedAt || runResult.startedAt)}`}</span>
            </div>
            {(runResult.steps || []).map((st: any, i: number) => (
              <SagaStepCard key={i} step={st} />
            ))}
          </div>
        )}
        {ustn && !runResult && (
          <div className="space-y-2">
            <p className="text-[0.6rem] font-semibold text-muted-foreground">{`Journaled runs for ${ustn}`}</p>
            {runs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No saga runs journaled for this trade yet.</p>
            ) : (
              runs.map((r: any, i: number) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium">{r.sagaName}</span>
                    <Badge variant="outline" className="text-[0.55rem]">{`${r.executed} executed · ${r.failed} failed · ${r.pending} pending`}</Badge>
                    <span className="text-[0.55rem] text-muted-foreground ml-auto">{fmtDate(r.lastStepAt)}</span>
                  </div>
                  {(r.steps || []).map((st: any, j: number) => (
                    <SagaStepCard key={j} step={st} />
                  ))}
                </div>
              ))
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N5) TRADE CREDIT INSURANCE — band-driven quotes from cargo state and
//     trust inputs; bind locks the premium for the shipment window.
// ═══════════════════════════════════════════════════════════════════════════

export function CreditInsuranceScreen({ tenantGtid: _tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const { token } = useSession();
  const [quoteUstn, setQuoteUstn] = useState("");
  const [coverage, setCoverage] = useState("90");
  const [busyQuote, setBusyQuote] = useState(false);
  const [busyBind, setBusyBind] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-credit-insurance"],
    queryFn: () => authGet("/api/sgtx/credit-insurance"),
    enabled: !!token,
  });

  const quote = async () => {
    setBusyQuote(true);
    setActionError(null);
    setActionMsg(null);
    try {
      const resp = await authPost("/api/sgtx/credit-insurance", {
        action: "quote",
        ustn: quoteUstn.trim(),
        coveragePercent: Number(coverage) || undefined,
      });
      setActionMsg(
        `Quote ${resp?.quote?.quoteId || "—"}: band ${resp?.quote?.riskBand || "—"} · premium ${fmtUsd(resp?.quote?.premiumUsd)} (${resp?.quote?.premiumRatePct ?? "—"}% of ${fmtUsd(resp?.quote?.tradeValueUsd)} at ${resp?.quote?.coveragePercent ?? "—"}% coverage).`,
      );
      await qc.invalidateQueries({ queryKey: ["sgtx-credit-insurance"] });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyQuote(false);
    }
  };

  const bind = async (quoteId: string) => {
    setBusyBind(quoteId);
    setActionError(null);
    setActionMsg(null);
    try {
      const resp = await authPost("/api/sgtx/credit-insurance", { action: "bind", quoteId });
      setActionMsg(`Quote ${quoteId} bound — cover locked${resp?.quote?.premiumUsd !== undefined ? ` at ${fmtUsd(resp.quote.premiumUsd)} premium` : ""}.`);
      await qc.invalidateQueries({ queryKey: ["sgtx-credit-insurance"] });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyBind(null);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading credit-insurance quotes…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Trade Credit Insurance" subtitle="N5 — band-driven quotes from cargo state + trust inputs" />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const quotes: any[] = data?.quotes || [];
  const byBand = stats?.byBand || {};

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Trade Credit Insurance"
        subtitle="N5 — cargo-state + trust-input banding drives quotes (LOW / MEDIUM / HIGH / UNINSURABLE); bind locks the premium for the shipment window"
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Quotes" value={stats?.totalQuotes ?? 0} />
        <StatCard label="Bound" value={stats?.boundCount ?? 0} tone="text-green-600" />
        <StatCard label="Bound premium USD" value={fmtUsd(stats?.boundPremiumUsd)} tone="text-green-600" />
        <StatCard label="Avg rate" value={`${stats?.avgRatePct ?? 0}%`} />
        <StatCard label="Avg trust input" value={stats?.avgTrustScoreInput ?? 0} />
      </div>

      <Card className="p-3">
        <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">Risk bands across the book</p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(byBand).map(([b, n]: any) => (
            <Badge key={b} variant="outline" className="text-[0.55rem]" style={{ color: riskBandColor(b), borderColor: `${riskBandColor(b)}44` }}>
              {`${b} ×${n}`}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Quotes */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Quote Book</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${quotes.length} quotes`}</Badge>
        </div>
        {quotes.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No credit-insurance quotes yet — request one below against a trade USTN; the engine bands the
            risk from cargo state and trust inputs.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {quotes.map((q: any) => (
              <div key={q.quoteId} className="p-2.5 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors">
                <div className="flex items-center gap-2 flex-wrap">
                  <code className="text-[0.55rem] font-mono text-muted-foreground">{q.quoteId}</code>
                  <code className="text-[0.55rem] font-mono text-muted-foreground truncate hidden sm:inline">{q.ustn}</code>
                  <Badge variant="outline" className="text-[0.55rem]" style={{ color: riskBandColor(q.riskBand), borderColor: `${riskBandColor(q.riskBand)}55` }}>
                    {q.riskBand}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="text-[0.55rem]"
                    style={{ color: q.status === "BOUND" ? "#16a34a" : q.status === "VOID" ? "#dc2626" : "#6b7280" }}
                  >
                    {q.status}
                  </Badge>
                  <span className="text-[0.65rem] tabular-nums ml-auto">{fmtUsd(q.tradeValueUsd)}</span>
                  <span className="text-[0.6rem] text-muted-foreground">{`${q.coveragePercent}% cover`}</span>
                  <span className="text-[0.65rem] tabular-nums font-semibold">{fmtUsd(q.premiumUsd)}</span>
                  <span className="text-[0.55rem] text-muted-foreground">{`${q.premiumRatePct ?? 0}%`}</span>
                  {q.status === "QUOTED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 text-[0.6rem]"
                      disabled={busyBind === q.quoteId}
                      onClick={() => bind(q.quoteId)}
                    >
                      {busyBind === q.quoteId ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <ShieldCheck className="w-3 h-3 mr-1" />}
                      Bind
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1 text-[0.55rem] text-muted-foreground flex-wrap">
                  <span>{`cargo state ${q.cargoStateScore ?? "—"} · trust ${q.trustScoreInput ?? "—"}`}</span>
                  {(q.exclusionsList || []).map((x: string) => (
                    <Badge key={x} variant="outline" className="text-[0.5rem] text-muted-foreground">{x}</Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Quote action */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <FileCheck className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Request Quote</h3>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 items-end">
          <div className="flex-1">
            <Label className="text-xs">USTN</Label>
            <Input value={quoteUstn} onChange={(e) => setQuoteUstn(e.target.value)} placeholder="SGTX-…" className="font-mono text-xs" />
          </div>
          <div className="w-full sm:w-40">
            <Label className="text-xs">Coverage % (1–100)</Label>
            <Input value={coverage} onChange={(e) => setCoverage(e.target.value)} className="text-xs tabular-nums" />
          </div>
          <Button size="sm" className="h-8" disabled={busyQuote || !quoteUstn.trim()} onClick={quote}>
            {busyQuote ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <FileCheck className="w-3.5 h-3.5 mr-1.5" />}
            Request Quote
          </Button>
        </div>
        <p className="text-[0.6rem] text-muted-foreground mt-3 pt-2 border-t border-border leading-relaxed">
          Banding: cargo-state score (QC verdicts, lab certification, customs state, disputes, holds) and
          trust inputs (TRI passports, party standing) combine into LOW / MEDIUM / HIGH / UNINSURABLE —
          UNINSURABLE trades get no coverage offer (pre-existing disputes and service holds are excluded).
        </p>
      </Card>

      <ActionFeedback error={actionError} message={actionMsg} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N6) DOCUMENT COMPLIANCE BATTERY — rule battery over the trade document
//     set with severity-tagged findings (expected vs actual).
// ═══════════════════════════════════════════════════════════════════════════

const DOC_TYPES = ["INVOICE", "BILL_OF_LADING", "CERT_OF_ORIGIN", "PACKING_LIST"] as const;

function DocFindingRow({ f }: { f: any }) {
  const c = docSeverityColor(f.severity);
  return (
    <div className="p-2 rounded-lg border border-border/50" style={{ borderLeft: `2px solid ${c}` }}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[0.6rem] font-semibold" style={{ color: c }}>{f.rule}</span>
        <Badge variant="outline" className="text-[0.5rem]" style={{ color: c, borderColor: `${c}44` }}>
          {f.severity}
        </Badge>
        <code className="text-[0.5rem] text-muted-foreground ml-auto">{f.field || "—"}</code>
      </div>
      <p className="text-[0.6rem] text-foreground/80 mt-1 leading-relaxed">{f.message}</p>
      {(f.expected || f.actual) && (
        <p className="text-[0.55rem] text-muted-foreground mt-1 font-mono">
          {`expected: ${f.expected ?? "—"} · actual: ${f.actual ?? "—"}`}
        </p>
      )}
    </div>
  );
}

export function DocComplianceScreen({ tenantGtid: _tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const { token } = useSession();
  const [draftUstn, setDraftUstn] = useState("");
  const [ustn, setUstn] = useState("");
  const [docType, setDocType] = useState<string>("ALL");
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<any>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-doc-compliance"],
    queryFn: () => authGet("/api/sgtx/doc-compliance"),
    enabled: !!token,
  });

  const { data: trade, isLoading: tradeLoading, error: tradeError } = useQuery({
    queryKey: ["sgtx-doc-compliance-trade", ustn],
    queryFn: () => authGet(`/api/sgtx/doc-compliance?ustn=${encodeURIComponent(ustn)}`),
    enabled: !!ustn && !!token,
  });

  const runCheck = async () => {
    setChecking(true);
    setRunError(null);
    try {
      const resp = await authPost("/api/sgtx/doc-compliance", {
        action: "check",
        ustn: ustn.trim(),
        docType: docType === "ALL" ? undefined : docType,
      });
      setCheckResult(resp);
      await qc.invalidateQueries({ queryKey: ["sgtx-doc-compliance"] });
      await qc.invalidateQueries({ queryKey: ["sgtx-doc-compliance-trade"] });
    } catch (e) {
      setRunError(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading document compliance…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Document Compliance Battery" subtitle="N6 — rule battery over the trade document set" />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const recent: any[] = data?.recentChecks || [];
  const byDocType = stats?.byDocType || {};
  const severityTotals = stats?.severityTotals || {};

  const loadTrade = (u: string) => {
    const v = u.trim();
    setDraftUstn(v);
    setUstn(v);
    setCheckResult(null);
    setRunError(null);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Document Compliance Battery"
        subtitle="N6 — deterministic rule battery over invoices, bills of lading, certificates of origin and packing lists: scores, severity-tagged findings (expected vs actual), UBL / e-invoicing gaps"
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Checks" value={stats?.total ?? 0} />
        <StatCard label="Compliance rate" value={`${stats?.complianceRate ?? 0}%`} tone="text-green-600" />
        <StatCard label="Avg score" value={stats?.avgScore ?? 0} />
        <StatCard label="Trades covered" value={stats?.distinctTrades ?? 0} />
        <StatCard label="Last checked" value={<span className="text-xs">{fmtDate(stats?.lastCheckedAt)}</span>} />
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap gap-1.5 items-center">
          {Object.entries(byDocType).map(([t, v]: any) => (
            <Badge key={t} variant="outline" className="text-[0.55rem]">
              {`${t} ×${v.count} · avg ${v.avgScore}`}
            </Badge>
          ))}
          <span className="mx-1 text-border">|</span>
          {Object.entries(severityTotals).map(([s, n]: any) => (
            <Badge key={s} variant="outline" className="text-[0.55rem]" style={{ color: docSeverityColor(s), borderColor: `${docSeverityColor(s)}44` }}>
              {`${s} ×${n}`}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Recent checks */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <FileCheck className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Recent Checks</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${recent.length} checks`}</Badge>
        </div>
        {recent.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No document checks recorded yet — run the battery below against a trade USTN.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {recent.map((c: any, i: number) => (
              <button
                key={i}
                className="w-full flex items-center gap-2 p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors text-left"
                onClick={() => loadTrade(c.ustn)}
              >
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate w-40 sm:w-64">{c.ustn}</code>
                <Badge variant="outline" className="text-[0.55rem]">{c.docType}</Badge>
                <span className="text-[0.6rem] truncate hidden sm:inline">{c.docName}</span>
                <span className="text-[0.65rem] tabular-nums font-semibold ml-auto">{c.score}</span>
                <Badge
                  variant="outline"
                  className="text-[0.55rem]"
                  style={{ color: c.compliant ? "#16a34a" : "#dc2626", borderColor: c.compliant ? "#16a34a44" : "#dc262644" }}
                >
                  {c.compliant ? "COMPLIANT" : "NON-COMPLIANT"}
                </Badge>
                <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Per-trade check */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Run the Battery on a Trade</h3>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 items-end mb-3">
          <div className="flex-1">
            <Label className="text-xs">USTN</Label>
            <Input
              value={draftUstn}
              onChange={(e) => setDraftUstn(e.target.value)}
              placeholder="SGTX-… (click any row above to drill in)"
              className="font-mono text-xs"
            />
          </div>
          <div className="w-full sm:w-56">
            <Label className="text-xs">Document type</Label>
            <Select value={docType} onValueChange={setDocType}>
              <SelectTrigger className="text-xs">
                <SelectValue placeholder="All doc types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All doc types</SelectItem>
                {DOC_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button size="sm" className="h-8" disabled={checking || !ustn.trim()} onClick={runCheck}>
            {checking ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Play className="w-3.5 h-3.5 mr-1.5" />}
            Run Check
          </Button>
        </div>
        <ActionFeedback error={runError} message={null} />
        {checkResult && (
          <div className="space-y-2 mb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="outline" className="text-[0.6rem]">{`provider ${checkResult.provider || "RULE_BATTERY"}`}</Badge>
              <span className="text-[0.6rem] text-muted-foreground">
                {`checked ${(checkResult.checkedDocTypes || []).join(" · ") || "—"}`}
              </span>
              {checkResult.adjudication?.status && (
                <Badge variant="outline" className="text-[0.55rem] text-muted-foreground">
                  {`AI adjudication ${checkResult.adjudication.status}`}
                </Badge>
              )}
            </div>
            {(checkResult.results || []).map((r: any, i: number) => (
              <div key={i} className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="text-[0.55rem]">{r.docType}</Badge>
                  <span className="text-[0.6rem] truncate">{r.docName}</span>
                  <span className="text-[0.65rem] tabular-nums font-semibold ml-auto">{`score ${r.score}`}</span>
                  <Badge
                    variant="outline"
                    className="text-[0.55rem]"
                    style={{ color: r.compliant ? "#16a34a" : "#dc2626", borderColor: r.compliant ? "#16a34a44" : "#dc262644" }}
                  >
                    {r.compliant ? "COMPLIANT" : "NON-COMPLIANT"}
                  </Badge>
                </div>
                {(r.findings || []).length === 0 ? (
                  <p className="text-[0.6rem] text-muted-foreground pl-2">No findings — clean document.</p>
                ) : (
                  (r.findings || []).map((f: any, j: number) => <DocFindingRow key={j} f={f} />)
                )}
              </div>
            ))}
          </div>
        )}
        {ustn && (
          tradeError ? (
            <p className="text-xs text-red-500">{(tradeError as Error).message}</p>
          ) : tradeLoading || !trade ? (
            <p className="text-xs text-muted-foreground">Loading trade document state…</p>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap text-[0.65rem]">
                <Badge variant="outline" className="text-[0.6rem]">{trade.trade?.status || "—"}</Badge>
                <span className="text-muted-foreground">
                  {`${fmtUsd(trade.trade?.tradeValueUsd)} · ${trade.trade?.incoterm || "—"} · ${trade.trade?.originCountry || "—"} → ${trade.trade?.destCountry || "—"}`}
                </span>
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate hidden sm:inline">{`${trade.trade?.buyerGtid || "—"} × ${trade.trade?.sellerGtid || "—"}`}</code>
              </div>
              {(trade.checks || []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No checks journaled for this trade yet — run the battery above.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {(trade.checks || []).map((c: any, i: number) => (
                    <div key={i} className="p-2 rounded-lg border border-border/50">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-[0.55rem]">{c.docType}</Badge>
                        <span className="text-[0.6rem] truncate">{c.docName}</span>
                        <span className="text-[0.65rem] tabular-nums font-semibold ml-auto">{`score ${c.score}`}</span>
                        <Badge
                          variant="outline"
                          className="text-[0.55rem]"
                          style={{ color: c.compliant ? "#16a34a" : "#dc2626", borderColor: c.compliant ? "#16a34a44" : "#dc262644" }}
                        >
                          {c.compliant ? "COMPLIANT" : "NON-COMPLIANT"}
                        </Badge>
                        <span className="text-[0.55rem] text-muted-foreground">{fmtDate(c.checkedAt)}</span>
                      </div>
                      {(c.findings || []).slice(0, 2).map((f: any, j: number) => (
                        <p key={j} className="text-[0.55rem] text-muted-foreground mt-1 leading-relaxed">
                          <span className="font-semibold" style={{ color: docSeverityColor(f.severity) }}>{`${f.severity} ${f.rule}:`}</span>
                          {` ${f.message}`}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}
        {!ustn && (
          <p className="text-xs text-muted-foreground">
            Enter a USTN or click a check row above to load the trade's document set and run the battery —
            every finding carries its rule, severity, and expected-vs-actual field evidence.
          </p>
        )}
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N7) EARLY PAY — dynamic-discounting marketplace. Sellers list approved
//     invoices at a discount; funders advance cash ahead of the due date.
// ═══════════════════════════════════════════════════════════════════════════

export function EarlyPayScreen({ tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const { token } = useSession();
  const [draftUstn, setDraftUstn] = useState("");
  const [ustn, setUstn] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [offerDiscount, setOfferDiscount] = useState("1.0");
  const [offerDays, setOfferDays] = useState("30");
  const [offerInvoiceId, setOfferInvoiceId] = useState("");
  const [acceptOfferId, setAcceptOfferId] = useState("");
  const [funderGtid, setFunderGtid] = useState(tenantGtid);
  const [settleOfferId, setSettleOfferId] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-early-pay"],
    queryFn: () => authGet("/api/sgtx/early-pay"),
    enabled: !!token,
  });

  const { data: trade, isLoading: tradeLoading, error: tradeError } = useQuery({
    queryKey: ["sgtx-early-pay-trade", ustn],
    queryFn: () => authGet(`/api/sgtx/early-pay?ustn=${encodeURIComponent(ustn)}`),
    enabled: !!ustn && !!token,
  });

  const doAction = async (label: string, payload: Record<string, unknown>) => {
    setBusy(label);
    setActionError(null);
    setActionMsg(null);
    try {
      const resp = await authPost("/api/sgtx/early-pay", payload);
      if (label === "offer") {
        const o = resp?.offer;
        setActionMsg(`Offer ${o?.offerId || "—"} listed: ${fmtUsd(o?.faceUsd)} face at ${o?.discountPct ?? "—"}% discount → ${fmtUsd(o?.advanceUsd)} advance (${o?.aprEquivalent ?? "—"}% APR-equivalent).`);
      } else if (label === "accept") {
        const o = resp?.offer;
        setActionMsg(`Offer ${o?.offerId || payload.offerId || "—"} accepted by ${o?.funderGtid || payload.funderGtid || "—"} — advance ${fmtUsd(o?.advanceUsd)}.`);
      } else if (label === "settle") {
        setActionMsg(`Offer ${payload.offerId || "—"} settled — advance repaid at maturity, discount captured.`);
      }
      await qc.invalidateQueries({ queryKey: ["sgtx-early-pay"] });
      await qc.invalidateQueries({ queryKey: ["sgtx-early-pay-trade"] });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading early-pay marketplace…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Dynamic Discounting — Early Pay" subtitle="N7 — early invoice payment marketplace" />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const offers: any[] = data?.offers || [];
  const pricing = data?.pricingModel || {};
  const tradeOffers: any[] = trade?.offers || [];
  const sellable: any[] = trade?.sellableInvoices || [];

  const loadTrade = (u: string) => {
    const v = u.trim();
    setDraftUstn(v);
    setUstn(v);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Dynamic Discounting — Early Pay Marketplace"
        subtitle="N7 — sellers list approved invoices at a discount, funders advance cash ahead of the due date; APR-equivalent pricing from TRI risk + invoice-age ladders"
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Offers" value={stats?.totalOffers ?? 0} />
        <StatCard label="Listed face USD" value={fmtUsd(stats?.listedFaceUsd)} />
        <StatCard label="Open face USD" value={fmtUsd(stats?.openFaceUsd)} tone="text-green-600" />
        <StatCard label="Settled face USD" value={fmtUsd(stats?.settledFaceUsd)} tone="text-cyan-600" />
        <StatCard label="Avg APR equivalent" value={`${stats?.avgAprEquivalent ?? 0}%`} />
      </div>

      {/* Pricing model legend */}
      <Card className="p-3">
        <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">
          {`Pricing — base ${pricing.aprBasePct ?? "—"}% APR · discount floor ${pricing.discountFloorPct ?? "—"}% cap ${pricing.discountCapPct ?? "—"}% · days early ${pricing.daysEarly?.min ?? "–"}–${pricing.daysEarly?.max ?? "–"}`}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {(pricing.triRiskPremiumLadder || []).map((l: any, i: number) => (
            <Badge key={`tri-${i}`} variant="outline" className="text-[0.55rem]">{`TRI ${l.label} +${l.premiumPct}%`}</Badge>
          ))}
          {(pricing.agePremiumLadder || []).map((l: any, i: number) => (
            <Badge key={`age-${i}`} variant="outline" className="text-[0.55rem]">{`age ${l.label} +${l.premiumPct}%`}</Badge>
          ))}
        </div>
      </Card>

      {/* Offers table */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <HandCoins className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Offer Book</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${offers.length} offers`}</Badge>
        </div>
        {offers.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No early-pay offers listed yet — sellers list approved invoices below and funders accept them.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {offers.map((o: any) => (
              <div key={o.offerId} className="p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors">
                <div className="flex items-center gap-2 flex-wrap">
                  <code className="text-[0.55rem] font-mono text-muted-foreground">{o.offerId}</code>
                  <span className="text-[0.6rem] font-medium">{o.invoiceNumber || o.invoiceId}</span>
                  <code className="text-[0.55rem] font-mono text-muted-foreground truncate hidden lg:inline">{o.ustn}</code>
                  <Badge variant="outline" className="text-[0.55rem] ml-auto" style={{ color: offerStatusColor(o.status), borderColor: `${offerStatusColor(o.status)}55` }}>
                    {o.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 mt-1 text-[0.65rem] flex-wrap">
                  <span className="tabular-nums font-semibold">{fmtUsd(o.faceUsd)}</span>
                  <span className="text-muted-foreground">{`@ ${o.discountPct ?? "—"}% (−${fmtUsd(o.discountUsd)})`}</span>
                  <span className="tabular-nums text-muted-foreground">{`→ ${fmtUsd(o.advanceUsd)} advance`}</span>
                  <span className="tabular-nums">{`${o.aprEquivalent ?? "—"}% APR`}</span>
                  <span className="text-muted-foreground">{`${o.daysEarly ?? "—"}d early`}</span>
                  {o.funderGtid && <code className="text-[0.55rem] font-mono text-muted-foreground truncate">{`funder ${o.funderGtid}`}</code>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Per-trade drilldown */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Sprout className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Trade Receivables</h3>
        </div>
        <UstnLoader
          draft={draftUstn}
          setDraft={setDraftUstn}
          onLoad={() => loadTrade(draftUstn)}
          placeholder="SGTX-… — load a trade to see its sellable invoices and offers"
        />
        {ustn && (
          tradeError ? (
            <p className="text-xs text-red-500">{(tradeError as Error).message}</p>
          ) : tradeLoading || !trade ? (
            <p className="text-xs text-muted-foreground">Loading trade receivables…</p>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">{`Sellable invoices (${sellable.length})`}</p>
                {sellable.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">
                    No approved invoices with outstanding balance for this trade — offers need an APPROVED,
                    unpaid seller invoice.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {sellable.map((inv: any) => (
                      <div key={inv.id} className="p-2 rounded-lg border border-border/50">
                        <div className="flex items-center gap-2 flex-wrap text-[0.65rem]">
                          <span className="font-medium">{inv.number}</span>
                          <Badge variant="outline" className="text-[0.55rem]">{inv.status}</Badge>
                          <span className="tabular-nums font-semibold ml-auto">{fmtUsd(inv.outstandingUsd)}</span>
                          <span className="text-muted-foreground">{`due ${fmtDate(inv.dueDate)}`}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[0.55rem] text-muted-foreground">
                          <code className="font-mono truncate">{`payer ${inv.payerGtid}`}</code>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-5 text-[0.55rem] ml-auto"
                            disabled={busy === "offer" || !ustn}
                            onClick={() =>
                              doAction("offer", {
                                action: "offer",
                                ustn: ustn.trim(),
                                invoiceId: inv.id,
                                discountPct: Number(offerDiscount) || undefined,
                                daysEarly: Number(offerDays) || undefined,
                              })
                            }
                          >
                            {busy === "offer" ? <Loader2 className="w-2.5 h-2.5 mr-1 animate-spin" /> : <HandCoins className="w-2.5 h-2.5 mr-1" />}
                            List this invoice
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">{`Offers on this trade (${tradeOffers.length})`}</p>
                {tradeOffers.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">No early-pay offers for this trade yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {tradeOffers.map((o: any) => (
                      <div key={o.offerId} className="flex items-center gap-2 p-2 rounded-lg border border-border/50 text-[0.65rem] flex-wrap">
                        <code className="text-[0.55rem] font-mono text-muted-foreground">{o.offerId}</code>
                        <span className="tabular-nums">{`${fmtUsd(o.faceUsd)} @ ${o.discountPct ?? "—"}%`}</span>
                        <span className="tabular-nums text-muted-foreground">{`→ ${fmtUsd(o.advanceUsd)} · ${o.aprEquivalent ?? "—"}% APR`}</span>
                        <Badge variant="outline" className="text-[0.55rem] ml-auto" style={{ color: offerStatusColor(o.status), borderColor: `${offerStatusColor(o.status)}55` }}>
                          {o.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Card>

      {/* Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">List Offer</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Seller side — list a receivable at a discount.</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">USTN</Label>
              <Input value={ustn || draftUstn} onChange={(e) => setDraftUstn(e.target.value)} placeholder="SGTX-…" className="font-mono text-xs" />
            </div>
            <div>
              <Label className="text-xs">Invoice ID (optional — oldest approved invoice by default)</Label>
              <Input value={offerInvoiceId} onChange={(e) => setOfferInvoiceId(e.target.value)} className="font-mono text-[0.65rem]" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Discount %</Label>
                <Input value={offerDiscount} onChange={(e) => setOfferDiscount(e.target.value)} className="text-xs tabular-nums" />
              </div>
              <div>
                <Label className="text-xs">Days early</Label>
                <Input value={offerDays} onChange={(e) => setOfferDays(e.target.value)} className="text-xs tabular-nums" />
              </div>
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === "offer" || !(ustn || draftUstn).trim()}
              onClick={() =>
                doAction("offer", {
                  action: "offer",
                  ustn: (ustn || draftUstn).trim(),
                  invoiceId: offerInvoiceId.trim() || undefined,
                  discountPct: Number(offerDiscount) || undefined,
                  daysEarly: Number(offerDays) || undefined,
                })
              }
            >
              {busy === "offer" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <HandCoins className="w-3.5 h-3.5 mr-1.5" />}
              List Offer
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Accept Offer</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Funder side — advance the cash, lock the discount.</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">Offer ID</Label>
              <Input value={acceptOfferId} onChange={(e) => setAcceptOfferId(e.target.value)} placeholder="EPD-…" className="font-mono text-xs" />
            </div>
            <div>
              <Label className="text-xs">Funder GTID</Label>
              <Input value={funderGtid} onChange={(e) => setFunderGtid(e.target.value)} className="font-mono text-[0.65rem]" />
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === "accept" || !acceptOfferId.trim() || !funderGtid.trim()}
              onClick={() =>
                doAction("accept", {
                  action: "accept",
                  offerId: acceptOfferId.trim(),
                  funderGtid: funderGtid.trim(),
                })
              }
            >
              {busy === "accept" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Landmark className="w-3.5 h-3.5 mr-1.5" />}
              Accept Offer
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Settle Offer</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Close the loop — advance repaid, discount captured.</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">Offer ID</Label>
              <Input value={settleOfferId} onChange={(e) => setSettleOfferId(e.target.value)} placeholder="EPD-…" className="font-mono text-xs" />
            </div>
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              disabled={busy === "settle" || !settleOfferId.trim()}
              onClick={() => doAction("settle", { action: "settle", offerId: settleOfferId.trim() })}
            >
              {busy === "settle" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />}
              Settle Offer
            </Button>
            <p className="text-[0.55rem] text-muted-foreground mt-3 pt-2 border-t border-border leading-relaxed">
              Settlement repays the advance at the invoice due date: the seller received face-minus-discount
              early, the funder keeps the discount as the APR-equivalent return.
            </p>
          </div>
        </Card>
      </div>

      <ActionFeedback error={actionError} message={actionMsg} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N8) AGRI-TRACEABILITY CHAIN — 8-stage first-mile-to-customs chain with
//     evidence-linked events for HS 01–24 goods on MENA→EU corridors.
// ═══════════════════════════════════════════════════════════════════════════

const AGRI_STAGES = [
  "FARM_PLOT", "HARVEST", "COOLING", "PACKING", "TRANSPORT", "PORT", "EBL", "CUSTOMS",
] as const;

export function AgriTraceScreen({ tenantGtid: _tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const { token } = useSession();
  const [draftUstn, setDraftUstn] = useState("");
  const [ustn, setUstn] = useState("");
  const [stage, setStage] = useState<string>("TRANSPORT");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-agri-trace"],
    queryFn: () => authGet("/api/sgtx/agri-trace"),
    enabled: !!token,
  });

  const { data: trade, isLoading: tradeLoading, error: tradeError, refetch: refetchTrade } = useQuery({
    queryKey: ["sgtx-agri-trace-trade", ustn],
    queryFn: () => authGet(`/api/sgtx/agri-trace?ustn=${encodeURIComponent(ustn)}`),
    enabled: !!ustn && !!token,
  });

  const doAction = async (label: string, payload: Record<string, unknown>) => {
    setBusy(label);
    setActionError(null);
    setActionMsg(null);
    try {
      const resp = await authPost("/api/sgtx/agri-trace", payload);
      if (label === "seed") {
        setActionMsg(`Chain seeded for ${resp?.ustn || payload.ustn || "—"} — ${resp?.stages?.length ?? (resp?.events || []).length ?? "—"} stage events recorded.`);
      } else if (label === "record") {
        setActionMsg(`Stage ${payload.stage || "—"} recorded for ${payload.ustn || "—"}${resp?.event?.traceId ? ` (event ${resp.event.traceId})` : ""}.`);
      }
      await refetchTrade();
      await qc.invalidateQueries({ queryKey: ["sgtx-agri-trace"] });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading agri-trace chains…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Agri-Traceability Chain" subtitle="N8 — 8-stage first-mile-to-customs chain" />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const chains: any[] = data?.chains || [];
  const stageCoverage = stats?.stageCoverage || {};
  const corridors: any[] = stats?.corridors || [];

  const loadTrade = (u: string) => {
    const v = u.trim();
    setDraftUstn(v);
    setUstn(v);
  };

  const covered = (trade?.stages || []) as any[];
  const stageEvents = (s: string) => covered.find((x: any) => x.stage === s);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Agri-Traceability Chain"
        subtitle="N8 — first-mile to customs: 8-stage chain (FARM_PLOT → CUSTOMS) with evidence-linked events for HS 01–24 goods; MENA→EU corridor coverage"
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Agri trades" value={stats?.agriTradeCount ?? 0} />
        <StatCard label="Chains" value={stats?.chainsCount ?? 0} />
        <StatCard label="Events" value={stats?.eventsTotal ?? 0} />
        <StatCard label="Evidence-linked" value={`${stats?.evidenceLinkedPct ?? 0}%`} tone="text-green-600" />
        <StatCard label="MENA→EU trades" value={`${stats?.menaToEu?.trades ?? 0} (${stats?.menaToEu?.chains ?? 0} chains)`} />
      </div>

      {/* Stage coverage */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Route className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Stage Coverage (across chains)</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${stats?.fullFirstMileChains ?? 0} full first-mile chains`}</Badge>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {AGRI_STAGES.map((s) => {
            const cov = stageCoverage[s];
            return (
              <div key={s} className="p-2 rounded-lg border border-border/50">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[0.55rem] font-semibold">{s}</span>
                  <span className="text-[0.55rem] text-muted-foreground ml-auto tabular-nums">{`${cov?.chains ?? 0} chains`}</span>
                </div>
                <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-green-600" style={{ width: `${Math.min(100, cov?.pct ?? 0)}%` }} />
                </div>
                <p className="text-[0.55rem] text-muted-foreground mt-1 tabular-nums">{`${cov?.pct ?? 0}% covered`}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Corridors */}
      <Card className="p-3">
        <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">Corridors (trades / chains on corridor)</p>
        <div className="flex flex-wrap gap-1.5">
          {corridors.map((c: any) => (
            <Badge key={c.corridor} variant="outline" className="text-[0.55rem]" style={{ color: c.isMenaToEu ? "#16a34a" : "#6b7280", borderColor: c.isMenaToEu ? "#16a34a44" : undefined }}>
              {`${c.corridor} · ${c.trades} trades · ${c.withChain} chains${c.isMenaToEu ? " · MENA→EU" : ""}`}
            </Badge>
          ))}
        </div>
      </Card>

      {/* Chains list */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Sprout className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Chains</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${chains.length} chains`}</Badge>
        </div>
        {chains.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No agri chains yet — load a trade below and seed its 8-stage chain.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto">
            {chains.map((c: any) => (
              <button
                key={c.ustn}
                className="w-full flex items-center gap-2 p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors text-left flex-wrap"
                onClick={() => loadTrade(c.ustn)}
              >
                <code className="text-[0.55rem] font-mono text-muted-foreground truncate w-40 sm:w-64">{c.ustn}</code>
                <span className="text-[0.6rem] truncate hidden sm:inline flex-1">{c.commodity}</span>
                <Badge variant="outline" className="text-[0.55rem]">{c.corridor}</Badge>
                <span className="text-[0.55rem] text-muted-foreground">{`${(c.coveredStages || []).length}/8 stages`}</span>
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: c.firstMileComplete ? "#16a34a" : "#d97706" }}>
                  {c.firstMileComplete ? "first mile ✓" : "first mile gap"}
                </Badge>
                <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Per-trade drilldown */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Fingerprint className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Chain Drilldown</h3>
        </div>
        <UstnLoader
          draft={draftUstn}
          setDraft={setDraftUstn}
          onLoad={() => loadTrade(draftUstn)}
          placeholder="SGTX-… (click a chain above to drill in)"
        />
        {ustn && (
          tradeError ? (
            <p className="text-xs text-red-500">{(tradeError as Error).message}</p>
          ) : tradeLoading || !trade ? (
            <p className="text-xs text-muted-foreground">Loading chain state…</p>
          ) : !trade.hasChain ? (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {`No chain on this trade yet${trade.isAgriTrade ? " (agri trade — seed the chain below)" : " (non-agri trades do not trace)"}.`}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Trade context */}
              <div className="flex items-center gap-2 flex-wrap text-[0.65rem]">
                <span className="font-medium truncate">{trade.trade?.commodity || "—"}</span>
                <Badge variant="outline" className="text-[0.55rem]">{trade.trade?.hs || "—"}</Badge>
                <span className="text-muted-foreground">{`${trade.trade?.originPort || trade.trade?.originCountry || "—"} → ${trade.trade?.destPort || trade.trade?.destCountry || "—"}`}</span>
                {trade.trade?.coldChain && <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#0891b2", borderColor: "#0891b244" }}>COLD CHAIN</Badge>}
                {trade.trade?.menaToEu && <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#16a34a", borderColor: "#16a34a44" }}>MENA→EU</Badge>}
                <span className="text-muted-foreground ml-auto tabular-nums">{`${(trade.trade?.netWeightKg ?? 0).toLocaleString()} kg · ${fmtUsd(trade.trade?.tradeValueUsd)}`}</span>
              </div>

              {/* 8-stage rail */}
              <div className="grid grid-cols-4 md:grid-cols-8 gap-1.5">
                {AGRI_STAGES.map((s) => {
                  const st = stageEvents(s);
                  const has = !!st;
                  const n = (st?.events || []).length;
                  return (
                    <div
                      key={s}
                      className="p-1.5 rounded-lg border text-center"
                      style={{
                        borderColor: has ? "#16a34a55" : "var(--border)",
                        background: has ? "#16a34a0d" : undefined,
                      }}
                    >
                      <p className="text-[0.5rem] font-semibold truncate">{s}</p>
                      <p className="text-[0.55rem] tabular-nums" style={{ color: has ? "#16a34a" : "#6b7280" }}>
                        {has ? `${n} event${n === 1 ? "" : "s"}` : "missing"}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Events list */}
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {covered.map((st: any) => (
                  <div key={st.stage} className="p-2.5 rounded-lg border border-border/50">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#16a34a", borderColor: "#16a34a44" }}>
                        {st.stage}
                      </Badge>
                      <span className="text-[0.55rem] text-muted-foreground">
                        {`${st.evidenceSummary?.eventCount ?? (st.events || []).length} events · ${st.evidenceSummary?.evidenceLinked ?? 0} evidence-linked`}
                      </span>
                      <div className="flex gap-1 ml-auto">
                        {(st.evidenceSummary?.sources || []).map((src: string) => (
                          <Badge key={src} variant="outline" className="text-[0.5rem]" style={{ color: evidenceSourceColor(src), borderColor: `${evidenceSourceColor(src)}44` }}>
                            {src}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1.5 mt-1.5">
                      {(st.events || []).map((e: any) => (
                        <div key={e.id || e.traceId} className="p-2 rounded-lg border border-border/50 bg-muted/20">
                          <div className="flex items-center gap-2 flex-wrap text-[0.6rem]">
                            <code className="text-[0.55rem] font-mono text-muted-foreground">{e.traceId}</code>
                            <code className="text-[0.55rem] font-mono text-muted-foreground truncate hidden sm:inline">{e.actorGtid}</code>
                            <span className="text-muted-foreground truncate">{e.location?.name || e.location?.locode || "—"}</span>
                            <Badge variant="outline" className="text-[0.5rem] ml-auto" style={{ color: evidenceSourceColor(e.payload?.source || e.payload?.evidenceSource), borderColor: `${evidenceSourceColor(e.payload?.source || e.payload?.evidenceSource)}44` }}>
                              {e.payload?.source || e.payload?.evidenceSource || "NONE"}
                            </Badge>
                            {e.evidenceRef && (
                              <Badge variant="outline" className="text-[0.5rem]" style={{ color: "#16a34a", borderColor: "#16a34a44" }}>
                                EVIDENCE
                              </Badge>
                            )}
                          </div>
                          <p className="text-[0.55rem] text-muted-foreground mt-1 font-mono break-all leading-relaxed">
                            {JSON.stringify(e.payload || {}).slice(0, 200)}
                          </p>
                          <p className="text-[0.55rem] text-muted-foreground mt-0.5">{fmtDate(e.recordedAt)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
        {!ustn && (
          <p className="text-xs text-muted-foreground">
            Enter a USTN or click a chain above to see the 8-stage rail, per-stage events with evidence
            references, and seed/record actions.
          </p>
        )}
      </Card>

      {/* Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Seed Chain</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">
            Populate the deterministic 8-stage demo chain for an agri trade (HS 01–24).
          </p>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <Label className="text-xs">USTN</Label>
              <Input value={ustn || draftUstn} onChange={(e) => setDraftUstn(e.target.value)} placeholder="SGTX-…" className="font-mono text-xs" />
            </div>
            <Button
              size="sm"
              className="h-8"
              disabled={busy === "seed" || !(ustn || draftUstn).trim()}
              onClick={() => doAction("seed", { action: "seed", ustn: (ustn || draftUstn).trim() })}
            >
              {busy === "seed" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Sprout className="w-3.5 h-3.5 mr-1.5" />}
              Seed Chain
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Record Stage</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Append a real event at a chosen stage (source CALLER).</p>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <Label className="text-xs">USTN</Label>
              <Input value={ustn || draftUstn} onChange={(e) => setDraftUstn(e.target.value)} placeholder="SGTX-…" className="font-mono text-xs" />
            </div>
            <div className="w-40">
              <Label className="text-xs">Stage</Label>
              <Select value={stage} onValueChange={setStage}>
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Stage" />
                </SelectTrigger>
                <SelectContent>
                  {AGRI_STAGES.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              className="h-8"
              disabled={busy === "record" || !(ustn || draftUstn).trim()}
              onClick={() => doAction("record", { action: "record", ustn: (ustn || draftUstn).trim(), stage })}
            >
              {busy === "record" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />}
              Record
            </Button>
          </div>
        </Card>
      </div>

      <ActionFeedback error={actionError} message={actionMsg} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N9) eBL RULEBOOK & CUSTODY — MLETR/DSUA provision mapping across 15
//     jurisdictions + a custody-chain simulation (eBL gate BLOCKED).
// ═══════════════════════════════════════════════════════════════════════════

const EBL_HOLDER_ROLES = ["SHIPPER", "CARRIER", "CONSIGNEE", "BANK", "CUSTOMS"] as const;

function EblEventRow({ e }: { e: any }) {
  const opColor =
    e.op === "OPEN" ? "#16a34a" : e.op === "TRANSFER" ? "#d97706" : e.op === "SURRENDER" ? "#dc2626" : "#6b7280";
  return (
    <div className="p-2 rounded-lg border border-border/50">
      <div className="flex items-center gap-2 flex-wrap text-[0.6rem]">
        <span className="text-[0.55rem] font-mono text-muted-foreground w-6">{`#${e.seq}`}</span>
        <Badge variant="outline" className="text-[0.55rem]" style={{ color: opColor, borderColor: `${opColor}55` }}>
          {e.op}
        </Badge>
        {e.actor && <code className="text-[0.55rem] font-mono text-muted-foreground truncate">{e.actor}</code>}
        {e.to && (
          <span className="text-[0.55rem] text-muted-foreground truncate">
            {`→ ${e.to.gtid || "—"} (${e.to.role || "—"})`}
          </span>
        )}
        <span className="text-[0.55rem] text-muted-foreground ml-auto">{fmtDate(e.at)}</span>
      </div>
      <p className="text-[0.55rem] mt-1 leading-relaxed">
        <span className="font-semibold">{e.provision || "—"}</span>
        {e.provisionTitle ? ` — ${e.provisionTitle}` : ""}
      </p>
      {e.note && <p className="text-[0.55rem] text-muted-foreground mt-1 leading-relaxed">{e.note}</p>}
    </div>
  );
}

export function EblRulebookScreen({ tenantGtid: _tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const { token } = useSession();
  const [draftUstn, setDraftUstn] = useState("");
  const [ustn, setUstn] = useState("");
  const [rulebook, setRulebook] = useState<string>("MLETR");
  const [openUstn, setOpenUstn] = useState("");
  const [transferCustodyId, setTransferCustodyId] = useState("");
  const [toGtid, setToGtid] = useState("");
  const [toRole, setToRole] = useState<string>("BANK");
  const [surrenderCustodyId, setSurrenderCustodyId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-ebl-rulebook"],
    queryFn: () => authGet("/api/sgtx/ebl-rulebook"),
    enabled: !!token,
  });

  const { data: trade, isLoading: tradeLoading, error: tradeError } = useQuery({
    queryKey: ["sgtx-ebl-rulebook-trade", ustn],
    queryFn: () => authGet(`/api/sgtx/ebl-rulebook?ustn=${encodeURIComponent(ustn)}`),
    enabled: !!ustn && !!token,
  });

  const doAction = async (label: string, payload: Record<string, unknown>) => {
    setBusy(label);
    setActionError(null);
    setActionMsg(null);
    try {
      const resp = await authPost("/api/sgtx/ebl-rulebook", payload);
      if (label === "open") {
        setActionMsg(`Custody ${resp?.custody?.custodyId || "—"} opened on ${resp?.custody?.ustn || payload.ustn || "—"} under ${resp?.custody?.rulebook || payload.rulebook || "—"} (simulation ledger row).`);
      } else if (label === "transfer") {
        setActionMsg(`Custody ${payload.custodyId || "—"} transferred to ${payload.toGtid || "—"} as ${payload.toRole || "—"} — TRANSFER event appended with provision citation.`);
      } else if (label === "surrender") {
        setActionMsg(`Custody ${payload.custodyId || "—"} surrendered — exclusive control released (simulation).`);
      }
      await qc.invalidateQueries({ queryKey: ["sgtx-ebl-rulebook"] });
      await qc.invalidateQueries({ queryKey: ["sgtx-ebl-rulebook-trade"] });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading eBL rulebook…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader title="eBL Rulebook & Custody" subtitle="N9 — MLETR/DSUA rulebook mapping + custody simulation" />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const snapshot = data?.snapshot || {};
  const jurisdictions: any[] = data?.jurisdictions || [];
  const rulebookMap: any[] = data?.rulebookMap || [];
  const records: any[] = data?.records || [];
  const stats = data?.stats || {};
  const recordStats = stats?.records || {};

  const loadTrade = (u: string) => {
    const v = u.trim();
    setDraftUstn(v);
    setUstn(v);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="eBL Rulebook & Custody Simulation"
        subtitle="N9 — MLETR/DSUA provision mapping across 15 jurisdictions + a custody-chain simulation (open → transfer → surrender) with a provision citation on every event"
      />

      <SimBanner
        title="SIMULATION — eBL issuance gate is BLOCKED"
        note="No authorized signed test eBL fixture ships with the TrustVC SDK (src/lib/sgtx/tradetrust is read-only verify). This surface is a RULEBOOK MAPPING + CUSTODY SIMULATION only: no electronic bill of lading is issued, transferred, surrendered or verified; custody rows are simulation ledger entries with no legal effect. Rulebook citations are research-snapshot artifacts and require counsel verification."
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="MLETR enactments" value={snapshot.mletrEnactments ?? 0} tone="text-green-600" />
        <StatCard label="Sub-national equivalence" value={snapshot.subNationalFunctionalEquivalence ?? 0} tone="text-amber-600" />
        <StatCard label="Custody records" value={recordStats.total ?? records.length} />
        <StatCard label="Active transfers" value={recordStats.activeTransfers ?? 0} tone="text-cyan-600" />
        <StatCard label="Surrenders" value={recordStats.surrenders ?? 0} tone="text-red-600" />
      </div>

      {/* Jurisdictions */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Globe2 className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Jurisdiction Snapshot (15)</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`verified ${snapshot.verifiedAt || "—"}`}</Badge>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-96 overflow-y-auto">
          {jurisdictions.map((j: any) => (
            <div key={j.code} className="p-2.5 rounded-lg border border-border/50">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-[0.55rem] font-mono">{j.code}</Badge>
                <span className="text-xs font-medium truncate">{j.name}</span>
                <Badge
                  variant="outline"
                  className="text-[0.5rem] ml-auto shrink-0"
                  style={{ color: basisColor(j.basis), borderColor: `${basisColor(j.basis)}44` }}
                >
                  {j.basis}
                </Badge>
              </div>
              <p className="text-[0.55rem] text-muted-foreground mt-1 leading-relaxed line-clamp-2">{j.instrument || "—"}</p>
              <p className="text-[0.5rem] text-muted-foreground">{`effective ${j.effective || "—"}`}</p>
            </div>
          ))}
        </div>
        <p className="text-[0.55rem] text-muted-foreground mt-3 pt-2 border-t border-border leading-relaxed">
          {snapshot.legalCaveat || "NOT counsel-verified — jurisdiction enactment status changes; confirm with qualified counsel per jurisdiction."}
        </p>
      </Card>

      {/* Rulebook map */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <ScrollText className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Rulebook Map (operation × provision)</h3>
        </div>
        <div className="space-y-1.5 max-h-96 overflow-y-auto">
          {rulebookMap.map((r: any, i: number) => (
            <div key={`${r.operation}-${r.rulebook}-${i}`} className="p-2.5 rounded-lg border border-border/50">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="text-[0.55rem] font-semibold">{r.operation}</Badge>
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: r.rulebook === "MLETR" ? "#16a34a" : "#0891b2", borderColor: r.rulebook === "MLETR" ? "#16a34a44" : "#0891b244" }}>
                  {r.rulebook}
                </Badge>
                <span className="text-[0.6rem] font-medium">{r.governingProvision}</span>
              </div>
              <p className="text-[0.55rem] text-muted-foreground mt-1 leading-relaxed">{r.provisionTitle}</p>
              <p className="text-[0.55rem] text-foreground/75 mt-1 leading-relaxed">{r.summary}</p>
              <p className="text-[0.5rem] text-muted-foreground mt-1 font-mono break-all leading-relaxed">{r.sgtxCustodyOperation}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Custody records */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <FileCheck className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Custody Records (simulation ledger)</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${records.length} records`}</Badge>
        </div>
        {records.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No custody records yet — open one below against a trade (simulation ledger row).
          </p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {records.map((r: any) => (
              <div key={r.custodyId} className="p-2.5 rounded-lg border border-border/50">
                <div className="flex items-center gap-2 flex-wrap">
                  <code className="text-[0.55rem] font-mono">{r.custodyId}</code>
                  <code className="text-[0.55rem] font-mono text-muted-foreground truncate hidden sm:inline">{r.ustn}</code>
                  <Badge variant="outline" className="text-[0.55rem]" style={{ color: r.rulebook === "MLETR" ? "#16a34a" : "#0891b2" }}>
                    {r.rulebook}
                  </Badge>
                  <span className="text-[0.6rem] text-muted-foreground truncate">{`holder ${r.holderGtid} (${r.holderRole})`}</span>
                  <Badge variant="outline" className="text-[0.55rem] ml-auto" style={{ color: r.transferable ? "#16a34a" : "#6b7280" }}>
                    {r.transferable ? "TRANSFERABLE" : "NOT TRANSFERABLE"}
                  </Badge>
                  {r.surrendered && (
                    <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#dc2626", borderColor: "#dc262644" }}>
                      SURRENDERED
                    </Badge>
                  )}
                </div>
                <div className="space-y-1.5 mt-2">
                  {(r.events || []).map((e: any, i: number) => (
                    <EblEventRow key={i} e={e} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Per-trade drilldown */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Fingerprint className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Trade Custody & Jurisdiction Readiness</h3>
        </div>
        <UstnLoader
          draft={draftUstn}
          setDraft={setDraftUstn}
          onLoad={() => loadTrade(draftUstn)}
          placeholder="SGTX-… (click any custody record above to drill in)"
        />
        {ustn && (
          tradeError ? (
            <p className="text-xs text-red-500">{(tradeError as Error).message}</p>
          ) : tradeLoading || !trade ? (
            <p className="text-xs text-muted-foreground">Loading trade custody state…</p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[trade.jurisdictionReadiness?.origin, trade.jurisdictionReadiness?.dest].map((jr: any, i: number) => (
                  <div key={i} className="p-2.5 rounded-lg border border-border/50">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{i === 0 ? "Origin" : "Destination"}</span>
                      <Badge variant="outline" className="text-[0.55rem] font-mono">{jr?.country || "—"}</Badge>
                      <Badge
                        variant="outline"
                        className="text-[0.55rem] ml-auto"
                        style={{ color: jr?.mletrReady ? "#16a34a" : "#6b7280" }}
                      >
                        {jr?.mletrReady ? "MLETR-READY" : (jr?.basis || "NOT_ENACTED")}
                      </Badge>
                    </div>
                    {jr?.instrument && (
                      <p className="text-[0.55rem] text-muted-foreground mt-1 leading-relaxed">{jr.instrument}</p>
                    )}
                    {jr?.caveat && (
                      <p className="text-[0.5rem] text-muted-foreground mt-1 leading-relaxed">{jr.caveat}</p>
                    )}
                  </div>
                ))}
              </div>
              <div>
                <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">{`Custodies on this trade (${(trade.custodies || []).length})`}</p>
                {(trade.custodies || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2">
                    No custody record on this trade — open one below (simulation).
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {(trade.custodies || []).map((r: any) => (
                      <div key={r.custodyId} className="p-2.5 rounded-lg border border-border/50">
                        <div className="flex items-center gap-2 flex-wrap text-[0.6rem]">
                          <code className="text-[0.55rem] font-mono">{r.custodyId}</code>
                          <Badge variant="outline" className="text-[0.55rem]" style={{ color: r.rulebook === "MLETR" ? "#16a34a" : "#0891b2" }}>
                            {r.rulebook}
                          </Badge>
                          <span className="text-muted-foreground truncate">{`holder ${r.holderGtid} (${r.holderRole})`}</span>
                          <Badge variant="outline" className="text-[0.55rem] ml-auto" style={{ color: r.transferable ? "#16a34a" : "#6b7280" }}>
                            {r.transferable ? "TRANSFERABLE" : "NOT TRANSFERABLE"}
                          </Badge>
                          {r.surrendered && (
                            <Badge variant="outline" className="text-[0.55rem]" style={{ color: "#dc2626", borderColor: "#dc262644" }}>
                              SURRENDERED
                            </Badge>
                          )}
                        </div>
                        <div className="space-y-1.5 mt-2">
                          {(r.events || []).map((e: any, i: number) => (
                            <EblEventRow key={i} e={e} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
        {!ustn && (
          <p className="text-xs text-muted-foreground">
            Enter a USTN or click a custody record above to see origin/destination jurisdiction readiness
            (MLETR enactment) and the trade's custody event chains.
          </p>
        )}
      </Card>

      {/* Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Open Custody</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Open a simulation custody record (holder = seller as SHIPPER).</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">USTN</Label>
              <Input value={openUstn || ustn || draftUstn} onChange={(e) => setOpenUstn(e.target.value)} placeholder="SGTX-…" className="font-mono text-xs" />
            </div>
            <div>
              <Label className="text-xs">Rulebook</Label>
              <Select value={rulebook} onValueChange={setRulebook}>
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Rulebook" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MLETR">MLETR (UNCITRAL)</SelectItem>
                  <SelectItem value="DSUA">DSUA (Digital Shipping Containers)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === "open" || !(openUstn || ustn || draftUstn).trim()}
              onClick={() =>
                doAction("open", {
                  action: "open",
                  ustn: (openUstn || ustn || draftUstn).trim(),
                  rulebook,
                })
              }
            >
              {busy === "open" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <ScrollText className="w-3.5 h-3.5 mr-1.5" />}
              Open Custody
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Transfer</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Append a TRANSFER event with a provision citation.</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">Custody ID</Label>
              <Input value={transferCustodyId} onChange={(e) => setTransferCustodyId(e.target.value)} placeholder="EBL-CUSTODY-…" className="font-mono text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">To GTID</Label>
                <Input value={toGtid} onChange={(e) => setToGtid(e.target.value)} placeholder="SGTX-…" className="font-mono text-[0.65rem]" />
              </div>
              <div>
                <Label className="text-xs">To role</Label>
                <Select value={toRole} onValueChange={setToRole}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Role" />
                  </SelectTrigger>
                  <SelectContent>
                    {EBL_HOLDER_ROLES.map((r) => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === "transfer" || !transferCustodyId.trim() || !toGtid.trim()}
              onClick={() =>
                doAction("transfer", {
                  action: "transfer",
                  custodyId: transferCustodyId.trim(),
                  toGtid: toGtid.trim(),
                  toRole,
                })
              }
            >
              {busy === "transfer" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <ChevronRight className="w-3.5 h-3.5 mr-1.5" />}
              Transfer
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Surrender</h3>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Release exclusive control (terminal operation).</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">Custody ID</Label>
              <Input value={surrenderCustodyId} onChange={(e) => setSurrenderCustodyId(e.target.value)} placeholder="EBL-CUSTODY-…" className="font-mono text-xs" />
            </div>
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              disabled={busy === "surrender" || !surrenderCustodyId.trim()}
              onClick={() => doAction("surrender", { action: "surrender", custodyId: surrenderCustodyId.trim() })}
            >
              {busy === "surrender" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />}
              Surrender
            </Button>
            <p className="text-[0.55rem] text-muted-foreground mt-3 pt-2 border-t border-border leading-relaxed">
              Transfers require a transferable, un-surrendered record and an existing destination tenant
              whose role is one of SHIPPER | CARRIER | CONSIGNEE | BANK | CUSTOMS.
            </p>
          </div>
        </Card>
      </div>

      <ActionFeedback error={actionError} message={actionMsg} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// N10) COUNTERPARTY REPUTATION — per-trade 1–5 votes roll up into a global
//      trust vector; iterative recompute with convergence diagnostics.
// ═══════════════════════════════════════════════════════════════════════════

const REPUTATION_ROLE_OPTIONS = ["COUNTERPARTY", "LOGISTICS", "FINANCIER", "LAB_QC", "CUSTOMS"] as const;

export function ReputationScreen({ tenantGtid }: { tenantGtid: string }) {
  const qc = useQueryClient();
  const { token } = useSession();
  const [draftGtid, setDraftGtid] = useState("");
  const [gtid, setGtid] = useState("");
  const [recomputeResult, setRecomputeResult] = useState<any>(null);
  const [voteUstn, setVoteUstn] = useState("");
  const [raterGtid, setRaterGtid] = useState(tenantGtid);
  const [rateeGtid, setRateeGtid] = useState("");
  const [role, setRole] = useState<string>("COUNTERPARTY");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["sgtx-reputation"],
    queryFn: () => authGet("/api/sgtx/reputation"),
    enabled: !!token,
  });

  const { data: vector, isLoading: vectorLoading, error: vectorError } = useQuery({
    queryKey: ["sgtx-reputation-vector", gtid],
    queryFn: () => authGet(`/api/sgtx/reputation?gtid=${encodeURIComponent(gtid)}`),
    enabled: !!gtid && !!token,
  });

  const doAction = async (label: string, payload: Record<string, unknown>) => {
    setBusy(label);
    setActionError(null);
    setActionMsg(null);
    try {
      const resp = await authPost("/api/sgtx/reputation", payload);
      if (label === "vote") {
        setActionMsg(`Vote recorded: ${payload.rating}★ as ${payload.role} on ${payload.ustn} (${payload.raterGtid} → ${payload.rateeGtid}).`);
      } else if (label === "recompute") {
        const r = resp?.result;
        setRecomputeResult(resp);
        setActionMsg(
          `Recomputed in ${r?.iterations ?? "—"} iterations · convergence ${r?.convergence ?? "—"} · ${r?.votesCount ?? "—"} votes from ${r?.voters ?? "—"} voters.`,
        );
      }
      await qc.invalidateQueries({ queryKey: ["sgtx-reputation"] });
      await qc.invalidateQueries({ queryKey: ["sgtx-reputation-vector"] });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (isLoading || (!data && !error)) {
    return <LoadingCard label="Loading reputation vectors…" />;
  }
  if (error) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Counterparty Reputation" subtitle="N10 — per-trade votes roll up into a global trust vector" />
        <EngineErrorCard message={(error as Error).message} />
      </div>
    );
  }

  const stats = data?.stats;
  const leaderboard: any[] = data?.leaderboard || [];
  const v = vector?.vector;

  const loadGtid = (g: string) => {
    const val = g.trim();
    setDraftGtid(val);
    setGtid(val);
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Counterparty Reputation"
        subtitle="N10 — per-trade 1–5 votes roll up into a global trust vector (iterative recompute with convergence diagnostics); participation derives from eligible trades"
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Votes" value={stats?.votesCount ?? 0} />
        <StatCard label="Voting tenants" value={stats?.votingTenants ?? 0} />
        <StatCard label="Participation rate" value={`${Math.round((stats?.participationRate ?? 0) * 100)}%`} tone="text-green-600" />
        <StatCard label="Avg rating" value={`${stats?.avgRating ?? 0}/5`} />
        <StatCard label="Rated tenants" value={stats?.ratedTenants ?? 0} />
      </div>

      {/* Leaderboard */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Star className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Trust Vector Leaderboard</h3>
          <Badge variant="outline" className="text-[0.6rem] ml-auto">{`${leaderboard.length} tenants`}</Badge>
        </div>
        {leaderboard.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4 text-center">
            No reputation vectors yet — cast votes on completed trades and recompute.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {leaderboard.map((p: any) => (
              <button
                key={p.tenantGtid}
                className="w-full flex items-center gap-3 p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors text-left"
                onClick={() => loadGtid(p.tenantGtid)}
              >
                <span className="text-[0.6rem] font-mono text-muted-foreground w-6">{`#${p.rank}`}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium truncate">{p.tenantName || p.tenantGtid}</p>
                  <p className="text-[0.55rem] text-muted-foreground font-mono truncate">{p.tenantGtid}</p>
                </div>
                <div className="hidden sm:flex items-center gap-1.5">
                  <div className="w-16 md:w-24 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-green-600" style={{ width: `${Math.min(100, p.score || 0)}%` }} />
                  </div>
                  <span className="text-xs font-semibold tabular-nums">{Math.round((p.score || 0) * 10) / 10}</span>
                </div>
                <span className="text-[0.55rem] text-muted-foreground hidden md:inline">{`${p.votesReceived} votes`}</span>
                <Badge variant="outline" className="text-[0.55rem]">{`${p.avgRating ?? "—"}★`}</Badge>
                <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        )}
      </Card>

      {/* Per-tenant vector */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Fingerprint className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm">Tenant Vector</h3>
        </div>
        <UstnLoader
          draft={draftGtid}
          setDraft={setDraftGtid}
          onLoad={() => loadGtid(draftGtid)}
          placeholder="SGTX-… (click a leaderboard row to drill in)"
          label="Tenant GTID"
        />
        {gtid && (
          vectorError ? (
            <p className="text-xs text-red-500">{(vectorError as Error).message}</p>
          ) : vectorLoading || !vector ? (
            <p className="text-xs text-muted-foreground">Loading tenant reputation vector…</p>
          ) : !v ? (
            <p className="text-xs text-muted-foreground">No vector for this tenant yet.</p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div>
                  <p className="text-[0.6rem] text-muted-foreground">{v.tenantName || v.tenantGtid}</p>
                  <p className="text-2xl font-bold tabular-nums" style={{ color: (v.globalScore || 0) >= 50 ? "#16a34a" : "#d97706" }}>
                    {Math.round((v.globalScore || 0) * 10) / 10}
                  </p>
                </div>
                <Badge variant="outline" className="text-[0.55rem] font-mono">{v.tenantGtid}</Badge>
                <Badge variant="outline" className="text-[0.55rem]" style={{ color: v.inTrustVector ? "#16a34a" : "#6b7280" }}>
                  {v.inTrustVector ? "IN TRUST VECTOR" : "NOT IN VECTOR"}
                </Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg border border-border/50">
                  <p className="text-[0.6rem] font-semibold mb-1.5 text-muted-foreground">As rater</p>
                  <p className="text-[0.65rem] tabular-nums">{`${v.asRater?.votesCast ?? 0} votes cast · avg ${v.asRater?.avgRatingGiven ?? "—"}★`}</p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {Object.entries(v.asRater?.perRole || {}).map(([r, d]: any) => (
                      <Badge key={r} variant="outline" className="text-[0.5rem]">{`${r} ×${d.votes}`}</Badge>
                    ))}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-border/50">
                  <p className="text-[0.6rem] font-semibold mb-1.5 text-muted-foreground">As ratee</p>
                  <p className="text-[0.65rem] tabular-nums">{`${v.asRatee?.votesReceived ?? 0} votes received · avg ${v.asRatee?.avgRatingReceived ?? "—"}★`}</p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {Object.entries(v.asRatee?.perRole || {}).map(([r, d]: any) => (
                      <Badge key={r} variant="outline" className="text-[0.5rem]">{`${r} ×${d.votes}`}</Badge>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <p className="text-[0.6rem] font-semibold mb-2 text-muted-foreground">Recent votes</p>
                <div className="space-y-1.5 max-h-72 overflow-y-auto">
                  {(v.recentVotes || []).map((rv: any, i: number) => (
                    <div key={i} className="p-2 rounded-lg border border-border/50">
                      <div className="flex items-center gap-2 flex-wrap text-[0.6rem]">
                        <Badge
                          variant="outline"
                          className="text-[0.5rem]"
                          style={{ color: rv.direction === "RECEIVED" ? "#16a34a" : "#6b7280" }}
                        >
                          {rv.direction}
                        </Badge>
                        <code className="text-[0.55rem] font-mono text-muted-foreground truncate">{rv.ustn}</code>
                        <Badge variant="outline" className="text-[0.5rem]">{rv.role}</Badge>
                        <span className="ml-auto tabular-nums">{`${rv.rating}★`}</span>
                        <span className="text-[0.55rem] text-muted-foreground">{fmtDate(rv.createdAt)}</span>
                      </div>
                      {rv.comment && <p className="text-[0.6rem] text-foreground/80 mt-1 leading-relaxed">{rv.comment}</p>}
                      <p className="text-[0.55rem] text-muted-foreground mt-0.5 truncate">{`counterparty: ${rv.counterpartyName || rv.counterpartyGtid || "—"}`}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )
        )}
        {!gtid && (
          <p className="text-xs text-muted-foreground">
            Enter a tenant GTID or click a leaderboard row to inspect its reputation vector: rater and ratee
            splits, per-role votes and the recent vote ledger.
          </p>
        )}
      </Card>

      {/* Vote + recompute */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Star className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">Cast a Vote</h3>
          </div>
          <p className="text-[0.6rem] text-muted-foreground mb-3">Rate a counterparty on a completed trade (1–5).</p>
          <div className="space-y-2">
            <div>
              <Label className="text-xs">USTN</Label>
              <Input value={voteUstn} onChange={(e) => setVoteUstn(e.target.value)} placeholder="SGTX-…" className="font-mono text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Rater GTID</Label>
                <Input value={raterGtid} onChange={(e) => setRaterGtid(e.target.value)} className="font-mono text-[0.65rem]" />
              </div>
              <div>
                <Label className="text-xs">Ratee GTID</Label>
                <Input value={rateeGtid} onChange={(e) => setRateeGtid(e.target.value)} placeholder="SGTX-…" className="font-mono text-[0.65rem]" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Role</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger className="text-xs">
                  <SelectValue placeholder="Role" />
                </SelectTrigger>
                <SelectContent>
                  {REPUTATION_ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Rating</Label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n} star${n === 1 ? "" : "s"}`}
                    className="p-1.5 rounded-lg border transition-colors"
                    style={{
                      borderColor: n <= rating ? "#ca8a04" : "var(--border)",
                      background: n <= rating ? "#ca8a040d" : undefined,
                    }}
                    onClick={() => setRating(n)}
                  >
                    <Star
                      className="w-4 h-4"
                      style={{ color: n <= rating ? "#ca8a04" : undefined }}
                      fill={n <= rating ? "#ca8a04" : "none"}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-xs">Comment (optional)</Label>
              <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Clean consignment, documents on time…" className="text-xs" />
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={busy === "vote" || !voteUstn.trim() || !raterGtid.trim() || !rateeGtid.trim()}
              onClick={() =>
                doAction("vote", {
                  action: "vote",
                  ustn: voteUstn.trim(),
                  raterGtid: raterGtid.trim(),
                  rateeGtid: rateeGtid.trim(),
                  role,
                  rating,
                  comment: comment.trim() || undefined,
                })
              }
            >
              {busy === "vote" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Star className="w-3.5 h-3.5 mr-1.5" />}
              Cast Vote
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <RefreshCw className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm">Recompute Vectors</h3>
          </div>
          <p className="text-[0.6rem] text-muted-foreground mb-3">
            Iterative aggregation (PageRank-style) over the vote graph until convergence — participation is
            tenants with eligible trades.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            disabled={busy === "recompute"}
            onClick={() => doAction("recompute", { action: "recompute" })}
          >
            {busy === "recompute" ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
            Recompute
          </Button>
          {recomputeResult?.result && (
            <div className="mt-3 space-y-2">
              <div className="grid grid-cols-2 gap-2 text-[0.65rem]">
                <div className="p-2 rounded-lg border border-border/50">
                  <p className="text-[0.55rem] text-muted-foreground">Iterations</p>
                  <p className="font-semibold tabular-nums">{recomputeResult.result.iterations ?? "—"}</p>
                </div>
                <div className="p-2 rounded-lg border border-border/50">
                  <p className="text-[0.55rem] text-muted-foreground">Convergence</p>
                  <p className="font-semibold tabular-nums">{recomputeResult.result.convergence ?? "—"}</p>
                </div>
                <div className="p-2 rounded-lg border border-border/50">
                  <p className="text-[0.55rem] text-muted-foreground">Votes</p>
                  <p className="font-semibold tabular-nums">{recomputeResult.result.votesCount ?? "—"}</p>
                </div>
                <div className="p-2 rounded-lg border border-border/50">
                  <p className="text-[0.55rem] text-muted-foreground">Voters</p>
                  <p className="font-semibold tabular-nums">{recomputeResult.result.voters ?? "—"}</p>
                </div>
              </div>
              <p className="text-[0.55rem] text-muted-foreground">{`computed ${fmtDate(recomputeResult.result.computedAt)}`}</p>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {Object.entries(recomputeResult.result.scores || {}).map(([g, s]: any) => (
                  <div key={g} className="flex items-center gap-2">
                    <code className="text-[0.55rem] font-mono text-muted-foreground truncate flex-1">{g}</code>
                    <div className="w-20 h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-green-600" style={{ width: `${Math.min(100, s)}%` }} />
                    </div>
                    <span className="text-[0.55rem] tabular-nums w-10 text-right">{Math.round(s * 10) / 10}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <ActionFeedback error={actionError} message={actionMsg} />
    </div>
  );
}
