// SGTX v21.3 §32.5 — Hand-off Protocol (envelope v2)
// ============================================================================
// "A station transitions to READY, BLOCKED or DONE through a Governor-sealed
//  event. The hand-off is generated from that event, never typed by a user."
//
// Envelope fields (§32.5):
//   tradeId            Request UUID before lock, USTN after lock
//   shipmentId /       shipment and container where applicable
//   containerNo
//   stationId          the §32.3 station (WS-x.y)
//   fromPortal         the portal whose station completed
//   toPortal           the portal whose station becomes READY
//   requiredAction     the governed action (Complete / Submit evidence)
//   deadline           §32.5 deadline when the station carries one
//   evidenceRefs       references to the sealed event / evidence
//   idempotencyKey     repeated delivery updates the existing item
//   governorDecisionId the Governor decision that sealed the transition
//   loomHash           Loom chain hash of the sealed event
//
// Delivery rules:
//   • Smart Inbox item + notification-centre entry
//   • Default priority 75 for a new request or quote; 80 for demurrage and
//     pre-distress alerts; blocking holds shown at the top of the queue
//   • Idempotent: the same envelope updates the existing item
//   • Acknowledgement never changes station state
//   • Visibility: a hand-off never discloses seller cost or margin, financing
//     declarations, private bids or another party's confidential data (32.8)
//   • Escalation follows the stuck-trade ladder (12/24/48h) — never cancels

import { createHash } from "crypto";
import { db } from "@/lib/db";
import { getStation, STATION_REGISTRY, type PortalCode } from "./registry";
import { STATION_OWNER_TO_PORTAL } from "@/lib/sgtx/workflow/station-bridge";

export const HANDOFF_ENVELOPE_VERSION = 2;

export type HandoffKind = "READY" | "BLOCKED" | "DENY" | "CONDITIONAL" | "DEMURRAGE" | "PRE_DISTRESS" | "NEW_REQUEST" | "NEW_QUOTE";

export interface HandoffEnvelope {
  envelopeVersion: typeof HANDOFF_ENVELOPE_VERSION;
  tradeId: string;
  shipmentId: string | null;
  containerNo: string | null;
  stationId: string;
  fromPortal: PortalCode | "SYSTEM";
  toPortal: PortalCode;
  requiredAction: string;
  actionLabel: "Complete" | "Submit evidence" | null;
  deadline: string | null;
  evidenceRefs: string[];
  idempotencyKey: string;
  governorDecisionId: string | null;
  loomHash: string | null;
  kind: HandoffKind;
  priority: number;
  createdAt: string;
}

/** §32.5 delivery priorities. */
export function handoffPriority(kind: HandoffKind): number {
  switch (kind) {
    case "DEMURRAGE":
    case "PRE_DISTRESS":
    case "BLOCKED":
      return 80; // blocking holds / demurrage / pre-distress top the queue
    case "DENY":
    case "CONDITIONAL":
      return 85;
    case "NEW_REQUEST":
    case "NEW_QUOTE":
    case "READY":
      return 75; // §32.5 default for a new request or quote
    default:
      return 75;
  }
}

function idempotencyKeyFor(tradeId: string, stationId: string, toPortal: PortalCode, kind: HandoffKind): string {
  return createHash("sha256")
    .update(`v2|${tradeId}|${stationId}|${toPortal}|${kind}`)
    .digest("hex")
    .slice(0, 32);
}

export interface BuildHandoffInput {
  tradeId: string;
  stationId: string;
  toPortal: PortalCode;
  fromPortal?: PortalCode | "SYSTEM";
  kind?: HandoffKind;
  requiredAction?: string;
  deadline?: string | null;
  evidenceRefs?: string[];
  governorDecisionId?: string | null;
  loomHash?: string | null;
  shipmentId?: string | null;
  containerNo?: string | null;
}

/** Build a §32.5 envelope from a sealed event. Throws on unknown stations. */
export function buildHandoffEnvelope(input: BuildHandoffInput): HandoffEnvelope {
  const station = getStation(input.stationId);
  if (!station) throw new Error(`Hand-off envelope: unknown station ${input.stationId}`);
  const kind = input.kind ?? "READY";
  const actionLabel: HandoffEnvelope["actionLabel"] =
    station.completionAuthority === "SYSTEM" ? null
      : station.completionAuthority === "DECLARATIVE" ? "Complete"
        : "Submit evidence";
  return {
    envelopeVersion: HANDOFF_ENVELOPE_VERSION,
    tradeId: input.tradeId,
    shipmentId: input.shipmentId ?? null,
    containerNo: input.containerNo ?? null,
    stationId: station.id,
    fromPortal: input.fromPortal ?? "SYSTEM",
    toPortal: input.toPortal,
    requiredAction: input.requiredAction ?? `${station.title} (${station.id}) is ${kind} — ${actionLabel ?? "sealed by the Governor"}.`,
    actionLabel,
    deadline: input.deadline ?? null,
    evidenceRefs: input.evidenceRefs ?? [],
    idempotencyKey: idempotencyKeyFor(input.tradeId, station.id, input.toPortal, kind),
    governorDecisionId: input.governorDecisionId ?? null,
    loomHash: input.loomHash ?? null,
    kind,
    priority: handoffPriority(kind),
    createdAt: new Date().toISOString(),
  };
}

/**
 * §32.5 Visibility — role-redaction on render: the rendered hand-off never
 * discloses seller cost or margin, financing declarations, private bids or
 * another party's confidential data. Redaction happens at render time; the
 * envelope itself only ever carries station-level metadata.
 */
