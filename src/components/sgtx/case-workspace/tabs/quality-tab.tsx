"use client";

import { Check, ClipboardCheck, FlaskConical, Info, X } from "lucide-react";
import { humanize } from "@/hooks/use-sgtx";
import {
  DataTableLite,
  DetailRow,
  EmptyState,
  SectionCard,
  StatusBadge,
  Timeline,
} from "@/components/sgtx/ui-kit";
import {
  partyByRole,
  parseJson,
  shortDate,
  tenantNameResolver,
  type CaseTabProps,
} from "../shared";

/* ═══════════════════════════════════════════════════════════════════════════
   QualityTab — agreed requirements vs source-reported results. The lab panel
   matrix joins each requirement threshold with the latest LAB_REPORT panel
   row; the QC verdict card carries the corrective-action status; the
   correction path always runs through the SOURCE OWNER issuing a v2.
   ═══════════════════════════════════════════════════════════════════════════ */

interface LabPanelRow {
  analyte: string;
  result: number;
  unit: string;
  limit: number;
  pass: boolean;
}

interface LabPayload {
  lab?: string;
  sampleRef?: string;
  sampledAt?: string;
  verdict?: string;
  panel?: LabPanelRow[];
}

interface QcPayload {
  qcProvider?: string;
  scope?: string;
  result?: string;
  defects?: { type: string; count: number; cartonRefs?: string[] }[];
  correctiveAction?: { plan: string; owner: string; dueDate: string; status: string };
}

