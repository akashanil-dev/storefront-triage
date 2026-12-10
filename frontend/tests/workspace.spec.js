import { expect, test } from "@playwright/test";

const temple = "temple-padmanabha";
const spices = "kerala-spices";
const initialReport = {
  id: "175a94f2-1a40-4e04-8977-d018ecd347be",
  title: "Payment confirmation is delayed",
  description: "The UPI payment finished but the booking page kept loading.",
  reporterContact: null,
  pageUrl: null,
  category: "BOOKING_PAYMENT",
  priority: "HIGH",
  summary: "Check whether the payment callback updates the booking page.",
  triageState: "CLASSIFIED",
  status: "OPEN",
  createdAt: "2026-03-05T09:30:00Z",
};

async function intercept(page, handler) {
  await page.route("**/api/reports**", async (route) => {
    const req = route.request();
    const tenant = req.headers()["x-tenant-id"];
    expect([temple, spices, "twilight-by-twinkle"]).toContain(tenant);
    const result = await handler(req, tenant, new URL(req.url()));
    await route.fulfill({ json: result.body, status: result.status || 200 });
  });
}

test("validates a report, preserves it after a failed submission and displays the accepted report", async ({
  page,
}) => {
  let attempts = 0;
  const reports = [];
  await intercept(page, async (req) => {
    if (req.method() === "POST") {
      attempts++;
      if (attempts === 1)
        return {
          status: 503,
          body: { code: "unavailable", message: "Try again shortly." },
        };
      const report = {
        ...initialReport,
        ...req.postDataJSON(),
        category: "UNCATEGORIZED",
        priority: "MEDIUM",
        triageState: "FALLBACK",
        summary: "Review this report manually.",
      };
      reports.push(report);
      return { status: 201, body: report };
    }
    return { body: reports };
  });
  await page.goto("/");
  await expect(page.getByText("No reports yet")).toBeVisible();
  await page
    .getByRole("button", { name: "Submit report", exact: true })
    .click();
  await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
  expect(attempts).toBe(0);
  await page
    .getByLabel("Title", { exact: true })
    .fill("   Payment receipt missing  ");
  await page
    .getByLabel("Description", { exact: true })
    .fill("  No receipt appeared after checkout.  ");
  await page.getByRole("button", { name: "Add optional details" }).click();
  await page.getByLabel("Reporter contact").fill("merchant@example.com");
  await page.getByLabel("Page URL").fill("https://example.com/pay");
  await page
    .getByRole("button", { name: "Submit report", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Try again shortly.");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "   Payment receipt missing  ",
  );
  await page
    .getByRole("button", { name: "Submit report", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Payment receipt missing" }),
  ).toBeVisible();
  await expect(page.getByText("Review this report manually.")).toBeVisible();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("");
  expect(reports[0]).toMatchObject({
    title: "Payment receipt missing",
    description: "No receipt appeared after checkout.",
    reporterContact: "merchant@example.com",
    pageUrl: "https://example.com/pay",
  });
});

test("sends all filter values, advances each status and keeps the full storefront counts", async ({
  page,
}) => {
  let report = { ...initialReport };
  const queries = [];
  const updates = [];
  await intercept(page, async (req, tenant, url) => {
    if (req.method() === "PATCH") {
      expect(url.pathname).toBe("/api/reports/" + report.id + "/status");
      report = { ...report, ...req.postDataJSON() };
      updates.push(report.status);
      return { body: report };
    }
    const filters = Object.fromEntries(url.searchParams.entries());
    queries.push(filters);
    return {
      body: Object.entries(filters).every(
        ([key, value]) => report[key] === value,
      )
        ? [report]
        : [],
    };
  });
  await page.goto("/");
  await expect(page.getByText(initialReport.summary)).toBeVisible();
  await page
    .getByLabel("Category", { exact: true })
    .selectOption("BOOKING_PAYMENT");
  await page.getByLabel("Priority", { exact: true }).selectOption("HIGH");
  await page.getByLabel("Status", { exact: true }).selectOption("OPEN");
  await expect
    .poll(() => queries)
    .toContainEqual({
      category: "BOOKING_PAYMENT",
      priority: "HIGH",
      status: "OPEN",
    });
  await page.getByRole("button", { name: "Start work", exact: true }).click();
  await expect(page.getByText("No matching reports")).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Resolve", exact: true }).click();
  await expect(
    page.getByRole("article").getByText("Resolved", { exact: true }),
  ).toBeVisible();
  expect(updates).toEqual(["IN_PROGRESS", "RESOLVED"]);
});

test("switching storefronts hides previous reports and separates report drafts", async ({
  page,
}) => {
  await intercept(page, async (_, tenant) => ({
    body: tenant === temple ? [initialReport] : [],
  }));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: initialReport.title }),
  ).toBeVisible();
  await page.getByLabel("Title", { exact: true }).fill("Temple draft");
  await page.getByLabel("Active storefront").selectOption(spices);
  await expect(page.getByText("No reports yet")).toBeVisible();
  await expect(page.getByText(initialReport.title)).toHaveCount(0);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("");
  await page.getByLabel("Active storefront").selectOption(temple);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Temple draft",
  );
});

