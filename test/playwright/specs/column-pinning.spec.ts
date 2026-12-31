import { expect, test, type Locator } from "@playwright/test";

import { initializePlaygroundLocale } from "../helpers/playground-locale";

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, "en"));

async function readHorizontalNativeEndState(root: Locator) {
  return root.evaluate((element) => {
    const surfaces = {
      Body: element.querySelector<HTMLElement>("[data-testid='column-pinning-viewport']"),
      "horizontal scrollbar": element.querySelector<HTMLElement>("[data-testid='table-horizontal-scrollbar']"),
    };

    return Object.fromEntries(Object.entries(surfaces).map(([name, surface]) => {
      const scrollLeft = surface?.scrollLeft ?? -1;
      if (surface) {
        surface.scrollLeft = Number.MAX_SAFE_INTEGER;
      }
      const nativeEndScrollLeft = surface?.scrollLeft ?? null;
      if (surface) {
        surface.scrollLeft = scrollLeft;
      }

      return [name, {
        arithmeticEndScrollLeft: surface ? Math.max(0, surface.scrollWidth - surface.clientWidth) : -1,
        nativeEndScrollLeft,
        scrollLeft,
      }];
    }));
  });
}

test("Column Pinning keeps sticky surfaces aligned and demotes responsively", async ({ page }) => {
  await page.goto("/examples/column-pinning");

  const viewport = page.getByTestId("column-pinning-viewport");
  const root = viewport.locator("xpath=..");
  const summary = root.locator(".comins-table__summary");
  const horizontalScrollbar = root.getByTestId("table-horizontal-scrollbar");
  const leftHeader = root.getByTestId("header-name");
  const rightHeader = root.getByTestId("header-id");
  const leftCell = viewport.getByTestId("cell-pin-1-name");
  const centerCell = viewport.getByTestId("cell-pin-1-owner");
  const rightCell = viewport.getByTestId("cell-pin-1-id");

  await expect(leftHeader).toHaveAttribute("data-comins-pinned", "left");
  await expect(rightHeader).toHaveAttribute("data-comins-pinned", "right");
  await expect(leftCell).toHaveCSS("position", "sticky");
  await expect(rightCell).toHaveCSS("position", "sticky");
  await expect(leftHeader.getByTestId("column-move-handle-name")).toHaveCount(0);

  await expect(horizontalScrollbar).toBeVisible();

  const overflow = await viewport.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(overflow.scrollWidth).toBeGreaterThan(overflow.clientWidth + 500);
  const [viewportBox, summaryBox, scrollbarBox] = await Promise.all([
    viewport.boundingBox(),
    summary.boundingBox(),
    horizontalScrollbar.boundingBox(),
  ]);
  expect(viewportBox).not.toBeNull();
  expect(summaryBox).not.toBeNull();
  expect(scrollbarBox).not.toBeNull();
  expect(summaryBox!.y).toBeGreaterThanOrEqual(viewportBox!.y + viewportBox!.height - 1);
  expect(scrollbarBox!.y).toBeGreaterThanOrEqual(summaryBox!.y + summaryBox!.height - 1);
  const scrollbarMetrics = await horizontalScrollbar.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(scrollbarMetrics.scrollWidth).toBeGreaterThan(scrollbarMetrics.clientWidth + 500);
  await expect.poll(() => root.evaluate((element) => {
    const body = element.querySelector<HTMLElement>("[data-testid='column-pinning-viewport']");
    const scrollbar = element.querySelector<HTMLElement>("[data-testid='table-horizontal-scrollbar']");

    return body && scrollbar
      ? Math.abs(body.offsetWidth - scrollbar.clientWidth)
      : Number.POSITIVE_INFINITY;
  })).toBeLessThanOrEqual(1);

  const before = await Promise.all([leftCell.boundingBox(), centerCell.boundingBox(), rightCell.boundingBox()]);

  await horizontalScrollbar.hover();
  await page.mouse.wheel(10_000, 0);
  await expect.poll(() => horizontalScrollbar.evaluate((element) => element.scrollLeft)).toBeGreaterThan(500);

  await expect
    .poll(async () =>
      root.evaluate((element) => {
        const positions = [
          element.querySelector<HTMLElement>(".comins-table__header")?.scrollLeft,
          element.querySelector<HTMLElement>("[data-testid='column-pinning-viewport']")?.scrollLeft,
          element.querySelector<HTMLElement>(".comins-table__summary")?.scrollLeft,
          element.querySelector<HTMLElement>("[data-testid='table-horizontal-scrollbar']")?.scrollLeft,
        ].filter((value): value is number => typeof value === "number");

        return positions.length === 4
          ? Math.max(...positions) - Math.min(...positions)
          : Number.POSITIVE_INFINITY;
      }),
    )
    .toBeLessThanOrEqual(1);

  const endState = await readHorizontalNativeEndState(root);
  expect(endState.Body?.scrollLeft).toBeGreaterThan(500);
  for (const surface of ["Body", "horizontal scrollbar"] as const) {
    const state = endState[surface];

    expect(state.nativeEndScrollLeft).not.toBeNull();
    expect(
      Math.abs(state.nativeEndScrollLeft! - state.scrollLeft),
      `${surface} must reach its native horizontal end ` +
        `(${state.scrollLeft}/${state.nativeEndScrollLeft}; arithmetic=${state.arithmeticEndScrollLeft})`,
    ).toBeLessThanOrEqual(1);
  }

  const after = await Promise.all([leftCell.boundingBox(), centerCell.boundingBox(), rightCell.boundingBox()]);

  expect(Math.abs(after[0]!.x - before[0]!.x)).toBeLessThanOrEqual(1);
  expect(before[1]!.x - after[1]!.x).toBeGreaterThan(500);
  expect(Math.abs(after[2]!.x - before[2]!.x)).toBeLessThanOrEqual(1);

  await horizontalScrollbar.hover();
  await page.mouse.wheel(-10_000, 0);
  await expect.poll(() => horizontalScrollbar.evaluate((element) => element.scrollLeft)).toBe(0);
  await viewport.hover();
  const wheelProbe = await page.evaluateHandle(() => {
    const samples: Array<{ deltaX: number; deltaY: number; deltaMode: number; trusted: boolean }> = [];
    const observe = (event: WheelEvent) => samples.push({ deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode, trusted: event.isTrusted });
    document.addEventListener("wheel", observe, { capture: true, passive: true });
    return { samples, stop: () => document.removeEventListener("wheel", observe, true) };
  });
  try {
    await page.mouse.wheel(240, 0);
    await expect.poll(() => wheelProbe.evaluate(probe => probe.samples.length)).toBe(1);
    const [input] = await wheelProbe.evaluate(probe => probe.samples);
    expect(input).toMatchObject({ deltaY: 0, deltaMode: 0, trusted: true });
    expect(input!.deltaX).toBeGreaterThan(0);
    // 플랫폼이 변환한 실제 입력을 한 번 반영하는지 검사한다. 요청값은 DOM delta와 다를 수 있다.
    await expect.poll(async () => root.evaluate((element) => {
      const body = element.querySelector<HTMLElement>("[data-testid='column-pinning-viewport']");
      const header = element.querySelector<HTMLElement>(".comins-table__header");
      const footer = element.querySelector<HTMLElement>(".comins-table__summary");
      const scrollbar = element.querySelector<HTMLElement>("[data-testid='table-horizontal-scrollbar']");

      return [body?.scrollLeft, header?.scrollLeft, footer?.scrollLeft, scrollbar?.scrollLeft];
    })).toEqual([input!.deltaX, input!.deltaX, input!.deltaX, input!.deltaX]);
    expect(await wheelProbe.evaluate(probe => probe.samples.length)).toBe(1);
  } finally {
    await wheelProbe.evaluate(probe => probe.stop());
    await wheelProbe.dispose();
  }

  const summaryCells = root.locator(".comins-table__summary-cell");
  await expect(root.getByTestId("summary-cell-name")).toContainText("12");
  await expect(summaryCells).toHaveCount(8);
  expect(await summaryCells.evaluateAll((cells) =>
    cells.map((cell) => cell.getAttribute("data-comins-pinned"))))
    .toEqual(["left", null, null, null, null, null, "right", "right"]);

  await page.getByRole("button", { name: "Use narrow container" }).click();
  await expect(leftHeader).not.toHaveAttribute("data-comins-pinned", "left");
  await expect(rightHeader).toHaveAttribute("data-comins-pinned", "right");

  const grouped = page.getByTestId("column-pinning-grouped-viewport").locator("xpath=..");
  const groupedViewport = page.getByTestId("column-pinning-grouped-viewport");
  const groupContent = grouped.getByTestId("group-row-East").locator(".comins-row-group-cell-content");
  await expect(grouped.getByTestId("header-group-identity")).toHaveAttribute("data-comins-pinned", "left");
  await expect(grouped.getByTestId("group-row-East")).not.toHaveAttribute("data-comins-pinned");

  await groupedViewport.evaluate((element) => {
    element.scrollLeft = 0;
    element.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  const groupContentBefore = await groupContent.boundingBox();
  expect(groupContentBefore).not.toBeNull();

  await groupedViewport.evaluate((element) => {
    element.scrollLeft = Math.min(900, element.scrollWidth - element.clientWidth);
    element.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await expect.poll(() => groupedViewport.evaluate((element) => element.scrollLeft)).toBeGreaterThan(500);
  const groupContentAfter = await groupContent.boundingBox();
  expect(groupContentAfter).not.toBeNull();
  expect(Math.abs(groupContentAfter!.x - groupContentBefore!.x)).toBeLessThanOrEqual(1);
});

test("Column Pinning keeps every surface at the same end with a reserved vertical scrollbar gutter", async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1440 });
  await page.goto("/examples/column-pinning");

  const viewport = page.getByTestId("column-pinning-viewport");
  const root = viewport.locator("xpath=..");
  const horizontalScrollbar = root.getByTestId("table-horizontal-scrollbar");

  await page.addStyleTag({
    content: `
      [data-testid="column-pinning-viewport"] {
        scrollbar-gutter: stable both-edges !important;
      }
    `,
  });
  await expect(viewport).toHaveCSS("scrollbar-gutter", "stable both-edges");

  await expect.poll(() => root.evaluate((element) => {
    const body = element.querySelector<HTMLElement>("[data-testid='column-pinning-viewport']");
    const scrollbar = element.querySelector<HTMLElement>("[data-testid='table-horizontal-scrollbar']");

    return body && scrollbar
      ? Math.abs(body.offsetWidth - scrollbar.clientWidth)
      : Number.POSITIVE_INFINITY;
  })).toBeLessThanOrEqual(1);

  await horizontalScrollbar.hover();
  await page.mouse.wheel(10_000, 0);
  await expect.poll(() => horizontalScrollbar.evaluate((element) => element.scrollLeft)).toBeGreaterThan(500);
  await expect.poll(() => root.evaluate((element) => {
    const positions = [
      element.querySelector<HTMLElement>(".comins-table__header")?.scrollLeft,
      element.querySelector<HTMLElement>("[data-testid='column-pinning-viewport']")?.scrollLeft,
      element.querySelector<HTMLElement>(".comins-table__summary")?.scrollLeft,
      element.querySelector<HTMLElement>("[data-testid='table-horizontal-scrollbar']")?.scrollLeft,
    ].filter((position): position is number => typeof position === "number");

    return positions.length === 4
      ? Math.max(...positions) - Math.min(...positions)
      : Number.POSITIVE_INFINITY;
  })).toBeLessThanOrEqual(1);

  const endState = await readHorizontalNativeEndState(root);
  for (const surface of ["Body", "horizontal scrollbar"] as const) {
    const state = endState[surface];

    expect(state.nativeEndScrollLeft).not.toBeNull();
    expect(
      Math.abs(state.nativeEndScrollLeft! - state.scrollLeft),
      `${surface} must reach its native horizontal end ` +
        `(${state.scrollLeft}/${state.nativeEndScrollLeft}; arithmetic=${state.arithmeticEndScrollLeft})`,
    ).toBeLessThanOrEqual(1);
  }
});

test("Column Pinning keeps the final Row boundary visible above an auto-hidden scrollbar", async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1440 });
  await page.goto("/examples/column-pinning");

  const viewport = page.getByTestId("column-pinning-grouped-viewport");
  const root = viewport.locator("xpath=..");
  const horizontalScrollbar = root.getByTestId("table-horizontal-scrollbar");

  await viewport.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });

  const lastRow = viewport.locator("tbody tr:not(.comins-table-empty-filler)").last();
  const lastCell = lastRow.locator(".comins-table__td").first();
  await expect(lastCell).toHaveCSS("border-bottom-width", "0px");
  await expect(horizontalScrollbar).toHaveCSS("border-top-width", "1px");
  await expect(horizontalScrollbar).toHaveCSS("border-top-style", "solid");

  const [viewportBox, lastRowBox, scrollbarBox] = await Promise.all([
    viewport.boundingBox(),
    lastRow.boundingBox(),
    horizontalScrollbar.boundingBox(),
  ]);
  expect(viewportBox).not.toBeNull();
  expect(lastRowBox).not.toBeNull();
  expect(scrollbarBox).not.toBeNull();
  expect(Math.abs(lastRowBox!.y + lastRowBox!.height - (viewportBox!.y + viewportBox!.height))).toBeLessThanOrEqual(1);
  expect(Math.abs(scrollbarBox!.y - (viewportBox!.y + viewportBox!.height))).toBeLessThanOrEqual(1);
});

