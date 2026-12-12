import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

import { initializePlaygroundLocale } from "../helpers/playground-locale";
import { collectAfterJob } from "../helpers/production-retention";

test.describe("docs playground routing", () => {
  test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, "en"));

  for (const { path, label } of [
    { path: "/examples/fill-handle", label: "Paste TSV source" },
    { path: "/examples/crud", label: "Selected row JSON" },
  ]) {
    test(`browser Back releases the retired ${label} textarea`, async ({ page, context }) => {
      await page.goto("/api/props");
      const originalDocument = await page.evaluate(() => performance.timeOrigin);
      await page.locator(`[data-docs-path="${path}"]`).click();
      const editor = page.getByRole("textbox", { name: label, exact: true });
      await editor.press("End");
      await editor.pressSequentially(" editor-witness");
      await expect(editor).toHaveValue(/editor-witness/u);
      await expect(editor).toBeFocused();
      await editor.evaluate(element => {
        Object.assign(window, { retiredArticleEditor: new WeakRef(element) });
      });

      await page.evaluate(() => history.pushState(history.state, "", "#same-article"));
      await page.goBack();
      await expect(editor).toBeFocused();
      await expect(editor).toHaveValue(/editor-witness/u);
      await page.goBack();
      await expect(page).toHaveURL(/\/api\/props$/u);
      await expect(editor).toHaveCount(0);
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(originalDocument);

      const session = await context.newCDPSession(page);
      try {
        await expect.poll(async () => {
          await collectAfterJob(page, session);
          return page.evaluate(() => Boolean((window as unknown as {
            retiredArticleEditor: WeakRef<Element>;
          }).retiredArticleEditor.deref()));
        }).toBe(false);
      } finally {
        await session.detach();
      }
    });
  }

  test("browser Back keeps the persistent docs search focused", async ({ page }) => {
    await page.goto("/api/props");
    await page.locator('[data-docs-path="/examples/crud"]').click();
    const search = page.getByRole("searchbox", { name: "Search all docs" });
    await search.focus();
    await page.goBack();
    await expect(page).toHaveURL(/\/api\/props$/u);
    await expect(search).toBeFocused();
  });

  test("keeps the original favicon inline across SPA navigation", async ({ page }) => {
    const svg = await readFile(new URL("../../../example/public/comins-symbol.svg", import.meta.url));
    const href = `data:image/svg+xml;base64,${svg.toString("base64")}`;
    const icons = page.locator('link[rel="icon"]');

    await page.goto("/api/props");
    const origin = await page.evaluate(() => performance.timeOrigin);
    await expect(icons).toHaveCount(1);
    await expect(icons).toHaveAttribute("href", href);

    await page.locator('.docs-sidebar a[data-docs-path="/docs/getting-started"]').click();
    await expect(page).toHaveURL(/\/docs\/getting-started$/u);
    await expect(icons).toHaveAttribute("href", href);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
  });

  test("loads the getting started route directly", async ({ page }) => {
    await page.goto("/docs/getting-started");

    await expect(page.getByRole("banner")).toContainText("comins-table");
    await expect(page.getByRole("navigation", { name: "Docs navigation" })).toBeVisible();
    await expect(page.getByRole("main")).toContainText("Getting Started");
    await expect(page.getByRole("main")).toContainText("Example");
    await expect(page.getByRole("searchbox", { name: "Search all docs" })).toBeVisible();
    const searchIcon = page.locator(".example-search svg[data-example-icon='docs-search']");
    await expect(searchIcon).toHaveAttribute("aria-hidden", "true");
    await expect(searchIcon).toHaveAttribute("focusable", "false");
  });

  test("redirects legacy duplicate example routes to the canonical docs pages", async ({ page }) => {
    await page.goto("/examples/basic");
    await expect(page).toHaveURL(/\/docs\/getting-started$/u);
    await expect(page.getByRole("main")).toContainText("Getting Started");

    await page.goto("/examples/body");
    await expect(page).toHaveURL(/\/performance\/virtualization$/u);
    await expect(page.locator(".docs-article__header")).toContainText("Virtualization");

    await page.goto("/examples/header-groups");
    await expect(page).toHaveURL(/\/examples\/column-groups$/u);
    await expect(page.locator(".docs-article__header")).toContainText("Header Groups");
  });

  test("navigates by sidebar links and marks the active route", async ({ page }) => {
    await page.goto("/docs/getting-started");

    const headerLink = page.getByRole("link", { name: "Header Basics" });
    await headerLink.click();

    await expect(page).toHaveURL(/\/examples\/header$/);
    await expect(headerLink).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".docs-article__header").getByRole("heading", { name: "Header Basics" })).toBeVisible();
  });

  test("unmounts the previous live route when navigating", async ({ page }) => {
    await page.goto("/docs/getting-started");

    await page.evaluate(() => {
      window.__cominsTableLastUnmount = undefined;
    });

    await page.getByRole("link", { name: "Header Groups" }).click();

    await expect(page).toHaveURL(/\/examples\/column-groups$/);
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const lastUnmount = window.__cominsTableLastUnmount;
          return typeof lastUnmount === "string" ? lastUnmount.split("-").at(0) : lastUnmount?.featureId;
        }),
      )
      .toBe("basic");
  });

  test("search navigates to docs and performance pages without top tab buttons", async ({ page }) => {
    await page.goto("/docs/getting-started");

    await expect(page.getByRole("link", { exact: true, name: "Docs" })).toHaveCount(0);
    await expect(page.getByRole("link", { exact: true, name: "Examples" })).toHaveCount(0);
    await expect(page.getByRole("link", { exact: true, name: "API" })).toHaveCount(0);
    await expect(page.getByRole("link", { exact: true, name: "Performance" })).toHaveCount(0);

    const search = page.getByRole("searchbox", { name: "Search all docs" });
    await search.fill("pagination");
    await page.getByRole("option", { name: /Pagination/u }).click();
    await expect(page).toHaveURL(/\/performance\/pagination$/u);
    await expect(page.getByTestId("feature-content")).toHaveAttribute("data-feature", "pagination");

    await search.fill("Header Groups");
    await page.getByRole("option", { name: /Header Groups/u }).click();
    await expect(page).toHaveURL(/\/examples\/column-groups$/u);
  });

  test("keeps native undo while editing and starts a new input after keyboard selection", async ({ page }) => {
    await page.goto("/docs/getting-started");
    const search = page.getByRole("searchbox", { name: "Search all docs" });
    await search.focus();
    await page.keyboard.insertText("pagination");
    await expect(search).toHaveValue("pagination");
    await page.keyboard.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
    await expect(search).toHaveValue("");

    await page.keyboard.insertText("pagination");
    await page.getByRole("option", { name: /Pagination/u }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/performance\/pagination$/u);
    await expect(search).toHaveValue("");
    await expect(page.getByRole("listbox")).toHaveCount(0);

    await search.focus();
    await page.keyboard.insertText("Header Groups");
    await expect(page.getByRole("option", { name: /Header Groups/u })).toBeVisible();
  });
});
