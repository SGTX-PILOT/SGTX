"use client";

import { BadgeCheck, Info } from "lucide-react";
import { humanize, useBootstrap } from "@/hooks/use-sgtx";
import {
  DetailRow,
  EmptyState,
  SectionCard,
  StatusBadge,
} from "@/components/sgtx/ui-kit";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { getPortalMeta } from "@/components/sgtx/shell/nav-config";
import {
  ListSkeleton,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  usePortalSession,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   MP (saved-contacts registry) portal screens — contacts, capabilities.
   Saved contacts only: no open marketplace, no public ranking, no RFQ
   broadcasting (§2.4 explicit prohibitions).
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Saved contacts ─────────────────────────────────────────────────────── */

export function MpContacts() {
  const session = usePortalSession();
  const boot = useBootstrap();

  if (!session) return <NoSessionState />;

  const tenants = boot.data?.tenants ?? [];

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Saved contacts"
        description="Directory of known participants on the platform. Contact details are shared by consent — never scraped or inferred."
      />

      <p className="flex items-start gap-2.5 rounded-lg border border-info/30 bg-info/10 px-3.5 py-3 text-xs leading-relaxed text-info">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Saved contacts only — no open marketplace, public ranking or RFQ
        broadcasting (§2.4 explicit prohibitions).
      </p>

      <SectionCard
        title="Contacts"
        description="Every tenant on the platform with its registry identity and trust score."
        contentClassName="space-y-3"
      >
        {boot.isLoading ? (
          <ListSkeleton rows={4} height="h-24" />
        ) : tenants.length === 0 ? (
          <EmptyState
            title="No contacts in the registry"
            description="Tenants appear here once the platform registers them."
          />
        ) : (
          <ScrollList>
            {tenants.map((t) => {
              const portalLabel = getPortalMeta(t.portalType).label;
              return (
                <div
                  key={t.id}
                  className="rounded-xl border border-border bg-card/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="text-sm font-semibold">{t.name}</span>
                    <span className="rounded-md border border-border bg-muted/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {portalLabel}
                    </span>
                    <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                      Trust {t.trustScore}/100
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    {t.gtid}
                  </p>
                  <div className="mt-2.5">
                    <Progress value={t.trustScore} className="h-2" aria-label={`Trust score ${t.trustScore} of 100`} />
                  </div>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {t.country}
                    {t.city ? ` · ${t.city}` : ""} · {t.roleLabel}
                  </p>
                </div>
              );
            })}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Capabilities ────────────────────────────────────────────────────────── */

export function MpCapabilities() {
  const session = usePortalSession();
  const boot = useBootstrap();

  if (!session) return <NoSessionState />;

  const capabilities = boot.data?.capabilities ?? [];

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Capabilities"
        description="Payment provider capability records. Routes are rechecked against this registry before every decision — never assumed."
      />

      <p
        className={cn(
          "flex items-start gap-2.5 rounded-lg border border-success/30 bg-success/10 px-3.5 py-3 text-xs leading-relaxed text-success",
        )}
      >
        <BadgeCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Verified capability registry — rechecked before every route decision (§5.2).
      </p>

      <SectionCard
        title="Provider capabilities"
        description="Licence, corridor and scope per payment provider in the synthetic registry."
        contentClassName="space-y-3"
      >
        {boot.isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : capabilities.length === 0 ? (
          <EmptyState
            title="No capabilities registered"
            description="No payment provider capability records exist in the synthetic registry."
          />
        ) : (
          <ScrollList>
            {capabilities.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-border bg-card/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="text-sm font-semibold">{c.legalEntity}</span>
                  <span className="rounded-md border border-border bg-muted/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {humanize(c.serviceScope)}
                  </span>
                  <span className="ml-auto">
                    <StatusBadge status={c.status} compact />
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs text-muted-foreground">
                  {c.licenceRef}
                </p>
                <div className="mt-2.5 grid gap-x-6 gap-y-0 sm:grid-cols-2">
                  <DetailRow label="Corridor" value={c.corridor} />
                  <DetailRow label="Currencies" value={c.currencies} mono />
                  <DetailRow label="Regulator" value={c.regulator} />
                  <DetailRow label="Jurisdiction" value={c.jurisdiction} />
                </div>
              </div>
            ))}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}
