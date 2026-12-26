import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { chromium, expect, test } from "@playwright/test";
import { exerciseColumnGroupLayout } from "../helpers/column-group-layout-workload";
import { createLoadingWorkload } from "../helpers/memory-loading-workload";
import { noOptimizerArgs } from "../helpers/memory-growth";
import { assessLongRunHeap, assessLongRunLatency, closeLongRunPage, computeAutoHeightLatency, computeScrollLatency, explainUnmeasured, finalizeLongRunVerdict, findBundleProblem, findTrialDefects, longRunLatencyNames, longRunPowerUnavailable, readLongRunOptions, type LongRunLatency, type LongRunMeasurement, type LongRunSample } from "../helpers/memory-long-run";
import { injectedByteLeakLength } from "../helpers/memory-sustained";
import { readBrowserBundleEvidence } from "../helpers/memory-runtime";
import { initializePlaygroundLocale } from "../helpers/playground-locale";

type Mode = "heap" | "heap-control" | "latency";
/**
 * 페이지 안에서 잴 조작과, 끝났다고 볼 DOM 상태. text가 없으면 요소가 있거나(present) 없음을 본다.
 * group이 있으면 열 그룹의 헤더·자식 헤더·본문 셀이 모두 숨거나 모두 돌아온 때를 끝으로 보고, Table 인스턴스가 그대로인지 확인한다.
 */
type Interaction = { target: string; act: "click" | "paste"; value?: string; until: string; present?: boolean; text?: string; group?: { scope: string; hidden: boolean } };
type CommitProbe = { injected: boolean; armed: boolean; count: number; commits: number[] };
const minute = 60_000, intervalMs = 5_000, warmup = 10;
const runId = new Date().toISOString().replace(/[:.]/gu, "-");
// 짧은 예행에서는 판정이 INVALID가 된다. 정식 시간은 환경 변수로 줄일 수 없다.
const { enabled, trialMs } = readLongRunOptions(process.env);

// 읽지 못한 상태도 예외로 끝내지 않고 표식으로 남겨 result.json이 INVALID로 기록되게 한다.
async function readPower() {
  if (process.platform !== "darwin") return `${longRunPowerUnavailable} not macOS`;
  const run = promisify(execFile);
  return (await Promise.all(["batt", "therm"].map(kind => run("pmset", ["-g", kind], { timeout: 10_000 }).then(result => result.stdout.trim(), (error: Error) => `${longRunPowerUnavailable} pmset -g ${kind}: ${error.message}`)))).join("\n");
}