test("Column Pinning keeps the final Row boundary aligned across same-document re-entry", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const NativeObserver = ResizeObserver;
    const pending = new Map<ResizeObserverCallback, [ResizeObserverEntry[], ResizeObserver]>();
    let hold = true;
    window.ResizeObserver = class extends NativeObserver {
      constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => {
          if (hold && entries.some(entry => entry.target.getAttribute("data-testid") === "column-pinning-grouped-viewport")) {
            pending.set(callback, [entries, observer]);
            document.documentElement.dataset.groupedViewportMeasurement = "pending";
          } else {
            callback(entries, observer);
          }
        });
      }
    };
    document.addEventListener("release-grouped-viewport-measurement", () => {
      hold = false;
      for (const [callback, entries] of pending) callback(...entries);
      pending.clear();
    }, { once: true });
  });
  await page.goto("/api/props");
  const origin = await page.evaluate(() => performance.timeOrigin);
  const viewport = page.getByTestId("column-pinning-grouped-viewport");
  const navigate = (path: string) => page.locator(`.docs-sidebar a[data-docs-path="${path}"]`).click();

  for (let cycle = 1; cycle <= 50; cycle += 1) {
    await navigate("/examples/column-pinning");
    await viewport.waitFor();
    await page.setViewportSize({ height: 1000, width: 1440 });
    if (cycle === 1) await expect(page.locator("html")).toHaveAttribute("data-grouped-viewport-measurement", "pending");
    const firstScrollTop = await viewport.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
      const scrollTop = element.scrollTop;
      document.dispatchEvent(new Event("release-grouped-viewport-measurement"));
      return scrollTop;
    });
    expect(firstScrollTop).toBeGreaterThan(0);
    const readGeometry = () => viewport.evaluate((element) => {
      const body = element.getBoundingClientRect();
      const row = Array.from(element.querySelectorAll("tbody tr:not(.comins-table-empty-filler)")).at(-1)?.getBoundingClientRect();
      const bar = element.parentElement?.querySelector('[data-testid="table-horizontal-scrollbar"]')?.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        origin: performance.timeOrigin, scrollTop: element.scrollTop, scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight, offsetHeight: element.offsetHeight, clientWidth: element.clientWidth,
        offsetWidth: element.offsetWidth, overflowX: style.overflowX, overflowY: style.overflowY,
        viewportBottom: body.bottom, rowBottom: row?.bottom ?? null, scrollbarTop: bar?.top ?? null,
        scrollbarHeight: bar?.height ?? null,
      };
    });
    await expect(viewport).toHaveAttribute("data-horizontal-overflow", "true");
    const geometry = await readGeometry();
    await testInfo.attach(`pinning-reentry-${cycle}`, { body: JSON.stringify(geometry), contentType: "application/json" });
    expect(geometry.origin).toBe(origin);
    expect(Math.abs(geometry.scrollHeight - geometry.clientHeight - geometry.scrollTop)).toBeLessThanOrEqual(1);
    expect(geometry.rowBottom).not.toBeNull();
    expect(geometry.scrollbarTop).not.toBeNull();
    expect(Math.abs(geometry.rowBottom! - geometry.viewportBottom)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.scrollbarTop! - geometry.viewportBottom)).toBeLessThanOrEqual(1);
    await page.setViewportSize({ height: 720, width: 1280 });
    await navigate("/api/props");
    await expect(page.locator("[data-comins-table-instance-id]")).toHaveCount(0);
  }
});

