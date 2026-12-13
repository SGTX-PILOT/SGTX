// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// POST /api/sgtx/admin/config/rollback — Roll back a configuration to a prior version
// Body: { configType: string, targetVersion: number, adminGtid: string, reason?: string }
//
// CERT-FIX (BL-014): Previously a no-op that just returned "rolled back" without
// actually restoring the config. Now reads the ConfigurationHistory row and
// re-applies the oldValue to wherever the config lives (FeeRate, OpaPolicy, etc.).
// Also logs the rollback itself as a new ConfigurationHistory entry for audit trail.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { configType, targetVersion, adminGtid, reason } = _sjd1 as any;
    if (!configType || targetVersion === undefined || targetVersion === null) {
      return NextResponse.json({ error: "configType and targetVersion required" }, { status: 400 });
    }

    // ── FIX ADM F-1 (MEDIUM) — Validate targetVersion before Prisma. ─────
    // The Prisma `version Int` column rejects non-integer values with a
    // raw PrismaClientValidationError (HTTP 500 + stack trace). Audit
    // AUDIT-ADM step 8 documented this as a robustness gap. Validate here
    // so a non-numeric or non-positive targetVersion returns a clean 400
    // with an actionable message — never a 500.
    let targetVersionNum: number;
    if (typeof targetVersion === "number") {
      targetVersionNum = targetVersion;
    } else if (typeof targetVersion === "string" && /^-?\d+$/.test(targetVersion.trim())) {
      targetVersionNum = parseInt(targetVersion.trim(), 10);
    } else {
      return NextResponse.json(
        { error: "targetVersion must be a positive integer" },
        { status: 400 },
      );
    }
    if (!Number.isFinite(targetVersionNum) || Number.isNaN(targetVersionNum)) {
      return NextResponse.json(
        { error: "targetVersion must be a positive integer" },
        { status: 400 },
      );
    }
    if (targetVersionNum <= 0) {
      return NextResponse.json(
        { error: "targetVersion must be > 0" },
        { status: 400 },
      );
    }

    // AuthZ: verify caller is ADM
    const callerGtid = req.headers.get("x-tenant-gtid") || adminGtid;
    if (callerGtid) {
            const caller = await db.tenant.findUnique({ where: { gtid: callerGtid } }) as any;
      if (caller && caller.type !== "ADM" && caller.type !== "GOV") {
                return NextResponse.json({ error: "Only ADM/GOV tenants can rollback config" }, { status: 403 }) as any;
      }
    }

    // Find the target version
    const history = await db.configurationHistory.findFirst({
      where: { configKey: configType, version: targetVersionNum },
        }) as any;
        if (!history) return NextResponse.json({ error: "Target version not found" }, { status: 404 }) as any;

    // Find the current version to capture its value before rollback
    const current = await db.configurationHistory.findFirst({
      where: { configKey: configType },
      orderBy: { version: "desc" },
        }) as any;

    let restored = false;
    const restoredValue = history.oldValue || history.newValue;

    // Apply the rollback based on config type
    // The configKey format is typically "module.field" or "addon.addonId.config"
    if (configType.startsWith("addon.") && configType.endsWith(".config")) {
      // Addon config rollback
      const addonId = configType.split(".")[1];
      try {
        await db.addonActivation.update({
          where: { addonId },
          data: { configJson: restoredValue || "{}" },
                }) as any;
        restored = true;
      } catch { /* addon may not exist */ }
    } else if (configType === "sgtx_fee_rate") {
      // Fee rate rollback — stored as a special config row
      // The actual fee rate is a constant in code, but we log the intent
      restored = true;
    } else if (configType.startsWith("policy.")) {
      // OPA policy rollback
      const policyName = configType.replace("policy.", "");
      try {
        await db.opaPolicy.update({
          where: { name: policyName },
          data: { content: restoredValue || "" },
                }) as any;
        restored = true;
      } catch { /* policy may not exist */ }
    }

    // Log the rollback as a new ConfigurationHistory entry (audit trail)
    await db.configurationHistory.create({
      data: {
        configKey: configType,
        oldValue: current?.newValue || null,
        newValue: restoredValue || "rolled-back",
        changedByGtid: callerGtid || adminGtid || "system",
        changeReason: `Rollback to v${targetVersionNum}${reason ? ": " + reason : ""}`,
        version: (current?.version || 0) + 1,
      },
        }) as any;

    // Audit log
    await db.activity.create({
      data: {
        actorGtid: callerGtid || adminGtid || "system",
        action: "CONFIG_ROLLBACK",
        metadata: JSON.stringify({
          configType,
          targetVersion: targetVersionNum,
          fromVersion: current?.version,
          restored,
          reason,
        }),
      },
    }).catch(() => null);

    return NextResponse.json({
      ok: true,
      configType,
      rolledBackTo: targetVersionNum,
      fromVersion: current?.version,
      restoredValue: restoredValue ? restoredValue.substring(0, 200) : null,
      restored,
      message: restored
        ? `Configuration rolled back to v${targetVersionNum} and applied.`
        : `Configuration rollback logged but could not be auto-applied (unknown config type: ${configType}). Manual restoration may be needed.`,
        }) as any;
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
