"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "next-themes";
import {
  Bot,
  ChevronRight,
  Command as CommandIcon,
  LogOut,
  Menu,
  Moon,
  Repeat,
  Sun,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAppStore } from "@/store/app-store";
import { useOverview } from "@/hooks/use-sgtx";
import { getPortalMeta } from "@/components/sgtx/shell/nav-config";
import { PortalHome } from "@/components/sgtx/portal/portal-home";
import { CaseWorkspace } from "@/components/sgtx/case-workspace/case-workspace";
import { WedjatPanel } from "@/components/sgtx/wedjat/wedjat-panel";
import { SyntheticChip } from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";

/* ═══════════════════════════════════════════════════════════════════════════
   AppShell — desktop: fixed sidebar + sticky glass topbar; mobile: sheet nav.
   Content: PortalHome (dashboard) or CaseWorkspace (open trade).
   ═══════════════════════════════════════════════════════════════════════════ */

export function AppShell() {
  const session = useAppStore((s) => s.session)!;
  const selectedCaseId = useAppStore((s) => s.selectedCaseId);
  const activeNav = useAppStore((s) => s.activeNav);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const selectCase = useAppStore((s) => s.selectCase);
  const setScreen = useAppStore((s) => s.setScreen);
  const logout = useAppStore((s) => s.logout);
  const commandOpen = useAppStore((s) => s.commandOpen);
  const setCommandOpen = useAppStore((s) => s.setCommandOpen);

  const isMobile = useIsMobile();
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [wedjatOpen, setWedjatOpen] = React.useState(false);
  const meta = getPortalMeta(session.portalType);
  const overview = useOverview(session.tenantId);
  const cases = overview.data?.cases ?? [];
  const openCase = cases.find((c) => c.id === selectedCaseId);
  const { theme, setTheme } = useTheme();

  /* ⌘K / Ctrl+K */
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setCommandOpen]);

  const goNav = (key: string) => {
    selectCase(null);
    setActiveNav(key);
  };

  const navLabel = selectedCaseId
    ? (openCase?.caseRef ?? "Trade case")
    : (meta.nav.find((n) => n.key === activeNav)?.label ??
      activeNav.charAt(0).toUpperCase() + activeNav.slice(1));

  /* ── Sidebar body (shared between desktop rail and mobile sheet) ─────── */
  const sidebarBody = (
    <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
      {/* Tenant block */}
      <div className="border-b border-sidebar-border p-4">
        <div className="flex items-center gap-3">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-xl text-white shadow-soft"
            style={{
              background: `linear-gradient(135deg, ${meta.color} 0%, color-mix(in srgb, ${meta.color} 45%, #14211e) 100%)`,
            }}
            aria-hidden
          >
            <meta.icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{session.tenantName}</p>
            <p className="truncate font-mono text-[10px] text-muted-foreground">
              {session.gtid}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <SyntheticChip />
          <Badge
            variant="outline"
            className="border-border bg-muted/50 text-[10px] text-muted-foreground"
          >
            {meta.label}
          </Badge>
        </div>
      </div>

      {/* Case context bar */}
      {selectedCaseId ? (
        <div className="border-b border-sidebar-border bg-primary/8 px-4 py-3">
          <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Open case
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="truncate font-mono text-xs font-medium text-foreground">
              {openCase?.caseRef ?? selectedCaseId.slice(0, 8)}
            </span>
            <button
              type="button"
              aria-label="Close case"
              onClick={() => selectCase(null)}
              className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {/* Nav */}
      <nav className="min-h-0 flex-1 overflow-y-auto p-3">
        <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
          {meta.label} workspace
        </p>
        <ul className="space-y-1">
          {meta.nav.map((item) => {
            const active = !selectedCaseId && activeNav === item.key;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  onClick={() => goNav(item.key)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                    active
                      ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-soft"
                      : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                  )}
                >
                  <item.icon
                    className={cn("size-4 shrink-0", active ? "text-primary" : undefined)}
                    aria-hidden
                  />
                  <span className="truncate">{item.label}</span>
                  {active ? (
                    <span className="ml-auto size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer actions */}
      <div className="flex gap-2 border-t border-sidebar-border p-3">
        <Button
          variant="outline"
          size="sm"
          className="h-10 min-w-0 flex-1"
          onClick={() => setScreen("auth")}
        >
          <Repeat className="size-3.5" aria-hidden />
          Switch role
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-10 min-w-0 flex-1 text-muted-foreground hover:text-foreground"
          onClick={() => {
            logout();
            toast("Signed out — demo session cleared");
          }}
        >
          <LogOut className="size-3.5" aria-hidden />
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-sidebar-border md:block">
        {sidebarBody}
      </aside>

      {/* Main column */}
      <div className="flex min-h-screen w-full flex-col md:pl-64">
        {/* Topbar */}
        <header className="sticky top-0 z-30 glass border-x-0 border-t-0">
          <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 px-4 md:px-6">
            {isMobile ? (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11 -ml-2"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open navigation"
                >
                  <Menu className="size-5" aria-hidden />
                </Button>
                <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
                  <SheetContent
                    side="left"
                    className="w-72 border-sidebar-border bg-sidebar p-0"
                  >
                    <SheetTitle className="sr-only">Navigation</SheetTitle>
                    {sidebarBody}
                  </SheetContent>
                </Sheet>
              </>
            ) : null}

            {/* Breadcrumb */}
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden shrink-0 text-muted-foreground sm:inline">
                {meta.label}
              </span>
              <ChevronRight
                className="hidden size-3.5 text-muted-foreground/60 sm:inline"
                aria-hidden
              />
              <span
                className={cn(
                  "truncate font-medium text-foreground",
                  selectedCaseId && "font-mono text-xs",
                )}
              >
                {navLabel}
              </span>
              {selectedCaseId ? (
                <button
                  type="button"
                  onClick={() => selectCase(null)}
                  className="ml-1 grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
                  aria-label="Close case"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              {/* Command palette */}
              <Button
                variant="ghost"
                size="sm"
                className="h-11 gap-2 px-3 text-muted-foreground"
                onClick={() => setCommandOpen(true)}
                aria-label="Open command palette"
              >
                <CommandIcon className="size-4" aria-hidden />
                <span className="hidden font-mono text-[11px] sm:inline">⌘K</span>
              </Button>

              {/* Theme toggle */}
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                aria-label="Toggle theme"
              >
                {theme === "light" ? (
                  <Sun className="size-4" aria-hidden />
                ) : (
                  <Moon className="size-4" aria-hidden />
                )}
              </Button>

              {/* Wedjat AI copilot (advisory-only, §18) */}
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      onClick={() => setWedjatOpen(true)}
                      aria-label="Open Wedjat AI copilot"
                    >
                      <Bot className="size-4" aria-hidden />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Wedjat AI — advisory copilot</TooltipContent>
                </Tooltip>
              </TooltipProvider>

              {/* User dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="ml-1 flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full pr-2 pl-1 transition-colors hover:bg-muted/60"
                    aria-label="Account menu"
                  >
                    <Avatar className="size-9">
                      <AvatarFallback
                        className="text-xs font-bold text-white"
                        style={{
                          background: `linear-gradient(135deg, ${meta.color} 0%, color-mix(in srgb, ${meta.color} 45%, #14211e) 100%)`,
                        }}
                      >
                        {session.userName
                          .split(/\s+/)
                          .filter((w) => /^[A-Za-zÀ-ÿ]/.test(w))
                          .slice(0, 2)
                          .map((w) => w[0]!.toUpperCase())
                          .join("")}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden min-w-0 text-left md:block">
                      <span className="block truncate text-sm leading-tight font-medium">
                        {session.userName}
                      </span>
                      <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                        {session.jobTitle}
                      </span>
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel>
                    <p className="text-sm font-medium">{session.userName}</p>
                    <p className="text-xs font-normal text-muted-foreground">
                      {session.jobTitle} · {session.tenantName}
                    </p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setScreen("auth")}>
                    <Repeat className="size-4" aria-hidden /> Switch role
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      logout();
                      toast("Signed out — demo session cleared");
                    }}
                  >
                    <LogOut className="size-4" aria-hidden /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1">
          <div className="mx-auto w-full max-w-[1400px] px-4 py-4 md:px-6 md:py-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedCaseId ?? `${session.tenantId}:${activeNav}:${isMobile}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15, ease: "easeOut" }}
              >
                {selectedCaseId ? (
                  <CaseWorkspace
                    caseId={selectedCaseId}
                    tenantId={session.tenantId}
                    session={session}
                  />
                ) : (
                  <PortalHome
                    portal={session.portalType}
                    session={session}
                    activeNav={activeNav}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Wedjat AI copilot slide-over */}
      <WedjatPanel open={wedjatOpen} onOpenChange={setWedjatOpen} />

      {/* Command palette */}
      <CommandDialog
        open={commandOpen}
        onOpenChange={setCommandOpen}
        title="SGTX command palette"
        description="Navigate the workspace and open trade cases."
      >
        <CommandInput placeholder="Type a command or case reference…" />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Actions">
            <CommandItem
              onSelect={() => {
                setCommandOpen(false);
                setWedjatOpen(true);
              }}
            >
              Ask Wedjat AI (advisory copilot)
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setCommandOpen(false);
                goNav("trades");
              }}
            >
              Open trades list
            </CommandItem>
            {session.portalType === "BUYER" ? (
              <CommandItem
                onSelect={() => {
                  setCommandOpen(false);
                  goNav("new-trade");
                }}
              >
                New trade (buyer)
              </CommandItem>
            ) : null}
            <CommandItem
              onSelect={() => {
                setTheme(theme === "dark" ? "light" : "dark");
                setCommandOpen(false);
              }}
            >
              Toggle theme
            </CommandItem>
            <CommandItem
              onSelect={() => {
                setCommandOpen(false);
                setScreen("auth");
              }}
            >
              Switch role
            </CommandItem>
            {session.portalType === "SHIP" ? (
              <CommandItem
                onSelect={() => {
                  setCommandOpen(false);
                  goNav("tracking");
                }}
              >
                Live vessel tracking
              </CommandItem>
            ) : null}
          </CommandGroup>
          {cases.length ? (
            <CommandGroup heading="Trade cases">
              {cases.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.caseRef} ${c.commodity} ${c.ustn ?? ""}`}
                  onSelect={() => {
                    setCommandOpen(false);
                    selectCase(c.id);
                  }}
                >
                  Open {c.caseRef} — {c.commodity}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
      </CommandDialog>
    </div>
  );
}
