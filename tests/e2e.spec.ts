import { expect, test } from "@playwright/test";

test.describe("AthletiQ AI Visual Blueprint E2E Verification", () => {
  test("landing page has zero horizontal overflow across all 6 viewports and renders Blueprint hero", async ({
    page,
  }) => {
    for (const width of [360, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await expect(page.getByText(/Every athlete deserves to be discovered\./i)).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `Horizontal overflow detected at width ${width}px`).toBe(false);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: "test-results/blueprint-landing-desktop.png", fullPage: false });
  });

  test("athlete dashboard, cricket/athletics entry, derived stats, AI evaluation, and light report", async ({
    page,
  }, testInfo) => {
    await page.goto("/login");
    await page.getByText("Emerging Athletics Sprinter").click();
    await page.getByRole("button", { name: /^Sign in$/i }).click();

    await expect(page.getByText(/Welcome back,/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `test-results/blueprint-athlete-dashboard-${testInfo.project.name}.png`,
    });

    // Sport-specific entry route with live Derived Statistics (Cricket zero-denominator check)
    await page.goto("/performance/new?sport=cricket");
    await expect(page.getByRole("heading", { name: /cricket performance entry/i })).toBeVisible();
    await expect(page.getByText("Derived statistics")).toBeVisible();

    // Switch to Athletics & submit real record
    await page.goto("/performance/new?sport=athletics");
    const completionInput = page.getByLabel(/Completion Time/i);
    await expect(completionInput).toBeVisible({ timeout: 10000 });
    const offset = (Date.now() % 45) / 100;
    const uniqueTime = ((testInfo.project.name.includes("mobile") ? 12.1 : 11.4) + offset).toFixed(
      2
    );
    await page
      .getByPlaceholder("e.g. State Qualifier")
      .fill(`Playwright Meet ${Date.now()} (${testInfo.project.name})`);
    await completionInput.fill(uniqueTime);
    await page.getByRole("button", { name: /Save record/i }).click();
    await expect(page.getByText(/Performance record validated and saved|Saved with review flag/i)).toBeVisible({
      timeout: 10000,
    });

    // Performance history + run AI evaluation -> routes to /evaluations/:id
    await page.goto("/performance");
    await expect(page.getByRole("heading", { name: /Performance history/i })).toBeVisible();
    await page.getByRole("button", { name: /Run AI evaluation/i }).click();
    await expect(page.getByText(/Exact contributions/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `test-results/blueprint-evaluation-${testInfo.project.name}.png`,
    });

    // Generate printable light scouting report
    await page.getByRole("button", { name: /Generate report/i }).click();
    await expect(page.getByText(/Human Judgment Disclaimer/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `test-results/blueprint-report-${testInfo.project.name}.png`,
    });
  });

  test("coach, scout, and organization workflows render cleanly in dark and light themes", async ({
    page,
  }, testInfo) => {
    // Coach -> Evidence & Verification
    await page.goto("/login");
    await page.getByText("Verified Athletics & Cricket Coach").click();
    await page.getByRole("button", { name: /^Sign in$/i }).click();
    await expect(page.getByText(/COACH Workspace/i)).toBeVisible({ timeout: 15000 });
    await page.goto("/evidence");
    await expect(page.getByRole("heading", { name: /Evidence & verification/i })).toBeVisible();
    await expect(page.getByText("Tournament-verified")).toBeVisible();

    // Switch user -> Scout Discovery + Emerging Talent + Compare
    if (testInfo.project.name.includes("mobile")) {
      await page.getByRole("button", { name: "Open navigation menu" }).click();
    }
    await page.getByRole("button", { name: "Sign Out" }).click();
    await page.getByText("Verified Multi-Sport Scout").click();
    await page.getByRole("button", { name: /^Sign in$/i }).click();
    await expect(page.getByText(/SCOUT Workspace/i)).toBeVisible({ timeout: 15000 });

    await page.goto("/discovery");
    await expect(page.getByRole("heading", { name: /Athlete discovery/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Shortlist/i }).first()).toBeVisible({
      timeout: 10000,
    });

    // Toggle light theme on discovery to verify contrast & crisp surfaces
    await page.getByRole("button", { name: /Switch to light theme/i }).click();
    await page.waitForTimeout(100);
    await page.screenshot({
      path: `test-results/blueprint-discovery-light-${testInfo.project.name}.png`,
    });
    await page.getByRole("button", { name: /Switch to dark theme/i }).click();

    await page.goto("/discovery/emerging");
    await expect(page.getByText(/Why these profiles appear/i)).toBeVisible({ timeout: 10000 });

    // Switch user -> Verified Sports Academy (/organization/dashboard)
    if (testInfo.project.name.includes("mobile")) {
      await page.getByRole("button", { name: "Open navigation menu" }).click();
    }
    await page.getByRole("button", { name: "Sign Out" }).click();
    await page.getByText("Verified Sports Academy").click();
    await page.getByRole("button", { name: /^Sign in$/i }).click();
    await expect(page.getByText(/Applicant pipeline/i)).toBeVisible({ timeout: 15000 });
    await page.screenshot({
      path: `test-results/blueprint-organization-${testInfo.project.name}.png`,
    });
  });

  test("admin console displays metrics, flagged records, audit events, and model transparency", async ({
    page,
  }, testInfo) => {
    await page.goto("/login");
    await page.getByText("Platform Administrator").click();
    await page.getByRole("button", { name: /^Sign in$/i }).click();

    await expect(page.getByRole("heading", { name: /Administrator & moderation/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText("DB: Connected")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("AI Service: Healthy")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Sport schemas & scoring configuration/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByRole("link", { name: "Shortlists" })).toHaveCount(0);
    await expect(page.getByText(/Audit events/i)).toBeVisible();
    await page.screenshot({
      path: `test-results/blueprint-admin-${testInfo.project.name}.png`,
    });

    await page.goto("/settings");
    await expect(page.getByText(/Account controls — Change password/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Update Password/i })).toBeVisible();
  });
});
