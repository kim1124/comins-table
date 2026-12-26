import { describe, expect, it } from "vitest";
import { assessLongRunHeap, assessLongRunLatency, closeLongRunPage, readLongRunReload, computeAutoHeightLatency, computeScrollLatency, explainUnmeasured, finalizeLongRunVerdict, findBundleProblem, findPowerProblems, findTrialDefects, longRunLatencyNames, longRunPowerUnavailable, longRunQuantile, parseTrialMs, readLongRunOptions } from "./playwright/helpers/memory-long-run";

const minute = 60_000, forty = 40 * minute, sixty = 60 * minute;
const heapRun = (heap: (index: number) => number, extra: (index: number) => Partial<{ nodes: number; listeners: number }> = () => ({})) =>
  Array.from({ length: 480 }, (_, index) => ({ at: index * 5000, heap: heap(index), nodes: 800, listeners: 200, ...extra(index) }));
const latencyRun = (total: (index: number) => number) => Array.from({ length: 720 }, (_, index) => ({ at: index * 5000, latencies: { sort: total(index), scroll: 200 } }));
const names = ["sort", "scroll"] as const;

describe("long-run memory verdict", () => {
  it("passes a flat heap with a single low sample", () => {
    expect(assessLongRunHeap(heapRun(index => index === 3 ? 6_700_000 : 6_722_508), forty, forty)).toMatchObject({ status: "PASS", counts: [120, 120, 120], levels: { median: { growth: 0 } } });
  });
  it("fails a slow leak that stays below one percent", () => {
    const result = assessLongRunHeap(heapRun(index => 6_722_508 + index * 80), forty, forty);
    expect(result).toMatchObject({ status: "FAIL", failures: ["heap-slope-low", "heap-slope"] });
    expect(result.levels?.median?.slopes).toEqual([80, 80]);
  });
  // 이전 렌더 한 세대가 남거나 풀리면 구간 전체의 힙이 함께 움직여 누수를 가린다.
  it.each([
    ["a higher first window", (index: number) => index * 80 + (index < 120 ? 8_700 : 0)],
    ["a lower last window", (index: number) => index * 80 - (index >= 360 ? 8_700 : 0)],
    ["a larger first-window level", (index: number) => index * 100 + (index < 120 ? 14_000 : 0)],
  ])("does not pass a leak hidden by %s", (_, heap) => {
    expect(assessLongRunHeap(heapRun(index => 6_722_508 + heap(index)), forty, forty).status).toBe("REVIEW");
  });
  it("fails a leak when the high level disappears halfway through", () => {
    const heap = (index: number) => 6_722_508 + index * 80 + (index < 240 && index % 3 ? 14_000 : 0);
    expect(assessLongRunHeap(heapRun(heap), forty, forty)).toMatchObject({ status: "FAIL", failures: ["heap-slope-low"] });
  });
  it("passes two flat levels", () => {
    expect(assessLongRunHeap(heapRun(index => 6_722_508 + (index % 3 ? 8_700 : 0)), forty, forty).status).toBe("PASS");
  });
  it("passes growth that stops after the first segment and stays within one percent", () => {
    expect(assessLongRunHeap(heapRun(index => 6_722_508 + Math.min(index, 150) * 100), forty, forty)).toMatchObject({ status: "PASS" });
  });
  it("fails more than one percent even when only one segment grows", () => {
    expect(assessLongRunHeap(heapRun(index => index < 200 ? 6_722_508 : 6_822_508), forty, forty)).toMatchObject({ status: "FAIL", failures: ["heap-growth-low", "heap-growth"] });
  });
  it("fails accumulating nodes and listeners", () => {
    expect(assessLongRunHeap(heapRun(() => 6_722_508, index => ({ nodes: 800 + Math.floor(index / 100) })), forty, forty)).toMatchObject({ status: "FAIL", failures: ["nodes"] });
    expect(assessLongRunHeap(heapRun(() => 6_722_508, index => ({ listeners: 200 + Math.floor(index / 100) })), forty, forty)).toMatchObject({ status: "FAIL", failures: ["listeners"] });
  });
  it("detects node growth behind a single first-window spike", () => {
    const run = heapRun(() => 6_722_508, index => ({ nodes: 800 + Math.floor(index / 10) + (index === 5 ? 60 : 0) }));
    expect(assessLongRunHeap(run, forty, forty)).toMatchObject({ status: "FAIL", failures: ["nodes"] });
  });
  it("treats exactly one percent growth as within the limit", () => {
    const heap = (index: number) => index < 120 ? 1_000_000 : index < 240 ? 1_005_000 : 1_010_000;
    expect(assessLongRunHeap(heapRun(heap), forty, forty).status).toBe("PASS");
    expect(assessLongRunHeap(heapRun(index => heap(index) + (index >= 240 ? 1 : 0)), forty, forty)).toMatchObject({ status: "FAIL", failures: ["heap-growth-low", "heap-growth"] });
  });
  // 낮은 수준이 구간 표본의 10%에 못 미치면 10% 분위수가 높은 수준으로 올라가 누수를 가린다.
  it("does not pass a leak that only the repeated low level shows", () => {
    const heap = (index: number) => index % 20 === 0 ? 6_680_000 + index * 80 : 6_725_000;
    const result = assessLongRunHeap(heapRun(heap), forty, forty);
    expect(result).toMatchObject({ status: "REVIEW", reviews: ["heap-slope-floor"] });
    expect(result.levels?.floor?.slopes).toEqual([80, 80]);
  });
  // 저점이 구간 안 서로 다른 위치에 나오면 구간 중앙 거리로 나눈 기울기는 실제 증가를 희석한다.
  it("measures the floor slope between the floor samples themselves", () => {
    const low = new Set([118, 119, 298, 299, 360, 361]);
    const result = assessLongRunHeap(heapRun(index => low.has(index) ? 6_680_000 + index * 80 : 6_725_000), forty, forty);
    expect(result).toMatchObject({ status: "REVIEW", reviews: ["heap-slope-floor"] });
    expect(result.levels?.floor?.slopes[1]).toBe(80);
  });
  it("does not pass a low-level leak when the middle window has only one low sample", () => {
    const heap = (index: number) => index % 20 === 0 && (index <= 180 || index >= 300) ? 6_680_000 + index * 80 : 6_725_000;
    const result = assessLongRunHeap(heapRun(heap), forty, forty);
    expect(result).toMatchObject({ status: "REVIEW", reviews: ["heap-slope-floor"] });
    expect(result.levels?.floor).toMatchObject({ average: 80, minimums: [6_680_000, 6_694_400, 6_708_800] });
  });
  // 저점이 드물어 중앙값과 10% 분위수에는 보이지 않고, 기울기도 주기당 50B 이하인 증가.
  it("reviews floor growth above one percent, but not exactly one percent", () => {
    const lows = [1_000_000, 1_005_000, 1_010_000];
    const run = (last: number) => heapRun(index => index % 60 === 0 ? [lows[0]!, lows[1]!, lows[1]!, last][Math.floor(index / 120)]! : 1_100_000);
    expect(assessLongRunHeap(run(lows[2]!), forty, forty)).toMatchObject({ status: "PASS", reviews: [] });
    expect(assessLongRunHeap(run(lows[2]! + 1), forty, forty)).toMatchObject({ status: "REVIEW", reviews: ["heap-growth-floor"] });
  });
  it("ignores a single deep dip in a later window", () => {
    expect(assessLongRunHeap(heapRun(index => index === 200 ? 6_690_000 : 6_722_508), forty, forty).status).toBe("PASS");
  });
  it("does not pass a short, sparse, or invalid run", () => {
    expect(assessLongRunHeap(heapRun(() => 1), forty - 1, forty).status).toBe("INVALID");
    expect(assessLongRunHeap(heapRun(() => 1).filter((_, index) => index % 3 === 0), forty, forty).status).toBe("INVALID");
    expect(assessLongRunHeap(heapRun(index => index === 9 ? Number.NaN : 1), forty, forty).status).toBe("INVALID");
    expect(assessLongRunHeap(heapRun(() => 0), forty, forty).status).toBe("INVALID");
    expect(assessLongRunHeap(heapRun(() => 1).reverse(), forty, forty).status).toBe("INVALID");
    expect(assessLongRunHeap(heapRun(() => 1), forty, 10 * minute).status).toBe("INVALID");
    expect(assessLongRunHeap(heapRun(() => 1), Number.NaN, forty).status).toBe("INVALID");
  });
});

