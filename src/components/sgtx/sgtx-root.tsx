"use client";

import { useSyncExternalStore } from "react";
import { useAppStore } from "@/store/app-store";
import { Landing } from "@/components/sgtx/landing/landing";
import { AuthScreen } from "@/components/sgtx/auth/auth-screen";
import { AppShell } from "@/components/sgtx/shell/app-shell";

const emptySubscribe = () => () => {};

/**
 * SPA root. Hydration-safe: the persisted zustand store may rehydrate to
 * `app` on the client while the server rendered `landing`, so we gate on a
 * hydration flag (client snapshot true, server snapshot false) and render
 * Landing until the first client commit completes.
 */
export function SgtxRoot() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const screen = useAppStore((s) => s.screen);
  const session = useAppStore((s) => s.session);

  if (!mounted) {
    return <Landing />;
  }

  if (screen === "app" && session) {
    return <AppShell />;
  }
  if (screen === "auth") {
    return <AuthScreen />;
  }
  return <Landing />;
}

export default SgtxRoot;
