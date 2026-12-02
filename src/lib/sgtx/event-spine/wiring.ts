/**
 * SGTX Master Amendment — L6 Event-Spine Wiring Helper (Innovation Cycle 2)
 * ===========================================================================
 *
 * Shared helper for API routes that append a CanonicalEvent to the immutable
 * hash-chained spine (§12-18) without letting a spine failure ever fail the
 * business action.
 *
 * Design contract (L6, continuation of REC-1):
 *   - FIRE-AND-FORGET: `fireSpineEvent` never blocks the route response and
 *     never throws. The append runs in the background; any rejection is
 *     logged via the SGTX structured logger and swallowed.
 *   - IDEMPOTENT: callers pass a stable `idempotencyKey` per business fact
 *     (§18), so retry-safe routes append at most one event per fact.
 *   - STRUCTURED PAYLOAD: `appendEvent` has no dedicated payload column, so
 *     route wirings carry the structured payload in `authorizationContext`
 *     (a JSON column that is part of the canonical SHA-256 payload) and a
 *     human-readable summary in `notes`.
 *
 * Import from routes as:
 *   import { fireSpineEvent } from "@/lib/sgtx/event-spine/wiring";
 */

import { appendEvent } from "./index";
import type { AppendEventInput } from "./index";
import { logger } from "@/lib/sgtx/logger";

/**
 * Append a canonical spine event in the background (non-blocking, fail-soft).
 *
 * @param input    the AppendEventInput (must carry eventType; should carry
 *                 ustn, actor, sourceReference and a stable idempotencyKey)
 * @param routeTag short route identifier used in log lines, e.g.
 *                 "[v1/quote/submit]"
 */
export function fireSpineEvent(
  input: AppendEventInput,
  routeTag: string,
): void {
  if (!input || !input.eventType) {
    logger.warn(`[${routeTag}] fireSpineEvent rejected: missing eventType`);
    return;
  }
  try {
    void appendEvent(input).catch((err: unknown) => {
      // A spine failure must NEVER fail the business action — log and drop.
      logger.warn(
        `[${routeTag}] canonical spine append failed (non-blocking)`,
        {
          error: err instanceof Error ? err.message : String(err),
          eventType: input.eventType,
          ustn: input.ustn ?? null,
        },
      );
    });
  } catch (err: unknown) {
    // appendEvent is internally guarded (it returns null instead of throwing),
    // but this belt-and-braces guard guarantees the contract even if that
    // ever changes.
    logger.warn(
      `[${routeTag}] canonical spine append failed synchronously (non-blocking)`,
      {
        error: err instanceof Error ? err.message : String(err),
        eventType: input.eventType,
      },
    );
  }
}
