"use client";

import { useState, useEffect, useMemo } from "react";
import { fetchWithAuth } from "@/lib/cockpit/session";

export type RestrictMode = "ALL" | "ALLOWLIST" | "DENYLIST";

export interface EmployeeAccess {
  restrictMode: RestrictMode;
  allowedTabs: string[];
  deniedTabs: string[];
}

export function useEmployeeAccess(employeeId: string | null, portalId: string) {
  const [access, setAccess] = useState<EmployeeAccess>({ restrictMode: "ALL", allowedTabs: [], deniedTabs: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!employeeId) return;
    let cancelled = false;
    fetchWithAuth(`/api/sgtx/employee-access?employeeId=${employeeId}&portalId=${portalId}`)
      .then(r => r.json())
      .then(d => {
        if (!cancelled && !d.error) setAccess(d);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [employeeId, portalId]);

  // Filter function: given a list of tab IDs, return only those the employee can see
  const filterTabs = useMemo(() => (tabs: string[]): string[] => {
    if (access.restrictMode === "ALL") return tabs;
    if (access.restrictMode === "ALLOWLIST") {
      return tabs.filter(t => access.allowedTabs.includes(t));
    }
    if (access.restrictMode === "DENYLIST") {
      return tabs.filter(t => !access.deniedTabs.includes(t));
    }
    return tabs;
  }, [access]);

  return { access, filterTabs, loading: loading && !!employeeId };
}