export function redactEnvelopeForRole(
  envelope: HandoffEnvelope,
  viewerPortal: PortalCode,
): HandoffEnvelope | null {
  if (viewerPortal !== envelope.toPortal && viewerPortal !== envelope.fromPortal) {
    // Only the sending and receiving portals see the hand-off at all.
    return null;
  }
  // The envelope's fields are station metadata (id, deadline, action,
  // evidence refs) — commercial terms are never carried, so nothing further
  // is stripped. This function remains the render-time gate: any future field
  // carrying commercial content MUST be filtered here.
  return envelope;
}

/** Deterministic inbox title — the idempotency anchor for delivery. */
export function handoffTitle(envelope: HandoffEnvelope): string {
  return `[${envelope.stationId}] ${envelope.kind} — ${envelope.toPortal} action required`;
}

export interface DeliveryResult {
  delivered: boolean;
  updatedExisting: boolean;
  inboxItemId: string | null;
}

/**
 * Deliver a §32.5 envelope to the receiving portal's Smart Inbox.
 * Idempotent: a repeated delivery of the same envelope updates the existing
 * item (matched on the deterministic title + trade + tenant), never a
 * duplicate (§32.5 Idempotency).
 */
export async function deliverHandoffEnvelope(
  envelope: HandoffEnvelope,
  toTenantGtid: string,
  tradeRowId?: string | null,
): Promise<DeliveryResult> {
  const title = handoffTitle(envelope);
  const existing = await db.inboxItem.findFirst({
    where: { tenantGtid: toTenantGtid, title, tradeId: tradeRowId ?? undefined },
    select: { id: true },
  });

  // Role-redacted description: station metadata only — no commercial terms.
  const description = [
    envelope.requiredAction,
    envelope.deadline ? `Deadline: ${envelope.deadline}` : null,
    envelope.evidenceRefs.length > 0 ? `Evidence: ${envelope.evidenceRefs.join(", ")}` : null,
    envelope.governorDecisionId ? `Governor decision: ${envelope.governorDecisionId}` : null,
    envelope.loomHash ? `Loom: ${String(envelope.loomHash).slice(0, 16)}…` : null,
    `Idempotency key: ${envelope.idempotencyKey}`,
  ].filter(Boolean).join(" · ");

  const category = envelope.kind === "BLOCKED" || envelope.kind === "DENY"
    ? "COMPLIANCE"
    : envelope.kind === "NEW_REQUEST" || envelope.kind === "NEW_QUOTE"
      ? "NEW_OFFER"
      : "NEEDS_APPROVAL";

  if (existing) {
    // §32.5: a repeated delivery of the same envelope updates the existing
    // item (late and out-of-order events are preserved with their own
    // timestamps by the event spine; the inbox reflects the latest state).
    await db.inboxItem.update({
      where: { id: existing.id },
      data: {
        description,
        priority: envelope.priority,
        deadline: envelope.deadline ? new Date(envelope.deadline) : null,
        dismissed: false,
      },
    });
    return { delivered: true, updatedExisting: true, inboxItemId: existing.id };
  }

  const created = await db.inboxItem.create({
    data: {
      tenantGtid: toTenantGtid,
      tradeId: tradeRowId ?? undefined,
      category,
      priority: envelope.priority,
      title,
      description,
      ctaLabel: envelope.actionLabel ?? "Open station",
      deadline: envelope.deadline ? new Date(envelope.deadline) : null,
    },
    select: { id: true },
  });
  return { delivered: true, updatedExisting: false, inboxItemId: created.id };
}

// ─────────────────────────────────────────────────────────────────────────────
// Successor hand-off emission (generated from the station registry)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * After a station completes (Governor-sealed event), emit hand-off envelopes
 * to the owners of every station that becomes READY as a result. Recipients
 * are generated from the §32.3 registry, so the hand-off map cannot drift.
 *
 * Resolves the receiving tenant GTIDs from the trade's parties + the
 * platform's provider tenants of the right type (the caller passes the
 * resolver so this module stays storage-agnostic for testing).
 */
export async function emitSuccessorHandoffs(params: {
  tradeId: string;                 // USTN (post-lock) or request id
  tradeRowId?: string | null;
  completedStationId: string;
  fromPortal: PortalCode | "SYSTEM";
  governorDecisionId?: string | null;
  loomHash?: string | null;
  evidenceRefs?: string[];
  resolveTenantForPortal: (portal: PortalCode) => Promise<string[]>;
}): Promise<DeliveryResult[]> {
  const completed = getStation(params.completedStationId);
  if (!completed) return [];

  // Successors = stations whose predecessors include the completed station
  // and whose other predecessors are all satisfied-or-optional. The graph
  // engine is the authority at read time; the emitter conservatively
  // notifies every direct successor owner (§32.5: hand-off is notification,
  // not state change — over-notification is safe, missed notification is not).
  const successors = STATION_REGISTRY.filter((s) => s.predecessors.includes(completed.id));

  const results: DeliveryResult[] = [];
  for (const succ of successors) {
    if (succ.owner === "SYSTEM") continue; // sealed by the Governor — no portal to notify
    const tenants = await params.resolveTenantForPortal(succ.owner);
    for (const gtid of tenants) {
      const envelope = buildHandoffEnvelope({
        tradeId: params.tradeId,
        stationId: succ.id,
        toPortal: succ.owner,
        fromPortal: params.fromPortal,
        kind: "READY",
        evidenceRefs: params.evidenceRefs,
        governorDecisionId: params.governorDecisionId,
        loomHash: params.loomHash,
      });
      try {
        results.push(await deliverHandoffEnvelope(envelope, gtid, params.tradeRowId ?? null));
      } catch (e) {
        console.error(`[handoff] delivery failed for ${succ.id} → ${gtid}`, e);
      }
    }
  }
  return results;
}

/** Portal code → workflow portal id (re-exported for route integrations). */
export { STATION_OWNER_TO_PORTAL };
