// ═════════════════════════════════════════════════════════════════════════════════════
// SIMPLE MODE — Workflow Engine
// ═════════════════════════════════════════════════════════════════════════════════════
// Orchestrates the manual-execution workflow. All artefacts come from manual
// uploads/confirmations by the responsible parties; the ENGINE automates the
// workflow itself: gating, auto-advance, party resolution with fallbacks,
// notifications, audit trail and trade sync.

import { db } from "@/lib/db";
import {
  SIMPLE_WORKFLOW_STEPS,
  SIMPLE_STEP_TRADE_SYNC,
  SIMPLE_ROLE_FALLBACK,
  SIMPLE_ROLE_LABELS,
  SIMPLE_DOC_TYPES,
  SIMPLE_UPLOAD_MAX_BYTES,
  SIMPLE_UPLOAD_ALLOWED_MIME,
  MAIN_CARRIAGE_ACCEPTED_DOCS,
  mainCarriageRequiredSlots,
  mainCarriagePresentation,
  slotSatisfied,
  docTypeLabel,
  stepDef,
  type SimpleRole,
} from "./definition";

// ── Types ───────────────────────────────────────────────────────────────────────────

export interface SimpleActor {
  gtid: string;
  role?: string; // JWT role claim (OWNER / ADMIN / USER / demo role)
}

export interface SubmitDocInput {
  ustn: string;
  stepKey: string;
  docType: string;
  documentNumber: string;
  note?: string;
  fileName?: string;
  fileMime?: string;
  fileBytes?: Uint8Array; // optional raw file (stored inline when ≤ SIMPLE_UPLOAD_MAX_BYTES)
}

export interface ConfirmInput {
  ustn: string;
  stepKey: string;
  reference?: string;
  note?: string;
}

export class SimpleModeError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// ── Party resolution (role → tenant GTID, with fallbacks) ───────────────────────────

export function resolveResponsibleGtid(
  role: SimpleRole,
  wf: { exporterGtid?: string | null; importerGtid?: string | null; brokerGtid?: string | null; logisticsGtid?: string | null; truckingGtid?: string | null },
): string | null {
  const primary = (() => {
    switch (role) {
      case "EXPORTER": return wf.exporterGtid ?? null;
      case "IMPORTER": return wf.importerGtid ?? null;
      case "CUSTOMS_BROKER": return wf.brokerGtid ?? null;
      case "TRUCKING": return wf.truckingGtid ?? null;
      case "LOGISTICS": return wf.logisticsGtid ?? null;
      case "PLATFORM": return null;
    }
  })();
  if (primary) return primary;
  const fallback = SIMPLE_ROLE_FALLBACK[role];
  if (!fallback) return null;
  return resolveResponsibleGtid(fallback, wf);
}

export function resolveResponsibleLabel(
  role: SimpleRole,
  wf: { brokerGtid?: string | null; logisticsGtid?: string | null; truckingGtid?: string | null },
): string {
  const primarySet = (() => {
    switch (role) {
      case "CUSTOMS_BROKER": return !!wf.brokerGtid;
      case "TRUCKING": return !!wf.truckingGtid;
      default: return true;
    }
  })();
  if (primarySet) return SIMPLE_ROLE_LABELS[role];
  return `${SIMPLE_ROLE_LABELS[role]} → via Logistics Provider`;
}

// Which role does a GTID act as on this workflow (for audit attribution)?
export function resolveActorRole(
  actorGtid: string,
  wf: { exporterGtid?: string | null; importerGtid?: string | null; brokerGtid?: string | null; logisticsGtid?: string | null; truckingGtid?: string | null },
): SimpleRole | null {
  if (wf.exporterGtid === actorGtid) return "EXPORTER";
  if (wf.importerGtid === actorGtid) return "IMPORTER";
  if (wf.brokerGtid === actorGtid) return "CUSTOMS_BROKER";
  if (wf.truckingGtid === actorGtid) return "TRUCKING";
  if (wf.logisticsGtid === actorGtid) return "LOGISTICS";
  return null;
}

/**
 * Audit attribution for an action on a specific step. When the actor is the
 * resolved responsible party for THAT step (directly or via fallback), the
 * step's role is used — so an LSP that is assigned as both trucking AND
 * logistics is attributed TRUCKING on road legs and LOGISTICS on the main
 * carriage, instead of everything collapsing to the first tenant match.
 */
export function attributeActorRole(
  actorGtid: string,
  wf: { exporterGtid?: string | null; importerGtid?: string | null; brokerGtid?: string | null; logisticsGtid?: string | null; truckingGtid?: string | null },
  stepKey: string,
): SimpleRole | null {
  const def = stepDef(stepKey);
  if (def && def.responsibleRole !== "PLATFORM") {
    const responsible = resolveResponsibleGtid(def.responsibleRole, wf);
    if (responsible === actorGtid) return def.responsibleRole;
  }
  return resolveActorRole(actorGtid, wf);
}

// ── Workflow lifecycle ──────────────────────────────────────────────────────────────

