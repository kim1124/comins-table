import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { chromium, expect, test } from "@playwright/test";
import { createLoadingWorkload } from "../helpers/memory-loading-workload";
import { noOptimizerArgs } from "../helpers/memory-growth";
import { assessLongRunHeap, assessLongRunLatency, type LongRunLatency, type LongRunSample } from "../helpers/memory-long-run";
import { readBrowserBundleEvidence } from "../helpers/memory-runtime";
import { initializePlaygroundLocale } from "../helpers/playground-locale";

type Mode = "heap" | "heap-control" | "latency";
const minute = 60_000, intervalMs = 5_000, warmup = 10;
const runId = new Date().toISOString().replace(/[:.]/gu, "-");
// 짧은 예행에서는 판정이 INVALID가 된다. 정식 시간은 환경 변수로 줄일 수 없다.
const trialMs = process.env.MEMORY_LONG_TRIAL_MS === undefined ? undefined : Number(process.env.MEMORY_LONG_TRIAL_MS);

async function readPower() {
  if (process.platform !== "darwin") return "not collected";
  const run = promisify(execFile);
  return (await Promise.all(["batt", "therm"].map(kind => run("pmset", ["-g", kind])))).map(result => result.stdout.trim()).join("\n");
}

async function runLong(mode: Mode, baseURL: string) {
  const requiredMs = (mode === "latency" ? 60 : 40) * minute;
  const directory = path.resolve("reports/artifacts/memory-long-run", runId, mode);
  await mkdir(directory, { recursive: true });
  const bundles = readBrowserBundleEvidence();
  expect(bundles.mode, "Long runs judge the production build only").toBe("production");
  const browserArgs = mode === "latency" ? [] : noOptimizerArgs;
  const browser = await chromium.launch({ headless: true, args: browserArgs });
  const errors: string[] = [], power: { at: number; state: string }[] = [{ at: 0, state: await readPower() }];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: "en-US", timezoneId: "UTC", deviceScaleFactor: 1, reducedMotion: "no-preference" });
    page.setDefaultTimeout(15_000);
    page.on("pageerror", error => errors.push(error.message));
    await initializePlaygroundLocale(page, "en");
    await page.goto(`${baseURL}/api/props`);
    const origin = await page.evaluate(() => performance.timeOrigin);
    const session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
    const loading = await createLoadingWorkload(page);
    const frame = () => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const route = async (target: string) => {
      await page.locator(`.docs-sidebar a[href="${target}"]`).first().evaluate((anchor: HTMLAnchorElement) => anchor.click());
      await page.waitForURL(baseURL + target);
      if (target === "/api/props") await expect(page.locator("[data-comins-table-instance-id],tr[data-comins-row-data-index]")).toHaveCount(0);
      else await expect(page.locator("[data-comins-table-instance-id]").first()).toBeVisible();
      await frame();
    };
    const leave = () => route("/api/props");
    const scroll = async (virtual: boolean) => {
      await route(virtual ? "/performance/virtualization" : "/docs/getting-started");
      const viewport = page.getByTestId("data-table-viewport");
      if (virtual) await expect(page.getByTestId("virtualization-logical-row-count")).toHaveAttribute("data-row-count", "100000");
      for (const fraction of [1, 0]) {
        await viewport.evaluate((element, value) => {
          const range = element.scrollHeight - element.clientHeight;
          if (range <= 0) throw new Error("Long-run viewport has no scroll range");
          element.scrollTop = range * value;
          element.dispatchEvent(new Event("scroll", { bubbles: true }));
        }, fraction);
        await frame();
        if (virtual && fraction) await expect(viewport.locator('[data-comins-row-data-index="99999"]')).toBeVisible();
      }
    };
    const actions: Record<string, () => Promise<unknown>> = {
      plainScroll: () => scroll(false),
      virtualScroll: () => scroll(true),
      fillAndSort: async () => {
        await route("/examples/fill-handle");
        const table = page.locator(".comins-table").filter({ has: page.getByTestId("clipboard-edit-viewport") });
        await table.getByTestId("cell-0-column1").click();
        await table.getByTestId("cell-2-column1").click({ modifiers: ["Shift"] });
        await table.getByTestId("fill-handle").click();
        await table.getByRole("button", { name: "Fill down", exact: true }).click();
        await expect(table.getByTestId("cell-2-column1")).toContainText("Data 1");
        await table.getByTestId("header-column2").click();
        await expect(table.getByTestId("header-column2")).toHaveAttribute("aria-sort", "ascending");
      },
      // 팝업을 연 채 화면을 떠난다.
      filterPopover: async () => {
        await route("/examples/column-filtering");
        const card = page.locator('[data-feature-option="column-filtering-values"]');
        await card.getByRole("button", { name: "Filter status", exact: true }).click();
        const popup = page.getByRole("dialog", { name: "Filter status", exact: true });
        await popup.getByRole("searchbox").fill("block");
        await popup.getByRole("checkbox", { name: "Blocked", exact: true }).click();
        await expect(card.getByTestId("summary-cell-status")).toHaveText("4");
        await expect(popup).toBeVisible();
        await leave();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      },
      // 자동 높이 상세를 펼친 채 화면을 떠난다.
      rowDetail: async () => {
        await route("/examples/row-expand");
        await page.getByTestId("row-expand-example-auto").getByTestId("row-detail-toggle-auto-1").click();
        await page.getByTestId("auto-detail-grow-auto-1").click();
        await frame();
        await leave();
      },
      // 최초·재조회·lazy load 요청이 끝나기 전에 화면을 떠난다.
      pendingLoad: async () => {
        const enter = async () => { await route("/examples/loading"); await loading.ready(); };
        await enter();
        await loading.exercise({ enter, leave: async () => { await leave(); await loading.afterLeave(); } });
      },
      exit: leave,
    };
    const cycle = async () => {
      const times: Record<string, number> = {};
      const start = performance.now();
      for (const [name, action] of Object.entries(actions)) {
        const from = performance.now();
        await action();
        times[name] = performance.now() - from;
      }
      const total = performance.now() - start;
      expect(errors).toEqual([]);
      return { ...times, total };
    };
    const inject = () => page.evaluate(() => {
      const retained = new Array(12).fill(1), element = document.createElement("meta");
      element.addEventListener("click", () => { void retained.length; });
      document.head.append(element);
    });
    const sample = async () => {
      for (let count = 0; count < 3; count += 1) await session.send("HeapProfiler.collectGarbage");
      const dom = await session.send("Memory.getDOMCounters");
      const heap = (await session.send("Performance.getMetrics")).metrics.find(metric => metric.name === "JSHeapUsedSize")?.value;
      if (heap === undefined) throw new Error("JSHeapUsedSize unavailable");
      return { heap, nodes: dom.nodes, listeners: dom.jsEventListeners };
    };
    const config = { mode, startedAt: new Date().toISOString(), browser: browser.version(), browserArgs, bundles, requiredMs, trialMs, intervalMs, warmup, gcPerSample: mode === "latency" ? 0 : 3, snapshots: false, actions: Object.keys(actions) };
    await writeFile(path.join(directory, "config.json"), JSON.stringify(config, null, 2));
    for (let index = 0; index < warmup; index += 1) await cycle();
    const heaps: LongRunSample[] = [], latencies: LongRunLatency[] = [];
    const start = performance.now(), runMs = trialMs ?? requiredMs;
    for (let index = 0; performance.now() - start < runMs; index += 1) {
      const at = performance.now() - start, times = await cycle();
      if (mode === "heap-control") await inject();
      latencies.push({ at, total: times.total });
      const metrics = mode === "latency" ? undefined : await sample();
      if (metrics) heaps.push({ at, ...metrics });
      await appendFile(path.join(directory, "samples.ndjson"), `${JSON.stringify({ index, at, times, metrics })}\n`);
      if (index % 60 === 0) {
        console.log(`${mode} ${Math.round(at / 1000)}s #${index} ${JSON.stringify({ total: Math.round(times.total), ...metrics })}`);
        power.push({ at, state: await readPower() });
      }
      const remaining = intervalMs - (performance.now() - start - at);
      if (remaining > 0) await sleep(remaining);
    }
    const elapsedMs = performance.now() - start;
    expect(await page.evaluate(() => performance.timeOrigin), "The document must not reload").toBe(origin);
    expect(readBrowserBundleEvidence(), "Bundle files changed during the run").toEqual(bundles);
    power.push({ at: elapsedMs, state: await readPower() });
    const verdict = mode === "latency" ? assessLongRunLatency(latencies, elapsedMs, requiredMs) : assessLongRunHeap(heaps, elapsedMs, requiredMs);
    await writeFile(path.join(directory, "result.json"), JSON.stringify({ ...config, finishedAt: new Date().toISOString(), elapsedMs, cycles: latencies.length, verdict, power, errors }, null, 2));
    console.log(`${mode} verdict ${JSON.stringify(verdict)}`);
    await loading.dispose();
    return verdict;
  } finally {
    await browser.close();
  }
}

// 약 2시간 20분이 걸리므로 일반 E2E와 test:perf에 등록하지 않는다.
if (process.env.MEMORY_LONG_RUN === "1") {
  if (trialMs !== undefined && !(trialMs > 0)) throw new Error("MEMORY_LONG_TRIAL_MS must be positive");
  const expected = { heap: "PASS", "heap-control": "FAIL", latency: "PASS" } as const;
  for (const mode of ["heap", "heap-control", "latency"] as const) {
    test(`long run ${mode} @memory-long`, async ({ baseURL }) => {
      test.setTimeout(90 * minute);
      if (!baseURL) throw new Error("Long run requires baseURL");
      const verdict = await runLong(mode, baseURL);
      expect(verdict.status, JSON.stringify(verdict)).toBe(trialMs === undefined ? expected[mode] : "INVALID");
    });
  }
}