describe("long-run latency verdict", () => {
  it("compares the first and last ten-minute p95", () => {
    expect(assessLongRunLatency(latencyRun(() => 500), sixty, sixty, names)).toMatchObject({ status: "PASS", interactions: { total: { growth: 0 } } });
    expect(assessLongRunLatency(latencyRun(index => 500 + index * 0.05), sixty, sixty, names).status).toBe("PASS");
    expect(assessLongRunLatency(latencyRun(index => 500 + index * 0.2), sixty, sixty, names)).toMatchObject({ status: "FAIL", failures: ["total", "sort"] });
  });
  it("fails one slower interaction that the total hides, but ignores sub-millisecond noise", () => {
    expect(assessLongRunLatency(latencyRun(index => index < 360 ? 10 : 13), sixty, sixty, names)).toMatchObject({ status: "FAIL", failures: ["sort"] });
    expect(assessLongRunLatency(latencyRun(index => index < 360 ? 2 : 2.9), sixty, sixty, names).status).toBe("PASS");
  });
  it("does not pass a run with a missing interaction", () => {
    const run = latencyRun(() => 500);
    expect(assessLongRunLatency([...run.slice(0, -1), { at: 719 * 5000, latencies: { scroll: 200 } as never }], sixty, sixty, names).status).toBe("INVALID");
    expect(assessLongRunLatency(run.map(({ at }) => ({ at, latencies: {} })), sixty, sixty, names).status).toBe("INVALID");
  });
  // 필수 조작은 첫 표본이 아니라 미리 정한 목록이다.
  it("requires the fixed interaction list in every sample", () => {
    const run = latencyRun(() => 500);
    expect(assessLongRunLatency(run.map(({ at, latencies }) => ({ at, latencies: { sort: latencies.sort } })), sixty, sixty, names)).toMatchObject({ status: "INVALID" });
    expect(assessLongRunLatency(run.map(({ at, latencies }) => ({ at, latencies: { ...latencies, extra: 1 } })), sixty, sixty, names).status).toBe("INVALID");
    expect(assessLongRunLatency(run.map(({ at }) => ({ at, latencies: Object.create({ sort: 500, scroll: 200 }) })), sixty, sixty, names).status).toBe("INVALID");
    for (const list of [[], ["sort", "sort"], ["sort", "total"]]) expect(assessLongRunLatency(run, sixty, sixty, list).status).toBe("INVALID");
  });
  it("treats exactly ten percent growth as within the limit", () => {
    expect(assessLongRunLatency(latencyRun(index => index < 360 ? 100 : 110), sixty, sixty, names).status).toBe("PASS");
    expect(assessLongRunLatency(latencyRun(index => index < 360 ? 100 : 111), sixty, sixty, names)).toMatchObject({ status: "FAIL", failures: ["sort"] });
  });
  it("fixes twelve measured interactions", () => {
    expect(longRunLatencyNames).toHaveLength(12);
    expect(new Set(longRunLatencyNames).size).toBe(12);
    expect(longRunLatencyNames).not.toContain("total");
  });
  it("uses the nearest-rank quantile", () => {
    expect(longRunQuantile([4, 1, 3, 2], 0.5)).toBe(2);
    expect(longRunQuantile([1, 2, 3], 1)).toBe(3);
  });
});

