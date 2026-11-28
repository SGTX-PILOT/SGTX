"use client";

// /trades/[ustn]/simple-mode — Simple Mode workspace (manual execution,
// automated workflow steps). See SimpleModeScreen for the full layout.

import { use } from "react";
import { SimpleModeScreen } from "@/components/sgtx/simple-mode/SimpleModeScreen";

export default function SimpleModePage({ params }: { params: Promise<{ ustn: string }> }) {
  const { ustn } = use(params);
  return <SimpleModeScreen ustn={decodeURIComponent(ustn)} />;
}