test("Column Pinning keeps an actively resized pinned Column above scrolling content", async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1440 });
  await page.goto("/examples/column-pinning");

  const viewport = page.getByTestId("column-pinning-viewport");
  const root = viewport.locator("xpath=..");
  const leftHeader = root.getByTestId("header-name");
  const rightStatusHeader = root.getByTestId("header-status");
  const rightIdHeader = root.getByTestId("header-id");
  const resize = root.getByTestId("resize-name");
  await resize.scrollIntoViewIfNeeded();
  const beforeHeader = await leftHeader.boundingBox();
  const resizeBox = await resize.boundingBox();
  expect(beforeHeader).not.toBeNull();
  expect(resizeBox).not.toBeNull();

  await page.mouse.move(resizeBox!.x + resizeBox!.width / 2, resizeBox!.y + resizeBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(resizeBox!.x + resizeBox!.width / 2 + 600, resizeBox!.y + resizeBox!.height / 2, { steps: 12 });
  await page.mouse.up();

  await expect(leftHeader).toHaveAttribute("data-comins-pinned", "left");
  const [afterHeader, rightStatus, rightId] = await Promise.all([
    leftHeader.boundingBox(),
    rightStatusHeader.boundingBox(),
    rightIdHeader.boundingBox(),
  ]);
  const clientWidth = await viewport.evaluate((element) => element.clientWidth);
  expect(afterHeader).not.toBeNull();
  expect(rightStatus).not.toBeNull();
  expect(rightId).not.toBeNull();
  expect(afterHeader!.width).toBeGreaterThan(beforeHeader!.width + 400);
  expect(afterHeader!.width + rightStatus!.width + rightId!.width).toBeLessThanOrEqual(clientWidth - 47);

  const beforeScrollX = afterHeader!.x;
  const scrollLeft = await viewport.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
    element.dispatchEvent(new Event("scroll", { bubbles: true }));
    return element.scrollLeft;
  });
  const afterScroll = await leftHeader.boundingBox();
  expect(scrollLeft).toBeGreaterThan(500);
  expect(Math.abs(afterScroll!.x - beforeScrollX)).toBeLessThanOrEqual(1);
});