export function QualityTab({ graph }: CaseTabProps) {
  const c = graph.case;
  const tenantName = tenantNameResolver(c);

  const labReqs = c.requirements.filter((r) => r.type === "LAB_PANEL");
  const otherReqs = c.requirements.filter((r) => r.type !== "LAB_PANEL");

  const labDoc = c.documents.filter((d) => d.type === "LAB_REPORT").slice(-1)[0] ?? null;
  const qcDoc = c.documents.filter((d) => d.type === "QC_REPORT").slice(-1)[0] ?? null;
  const labPayload = labDoc ? parseJson<LabPayload | null>(labDoc.payload, null) : null;
  const qcPayload = qcDoc ? parseJson<QcPayload | null>(qcDoc.payload, null) : null;

  const labParty = partyByRole(c, "LAB");
  const qcParty = partyByRole(c, "QC");

  /* Requirement vs result matrix — join on analyte name. */
  const matrixRows = labReqs.map((req) => {
    const row = labPayload?.panel?.find((p) => p.analyte === req.parameter);
    return {
      id: req.id,
      analyte: req.parameter,
      limit: req.threshold ?? "—",
      unit: req.unit ?? "",
      sourceClause: req.sourceClause,
      result: row ? `${row.result}` : null,
      resultUnit: row?.unit ?? req.unit ?? "",
      verdict: row ? row.pass : null,
    };
  });

  const labFailing = (labPayload?.panel ?? []).some((p) => !p.pass);
  const qcConditional = qcPayload?.result != null && qcPayload.result !== "PASS";
  const correctionNeeded = labFailing || qcConditional || labPayload?.verdict === "FAIL_ONE_ANALYTE";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-6">
        <SectionCard
          title="Requirements vs results"
          description="Agreed panel thresholds (locked at request) against the latest lab report."
        >
          {matrixRows.length === 0 ? (
            <EmptyState
              icon={FlaskConical}
              title="No lab panel required"
              description="This case defines no LAB_PANEL requirements."
            />
          ) : (
            <DataTableLite
              columns={[
                {
                  key: "analyte",
                  header: "Analyte",
                  render: (r) => <span className="font-medium">{r.analyte}</span>,
                },
                {
                  key: "limit",
                  header: "Agreed limit",
                  render: (r) => (
                    <span className="font-mono text-xs">
                      {r.limit} {r.unit}
                    </span>
                  ),
                },
                {
                  key: "result",
                  header: "Latest result",
                  render: (r) =>
                    r.result != null ? (
                      <span className="font-mono text-xs">{r.result} {r.resultUnit}</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">not reported</span>
                    ),
                },
                {
                  key: "verdict",
                  header: "Verdict",
                  render: (r) =>
                    r.verdict == null ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : r.verdict ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                        <Check className="size-3.5" aria-hidden /> PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-destructive">
                        <X className="size-3.5" aria-hidden /> FAIL
                      </span>
                    ),
                },
              ]}
              rows={matrixRows}
              rowKey={(r) => r.id}
              emptyLabel="No panel rows"
            />
          )}
          {labPayload ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
              <span className="font-mono text-[11px] text-muted-foreground">
                Sample {labPayload.sampleRef ?? "—"} · {shortDate(labPayload.sampledAt)} ·{" "}
                {labDoc?.issuer.name ?? ""}
              </span>
              <StatusBadge status={labPayload.verdict ?? "UNKNOWN"} compact />
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">
              No LAB_REPORT issued yet — the matrix fills in as the source owner reports.
            </p>
          )}
        </SectionCard>

        <SectionCard title="Other requirements" description="Scope, packaging and payment conditions locked at request.">
          {otherReqs.length === 0 ? (
            <EmptyState title="No further requirements" />
          ) : (
            <div className="space-y-0.5">
              {otherReqs.map((r) => (
                <DetailRow
                  key={r.id}
                  label={humanize(r.type)}
                  value={
                    r.threshold
                      ? `${r.parameter} — ${r.threshold}${r.unit ? ` ${r.unit}` : ""}`
                      : r.parameter
                  }
                />
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="min-w-0 space-y-6">
        {/* ── Correction path guidance ─────────────────────────────────── */}
        <SectionCard
          title="Correction path"
          description="Retest evidence must arrive from the source — never re-keyed by others."
        >
          <div className="rounded-xl border border-info/40 bg-info/10 p-3.5 text-xs leading-relaxed text-foreground">
            <p className="flex items-center gap-1.5 font-semibold">
              <Info className="size-3.5 text-info" aria-hidden />
              Source-owner correction (§9.2)
            </p>
            <ul className="mt-2 space-y-1.5 text-muted-foreground">
              <li>
                Lab retest: issue <span className="font-semibold text-foreground">LAB_REPORT v2</span> as the
                source owner{labParty ? <> — {labParty.tenant.name} (LAB portal)</> : null}.
              </li>
              <li>
                QC corrective action: close it out with{" "}
                <span className="font-semibold text-foreground">QC_REPORT v2</span>
                {qcParty ? <> — {qcParty.tenant.name} (QC portal)</> : null}.
              </li>
              <li>
                Corrections are NEW linked versions that supersede v1 — SGTX never edits an issuer&apos;s
                document.
              </li>
            </ul>
            {correctionNeeded ? (
              <p className="mt-2 font-medium text-warning">
                Current state needs a correction: the latest reports still carry findings.
              </p>
            ) : (
              <p className="mt-2 font-medium text-success">
                Latest reports reconcile — no correction pending.
              </p>
            )}
          </div>
        </SectionCard>

        {/* ── QC verdict ───────────────────────────────────────────────── */}
        <SectionCard
          title="QC inspection verdict"
          description={
            qcDoc
              ? `${qcDoc.nativeRef ?? ""} · v${qcDoc.version} · ${qcDoc.issuer.name}`
              : "Awaiting the QC provider's source verdict"
          }
        >
          {!qcPayload ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No QC report yet"
              description="The inspection verdict appears here once the QC provider issues it."
            />
          ) : (
            <>
              <div className="space-y-0.5">
                <DetailRow label="Scope" value={qcPayload.scope ?? "—"} />
                <DetailRow label="Verdict" value={<StatusBadge status={qcPayload.result ?? "UNKNOWN"} compact />} />
              </div>
              {qcPayload.defects?.length ? (
                <div className="mt-3 space-y-2">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                    Defects
                  </p>
                  {qcPayload.defects.map((d, i) => (
                    <div key={i} className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
                      <span className="font-medium">{humanize(d.type)}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        — {d.count} carton(s): {d.cartonRefs?.join(", ")}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-success">No defects recorded.</p>
              )}
              {qcPayload.correctiveAction ? (
                <div className="mt-4 rounded-xl border border-warning/40 bg-warning/10 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold text-warning">Corrective action</p>
                    <StatusBadge status={qcPayload.correctiveAction.status} compact />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground">
                    {qcPayload.correctiveAction.plan}
                  </p>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Owner {tenantName(qcPayload.correctiveAction.owner)} · due{" "}
                    {shortDate(qcPayload.correctiveAction.dueDate)}
                  </p>
                </div>
              ) : null}
            </>
          )}
        </SectionCard>

        {/* ── Evidence timeline ────────────────────────────────────────── */}
        <SectionCard
          title="Quality evidence"
          description="Source records with provenance class — results are evidence, not truth by decree."
          contentClassName="max-h-96 overflow-y-auto pr-1"
        >
          {graph.evidence.length === 0 ? (
            <EmptyState title="No evidence yet" />
          ) : (
            <Timeline
              events={graph.evidence.map((e) => ({
                at: e.eventTime,
                title: humanize(e.evidenceType),
                description: `${e.sourceSystem} · ${e.provenanceClass}`,
                tone: "info",
              }))}
            />
          )}
        </SectionCard>
      </div>
    </div>
  );
}
