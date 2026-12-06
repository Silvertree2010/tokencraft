import { expect, test, type Page } from "@playwright/test";

const account = "acct_studio";
const secondAccount = "acct_research";
const project = "proj_studio";
const secondProject = "proj_video";
const workspace = "/dashboard/" + account;

async function mockWorkspace(page: Page, email_verified = true) {
  await page.route("**/v1/**", route => route.fulfill({
    status: 404, json: { error: { code: "not_found", message: "Unavailable in this fixture" } },
  }));
  await page.route("**/v1/api_status", route => route.fulfill({ json: { ok: true } }));
  await page.route("**/v1/features", route => route.fulfill({ json: { byok: true, workflows: true } }));
  await page.route("**/v1/commerce", route => route.fulfill({ json: { managed_credits: false, checkout: false } }));
  await page.route("**/v1/auth/me", route => route.fulfill({ json: {
    user: { id: "fixture-user", email: "studio@example.test", display_name: "Studio Operator", email_verified },
    session_id: "fixture-session", sso_providers: [],
  } }));
  await page.route("**/v1/accounts", route => route.fulfill({ json: { accounts: [
    { account_id: account, business_name: "Studio", role: "owner" },
    { account_id: secondAccount, business_name: "Research organization with a long name", role: "member" },
  ] } }));
  await page.route("**/v1/projects?*", route => {
    const scope = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: scope.get("account_id") === account ? [
      { id: project, name: "Default", is_default: true, role: "admin", client_ref: null },
      { id: secondProject, name: "Video production with a long project name", is_default: false, role: "admin", client_ref: null },
    ] : [{ id: "proj_research", name: "Default", is_default: true, role: "developer", client_ref: null }] });
  });
  await page.route("**/v1/model-requests?*", route => route.fulfill({ json: { requests: [], next_after: null } }));
  await page.route("**/v1/projects/*/credentials?*", route => route.fulfill({ json: { principals: [], keys: [] } }));
}

