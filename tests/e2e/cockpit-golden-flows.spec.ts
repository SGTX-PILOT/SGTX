// ═══════════════════════════════════════════════════════════════════════════════
// COCKPIT E2E golden flows — rewritten for the v17 canonical 13-section wizard.
// ═══════════════════════════════════════════════════════════════════════════════
//
// Originally written against the pre-v17 6-step wizard and hard-skipped
// ("fix(e2e): skip golden-flow tests — UI elements not yet implemented").
// The wizard has since been refactored to the v17 canonical 13-section order
// with 33 Phase-1 validation gates (see src/app/trades/new/page.tsx). These
// tests were re-verified against the live app on 2026-11-21 (agent-browser
// ground-truth capture) and un-skipped so the golden flows are enforced again.
//
// Prerequisites:
//   - The dev server is running on http://localhost:3000
//   - The demo-login endpoint is available (NODE_ENV !== "production")
//   - The demo tenant for trader-buyer has been lazily seeded by demo-login

import { test, expect, type Page } from "@playwright/test";

async function demoLoginAsBuyer(page: Page) {
  await page.goto("/login");
  // Reveal the demo portal quick-login panel, then sign in as the buyer.
  // NOTE: the toggle's accessible name is "Demo Portals (show)" — the
  // uppercase look is CSS text-transform only, so match case-insensitively.
  await page
    .getByRole("button", { name: /demo portals \(show\)/i })
    .click();
  const buyerButton = page.getByRole("button", {
    name: /Trader · Buyer — European Importer GmbH/,
  });
  // The demo-login endpoint rate-limits at 12 logins/min per IP. A full
  // 12-test × 2-project suite run (plus any manual logins just before) can
  // exceed the window: the click fires but the POST returns 429 and the page
  // stays on /login. Retry with backoff until the 60s window drains — the
  // rate limiter does not count 429'd attempts, so a retry after the window
  // resets succeeds.
  for (let attempt = 1; attempt <= 5; attempt++) {
    await buyerButton.click();
    try {
      await page.waitForURL(/\/(home|trades)/, { timeout: 10_000 });
      return;
    } catch {
      if (attempt === 5) throw new Error("demoLoginAsBuyer: no session after 5 attempts (rate-limited?)");
      await page.waitForTimeout(8_000); // let the per-IP rate window drain
    }
  }
}

// The v17 canonical section order (blueprint Section 6) — DO NOT REORDER.
const V17_SECTIONS = [
  "Seller",
  "Commercial",
  "Transport",
  "Container",
  "Lab tests",
  "QC inspection",
  "AI advisor",
  "Documents",
  "Insurance",
  "Delivery",
  "Criticality",
  "Feasibility",
  "Submit",
] as const;

// The step rail is responsive: at ≥sm the accessible name is "1 Seller";
// below sm the title span is hidden and the number repeats ("1 1").
const isCompactViewport = (page: Page) =>
  (page.viewportSize()?.width ?? 1280) < 640;

const stepButtonName = (n: number, title: string, compact: boolean) =>
  compact ? new RegExp(`^${n}(\\s+${n})?$`) : new RegExp(`^${n}\\s+${title}\\s*$`);

test("golden flow #1: create trade wizard — v17 13 sections render", async ({ page }) => {
  await demoLoginAsBuyer(page);

  await page.goto("/trades/new");
  await expect(
    page.getByRole("heading", { name: /New Trade Request|طلب صفقة جديد/ })
  ).toBeVisible();

  // Verify the v17 canonical 13-section step rail is present, in order.
  const compact = isCompactViewport(page);
  for (const [i, label] of V17_SECTIONS.entries()) {
    await expect(
      page.getByRole("button", { name: stepButtonName(i + 1, label, compact) })
    ).toBeVisible();
  }

  // Step 1 — seller selection with GNN A2 sanctions pre-screen framing.
  await expect(
    page.getByRole("heading", { name: /Who are you buying from\?/ })
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: /Type a company name or GTID \(SGTX-…\)/ })
  ).toBeVisible();

  // Gating: later sections are locked until the current one is satisfied.
  await expect(
    page.getByRole("button", { name: /^2\s+(Commercial|2)\s*$/ })
  ).toBeDisabled();

  // Gating: Continue stays disabled until a valid seller is selected.
  const continueBtn = page.getByRole("button", { name: /^Continue$|متابعة$/ });
  await expect(continueBtn).toBeDisabled();
});

test("golden flow #2: role perspective renders for buyer (6-item nav, Admin hidden)", async ({ page }) => {
  await demoLoginAsBuyer(page);
  await page.goto("/home");

  // On compact viewports the nav collapses behind the hamburger — open it
  // before asserting the nav items.
  if (isCompactViewport(page)) {
    await page.getByRole("button", { name: /toggle navigation/i }).click();
  }

  // The 6 visible nav items (Admin hidden for buyer).
  await expect(page.getByRole("link", { name: /^Home$|^الرئيسية$/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^Trades$|^الصفقات$/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^Operations$|^العمليات$/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^Money$|^المالية$/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^Trust$|^الثقة$/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^Network$|^الشبكة$/ }).first()).toBeVisible();
  // Admin should NOT be visible to a buyer.
  await expect(page.getByRole("link", { name: /^Admin$|^الإدارة$/ })).toHaveCount(0);

  // The 5 home questions should render (uppercase headings in the cockpit).
  await expect(page.getByRole("heading", { name: /Needs your attention|بحاجة إلى اهتمامك/i }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Happening now|يحدث الآن/i }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Blocked$|^محظور$/i }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Needs your approval|بحاجة إلى موافقتك/i }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Recent changes|التغييرات الأخيرة/i }).first()).toBeVisible();
});

test("golden flow #3: deep-link refresh — /trades survives reload", async ({ page }) => {
  await demoLoginAsBuyer(page);

  await page.goto("/trades");
  await expect(page.getByRole("heading", { name: /^Trades$|^الصفقات$/ })).toBeVisible();

  // Reload the page — it should still render (URL is source of truth).
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Trades$|^الصفقات$/ })).toBeVisible();
});

test("golden flow #4: unauthenticated user is redirected to /login", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/home");
  await page.waitForURL(/\/login\?next=/, { timeout: 10000 });
  await expect(
    page.getByRole("heading", { name: /Welcome Back|تسجيل الدخول/ })
  ).toBeVisible();
});

test("golden flow #5: admin route is hidden from non-admin buyer", async ({ page }) => {
  await demoLoginAsBuyer(page);
  await page.goto("/home");
  await expect(page.getByRole("link", { name: /^Admin$|^الإدارة$/ })).toHaveCount(0);
});

test("golden flow #6: all 7 nav items resolve to real pages (no 404)", async ({ page }) => {
  await demoLoginAsBuyer(page);

  for (const route of ["/home", "/trades", "/trades/new", "/operations", "/money", "/trust", "/network"]) {
    await page.goto(route);
    // The page should NOT be a 404 (the next-not-found page has a specific heading).
    const body = page.locator("body");
    await expect(body).not.toContainText(/404|This page could not be found/);
  }
});
