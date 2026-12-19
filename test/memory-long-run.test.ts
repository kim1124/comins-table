import { describe, expect, it } from "vitest";
import { assessLongRunHeap, assessLongRunLatency, longRunQuantile } from "./playwright/helpers/memory-long-run";

const minute = 60_000, forty = 40 * minute, sixty = 60 * minute;
const heapRun = (heap: (index: number) => number, extra: (index: number) => Partial<{ nodes: number; listeners: number }> = () => ({})) =>
  Array.from({ length: 480 }, (_, index) => ({ at: index * 5000, heap: heap(index), nodes: 800, listeners: 200, ...extra(index) }));
const latencyRun = (total: (index: number) => number) => Array.from({ length: 720 }, (_, index) => ({ at: index * 5000, total: total(index) }));

describe("long-run memory verdict", () => {
  it("passes a flat heap with a single low sample", () => {
    expect(assessLongRunHeap(heapRun(index => index === 3 ? 6_700_000 : 6_722_508), forty, forty)).toMatchObject({ status: "PASS", counts: [120, 120, 120], growth: 0 });
  });
  it("fails a slow leak that stays below one percent", () => {
    const result = assessLongRunHeap(heapRun(index => 6_722_508 + index * 80), forty, forty);
    expect(result).toMatchObject({ status: "FAIL", failures: ["heap-slope"] });
    expect(result.slopes).toEqual([80, 80]);
  });
  it("passes growth that stops after the first segment and stays within one percent", () => {
    expect(assessLongRunHeap(heapRun(index => 6_722_508 + Math.min(index, 200) * 100), forty, forty)).toMatchObject({ status: "PASS" });
  });
  it("fails more than one percent even when only one segment grows", () => {
    expect(assessLongRunHeap(heapRun(index => index < 200 ? 6_722_508 : 6_822_508), forty, forty)).toMatchObject({ status: "FAIL", failures: ["heap-growth"] });
  });
  it("fails accumulating nodes and listeners", () => {
    expect(assessLongRunHeap(heapRun(() => 6_722_508, index => ({ nodes: 800 + Math.floor(index / 100) })), forty, forty)).toMatchObject({ status: "FAIL", failures: ["nodes"] });
    expect(assessLongRunHeap(heapRun(() => 6_722_508, index => ({ listeners: 200 + Math.floor(index / 100) })), forty, forty)).toMatchObject({ status: "FAIL", failures: ["listeners"] });
  });
  it("does not pass a short, sparse, or invalid run", () => {
    expect(assessLongRunHeap(heapRun(() => 1), forty - 1, forty).status).toBe("INVALID");
    expect(assessLongRunHeap(heapRun(() => 1).filter((_, index) => index % 3 === 0), forty, forty).status).toBe("INVALID");
    expect(assessLongRunHeap(heapRun(index => index === 9 ? Number.NaN : 1), forty, forty).status).toBe("INVALID");
  });
});

describe("long-run latency verdict", () => {
  it("compares the first and last ten-minute p95", () => {
    expect(assessLongRunLatency(latencyRun(() => 500), sixty, sixty)).toMatchObject({ status: "PASS", growth: 0 });
    expect(assessLongRunLatency(latencyRun(index => 500 + index * 0.05), sixty, sixty).status).toBe("PASS");
    expect(assessLongRunLatency(latencyRun(index => 500 + index * 0.1), sixty, sixty)).toMatchObject({ status: "FAIL", failures: ["latency-p95"] });
  });
  it("uses the nearest-rank quantile", () => {
    expect(longRunQuantile([4, 1, 3, 2], 0.5)).toBe(2);
    expect(longRunQuantile([1, 2, 3], 1)).toBe(3);
  });
});
