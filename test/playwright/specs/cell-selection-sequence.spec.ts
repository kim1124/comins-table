import { expect, test, type Locator, type Page } from "@playwright/test";
import { buildProductionConsumer } from "../helpers/build-production-consumer";

type Consumer = { show(ids: string): void; read(): { cells: string[]; clicked: string[]; range: string | null } };
let consumerBundle: string;
let errors: string[];
test.beforeAll(async () => {
  consumerBundle = await buildProductionConsumer("test/playwright/fixtures/cell-selection-consumer.tsx");
});
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("http://selection-consumer.test/**", route => route.fulfill({
    contentType: route.request().url().endsWith("consumer.js") ? "text/javascript" : "text/html",
    body: route.request().url().endsWith("consumer.js") ? consumerBundle : "<!doctype html><html><body></body></html>",
  }));
  await page.goto("http://selection-consumer.test/");
  await page.evaluate(async url => { Object.assign(window, { consumer: await import(/* @vite-ignore */ url) }); }, "/consumer.js");
  await show(page, "abcd");
  await expect(cell(page, "a")).toBeVisible();
});
test.afterEach(() => { expect(errors).toEqual([]); });

const cell = (page: Page, id: string, column = "name") => page.getByTestId(`cell-${id}-${column}`);
const show = (page: Page, ids: string) => page.evaluate(ids => { (window as unknown as { consumer: Consumer }).consumer.show(ids); }, ids);
const read = (page: Page) => page.evaluate(() => (window as unknown as { consumer: Consumer }).consumer.read());
async function drag(page: Page, from: Locator, to: Locator) {
  const start = (await from.boundingBox())!, end = (await to.boundingBox())!;
  await page.mouse.move(start.x + 10, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + 10, end.y + end.height / 2, { steps: 5 });
  await page.mouse.up();
}

test("Shift+click extends the selection right after a cell range drag", async ({ page }) => {
  await drag(page, cell(page, "a"), cell(page, "b"));
  expect(await read(page)).toMatchObject({ range: "a-b", clicked: [] });
  await cell(page, "d").click({ modifiers: ["Shift"] });
  expect((await read(page)).range).toMatch(/-d$/);
});

for (const how of ["mouse", "keyboard"] as const) {
  test(`a button in a cell reports its first ${how} click after a cell range drag`, async ({ page }) => {
    await drag(page, cell(page, "a"), cell(page, "b"));
    await read(page);
    const button = cell(page, "c", "open").getByRole("button");
    if (how === "mouse") await button.click();
    else { await button.focus(); await page.keyboard.press("Enter"); }
    expect((await read(page)).clicked).toEqual(["c.open"]);
  });
}

test("Shift+click selects the clicked cell after the first cell's row is removed", async ({ page }) => {
  await cell(page, "a").click();
  await show(page, "wxyz");
  await expect(cell(page, "w")).toBeVisible();
  await cell(page, "x").click({ modifiers: ["Shift"] });
  expect((await read(page)).cells).toEqual(["x.name"]);
  await cell(page, "z").click({ modifiers: ["Shift"] });
  expect(await read(page)).toMatchObject({ cells: ["x.name", "y.name", "z.name"], range: "x-z" });
});
