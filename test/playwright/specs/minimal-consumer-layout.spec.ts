import { expect, test, type Page } from "@playwright/test";
import { startMinimalConsumer } from "../helpers/minimal-consumer";

let consumer: Awaited<ReturnType<typeof startMinimalConsumer>>;
test.beforeAll(async () => { consumer = await startMinimalConsumer(); });
test.afterAll(async () => { await consumer?.close(); });

async function geometry(page: Page) {
  return page.evaluate(() => ({
    viewport: document.querySelector(".comins-table__body-viewport")!.getBoundingClientRect().height,
    rows: [...document.querySelectorAll("tr[data-comins-row-data-index]")].map(row => row.getBoundingClientRect().height),
    filler: document.querySelector("[data-testid=table-empty-filler]")?.getBoundingClientRect().height ?? 0,
  }));
}

async function settledGeometry(page: Page) {
  let previous: Awaited<ReturnType<typeof geometry>> | undefined;
  let stable = 0;
  await expect.poll(async () => {
    const current = await geometry(page);
    stable = previous && Math.abs(current.viewport - previous.viewport) <= 1
      && current.rows.length === previous.rows.length ? stable + 1 : 0;
    previous = current;
    return stable;
  }).toBeGreaterThanOrEqual(3);
  return previous!;
}

for (const media of ["screen", "print"] as const) {
  test(`standalone fixed rows keep36px and a stable intrinsic viewport in ${media}`, async ({ page }) => {
    await page.emulateMedia({ media });
    await page.goto(consumer.url);
    await expect(page.locator("tr[data-comins-row-data-index]")).toHaveCount(30);
    const first = await settledGeometry(page);
    expect(first.rows.every(height => Math.abs(height - 36) <= 1)).toBe(true);
    const last = await settledGeometry(page);
    expect(Math.abs(last.viewport - first.viewport)).toBeLessThanOrEqual(1);
    expect(last.filler).toBe(0);
    const unrelated = await page.evaluate(() => {
      const td = document.createElement("td"); document.body.append(td);
      const sizing = getComputedStyle(td).boxSizing; td.remove(); return sizing;
    });
    expect(unrelated).toBe("content-box");
  });
}

for (const query of ["?automatic=1", "?virtualized=1", "?short=1&fixed=1"]) {
  test(`standalone viewport settles with ${query}`, async ({ page }) => {
    await page.goto(consumer.url + query);
    await expect(page.locator("tr[data-comins-row-data-index]").first()).toBeVisible();
    const first = await settledGeometry(page);
    const last = await settledGeometry(page);
    expect(Math.abs(last.viewport - first.viewport)).toBeLessThanOrEqual(1);
    expect(last.rows.every(height => height >= 35)).toBe(true);
    if (query.includes("virtualized")) expect(last.rows.every(height => Math.abs(height - 36) <= 1)).toBe(true);
    if (query.includes("automatic")) expect(last.rows[0]).toBeGreaterThan(72);
    if (query.includes("short")) {
      expect(last.rows).toHaveLength(3);
      expect(last.rows.every(height => Math.abs(height - 36) <= 1)).toBe(true);
      expect(last.filler).toBeGreaterThan(0);
      const filler = await page.locator("[data-testid=table-empty-filler]").evaluate(element => ({
        actual: element.getBoundingClientRect().height,
        declared: parseFloat((element as HTMLElement).style.height),
        padding: getComputedStyle(element).paddingTop,
      }));
      expect(filler.padding).toBe("0px");
      expect(Math.abs(filler.actual - filler.declared)).toBeLessThanOrEqual(1);
    }
    await page.evaluate(() => (window as unknown as { minimalTable: { unmount(): void } }).minimalTable.unmount());
    await expect(page.locator(".comins-table")).toHaveCount(0);
  });
}

async function bodyFrames(page: Page) {
  return page.evaluate(async () => {
    const viewport = document.querySelector<HTMLElement>(".comins-table__body-viewport")!;
    const body = viewport.querySelector("tbody")!;
    const rows = [...body.querySelectorAll("tr[data-comins-row-data-index]")];
    const frames: {
      viewport: number; client: number; scroll: number; rows: number[]; sameRows: boolean;
      remaining: number; fillerHeight: number; fillerOffset: number | null;
    }[] = [];
    for (let index = 0; index < 45; index++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const current = [...body.querySelectorAll("tr[data-comins-row-data-index]")];
      const viewportRect = viewport.getBoundingClientRect();
      const lastRow = current.at(-1)!.getBoundingClientRect();
      const filler = viewport.querySelector(".comins-table-empty-filler")?.getBoundingClientRect();
      frames.push({
        viewport: viewportRect.height,
        client: viewport.clientHeight,
        scroll: viewport.scrollHeight,
        rows: current.map(row => row.getBoundingClientRect().height),
        sameRows: current.length === rows.length && current.every((row, position) => row === rows[position]),
        remaining: Math.max(0, viewportRect.bottom - lastRow.bottom),
        fillerHeight: filler?.height ?? 0,
        fillerOffset: filler ? filler.top - lastRow.bottom : null,
      });
    }
    return frames;
  });
}

