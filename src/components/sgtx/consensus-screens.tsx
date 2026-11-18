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
import { SectionHeader } from "@/components/sgtx/widgets";
import { fetchWithAuth } from "@/lib/cockpit/session";
import {
  Network, Gavel, Leaf, Radar, Ship as ShipIcon, Loader2, RefreshCw,
  ShieldCheck, AlertTriangle, CheckCircle2, Users, Anchor, TrendingUp,
  Fingerprint, CircleDot, Play, ChevronRight, Globe2, Landmark,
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
          <p className="text-xs font-mono">wss://stream.aisstream.io → :3006 → /api/sgtx/ais/vessels</p>
        </Card>
      </div>

      {vessels.length === 0 ? (
        <Card className="p-8 text-center text-xs text-muted-foreground">
          The stream is connected but no vessels are currently tracked. POST an MMSI to
          the mini-service <code className="font-mono text-[0.6rem]">/subscribe</code> endpoint to
          start tracking a vessel.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {vessels.map((v: any) => (
            <Card key={v.mmsi} className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <ShipIcon className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold">{v.name || `MMSI ${v.mmsi}`}</span>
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
