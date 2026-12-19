import { describe, expect, it } from "vitest";
import { assessLongRunHeap, assessLongRunLatency, findPowerProblems, longRunQuantile } from "./playwright/helpers/memory-long-run";

const minute = 60_000, forty = 40 * minute, sixty = 60 * minute;
const heapRun = (heap: (index: number) => number, extra: (index: number) => Partial<{ nodes: number; listeners: number }> = () => ({})) =>
  Array.from({ length: 480 }, (_, index) => ({ at: index * 5000, heap: heap(index), nodes: 800, listeners: 200, ...extra(index) }));
const latencyRun = (total: (index: number) => number) => Array.from({ length: 720 }, (_, index) => ({ at: index * 5000, latencies: { sort: total(index), scroll: 200 } }));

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
    expect(assessLongRunLatency(latencyRun(() => 500), sixty, sixty)).toMatchObject({ status: "PASS", interactions: { total: { growth: 0 } } });
    expect(assessLongRunLatency(latencyRun(index => 500 + index * 0.05), sixty, sixty).status).toBe("PASS");
    expect(assessLongRunLatency(latencyRun(index => 500 + index * 0.2), sixty, sixty)).toMatchObject({ status: "FAIL", failures: ["total", "sort"] });
  });
  it("fails one slower interaction that the total hides, but ignores sub-millisecond noise", () => {
    expect(assessLongRunLatency(latencyRun(index => index < 360 ? 10 : 13), sixty, sixty)).toMatchObject({ status: "FAIL", failures: ["sort"] });
    expect(assessLongRunLatency(latencyRun(index => index < 360 ? 2 : 2.9), sixty, sixty).status).toBe("PASS");
  });
  it("does not pass a run with a missing interaction", () => {
    const run = latencyRun(() => 500);
    expect(assessLongRunLatency([...run.slice(0, -1), { at: 719 * 5000, latencies: { scroll: 200 } as never }], sixty, sixty).status).toBe("INVALID");
    expect(assessLongRunLatency(run.map(({ at }) => ({ at, latencies: {} })), sixty, sixty).status).toBe("INVALID");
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
});
