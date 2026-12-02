// 6.9 — Late Fee Check
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { NextRequest, NextResponse } from "next/server";
import { calculateLateFees } from "@/lib/sgtx/payment-orchestration";

export async function POST() {
  const result = await calculateLateFees();
  return NextResponse.json(result);
}