test("Column Pinning keeps an actively resized pinned Header Group atomic", async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1440 });
  await page.goto("/examples/column-pinning");

  const viewport = page.getByTestId("column-pinning-grouped-viewport");
  const root = viewport.locator("xpath=..");
  const groupHeader = root.getByTestId("header-group-identity");
  const rightStatusHeader = root.getByTestId("header-status");
  const rightIdHeader = root.getByTestId("header-id");
  const resize = root.getByTestId("resize-group-identity");
  await resize.scrollIntoViewIfNeeded();
  const beforeHeader = await groupHeader.boundingBox();
  const resizeBox = await resize.boundingBox();
  expect(beforeHeader).not.toBeNull();
  expect(resizeBox).not.toBeNull();

  await page.mouse.move(resizeBox!.x + resizeBox!.width / 2, resizeBox!.y + resizeBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(resizeBox!.x + resizeBox!.width / 2 + 600, resizeBox!.y + resizeBox!.height / 2, { steps: 12 });
  await page.mouse.up();

  await expect(groupHeader).toHaveAttribute("data-comins-pinned", "left");
  const [afterHeader, rightStatus, rightId] = await Promise.all([
    groupHeader.boundingBox(),
    rightStatusHeader.boundingBox(),
    rightIdHeader.boundingBox(),
  ]);
  const clientWidth = await viewport.evaluate((element) => element.clientWidth);
  expect(afterHeader).not.toBeNull();
  expect(rightStatus).not.toBeNull();
  expect(rightId).not.toBeNull();
  expect(afterHeader!.width).toBeGreaterThan(beforeHeader!.width + 300);
  expect(afterHeader!.width + rightStatus!.width + rightId!.width).toBeLessThanOrEqual(clientWidth - 47);
});

