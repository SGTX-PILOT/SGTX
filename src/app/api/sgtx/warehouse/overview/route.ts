// SGTX — §22 Warehouse: LSP portal warehouse overview (per operator).
// GET /api/sgtx/warehouse/overview?operator=<gtid>
//
// Aggregates REAL warehouse state for the operator's facilities:
//   • warehouses: Warehouse rows where operatorGtid = operator
//   • per warehouse: receipts (latest + status counts), inventory items
//     (units on hand, distinct SKUs, zone aggregation from locationCode),
//     movements (latest), and condition/quarantine alerts.
// Every number on the LSP "Warehouse" tab comes from here — the previous
// implementation hardcoded "68% utilisation", "0 temperature alerts" and a
// static 4-zone table.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export const dynamic = "force-dynamic";

interface ZoneAgg {
  zone: string;
  skus: Set<string>;
  units: number;
  quarantined: number;
}

export async function GET(req: NextRequest) {
  try {
    const operator = req.nextUrl.searchParams.get("operator") || "";
    if (!operator) {
      return NextResponse.json({ ok: false, error: "operator query param required" }, { status: 400 });
    }
    const warehouses = await db.warehouse.findMany({
      where: { operatorGtid: operator },
      orderBy: { createdAt: "asc" },
      take: 10,
    });
    const facilities = await Promise.all(
      warehouses.map(async (w: any) => {
        const [receipts, inventory, movements] = await Promise.all([
          db.warehouseReceipt.findMany({ where: { warehouseId: w.id }, orderBy: { createdAt: "desc" }, take: 50 }),
          db.warehouseInventoryItem.findMany({ where: { warehouseId: w.id } }),
          db.warehouseMovement.findMany({ where: { warehouseId: w.id }, orderBy: { timestamp: "desc" }, take: 15 }),
        ]);

        // status counts for receipts
        const receiptStatusCounts: Record<string, number> = {};
        for (const r of receipts) receiptStatusCounts[r.status] = (receiptStatusCounts[r.status] ?? 0) + 1;

        // condition / quarantine alerts — real signals, not fabricated
        const alerts: string[] = [];
        const damaged = receipts.filter((r: any) => r.condition && ["DAMAGED", "SHORTAGE", "SURPLUS"].includes(r.condition));
        for (const d of damaged) {
          alerts.push(`${d.condition} on receipt ${d.ustn}${d.quarantineReason ? ` — ${d.quarantineReason}` : ""}`);
        }
        const quarantinedItems = inventory.filter((i: any) => i.status === "QUARANTINED").length;

        // zone aggregation derived from inventory locationCode (e.g. "A-01-02" → Zone A)
        const zoneMap = new Map<string, ZoneAgg>();
        for (const item of inventory) {
          const code = String(item.locationCode || "");
          const zone = code.trim() ? (code.split(/[-/]/)[0].toUpperCase().length > 0 ? `Zone ${code.split(/[-/]/)[0].toUpperCase()}` : "Unassigned") : "Unassigned";
          let agg = zoneMap.get(zone);
          if (!agg) {
            agg = { zone, skus: new Set(), units: 0, quarantined: 0 };
            zoneMap.set(zone, agg);
          }
          agg.skus.add(item.sku);
          agg.units += item.quantity || 0;
          if (item.status === "QUARANTINED") agg.quarantined += 1;
        }
        if (inventory.length > 0 && zoneMap.size === 0) {
          zoneMap.set("Unassigned", { zone: "Unassigned", skus: new Set(inventory.map((i: any) => i.sku)), units: inventory.reduce((s: number, i: any) => s + (i.quantity || 0), 0), quarantined: quarantinedItems });
        }

        const unitsOnHand = inventory
          .filter((i: any) => i.status === "AVAILABLE" || i.status === "RESERVED")
          .reduce((s: number, i: any) => s + (i.quantity || 0), 0);

        return {
          id: w.id,
          gtid: w.gtid,
          name: w.name,
          city: w.city,
          countryCode: w.countryCode,
          dockDoors: w.dockDoors,
          receipts: receipts.map((r: any) => ({
            id: r.id, ustn: r.ustn, status: r.status, asnRef: r.asnRef,
            dockDoor: r.dockDoor, condition: r.condition, quantity: r.quantity,
            sku: r.sku, createdAt: r.createdAt, arrivedAt: r.arrivedAt,
          })),
          receiptStatusCounts,
          inventory: {
            distinctSkus: new Set(inventory.map((i: any) => i.sku)).size,
            unitsOnHand,
            quarantined: quarantinedItems,
            dispatched: inventory.filter((i: any) => i.status === "DISPATCHED").length,
          },
          zones: Array.from(zoneMap.values()).map((z) => ({
            zone: z.zone,
            skus: z.skus.size,
            units: Math.round(z.units * 100) / 100,
            quarantined: z.quarantined,
          })),
          movements: movements.map((m: any) => ({
            id: m.id, movementType: m.movementType, ustn: m.ustn,
            fromLocation: m.fromLocation, toLocation: m.toLocation,
            timestamp: m.timestamp,
          })),
          alerts,
          alertCount: alerts.length + quarantinedItems,
        };
      }),
    );
    return NextResponse.json({ ok: true, warehouses: facilities });
  } catch (e: any) {
    logger.error("[warehouse/overview] GET failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}