export async function ensureWorkflow(tradeId: string): Promise<{ workflow: any; created: boolean }> {
  const trade = await db.trade.findUnique({ where: { id: tradeId } });
  if (!trade) throw new SimpleModeError("TRADE_NOT_FOUND", "Trade not found", 404);

  const existing = await db.simpleWorkflow.findUnique({ where: { ustn: trade.ustn } });
  if (existing) return { workflow: existing, created: false };

  const wf = await db.simpleWorkflow.create({
    data: {
      ustn: trade.ustn,
      tradeId: trade.id,
      mode: "MANUAL",
      status: "ACTIVE",
      currentStepSeq: 1,
      exporterGtid: trade.sellerGtid,
      importerGtid: trade.buyerGtid,
      brokerGtid: null,
      logisticsGtid: null,
      truckingGtid: null,
    },
  });

  await db.simpleWorkflowStep.createMany({
    data: SIMPLE_WORKFLOW_STEPS.map((s) => ({
      workflowId: wf.id,
      seq: s.seq,
      stepKey: s.stepKey,
      title: s.title,
      description: s.description,
      category: s.category,
      responsibleRole: s.responsibleRole,
      // Shipping-mode-aware snapshot: the MAIN_CARRIAGE requirement is
      // derived from the trade's transportMode (B/L for ocean, AWB for air,
      // CMR for road, rail note for rail, any-one-of for multimodal). The
      // engine still resolves requirements dynamically at runtime so
      // workflows created before this change stay correct.
      requiredDocTypes: JSON.stringify(
        s.stepKey === "MAIN_CARRIAGE" ? mainCarriageRequiredSlots(trade.transportMode) : s.requiredDocTypes,
      ),
      optionalDocTypes: JSON.stringify(s.optionalDocTypes),
      confirmationOnly: s.confirmationOnly,
      autoComplete: s.autoComplete,
      status: "PENDING",
    })),
  });

  await logEvent(wf.id, { action: "WORKFLOW_STARTED", stepKey: "WORKFLOW_STARTED", seq: 1, actorGtid: null, actorRole: "PLATFORM", note: "Simple Mode (manual execution) workflow created" });

  // Platform auto-completes step 1, which opens step 2 and notifies the exporter.
  await advanceIfAuto(wf.id);
  return { workflow: await db.simpleWorkflow.findUnique({ where: { id: wf.id } }), created: true };
}

// Auto-complete any autoComplete steps that are current (platform steps).
async function advanceIfAuto(workflowId: string): Promise<void> {
  // Loop — TRADE_CLOSED is also autoComplete, so payment completion cascades.
  for (let guard = 0; guard < SIMPLE_WORKFLOW_STEPS.length + 2; guard++) {
    const wf = await db.simpleWorkflow.findUnique({ where: { id: workflowId } });
    if (!wf || wf.status !== "ACTIVE") return;
    const step = await db.simpleWorkflowStep.findUnique({
      where: { workflowId_stepKey: { workflowId, stepKey: stepKeyBySeq(wf.currentStepSeq) } },
    });
    if (!step || step.status === "COMPLETED" || step.status === "SKIPPED") return;
    const def = stepDef(step.stepKey);
    if (!def?.autoComplete) return;
    await completeStep(workflowId, step.stepKey, { via: "AUTO", byGtid: null, note: null });
  }
}

function stepKeyBySeq(seq: number): string {
  const s = SIMPLE_WORKFLOW_STEPS.find((x) => x.seq === seq);
  if (!s) throw new SimpleModeError("BAD_SEQ", `No step with seq ${seq}`);
  return s.stepKey;
}

// ── Document submission (manual upload by the responsible party) ────────────────────