test("Column Pinning stacks until the content can fit the explanation and wide table", async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1440 });
  await page.goto("/examples/column-pinning");

  const content = page.locator(".docs-shell__content");
  const article = content.locator(".docs-article");
  const explanation = article.locator(".docs-article__main");
  const aside = article.locator(".docs-article__aside");
  const navigation = page.locator("#docs-navigation-pane");
  const viewport = page.getByTestId("column-pinning-viewport");
  const table = viewport.locator("xpath=..");
  const noHorizontalOverflow = () => content.evaluate(element => (
    element.scrollWidth <= element.clientWidth && document.documentElement.scrollWidth <= window.innerWidth
  ));

  await expect(article).toHaveCSS("display", "block");
  await expect(aside).toHaveCSS("display", "contents");
  await expect(page.getByRole("button", { name: "Toggle example panel" })).toBeHidden();
  await expect(navigation).toBeVisible();
  await expect.poll(() => viewport.evaluate(element => element.clientWidth)).toBeGreaterThanOrEqual(1000);
  await expect.poll(noHorizontalOverflow).toBe(true);
  const instanceId = await table.getAttribute("data-comins-table-instance-id");
  expect(instanceId).toBeTruthy();

  await page.setViewportSize({ height: 1000, width: 1920 });

  await expect(article).toHaveCSS("display", "grid");
  await expect(navigation).toBeVisible();
  await expect(page.getByRole("button", { name: "Toggle example panel" })).toBeVisible();
  await expect.poll(() => explanation.evaluate(element => element.clientWidth)).toBeGreaterThanOrEqual(420);
  await expect.poll(() => viewport.evaluate(element => element.clientWidth)).toBeGreaterThanOrEqual(1000);
  await expect.poll(noHorizontalOverflow).toBe(true);
  await expect(table).toHaveAttribute("data-comins-table-instance-id", instanceId!);

  await page.getByRole("button", { name: "Toggle example panel" }).click();
  await expect(page.getByRole("button", { name: "Toggle example panel" })).toHaveAttribute("aria-expanded", "false");
  await page.setViewportSize({ height: 1000, width: 1440 });
  await expect(article).toHaveCSS("display", "block");
  await expect(viewport).toBeVisible();
  await expect.poll(() => viewport.evaluate(element => element.clientWidth)).toBeGreaterThanOrEqual(1000);
  await expect(table).toHaveAttribute("data-comins-table-instance-id", instanceId!);
  await page.setViewportSize({ height: 1000, width: 1920 });
  await expect(page.getByRole("button", { name: "Toggle example panel" })).toHaveAttribute("aria-expanded", "false");
});

