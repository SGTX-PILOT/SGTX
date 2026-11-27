// SGTX v21.3 §32.4 — Station Dependency Graph & Status Engine
// ============================================================================
// Replaces the withdrawn v20.0 single-ACTIVE-step semantics (MOD-25):
// a station is READY when all hard predecessors are DONE or SKIPPED; several
// READY stations may be ACTIVE at once; statuses are per-station:
//
//   NOT_STARTED — predecessors not yet satisfied
//   READY       — all hard predecessors DONE/SKIPPED; owner may start
//   ACTIVE      — owner has started (evidence/submission in flight)
//   BLOCKED     — a hold, gate DENY or dependency exception is in force
//   DONE        — outcome event sealed on the hash chain
//   SKIPPED     — hash-chained skip marker with evidenced reason (optional
//                 stations only; counts as DONE for dependencies)
//   EXCEPTION   — anomaly requiring operator attention (E2E-10 class)
//
// Leg-scoped stations (R20) repeat per transport leg: the engine accepts a
// leg id suffix and evaluates each leg instance independently.

import {
  STATION_REGISTRY,
  STATION_BY_ID,
  getStation,
  type StationDef,
  type PortalCode,
} from "./registry";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type StationStatus =
  | "NOT_STARTED"
  | "READY"
  | "ACTIVE"
  | "BLOCKED"
  | "DONE"
  | "SKIPPED"
  | "EXCEPTION";

/** A recorded station state on a trade (from events / skip markers). */
export interface StationRecord {
  stationId: string;
  /** Leg identifier when the station is leg-scoped (else null). */
  legId?: string | null;
  status: StationStatus;
  /** Outcome event name when DONE. */
  outcomeEvent?: string;
  /** Evidenced reason when SKIPPED (hash-chained marker). */
  skipReason?: string;
  /** Blocking reason when BLOCKED / EXCEPTION. */
  blockedReason?: string;
  /** Governor decision id when the transition was gated. */
  governorDecisionId?: string;
  at?: string;
}

export interface StationView {
  station: StationDef;
  /** Unique key for leg-scoped instances: `${id}#${legId}` else the id. */
  key: string;
  legId?: string | null;
  status: StationStatus;
  /** Stations this instance is currently waiting on (not DONE/SKIPPED). */
  waitingOn: Array<{ stationId: string; legId?: string | null; status: StationStatus }>;
  /** True when the viewer's portal owns this station ("Your turn"). */
  owns: boolean;
  /** True when the viewer's portal participates without owning. */
  participates: boolean;
  /** The governed button label per §32.1: Complete vs Submit evidence. */
  actionLabel: "Complete" | "Submit evidence" | null;
  /** Read-only for non-owners; GOV sees all but can never complete commercial stations. */
  readOnly: boolean;
}

export interface StationGraphResult {
  /** All station instances in dependency order. */
  stations: StationView[];
  /** Per-phase progress as completed-over-applicable — NEVER a single linear %. */
  phaseProgress: Array<{
    phase: number;
    total: number;
    completed: number;   // DONE + SKIPPED
    applicable: number;  // total - SKIPPED
  }>;
  /** Stations whose owner is the viewer's portal and are READY/ACTIVE. */
  yourTurn: StationView[];
  /** BLOCKED / EXCEPTION stations with reasons. */
  blocked: StationView[];
}

