import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("export helper example renders CSV and JSON output", async ({ page }) => {
  await page.goto("/examples/export");

  await expect(page.locator("h1", { hasText: "내보내기 헬퍼" })).toBeVisible();
  await expect(page.getByTestId("export-viewport").locator("tbody tr[data-comins-row-data-index]")).toHaveCount(30);
  await expect(page.getByTestId("export-output")).toContainText("name,age,role");
  await expect(page.getByTestId("export-output")).toContainText("Data 1,31,Owner");

  await page.locator('[data-feature-option="export"]').getByRole("button", { exact: true, name: "JSON" }).click();
  await expect(page.getByTestId("export-output")).toContainText('"name": "Data 1"');
  await expect(page.getByTestId("export-output")).toContainText('"age": 31');
});

test("CSV file import replaces rows atomically and downloads round-trip data", async ({ page }) => {
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="csv-files"]');
  const input = sample.getByLabel("CSV 파일 가져오기");
  const csv = 'id,name,score\r\n001,"한글, 이름",42\r\n002,"Quote ""two""",0';
  await input.setInputFiles({ name: "rows.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(sample.getByRole("status")).toContainText("2");
  await expect(sample.locator("tbody tr[data-comins-row-data-index]")).toHaveCount(2);
  await expect(sample.getByTestId("csv-file-output")).toHaveText('id,name,score\n001,"한글, 이름",42\n002,"Quote ""two""",0');
  const downloadEvent = page.waitForEvent("download");
  await sample.getByRole("button", { name: "CSV 다운로드", exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("comins-rows.csv");
  const saved = await download.path();
  expect(await readFile(saved!, "utf8")).toBe('id,name,score\n001,"한글, 이름",42\n002,"Quote ""two""",0');
  await sample.getByRole("button", { name: "예제 초기화" }).click();
  await expect(sample.getByRole("status")).toContainText("1000");
  await input.setInputFiles(saved!);
  await expect(sample.getByTestId("csv-file-output")).toContainText('001,"한글, 이름",42');
});

test("leaving the CSV fallback aborts its pending read before the old sample can parse it", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "Worker", { value: undefined, configurable: true });
    const fileName = "pending-route.csv";
    const marker = "retired-csv-marker";
    const arrayBuffer = File.prototype.arrayBuffer;
    const read = FileReader.prototype.readAsArrayBuffer;
    const abort = FileReader.prototype.abort;
    const decode = TextDecoder.prototype.decode;
    const probe = { started: false, aborted: false, detached: false, decoded: 0, finish: () => {} };
    Object.assign(window, { csvReadProbe: probe });
    File.prototype.arrayBuffer = function () {
      if (this.name !== fileName) return arrayBuffer.call(this);
      probe.started = true;
      return new Promise((resolve, reject) => {
        probe.finish = () => { void arrayBuffer.call(this).then(resolve, reject); };
      });
    };
    let pending: FileReader | undefined;
    const nativeReadyState = Object.getOwnPropertyDescriptor(FileReader.prototype, "readyState")!.get!;
    Object.defineProperty(FileReader.prototype, "readyState", {
      configurable: true,
      get(this: FileReader) {
        return this === pending ? FileReader.LOADING : nativeReadyState.call(this);
      },
    });
    FileReader.prototype.readAsArrayBuffer = function (file: Blob) {
      if (!(file instanceof File) || file.name !== fileName) return read.call(this, file);
      pending = this;
      probe.started = true;
      probe.finish = () => read.call(this, file);
    };
    FileReader.prototype.abort = function () {
      if (this === pending) {
        probe.aborted = true;
        probe.detached = this.onload === null && this.onerror === null;
        probe.finish = () => {};
        pending = undefined;
      }
      return abort.call(this);
    };
    TextDecoder.prototype.decode = function (...args) {
      const value = decode.apply(this, args);
      if (value.includes(marker)) probe.decoded++;
      return value;
    };
  });
  const probe = () => page.evaluate(() => {
    const { started, aborted, detached, decoded } = (window as unknown as {
      csvReadProbe: { started: boolean; aborted: boolean; detached: boolean; decoded: number };
    }).csvReadProbe;
    return { started, aborted, detached, decoded };
  });
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="csv-files"]');
  await sample.getByLabel("CSV 파일 가져오기").setInputFiles({
    name: "pending-route.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("id,name,score\n001,retired-csv-marker,42"),
  });
  await expect.poll(async () => (await probe()).started).toBe(true);
  await page.locator('[data-docs-path="/api/props"]').click();
  await expect(sample).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { csvReadProbe: { finish: () => void } }).csvReadProbe.finish());
  await expect.poll(probe).toEqual({ started: true, aborted: true, detached: true, decoded: 0 });
});