test("project sections keep scope and an in-progress key form when switching sections", async ({ page }) => {
  await mockWorkspace(page);
  const link = workspace + "/projects?project_id=" + secondProject;
  await page.goto(link + "#project-controls");
  const sections = page.getByRole("navigation", { name: "Project settings" });
  await expect(sections.getByRole("link", { name: "Routing and access" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Routing and access" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Project API keys" })).toHaveCount(0);

  const keys = sections.getByRole("link", { name: "API keys", exact: true });
  await keys.click();
  await expect(page).toHaveURL(workspace + "/projects/keys?project_id=" + secondProject);
  await page.getByRole("button", { name: "Create key", exact: true }).click();
  await page.getByRole("textbox", { name: "Key name" }).fill("Video worker");
  await sections.getByRole("link", { name: "Provider access" }).click();
  await expect(page.getByRole("heading", { name: "Provider exclusions" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Key name" })).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "Key name" })).toHaveValue("Video worker");
  await expect(page.getByRole("combobox", { name: "Project", exact: true })).toContainText("Video production");
});

test("mobile navigation reaches generation jobs and returns to scoped request history", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mockWorkspace(page);
  let jobsAvailable = false;
  await page.route("**/v1/jobs?*", route => {
    const scope = new URL(route.request().url()).searchParams;
    expect(scope.get("project_id")).toBeNull();
    if (scope.get("account_id") === secondAccount || jobsAvailable) {
      return route.fulfill({ json: { jobs: [], next_after: null } });
    }
    return route.fulfill({ status: 503, json: { error: { code: "unavailable", message: "Jobs temporarily unavailable" } } });
  });

  await page.goto(workspace + "/projects?project_id=" + secondProject);
  await expect(page.getByRole("combobox", { name: "Project", exact: true })).toContainText("Video production");
  const menu = page.getByRole("button", { name: "Workspace navigation" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Workflows" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Requests" }).click();
  await expect(page).toHaveURL(workspace + "/requests?project_id=" + secondProject);
  await expect(menu).toHaveAttribute("aria-expanded", "false");

  const tabs = page.getByRole("navigation", { name: "Requests navigation" });
  await tabs.getByRole("link", { name: "Generation jobs" }).click();
  await expect(page).toHaveURL(workspace + "/requests/generation?project_id=" + secondProject);
  await expect(tabs.getByRole("link", { name: "Generation jobs" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("combobox", { name: "Project", exact: true })).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: "Jobs temporarily unavailable" })).toBeVisible();
  jobsAvailable = true;
  await page.getByRole("button", { name: "Retry jobs" }).click();
  await expect(page.getByText("No generation jobs yet.")).toBeVisible();
  await expect(page.evaluate(() => document.documentElement.scrollWidth)).resolves.toBe(360);

  await tabs.getByRole("link", { name: "History" }).click();
  await expect(page).toHaveURL(workspace + "/requests?project_id=" + secondProject);
  await expect(page.getByRole("combobox", { name: "Project", exact: true })).toContainText("Video production");
  await page.getByRole("combobox", { name: "Organization" }).click();
  await page.getByRole("option", { name: /Research organization/ }).click();
  await expect(page).toHaveURL("/dashboard/" + secondAccount + "/requests");
  await expect(page.getByRole("combobox", { name: "Project", exact: true })).toContainText("Default");
});

test("account menu opens verification and personal audit activity", async ({ page }) => {
  await mockWorkspace(page, false);
  await page.route("**/v1/user/audit_logs*", route => route.fulfill({ json: { items: [], next_before: null } }));
  await page.goto(workspace + "/requests");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Verify email" }).click();
  await expect(page).toHaveURL(/\/dashboard\/user\/settings#email-verification$/);
  await expect(page.getByRole("region", { name: "Verify your email" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Send verification email" })).toBeInViewport();
  await page.getByRole("link", { name: "My activity" }).click();
  await expect(page).toHaveURL(workspace + "/audit");
  await expect(page.getByRole("heading", { name: "My activity" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Audit log" })).toHaveCount(0);
});

test("organization audit lives under Manage and follows organization permissions", async ({ page }) => {
  await mockWorkspace(page);
  const accountApi = `/v1/accounts/${account}`;
  const member = "user_operator";
  const event = { actor_user_id: null, data: null, created_at: "2026-11-01T00:00:00Z" };
  await page.route(`**${accountApi}/audit_logs*`, route => {
    const before = new URL(route.request().url()).searchParams.get("before");
    return route.fulfill({ json: before === "older" ? {
      items: [{ ...event, id: "older", event: "member_invited" }], next_before: null,
    } : {
      items: [{ ...event, id: "latest", event: "api_key_created" }], next_before: "older",
    } });
  });
  await page.route(`**${accountApi}/members`, route => route.fulfill({ json: {
    members: [{ user_id: member, email: "operator@example.test", display_name: "Studio Operator", role: "owner", is_you: true, joined_at: event.created_at }],
    your_role: "owner",
  } }));
  await page.route(`**${accountApi}/members/${member}/audit_logs*`, route => route.fulfill({ json: {
    items: [{ ...event, id: "member", event: "display_name_changed", is_org_visible: true }], next_before: null,
  } }));
  const memberOrgAuditReads: string[] = [];
  page.on("request", request => {
    const pathname = new URL(request.url()).pathname;
    if (pathname.startsWith(`/v1/accounts/${secondAccount}/`) && pathname.endsWith("/audit_logs")) {
      memberOrgAuditReads.push(pathname);
    }
  });

  await page.goto(workspace + "/requests?project_id=" + secondProject);
  await expect(page.getByRole("combobox", { name: "Project", exact: true })).toContainText("Video production");
  await expect(page.getByRole("group", { name: "Monitor", exact: true }).getByRole("link", { name: "Audit log" })).toHaveCount(0);
  await page.getByRole("group", { name: "Manage", exact: true }).getByRole("link", { name: "Organization" }).click();
  const sections = page.getByRole("navigation", { name: "Organization sections" });
  const audit = sections.getByRole("link", { name: "Audit log" });
  await audit.click();
  await expect(page).toHaveURL(workspace + "/organization/audit?project_id=" + secondProject);
  await expect(audit).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Organization activity" })).toBeVisible();
  await expect(page.getByText("api key created")).toBeVisible();
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.getByText("member invited")).toBeVisible();

  await page.getByRole("button", { name: "Members", exact: true }).click();
  await page.getByRole("combobox", { name: "Organization member" }).click();
  await page.getByRole("option", { name: "Studio Operator" }).click();
  await expect(page.getByText("display name changed")).toBeVisible();

  await page.getByRole("combobox", { name: "Organization", exact: true }).click();
  await page.getByRole("option", { name: /Research organization/ }).click();
  await expect(page).toHaveURL(`/dashboard/${secondAccount}/organization/audit`);
  await expect(page.getByText("Organization owners and admins can view the audit log.")).toBeVisible();
  await expect(audit).toHaveCount(0);
  await expect(page.getByText("display name changed")).toHaveCount(0);
  expect(memberOrgAuditReads).toEqual([]);
});

test("catalog keeps search and view on return from a model and labels sample sorts", async ({ page }) => {
  await page.route("**/v1/auth/me", route => route.fulfill({ status: 401, json: { error: { message: "Sign in required" } } }));
  await page.goto("/models?modality=video");
  const search = page.getByRole("searchbox", { name: "Search models" });
  await search.fill("veo");
  await page.getByRole("button", { name: "Table", exact: true }).click();
  const results = page.getByRole("region", { name: "Model catalog table" });
  await expect(results.getByRole("columnheader", { name: "Released" })).toBeVisible();
  await results.getByRole("link", { name: /Veo/i }).first().click();
  await page.goBack();
  await expect(search).toHaveValue("veo");
  await expect(results).toBeVisible();
  await page.getByRole("combobox", { name: "Sort by" }).click();
  await page.getByRole("option", { name: /Volume \(generations\)/ }).click();
  await expect(page.getByText("Sample usage data")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(search).toBeEmpty();
  await expect(page).toHaveURL("/models?view=table&sort=generations");
});

test("workflow import errors stay in the import dialog", async ({ page }) => {
  await mockWorkspace(page);
  await page.route("**/v1/workflows/capabilities?*", route => route.fulfill({ json: {} }));
  await page.route("**/v1/projects/*/workflow-tools?*", route => route.fulfill({ json: [] }));
  await page.route("**/v1/projects/*/workflows?*", route => route.fulfill({ json: [] }));
  await page.goto(workspace + "/workflows");
  await expect(page.getByRole("button", { name: "New workflow" })).toBeEnabled();
  await page.getByRole("button", { name: "More options" }).click();
  await expect(page.getByRole("menuitem", { name: "Start with intent" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Import JSON" }).click();
  const dialog = page.getByRole("dialog", { name: "Import workflow definition" });
  await dialog.getByLabel("Workflow JSON").setInputFiles({
    name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("[]"),
  });
  await dialog.getByRole("button", { name: "Import draft" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("The file is not a valid workflow JSON object.");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("The file is not a valid workflow JSON object.")).toHaveCount(0);
});
