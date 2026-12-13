"use client";

import * as React from "react";
import { FilePlus2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import {
  useIssueDocument,
  useRunReconciliation,
  humanize,
  type CaseGraphData,
} from "@/hooks/use-sgtx";
import { StatusBadge } from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  issueableTypes,
  prefillCtxFromCase,
  prefillPayload,
} from "../shared";

/* ═══════════════════════════════════════════════════════════════════════════
   IssueDocumentDialog — the source owner issues a NEW document version (§9.2).
   Issued documents are immutable; corrections always arrive as new linked
   versions. On success the dialog offers an inline reconciliation re-run so
   the correction can be verified against the deterministic rule pack (§10).
   ═══════════════════════════════════════════════════════════════════════════ */

interface ReconResult {
  runId: string;
  findings: unknown[];
  exceptionsClosed: number;
}

export function IssueDocumentDialog({
  caseId,
  tenantId,
  graph,
  open,
  onOpenChange,
  defaultType,
}: {
  caseId: string;
  tenantId: string;
  graph: CaseGraphData;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultType?: string;
}) {
  const c = graph.case;
  const allowed = React.useMemo(() => issueableTypes(graph.viewerRole), [graph.viewerRole]);
  const initialType = defaultType && allowed.includes(defaultType) ? defaultType : allowed[0];

  const [type, setType] = React.useState<string>(initialType ?? "");
  const [payloadText, setPayloadText] = React.useState<string>("");
  const [nativeRef, setNativeRef] = React.useState<string>("");
  const [supersedesId, setSupersedesId] = React.useState<string>("");
  const [issuedVersion, setIssuedVersion] = React.useState<number | null>(null);
  const [reconResult, setReconResult] = React.useState<ReconResult | null>(null);

  const issue = useIssueDocument();
  const recon = useRunReconciliation();

  /* Options for the supersession link: existing versions of the chosen type. */
  const sameTypeDocs = React.useMemo(
    () => c.documents.filter((d) => d.type === type),
    [c.documents, type],
  );
  const nextVersion = (sameTypeDocs.length ? Math.max(...sameTypeDocs.map((d) => d.version)) : 0) + 1;

  /* (Re)build the payload prefill whenever the dialog opens or type changes. */
  React.useEffect(() => {
    if (!open) return;
    setPayloadText(JSON.stringify(prefillPayload(type, prefillCtxFromCase(c, tenantId)), null, 2));
    setSupersedesId(sameTypeDocs.length ? sameTypeDocs[sameTypeDocs.length - 1].id : "");
  }, [open, type]);

  /* Reset the session whenever the dialog (re)opens. */
  React.useEffect(() => {
    if (open) {
      setIssuedVersion(null);
      setReconResult(null);
      setNativeRef("");
      if (defaultType && allowed.includes(defaultType)) setType(defaultType);
    }
  }, [open, defaultType]);

  if (allowed.length === 0) {
    return null; // callers hide the trigger for non-issuers
  }

  const payloadError = (() => {
    if (!payloadText.trim()) return "Payload is required";
    try {
      const parsed: unknown = JSON.parse(payloadText);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return "Payload must be a JSON object";
      }
      return null;
    } catch (e) {
      return `Invalid JSON — ${e instanceof Error ? e.message : "parse error"}`;
    }
  })();

  const submit = () => {
    if (payloadError) {
      toast.error(payloadError);
      return;
    }
    issue.mutate(
      {
        caseId,
        actorTenantId: tenantId,
        type,
        nativeRef: nativeRef.trim() || undefined,
        payload: JSON.parse(payloadText) as Record<string, unknown>,
        supersedesId: supersedesId && supersedesId !== "none" ? supersedesId : undefined,
      },
      {
        onSuccess: (data) => {
          const doc = data as { version?: number } | undefined;
          setIssuedVersion(doc?.version ?? nextVersion);
          toast.success(
            `${humanize(type)} v${doc?.version ?? nextVersion} issued — the previous version survives in history (§9.2).`,
          );
        },
      },
    );
  };

  const runRecon = () => {
    recon.mutate(
      { caseId, actorTenantId: tenantId },
      {
        onSuccess: (data) => {
          const res = data as ReconResult;
          setReconResult(res);
          toast.success(
            `Reconciliation complete — ${res.findings.length} finding(s), ${res.exceptionsClosed} exception(s) auto-closed.`,
          );
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FilePlus2 className="size-4 text-primary" aria-hidden />
            Issue document version
          </DialogTitle>
          <DialogDescription>
            You are issuing as the source owner ({humanize(graph.viewerRole)}). A correction is always
            a new linked version — issued documents are never overwritten (§9.2).
          </DialogDescription>
        </DialogHeader>

        {issuedVersion == null ? (
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="doc-type">Document type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="doc-type" className="h-11 w-full" aria-label="Document type">
                  <SelectValue placeholder="Select a type" />
                </SelectTrigger>
                <SelectContent>
                  {allowed.map((t) => (
                    <SelectItem key={t} value={t} className="min-h-10">
                      {humanize(t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Only types your portal may issue are listed (§9.1 issuer-authority matrix).
              </p>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="doc-native-ref">Native reference (optional)</Label>
              <Input
                id="doc-native-ref"
                className="h-11 font-mono text-xs"
                placeholder="e.g. PL-2026-00388"
                value={nativeRef}
                onChange={(e) => setNativeRef(e.target.value)}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="doc-supersedes">Supersedes (optional)</Label>
              <Select value={supersedesId || "none"} onValueChange={setSupersedesId}>
                <SelectTrigger id="doc-supersedes" className="h-11 w-full" aria-label="Supersedes version">
                  <SelectValue placeholder="No previous version" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none" className="min-h-10">
                    None — independent issuance
                  </SelectItem>
                  {sameTypeDocs.map((d) => (
                    <SelectItem key={d.id} value={d.id} className="min-h-10">
                      v{d.version} — {d.nativeRef ?? d.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {supersedesId && supersedesId !== "none" ? (
                <p className="text-[11px] text-muted-foreground">
                  The selected version will be retired as SUPERSEDED; its content survives in history.
                </p>
              ) : null}
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="doc-payload">Payload (JSON, prefilled fixture)</Label>
              <Textarea
                id="doc-payload"
                className="max-h-72 min-h-40 font-mono text-xs leading-relaxed"
                spellCheck={false}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                aria-invalid={payloadError != null}
              />
              {payloadError ? (
                <p className="text-xs font-medium text-destructive" role="alert">
                  {payloadError}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  Keys mirror the seeded source payload so the deterministic rule pack re-runs clean.
                </p>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button className="h-11" disabled={issue.isPending || payloadError != null} onClick={submit}>
                {issue.isPending ? "Issuing…" : `Issue ${humanize(type)} v${nextVersion}`}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="rounded-xl border border-success/40 bg-success/10 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-foreground">
                  {humanize(type)} v{issuedVersion} issued
                </p>
                <StatusBadge status="ISSUED" compact />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Recorded with an integrity digest and a full audit event. Re-run the reconciliation
                rule pack to confirm the correction clears its findings (§10).
              </p>
            </div>

            {reconResult == null ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
                  Close
                </Button>
                <Button className="h-11" disabled={recon.isPending} onClick={runRecon}>
                  <PlayCircle className="size-4" aria-hidden />
                  {recon.isPending ? "Running…" : "Run reconciliation"}
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  Reconciliation result
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-sm">
                  <span>
                    Findings:{" "}
                    <span
                      className={
                        reconResult.findings.length > 0
                          ? "font-semibold text-warning"
                          : "font-semibold text-success"
                      }
                    >
                      {reconResult.findings.length}
                    </span>
                  </span>
                  <span>
                    Exceptions auto-closed:{" "}
                    <span
                      className={
                        reconResult.exceptionsClosed > 0
                          ? "font-semibold text-success"
                          : "font-semibold"
                      }
                    >
                      {reconResult.exceptionsClosed}
                    </span>
                  </span>
                </div>
                {reconResult.findings.length === 0 ? (
                  <p className="mt-2 text-xs text-success">
                    Clean run — the corrected source version reconciles with the agreed terms.
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Remaining findings stay attached to the run; exceptions whose driving findings
                    disappeared auto-close as ACCEPTED_BY_AUTHORITY.
                  </p>
                )}
                <div className="mt-3">
                  <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
                    Done
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