export interface StationInstance {
  station: StationDef;
  key: string;
  legId: string | null;
  record?: StationRecord;
  status: StationStatus;
  waitingOn: Array<{ stationId: string; legId: string | null; status: StationStatus }>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Engine
// ─────────────────────────────────────────────────────────────────────────────

/** Commercial stations GOV may never complete (MOD-29: GOV owns no commercial station). */
const GOV_OWNED_STATIONS = new Set(["WS-5.2A"]); // certificate issuance chain (authority attestation)

function statusSatisfiesDependency(status: StationStatus): boolean {
  return status === "DONE" || status === "SKIPPED";
}

function actionLabelFor(station: StationDef, status: StationStatus): "Complete" | "Submit evidence" | null {
  if (status !== "READY" && status !== "ACTIVE" && status !== "BLOCKED") return null;
  // §32.1: declarative stations take a governed Complete; physical and
  // authority stations take Submit evidence (MOD-26). SYSTEM stations are
  // sealed by the Governor — no user action exists.
  if (station.completionAuthority === "SYSTEM") return null;
  if (station.completionAuthority === "DECLARATIVE") return "Complete";
  return "Submit evidence";
}

/**
 * Compute the full station graph view for a trade.
 *
 * @param records   recorded station states (from the hash-chained event log
 *                  and skip markers). Any station without a record derives
 *                  its status from its predecessors.
 * @param viewerPortal the requesting portal code (drives owns/readOnly).
 * @param legs      leg identifiers for leg-scoped stations (R20). When empty,
 *                  leg-scoped stations evaluate once with legId null.
 */
export function computeStationGraph(
  records: StationRecord[],
  viewerPortal: PortalCode,
  legs: Array<string | null> = [null],
): StationGraphResult {
  const recordByKey = new Map<string, StationRecord>();
  for (const r of records) {
    recordByKey.set(r.legId ? `${r.stationId}#${r.legId}` : r.stationId, r);
  }

  // Instantiate stations (leg-scoped stations × legs).
  const instances: StationInstance[] = [];
  for (const station of STATION_REGISTRY) {
    const legsForStation = station.legScoped ? legs : [null];
    for (const legId of legsForStation) {
      const key = legId ? `${station.id}#${legId}` : station.id;
      instances.push({
        station,
        key,
        legId,
        record: recordByKey.get(key),
        status: "NOT_STARTED",
        waitingOn: [],
      });
    }
  }
  const instanceByKey = new Map(instances.map((i) => [i.key, i]));

  // Resolve statuses (§32.1 parallel model):
  //   Pass 1 — recorded states (DONE / SKIPPED / ACTIVE / BLOCKED / EXCEPTION)
  //            apply unconditionally: the event already happened on the hash
  //            chain; the waitingOn display explains any anomaly.
  //   Pass 2 — unrecorded stations derive READY/NOT_STARTED from predecessors
  //            iteratively (a station is READY when every hard predecessor is
  //            DONE or SKIPPED; several READY stations may exist at once —
  //            the withdrawn v20.0 single-ACTIVE rule does not apply).
  for (const inst of instances) {
    if (inst.record) inst.status = inst.record.status;
  }
  let progress = true;
  while (progress) {
    progress = false;
    for (const inst of instances) {
      if (inst.record) continue; // recorded states are authoritative
      const depsSatisfied = inst.station.predecessors.every((pid) => {
        const pdef = getStation(pid);
        if (!pdef) return true; // asserted impossible by registry invariants
        // Leg-scoped dependency resolution: a leg-scoped predecessor on the
        // same leg, or the shipment-scoped instance when the predecessor is
        // not leg-scoped (R20).
        const pKey = pdef.legScoped && inst.legId ? `${pid}#${inst.legId}` : pid;
        const pInst = instanceByKey.get(pKey);
        return !pInst || statusSatisfiesDependency(pInst.status);
      });
      const next: StationStatus = depsSatisfied ? "READY" : "NOT_STARTED";
      if (inst.status !== next) {
        inst.status = next;
        progress = true;
      }
    }
  }

  // Populate waitingOn.
  for (const inst of instances) {
    for (const pid of inst.station.predecessors) {
      const pdef = getStation(pid)!;
      const pKey = pdef.legScoped && inst.legId ? `${pid}#${inst.legId}` : pid;
      const pInst = instanceByKey.get(pKey);
      if (pInst && !statusSatisfiesDependency(pInst.status)) {
        inst.waitingOn.push({ stationId: pid, legId: pInst.legId, status: pInst.status });
      }
    }
  }

  // Build views.
  const stations: StationView[] = instances.map((inst) => {
    const owns = inst.station.owner === viewerPortal;
    const participates = (inst.station.participants || []).includes(viewerPortal);
    const govViewer = viewerPortal === "GOV";
    const readOnly = !owns || (govViewer && !GOV_OWNED_STATIONS.has(inst.station.id));
    return {
      station: inst.station,
      key: inst.key,
      legId: inst.legId,
      status: inst.status,
      waitingOn: inst.waitingOn,
      owns,
      participates,
      actionLabel: readOnly ? null : actionLabelFor(inst.station, inst.status),
      readOnly,
    };
  });

  // Per-phase progress: completed-over-applicable (§32.6 — never linear %).
  const phases = Array.from(new Set(STATION_REGISTRY.map((s) => s.phase))).sort((a, b) => a - b);
  const phaseProgress = phases.map((phase) => {
    const phaseStations = stations.filter((s) => s.station.phase === phase);
    const skipped = phaseStations.filter((s) => s.status === "SKIPPED").length;
    const completed = phaseStations.filter((s) => statusSatisfiesDependency(s.status)).length;
    return {
      phase,
      total: phaseStations.length,
      completed,
      applicable: phaseStations.length - skipped,
    };
  });

  return {
    stations,
    phaseProgress,
    yourTurn: stations.filter((s) => s.owns && !s.readOnly && (s.status === "READY" || s.status === "ACTIVE")),
    blocked: stations.filter((s) => s.status === "BLOCKED" || s.status === "EXCEPTION"),
  };
}

/**
 * Derive StationRecords from a flat list of hash-chained trade events
 * (event name → station completion) plus skip markers. Unknown events are
 * ignored (§32.11: only catalogue events complete stations).
 */
export function deriveStationRecords(
  events: Array<{ eventType: string; legId?: string | null; at?: string; metadata?: any }>,
  skipMarkers: Array<{ stationId: string; legId?: string | null; reason?: string; at?: string }> = [],
): StationRecord[] {
  const records = new Map<string, StationRecord>();
  for (const station of STATION_REGISTRY) {
    for (const ev of events) {
      const matches = ev.eventType === station.outcomeEvent || ev.eventType === station.secondaryOutcomeEvent;
      if (!matches) continue;
      const key = ev.legId ? `${station.id}#${ev.legId}` : station.id;
      records.set(key, {
        stationId: station.id,
        legId: ev.legId ?? null,
        status: "DONE",
        outcomeEvent: ev.eventType,
        governorDecisionId: ev.metadata?.governorDecisionId,
        at: ev.at,
      });
    }
  }
  for (const m of skipMarkers) {
    const station = STATION_BY_ID.get(m.stationId);
    if (!station || !station.optional) continue; // only optional stations may skip
    const key = m.legId ? `${m.stationId}#${m.legId}` : m.stationId;
    if (records.has(key)) continue; // DONE wins over SKIPPED
    records.set(key, {
      stationId: m.stationId,
      legId: m.legId ?? null,
      status: "SKIPPED",
      skipReason: m.reason,
      at: m.at,
    });
  }
  return Array.from(records.values());
}