test("Normal examples keep their desktop panes and collapse state after visiting Column Pinning", async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1440 });
  await page.goto("/docs/getting-started");

  const content = page.locator(".docs-shell__content");
  const article = content.locator(".docs-article");
  const navigation = page.locator("#docs-navigation-pane");
  const toggle = page.getByRole("button", { name: "Toggle example panel" });

  await expect(navigation).toBeVisible();
  await expect(article).toHaveCSS("display", "grid");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect.poll(() => content.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await toggle.click();

  await navigation.locator('a[href="/examples/column-pinning"]').click();
  await expect(toggle).toBeHidden();
  await expect(page.getByTestId("column-pinning-viewport")).toBeVisible();

  await navigation.locator('a[href="/docs/getting-started"]').click();
  await expect(article).toHaveCSS("display", "grid");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("Column Pinning protects the wide canvas from a narrow example width saved on another route", async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1920 });
  await page.goto("/docs/getting-started");
  const navigation = page.locator("#docs-navigation-pane");
  const resize = page.getByRole("separator", { name: "Resize example panel" });
  await resize.focus();
  await resize.press("Home");
  await expect(resize).toHaveAttribute("aria-valuenow", "360");
  await navigation.locator('a[href="/examples/column-pinning"]').click();
  const viewport = page.getByTestId("column-pinning-viewport");
  await expect(page.locator(".docs-article")).toHaveCSS("display", "grid");
  await expect.poll(() => viewport.evaluate(element => element.clientWidth)).toBeGreaterThanOrEqual(1000);
  await resize.focus();
  const minimum = Number(await resize.getAttribute("aria-valuemin"));
  expect(minimum).toBeGreaterThanOrEqual(1062);
  await expect.poll(async () => Number(await resize.getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(minimum);
  await navigation.locator('a[href="/docs/getting-started"]').click();
  await resize.focus();
  await expect(resize).toHaveAttribute("aria-valuenow", "360");
});