export async function submitDocument(actor: SimpleActor, input: SubmitDocInput) {
  const { workflow, trade, step } = await loadContext(input.ustn, input.stepKey);
  assertWorkflowActive(workflow);
  assertStepIsCurrent(workflow, step);

  const def = stepDef(step.stepKey)!;
  // MAIN_CARRIAGE accepts every mode's transport document — WHICH one is
  // required depends on the trade's shipping mode (see effectiveRequiredSlots).
  const accepted =
    step.stepKey === "MAIN_CARRIAGE"
      ? MAIN_CARRIAGE_ACCEPTED_DOCS
      : [...def.requiredDocTypes, ...def.optionalDocTypes];
  if (!accepted.includes(input.docType)) {
    throw new SimpleModeError(
      "DOC_TYPE_NOT_ACCEPTED",
      `"${docTypeLabel(input.docType)}" is not accepted by step "${step.title}". Accepted: ${accepted.map(docTypeLabel).join(", ")}`,
    );
  }
  assertResponsible(actor, workflow, step);

  const documentNumber = input.documentNumber.trim();
  if (!documentNumber || documentNumber.length > 120) {
    throw new SimpleModeError("BAD_DOC_NUMBER", "A document number (1-120 chars) is required");
  }

  // File handling — hash always, store inline when small enough.
  let fileName: string | undefined;
  let fileMime: string | undefined;
  let fileSizeKb: number | undefined;
  let fileSha256: string | undefined;
  let fileBase64: string | undefined;
  if (input.fileBytes && input.fileBytes.length > 0) {
    fileName = (input.fileName || "document").slice(0, 160);
    fileMime = input.fileMime || "application/octet-stream";
    if (!SIMPLE_UPLOAD_ALLOWED_MIME.has(fileMime)) {
      throw new SimpleModeError("BAD_MIME", `File type ${fileMime} not allowed. Allowed: PDF, PNG, JPEG, WEBP, TXT, JSON`);
    }
    fileSizeKb = Math.max(1, Math.round(input.fileBytes.length / 1024));
    fileSha256 = await sha256Hex(input.fileBytes);
    if (input.fileBytes.length <= SIMPLE_UPLOAD_MAX_BYTES) {
      fileBase64 = Buffer.from(input.fileBytes).toString("base64");
    }
  }

  const actorRole = attributeActorRole(actor.gtid, workflow, step.stepKey) ?? undefined;

  await logEvent(workflow.id, {
    action: "DOC_UPLOADED",
    stepKey: step.stepKey,
    seq: step.seq,
    actorGtid: actor.gtid,
    actorRole,
    docType: input.docType,
    documentNumber,
    fileName,
    fileSizeKb,
    fileSha256,
    fileMime,
    fileBase64,
    note: input.note?.slice(0, 500),
    payload: JSON.stringify({ stored: !!fileBase64 }),
  });

  // Mirror into the canonical Trade.documents registry so the rest of the
  // platform (trade workspace drawer, evidence packages) sees it.
  await db.document.upsert({
    where: { id: `${workflow.id}:${step.stepKey}:${input.docType}` },
    create: {
      id: `${workflow.id}:${step.stepKey}:${input.docType}`,
      tradeId: trade.id,
      type: mapDocTypeToCanonical(input.docType),
      title: `${docTypeLabel(input.docType)} — ${documentNumber}`,
      status: "UPLOADED",
      uploadedBy: actor.gtid,
      fileSizeKb: fileSizeKb ?? null,
      hashSha256: fileSha256 ?? null,
      verifiedAt: null,
    },
    update: {
      title: `${docTypeLabel(input.docType)} — ${documentNumber}`,
      status: "UPLOADED",
      uploadedBy: actor.gtid,
      fileSizeKb: fileSizeKb ?? null,
      hashSha256: fileSha256 ?? null,
      updatedAt: new Date(),
    },
  }).catch(() => {
    // Document.upsert by synthetic id may collide on unique constraints of a
    // different shape in legacy data — fall back to create.
    return db.document.create({
      data: {
        tradeId: trade.id,
        type: mapDocTypeToCanonical(input.docType),
        title: `${docTypeLabel(input.docType)} — ${documentNumber}`,
        status: "UPLOADED",
        uploadedBy: actor.gtid,
        fileSizeKb: fileSizeKb ?? null,
        hashSha256: fileSha256 ?? null,
      },
    });
  });

  await maybeCompleteStepAfterUpload(workflow.id, step.stepKey);
  return { ok: true };
}

function mapDocTypeToCanonical(simpleType: string): string {
  const map: Record<string, string> = {
    COMMERCIAL_INVOICE: "COMMERCIAL_INVOICE",
    PACKING_LIST: "PACKING_LIST",
    CERTIFICATE_ORIGIN: "CERTIFICATE_ORIGIN",
    EXPORT_CUSTOMS_DECLARATION: "CUSTOMS_DECL",
    IMPORT_CUSTOMS_DECLARATION: "CUSTOMS_DECL",
    EXPORT_PERMIT: "EXPORT_LICENSE",
    CMR_ROAD_NOTE: "LOGISTICS_ADDENDUM",
    WAREHOUSE_RECEIPT: "LOGISTICS_ADDENDUM",
    BILL_LADING: "BILL_LADING",
    AWB_AIR_WAYBILL: "BILL_LADING",
    RAIL_CONSIGNMENT_NOTE: "LOGISTICS_ADDENDUM",
    BOOKING_CONFIRMATION: "LOGISTICS_ADDENDUM",
    DUTY_TAX_RECEIPT: "CUSTOMS_DECL",
    PROOF_OF_DELIVERY: "LOGISTICS_ADDENDUM",
    PAYMENT_PROOF: "LOGISTICS_ADDENDUM",
  };
  return map[simpleType] ?? "LOGISTICS_ADDENDUM";
}

async function maybeCompleteStepAfterUpload(workflowId: string, stepKey: string): Promise<void> {
  const step = await db.simpleWorkflowStep.findUnique({ where: { workflowId_stepKey: { workflowId, stepKey } } });
  if (!step || step.status === "COMPLETED" || step.status === "SKIPPED") return;
  const def = stepDef(stepKey)!;
  if (def.confirmationOnly || def.autoComplete) return;

  // Shipping-mode-aware requirements: MAIN_CARRIAGE is resolved from the
  // trade's transportMode at RUNTIME (not the creation-time snapshot), so
  // legacy workflows created before mode-awareness also gate correctly.
  const wf = await db.simpleWorkflow.findUnique({ where: { id: workflowId } });
  if (!wf) return;
  const trade = await db.trade.findUnique({ where: { id: wf.tradeId }, select: { transportMode: true } });
  const requiredSlots = effectiveRequiredSlots(step, trade?.transportMode ?? null);

  const uploads = await db.simpleWorkflowEvent.findMany({
    where: { workflowId, stepKey, action: "DOC_UPLOADED" },
    select: { docType: true },
  });
  const uploaded = new Set(uploads.map((u: any) => u.docType));
  const allPresent = requiredSlots.every((slot) => slotSatisfied(slot, uploaded));
  if (!allPresent) return;

  await completeStep(workflowId, stepKey, { via: "UPLOAD", byGtid: null, note: null, auto: true });
}