it("reports broken power and thermal conditions", () => {
  const normal = "Now drawing from 'AC Power'\nNote: No thermal warning level has been recorded\nNote: No performance warning level has been recorded";
  expect(findPowerProblems(normal)).toEqual([]);
  expect(findPowerProblems(normal.replace("AC Power", "Battery Power"))).toEqual(["Not on AC power"]);
  expect(findPowerProblems(`${normal}\nCPU_Speed_Limit \t= 70`)).toEqual(["CPU speed limited to 70%"]);
  expect(findPowerProblems(`${normal}\nCPU_Speed_Limit = 100`)).toEqual([]);
  expect(findPowerProblems(`${normal}\nCPU_Scheduler_Limit = 50`)).toEqual(["CPU scheduler limited to 50%"]);
  expect(findPowerProblems("Now drawing from 'AC Power'")).toEqual(["Thermal state unknown"]);
  // 숫자로 읽을 수 없는 제한 값은 정상이 아니다.
  expect(findPowerProblems(`${normal}\nCPU_Speed_Limit = 100abc`)).toEqual(["CPU limit unreadable"]);
  expect(findPowerProblems(`${normal}\nCPU_Speed_Limit = unavailable`)).toEqual(["CPU limit unreadable"]);
  expect(findPowerProblems(`${normal}\nCPU_Scheduler_Limit = `)).toEqual(["CPU limit unreadable"]);
  expect(findPowerProblems(`${normal}\nCPU_Speed_Limit`)).toEqual(["CPU limit unreadable"]);
  expect(findPowerProblems(`${normal}\nCPU_Speed_Limit 100`)).toEqual(["CPU limit unreadable"]);
  // 표기의 대소문자가 달라도 제한 값을 놓치지 않는다.
  expect(findPowerProblems("Now drawing from 'AC Power'\ncpu_speed_limit = 50")).toEqual(["CPU speed limited to 50%"]);
  expect(findPowerProblems(`${longRunPowerUnavailable} pmset -g therm: timeout`)).toEqual(["Power state unavailable"]);
});

