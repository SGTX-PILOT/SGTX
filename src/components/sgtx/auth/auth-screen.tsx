"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useAppStore, type SessionUser } from "@/store/app-store";
import { useBootstrap } from "@/hooks/use-sgtx";
import { PORTALS } from "@/components/sgtx/shell/nav-config";
import { SyntheticChip } from "@/components/sgtx/ui-kit";
import type { PortalType } from "@/store/app-store";

/* ═══════════════════════════════════════════════════════════════════════════
   Auth — demo access. One synthetic user per participant tenant (13 cards).
   ═══════════════════════════════════════════════════════════════════════════ */

const GROUPS: { label: string; portals: PortalType[] }[] = [
  { label: "Trade Parties", portals: ["BUYER", "SELLER"] },
  { label: "Service Providers", portals: ["LAB", "QC", "LSP", "SHIP", "CBR"] },
  { label: "Financial", portals: ["BANK", "PFI"] },
  { label: "Oversight & Registry", portals: ["GOV", "ADM", "MP"] },
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => /^[A-Za-zÀ-ÿ]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function AuthScreen() {
  const setScreen = useAppStore((s) => s.setScreen);
  const login = useAppStore((s) => s.login);
  const boot = useBootstrap();
  const tenants = boot.data?.tenants ?? [];

  const pick = (u: SessionUser) => {
    const portalLabel = PORTALS[u.portalType]?.label ?? u.portalType;
    toast.success(`Signed in as ${u.userName} — ${portalLabel}`);
    login(u);
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-background text-foreground">
      <div aria-hidden className="grid-pattern pointer-events-none absolute inset-0 opacity-40" />

      {/* Top bar */}
      <header className="relative z-10 border-b border-border">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <button
            type="button"
            onClick={() => setScreen("landing")}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Back to landing
          </button>
          <SyntheticChip />
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <h1 className="font-display text-3xl font-extrabold tracking-tight">
          Demo access
        </h1>
        <p className="mt-2 text-muted-foreground">
          Choose a participant role — one synthetic user per tenant. The portal
          you pick defines what you can see and do (§3.2 role scoping).
        </p>

        {/* MVP-01 / MVP-10 banner */}
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            Synthetic L1 demonstration environment. No real parties, payments or
            networks. (MVP-01/MVP-10)
          </p>
        </div>

        {/* Skeletons while loading */}
        {boot.isLoading ? (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-36 rounded-2xl" />
            ))}
          </div>
        ) : (
          GROUPS.map((group) => {
            const users = group.portals.flatMap((p) =>
              tenants
                .filter((t) => t.portalType === p)
                .flatMap((t) =>
                  t.users.map((u) => ({ tenant: t, user: u, portalType: p })),
                ),
            );
            if (!users.length) return null;
            return (
              <section key={group.label} className="mt-10">
                <h2 className="flex items-center gap-3 text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                  {group.label}
                  <span className="h-px flex-1 bg-border" aria-hidden />
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {users.map(({ tenant, user, portalType }) => {
                    const meta = PORTALS[portalType];
                    const session: SessionUser = {
                      userId: user.id,
                      tenantId: tenant.id,
                      tenantName: tenant.name,
                      gtid: tenant.gtid,
                      portalType,
                      userName: user.name,
                      jobTitle: user.jobTitle,
                    };
                    return (
                      <motion.button
                        key={user.id}
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => pick(session)}
                        className="card-hover group cursor-pointer rounded-2xl border border-border bg-card p-4 text-left shadow-soft"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className="grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold text-white shadow-soft"
                            style={{
                              background: `linear-gradient(135deg, ${meta.color} 0%, color-mix(in srgb, ${meta.color} 55%, #101a17) 100%)`,
                            }}
                            aria-hidden
                          >
                            {initials(user.name)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {user.name}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {user.jobTitle}
                            </p>
                          </div>
                          <Badge
                            variant="outline"
                            className="shrink-0 border-border bg-muted/50 text-[10px] text-muted-foreground"
                          >
                            {meta.label}
                          </Badge>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-foreground">
                              {tenant.name}
                            </p>
                            <p className="truncate font-mono text-[10px] text-muted-foreground">
                              {tenant.gtid}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md bg-success/12 px-2 py-1 text-[10px] font-semibold text-success">
                            Trust {tenant.trustScore}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </main>

      <footer className="relative z-10 mt-auto border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-6 text-xs leading-relaxed text-muted-foreground">
          © 2026 JOZOUR, LLC — SGTX is operated by JOZOUR. Synthetic
          demonstration data only. Preparation and controlled proof of concept —
          not production-authorized.
        </div>
      </footer>
    </div>
  );
}
