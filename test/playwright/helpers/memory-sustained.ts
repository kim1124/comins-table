import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, expect, type CDPSession, type Page, type TestInfo } from "@playwright/test";
import { assessMemoryRetention, compareMemoryCheckpoints, completeMemoryAudit, maxRetainedBytesPerCycle, memoryAuditStatus, noOptimizerArgs, type MemoryPoint, type MemoryV8Mode } from "./memory-growth";
import { createMemoryArtifactKey, evaluateMemoryVerdict } from "./memory-verdict";
import { findHeapGrowth, readMemoryHeap, saveMemoryHeap } from "./memory-heap";
import { installMemoryResources } from "./memory-resources";
import { readBrowserResidentMemory } from "./memory-process";
import { initializeMemoryInstrumentation } from "./memory-instrumentation";
import { memoryStateSignatureExpression } from "./memory-state-signature";
import { createMemoryScroller, MEMORY_SCROLL_DELIVERY_PROTOCOL } from "./memory-scroll";
import { initializePlaygroundLocale } from "./playground-locale";
import { createUnmountWorkload, numericUnmountScenarios, type UnmountScenario } from "./memory-unmount-workloads";
import { readBrowserBundleEvidence, readMemoryRuntime } from "./memory-runtime";
import { readMemoryPlaygroundMode, readPlaygroundBuildInputs, readDevelopmentPlaygroundEvidence } from "./playground-build";
import { collectMemoryServedScripts, assertProductionServedScripts, assertDevelopmentServedScripts } from "./memory-served-scripts";

export type MemoryScenario = "plain-scroll" | "virtual-scroll" | "route-unmount" | UnmountScenario;
const basic = "/docs/getting-started", virtual = "/performance/virtualization", free = "/api/props";
const checkpoints = [0, 10, 50, 100, 200, 300];
const warmup = 10;
const runId = process.env.MEMORY_AUDIT_RUN_ID ?? new Date().toISOString().replace(/[:.]/gu, "-");

/** 정식 카운터는 최적화 컴파일러를 끈다. 기본 V8 실행은 2% 조사 신호만 기록한다. */
export function readMemoryV8Mode(value = process.env.MEMORY_AUDIT_V8): MemoryV8Mode {
  if (value === undefined || value === "no-optimizer") return "no-optimizer";
  if (value === "default") return "default";
  throw new Error(`Unknown MEMORY_AUDIT_V8: ${value}`);
}

async function inputs() {
  const files = ["package.json", "package-lock.json", "playwright.config.ts", "vite.example.config.ts", "scripts/serve-memory-playground.mjs"];
  async function walk(dir: string) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(file);
      else if (/\.(?:ts|tsx|css|html|json)$/u.test(file)) files.push(file);
    }
  }
  for (const dir of ["src", "example/src", "test/playwright/helpers", "test/playwright/specs"]) await walk(dir);
  const hashes: Record<string, string> = readPlaygroundBuildInputs();
  for (const file of files.sort()) hashes[file] = createHash("sha256").update(await readFile(file)).digest("hex");
  return hashes;
}

async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function route(page: Page, target: string, token: string) {
  if (new URL(page.url()).pathname !== target) {
    // 실제 Playground anchor와 React Router를 사용한다. reload/root 교체를 하지 않는다.
    await page.locator(`a[href="${target}"]`).first().evaluate((anchor: HTMLAnchorElement) => anchor.click());
  }
  await expect(page).toHaveURL(new RegExp(`${target}$`, "u"));
  const activeMounts = () => page.evaluate(() => (window as unknown as { __cominsTableLifecycle?: { activeMountCount: number } }).__cominsTableLifecycle?.activeMountCount ?? 0);
  if (target === free) await expect.poll(activeMounts).toBe(0);
  else await expect.poll(activeMounts).toBeGreaterThan(0);
  await settle(page);
  expect(await page.evaluate(() => (window as unknown as { __memoryDocumentToken: string }).__memoryDocumentToken)).toBe(token);
  if (target === free) {
    await expect(page.locator("[data-comins-table-instance-id]")).toHaveCount(0);
    await expect(page.locator("tr[data-comins-row-data-index]")).toHaveCount(0);
  } else {
    await expect(page.locator("[data-comins-table-instance-id]").first()).toBeVisible();
  }
}