async function setTreeDisclosureHeight(page: Page, height: number) {
  const actual = await page.locator(".comins-tree-expander").evaluateAll((buttons, pixels) => {
    for (const button of buttons) (button as HTMLElement).style.height = `${pixels}px`;
    return buttons.map(button => button.getBoundingClientRect().height);
  }, height);
  expect(actual).toHaveLength(4);
  expect(actual.every(value => Math.abs(value - height) <= 0.5)).toBe(true);
}

for (const fixed of [false, true]) {
  test(`collapsed Tree rows fit the ${fixed ? "fixed" : "intrinsic"} viewport at their actual CSS height`, async ({ page, browserName }) => {
    await page.goto(consumer.url + (fixed ? "?tree=1&fixed=1" : "?tree=1"));
    const before = page.locator("tr[data-comins-row-data-index]");
    await expect(before).toHaveCount(4);
    const disclosure = page.getByTestId("tree-expander-parent-0");
    await disclosure.focus();
    const initial = await bodyFrames(page);
    const last = initial.at(-1)!;
    expect(Math.max(...initial.slice(-15).map(frame => frame.viewport)) - Math.min(...initial.slice(-15).map(frame => frame.viewport))).toBeLessThanOrEqual(1);
    expect(last.rows.every(height => height >= 35)).toBe(true);

    const verify = (
      frames: typeof initial,
      layout: "intrinsic" | "fit" | "overflow" | "measured",
      minimumRowHeight: number,
    ) => {
      for (const frame of frames.slice(-15)) {
        const dataHeight = frame.rows.reduce((sum, height) => sum + height, 0);
        const remaining = frame.viewport - dataHeight;
        expect(frame.sameRows).toBe(true);
        expect(frame.rows.every(height => height >= minimumRowHeight)).toBe(true);
        expect(Math.abs(frame.scroll - Math.max(frame.client, dataHeight))).toBeLessThanOrEqual(1);
        if (layout === "intrinsic") {
          expect(Math.abs(remaining)).toBeLessThanOrEqual(1);
          expect(frame.fillerHeight).toBeLessThanOrEqual(1);
          continue;
        }

        expect(Math.abs(frame.viewport - last.viewport)).toBeLessThanOrEqual(1);
        if (layout === "fit") expect(remaining).toBeGreaterThan(1);
        if (layout === "overflow") expect(remaining).toBeLessThan(-1);
        if (remaining > 1) {
          expect(Math.abs(frame.fillerHeight - remaining)).toBeLessThanOrEqual(1);
          expect(Math.abs(frame.fillerOffset ?? Infinity)).toBeLessThanOrEqual(1);
        } else {
          expect(frame.fillerHeight).toBeLessThanOrEqual(1);
        }
      }
    };
    verify(initial, fixed ? "fit" : "intrinsic", 35);

    await setTreeDisclosureHeight(page, 51.5);
    const resized = await bodyFrames(page);
    const resizedLast = resized.at(-1)!;
    const tallLayout = browserName === "chromium" ? "overflow" : "measured";
    verify(resized, fixed ? tallLayout : "intrinsic", 51);
    if (fixed) {
      const table = page.locator(".comins-table");
      const viewport = page.locator(".comins-table__body-viewport");
      const setTableHeight = (height: string) => table.evaluate((element, value) => { element.style.height = value; }, height);
      const verifyScrollEnd = async () => {
        const lastRowAtEnd = await viewport.evaluate(element => {
          element.scrollTop = element.scrollHeight;
          const lastRow = [...element.querySelectorAll("tr[data-comins-row-data-index]")].at(-1)!;
          return lastRow.getBoundingClientRect().bottom - element.getBoundingClientRect().bottom;
        });
        expect(Math.abs(lastRowAtEnd)).toBeLessThanOrEqual(1);
      };
      if (resizedLast.scroll > resizedLast.client + 1) await verifyScrollEnd();

      await setTableHeight("");
      verify(await bodyFrames(page), "intrinsic", 51);
      await setTableHeight("280px");
      verify(await bodyFrames(page), tallLayout, 51);

      await setTreeDisclosureHeight(page, 80);
      verify(await bodyFrames(page), "overflow", 80);
      await verifyScrollEnd();

      await setTreeDisclosureHeight(page, 51.5);
      verify(await bodyFrames(page), tallLayout, 51);
      await setTreeDisclosureHeight(page, 42);
      verify(await bodyFrames(page), "fit", 42);
      expect(await viewport.evaluate(element => element.scrollTop)).toBe(0);
      await setTableHeight("");
      verify(await bodyFrames(page), "intrinsic", 42);
    }
    await expect(disclosure).toBeFocused();
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  });
}