async function runLong(mode: Mode, baseURL: string) {
  const requiredMs = (mode === "latency" ? 60 : 40) * minute;
  const directory = path.resolve("reports/artifacts/memory-long-run", runId, mode);
  await mkdir(directory, { recursive: true });
  const bundles = readBrowserBundleEvidence();
  expect(bundles.mode, "Long runs judge the production build only").toBe("production");
  const browserArgs = mode === "latency" ? [] : noOptimizerArgs;
  const browser = await chromium.launch({ headless: true, args: browserArgs });
  let latencies: Record<string, number> = {}, reasons: Record<string, string> = {};
  const errors: string[] = [], power: { at: number; state: string }[] = [{ at: 0, state: await readPower() }];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: "en-US", timezoneId: "UTC", deviceScaleFactor: 1, reducedMotion: "no-preference" });
    page.setDefaultTimeout(15_000);
    page.on("pageerror", error => errors.push(error.message));
    // production React도 커밋마다 DevTools hook을 부른다. 측정 중에만 커밋 직후 layout까지의 시각을 남기고, 루트는 보관하지 않는다.
    await page.addInitScript(() => {
      const probe: CommitProbe = { injected: false, armed: false, count: 0, commits: [] };
      Object.defineProperty(window, "__cominsLongRunProbe", { value: probe });
      Object.defineProperty(window, "__REACT_DEVTOOLS_GLOBAL_HOOK__", { configurable: true, value: {
        // React는 정의된 콜백만 부른다. 삭제되는 Fiber마다 불리는 unmount 콜백은 두지 않는다.
        supportsFiber: true, renderers: new Map(), checkDCE() {},
        inject() { probe.injected = true; return 1; },
        onCommitFiberRoot() {
          probe.count += 1;
          if (!probe.armed) return;
          document.body.getBoundingClientRect();
          probe.commits.push(performance.now());
        },
      } });
    });
    await initializePlaygroundLocale(page, "en");
    await page.goto(`${baseURL}/api/props`);
    const origin = await page.evaluate(() => performance.timeOrigin);
    expect(await page.evaluate(() => (window as unknown as { __cominsLongRunProbe: CommitProbe }).__cominsLongRunProbe.injected), "React commit probe must attach").toBe(true);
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
    const record = (name: string, measured: LongRunMeasurement) => {
      latencies[name] = measured.value;
      if (measured.reason) reasons[name] = measured.reason;
    };
    // Playwright 왕복과 확인용 frame 대기를 빼고, 입력부터 DOM 반영과 layout까지만 잰다. 시작 시점은 frame에 맞춘다.
    const timed = async (name: string, interaction: Interaction) => {
      record(name, await page.evaluate(async ({ target, act, value, until, present = true, text, group }) => {
        const element = document.querySelector<HTMLElement>(target);
        if (!element) throw new Error(`Long-run target missing: ${target}`);
        const scope = group ? document.querySelector(group.scope) : null;
        if (group && !scope) throw new Error(`Long-run scope missing: ${group.scope}`);
        const rowsBefore = scope?.querySelectorAll("tbody tr[data-comins-row-data-index]").length ?? 0;
        const instance = () => scope?.querySelector("[data-comins-table-instance-id]")?.getAttribute("data-comins-table-instance-id") ?? "";
        const groupDone = () => {
          const count = (selector: string) => scope!.querySelectorAll(selector).length;
          const cells = (column: string) => count(`tbody [data-comins-cell-column-id="${column}"]`);
          const headers = ["header-group-profile", "header-name", "header-age"].map(id => count(`[data-testid="${id}"]`));
          if (group!.hidden) return count("tbody tr[data-comins-row-data-index]") === rowsBefore && headers.every(found => found === 0) && cells("name") === 0 && cells("age") === 0 && count('[data-testid="header-active"]') > 0 && cells("active") > 0;
          const rows = [...scope!.querySelectorAll("tbody tr[data-comins-row-data-index]")];
          const one = (row: Element, column: string) => row.querySelectorAll(`[data-comins-cell-column-id="${column}"]`).length === 1;
          return headers.every(found => found > 0) && rows.length > 0 && rows.length === rowsBefore && cells("name") === rows.length && cells("age") === rows.length && rows.every(row => one(row, "name") && one(row, "age"));
        };
        const done = () => {
          if (group) return groupDone();
          const found = document.querySelector(until);
          return text === undefined ? Boolean(found) === present : found?.textContent?.trim() === text;
        };
        if (done()) throw new Error(`Long-run interaction already settled: ${until}`);
        const before = instance();
        element.scrollIntoView({ block: "center" });
        await new Promise(resolve => requestAnimationFrame(resolve));
        let observer: MutationObserver | undefined, timer: ReturnType<typeof setTimeout> | undefined;
        const start = performance.now();
        try {
          if (act === "click") element.click();
          else {
            const clipboardData = new DataTransfer();
            clipboardData.setData("text/plain", value!);
            element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
          }
          const settled = done() || await new Promise<boolean>(resolve => {
            timer = setTimeout(() => resolve(false), 10_000);
            observer = new MutationObserver(() => { if (done()) resolve(true); });
            observer.observe(document.body, { attributes: true, characterData: true, childList: true, subtree: true });
          });
          if (!settled) return { value: Number.NaN, reason: `did not settle: ${until}` };
          document.body.getBoundingClientRect();
          const elapsed = performance.now() - start;
          if (group && (!before || before !== instance())) return { value: Number.NaN, reason: "table instance changed" };
          return { value: elapsed };
        } finally { observer?.disconnect(); clearTimeout(timer); }
      }, interaction));
    };
    // 두 frame 동안 React 커밋이 없을 때까지 기다린다. 앞 조작의 반영이 측정에 섞이지 않게 한다.
    // 3초 안에 멈추지 않으면 false다. 호출부는 조작을 실행하지 않고 측정 불가로 남긴다.
    const settle = () => page.evaluate(async () => {
      const probe = (window as unknown as { __cominsLongRunProbe: CommitProbe }).__cominsLongRunProbe;
      const until = performance.now() + 3_000;
      for (let quiet = 0; quiet < 2;) {
        if (performance.now() > until) return false;
        const count = probe.count;
        await new Promise(resolve => requestAnimationFrame(resolve));
        quiet = probe.count === count ? quiet + 1 : 0;
      }
      return true;
    });
    const unsettled: LongRunMeasurement = { value: Number.NaN, reason: "page did not settle before the measurement" };
    // 합성 scroll 이벤트를 보내지 않는다. 보내면 scroll 처리가 두 번 돌고 대기 구간 계산이 겹친다.
    const timedScroll = async (name: string, target: string, until: string) => {
      await page.mouse.move(0, 0);
      await page.locator(target).evaluate(element => element.scrollIntoView({ block: "center" }));
      if (!await settle()) return record(name, unsettled);
      const raw = await page.evaluate(async ({ target, until }) => {
        const element = document.querySelector<HTMLElement>(target)!;
        const probe = (window as unknown as { __cominsLongRunProbe: CommitProbe }).__cominsLongRunProbe;
        // 마지막 행이 DOM에 생긴 것만이 아니라 스크롤 뷰포트 안에 들어와야 끝이다.
        const visible = () => {
          const row = document.querySelector(until)?.getBoundingClientRect(), view = element.getBoundingClientRect();
          return row !== undefined && row.height > 0 && row.top < view.bottom && row.bottom > view.top;
        };
        if (visible()) throw new Error(`Long-run interaction already settled: ${until}`);
        let nativeScrollAt: number | undefined, commitsAtScroll: number | undefined, observer: MutationObserver | undefined, timer: ReturnType<typeof setTimeout> | undefined;
        const capture = (event: Event) => {
          if (!event.isTrusted || event.target !== element || nativeScrollAt !== undefined) return;
          nativeScrollAt = performance.now();
          commitsAtScroll = probe.count;
        };
        window.addEventListener("scroll", capture, true);
        probe.commits.length = 0;
        probe.armed = true;
        try {
          const start = performance.now();
          element.scrollTop = element.scrollHeight;
          const acted = performance.now(), commitsAtActed = probe.count;
          // DOM 변경 없이 위치만 바뀌는 경우도 놓치지 않게 frame마다도 확인한다.
          let polling = true;
          const settled = visible() || await new Promise<boolean>(resolve => {
            timer = setTimeout(() => resolve(false), 10_000);
            observer = new MutationObserver(() => { if (visible()) resolve(true); });
            observer.observe(element, { attributes: true, childList: true, subtree: true });
            const poll = () => { if (!polling) return; if (visible()) resolve(true); else requestAnimationFrame(poll); };
            requestAnimationFrame(poll);
          });
          polling = false;
          document.body.getBoundingClientRect();
          const end = settled ? performance.now() : Number.NaN;
          return { start, acted, nativeScrollAt, end, commitsAtActed, commitsAtScroll };
        } finally {
          probe.armed = false;
          window.removeEventListener("scroll", capture, true);
          observer?.disconnect();
          clearTimeout(timer);
        }
      }, { target, until });
      record(name, Number.isNaN(raw.end) ? { value: Number.NaN, reason: `did not settle: ${until}` } : computeScrollLatency(raw));
    };
    // 대상 행의 크기 변화가 Table에 전달되고, 그 뒤 커밋이 두 frame 동안 멈출 때까지 잰다. 100,000행 표는 sizer 높이가 상한에 묶여 sizer로는 판정할 수 없다.
    const timedAutoHeight = async (name: string, target: string) => {
      await page.locator(target).evaluate(element => element.scrollIntoView({ block: "center" }));
      if (!await settle()) return record(name, unsettled);
      record(name, computeAutoHeightLatency(await page.evaluate(async target => {
        const button = document.querySelector<HTMLElement>(target)!;
        const row = button.closest<HTMLElement>("tr[data-comins-row-data-index]");
        if (!row) throw new Error(`Long-run auto height row missing: ${target}`);
        const probe = (window as unknown as { __cominsLongRunProbe: CommitProbe }).__cominsLongRunProbe;
        const body = row.parentElement!;
        // Table이 렌더하는 행 범위. 대상 행 높이가 높이 인덱스에 반영되면 화면에 들어가는 행 수가 바뀐다.
        const windowOf = () => `${body.children.length}:${body.lastElementChild?.getAttribute("data-comins-row-data-index")}`;
        const viewport = row.closest<HTMLElement>('[data-testid="auto-height-viewport"]') ?? body;
        // 행 범위는 스크롤이나 뷰포트 높이로도 바뀐다. 측정 동안 둘이 그대로여야 높이 반영으로 본다.
        const frameOf = () => `${viewport.scrollTop}:${viewport.clientHeight}`;
        const frame0 = frameOf();
        const h0 = row.getBoundingClientRect().height;
        // 크기 변화가 전달된 시점의 커밋 수와 행 범위. 측정을 시작하기 전의 변화는 세지 않는다.
        let commitsAtResize: number | undefined, windowAtResize: string | undefined;
        const resize = new ResizeObserver(() => {
          if (!probe.armed || commitsAtResize !== undefined || !(Math.abs(row.getBoundingClientRect().height - h0) > 0.5)) return;
          commitsAtResize = probe.commits.length;
          windowAtResize = windowOf();
        });
        resize.observe(row);
        await new Promise(resolve => requestAnimationFrame(resolve));
        probe.commits.length = 0;
        probe.armed = true;
        try {
          const start = performance.now(), limit = start + 10_000;
          button.click();
          let settled = false;
          for (let quiet = 0; performance.now() < limit;) {
            const count = probe.count;
            await new Promise(resolve => requestAnimationFrame(resolve));
            quiet = probe.count === count ? quiet + 1 : 0;
            if (commitsAtResize !== undefined && probe.commits.length > commitsAtResize && quiet >= 2) { settled = true; break; }
          }
          return { start, h0, h1: row.isConnected ? row.getBoundingClientRect().height : Number.NaN, commitsAtResize, commits: [...probe.commits], windowAtResize, windowAtEnd: windowOf(), viewportKept: body.isConnected && frameOf() === frame0, settled };
        } finally {
          probe.armed = false;
          resize.disconnect();
        }
      }, target)));
    };
    const scroll = async (virtual: boolean) => {
      await route(virtual ? "/performance/virtualization" : "/docs/getting-started");
      const viewport = page.getByTestId("data-table-viewport");
      if (virtual) await expect(page.getByTestId("virtualization-logical-row-count")).toHaveAttribute("data-row-count", "100000");
      if (virtual) {
        await timedScroll("virtualScroll", '[data-testid="data-table-viewport"]', '[data-testid="data-table-viewport"] [data-comins-row-data-index="99999"]');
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
        const group = { target: '[data-long-run-target="group"]', act: "click", until: "profile column group" } as const;
        await timed("hideGroup", { ...group, group: { scope: '[data-testid="header-example-groups"]', hidden: true } });
        await timed("showGroup", { ...group, group: { scope: '[data-testid="header-example-groups"]', hidden: false } });
        await exerciseColumnGroupLayout(page);
      },
      // 100,000행 자동 높이 표에서 행을 마지막 이벤트 대상으로 남기고 화면을 떠난다.
      autoRowHeight: async () => {
        await route("/performance/auto-row-height");
        await timedAutoHeight("autoRowResize", '[data-testid="renderer-resize"]');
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
      reasons = {};
      for (const [name, action] of Object.entries(actions)) {
        const from = performance.now();
        await action();
        times[name] = performance.now() - from;
      }
      expect(errors).toEqual([]);
      return { times, latencies, reasons };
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
    const config = { mode, startedAt: new Date().toISOString(), browser: browser.version(), browserArgs, bundles, requiredMs, trialMs, intervalMs, warmup, gcPerSample: mode === "latency" ? 0 : 3, snapshots: false, actions: Object.keys(actions), latencyNames: longRunLatencyNames, commitProbe: "react-devtools-hook" };
    await writeFile(path.join(directory, "config.json"), JSON.stringify(config, null, 2));
    const heaps: LongRunSample[] = [], interactions: LongRunLatency[] = [];
    // INVALID 원인을 result.json에서 바로 볼 수 있게 측정 불가 사유를 조작별로 센다.
    const unmeasured: Record<string, number> = {};
    // 조작이 도중에 실패한 주기의 사유도 남도록 센 뒤에는 비운다. 비우지 않으면 다음 확인이 실패했을 때 같은 주기를 두 번 센다.
    const countUnmeasured = (prefix = "", finished = true) => {
      for (const [name, reason] of Object.entries(explainUnmeasured({ latencies, reasons, names: longRunLatencyNames, finished }))) unmeasured[`${prefix}${name}: ${reason}`] = (unmeasured[`${prefix}${name}: ${reason}`] ?? 0) + 1;
      latencies = {};
      reasons = {};
    };
    let warming = true;
    // 조작이나 확인이 실패해도 result.json은 남긴다. 실패는 INVALID 사유로 기록하고 시험은 그 뒤에 실패한다.
    let aborted: string | undefined;
    let start = performance.now();
    const runMs = trialMs ?? requiredMs;
    try {
    for (let index = 0; index < warmup; index += 1) {
      await cycle();
      countUnmeasured("warmup ");
    }
    warming = false;
    start = performance.now();
    for (let index = 0; performance.now() - start < runMs; index += 1) {
      const at = performance.now() - start, measured = await cycle();
      if (mode === "heap-control") await inject(index);
      interactions.push({ at, latencies: measured.latencies });
      countUnmeasured();
      const metrics = mode === "latency" ? undefined : await sample();
      if (metrics) heaps.push({ at, ...metrics });
      await appendFile(path.join(directory, "samples.ndjson"), `${JSON.stringify({ index, at, ...measured, metrics })}\n`);
      if (index % 12 === 0) power.push({ at, state: await readPower() });
      if (index % 60 === 0) console.log(`${mode} ${Math.round(at / 1000)}s #${index} ${JSON.stringify({ ...metrics, ...measured.latencies })}`);
      const remaining = intervalMs - (performance.now() - start - at);
      if (remaining > 0) await sleep(remaining);
    }
    } catch (error) {
      aborted = error instanceof Error ? error.message : String(error);
      countUnmeasured(warming ? "warmup " : "", false);
    }
    // 워밍업에서 끊기면 측정은 시작되지 않았다.
    const elapsedMs = warming ? 0 : performance.now() - start;
    // 화면이 멈추면 evaluate가 끝나지 않는다. 새로고침 여부를 모르면 INVALID로 남기고 결과를 쓴다.
    const reloaded = await Promise.race([
      page.evaluate(() => performance.timeOrigin).then(value => value !== origin, () => true),
      sleep(10_000).then(() => true),
    ]);
    const bundleProblem = findBundleProblem(bundles, () => readBrowserBundleEvidence());
    power.push({ at: elapsedMs, state: await readPower() });
    const assessed = mode === "latency" ? assessLongRunLatency(interactions, elapsedMs, requiredMs, longRunLatencyNames) : assessLongRunHeap(heaps, elapsedMs, requiredMs);
    // 조작이 빠졌거나 잴 수 없었던 실행, 전원이나 열 조건이 깨졌거나 확인할 수 없는 실행, 예행은 합격도 불합격도 아니다.
    // 워밍업 표본은 판정에 들어가지 않으므로 그때 잴 수 없던 조작은 따로 INVALID 사유로 남긴다.
    const warmupProblems = Object.keys(unmeasured).filter(key => key.startsWith("warmup "));
    // 마지막 주기의 확인 뒤나 정리 중에 난 페이지 오류도 판정에 들어가도록, 페이지를 닫은 뒤 한 번에 고정한다.
    const { pageErrors, problem: cleanupProblem } = await closeLongRunPage(errors, async () => { await loading.dispose(); await frame(); await page.close(); }, 30_000);
    const verdict = finalizeLongRunVerdict({ assessed, power: power.map(item => item.state), trial: trialMs !== undefined, samples: interactions, names: longRunLatencyNames, run: { aborted, reloaded, bundleProblem, cleanupProblem, warmupProblems, pageErrors } });
    await writeFile(path.join(directory, "result.json"), JSON.stringify({ ...config, finishedAt: new Date().toISOString(), elapsedMs, cycles: interactions.length, verdict, unmeasured, power, errors: pageErrors }, null, 2));
    console.log(`${mode} verdict ${JSON.stringify(verdict)}`);
    expect(aborted, "The run must finish every cycle").toBeUndefined();
    expect(reloaded, "The document must not reload").toBe(false);
    expect(pageErrors, "The page must not throw").toEqual([]);
    expect(bundleProblem, "Bundle files must stay the same during the run").toBeUndefined();
    expect(cleanupProblem, "The page must close cleanly").toBeUndefined();
    return verdict;
  } finally {
    await browser.close();
  }
}

// 약 2시간 20분이 걸리므로 일반 E2E와 test:perf에 등록하지 않는다.
if (enabled) {
  const expected = { heap: "PASS", "heap-control": "FAIL", latency: "PASS" } as const;
  for (const mode of ["heap", "heap-control", "latency"] as const) {
    test(`long run ${mode}${trialMs === undefined ? "" : " (trial, not evidence)"} @memory-long`, async ({ baseURL }) => {
      test.setTimeout(90 * minute);
      if (!baseURL) throw new Error("Long run requires baseURL");
      const verdict = await runLong(mode, baseURL);
      expect(verdict.status, JSON.stringify(verdict)).toBe(trialMs === undefined ? expected[mode] : "INVALID");
      // 예행은 INVALID가 정상이므로, 시간·표본·전원 사유가 아닌 문제가 그 뒤에 가려지지 않게 따로 본다.
      if (trialMs === undefined) expect(verdict.errors, JSON.stringify(verdict)).toEqual([]);
      else expect(findTrialDefects(verdict.errors), JSON.stringify(verdict)).toEqual([]);
      if (mode === "heap-control" && trialMs === undefined) expect(verdict.failures, "The heap check itself must detect the injected leak").toContain("heap-slope");
    });
  }
}
