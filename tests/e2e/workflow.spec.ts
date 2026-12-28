import { expect, test, type Browser, type Page } from "@playwright/test";

/** Runs against a development database filled by `npm run seed-demo`. */
const PASSWORD = process.env.DEMO_PASSWORD ?? "";
test.describe.configure({ mode: "serial" });

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Work email").fill(`${name}@example.com`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  return page;
}

test("visitors must sign in, and wrong passwords are refused", async ({ page }) => {
  await page.goto("/employees");
  await expect(page).toHaveURL(/\/login\?next=%2Femployees/);
  await page.getByLabel("Work email").fill("jason.abshire@example.com");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
  expect((await page.request.get("/api/export/employees")).status()).toBe(401);
});

test("draft, submit, reject, correct, approve", async ({ browser }) => {
  const employee = await signIn(browser, "jason.abshire");
  await employee.goto("/timesheets/edit");
  const url = employee.url();

  // An overlapping entry is refused, then fixed.
  await employee.getByRole("button", { name: /^Add entry on Monday/ }).click();
  const added = employee.getByRole("group").nth(1);
  await added.getByLabel("Task description").fill("Afternoon follow-up");
  await added.getByLabel("Start", { exact: true }).fill("15:00");
  await added.getByLabel("End", { exact: true }).fill("19:00");
  await employee.getByRole("button", { name: "Save draft" }).click();
  await expect(employee.getByText("This time overlaps another entry.")).toBeVisible();
  await added.getByLabel("Start", { exact: true }).fill("18:00");
  await employee.getByRole("button", { name: "Save draft" }).click();
  await expect(employee.getByText("Draft saved.")).toBeVisible();
  await employee.reload();
  await expect(employee.getByRole("group").nth(1).getByLabel("Task description")).toHaveValue("Afternoon follow-up");

  employee.on("dialog", (d) => void d.accept());
  await employee.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(employee).toHaveURL(/\/timesheets\/[0-9a-f-]{36}$/);
  const sheet = new URL(employee.url()).pathname;
  await expect(employee.getByRole("link", { name: "Edit" })).toHaveCount(0);
  await employee.goto(url);
  await expect(employee).toHaveURL(new RegExp(`${sheet}$`)); // locked

  // A colleague cannot open it, even with the address.
  const colleague = await signIn(browser, "akhila.reddy");
  await colleague.goto(sheet);
  await expect(colleague.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect((await colleague.request.get(`/api${sheet}/pdf`)).status()).toBe(403);

  const manager = await signIn(browser, "basheer.mohammed");
  await expect(manager.getByRole("link", { name: /Notifications, \d+ unread/ })).toBeVisible();
  await manager.goto(sheet);
  await expect(manager.getByText("Under review", { exact: true })).toBeVisible();
  await manager.getByRole("button", { name: "Reject" }).click();
  await expect(manager.getByText("Write a comment so the employee knows what to change.")).toBeVisible();
  await manager.getByLabel("Comment").fill("Please describe the follow-up.");
  await manager.getByRole("button", { name: "Reject" }).click();
  await expect(manager.getByText("Rejected", { exact: true }).first()).toBeVisible();

  await employee.goto(url);
  await expect(employee.getByText("Please describe the follow-up.")).toBeVisible();
  await employee.getByRole("group").nth(1).getByLabel("Task description").fill("Follow-up photos at pole 14");
  await employee.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(employee).toHaveURL(new RegExp(`${sheet}$`));

  await manager.goto("/approvals");
  await manager.getByRole("checkbox", { name: "Select Jason Mckay Abshire" }).first().check();
  await manager.getByRole("checkbox", { name: "Select Jason Mckay Abshire" }).last().check();
  await manager.getByRole("button", { name: "Approve" }).click();
  await expect(manager.getByText("2 timesheets approved.")).toBeVisible();
  await employee.goto(sheet);
  await expect(employee.getByText("Approved", { exact: true }).first()).toBeVisible();
  const pdf = await employee.request.get(`/api${sheet}/pdf`);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("restricted pages are closed to employees", async ({ browser }) => {
  const page = await signIn(browser, "jason.abshire");
  for (const path of ["/employees", "/settings/company", "/reports", "/audit-log", "/approvals", "/setup", "/records"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "You don't have access to that page" })).toBeVisible();
  }
  expect((await page.request.get("/api/export/report?kind=payroll&format=csv")).status()).toBe(403);
});

test("HR exports payroll and reopens a timesheet", async ({ browser }) => {
  const page = await signIn(browser, "nikhil.k");
  page.on("dialog", (d) => void d.accept());
  await page.goto("/reports?kind=payroll");
  for (const format of ["xlsx", "csv", "pdf"]) {
    expect((await page.request.get(`/api/export/report?kind=payroll&format=${format}`)).ok()).toBe(true);
  }
  await page.getByRole("button", { name: "Mark as exported" }).click();
  await expect(page.getByRole("button", { name: "Mark as exported" })).toHaveCount(0);
  await page.goto("/records?status=approved");
  await page.getByRole("link", { name: "Jason Mckay Abshire" }).first().click();
  await expect(page.getByText("Exported", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Reason").fill("Wrong project on Tuesday");
  await page.getByRole("button", { name: "Reopen timesheet" }).click();
  await expect(page.getByText("Correction requested", { exact: true }).first()).toBeVisible();
});

test("the audit log records it, and pages work on a phone", async ({ browser }) => {
  const page = await signIn(browser, "dinesh.eggoni");
  await page.goto("/audit-log?table=timesheets&search=Jason");
  await expect(page.getByText(/Nikhil Kurala.*status changed/).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/dashboard", "/employees", "/reports", "/approvals", "/settings/permissions"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
  }
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Projects", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});