for (const fixed of [false, true]) {
  test(`tall consumer buttons fit the ${fixed ? "fixed" : "intrinsic"} nonvirtual viewport`, async ({ page }) => {
    await page.goto(consumer.url + (fixed ? "?tall-cell=1&fixed=1" : "?tall-cell=1"));
    await expect(page.locator("tr[data-comins-row-data-index]")).toHaveCount(4);
    const buttons = page.getByRole("button", { name: "Cell action" });
    await expect(buttons).toHaveCount(4);
    await buttons.first().focus();
    const frames = await bodyFrames(page);
    const tail = frames.slice(-15);
    const viewportHeights = tail.map(frame => frame.viewport);
    expect(Math.max(...viewportHeights) - Math.min(...viewportHeights)).toBeLessThanOrEqual(1);
    for (const frame of tail) {
      const dataHeight = frame.rows.reduce((sum, height) => sum + height, 0);
      expect(frame.sameRows).toBe(true);
      expect(frame.rows.every(height => height >= 42)).toBe(true);
      expect(frame.scroll - frame.client).toBeLessThanOrEqual(1);
      if (fixed) expect(frame.viewport - dataHeight).toBeGreaterThan(0);
      else expect(Math.abs(frame.viewport - dataHeight)).toBeLessThanOrEqual(1);
    }
    if (fixed) {
      await page.locator(".comins-table").evaluate((element: HTMLElement) => element.style.removeProperty("height"));
      const intrinsic = (await bodyFrames(page)).at(-1)!;
      expect(Math.abs(intrinsic.viewport - intrinsic.rows.reduce((total, height) => total + height, 0)))
        .toBeLessThanOrEqual(1);
      expect(intrinsic.rows).toHaveLength(4);
      for (const [index, height] of intrinsic.rows.entries()) {
        expect(Math.abs(height - tail.at(-1)!.rows[index]!)).toBeLessThanOrEqual(1);
      }
    }
    await expect(buttons.first()).toBeFocused();
  });
}

test("a short Tree keeps horizontal alignment and remaining height in screen and print", async ({ page }) => {
  await page.goto(consumer.url + "?tree=1&fixed=1&horizontal=1");
  const scrollbar = page.getByTestId("table-horizontal-scrollbar");
  await expect(scrollbar).toBeVisible();
  const width = await scrollbar.evaluate(element => element.getBoundingClientRect().width);
  await page.locator(".comins-table").evaluate((element: HTMLElement) => { element.style.width = "220px"; });
  await expect.poll(() => scrollbar.evaluate(element => element.getBoundingClientRect().width)).toBeLessThan(width);
  await scrollbar.evaluate((element: HTMLElement) => { element.scrollLeft = 75; });
  await expect.poll(() => page.locator(".comins-table__body-viewport")
    .evaluate((element: HTMLElement) => element.scrollLeft)).toBe(75);
  await expect.poll(() => page.locator(".comins-table__header")
    .evaluate((element: HTMLElement) => element.scrollLeft)).toBe(75);
  let current = (await bodyFrames(page)).at(-1)!;
  expect(current.scroll - current.client).toBeLessThanOrEqual(1);
  expect(current.fillerHeight).toBeGreaterThan(0);
  expect(Math.abs(current.fillerHeight - current.remaining)).toBeLessThanOrEqual(1);

  await page.emulateMedia({ media: "print" });
  current = (await bodyFrames(page)).at(-1)!;
  expect(current.sameRows).toBe(true);
  expect(current.rows.every(height => Math.abs(height - 36) <= 1)).toBe(true);
  expect(current.scroll - current.client).toBeLessThanOrEqual(1);
  expect(current.fillerHeight).toBeGreaterThan(0);
  expect(Math.abs(current.fillerHeight - current.remaining)).toBeLessThanOrEqual(1);
});