async function readCounter(session: CDPSession, processSession: CDPSession, step: string, auxiliaryWarnings: string[], diagnostic: boolean) {
  await session.send("HeapProfiler.collectGarbage");
  const cleanup = await session.send("Runtime.evaluate", {
    expression: diagnostic
      ? "if (!window.__memoryResources) throw new Error('Diagnostic resource tracker missing'); window.__memoryResources.read(); void 0"
      : "void 0",
    returnByValue: true,
  });
  if (cleanup.exceptionDetails) throw new Error(JSON.stringify(cleanup.exceptionDetails));
  await session.send("HeapProfiler.collectGarbage");
  await session.send("HeapProfiler.collectGarbage");
  const dom = await session.send("Memory.getDOMCounters");
  const performance = await session.send("Performance.getMetrics");
  const warn = (message: string) => { if (!auxiliaryWarnings.includes(message)) auxiliaryWarnings.push(message); };
  const nativeUsage = await session.send("Runtime.getHeapUsage").catch(error => {
    warn(`Native usage unavailable: ${String(error)}`);
    return { embedderHeapUsedSize: undefined, backingStorageSize: undefined };
  });
  if (nativeUsage.embedderHeapUsedSize === undefined || nativeUsage.backingStorageSize === undefined) warn("Embedder/backing-store coverage incomplete");
  const heap = performance.metrics.find(metric => metric.name === "JSHeapUsedSize")?.value;
  if (heap === undefined) throw new Error("JSHeapUsedSize unavailable");
  const resources = diagnostic
    ? "...window.__memoryResources.read().metrics,resourceCoverageComplete:Number(window.__memoryResources.read().complete),"
    : "";
  const result = await session.send("Runtime.evaluate", {
    expression: `({elements:document.querySelectorAll('*').length,rows:document.querySelectorAll('tr[data-comins-row-data-index]').length,tableRoots:document.querySelectorAll('[data-comins-table-instance-id]').length,activeMounts:window.__cominsTableLifecycle?.activeMountCount??0,${resources}scrollTop:document.querySelector('[data-testid="data-table-viewport"]')?.scrollTop??0,scrollLeft:document.querySelector('[data-testid="data-table-viewport"]')?.scrollLeft??0})`,
    returnByValue: true, objectGroup: "memory-counter",
  });
  const evidence = await session.send("Runtime.evaluate", {
    expression: memoryStateSignatureExpression,
    returnByValue: true, objectGroup: "memory-counter",
  });
  await session.send("Runtime.releaseObjectGroup", { objectGroup: "memory-counter" });
  if (result.exceptionDetails || evidence.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails ?? evidence.exceptionDetails));
  if (diagnostic && result.result.value.resourceCoverageComplete !== 1) warn("Observer/timer measurement coverage incomplete");
  // 보조 계측 누락은 기록하되 필수 세 지표의 수치 판정과 분리한다.
  const resident = await readBrowserResidentMemory(processSession).catch(error => {
    warn(`Process RSS unavailable: ${String(error)}`);
    return {};
  });
  return { step, stateSignature: evidence.result.value as string, metrics: { jsHeapUsedSize: heap,
    ...(nativeUsage.embedderHeapUsedSize === undefined ? {} : { embedderHeapUsedSize: nativeUsage.embedderHeapUsedSize }),
    ...(nativeUsage.backingStorageSize === undefined ? {} : { backingStorageSize: nativeUsage.backingStorageSize }),
    ...dom, ...result.result.value, ...resident } } satisfies MemoryPoint;
}

/**
 * 주입 대조 종류. full은 객체·리스너·DOM 노드를 함께 남기고, bytes는 기준(50B/회)에 가까운 힙만 남겨
 * 바이트 판정 자체의 검출력을 확인한다.
 */
