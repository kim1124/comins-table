import { readFile } from "node:fs/promises";
import { BlobReader, TextWriter, ZipReader } from "@zip.js/zip.js";
import { expect, test } from "@playwright/test";
// @ts-expect-error Owned OOXML fixture writer.
import { fixture } from "../../fixtures/xlsx/build-fixtures.mjs";
const sampleSelector = '[data-feature-option="xlsx-files"]';
test("XLSX worker download/import preserves typed data and retries same file", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto("/examples/export"); const sample = page.locator(sampleSelector);
  const initial = await sample.getByTestId("xlsx-file-model").textContent();
  const downloadEvent = page.waitForEvent("download"); await sample.getByRole("button", { name: "XLSX 다운로드", exact: true }).click();
  const download = await downloadEvent; expect(download.suggestedFilename()).toBe("comins-rows.xlsx"); const path = await download.path();
  const input = sample.getByLabel("XLSX 파일 가져오기");
  for (let i = 0; i < 2; i++) { await input.setInputFiles(path!); await expect(sample.getByRole("status")).toContainText("가져오기 완료"); await expect(sample.getByTestId("xlsx-file-model")).toHaveText(initial!); }
  expect(errors).toEqual([]);
});
test("XLSX caches and visible sheet selection apply only validated rows", async ({ page }) => {
  await page.goto("/examples/export"); const sample = page.locator(sampleSelector);
  const cells = '<row r="1"><c r="A1" t="str"><v>id</v></c><c r="B1" t="str"><v>name</v></c><c r="C1" t="str"><v>score</v></c><c r="D1" t="str"><v>active</v></c><c r="E1" t="str"><v>date</v></c></row><row r="2"><c r="A2" t="str"><v>0001</v></c><c r="B2" t="str"><v>Formula</v></c><c r="C2"><f>1-1</f><v>0</v></c><c r="D2" t="b"><f>FALSE()</f><v>0</v></c><c r="E2" t="str"><v>2026-10-12</v></c></row>';
  const bytes = await fixture({ cells, dimension: "A1:E2", sheets: [{ name: "First", state: "visible" }, { name: "Second", state: "visible" }] });
  const input = sample.getByLabel("XLSX 파일 가져오기");
  const upload = { name: "formula.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(bytes) };
  const sheetPicker = sample.getByLabel("가져올 시트");
  await input.setInputFiles(upload);
  await expect(sheetPicker).toBeVisible();
  await sample.getByRole("button", { name: "예제 초기화", exact: true }).click();
  await expect(sheetPicker).toHaveCount(0);
  await expect(sample.getByRole("status")).toHaveText("1000 행");
  await input.setInputFiles(upload);
  await expect(sheetPicker).toBeVisible();
  await sheetPicker.selectOption("Second");
  await sample.getByRole("button", { name: "선택 시트 가져오기" }).click();
  await expect(sample.getByRole("status")).toContainText("가져오기 완료"); await expect(sample.getByTestId("cell-0001-score")).toHaveText("0");
  await expect(sample.getByTestId("cell-0001-active")).toHaveText("false");
  const current = await sample.getByTestId("xlsx-file-model").textContent();
  for (const options of [{ cells: cells.replace('<v>0</v>', ''), dimension: "A1:E2" }, { cells, dimension: "A1:E2", merge: '<mergeCells><mergeCell ref="A1:B1"/></mergeCells>' }, { cells: "", dimension: "A1" }]) {
    await sample.getByLabel("XLSX 파일 가져오기").setInputFiles({ name: "invalid.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from(await fixture(options)) });
    await expect(sample.getByRole("alert")).toBeVisible(); await expect(sample.getByTestId("xlsx-file-model")).toHaveText(current!);
  }
});
test("XLSX cancellation preserves prior rows", async ({ page }) => {
  await page.goto("/examples/export"); const sample = page.locator(sampleSelector); const current = await sample.getByTestId("xlsx-file-model").textContent();
  const cells = '<row r="1"><c r="A1" t="str"><v>id</v></c></row>';
  await sample.getByLabel("XLSX 파일 가져오기").setInputFiles({ name: "cancel.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from(await fixture({ cells })) });
  await sample.getByRole("button", { name: "취소", exact: true }).click(); await expect(sample.getByTestId("xlsx-file-model")).toHaveText(current!);
  await expect(sample.getByRole("status")).toContainText("취소");
});
// Delay delivery from real Workers so cancellation races are observed deterministically.
async function observeWorkers(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const Native = window.Worker;
    const setter = Object.getOwnPropertyDescriptor(Native.prototype, "onmessage")!.set!;
    const stats = { active: 0, started: 0, queued: 0, delivered: 0 };
    (window as unknown as { xlsxWorkers: typeof stats }).xlsxWorkers = stats;
    window.Worker = class extends Native {
      closed = false;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options); stats.active++; stats.started++;
        Object.defineProperty(this,"onmessage", { set(callback: (event: MessageEvent) => void) {
          setter.call(this, (event: MessageEvent) => { stats.queued++; setTimeout(() => { stats.delivered++; callback.call(this,event); }, 500); });
        } });
      }
      terminate() { if (!this.closed) { this.closed = true; stats.active--; } super.terminate(); }
    };
  });
}
function typedFixture(name: string, id: string) {
  return fixture({ dimension: "A1:E2", cells: '<row r="1">'+['id','name','score','active','date'].map((v,i)=>`<c r="${String.fromCharCode(65+i)}1" t="str"><v>${v}</v></c>`).join('')+`</row><row r="2"><c r="A2" t="str"><v>${id}</v></c><c r="B2" t="str"><v>${name}</v></c><c r="C2"><v>0</v></c><c r="D2" t="b"><v>0</v></c><c r="E2" t="str"><v>2026-10-12</v></c></row>` });
}
test("imports a single visible sheet using one Worker", async ({ page }) => {
  await observeWorkers(page);
  await page.goto("/examples/export");
  const sample = page.locator(sampleSelector);
  const buffer = Buffer.from(await typedFixture("Single sheet", "0001"));
  await sample.getByLabel("XLSX 파일 가져오기").setInputFiles({
    name: "single.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer,
  });
  await expect(sample.getByRole("status")).toContainText("가져오기 완료");
  await expect(sample.getByTestId("cell-0001-name")).toHaveText("Single sheet");
  const { started, active } = await page.evaluate(
    () => (window as unknown as { xlsxWorkers: { started: number; active: number } }).xlsxWorkers,
  );
  expect({ started, active }).toEqual({ started: 1, active: 0 });
});
test("terminates pending Workers and ignores delayed cancelled and superseded replies", async ({ page }) => {
  await observeWorkers(page); await page.goto("/examples/export"); const sample = page.locator(sampleSelector);
  const initial = await sample.getByTestId("xlsx-file-model").textContent(); const input = sample.getByLabel("XLSX 파일 가져오기");
  await input.setInputFiles({name:"old.xlsx",mimeType:"application/octet-stream",buffer:Buffer.from(await typedFixture("Old","0001"))});
  await page.waitForFunction(()=>(window as any).xlsxWorkers.queued > 0);
  await sample.getByRole("button",{name:"취소",exact:true}).click();
  await page.waitForFunction(()=>(window as any).xlsxWorkers.delivered > 0);
  await expect(sample.getByRole("status")).toContainText("취소"); await expect(sample.getByTestId("xlsx-file-model")).toHaveText(initial!);
  expect(await page.evaluate(()=>(window as any).xlsxWorkers.active)).toBe(0);
  await input.setInputFiles({name:"old.xlsx",mimeType:"application/octet-stream",buffer:Buffer.from(await typedFixture("Old","0001"))});
  await page.waitForFunction(()=>(window as any).xlsxWorkers.queued > 1);
  await input.setInputFiles({name:"new.xlsx",mimeType:"application/octet-stream",buffer:Buffer.from(await typedFixture("Newest","0002"))});
  await expect(sample.getByRole("status")).toContainText("가져오기 완료");
  await expect(sample.getByTestId("cell-0002-name")).toHaveText("Newest");
  await expect(sample.getByTestId("cell-0001-name")).toHaveCount(0);
  expect(await page.evaluate(()=>(window as any).xlsxWorkers.active)).toBe(0);
});
test("client route unmount terminates pending Worker without a late download", async ({ page }) => {
  await observeWorkers(page); await page.goto("/examples/export"); const downloads: string[]=[]; page.on("download",d=>downloads.push(d.suggestedFilename()));
  await page.locator(sampleSelector).getByRole("button",{name:"XLSX 다운로드",exact:true}).click();
  await page.waitForFunction(()=>(window as any).xlsxWorkers.queued > 0);
  await page.evaluate(()=>{ history.pushState({},"","/examples/header"); window.dispatchEvent(new PopStateEvent("popstate")); });
  await expect(page.locator(sampleSelector)).toHaveCount(0);
  await page.waitForFunction(()=>(window as any).xlsxWorkers.delivered > 0);
  expect(await page.evaluate(()=>(window as any).xlsxWorkers.active)).toBe(0); expect(downloads).toEqual([]);
});

test("route exit releases the completed XLSX download timer and URL", async ({ page }) => {
  await page.addInitScript(() => {
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    const setTimeout = window.setTimeout.bind(window);
    const clearTimeout = window.clearTimeout.bind(window);
    const probe = { url: "", timer: 0, revoked: 0, cancelled: false };
    Object.assign(window, { xlsxDownloadProbe: probe });

    URL.createObjectURL = (blob) => {
      const url = createObjectURL(blob);
      if (blob instanceof Blob && blob.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") probe.url = url;
      return url;
    };
    URL.revokeObjectURL = (url) => {
      if (url === probe.url) probe.revoked++;
      revokeObjectURL(url);
    };
    window.setTimeout = (handler, delay, ...args) => {
      if (!probe.url || probe.timer || delay !== 1000) return setTimeout(handler, delay, ...args);
      probe.timer = setTimeout(handler, 30_000, ...args);
      return probe.timer;
    };
    window.clearTimeout = (id) => {
      if (id === probe.timer && probe.timer) probe.cancelled = true;
      clearTimeout(id);
    };
  });
  const readProbe = () => page.evaluate(() => (window as unknown as {
    xlsxDownloadProbe: { timer: number; cancelled: boolean; revoked: number };
  }).xlsxDownloadProbe);

  await page.goto("/examples/export");
  const origin = await page.evaluate(() => performance.timeOrigin);
  const downloadEvent = page.waitForEvent("download");
  await page.locator(sampleSelector).getByRole("button", { name: "XLSX 다운로드", exact: true }).click();
  const download = await downloadEvent;
  expect((await readProbe()).timer).toBeGreaterThan(0);
  expect((await readProbe()).revoked).toBe(0);

  await page.locator('.docs-sidebar a[data-docs-path="/api/props"]').click();
  await expect(page).toHaveURL(/\/api\/props$/u);
  await expect(page.locator(sampleSelector)).toHaveCount(0);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
  expect(await readProbe()).toMatchObject({ cancelled: true, revoked: 1 });
  expect(download.suggestedFilename()).toBe("comins-rows.xlsx");
  expect(await download.failure()).toBeNull();
});
test("XLSX workload reaches all rows with bounded DOM @perf", async ({ page }) => {
  await page.goto("/examples/export"); const sample = page.locator(sampleSelector);
  await sample.getByRole("button", { name: "10000행 예제" }).click();
  await expect(sample.getByRole("status")).toContainText("10000"); const viewport = sample.getByTestId("xlsx-file-preview");
  await viewport.evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event("scroll", { bubbles: true })); });
  await expect(viewport.getByTestId("row-10000")).toBeVisible();
  expect(await viewport.locator("tbody tr[data-comins-row-data-index]").count()).toBeLessThan(80);
  const started = Date.now(); const downloadEvent = page.waitForEvent("download"); await sample.getByRole("button", { name: "XLSX 다운로드", exact: true }).click(); const path = await (await downloadEvent).path(); const exported = Date.now() - started;
  const importing = Date.now(); await sample.getByLabel("XLSX 파일 가져오기").setInputFiles(path!); await expect(sample.getByRole("status")).toContainText("가져오기 완료");
  await expect(sample.getByTestId("xlsx-file-model")).toHaveAttribute("data-total-rows", "10000");
  await viewport.evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event("scroll", { bubbles: true })); });
  await expect(viewport.getByTestId("row-10000")).toBeVisible();
  expect(await viewport.locator("tbody tr[data-comins-row-data-index]").count()).toBeLessThan(80);
  console.log(JSON.stringify({ rows: 10000, displayedRows: 10000, exportMs: exported, importMs: Date.now()-importing }));
});