describe("long-run final verdict", () => {
  const pass = { status: "PASS" as const, errors: [] as string[], failures: [] as string[] };
  const power = ["Now drawing from 'AC Power'\nNote: No thermal warning level has been recorded"];
  const samples = (latencies: Record<string, number>) => [{ at: 0, latencies }, { at: 5000, latencies }];
  const finished = { reloaded: false, warmupProblems: [], pageErrors: [] };
  it.each([
    ["an aborted run", { aborted: "click failed" }, "Run aborted: click failed"],
    ["an aborted run without a message", { aborted: "" }, "Run aborted: no message"],
    ["a reloaded document", { reloaded: true }, "The document reloaded"],
    ["a page that does not answer", { reloaded: undefined }, "The page did not answer after the run"],
    ["changed bundles", { bundleProblem: "bundle changed" }, "bundle changed"],
    ["an unmeasured warmup", { warmupProblems: ["warmup sort: timeout"] }, "Unmeasured interaction during warmup: warmup sort: timeout"],
    ["a failed cleanup", { cleanupProblem: "Page cleanup failed: closed" }, "Page cleanup failed: closed"],
    ["a page error after the last cycle", { pageErrors: ["late"] }, "1 page errors"],
  ])("does not pass %s", (_, problem, error) => {
    expect(finalizeLongRunVerdict({ assessed: pass, power, trial: false, samples: samples({ sort: 1, scroll: 2 }), names, run: { ...finished, ...problem } })).toMatchObject({ status: "INVALID", errors: [error] });
  });
  it("keeps a complete run", () => {
    expect(finalizeLongRunVerdict({ assessed: pass, power, trial: false, samples: samples({ sort: 1, scroll: 2 }), names, run: finished })).toMatchObject({ status: "PASS" });
  });
  it("never records a trial as evidence", () => {
    expect(finalizeLongRunVerdict({ assessed: pass, power, trial: true, samples: samples({ sort: 1, scroll: 2 }), names, run: finished })).toMatchObject({ status: "INVALID", errors: ["Trial run is not evidence"] });
    expect(finalizeLongRunVerdict({ assessed: { ...pass, status: "FAIL", failures: ["heap-slope"] }, power, trial: true, samples: samples({ sort: 1, scroll: 2 }), names, run: finished }).status).toBe("INVALID");
  });
  it("invalidates heap runs with incomplete or unmeasurable interactions", () => {
    expect(finalizeLongRunVerdict({ assessed: pass, power, trial: false, samples: samples({ sort: 1 }), names, run: finished }).status).toBe("INVALID");
    expect(finalizeLongRunVerdict({ assessed: pass, power, trial: false, samples: samples({ sort: Number.NaN, scroll: 2 }), names, run: finished }).status).toBe("INVALID");
  });
  it("invalidates broken or unreadable power state", () => {
    expect(finalizeLongRunVerdict({ assessed: pass, power: [...power, `${longRunPowerUnavailable} pmset -g batt: failed`], trial: false, samples: samples({ sort: 1, scroll: 2 }), names, run: finished })).toMatchObject({ status: "INVALID", errors: ["Power state unavailable"] });
  });
  it("invalidates a run without any power record or interaction sample", () => {
    expect(finalizeLongRunVerdict({ assessed: pass, power: [], trial: false, samples: samples({ sort: 1, scroll: 2 }), names, run: finished })).toMatchObject({ status: "INVALID", errors: ["Power state unavailable"] });
    expect(finalizeLongRunVerdict({ assessed: pass, power, trial: false, samples: [], names, run: finished })).toMatchObject({ status: "INVALID", errors: ["No interaction sample"] });
  });
  it("reports bundles that changed or cannot be read", () => {
    expect(findBundleProblem({ a: 1 }, () => ({ a: 1 }))).toBeUndefined();
    expect(findBundleProblem({ a: 1 }, () => ({ a: 2 }))).toBe("Bundle files changed during the run");
    expect(findBundleProblem({ a: 1 }, () => { throw new Error("ENOENT"); })).toBe("Bundle files unreadable after the run: ENOENT");
  });
});