export type InjectedLeak = false | "full" | "bytes";
/** bytes 대조가 반복마다 남기는 배열 길이. 목표는 반복당 약 80B(기준의 1.6배)다. */
export const injectedByteLeakLength = 12;

export async function runSustainedMemory(scenario: MemoryScenario, repeat: number, baseURL: string, testInfo: TestInfo, diagnostic = false, injectLeak: InjectedLeak = false) {
  const buildMode = readMemoryPlaygroundMode(process.env.PLAYWRIGHT_PLAYGROUND_MODE);
  const runtime = readMemoryRuntime();
  const v8 = diagnostic ? "default" : readMemoryV8Mode();
  const judgeBytes = buildMode === "production" && v8 === "no-optimizer";
  const browserArgs = v8 === "no-optimizer" ? noOptimizerArgs : [];
  const directory = path.resolve(process.env.MEMORY_AUDIT_ARTIFACT_DIR ?? "reports/artifacts/strict-memory", runId, `${scenario}-${repeat}-${injectLeak ? `injected-leak-${injectLeak}` : diagnostic ? "heap" : v8 === "default" ? "counter-default-v8" : "counter"}`);
  await mkdir(directory, { recursive: true });
  const before = await inputs();
  const browser = await chromium.launch({ headless: true, args: browserArgs });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: "en-US", timezoneId: "UTC", deviceScaleFactor: 1, reducedMotion: "no-preference" });
  const page = await context.newPage();
  const servedScripts = collectMemoryServedScripts(page);
  await initializePlaygroundLocale(page, "en");
  await installMemoryResources(page, diagnostic ? "diagnostic" : "counter");
  const featureScenario = numericUnmountScenarios.find(value => value === scenario);
  const workload = featureScenario ? await createUnmountWorkload(page, featureScenario) : undefined;
  const isUnmount = scenario === "route-unmount" || Boolean(workload);
  const errors: string[] = [];
  const auxiliaryWarnings: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (["error", "warning"].includes(message.type())) errors.push(message.text()); });
  const points: MemoryPoint[] = [], mounted: MemoryPoint[] = [], unmounted: MemoryPoint[] = [], heaps: MemoryPoint[] = [], heapFiles: string[] = [];
  const measurements: MemoryPoint[] = [];
  const heapGroups: Record<string, MemoryPoint[]> = { mounted: [], free: [] };
  const result = { scenario, repeat, diagnostic, directory, browser: browser.version(), v8, browserArgs, injectLeak, runtime, protocol: { instrumentation: "cold-before-tooling precedes initializeMemoryInstrumentation; diagnostic resource hooks and applicable scroll-context tracking are already active", scrollDelivery: workload ? "not used by this workload" : MEMORY_SCROLL_DELIVERY_PROTOCOL, warmup, cycles: 300, checkpoints, viewport: { width: 1280, height: 720 }, gcPerPoint: 3, resourceTracker: diagnostic ? "weak observers and live timer IDs" : "not installed in counter process", resourceCoverage: diagnostic ? "observer/timer diagnostics" : "not collected", residentMemory: "all CDP-reported browser processes; RSS includes JS and native; not added to heap", nativeSnapshotCoverage: diagnostic ? "separate diagnostic process" : "not collected in counter run", continuousHeapProfilerSession: true, contract: "retention-per-cycle; two-percent is a recorded investigation signal", maxRetainedBytesPerCycle, investigationThresholdPercent: 2, featureMountsPerCycle: (scenario === "cross-table-drag-gesture-unmount" || scenario === "loading-pending-unmount") ? 3 : scenario === "selection-clipboard-gesture-unmount" ? 2 : 1, attributionScope: "actual Playground interactions; separate controlled-consumer ownership diagnostics are not implied", comparison: "fixed same-state baseline; previous-point deltas are diagnostic only" }, before, measurements, points, mounted, unmounted, heaps, heapGroups, heapFiles, errors, auxiliaryWarnings, completed: false, layer: diagnostic ? "diagnostic" : "counter", buildMode: "vite-development", coverage: "numeric counters only; product retention attribution is separate" };
  result.buildMode = buildMode === "production" ? "vite-production" : "vite-development";
  let session: CDPSession | undefined;
  let processSession: CDPSession | undefined;
  let scroller: Awaited<ReturnType<typeof createMemoryScroller>> | undefined;
  async function persist() { await writeFile(path.join(directory, "result.json"), JSON.stringify(result, null, 2)); }
  async function point(step: string, target: MemoryPoint[], expectedState: "free" | "mounted", heap = false) {
    await settle(page);
    const sample = await readCounter(session!, processSession!, step, auxiliaryWarnings, diagnostic);
    sample.expectedState = expectedState;
    target.push(sample);
    measurements.push(sample);
    await persist();
    console.log(`${scenario} #${repeat} ${diagnostic ? "heap" : "counter"} ${step}: ${JSON.stringify(sample.metrics)}`);
    if (heap) {
      const filename = path.join(directory, `${step}.heapsnapshot`);
      await saveMemoryHeap(session!, filename);
      heapFiles.push(filename);
      const heapPoint = { step, metrics: await readMemoryHeap(filename) };
      heaps.push(heapPoint);
      heapGroups[sample.metrics.tableRoots === 0 ? "free" : "mounted"]!.push(heapPoint);
      await persist();
    }
  }
  try {
    await page.goto(baseURL + free);
    const token = await page.evaluate(() => {
      const value = crypto.randomUUID();
      (window as unknown as { __memoryDocumentToken: string }).__memoryDocumentToken = value;
      return value;
    });
    await route(page, free, token);
    session = await context.newCDPSession(page);
    processSession = await browser.newBrowserCDPSession();
    await session.send("Performance.enable");
    await session.send("HeapProfiler.enable");
    if (!workload) scroller = await createMemoryScroller(session);
    const toolingCold = await readCounter(session, processSession!, "cold-before-tooling", auxiliaryWarnings, diagnostic);
    await writeFile(path.join(directory, "cold-before-tooling.json"), JSON.stringify(toolingCold, null, 2));
    await initializeMemoryInstrumentation(page);
    const cold = await readCounter(session, processSession!, "cold-free", auxiliaryWarnings, diagnostic);
    Object.assign(result, { coldBrowserBundles: readBrowserBundleEvidence() });
    await writeFile(path.join(directory, "cold.json"), JSON.stringify(cold, null, 2));
    const target = workload?.path ?? (scenario === "virtual-scroll" ? virtual : basic);
    const enter = async () => { await route(page, target, token); await workload?.ready(); };
    const leave = async () => { await route(page, free, token); await workload?.afterLeave?.(); };
    async function cycle(index: number, measured = false) {
      if (workload) {
        await enter();
        if (measured && checkpoints.includes(index)) await point(`mounted-${index}`, mounted, "mounted", diagnostic);
        await workload.exercise({ enter, leave: async () => {
          if (scenario === "column-groups-layout-operations-unmount" && measured && checkpoints.includes(index)) {
            // Layout has been restored; compare with the original mounted baseline before retiring it.
            await point(`mounted-after-layout-${index}`, mounted, "mounted", diagnostic);
          }
          await leave();
        } });
        await leave();
      } else if (scenario === "route-unmount") {
        await route(page, basic, token);
        await scroller!.scroll(0.5);
        await scroller!.scroll(0);
        if (measured && checkpoints.includes(index)) await point(`mounted-${index}`, mounted, "mounted", diagnostic);
        await route(page, free, token);
      } else {
        // 같은 구간, 새로운 구간, 재방문 구간을 섞되 비교 시점은 시작점으로 고정한다.
        const fraction = [0.5, ((index % 97) + 1) / 98, 0.5][index % 3]!;
        await scroller!.scroll(fraction);
        await scroller!.scroll(0);
      }
    }
    await enter();
    if (scenario === "virtual-scroll") await expect(page.getByTestId("data-table-viewport")).toHaveAttribute("data-virtualized", "true");
    else if (!workload) await expect(page.getByTestId("data-table-viewport")).not.toHaveAttribute("data-virtualized", "true");
    if (scenario === "virtual-scroll") {
      const rowCount = await page.getByTestId("virtualization-logical-row-count").getAttribute("data-row-count");
      expect(rowCount).toBe("100000");
      Object.assign(result, { logicalRowCount: Number(rowCount) });
      const viewport = page.getByTestId("data-table-viewport");
      await expect.poll(() => viewport.evaluate(element => element.scrollHeight)).toBeGreaterThan(100_000);
      await scroller!.scroll(1);
      const lastRow = viewport.locator('[data-comins-row-data-index="99999"]');
      await expect(lastRow).toBeVisible();
      Object.assign(result, { lastRenderedRowIndex: Number(await lastRow.getAttribute("data-comins-row-data-index")) });
      await scroller!.scroll(0);
    }
    for (let index = 0; index < warmup; index += 1) await cycle(index);
    await route(page, free, token);
    const browserBundles = readBrowserBundleEvidence();
    const actualServedScripts = await servedScripts.freeze();
    expect(browserBundles.mode).toBe(buildMode);
    if (browserBundles.mode === "production") assertProductionServedScripts(actualServedScripts, browserBundles.scripts, baseURL);
    else {
      Object.assign(result, { developmentServer: readDevelopmentPlaygroundEvidence(process.cwd(), baseURL) });
      await assertDevelopmentServedScripts(actualServedScripts, browserBundles.entryFiles, baseURL);
    }
    Object.assign(result, { browserBundles, actualServedScripts,
      scriptEvidenceProtocol: "HTTP bytes collected in Node before baselines; fixed URL inventory during measured cycles; same-URL repeated body/status not reverified; no additional in-page history" });
    await point("free-baseline", unmounted, "free", diagnostic);
    await enter();
    if (!workload) { await scroller!.scroll(0.5); await scroller!.scroll(0); }
    await point("mounted-baseline", mounted, "mounted", diagnostic && isUnmount);
    if (isUnmount) await leave();
    await point("baseline", points, isUnmount ? "free" : "mounted", diagnostic);
    for (let index = 1; index <= 300; index += 1) {
      // 대조 실행은 반복마다 작은 객체, 리스너, DOM 노드를 하나씩 남겨 판정이 실패하는지 확인한다.
      if (injectLeak === "full") await page.evaluate(value => {
        const store = window as unknown as { __injectedMemoryLeak?: unknown[] };
        (store.__injectedMemoryLeak ??= []).push({ value, label: `retained-${value}`, cells: [value, value + 1, value + 2, value + 3] });
        window.addEventListener("comins-injected-leak", () => { void value; });
        document.head.append(document.createElement("meta"));
      }, index);
      if (injectLeak === "bytes") await page.evaluate(([value, length]) => {
        const store = window as unknown as { __injectedByteLeak?: unknown[] };
        (store.__injectedByteLeak ??= []).push(new Array(length).fill(value));
      }, [index, injectedByteLeakLength] as const);
      await cycle(index, true);
      if (checkpoints.includes(index)) await point(`cycle-${index}`, points, isUnmount ? "free" : "mounted", diagnostic);
    }
    await route(page, free, token);
    await point("unmounted", unmounted, "free", diagnostic);
    await page.waitForTimeout(1000);
    await point("unmounted-idle", unmounted, "free", diagnostic);
    if (isUnmount) await point("final-idle", points, "free", diagnostic);
    const after = await inputs();
    expect(after, "Memory measurement inputs changed during execution").toEqual(before);
    expect(readMemoryRuntime(), "Installed runtime changed during execution").toEqual(runtime);
    expect(readBrowserBundleEvidence(), "Local bundle files changed during measurement").toEqual(browserBundles);
    await servedScripts.verify();
    const { failures: growth, stateErrors } = compareMemoryCheckpoints(measurements);
    const nativeGrowth = diagnostic ? Object.values(heapGroups).flatMap(group => findHeapGrowth(group)) : undefined;
    const status = growth.length ? "FAIL" : stateErrors.length ? "INVALID" : memoryAuditStatus(growth);
    const retention = assessMemoryRetention(measurements, judgeBytes);
    const numericStatus = diagnostic ? "DIAGNOSTIC_ONLY" : injectLeak ? "CONTROL_ONLY" : status;
    Object.assign(result, { after, growth, stateErrors, retention, numericStatus, nativeGrowth, coverage: diagnostic ? "separate heap diagnostic; not numeric acceptance evidence" : result.coverage });
    scroller?.verify();
    if (stateErrors.length) throw new Error(stateErrors.join("\n"));
    completeMemoryAudit(result);
    // This counter/diagnostic run supplies no L1/L2 evidence. Do not infer leak absence.
    const artifact = createMemoryArtifactKey({ sources: before, buildMode, browser: result.browser, runtime, browserBundles, servedScripts: actualServedScripts });
    Object.assign(result, { verdict: evaluateMemoryVerdict({
      artifact,
      requiredNumeric: [`${scenario}-${repeat}`], requiredCoverage: [
        { id: "product-lifetime", layer: "lifetime", phase: "retired", target: scenario, expectation: "released" },
        { id: "active-cleanup", layer: "integration", phase: "retired", target: scenario, expectation: "responsibility-satisfied" },
      ],
      numeric: [{ id: `${scenario}-${repeat}`, artifact,
        status: diagnostic || injectLeak ? "NOT_RUN" : status, evidence: path.join(directory, "result.json"),
        failedMetrics: [...new Set(growth.map(item => item.metric))] }],
      // 주입 대조는 별도 실행이므로 전체 결과를 모을 때 연결한다.
      retention: [{ id: `${scenario}-${repeat}`, artifact, status: diagnostic || injectLeak ? "NOT_RUN" : retention.status,
        control: "NOT_RUN", evidence: path.join(directory, "result.json") }],
      coverage: [], lifetimeObservation: "NOT_ASSESSED", defectAttribution: "UNATTRIBUTED", defects: [],
    }) });
    await persist();
    await testInfo.attach(`${scenario}-${repeat}-${injectLeak ? `injected-leak-${injectLeak}` : diagnostic ? "heap" : "counter"}`, { path: path.join(directory, "result.json"), contentType: "application/json" });
    return { growth, nativeGrowth, retention, directory };
  } catch (error) {
    const { failures: growth, stateErrors } = compareMemoryCheckpoints(measurements);
    const retention = assessMemoryRetention(measurements, judgeBytes);
    Object.assign(result, {
      // 중단된 실행은 증가가 없어도 합격 근거가 아니다.
      completed: false, executionError: String(error), growth, stateErrors,
      retention: retention.failures.length ? retention : { ...retention, status: "INVALID", errors: [...retention.errors, String(error)] },
      numericStatus: diagnostic ? "DIAGNOSTIC_ONLY" : injectLeak ? "CONTROL_ONLY" : growth.length ? "FAIL" : "INVALID",
    });
    await persist();
    await testInfo.attach(`${scenario}-${repeat}-incomplete`, { path: path.join(directory, "result.json"), contentType: "application/json" });
    throw error;
  } finally {
    servedScripts.dispose();
    await workload?.dispose();
    scroller?.dispose();
    await session?.detach();
    await processSession?.detach();
    await browser.close();
  }
}

/** 2% 초과는 result.json과 요약에 남기고, 합격은 보유 기준으로 판정한다. */
export function expectMemoryRetention({ retention, growth, directory }: Pick<Awaited<ReturnType<typeof runSustainedMemory>>, "retention" | "growth" | "directory">) {
  if (growth.length) console.warn(`2% 조사 신호 초과 (${directory}): ${JSON.stringify(growth)}`);
  expect(retention.status, JSON.stringify({ directory, retention, growth }, null, 2)).toBe(retention.judgeBytes ? "PASS" : "NOT_RUN");
}