test("polls a pending report and displays its final AI classification", async ({
  page,
}) => {
  let reads = 0;
  await intercept(page, async () => ({
    body: [
      reads++ === 0
        ? {
            ...initialReport,
            triageState: "PENDING",
            category: null,
            priority: null,
            summary: null,
          }
        : initialReport,
    ],
  }));
  await page.goto("/");
  await expect(
    page.getByText("Awaiting triage", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(initialReport.summary)).toBeVisible({
    timeout: 10000,
  });
});

test("mobile controls can switch tenants, submit a report and fit the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await intercept(page, async () => ({ body: [] }));
  await page.goto("/");
  await page
    .getByLabel("Active storefront")
    .selectOption("twilight-by-twinkle");
  await expect(page.getByText("No reports yet")).toBeVisible();
  await page.getByRole("link", { name: "New report", exact: true }).click();
  await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
  await page
    .getByRole("button", { name: "Submit report", exact: true })
    .click();
  await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("the total reports shortcut restores the full queue after filtering on an absent category", async ({
  page,
}) => {
  await intercept(page, async (_, tenant, url) => ({
    body: url.searchParams.size ? [] : [initialReport],
  }));
  await page.goto("/");
  await expect(page.getByText(initialReport.title)).toBeVisible();
  await page
    .getByLabel("Category", { exact: true })
    .selectOption("FEATURE_REQUEST");
  await expect(page.getByText("No matching reports")).toBeVisible();
  const allReports = page.getByRole("button", { name: "Show total reports" });
  await expect(allReports).toContainText("1");
  await allReports.click();
  await expect(page.getByText(initialReport.title)).toBeVisible();
  await expect(page.getByLabel("Category", { exact: true })).toHaveValue("");
});

test("a delayed response from the previous storefront cannot repopulate the active queue", async ({
  page,
}) => {
  let allowTemple;
  const delay = new Promise((resolve) => {
    allowTemple = resolve;
  });
  await intercept(page, async (_, tenant) => {
    if (tenant === temple) await delay;
    return { body: tenant === temple ? [initialReport] : [] };
  });
  const started = page.waitForRequest(
    (req) =>
      req.url().endsWith("/api/reports") &&
      req.headers()["x-tenant-id"] === temple,
  );
  await page.goto("/");
  await started;
  await page.getByLabel("Active storefront").selectOption(spices);
  await expect(page.getByText("No reports yet")).toBeVisible();
  allowTemple();
  await expect(
    page.getByText("Reports for Kerala Spices", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText(initialReport.title)).toHaveCount(0);
});

test("a failed first load shows the error and the retry control recovers the queue", async ({
  page,
}) => {
  let reads = 0;
  await intercept(page, async () =>
    ++reads === 1
      ? {
          status: 503,
          body: {
            code: "unavailable",
            message: "Storefront temporarily unavailable.",
          },
        }
      : { body: [initialReport] },
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "Storefront temporarily unavailable.",
  );
  await expect(page.getByText("No reports yet")).toHaveCount(0);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByText(initialReport.title)).toBeVisible();
});