/** Effective required-doc slots for a step row — mode-aware for MAIN_CARRIAGE. */
function effectiveRequiredSlots(step: { stepKey: string; requiredDocTypes: string | null }, transportMode: string | null): string[] {
  if (step.stepKey === "MAIN_CARRIAGE") {
    return mainCarriageRequiredSlots(transportMode);
  }
  try {
    const parsed = JSON.parse(step.requiredDocTypes || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// ── Milestone confirmation (trucking pickups / deliveries, payment) ─────────────────

export async function confirmStep(actor: SimpleActor, input: ConfirmInput) {
  const { workflow, step } = await loadContext(input.ustn, input.stepKey);
  assertWorkflowActive(workflow);
  assertStepIsCurrent(workflow, step);
  assertResponsible(actor, workflow, step);

  const def = stepDef(step.stepKey)!;
  if (!def.confirmationOnly) {
    throw new SimpleModeError(
      "STEP_NOT_CONFIRMABLE",
      `Step "${step.title}" requires document uploads, not a confirmation`,
    );
  }

  const actorRole = attributeActorRole(actor.gtid, workflow, step.stepKey) ?? undefined;
  await logEvent(workflow.id, {
    action: "STEP_CONFIRMED",
    stepKey: step.stepKey,
    seq: step.seq,
    actorGtid: actor.gtid,
    actorRole,
    note: (input.note || `Milestone confirmed${input.reference ? ` — reference ${input.reference}` : ""}`).slice(0, 500),
    payload: input.reference ? JSON.stringify({ reference: input.reference.slice(0, 120) }) : undefined,
  });

  await completeStep(workflow.id, step.stepKey, { via: "CONFIRM", byGtid: actor.gtid, note: null });
  return { ok: true };
}

// ── Party assignment (by the buyer or seller) ───────────────────────────────────────

const ASSIGNABLE: Record<string, keyof typeof ASSIGN_FIELDS> = {
  brokerGtid: "brokerGtid",
  logisticsGtid: "logisticsGtid",
  truckingGtid: "truckingGtid",
};
const ASSIGN_FIELDS = { brokerGtid: true, logisticsGtid: true, truckingGtid: true };

export async function assignParty(
  actor: SimpleActor,
  ustn: string,
  field: "brokerGtid" | "logisticsGtid" | "truckingGtid",
  partyGtid: string | null,
) {
  const { workflow, trade } = await loadContext(ustn, null);
  const isTradeParty = trade.buyerGtid === actor.gtid || trade.sellerGtid === actor.gtid;

  if (!isTradeParty) {
    throw new SimpleModeError(
      "NOT_AUTHORIZED_ASSIGN",
      "Only the buyer or the seller of this trade can assign execution parties",
      403,
    );
  }
  if (!ASSIGNABLE[field]) throw new SimpleModeError("BAD_FIELD", "Unknown party field");

  let partyName: string | null = null;
  let partyType: string | null = null;
  if (partyGtid) {
    const t = await db.tenant.findUnique({ where: { gtid: partyGtid }, select: { legalName: true, type: true } });
    if (!t) throw new SimpleModeError("TENANT_NOT_FOUND", `Tenant ${partyGtid} not found`, 404);
    partyName = t.legalName;
    partyType = t.type;
    // Type sanity: broker must be CBR, logistics LSP, trucking LSP or TRD-with-fleet
    if (field === "brokerGtid" && t.type !== "CBR") {
      throw new SimpleModeError("BAD_PARTY_TYPE", "Customs documents must be assigned to a Customs Broker (CBR) tenant");
    }
    if ((field === "logisticsGtid" || field === "truckingGtid") && t.type !== "LSP" && t.type !== "TRD") {
      throw new SimpleModeError("BAD_PARTY_TYPE", "Trucking / logistics must be assigned to an LSP (or own-fleet TRD) tenant");
    }
  }

  await db.simpleWorkflow.update({ where: { id: workflow.id }, data: { [field]: partyGtid } as any });
  await logEvent(workflow.id, {
    action: "PARTY_ASSIGNED",
    actorGtid: actor.gtid,
    actorRole: resolveActorRole(actor.gtid, workflow) ?? undefined,
    note: `${field === "brokerGtid" ? "Customs Broker" : field === "truckingGtid" ? "Trucking Company" : "Logistics Provider"} ${partyGtid ? `assigned: ${partyName} (${partyGtid})` : "unassigned"}`,
  });

  // If the CURRENT step's responsible party just became (or stopped being)
  // resolved, refresh its notification.
  const wf2 = await db.simpleWorkflow.findUnique({ where: { id: workflow.id } });
  if (wf2 && wf2.status === "ACTIVE") {
    const step = await db.simpleWorkflowStep.findUnique({
      where: { workflowId_stepKey: { workflowId: wf2.id, stepKey: stepKeyBySeq(wf2.currentStepSeq) } },
    });
    if (step && step.status === "ACTIVE") await notifyResponsibleParty(wf2, step);
  }
  return { ok: true };
}

// ── Step completion core (the automated workflow advance) ───────────────────────────

async function completeStep(
  workflowId: string,
  stepKey: string,
  opts: { via: "UPLOAD" | "CONFIRM" | "AUTO"; byGtid: string | null; note: string | null; auto?: boolean },
): Promise<void> {
  const wf = await db.simpleWorkflow.findUnique({ where: { id: workflowId } });
  if (!wf || wf.status !== "ACTIVE") return;
  const step = await db.simpleWorkflowStep.findUnique({ where: { workflowId_stepKey: { workflowId, stepKey } } });
  if (!step || step.status === "COMPLETED" || step.status === "SKIPPED") return;
  if (step.seq !== wf.currentStepSeq) return; // gating — only the current step can complete

  const now = new Date();
  await db.simpleWorkflowStep.update({
    where: { id: step.id },
    data: {
      status: "COMPLETED",
      completedAt: now,
      completedByGtid: opts.byGtid,
      completedVia: opts.via,
      updatedAt: now,
    },
  });

  // For upload-driven completion, attribute to the last uploader.
  let byGtid = opts.byGtid;
  if (!byGtid) {
    const lastActor = await db.simpleWorkflowEvent.findFirst({
      where: { workflowId, stepKey, actorGtid: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { actorGtid: true },
    });
    byGtid = lastActor?.actorGtid ?? null;
  }

  await logEvent(workflowId, {
    action: "STEP_COMPLETED",
    stepKey,
    seq: step.seq,
    actorGtid: byGtid,
    actorRole: byGtid ? (attributeActorRole(byGtid, wf, stepKey) ?? "PLATFORM") : "PLATFORM",
    note: opts.note ?? `Step ${step.seq}/10 complete — auto-advanced by SGTX`,
  });

  // Sync the trade phase/status so the whole platform reflects progress.
  await syncTradeProgress(wf, stepKey, byGtid);

  // Open the next step.
  const nextSeq = step.seq + 1;
  if (nextSeq > SIMPLE_WORKFLOW_STEPS.length) {
    await db.simpleWorkflow.update({
      where: { id: workflowId },
      data: { status: "COMPLETED", completedAt: now, currentStepSeq: step.seq, updatedAt: now },
    });
    await logEvent(workflowId, {
      action: "WORKFLOW_COMPLETED",
      actorGtid: byGtid,
      actorRole: "PLATFORM",
      note: "All 10 steps complete — trade closed in Simple Mode",
    });
    return;
  }

  const nextKey = stepKeyBySeq(nextSeq);
  await db.simpleWorkflow.update({ where: { id: workflowId }, data: { currentStepSeq: nextSeq, updatedAt: now } });
  const nextStep = await db.simpleWorkflowStep.update({
    where: { workflowId_stepKey: { workflowId, stepKey: nextKey } },
    data: { status: "ACTIVE", startedAt: now, updatedAt: now },
  });
  await logEvent(workflowId, { action: "STEP_OPENED", stepKey: nextKey, seq: nextSeq, actorGtid: null, actorRole: "PLATFORM", note: `Step ${nextSeq}/10 opened automatically` });

  const wfNow = await db.simpleWorkflow.findUnique({ where: { id: workflowId } });
  if (wfNow) await notifyResponsibleParty(wfNow, nextStep);

  // Dismiss the completed step's hand-off notification — the party acted, so
  // the `[Simple Mode <stepKey>]` item must leave their inbox. Without this,
  // inboxes accumulate stale items for steps that are long done.
  await db.inboxItem.updateMany({
    where: {
      tradeId: wf.tradeId,
      dismissed: false,
      title: { startsWith: `[Simple Mode ${stepKey}]` },
    },
    data: { dismissed: true },
  }).catch(() => undefined);

  // Cascade through platform autoComplete steps (TRADE_CLOSED).
  await advanceIfAuto(workflowId);
}

async function syncTradeProgress(wf: any, stepKey: string, byGtid: string | null): Promise<void> {
  const sync = SIMPLE_STEP_TRADE_SYNC[stepKey];
  if (!sync) return;
  const trade = await db.trade.findUnique({ where: { id: wf.tradeId }, select: { id: true, phase: true, status: true } });
  if (!trade) return;
  const data: any = { updatedAt: new Date() };
  if (typeof sync.phase === "number" && (trade.phase ?? 0) < sync.phase) data.phase = sync.phase;
  if (sync.status) data.status = sync.status;
  await db.trade.update({ where: { id: trade.id }, data });

  await db.activity.create({
    data: {
      tradeId: trade.id,
      actorGtid: byGtid,
      action: "SIMPLE_MODE_PROGRESS",
      description: `Simple Mode: ${stepDef(stepKey)?.title ?? stepKey} complete (${stepDef(stepKey)?.seq}/10)`,
      type: "SUCCESS",
      metadata: JSON.stringify({ mode: "simple", stepKey }),
    },
  }).catch(() => undefined);
}

// ── Notifications (next responsible party gets a Smart-Inbox item) ──────────────────

async function notifyResponsibleParty(wf: any, step: any): Promise<void> {
  const def = stepDef(step.stepKey);
  if (!def || def.responsibleRole === "PLATFORM") return;
  const gtid = resolveResponsibleGtid(def.responsibleRole, wf);
  if (!gtid) return;

  // Dedupe: at most one open item per (tenant, trade, step).
  const existing = await db.inboxItem.findFirst({
    where: { tenantGtid: gtid, tradeId: wf.tradeId, dismissed: false, title: { contains: `[Simple Mode ${step.stepKey}]` } },
    select: { id: true },
  });
  if (existing) return;

  await db.inboxItem.create({
    data: {
      tenantGtid: gtid,
      tradeId: wf.tradeId,
      category: def.confirmationOnly ? "NEEDS_APPROVAL" : "NEEDS_DOCUMENT",
      priority: 70,
      title: `[Simple Mode ${step.stepKey}] ${def.title}`,
      description: `Manual execution step ${def.seq}/10 for trade ${wf.ustn}. ${def.confirmationOnly ? "Confirm the milestone in Simple Mode." : "Upload the required document(s) in Simple Mode."}`,
      ctaLabel: "Open Simple Mode",
      deadline: null,
    },
  }).catch(() => undefined);
}

// ── Guards ──────────────────────────────────────────────────────────────────────────

function assertWorkflowActive(wf: any): void {
  if (wf.status === "COMPLETED") throw new SimpleModeError("WORKFLOW_COMPLETED", "This workflow is already completed", 409);
  if (wf.status === "CANCELLED") throw new SimpleModeError("WORKFLOW_CANCELLED", "This workflow was cancelled", 409);
}

function assertStepIsCurrent(wf: any, step: any): void {
  if (step.status === "COMPLETED" || step.status === "SKIPPED") {
    throw new SimpleModeError("STEP_ALREADY_DONE", `Step "${step.title}" is already complete`, 409);
  }
  if (step.seq !== wf.currentStepSeq) {
    throw new SimpleModeError(
      "STEP_NOT_CURRENT",
      `Workflow gating: step "${step.title}" (seq ${step.seq}) is not open yet. Current step is ${wf.currentStepSeq}/10.`,
      409,
    );
  }
  if (step.status !== "ACTIVE") {
    throw new SimpleModeError("STEP_NOT_ACTIVE", `Step "${step.title}" is not active`, 409);
  }
}

function assertResponsible(actor: SimpleActor, wf: any, step: any): void {
  const def = stepDef(step.stepKey)!;
  if (def.responsibleRole === "PLATFORM") {
    throw new SimpleModeError("PLATFORM_STEP", "This step is completed automatically by the platform");
  }
  const responsible = resolveResponsibleGtid(def.responsibleRole, wf);
  if (!responsible) {
    throw new SimpleModeError(
      "NO_RESPONSIBLE_PARTY",
      `No ${SIMPLE_ROLE_LABELS[def.responsibleRole]} is assigned for this step yet. The buyer or seller must assign one (or a Logistics Provider as fallback).`,
      409,
    );
  }
  if (responsible !== actor.gtid) {
    throw new SimpleModeError(
      "NOT_RESPONSIBLE",
      `Only the ${resolveResponsibleLabel(def.responsibleRole, wf)} (${responsible}) can act on step "${step.title}"`,
      403,
    );
  }
}

// ── State assembly (for the UI) ─────────────────────────────────────────────────────

export async function getWorkflowState(ustn: string, callerGtid: string | null) {
  const wf = await db.simpleWorkflow.findUnique({ where: { ustn } });
  if (!wf) throw new SimpleModeError("WORKFLOW_NOT_FOUND", "No Simple Mode workflow for this trade", 404);
  const trade = await db.trade.findUnique({
    where: { id: wf.tradeId },
    select: {
      id: true, ustn: true, commodity: true, incoterm: true, tradeValueUsd: true, currency: true,
      originPort: true, destPort: true, originCountry: true, destCountry: true, status: true, phase: true,
      transportMode: true, containerCount: true, grossWeightKg: true,
      buyerGtid: true, sellerGtid: true,
      buyer: { select: { gtid: true, legalName: true } },
      seller: { select: { gtid: true, legalName: true } },
    },
  });

  const steps = await db.simpleWorkflowStep.findMany({ where: { workflowId: wf.id }, orderBy: { seq: "asc" } });
  const events = await db.simpleWorkflowEvent.findMany({
    where: { workflowId: wf.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, stepKey: true, seq: true, action: true, actorGtid: true, actorRole: true, docType: true, documentNumber: true, fileName: true, fileSizeKb: true, fileSha256: true, fileMime: true, note: true, payload: true, createdAt: true },
  });

  // Party directory (names for the header cards)
  const partyGtids = [wf.brokerGtid, wf.logisticsGtid, wf.truckingGtid].filter(Boolean) as string[];
  const partyTenants = partyGtids.length
    ? await db.tenant.findMany({ where: { gtid: { in: partyGtids } }, select: { gtid: true, legalName: true, type: true, country: true } })
    : [];
  const partiesByName: Record<string, any> = Object.fromEntries(partyTenants.map((p: any) => [p.gtid, p]));

  const actorRole = callerGtid ? resolveActorRole(callerGtid, wf) : null;
  const isTradeParty = callerGtid ? callerGtid === wf.exporterGtid || callerGtid === wf.importerGtid : false;

  const stepsOut = steps.map((s: any) => {
    const def = stepDef(s.stepKey)!;
    const responsibleGtid = resolveResponsibleGtid(def.responsibleRole, wf);
    const docEvents = events.filter((e: any) => e.stepKey === s.stepKey && e.action === "DOC_UPLOADED");
    // Mode-aware required slots (MAIN_CARRIAGE adapts to trade.transportMode).
    const requiredDocTypes: string[] = effectiveRequiredSlots(s, trade?.transportMode ?? null);
    const optionalDocTypes: string[] = JSON.parse(s.optionalDocTypes || "[]");
    const uploadedTypes = new Set(docEvents.map((e: any) => e.docType));
    // Mode-adapted presentation for the main-carriage step.
    const presentation =
      s.stepKey === "MAIN_CARRIAGE" ? mainCarriagePresentation(trade?.transportMode ?? null) : null;
    return {
      seq: s.seq,
      stepKey: s.stepKey,
      title: presentation?.title ?? s.title,
      description: presentation?.description ?? s.description,
      category: s.category,
      responsibleRole: def.responsibleRole,
      responsibleLabel: resolveResponsibleLabel(def.responsibleRole, wf),
      responsibleGtid,
      requiredDocTypes,
      optionalDocTypes,
      uploadedDocTypes: [...uploadedTypes],
      // Group-aware: a "A|B|C" union slot is missing only when NONE of its
      // members has been uploaded.
      missingDocTypes: requiredDocTypes.filter((slot) => !slotSatisfied(slot, uploadedTypes)),
      documents: docEvents.map((e: any) => ({
        docType: e.docType,
        docLabel: docTypeLabel(e.docType || ""),
        documentNumber: e.documentNumber,
        fileName: e.fileName,
        fileSizeKb: e.fileSizeKb,
        fileSha256: e.fileSha256,
        eventId: e.id,
        uploadedBy: e.actorGtid,
        uploadedAt: e.createdAt,
        note: e.note,
        stored: !!(e.payload && (() => { try { return JSON.parse(e.payload).stored } catch { return false } })()),
      })),
      status: s.status,
      isCurrent: wf.status === "ACTIVE" && s.seq === wf.currentStepSeq,
      canAct:
        wf.status === "ACTIVE" &&
        s.seq === wf.currentStepSeq &&
        s.status === "ACTIVE" &&
        def.responsibleRole !== "PLATFORM" &&
        !!callerGtid &&
        responsibleGtid === callerGtid,
      completedAt: s.completedAt,
      completedVia: s.completedVia,
    };
  });

  const currentStep = stepsOut.find((s) => s.isCurrent) || null;
  const completedCount = stepsOut.filter((s) => s.status === "COMPLETED").length;

  return {
    workflow: {
      ustn: wf.ustn,
      mode: wf.mode,
      status: wf.status,
      currentStepSeq: wf.currentStepSeq,
      completedSteps: completedCount,
      totalSteps: SIMPLE_WORKFLOW_STEPS.length,
      progressPct: Math.round((completedCount / SIMPLE_WORKFLOW_STEPS.length) * 100),
      createdAt: wf.createdAt,
      completedAt: wf.completedAt,
    },
    trade,
    parties: {
      exporter: trade?.seller ?? null,
      importer: trade?.buyer ?? null,
      broker: partiesByName[wf.brokerGtid ?? ""] ?? (wf.brokerGtid ? { gtid: wf.brokerGtid, legalName: wf.brokerGtid } : null),
      logistics: partiesByName[wf.logisticsGtid ?? ""] ?? (wf.logisticsGtid ? { gtid: wf.logisticsGtid, legalName: wf.logisticsGtid } : null),
      trucking: partiesByName[wf.truckingGtid ?? ""] ?? (wf.truckingGtid ? { gtid: wf.truckingGtid, legalName: wf.truckingGtid } : null),
    },
    actor: {
      gtid: callerGtid,
      role: actorRole,
      isTradeParty,
      pendingAction: currentStep && currentStep.canAct
        ? {
            stepKey: currentStep.stepKey,
            title: currentStep.title,
            kind: currentStep.requiredDocTypes.length === 0 && isConfirmationOnly(currentStep.stepKey) ? "CONFIRM" : "UPLOAD",
            missingDocTypes: currentStep.missingDocTypes,
          }
        : null,
    },
    steps: stepsOut,
    events: events.slice(-60).map((e: any) => ({
      id: e.id, stepKey: e.stepKey, seq: e.seq, action: e.action, actorGtid: e.actorGtid, actorRole: e.actorRole,
      docType: e.docType, docLabel: e.docType ? docTypeLabel(e.docType) : null, documentNumber: e.documentNumber,
      fileName: e.fileName, fileSizeKb: e.fileSizeKb, note: e.note, createdAt: e.createdAt,
    })),
  };
}

function isConfirmationOnly(stepKey: string): boolean {
  return !!stepDef(stepKey)?.confirmationOnly;
}

// ── Trade listing (Simple Mode launcher) ────────────────────────────────────────────

export async function listSimpleTrades(callerGtid: string) {
  const select = {
    id: true, ustn: true, commodity: true, incoterm: true, tradeValueUsd: true, currency: true,
    originCountry: true, destCountry: true, originPort: true, destPort: true, status: true, phase: true,
    buyerGtid: true, sellerGtid: true, updatedAt: true,
    buyer: { select: { legalName: true } },
    seller: { select: { legalName: true } },
  };

  // Trades where the caller is buyer or seller…
  const trades = await db.trade.findMany({
    where: { OR: [{ buyerGtid: callerGtid }, { sellerGtid: callerGtid }] },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select,
  });

  // …plus trades where the caller is an assigned execution party (broker /
  // logistics / trucking) even if they are not a trade party.
  const assignedWfs = await db.simpleWorkflow.findMany({
    where: {
      OR: [{ brokerGtid: callerGtid }, { logisticsGtid: callerGtid }, { truckingGtid: callerGtid }],
    },
    select: { ustn: true },
  });
  const assignedUstns = new Set(assignedWfs.map((w: any) => w.ustn));

  const seen = new Set(trades.map((t: any) => t.ustn));
  const missingUstns = [...assignedUstns].filter((u) => !seen.has(u));
  const extraTrades = missingUstns.length
    ? await db.trade.findMany({ where: { ustn: { in: missingUstns } }, select })
    : [];

  const all = [...trades, ...extraTrades];

  // Simple-mode state for each trade (single query).
  const wfRows = all.length
    ? await db.simpleWorkflow.findMany({
        where: { ustn: { in: all.map((t: any) => t.ustn) } },
        select: { id: true, ustn: true, status: true, currentStepSeq: true },
      })
    : [];
  const wfByUstn = new Map(wfRows.map((w: any) => [w.ustn, w]));

  // Completed step counts per workflow.
  const completedRows = wfRows.length
    ? await db.simpleWorkflowStep.findMany({
        where: { workflowId: { in: wfRows.map((w: any) => w.id) }, status: "COMPLETED" },
        select: { workflowId: true },
      })
    : [];
  const completedByWf = new Map<string, number>();
  for (const r of completedRows) completedByWf.set(r.workflowId, (completedByWf.get(r.workflowId) || 0) + 1);

  return all.map((t: any) => {
    const wf = wfByUstn.get(t.ustn);
    return {
      ustn: t.ustn,
      commodity: t.commodity,
      incoterm: t.incoterm,
      valueUsd: t.tradeValueUsd,
      currency: t.currency,
      route: `${t.originCountry || t.originPort} → ${t.destCountry || t.destPort}`,
      status: t.status,
      buyer: t.buyer?.legalName,
      seller: t.seller?.legalName,
      myRole: t.sellerGtid === callerGtid ? "EXPORTER" : t.buyerGtid === callerGtid ? "IMPORTER" : assignedUstns.has(t.ustn) ? "PROVIDER" : "OBSERVER",
      simpleMode: wf
        ? {
            status: wf.status,
            currentStepSeq: wf.currentStepSeq,
            completedSteps: completedByWf.get(wf.id) || 0,
            totalSteps: SIMPLE_WORKFLOW_STEPS.length,
          }
        : null,
      updatedAt: t.updatedAt,
    };
  });
}

// ── Helpers ─────────────────────────────────────────────────────────────────────────

async function loadContext(ustn: string, stepKey: string | null) {
  const wf = await db.simpleWorkflow.findUnique({ where: { ustn } });
  if (!wf) throw new SimpleModeError("WORKFLOW_NOT_FOUND", `No Simple Mode workflow for ${ustn}. Start one first.`, 404);
  const trade = await db.trade.findUnique({ where: { id: wf.tradeId } });
  if (!trade) throw new SimpleModeError("TRADE_NOT_FOUND", "Trade not found", 404);
  let step: any = null;
  if (stepKey) {
    step = await db.simpleWorkflowStep.findUnique({ where: { workflowId_stepKey: { workflowId: wf.id, stepKey } } });
    if (!step) throw new SimpleModeError("STEP_NOT_FOUND", `Unknown step "${stepKey}"`, 404);
  }
  return { workflow: wf, trade, step };
}

async function logEvent(workflowId: string, e: {
  action: string; stepKey?: string | null; seq?: number | null; actorGtid?: string | null;
  actorRole?: string | null; docType?: string | null; documentNumber?: string | null;
  fileName?: string | null; fileSizeKb?: number | null; fileSha256?: string | null;
  fileMime?: string | null; fileBase64?: string | null; note?: string | null; payload?: string | null;
}): Promise<void> {
  await db.simpleWorkflowEvent.create({
    data: {
      workflowId,
      stepKey: e.stepKey ?? null,
      seq: e.seq ?? null,
      action: e.action,
      actorGtid: e.actorGtid ?? null,
      actorRole: e.actorRole ?? null,
      docType: e.docType ?? null,
      documentNumber: e.documentNumber ?? null,
      fileName: e.fileName ?? null,
      fileSizeKb: e.fileSizeKb ?? null,
      fileSha256: e.fileSha256 ?? null,
      fileMime: e.fileMime ?? null,
      fileBase64: e.fileBase64 ?? null,
      note: e.note ?? null,
      payload: e.payload ?? null,
    },
  });
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as unknown as ArrayBuffer);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export { SIMPLE_DOC_TYPES, SIMPLE_WORKFLOW_STEPS };
