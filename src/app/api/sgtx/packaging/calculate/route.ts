import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// POST /api/sgtx/packaging/calculate
// Body: { packs: [{packNo, label, weightKg}], tareWeightKg, boxType, hsCode?, commodityName?, ustn? }
// Returns: { totalPacks, totalNetKg, totalGrossKg, packs }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { packs, tareWeightKg = 0, boxType = "CORRUGATED_CARTON", hsCode, commodityName, ustn } = body;

    if (!Array.isArray(packs) || packs.length === 0) {
      return NextResponse.json({ error: "packs array required (min 1 pack)" }, { status: 400 });
    }

    const normalizedPacks = packs.map((p: any, i: number) => ({
      packNo: p.packNo || i + 1,
      label: p.label || `Pack ${i + 1}`,
      weightKg: Number(p.weightKg) || 0,
    }));

    const totalNetKg = normalizedPacks.reduce((sum: number, p: any) => sum + p.weightKg, 0);
    const totalGrossKg = totalNetKg + Number(tareWeightKg);
    const totalPacks = normalizedPacks.length;

    const config = await db.packConfiguration.create({
      data: {
        configId: `PC-${Date.now()}`,
        ustn: ustn || null,
        hsCode: hsCode || null,
        commodityName: commodityName || null,
        boxType,
        tareWeightKg: Number(tareWeightKg),
        packsJson: JSON.stringify(normalizedPacks),
        totalPacks,
        totalNetKg,
        totalGrossKg,
      },
    });

    return NextResponse.json({
      configId: config.configId,
      totalPacks,
      totalNetKg: Math.round(totalNetKg * 1000) / 1000,
      totalGrossKg: Math.round(totalGrossKg * 1000) / 1000,
      tareWeightKg: Number(tareWeightKg),
      packs: normalizedPacks,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
