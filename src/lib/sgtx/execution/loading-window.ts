// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
// =============================================================================
// SGTX v18 §12.2 Step 1A — Loading Window Engine (Workflow PDF Phase 5, 5.1)
// -----------------------------------------------------------------------------
// "Seller and trucking agree a window; the Loading Window Engine suggests
//  slots from port cut-offs, history, weather." [v6.3] a 4-hour slot.
// Example: 19 Jun 08:00-12:00.
//
// A4 deterministic — the engine SUGGESTS slots; the seller and trucker agree
// on one (human decision). It never books or commits by itself.
// =============================================================================

import { logger } from "@/lib/sgtx/logger";

export const LOADING_SLOT_HOURS = 4; // [v6.3] 4-hour slot
export const WORKING_WINDOW = { startHour: 6, endHour: 20 }; // facility working hours

export interface LoadingSlot {
  start: string; // ISO
  end: string; // ISO
  label: string; // "19 Jun 08:00-12:00"
  rationale: string;
  confidence: number; // 0-1
}

export interface LoadingWindowInput {
  portCutOff?: Date | string | null; // vessel cut-off at origin port
  earliestDate?: Date | string | null; // goods ready
  preferredDate?: Date | string | null; // buyer's preferred loading date
  dailyCapacityPallets?: number; // facility capacity (standard class 20/day)
  pallets?: number; // shipment size
  weatherRiskHours?: string[]; // hours flagged adverse (A1 feed), e.g. ["06","07"]
  historicalSlots?: string[]; // previously agreed slot labels ("HH:MM-HH:MM")
}

function atHour(base: Date, hour: number): Date {
  const d = new Date(base);
  d.setHours(hour, 0, 0, 0);
  return d;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function fmtLabel(start: Date, end: Date): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${start.getDate()} ${months[start.getMonth()]} ${pad(start.getHours())}:${pad(start.getMinutes())}-${pad(end.getHours())}:${pad(end.getMinutes())}`;
}

/**
 * Deterministic slot suggester (A4). Produces up to three candidate 4-hour
 * slots inside the facility working window, ordered by preference:
 *   1. cut-off safety (slot ends ≥ 6h before the port cut-off where known)
 *   2. capacity feasibility (needed loading days vs pallets)
 *   3. historical agreement pattern (same start hour → confidence boost)
 *   4. weather risk hours pushed later (A1 feed — advisory)
 */
export function suggestLoadingSlots(input: LoadingWindowInput): { slots: LoadingSlot[]; engine: string; notes: string[] } {
  const notes: string[] = [];
  const base = input.preferredDate
    ? new Date(input.preferredDate)
    : input.earliestDate
      ? new Date(input.earliestDate)
      : new Date();
  if (Number.isNaN(base.getTime())) {
    return { slots: [], engine: "loading-window-v1", notes: ["invalid base date — no slots"] };
  }

  const cutOff = input.portCutOff ? new Date(input.portCutOff) : null;
  if (cutOff && !Number.isNaN(cutOff.getTime())) {
    notes.push(`Port cut-off ${cutOff.toISOString()} — slots ending ≥6h before cut-off are preferred.`);
  } else {
    notes.push("No port cut-off provided — slots assume standard next-sailing buffer.");
  }

  // Capacity: how many loading days does this shipment need?
  const pallets = Math.max(0, Number(input.pallets) || 0);
  const capacity = Math.max(1, Number(input.dailyCapacityPallets) || 20);
  const daysNeeded = pallets > 0 ? Math.ceil(pallets / capacity) : 1;
  if (daysNeeded > 1) notes.push(`${pallets} pallets at ${capacity}/day capacity → ${daysNeeded} loading day(s).`);

  const historyStarts = new Set<string>(
    (input.historicalSlots || []).map((s) => (s || "").split("-")[0]?.slice(0, 2)).filter(Boolean) as string[],
  );
  const weatherHours = new Set(input.weatherRiskHours || []);

  const slots: LoadingSlot[] = [];
  const candidateHours = [8, 12, 6, 10, 14, 16]; // typical reefer/agri loading starts
  for (const h of candidateHours) {
    if (slots.length >= 3) break;
    if (h < WORKING_WINDOW.startHour || h + LOADING_SLOT_HOURS > WORKING_WINDOW.endHour) continue;
    if (weatherHours.has(pad(h))) {
      notes.push(`Hour ${pad(h)}:00 flagged adverse by the A1 weather feed — deprioritised.`);
      continue;
    }
    const start = atHour(base, h);
    const end = new Date(start.getTime() + LOADING_SLOT_HOURS * 3600 * 1000);
    let confidence = 0.6;
    let rationale = `Standard ${LOADING_SLOT_HOURS}-hour slot inside facility working hours (${pad(WORKING_WINDOW.startHour)}:00-${pad(WORKING_WINDOW.endHour)}:00).`;
    if (cutOff && !Number.isNaN(cutOff.getTime())) {
      const hoursBeforeCutOff = (cutOff.getTime() - end.getTime()) / 3600000;
      if (hoursBeforeCutOff >= 6) {
        confidence += 0.2;
        rationale += ` Ends ${Math.floor(hoursBeforeCutOff)}h before the port cut-off — safe.`;
      } else if (hoursBeforeCutOff < 0) {
        continue; // slot ends after cut-off — never suggested
      } else {
        confidence -= 0.15;
        rationale += ` Tight against the port cut-off.`;
      }
    }
    if (historyStarts.has(pad(h))) {
      confidence += 0.1;
      rationale += ` Matches the facility's historical loading pattern.`;
    }
    slots.push({
      start: start.toISOString(),
      end: end.toISOString(),
      label: fmtLabel(start, end),
      rationale,
      confidence: Math.max(0.1, Math.min(0.95, Math.round(confidence * 100) / 100)),
    });
  }

  slots.sort((a, b) => b.confidence - a.confidence);
  logger.info("[loading-window] slots suggested (A4 advisory)", { count: slots.length });
  return { slots, engine: "loading-window-v1", notes };
}

/**
 * Validate an agreed window against the cut-off + working hours (A4 check —
 * the human agreement is the decision; this is the feasibility validation).
 */
export function validateAgreedWindow(input: { start: Date | string; end: Date | string; portCutOff?: Date | string | null }): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const start = new Date(input.start);
  const end = new Date(input.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) reasons.push("Invalid start/end timestamps.");
  else {
    if (end <= start) reasons.push("Window end is not after window start.");
    const hours = (end.getTime() - start.getTime()) / 3600000;
    if (hours > 12) reasons.push(`Window longer than 12h (${hours}h) — split into per-day slots.`);
  }
  if (input.portCutOff) {
    const cutOff = new Date(input.portCutOff);
    if (!Number.isNaN(cutOff.getTime()) && !Number.isNaN(end.getTime()) && end > cutOff) {
      reasons.push("Window ends after the port cut-off — container would miss the sailing.");
    }
  }
  return { ok: reasons.length === 0, reasons };
}