test("leaving during a CSV Worker read terminates it before parsing or replying", async ({ page }) => {
  const channel = "comins-csv-worker-read-test";
  await page.addInitScript((name) => {
    const NativeWorker = window.Worker;
    const probe = { startedRead: false, parsed: false, terminated: 0, messages: 0 };
    const bridge = new BroadcastChannel(name);
    bridge.onmessage = ({ data }) => {
      if (data === "read") probe.startedRead = true;
      if (data === "decode") probe.parsed = true;
    };
    Object.assign(window, { csvReadBoundary: probe, releaseCsvRead: () => bridge.postMessage("release") });
    window.Worker = class MonitoredWorker extends NativeWorker {
      private readonly isCsvWorker: boolean;

      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.isCsvWorker = String(url).includes("csv-file.worker");
        if (this.isCsvWorker) this.addEventListener("message", () => probe.messages++);
      }

      terminate() {
        if (this.isCsvWorker) probe.terminated++;
        super.terminate();
      }
    };
  }, channel);
  await page.route(/\/csv-file\.worker(?:-[^/?]+)?\.(?:js|ts)(?:\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    await route.fulfill({
      response,
      body: `
        const csvReadBridge = new BroadcastChannel(${JSON.stringify(channel)});
        const readCsvTestBuffer = File.prototype.arrayBuffer;
        const decodeCsvTestText = TextDecoder.prototype.decode;
        File.prototype.arrayBuffer = function(){
          csvReadBridge.postMessage("read");
          return new Promise((resolve, reject) => {
            csvReadBridge.onmessage = ({data}) => {
              if (data === "release") readCsvTestBuffer.call(this).then(resolve, reject);
            };
          });
        };
        TextDecoder.prototype.decode = function(){
          csvReadBridge.postMessage("decode");
          return Reflect.apply(decodeCsvTestText, this, arguments);
        };
        ${source}
      `,
    });
  });

  const probe = () => page.evaluate(() => (window as unknown as {
    csvReadBoundary: { startedRead: boolean; parsed: boolean; terminated: number; messages: number };
  }).csvReadBoundary);
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="csv-files"]');
  await sample.getByLabel("CSV 파일 가져오기").setInputFiles({
    name: "pending-worker.csv", mimeType: "text/csv", buffer: Buffer.from("id,name,score\n001,retired worker row,42"),
  });
  await expect.poll(async () => (await probe()).startedRead).toBe(true);
  await page.locator('[data-docs-path="/api/props"]').click();
  await expect(sample).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { releaseCsvRead: () => void }).releaseCsvRead());
  await page.locator('[data-docs-path="/examples/export"]').click();
  await expect(sample.getByText("Row 1", { exact: true })).toBeVisible();
  await expect(sample.getByText("retired worker row", { exact: true })).toHaveCount(0);
  expect(await probe()).toEqual({ startedRead: true, parsed: false, terminated: 1, messages: 0 });
});

test("route exit releases the completed CSV download timer and URL", async ({ page }) => {
  await page.addInitScript(() => {
    const create = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    const schedule = window.setTimeout.bind(window);
    const cancel = window.clearTimeout.bind(window);
    const probe = { url: "", timer: 0, cancelled: false, revoked: 0 };
    Object.assign(window, { csvDownloadProbe: probe });
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      if (blob instanceof Blob && blob.type.startsWith("text/csv")) probe.url = url;
      return url;
    };
    URL.revokeObjectURL = (url) => {
      if (url === probe.url) probe.revoked++;
      revoke(url);
    };
    window.setTimeout = (handler, delay, ...args) => {
      if (!probe.url || probe.timer || delay !== 1000) return schedule(handler, delay, ...args);
      probe.timer = schedule(handler, 30_000, ...args);
      return probe.timer;
    };
    window.clearTimeout = (id) => {
      if (id === probe.timer && probe.timer > 0) probe.cancelled = true;
      cancel(id);
    };
  });
  const readProbe = () => page.evaluate(() => (window as unknown as {
    csvDownloadProbe: { timer: number; cancelled: boolean; revoked: number };
  }).csvDownloadProbe);

  await page.goto("/examples/export");
  const origin = await page.evaluate(() => performance.timeOrigin);
  const event = page.waitForEvent("download");
  await page.locator('[data-feature-option="csv-files"]').getByRole("button", { name: "CSV 다운로드", exact: true }).click();
  const download = await event;
  expect((await readProbe()).timer).toBeGreaterThan(0);

  await page.locator('.docs-sidebar a[data-docs-path="/api/props"]').click();
  await expect(page).toHaveURL(/\/api\/props$/u);
  await expect(page.locator('[data-feature-option="csv-files"]')).toHaveCount(0);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
  expect(await readProbe()).toMatchObject({ cancelled: true, revoked: 1 });
  expect(download.suggestedFilename()).toBe("comins-rows.csv");
  expect(await download.failure()).toBeNull();
});

