"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { CsrfSessionBridge } from "@/components/cockpit/CsrfSessionBridge";

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 30_000 } },
  }));
  return (
    <QueryClientProvider client={client}>
      {/* CSRF SESSION BRIDGE — publishes the live session JWT's csrf claim
          onto window.__SGTX_CSRF__ so legacy portal code that predates
          fetchWithAuth can still pass the middleware CSRF wall. Mounted once
          at the provider root; headless (renders null). */}
      <CsrfSessionBridge />
      {children}
    </QueryClientProvider>
  );
}
