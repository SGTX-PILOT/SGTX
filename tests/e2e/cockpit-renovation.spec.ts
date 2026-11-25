// ═══════════════════════════════════════════════════════════════════════════════
// UI 2026 RENOVATION — Playwright golden-path (operator directive Part D, D6)
// ═══════════════════════════════════════════════════════════════════════════════
//
// Verifies the renovated unified shell (SgtxAppShell) + renovated cockpit
// content (CockpitHome2026) render on /home, that the 2026/Legacy toggle
// switches between the two shells, and that the mobile viewport exposes the
// hamburger navigation.
//
// Preconditions (CI provides): SGTX_ENABLE_DEMO_LOGIN=true, demo tenant
// trader-buyer seeded, dev server on :3000 (playwright.config webServer).

import { test, expect, type Page } from "@playwright/test";

async function demoLoginBuyer(page: Page) {
  // POST to the demo-login API (returns { session_token } in JSON — the route
  // does NOT Set-Cookie; the client sets it). Extract the token + set the
  // sgtx-session cookie on the page context, then navigate to /home.
  const res = await page.request.post("/api/v1/auth/demo-login", {
    data: { portal_id: "trader-buyer" },
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok()) throw new Error(`demo-login failed: ${res.status()}`);
  const data = await res.json();
  const token = data.session_token;
  if (!token) throw new Error("demo-login returned no session_token");
  await page.context().addCookies([
    {
      name: "sgtx-session",
      value: token,
      domain: "localhost",
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "Lax" as const,
      expires: Math.floor(Date.now() / 1000) + 3600,
    },
  ]);
  await page.goto("/home");
  await page.waitForLoadState("networkidle");
}

test.describe("UI 2026 Renovation — cockpit shell", () => {
  test("renovated shell renders on /home with workspace nav, inbox, and cockpit content", async ({ page }) => {
    await demoLoginBuyer(page);

    // The renovated workspace navigation (6 items).
    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Home" }).first()).toBeVisible();

    // The renovation toggle switch.
    await expect(page.getByRole("button", { name: "Toggle renovated UI" })).toBeVisible();

    // Inbox button (with a live badge count).
    await expect(page.getByRole("button", { name: /Inbox/ })).toBeVisible();

    // The renovated cockpit content — portfolio health hero.
    await expect(page.getByRole("region", { name: "Portfolio health" })).toBeVisible();

    // The KPI cards section.
    await expect(page.getByRole("region", { name: "Key metrics" })).toBeVisible();
  });

  test("the 2026/Legacy toggle switches to the legacy shell", async ({ page }) => {
    await demoLoginBuyer(page);

    // Start renovated (default ON).
    await expect(page.getByRole("navigation", { name: "Workspace navigation" })).toBeVisible();

    // Toggle to legacy.
    await page.getByRole("button", { name: "Toggle renovated UI" }).click();
    await page.waitForTimeout(1500);

    // The legacy shell surfaces "Smart Inbox" (a legacy-only control).
    await expect(page.getByRole("button", { name: "Smart Inbox" })).toBeVisible({ timeout: 5000 });
  });

  test("mobile viewport exposes the hamburger navigation menu", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await demoLoginBuyer(page);

    // The mobile hamburger (aria-label "Open navigation menu").
    const hamburger = page.getByRole("button", { name: "Open navigation menu" });
    await expect(hamburger).toBeVisible();

    // Opening it reveals the navigation drawer.
    await hamburger.click();
    await expect(page.getByRole("dialog", { name: "Navigation menu" })).toBeVisible({ timeout: 3000 });
  });
});