test("invalid CSV files preserve existing data and allow retry", async ({ page }) => {
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="csv-files"]');
  const input = sample.getByLabel("CSV 파일 가져오기");
  const output = sample.getByTestId("csv-file-output");
  const initial = await output.textContent();
  for (const csv of [
    'id,name,score\n1,"unfinished,3',
    'wrong,name,score\n1,A,3',
    'id,name,score\n1,A,3\n1,B,4',
    'id,name,score\n1,A,not-a-number',
    'id,name,score\n1,A,',
    'id,name,score',
    'x'.repeat(1_000_001),
  ]) {
    await input.setInputFiles({ name: "invalid.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(sample.getByRole("alert")).toBeVisible();
    await expect(output).toHaveText(initial!);
  }
  await input.setInputFiles({ name: "invalid.csv", mimeType: "text/csv", buffer: Buffer.from('id,name,score\n01,Recovered,3') });
  await expect(sample.getByRole("alert")).toHaveCount(0);
  await expect(output).toContainText("01,Recovered,3");
  await page.getByTestId("playground-locale-toggle").getByRole("button", { name: "EN", exact: true }).click();
  await expect(sample.getByLabel("Import CSV file")).toBeVisible();
  await expect(sample.getByRole("button", { name: "Download CSV", exact: true })).toBeVisible();
});

test("CSV file download escapes spreadsheet formula prefixes in imported text", async ({ page }) => {
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="csv-files"]');
  await sample.getByLabel("CSV 파일 가져오기").setInputFiles({
    name: "formula.csv", mimeType: "text/csv", buffer: Buffer.from('id,name,score\n=1+1,  @SUM(1),-2\n002,"\t=2+2",3'),
  });
  await expect(sample.getByRole("status")).toContainText("2");
  const downloadEvent = page.waitForEvent("download");
  await sample.getByRole("button", { name: "CSV 다운로드", exact: true }).click();
  const saved = await (await downloadEvent).path();
  expect(await readFile(saved!, "utf8")).toBe("id,name,score\n'=1+1,'  @SUM(1),-2\n002,'\t=2+2,3");
});

test("CSV file import makes rows beyond the twentieth accessible", async ({ page }) => {
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="csv-files"]');
  const csv = ['id,name,score', ...Array.from({ length: 21 }, (_, index) => `${index + 1},Row ${index + 1},42`)].join('\n');
  await sample.getByLabel("CSV 파일 가져오기").setInputFiles({ name: "many.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(sample.getByRole("status")).toContainText("21");
  await sample.getByTestId("csv-file-preview").evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event("scroll", { bubbles: true })); });
  await expect(sample.locator('tbody tr[data-comins-row-data-index="20"]')).toContainText("Row 21");
});

