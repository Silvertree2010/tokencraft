import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";

const account = "acct_library";
const project = "proj_library";
const history = `/dashboard/${account}/requests`;
const library = `${history}/library?project_id=${project}`;
const created = "2025-01-01T12:00:00Z";
const future = "2099-01-01T12:00:00Z";

function resultRow(id: string, model: string, expiresAt: string | null) {
  return { id, model, created_at: created, status: "succeeded", provider: "fal",
    upstream: { result_expires_at: expiresAt }, mock_result: null };
}

async function mockProject(page: Page, role: string, client: string | null = null) {
  await page.route("**/v1/auth/me", route => route.fulfill({ json: {
    user: { id: "fixture-user", email: "library@example.test", email_verified: true },
    session_id: "fixture-session", sso_providers: [],
  } }));
  await page.route("**/v1/accounts", route => route.fulfill({ json: {
    accounts: [{ account_id: account, business_name: "Library fixture", role: "member" }],
  } }));
  await page.route("**/v1/projects?*", route => route.fulfill({ json: [
    { id: project, name: "Default", is_default: true, role, client_ref: client },
  ] }));
}

test("Requests Library opens scoped results and paginates into archived output", async ({ page }) => {
  const current = resultRow("req_current", "Live model", future);
  const archived = resultRow("req_archive", "Archived model", created);
  await mockProject(page, "client_viewer", "client-fixture");
  await page.route("**/v1/model-requests?*", route => {
    const params = new URL(route.request().url()).searchParams;
    if (!params.has("status")) return route.fulfill({ json: { requests: [], next_after: null } });
    expect(params.get("status")).toBe("succeeded");
    expect(params.get("account_id")).toBe(account);
    expect(params.get("project_id")).toBe(project);
    expect(params.get("client_ref")).toBe("client-fixture");
    return route.fulfill({ json: params.has("after")
      ? { requests: [archived], next_after: null }
      : { requests: [current, { ...current, id: "req_removed", model: "Removed result", content_removed_at: created }], next_after: current.id } });
  });
  await page.route("**/v1/model-requests/req_current/result?*", route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("account_id")).toBe(account);
    expect(params.get("project_id")).toBe(project);
    return route.fulfill({ json: { expires_at: future, result: { text: "Fresh synthetic output" } } });
  });
  await page.route("**/v1/requests/req_archive/content?*", route => route.fulfill({ json: {
    phase: "archived", media: false, archive_at: created, expires_at: future,
  } }));
  await page.route("**/v1/requests/req_archive/content/retrieve?*", route => route.fulfill({ json: {
    phase: "archived", archive_at: created, expires_at: future,
    result: { text: "Archived synthetic output" }, input: { prompt: "Archived prompt" },
  } }));

  await page.goto(`${history}?project_id=${project}`);
  const tab = page.getByRole("navigation", { name: "Requests navigation" }).getByRole("link", { name: "Library" });
  await tab.click();
  await expect(page).toHaveURL(library);
  await expect(tab).toHaveAttribute("aria-current", "page");
  const removed = page.getByRole("button", { name: /Removed result/ });
  await expect(removed).toContainText("Output unavailable");
  await removed.click();
  await expect(page.getByText("The saved output expired or was removed.")).toBeVisible();
  await page.getByRole("button", { name: /Live model/ }).click();
  await expect(page.getByText("Fresh synthetic output")).toBeVisible();
  await expect(page.getByRole("link", { name: "View request" })).toHaveAttribute("href", `${history}?project_id=${project}&request_id=req_current`);

  await page.getByRole("button", { name: "Older", exact: true }).click();
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
  await expect(page.getByText("Fresh synthetic output")).toHaveCount(0);
  await page.getByRole("button", { name: /Archived model/ }).click();
  await page.getByRole("button", { name: "Retrieve archived output" }).click();
  await expect(page.getByText("Archived synthetic output")).toBeVisible();
  await expect(page.getByText("Archived prompt")).toHaveCount(0);
});

test("billing viewers cannot load Library results through a direct link", async ({ page }) => {
  await mockProject(page, "billing_viewer");
  const reads: string[] = [];
  await page.route("**/v1/model-requests?*", route => {
    reads.push(route.request().url());
    return route.fulfill({ json: { requests: [], next_after: null } });
  });
  await page.goto(library);
  await expect(page.getByText("Your billing viewer role can read usage for this project.")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Requests navigation" }).getByRole("link", { name: "Library" })).toHaveCount(0);
  expect(reads).toEqual([]);
});

test("Library verifies scoped image previews and downloads", async ({ page }) => {
  await mockProject(page, "admin");
  const image = resultRow("req_image", "Image model", future);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=", "base64");
  const sha256 = createHash("sha256").update(png).digest("hex");
  await page.route("**/v1/model-requests?*", route => route.fulfill({ json: { requests: [image], next_after: null } }));
  await page.route("**/v1/model-requests/req_image/result?*", route => route.fulfill({ json: {
    expires_at: future, result: { images: [{ width: 1, height: 1, content_type: "image/png",
      artifact: { slot: 0, byte_length: png.length, sha256 } }] },
  } }));
  await page.route("**/v1/model-requests/req_image/artifacts/0?*", route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("account_id")).toBe(account);
    expect(params.get("project_id")).toBe(project);
    return route.fulfill({ contentType: "image/png", body: png, headers: { "X-TokenCraft-Content-Sha256": sha256 } });
  });

  await page.goto(library);
  await expect(page.getByRole("navigation", { name: "Requests navigation" }).getByRole("link", { name: "Exports" })).toBeVisible();
  await page.getByRole("button", { name: /Image model/ }).click();
  const preview = page.getByRole("img", { name: "Generated image 1" });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveJSProperty("naturalWidth", 1);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image 1" }).click();
  expect((await downloading).suggestedFilename()).toBe("tokencraft-image.png");
});

test("Library can retry a list error and show an empty project", async ({ page }) => {
  await mockProject(page, "admin");
  let retry = false;
  await page.route("**/v1/model-requests?*", route => retry
    ? route.fulfill({ json: { requests: [], next_after: null } })
    : route.fulfill({ status: 503, json: { error: { code: "unavailable", message: "Library temporarily unavailable" } } }));

  await page.goto(library);
  await expect(page.getByRole("alert").filter({ hasText: "Library temporarily unavailable" })).toBeVisible();
  retry = true;
  await page.getByRole("button", { name: "Retry history" }).click();
  await expect(page.getByText("No generated results to show.")).toBeVisible();
});
