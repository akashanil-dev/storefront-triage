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

async function choose(page, label, text) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: text, exact: true }).click();
}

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
  await page.getByRole("link", { name: "New report" }).click();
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
  await expect(
    page.getByRole("button", { name: "Payment receipt missing", exact: true }),
  ).toBeFocused();
  await page.getByRole("link", { name: "New report" }).click();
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
  await choose(page, "Category", "Booking / payment");
  await choose(page, "Priority", "High");
  await choose(page, "Status", "Open");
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
  await page.getByRole("link", { name: "New report" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Temple draft");
  await choose(page, "Active storefront", "Kerala Spices");
  await page.getByRole("button", { name: "Back to queue" }).click();
  await expect(page.getByText("No reports yet")).toBeVisible();
  await expect(page.getByText(initialReport.title)).toHaveCount(0);
  await page.getByRole("link", { name: "New report" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("");
  await choose(page, "Active storefront", "Temple Padmanabha");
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
  for (const label of ["Category", "Priority", "Status"]) {
    const text = page
      .getByRole("combobox", { name: label })
      .locator(".dropdown-value");
    expect(await text.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
  await choose(page, "Active storefront", "Twilight by Twinkle");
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
  await expect(
    page.getByRole("button", { name: initialReport.title, exact: true }),
  ).toBeVisible();
  await choose(page, "Category", "Feature request");
  await expect(page.getByText("No matching reports")).toBeVisible();
  const allReports = page.getByRole("button", { name: "Show total reports" });
  await expect(allReports).toContainText("1");
  await allReports.click();
  await expect(
    page.getByRole("button", { name: initialReport.title, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveText(
    "Category",
  );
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
  await choose(page, "Active storefront", "Kerala Spices");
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
  await expect(
    page.getByRole("button", { name: initialReport.title, exact: true }),
  ).toBeVisible();
});

test("all four dropdowns expose a custom option list and restore focus on Escape", async ({
  page,
}) => {
  await intercept(page, async () => ({ body: [] }));
  await page.goto("/");
  const controls = page.getByRole("combobox");
  await expect(controls).toHaveCount(4);
  for (const control of await controls.all()) {
    await control.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("listbox");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("option", { selected: true })).toHaveCount(1);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(control).toBeFocused();
  }

  const priority = page.getByRole("combobox", { name: "Priority" });
  await priority.focus();
  await page.keyboard.press("Space");
  await page.keyboard.type("hi");
  await expect(
    page.getByRole("option", { name: "High", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(priority).toHaveText("High");
  await choose(page, "Priority", "All priorities");
  await expect(priority).toHaveText("Priority");
});

test("follows the system theme until an explicit choice persists across reloads", async ({
  page,
}) => {
  await intercept(page, async () => ({ body: [] }));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.getByRole("button", { name: "Use dark mode" }).click();
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Use light mode" }),
  ).toBeVisible();
  await expect(root).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: "Use light mode" }).click();
  await expect(root).toHaveCSS("color-scheme", "light");
});

test("Tab closes a custom menu and continues to the next filter", async ({
  page,
}) => {
  await intercept(page, async () => ({ body: [] }));
  await page.goto("/");
  const category = page.getByRole("combobox", { name: "Category" });
  await category.click();
  await page.keyboard.press("End");
  await expect(
    page.getByRole("option", { name: "Uncategorized" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Priority" })).toBeFocused();
  await expect(category).toHaveText("Category");
});

test("mobile opens a selected report and returns to the queue", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await intercept(page, async () => ({ body: [initialReport] }));
  await page.goto("/");
  const row = page.getByRole("button", {
    name: initialReport.title,
    exact: true,
  });
  await expect(row).toBeVisible();
  await expect(page.getByRole("article")).toBeHidden();
  await row.click();
  await expect(page.getByRole("article")).toContainText(
    initialReport.description,
  );
  await page.getByRole("button", { name: "Back to queue" }).click();
  await expect(row).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("a report chosen after widening a mobile detail view becomes the desktop selection", async ({
  page,
}) => {
  const second = {
    ...initialReport,
    title: "Receipt did not arrive",
    id: "095a94f2-1a40-4e04-8977-d018ecd347be",
  };
  await intercept(page, async () => ({ body: [initialReport, second] }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: initialReport.title }).click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: second.title }).click();
  await expect(page.getByRole("article")).toHaveAccessibleName(second.title);
});

test("skip navigation keeps the compose screen open", async ({ page }) => {
  await intercept(page, async () => ({ body: [] }));
  await page.goto("/#new-report");
  const skip = page.getByRole("link", { name: "Skip to workspace" });
  await skip.focus();
  await skip.press("Enter");
  await expect(page.getByRole("heading", { name: "New report" })).toBeVisible();
  await expect(page.getByRole("main")).toBeFocused();
});

test("long reports and menus fit a narrow phone in either theme", async ({
  page,
}) => {
  const title = "BookingRef".repeat(16);
  await page.setViewportSize({ width: 320, height: 600 });
  await intercept(page, async () => ({ body: [{ ...initialReport, title }] }));
  await page.goto("/");
  for (const mode of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: mode });
    const category = page.getByRole("combobox", { name: "Category" });
    await category.click();
    const menu = page.getByRole("listbox");
    const box = await menu.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(box.y + box.height).toBeLessThanOrEqual(600);
    await page.getByRole("heading", { name: "Report queue" }).click();
    await expect(menu).toHaveCount(0);
    await page.getByRole("button", { name: title }).click();
    await expect(page.getByRole("article")).toHaveAccessibleName(title);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await page.getByRole("button", { name: "Back to queue" }).click();
  }
});

test("a background queue load leaves focus in the active form field", async ({
  page,
}) => {
  let finish;
  const hold = new Promise((resolve) => {
    finish = resolve;
  });
  await intercept(page, async () => {
    await hold;
    return { body: [initialReport] };
  });
  await page.goto("/#new-report");
  const details = page.getByLabel("Description", { exact: true });
  await details.fill("Draft in progress");
  const response = page.waitForResponse((resp) =>
    resp.url().endsWith("/api/reports"),
  );
  finish();
  await response;
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
  await expect(details).toBeFocused();
});

test("the queue announces each assigned priority and shows it on the selected report", async ({
  page,
}) => {
  const reports = ["HIGH", "MEDIUM", "LOW", null].map((priority, index) => ({
    ...initialReport,
    id: initialReport.id.slice(0, -1) + index,
    title: "Receipt report " + index,
    priority,
    triageState: priority ? "CLASSIFIED" : "PENDING",
  }));
  await intercept(page, async () => ({ body: reports }));
  await page.goto("/");
  for (const report of reports) {
    const row = page.getByRole("button", { name: report.title, exact: true });
    await row.click();
    const detail = page.getByRole("article", { name: report.title });
    if (report.priority) {
      const label =
        report.priority[0] +
        report.priority.slice(1).toLowerCase() +
        " priority";
      await expect(row).toHaveAccessibleDescription(label);
      await expect(row.getByText(label, { exact: true })).toBeVisible();
      await expect(detail.getByText(label, { exact: true })).toBeVisible();
    } else {
      await expect(row).toHaveAccessibleDescription("");
      await expect(
        detail.getByText(/^(High|Medium|Low) priority$/),
      ).toHaveCount(0);
      await expect(
        detail.getByRole("heading", { name: "Awaiting triage" }),
      ).toBeVisible();
    }
  }
});

test("menu and report transitions respect changes to the device motion preference", async ({
  page,
}) => {
  await intercept(page, async () => ({ body: [initialReport] }));
  await page.goto("/");
  const category = page.getByRole("combobox", { name: "Category" });
  const menu = page.getByRole("listbox");
  const detail = page.getByRole("article");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await category.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await expect(menu).not.toHaveCSS("animation-name", "none");
  await expect(detail).not.toHaveCSS("animation-name", "none");
  await expect(category.locator("svg")).not.toHaveCSS(
    "transition-duration",
    "0s",
  );

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(menu).toHaveCSS("animation-name", "none");
  await expect(detail).toHaveCSS("animation-name", "none");
  await expect(category.locator("svg")).toHaveCSS("transition-duration", "0s");
  await page.keyboard.press("Escape");
  await expect(category).toBeFocused();
  await category.click();
  await expect(menu).toHaveCSS("animation-name", "none");
  await page.getByRole("option", { name: "Bug", exact: true }).click();
  await expect(category).toHaveText("Bug");
});

test("the status underline tracks button and dropdown selections after resizing", async ({
  page,
}) => {
  await intercept(page, async () => ({ body: [initialReport] }));
  await page.goto("/");
  const totals = page.getByRole("group", { name: "Storefront report totals" });
  const indicator = totals.locator(".status-indicator");
  const current = totals.getByRole("button", { pressed: true });
  async function expectAligned() {
    await expect(indicator).toBeVisible();
    await expect
      .poll(async () => {
        const [line, button] = await Promise.all([
          indicator.boundingBox(),
          current.boundingBox(),
        ]);
        return (
          Math.abs(line.x - button.x) < 1 &&
          Math.abs(line.width - button.width) < 1
        );
      })
      .toBe(true);
  }
  await expectAligned();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await totals.getByRole("button", { name: /^Show resolved/ }).click();
  await totals.getByRole("button", { name: /^Show open/ }).focus();
  await page.keyboard.press("Enter");
  await expect(current).toHaveAccessibleName(/^Show open/);
  await expect(indicator).not.toHaveCSS("transition-duration", "0s");
  await expectAligned();
  await page.setViewportSize({ width: 320, height: 740 });
  await choose(page, "Status", "In progress");
  await expect(current).toHaveAccessibleName(/^Show in progress/);
  await expectAligned();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await totals.getByRole("button", { name: /^Show total reports/ }).click();
  await expect(indicator).toHaveCSS("transition-duration", "0s");
  await expectAligned();
});

test("a status change shows matching loaded reports while its server result arrives", async ({
  page,
}) => {
  const resolved = {
    ...initialReport,
    id: "00000000-0000-4000-8000-000000000002",
    title: "Restored receipt",
    status: "RESOLVED",
  };
  const updatedTitle = "Receipt confirmed by storefront";
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await intercept(page, async (_, tenant, url) => {
    if (url.searchParams.get("status") === "RESOLVED") {
      await gate;
      return { body: [{ ...resolved, title: updatedTitle }] };
    }
    return { body: [initialReport, resolved] };
  });
  await page.goto("/");
  const rows = page.getByRole("list", { name: "Report list" });
  await expect(rows.getByRole("button")).toHaveCount(2);
  await page.getByRole("button", { name: /^Show resolved/ }).click();
  try {
    await expect(
      rows.getByRole("button", { name: resolved.title }),
    ).toBeVisible();
    await expect(rows.getByRole("button")).toHaveCount(1);
    await expect(page.getByText("Loading reports…")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(rows.getByRole("button", { name: updatedTitle })).toBeVisible();
});