test("custom Excel styles reach the downloaded workbook without changing values", async ({ page }) => {
  await page.goto("/examples/export"); const sample = page.locator(sampleSelector);
  const initial = await sample.getByTestId("xlsx-file-model").textContent();
  await sample.getByLabel("Excel 스타일").selectOption("custom");
  const event = page.waitForEvent("download"); await sample.getByRole("button", { name: "XLSX 다운로드", exact: true }).click();
  const path = await (await event).path();
  const reader = new ZipReader(new BlobReader(new Blob([await readFile(path!) as Uint8Array<ArrayBuffer>])));
  try {
    const entries = await reader.getEntries(); const style = entries.find(e => e.filename === "xl/styles.xml")!;
    expect(await style.getData!(new TextWriter())).toContain("1D4ED8");
  } finally { await reader.close(); }
  await sample.getByLabel("XLSX 파일 가져오기").setInputFiles(path!);
  await expect(sample.getByRole("status")).toContainText("가져오기 완료");
  await expect(sample.getByTestId("xlsx-file-model")).toHaveText(initial!);
});

test("regression: 10000-row preview does not duplicate the complete model in hidden DOM", async ({ page }) => {
  await page.goto("/examples/export");
  const sample = page.locator(sampleSelector);
  await sample.getByRole("button", { name: "10000행 예제" }).click();
  const model = sample.getByTestId("xlsx-file-model");
  await expect(model).toHaveAttribute("data-total-rows", "10000");
  expect((await model.textContent())?.length ?? 0).toBeLessThan(100);
});