const classicScrollbarTest = test.extend({
  launchOptions: async ({ launchOptions }, use) => {
    await use({
      ...launchOptions,
      args: [...(launchOptions.args ?? []), "--disable-features=OverlayScrollbar"],
      ignoreDefaultArgs: ["--hide-scrollbars"],
    });
  },
});

classicScrollbarTest("Column Pinning keeps the wide canvas usable with classic scrollbars", async ({ page }) => {
  await page.setViewportSize({ height: 1000, width: 1920 });
  await page.goto("/docs/getting-started");
  const navigation = page.locator("#docs-navigation-pane");
  const resize = page.getByRole("separator", { name: "Resize example panel" });
  await resize.focus();
  await resize.press("Home");
  await expect(resize).toHaveAttribute("aria-valuenow", "360");

  await navigation.locator('a[href="/examples/column-pinning"]').click();
  const article = page.locator(".docs-article");
  const viewport = page.getByTestId("column-pinning-viewport");
  const scrollbarGutter = (surface: Locator) => surface.evaluate((element: HTMLElement) => {
    const style = getComputedStyle(element);
    return element.offsetWidth - element.clientWidth
      - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
  });
  await expect(article).toHaveCSS("display", "grid");
  await expect.poll(() => scrollbarGutter(article.locator(".cx-pg-aside__body"))).toBeGreaterThan(0);
  await expect.poll(() => scrollbarGutter(viewport)).toBeGreaterThan(0);
  await expect.poll(() => viewport.evaluate(element => element.clientWidth)).toBeGreaterThanOrEqual(1000);

  await page.setViewportSize({ height: 1000, width: 2200 });
  await resize.focus();
  await expect(resize).toHaveAttribute("aria-valuemin", "1100");
  await resize.press("End");
  await expect(resize).toHaveAttribute("aria-valuenow", "1280");
  await expect(article.locator(".docs-article__aside")).toHaveCSS("width", "1280px");
  await expect.poll(() => article.locator(".docs-article__main").evaluate(element => element.clientWidth))
    .toBeGreaterThanOrEqual(420);

  await page.setViewportSize({ height: 1000, width: 1920 });
  const checkResizedGeometry = async () => {
    await expect.poll(() => article.locator(".docs-article__main").evaluate(element => element.clientWidth))
      .toBeGreaterThanOrEqual(420);
    await expect.poll(() => viewport.evaluate(element => element.clientWidth)).toBeGreaterThanOrEqual(1000);
    await expect.poll(async () => {
      const width = await article.locator(".docs-article__aside").evaluate(element => Math.round(element.getBoundingClientRect().width));
      return width === Number(await resize.getAttribute("aria-valuenow"))
        && width <= Number(await resize.getAttribute("aria-valuemax"));
    }).toBe(true);
  };
  await checkResizedGeometry();
  const toggle = page.getByRole("button", { name: "Toggle example panel" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await checkResizedGeometry();

  await navigation.locator('a[href="/docs/getting-started"]').click();
  await resize.focus();
  await expect(resize).toHaveAttribute("aria-valuenow", "360");
});