describe("long-run cleanup", () => {
  it("keeps a page error that arrives while the page closes", async () => {
    const errors: string[] = [];
    const closed = await closeLongRunPage(errors, async () => { await Promise.resolve(); errors.push("late"); }, 1_000);
    expect(closed).toEqual({ pageErrors: ["late"], problem: undefined });
    errors.push("after close");
    expect(closed.pageErrors).toEqual(["late"]);
  });
  it("tells a page that does not answer from a reloaded one", async () => {
    expect(await readLongRunReload(async () => 1, 1, 1_000)).toBe(false);
    expect(await readLongRunReload(async () => 2, 1, 1_000)).toBe(true);
    expect(await readLongRunReload(() => Promise.reject(new Error("closed")), 1, 1_000)).toBeUndefined();
    expect(await readLongRunReload(() => new Promise(() => {}), 1, 5)).toBeUndefined();
  });
  it("reports a cleanup that fails or does not end", async () => {
    expect(await closeLongRunPage(["early"], () => Promise.reject(new Error("closed")), 1_000)).toEqual({ pageErrors: ["early"], problem: "Page cleanup failed: closed" });
    expect(await closeLongRunPage([], () => new Promise(() => {}), 5)).toEqual({ pageErrors: [], problem: "Page cleanup failed: timed out after 5ms" });
  });
});

describe("long-run trial", () => {
  it("allows only the reasons a short trial on this machine must have", () => {
    const expected = ["Elapsed 60000ms is shorter than 2400000ms", "Window 1 has only 12 samples", "Trial run is not evidence", "Power state unavailable", ...findPowerProblems("Now drawing from 'Battery Power'\nCPU_Speed_Limit = 70\nCPU_Scheduler_Limit = x"), ...findPowerProblems("Now drawing from 'AC Power'"), ...findPowerProblems("Now drawing from 'AC Power'\nthermal warning level is 1")];
    expect(findTrialDefects(expected)).toEqual([]);
  });
  it.each(["No interaction sample", "Invalid sample value", "Sample times must increase", "Required time cannot hold three windows", "1 samples have an unmeasured interaction", "2 samples do not match the interaction list", "Run aborted: click failed", "The document reloaded", "The page did not answer after the run", "Page cleanup failed: closed", "1 page errors", "Unmeasured interaction during warmup: warmup sort: timeout", "Bundle files changed during the run"])("does not hide %s", error => {
    expect(findTrialDefects(["Trial run is not evidence", error])).toEqual([error]);
  });
  it("accepts only a finite positive trial time", () => {
    expect(parseTrialMs(undefined)).toBeUndefined();
    expect(parseTrialMs("60000")).toBe(60_000);
    for (const value of ["", "0", "-1", "abc", "Infinity"]) expect(() => parseTrialMs(value)).toThrow("MEMORY_LONG_TRIAL_MS");
  });
  // 일반 E2E와 test:perf도 이 spec을 읽는다. 장시간 시험을 켜지 않았으면 남아 있는 예행 값으로 수집이 실패하지 않아야 한다.
  it("reads the trial time only when the long run is enabled", () => {
    for (const value of [undefined, "", "0", "abc", "60000"]) {
      expect(readLongRunOptions({ MEMORY_LONG_TRIAL_MS: value })).toEqual({ enabled: false, trialMs: undefined });
      expect(readLongRunOptions({ MEMORY_LONG_RUN: "0", MEMORY_LONG_TRIAL_MS: value })).toEqual({ enabled: false, trialMs: undefined });
    }
    expect(readLongRunOptions({ MEMORY_LONG_RUN: "1" })).toEqual({ enabled: true, trialMs: undefined });
    expect(readLongRunOptions({ MEMORY_LONG_RUN: "1", MEMORY_LONG_TRIAL_MS: "60000" })).toEqual({ enabled: true, trialMs: 60_000 });
    for (const value of ["", "0"]) expect(() => readLongRunOptions({ MEMORY_LONG_RUN: "1", MEMORY_LONG_TRIAL_MS: value })).toThrow("MEMORY_LONG_TRIAL_MS");
  });
});

