import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { chromium, expect, test } from "@playwright/test";
import { exerciseColumnGroupLayout } from "../helpers/column-group-layout-workload";
import { createLoadingWorkload } from "../helpers/memory-loading-workload";
import { noOptimizerArgs } from "../helpers/memory-growth";
import { assessLongRunHeap, assessLongRunLatency, findPowerProblems, type LongRunLatency, type LongRunSample } from "../helpers/memory-long-run";
import { injectedByteLeakLength } from "../helpers/memory-sustained";
import { readBrowserBundleEvidence } from "../helpers/memory-runtime";
import { initializePlaygroundLocale } from "../helpers/playground-locale";

type Mode = "heap" | "heap-control" | "latency";
/**
 * 페이지 안에서 잴 조작과, 끝났다고 볼 DOM 상태. text가 없으면 요소가 있거나(present) 없음을 본다.
 * rebuilt는 until 요소의 자식이 바뀐 때를 끝으로 본다. 조작한 컨트롤이 아니라 Table의 반영을 기다릴 때 쓴다.
 */
type Interaction = { target: string; act: "click" | "scroll-end" | "paste"; value?: string; until: string; present?: boolean; text?: string; rebuilt?: boolean };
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
  let latencies: Record<string, number> = {};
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
    // Playwright 왕복과 확인용 frame 대기를 빼고, 입력부터 DOM 반영과 layout까지만 잰다. 시작 시점은 frame에 맞춘다.
    const timed = async (name: string, interaction: Interaction) => {
      latencies[name] = await page.evaluate(async ({ target, act, value, until, present = true, text, rebuilt = false }) => {
        const element = document.querySelector<HTMLElement>(target);
        if (!element) throw new Error(`Long-run target missing: ${target}`);
        const done = () => { if (rebuilt) return false; const found = document.querySelector(until); return text === undefined ? Boolean(found) === present : found?.textContent?.trim() === text; };
        if (done()) throw new Error(`Long-run interaction already settled: ${until}`);
        element.scrollIntoView({ block: "center" });
        await new Promise(resolve => requestAnimationFrame(resolve));
        let observer: MutationObserver | undefined, timer: ReturnType<typeof setTimeout> | undefined;
        // 스크롤 처리는 다음 frame에 예약된다. 제품보다 먼저 등록한 callback으로 frame을 기다린 유휴 시간을 구해 뺀다.
        let idle = 0, acted = 0;
        if (act === "scroll-end") requestAnimationFrame(() => { idle = performance.now() - acted; });
        const start = performance.now();
        try {
          if (act === "click") element.click();
          else if (act === "scroll-end") {
            element.scrollTop = element.scrollHeight;
            element.dispatchEvent(new Event("scroll", { bubbles: true }));
            acted = performance.now();
          } else {
            const clipboardData = new DataTransfer();
            clipboardData.setData("text/plain", value!);
            element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
          }
          if (!done()) await new Promise<void>((resolve, reject) => {
            timer = setTimeout(() => reject(new Error(`Long-run interaction did not settle: ${until}`)), 10_000);
            observer = new MutationObserver(records => {
              if (done() || (rebuilt && records.some(record => record.type === "childList" && (record.target as Element).matches(until)))) resolve();
            });
            observer.observe(document.body, { attributes: true, characterData: true, childList: true, subtree: true });
          });
          document.body.getBoundingClientRect();
          return performance.now() - start - idle;
        } finally { observer?.disconnect(); clearTimeout(timer); }
      }, interaction);
    };
    const scroll = async (virtual: boolean) => {
      await route(virtual ? "/performance/virtualization" : "/docs/getting-started");
      const viewport = page.getByTestId("data-table-viewport");
      if (virtual) await expect(page.getByTestId("virtualization-logical-row-count")).toHaveAttribute("data-row-count", "100000");
      if (virtual) {
        await timed("virtualScroll", { target: '[data-testid="data-table-viewport"]', act: "scroll-end", until: '[data-testid="data-table-viewport"] [data-comins-row-data-index="99999"]' });
        await frame();
      }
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
        await table.getByRole("button", { name: "Fill down", exact: true }).evaluate(button => button.setAttribute("data-long-run-target", "fill"));
        await timed("fillDown", { target: '[data-long-run-target="fill"]', act: "click", until: '.comins-table:has([data-testid="clipboard-edit-viewport"]) [data-testid="cell-2-column1"]', text: "Data 1" });
        await expect(table.getByTestId("cell-2-column1")).toContainText("Data 1");
        await timed("sort", { target: '[data-testid="clipboard-edit-viewport"] [data-testid="header-column2"], .comins-table:has([data-testid="clipboard-edit-viewport"]) [data-testid="header-column2"]', act: "click", until: '.comins-table:has([data-testid="clipboard-edit-viewport"]) [data-testid="header-column2"][aria-sort="ascending"]' });
        await expect(table.getByTestId("header-column2")).toHaveAttribute("aria-sort", "ascending");
      },
      paste: async () => {
        await route("/examples/selection-clipboard");
        await page.getByTestId("cell-a-name").click();
        await timed("paste", { target: '[data-testid="cell-a-name"]', act: "paste", value: "Replaced", until: '[data-testid="cell-a-name"]', text: "Replaced" });
      },
      // 열 그룹을 숨기고, 너비를 바꾸고, 드래그로 옮긴 뒤 처음 배치로 되돌린다.
      columnDrag: async () => {
        await route("/examples/column-groups");
        const toggle = page.getByTestId("header-example-groups").getByRole("button", { name: "Show Header group 1", exact: true });
        await toggle.evaluate(button => button.setAttribute("data-long-run-target", "group"));
        const group = { target: '[data-long-run-target="group"]', act: "click", until: '[data-testid="header-example-groups"] [data-testid="header-group-profile"]' } as const;
        await timed("hideGroup", { ...group, present: false });
        await timed("showGroup", group);
        await exerciseColumnGroupLayout(page);
      },
      // 100,000행 자동 높이 표에서 행을 마지막 이벤트 대상으로 남기고 화면을 떠난다.
      autoRowHeight: async () => {
        await route("/performance/auto-row-height");
        await timed("autoRowResize", { target: '[data-testid="renderer-resize"]', act: "click", until: '[data-testid="auto-height-viewport"] tbody', rebuilt: true });
        await frame();
        await page.locator("tr[data-comins-row-auto-height]").nth(1).press("Shift");
        await leave();
      },
      // 팝업을 연 채 화면을 떠난다.
      filterPopover: async () => {
        await route("/examples/column-filtering");
        const card = page.locator('[data-feature-option="column-filtering-values"]');
        await timed("openFilter", { target: '[data-feature-option="column-filtering-values"] [aria-label="Filter status"]', act: "click", until: '[role="dialog"][aria-label="Filter status"]' });
        const popup = page.getByRole("dialog", { name: "Filter status", exact: true });
        await popup.getByRole("searchbox").fill("block");
        await timed("applyFilter", { target: '[role="dialog"][aria-label="Filter status"] input[type="checkbox"][aria-label="Blocked"]', act: "click", until: '[data-feature-option="column-filtering-values"] [data-testid="summary-cell-status"]', text: "4" });
        await expect(card.getByTestId("summary-cell-status")).toHaveText("4");
        await expect(popup).toBeVisible();
        await leave();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      },
      // 자동 높이 상세를 펼친 채 화면을 떠난다.
      rowDetail: async () => {
        await route("/examples/row-expand");
        await timed("expandDetail", { target: '[data-testid="row-expand-example-auto"] [data-testid="row-detail-toggle-auto-1"]', act: "click", until: '[data-testid="auto-detail-grow-auto-1"]' });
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
      exit: async () => {
        const scopes = "[data-comins-table-instance-id]";
        await timed("enterTable", { target: '.docs-sidebar a[href="/docs/getting-started"]', act: "click", until: scopes });
        await page.waitForURL(`${baseURL}/docs/getting-started`);
        await timed("leaveTable", { target: '.docs-sidebar a[href="/api/props"]', act: "click", until: scopes, present: false });
        await leave();
      },
    };
    const cycle = async () => {
      const times: Record<string, number> = {};
      latencies = {};
      for (const [name, action] of Object.entries(actions)) {
        const from = performance.now();
        await action();
        times[name] = performance.now() - from;
      }
      expect(errors).toEqual([]);
      return { times, latencies };
    };
    // 힙만 주기당 약 80B 남긴다. DOM·리스너 판정의 도움 없이 힙 판정이 잡아야 한다.
    const inject = (index: number) => page.evaluate(([value, length]) => {
      const store = window as unknown as { __injectedLongRunLeak?: unknown[] };
      (store.__injectedLongRunLeak ??= []).push(new Array(length).fill(value));
    }, [index, injectedByteLeakLength] as const);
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
    const heaps: LongRunSample[] = [], interactions: LongRunLatency[] = [];
    const start = performance.now(), runMs = trialMs ?? requiredMs;
    for (let index = 0; performance.now() - start < runMs; index += 1) {
      const at = performance.now() - start, measured = await cycle();
      if (mode === "heap-control") await inject(index);
      interactions.push({ at, latencies: measured.latencies });
      const metrics = mode === "latency" ? undefined : await sample();
      if (metrics) heaps.push({ at, ...metrics });
      await appendFile(path.join(directory, "samples.ndjson"), `${JSON.stringify({ index, at, ...measured, metrics })}\n`);
      if (index % 12 === 0) power.push({ at, state: await readPower() });
      if (index % 60 === 0) console.log(`${mode} ${Math.round(at / 1000)}s #${index} ${JSON.stringify({ ...metrics, ...measured.latencies })}`);
      const remaining = intervalMs - (performance.now() - start - at);
      if (remaining > 0) await sleep(remaining);
    }
    const elapsedMs = performance.now() - start;
    expect(await page.evaluate(() => performance.timeOrigin), "The document must not reload").toBe(origin);
    expect(readBrowserBundleEvidence(), "Bundle files changed during the run").toEqual(bundles);
    power.push({ at: elapsedMs, state: await readPower() });
    const assessed = mode === "latency" ? assessLongRunLatency(interactions, elapsedMs, requiredMs) : assessLongRunHeap(heaps, elapsedMs, requiredMs);
    // 전원이나 열 조건이 깨졌거나 확인할 수 없는 실행은 합격도 불합격도 아니다.
    const problems = [...new Set(power.flatMap(item => findPowerProblems(item.state)))];
    const verdict = problems.length ? { ...assessed, status: "INVALID" as const, errors: [...assessed.errors, ...problems] } : assessed;
    await writeFile(path.join(directory, "result.json"), JSON.stringify({ ...config, finishedAt: new Date().toISOString(), elapsedMs, cycles: interactions.length, verdict, power, errors }, null, 2));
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
    test(`long run ${mode}${trialMs === undefined ? "" : " (trial, not evidence)"} @memory-long`, async ({ baseURL }) => {
      test.setTimeout(90 * minute);
      if (!baseURL) throw new Error("Long run requires baseURL");
      const verdict = await runLong(mode, baseURL);
      expect(verdict.status, JSON.stringify(verdict)).toBe(trialMs === undefined ? expected[mode] : "INVALID");
      if (mode === "heap-control" && trialMs === undefined) expect(verdict.failures, "The heap check itself must detect the injected leak").toContain("heap-slope");
    });
  }
}
