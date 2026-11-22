"use client";

import { useState, useEffect, useCallback } from "react";
import { Users, Shield, Loader2, Lock, Unlock, ChevronDown, ChevronRight, Check } from "lucide-react";
import { fetchWithAuth } from "@/lib/cockpit/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PORTAL_MAP, PORTALS } from "@/lib/sgtx/portal-config";
import { PORTAL_WORKSPACES, tabsInWorkspace } from "@/lib/sgtx/workspace-config";

interface Employee {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
  avatarColor?: string;
  lastLoginAt?: string;
  tenantGtid: string;
  portalAccess: { portalId: string; restrictMode: string; allowedTabs: string; deniedTabs: string }[];
}

interface PortalTabInfo {
  id: string;
  label: string;
  group: string;
}

export function EmployeeAccessManager({ tenantGtid }: { tenantGtid: string }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth(`/api/sgtx/employee-access/list?tenant=${tenantGtid}`);
      const d = await res.json();
      if (d.error) throw new Error(d.error);
      setEmployees(d.employees || []);
    } catch (e: any) {
      toast.error(e.message);
    }
    setLoading(false);
  }, [tenantGtid]);

  useEffect(() => { loadEmployees(); }, [loadEmployees]);

  const toggleExpand = (id: string) => setExpandedId(prev => prev === id ? null : id);

  const updateAccess = async (employeeId: string, portalId: string, restrictMode: string, allowedTabs: string[], deniedTabs: string[]) => {
    setSaving(true);
    try {
      const res = await fetchWithAuth("/api/sgtx/employee-access", {
        method: "PUT",
        body: JSON.stringify({ employeeId, portalId, restrictMode, allowedTabs, deniedTabs }),
      });
      const d = await res.json();
      if (d.error) throw new Error(d.error);
      toast.success(`${d.employee}: ${restrictMode === "ALL" ? "full access" : restrictMode === "ALLOWLIST" ? `${allowedTabs.length} tabs allowed` : `${deniedTabs.length} tabs denied`}`);
      loadEmployees();
    } catch (e: any) {
      toast.error(e.message);
    }
    setSaving(false);
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
            <Shield className="w-4.5 h-4.5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-foreground">Employee Portal Access Control</h3>
            <p className="text-[0.7rem] text-muted-foreground">Admin controls what each invited employee can see</p>
          </div>
        </div>
        <Badge variant="outline" className="text-xs">{employees.length} employees</Badge>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading employees…
        </div>
      ) : employees.length === 0 ? (
        <div className="text-center py-8 text-sm text-muted-foreground">
          <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
          No employees found. Invite employees from the Company Admin tab.
        </div>
      ) : (
        <ScrollArea className="max-h-[480px] rounded-lg border border-border/60">
          <div className="divide-y divide-border/40">
            {employees.map(emp => (
              <EmployeeRow
                key={emp.id}
                emp={emp}
                expanded={expandedId === emp.id}
                onToggle={() => toggleExpand(emp.id)}
                onSave={updateAccess}
                saving={saving}
              />
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function EmployeeRow({ emp, expanded, onToggle, onSave, saving }: {
  emp: Employee;
  expanded: boolean;
  onToggle: () => void;
  onSave: (employeeId: string, portalId: string, mode: string, allowed: string[], denied: string[]) => void;
  saving: boolean;
}) {
  const portalId = emp.tenantGtid.includes("TRD") ? "trader-buyer" :
    emp.tenantGtid.includes("LSP") ? "lsp" :
    emp.tenantGtid.includes("SHP") ? "ship" :
    emp.tenantGtid.includes("LAB") ? "lab" :
    emp.tenantGtid.includes("GOV") ? "gov" : "trader-buyer";

  const access = emp.portalAccess.find(a => a.portalId === portalId);
  const mode = access?.restrictMode || "ALL";
  const allowed = access ? JSON.parse(access.allowedTabs) : [];
  const denied = access ? JSON.parse(access.deniedTabs) : [];

  // Get all tabs for this portal
  const portal = PORTAL_MAP[portalId];
  const allTabs: PortalTabInfo[] = portal ? portal.tabs.map(t => ({ id: t.id, label: t.label, group: t.group || "General" })) : [];

  const [restrictMode, setRestrictMode] = useState(mode);
  const [allowedTabs, setAllowedTabs] = useState<string[]>(allowed);
  const [deniedTabs, setDeniedTabs] = useState<string[]>(denied);

  // AUDIT-FIX (react-hooks/set-state-in-effect): reset local editor state when
  // the underlying employee/access row changes — React's documented
  // "adjust state during render" pattern (setState guarded by a prop-signature
  // check) instead of a setState-in-effect violation.
  const accessSignature = `${emp.id}|${mode}|${JSON.stringify(allowed)}|${JSON.stringify(denied)}`;
  const [prevSignature, setPrevSignature] = useState(accessSignature);
  if (prevSignature !== accessSignature) {
    setPrevSignature(accessSignature);
    setRestrictMode(mode);
    setAllowedTabs(allowed);
    setDeniedTabs(denied);
  }

  const toggleTab = (tabId: string, list: "allowed" | "denied") => {
    if (list === "allowed") {
      setAllowedTabs(prev => prev.includes(tabId) ? prev.filter(t => t !== tabId) : [...prev, tabId]);
    } else {
      setDeniedTabs(prev => prev.includes(tabId) ? prev.filter(t => t !== tabId) : [...prev, tabId]);
    }
  };

  return (
    <div className="px-4 py-3">
      <button onClick={onToggle} className="w-full flex items-center gap-3 text-left">
        {expanded ? <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
        <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
          style={{ background: emp.avatarColor || "#2e8be8" }}>
          {emp.fullName.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground truncate">{emp.fullName}</p>
          <p className="text-[0.7rem] text-muted-foreground truncate">{emp.email}</p>
        </div>
        <Badge variant="outline" className="text-[0.6rem] flex-shrink-0">{emp.role}</Badge>
        <Badge className={cn("text-[0.6rem] flex-shrink-0", mode === "ALL" ? "bg-success/10 text-success border-success/30" : "bg-warning/10 text-warning border-warning/30")}>
          {mode === "ALL" ? <><Unlock className="w-3 h-3 mr-1" />Full</> : <><Lock className="w-3 h-3 mr-1" />Restricted</>}
        </Badge>
        {emp.isActive ? <Badge className="bg-success/10 text-success border-success/30 text-[0.6rem]">Active</Badge> : <Badge variant="outline" className="text-[0.6rem]">Inactive</Badge>}
      </button>

      {expanded && (
        <div className="mt-3 ml-7 space-y-3">
          {/* Restrict mode selector */}
          <div className="flex items-center gap-2">
            <Label className="text-xs text-muted-foreground whitespace-nowrap">Access mode:</Label>
            <div className="flex gap-1.5">
              {[
                { v: "ALL", label: "Full Access", desc: "see everything" },
                { v: "ALLOWLIST", label: "Allow List", desc: "only selected tabs" },
                { v: "DENYLIST", label: "Deny List", desc: "all except selected" },
              ].map(m => (
                <button
                  key={m.v}
                  onClick={() => setRestrictMode(m.v)}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-[0.7rem] font-medium border transition-colors",
                    restrictMode === m.v
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:bg-muted/50"
                  )}
                  title={m.desc}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tab selection (only for ALLOWLIST / DENYLIST) */}
          {restrictMode !== "ALL" && (
            <div className="rounded-lg border border-border/60 p-3 bg-muted/20">
              <p className="text-[0.7rem] text-muted-foreground mb-2 font-medium">
                {restrictMode === "ALLOWLIST" ? "Select tabs this employee CAN see:" : "Select tabs this employee CANNOT see:"}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto">
                {allTabs.map(tab => {
                  const list = restrictMode === "ALLOWLIST" ? allowedTabs : deniedTabs;
                  const checked = list.includes(tab.id);
                  return (
                    <button
                      key={tab.id}
                      onClick={() => toggleTab(tab.id, restrictMode === "ALLOWLIST" ? "allowed" : "denied")}
                      className={cn(
                        "flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[0.7rem] border transition-colors text-left",
                        checked
                          ? "bg-primary/10 border-primary/30 text-foreground"
                          : "bg-background border-border/60 text-muted-foreground hover:bg-muted/40"
                      )}
                    >
                      <div className={cn("w-3.5 h-3.5 rounded flex items-center justify-center flex-shrink-0", checked ? "bg-primary" : "bg-transparent border border-border")}>
                        {checked && <Check className="w-2.5 h-2.5 text-primary-foreground" />}
                      </div>
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[0.6rem] text-muted-foreground mt-2">
                {restrictMode === "ALLOWLIST" ? `${allowedTabs.length} of ${allTabs.length} tabs selected` : `${deniedTabs.length} of ${allTabs.length} tabs denied`}
              </p>
            </div>
          )}

          {/* Save button */}
          <Button
            size="sm"
            disabled={saving}
            onClick={() => onSave(emp.id, portalId, restrictMode, allowedTabs, deniedTabs)}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <Shield className="w-3.5 h-3.5 mr-1.5" />}
            Save Access Settings
          </Button>
        </div>
      )}
    </div>
  );
}