describe("long-run interaction boundaries", () => {
  // 렌더한 행 범위(행 수:마지막 행 index). 크기 변화가 전달된 시점과 끝난 시점을 비교한다.
  const moved = { windowAtResize: "18:17", windowAtEnd: "16:15", viewportKept: true };
  const still = { windowAtResize: "18:17", windowAtEnd: "18:17", viewportKept: true };
  it("names the interaction behind every unusable value", () => {
    const explain = (latencies: Record<string, number>, reasons: Record<string, string> = {}, finished = true) => explainUnmeasured({ latencies, reasons, names, finished });
    expect(explain({ sort: 1, scroll: 2 })).toEqual({});
    expect(explain({ sort: 0, scroll: -1 })).toEqual({ sort: "latency is not a positive number", scroll: "latency is not a positive number" });
    expect(explain({ sort: Number.NaN, scroll: 2 }, { sort: "did not settle" })).toEqual({ sort: "did not settle" });
    expect(explain({ sort: 1, extra: 1 })).toEqual({ scroll: "not measured", extra: "not in the interaction list" });
    // 도중에 끊긴 주기는 실행하지 못한 조작을 누락으로 적지 않는다.
    expect(explain({ sort: 0 }, {}, false)).toEqual({ sort: "latency is not a positive number" });
  });
  it("adds the scroll assignment to the work after the native scroll", () => {
    expect(computeScrollLatency({ start: 0, acted: 0.1, nativeScrollAt: 16.7, end: 22.5, commitsAtActed: 0, commitsAtScroll: 0 }).value).toBeCloseTo(5.9);
  });
  it("does not subtract a wait that held product work", () => {
    expect(computeScrollLatency({ start: 0, acted: 0.1, nativeScrollAt: 16.7, end: 22.5, commitsAtActed: 0, commitsAtScroll: 1 })).toMatchObject({ value: Number.NaN, reason: "commit before native scroll" });
    expect(computeScrollLatency({ start: 0, acted: 0.1, end: 22.5, commitsAtActed: 0 }).value).toBeNaN();
    expect(computeScrollLatency({ start: 0, acted: 0.1, nativeScrollAt: 23, end: 22.5, commitsAtActed: 0, commitsAtScroll: 0 }).value).toBeNaN();
  });
  // 브라우저 시계가 뭉개져 대기 구간의 길이가 0으로 보여도 그 사이의 커밋은 순서로 드러난다.
  it("finds a commit in the wait even when the clock does not advance", () => {
    expect(computeScrollLatency({ start: 100, acted: 100, nativeScrollAt: 100, end: 105, commitsAtActed: 2, commitsAtScroll: 3 })).toMatchObject({ value: Number.NaN, reason: "commit before native scroll" });
    expect(computeScrollLatency({ start: 100, acted: 100, nativeScrollAt: 100, end: 105, commitsAtActed: 2, commitsAtScroll: 2 }).value).toBe(5);
  });
  it("ends automatic height at the last commit after the row resize", () => {
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 1, commits: [4.2, 7.5, 8.4], ...moved, settled: true }).value).toBe(8.4);
  });
  // 브라우저 시계가 뭉개지면 크기 변화와 그 뒤 커밋의 시각이 같을 수 있다.
  it("finds the commit after the row resize even when the clock does not advance", () => {
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 1, commits: [4.7, 4.7], ...moved, settled: true }).value).toBe(4.7);
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 2, commits: [4.7, 4.7], ...moved, settled: true })).toMatchObject({ value: Number.NaN, reason: "no commit after the row resize" });
  });
  it("does not accept an automatic height run the table did not re-measure", () => {
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 79.2, commitsAtResize: 1, commits: [4.2, 7.5], ...moved, settled: true })).toMatchObject({ value: Number.NaN, reason: "row height did not change" });
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commits: [4.2, 7.5], ...moved, settled: true }).value).toBeNaN();
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 1, commits: [4.2, 7.5], ...moved, settled: false })).toMatchObject({ value: Number.NaN, reason: "table did not settle" });
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 1, commits: [4.2], ...moved, settled: true }).value).toBeNaN();
    // 앞 단계가 빠져 멈추지 못한 실행은 그 단계를 사유로 남긴다.
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 79, commits: [4.2], ...still, settled: false }).reason).toBe("row height did not change");
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commits: [4.2], ...still, settled: false }).reason).toBe("row resize not observed");
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 1, commits: [4.2], ...still, settled: false }).reason).toBe("no commit after the row resize");
    // 다른 컴포넌트의 커밋만 있고 Table의 가상 범위가 바뀌지 않았으면 높이 반영을 확인한 것이 아니다.
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 1, commits: [4.2, 7.5], ...still, settled: true })).toMatchObject({ value: Number.NaN, reason: "table window did not change" });
    // 스크롤이나 뷰포트 크기가 바뀌었으면 행 범위의 변화가 높이 반영 때문인지 알 수 없다.
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 1, commits: [4.2, 7.5], ...moved, viewportKept: false, settled: true })).toMatchObject({ value: Number.NaN, reason: "table window did not change" });
  });
  // 클릭 전 범위가 18:17이어도, 크기 변화 전에 이미 16:15로 바뀌었으면 그 뒤 커밋은 높이를 반영한 것이 아니다.
  it("does not accept a table window that moved before the row resize", () => {
    expect(computeAutoHeightLatency({ start: 0, h0: 79, h1: 139, commitsAtResize: 1, commits: [4.2, 7.5], windowAtResize: "16:15", windowAtEnd: "16:15", viewportKept: true, settled: true })).toMatchObject({ value: Number.NaN, reason: "table window did not change" });
  });
  it("does not turn broken timestamps or commit counts into a latency", () => {
    const scroll = { start: 100, acted: 100, nativeScrollAt: 100, end: 120, commitsAtActed: 0, commitsAtScroll: 0 };
    expect(computeScrollLatency(scroll).value).toBe(20);
    for (const broken of [{ acted: 90 }, { acted: Number.NaN }, { start: Number.NaN }, { start: -Infinity }, { start: Infinity }]) expect(computeScrollLatency({ ...scroll, ...broken })).toEqual({ value: Number.NaN, reason: "invalid scroll start" });
    const height = { start: 0, h0: 79, h1: 139, commitsAtResize: 0, commits: [4.2, 7.5], ...moved, settled: true };
    expect(computeAutoHeightLatency(height).value).toBe(7.5);
    for (const commitsAtResize of [-1, Number.NaN, 0.5, Infinity]) expect(computeAutoHeightLatency({ ...height, commitsAtResize })).toEqual({ value: Number.NaN, reason: "invalid commit count at the row resize" });
    // 행 범위를 기록하지 못했으면 끝난 시점과 다르다고 볼 수 없다.
    expect(computeAutoHeightLatency({ ...height, windowAtResize: undefined })).toEqual({ value: Number.NaN, reason: "row resize not observed" });
    for (const start of [Number.NaN, -Infinity, Infinity]) expect(computeAutoHeightLatency({ ...height, start })).toEqual({ value: Number.NaN, reason: "invalid automatic height start" });
  });
});