test("structured Tree export includes collapsed descendants and downloads prefixed metadata", async ({ page }) => {
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="structured-export"]');
  const output = sample.getByTestId("structured-export-output");
  const expected = "Name,Score,__rowId,__parentId,__depth\nDocuments,0,folder,,0\nGuide,42,guide,folder,1\nLogo,90,logo,folder,1";
  await expect(output).toHaveText(expected);
  const viewport = sample.getByTestId("structured-tree-viewport");
  await expect(viewport.locator("tbody tr[data-comins-row-data-index]")).toHaveCount(3);
  await viewport.getByTestId("tree-expander-folder").click();
  await expect(viewport.locator("tbody tr[data-comins-row-data-index]")).toHaveCount(1);
  await expect(output).toHaveText(expected);
  const downloadEvent = page.waitForEvent("download");
  await sample.getByRole("link", { name: "CSV 다운로드", exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("comins-tree.csv");
  expect(await readFile((await download.path())!, "utf8")).toBe(expected);
});

test("structured Group export preserves explicit order and exports CSV while previewing JSON", async ({ page }) => {
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="structured-export"]');
  await sample.getByRole("button", { name: "Group", exact: true }).click();
  const expected = "Name,Score,__rowId,__groupId\nGuide,42,guide,docs\nNotes,75,notes,docs\nLogo,90,logo,media";
  await expect(sample.getByTestId("structured-export-output")).toHaveText(expected);
  await expect(sample.getByTestId("structured-group-viewport").locator("tbody tr[data-comins-row-data-index]")).toHaveCount(3);
  await sample.getByTestId("structured-group-viewport").getByTestId("group-toggle-docs").click();
  await expect(sample.getByTestId("structured-group-viewport").locator("tbody tr[data-comins-row-data-index]")).toHaveCount(1);
  await expect(sample.getByTestId("structured-export-output")).toHaveText(expected);
  await sample.getByRole("button", { name: "JSON", exact: true }).click();
  const json = JSON.parse((await sample.getByTestId("structured-export-output").textContent())!);
  expect(json).toEqual([
    { Name: "Guide", Score: 42, __rowId: "guide", __groupId: "docs" },
    { Name: "Notes", Score: 75, __rowId: "notes", __groupId: "docs" },
    { Name: "Logo", Score: 90, __rowId: "logo", __groupId: "media" },
  ]);
  const downloadEvent = page.waitForEvent("download");
  await sample.getByRole("link", { name: "CSV 다운로드", exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("comins-group.csv");
  expect(await readFile((await download.path())!, "utf8")).toBe(expected);
  await sample.getByRole("button", { name: "Tree", exact: true }).click();
  await expect(sample.getByTestId("structured-export-output")).toContainText('"__parentId": null');
  await expect(sample.getByTestId("structured-export-output")).not.toContainText('"__groupId"');
});

test("structured export localizes controls and keeps previews within the card on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/examples/export");
  const sample = page.locator('[data-feature-option="structured-export"]');
  await expect(sample.getByTestId("feature-option-heading")).toHaveText("Tree·Group 내보내기");
  await sample.getByRole("button", { name: "Group", exact: true }).click();
  const before = await sample.getByTestId("structured-export-output").textContent();
  await page.getByTestId("playground-locale-toggle").getByRole("button", { name: "EN", exact: true }).click();
  await expect(sample.getByTestId("feature-option-heading")).toHaveText("Tree and Group export");
  await expect(sample.getByRole("link", { name: "Download CSV", exact: true })).toBeVisible();
  await expect(sample.getByRole("button", { name: "Group", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sample.getByTestId("structured-export-output")).toHaveText(before!);
  const layout = await sample.evaluate(element => ({ client: element.clientWidth, scroll: element.scrollWidth }));
  expect(layout.scroll).toBeLessThanOrEqual(layout.client + 1);
});

for (const locale of ["ko", "en"] as const) {
  test(`file controls stay readable and within the card on narrow screens (${locale})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/examples/export");
    if (locale === "en") await page.getByTestId("playground-locale-toggle").getByRole("button", { name: "EN", exact: true }).click();
    for (const format of ["csv", "xlsx"] as const) {
      const sample = page.locator(`[data-feature-option="${format}-files"]`);
      const download = sample.getByRole("button", { name: locale === "ko" ? `${format.toUpperCase()} 다운로드` : `Download ${format.toUpperCase()}`, exact: true });
      // A glyph is decorative; the accessible label still identifies the file.
      await expect(download.locator('svg[aria-hidden="true"]')).toHaveCount(1);
      const bounds = await sample.locator('button, select, input[type="file"]').evaluateAll(elements => elements.map(el => {
        const card = el.closest('[data-feature-option]')!.getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        const label = el.querySelector('span') ?? el;
        const range = document.createRange(); range.selectNodeContents(label);
        return { left: rect.left >= card.left, right: rect.right <= card.right + 1, labelHeight: range.getBoundingClientRect().height };
      }));
      expect(bounds.every(item => item.left && item.right)).toBe(true);
      expect(bounds.filter(item => item.labelHeight > 0).every(item => item.labelHeight <= 24)).toBe(true);
    }
  });
}
