import { describe, expect, it } from "vitest";
import { assessMemoryRetention, compareMemoryCheckpoints, completeMemoryAudit, findMemoryGrowth, findMemoryStateFailures, findMemoryThresholdFailures, memoryAuditStatus } from "./playwright/helpers/memory-growth";

const point = (step: string, heap: number, nodes = 10) => ({ step, metrics: { heap, nodes } });

describe("diagnostic absolute memory growth", () => {
  it("rejects even one byte of growth", () => {
    expect(findMemoryGrowth([point("base", 1000), point("end", 1001)]))
      .toContainEqual({ step: "end", reference: "base", metric: "heap", before: 1000, after: 1001, delta: 1 });
  });
  it("detects a rebound below the original baseline", () => {
    expect(findMemoryGrowth([point("base", 100), point("lower", 90), point("rebound", 95)]))
      .toContainEqual({ step: "rebound", reference: "lower", metric: "heap", before: 90, after: 95, delta: 5 });
  });
  it("preserves intermediate growth even when the endpoint recovers", () => {
    expect(findMemoryGrowth([point("base", 100), point("middle", 101), point("end", 100)]))
      .toContainEqual({ step: "middle", reference: "base", metric: "heap", before: 100, after: 101, delta: 1 });
  });
  it("checks every metric without trading decreases against increases", () => {
    expect(findMemoryGrowth([point("base", 100), point("end", 90, 11)]))
      .toContainEqual({ step: "end", reference: "base", metric: "nodes", before: 10, after: 11, delta: 1 });
  });
  it("accepts equal or decreasing values", () => {
    expect(findMemoryGrowth([point("base", 100), point("middle", 100), point("end", 90, 9)])).toEqual([]);
  });
  it.each([NaN, Infinity, -1])("rejects invalid measurements %s", (value) => {
    expect(() => findMemoryGrowth([point("base", 100), point("end", value)])).toThrow();
  });
  it("rejects missing counters and insufficient evidence", () => {
    expect(() => findMemoryGrowth([point("base", 100), { step: "end", metrics: { heap: 100 } }])).toThrow();
    expect(() => findMemoryGrowth([point("base", 100)])).toThrow();
  });
});

const counters = (step: string, heap = 1000, nodes = 100, listeners = 100) => ({
  step, metrics: { jsHeapUsedSize: heap, nodes, jsEventListeners: listeners },
});

describe("0.2.4 DevTools two-percent contract", () => {
  it("does not leave completed evidence on browser errors even when numeric counters pass", () => {
    const result = { completed: true, errors: ["browser error"], numericStatus: "PASS" };
    expect(() => completeMemoryAudit(result)).toThrow(/browser error/u);
    expect(result.completed).toBe(false);
    expect(result.numericStatus).toBe("PASS");
  });
  it("separates completed execution from numeric failure", () => {
    const result = { completed: false, errors: [], numericStatus: "FAIL" };
    completeMemoryAudit(result);
    expect(result.completed).toBe(true);
    expect(result.numericStatus).toBe("FAIL");
  });
  it("keeps the earliest free baseline across an extra mounted baseline and a recovered endpoint", () => {
    const free = (step: string, heap: number) => ({ step, metrics: { ...counters(step, heap).metrics, tableRoots: 0, rows: 0 }, stateSignature: 'free' });
    const mounted = (step: string) => ({ step, metrics: { ...counters(step, 1000).metrics, tableRoots: 1, rows: 4 }, stateSignature: 'mounted' });
    expect(findMemoryStateFailures([free("free-first", 100), mounted("mounted-first"), free("later-baseline", 104),
      mounted("mounted-again"), free("middle", 104), free("recovered", 100)]))
      .toEqual([expect.objectContaining({ reference: "free-first", step: "later-baseline", delta: 4 }),
        expect.objectContaining({ reference: "free-first", step: "middle", delta: 4 })]);
  });
  it("rejects missing state or a missing second observation of one state", () => {
    expect(() => findMemoryStateFailures([counters("base"), counters("end")])).toThrow();
    expect(() => findMemoryStateFailures([
      { ...counters("free"), metrics: { ...counters("free").metrics, tableRoots: 0 } },
      { ...counters("mounted"), metrics: { ...counters("mounted").metrics, tableRoots: 1 } },
    ])).toThrow();
  });
  it("accepts all three counters at exactly two percent without requiring native evidence", () => {
    const failures = findMemoryThresholdFailures([counters("base"), counters("end", 1020, 102, 102)]);
    expect(failures).toEqual([]);
    expect(memoryAuditStatus(failures)).toBe("PASS");
  });
  it.each([
    [1021, 100, 100, "jsHeapUsedSize"],
    [900, 103, 100, "nodes"],
    [900, 90, 103, "jsEventListeners"],
  ] as const)("rejects a single counter over two percent (%s, %s, %s)", (heap, nodes, listeners, metric) => {
    const failures = findMemoryThresholdFailures([counters("base"), counters("end", heap, nodes, listeners)]);
    expect(failures).toEqual([expect.objectContaining({ metric, reference: "base", step: "end" })]);
    expect(memoryAuditStatus(failures)).toBe("FAIL");
  });
  it("preserves an intermediate failure after the endpoint recovers", () => {
    expect(findMemoryThresholdFailures([counters("base"), counters("middle", 1030), counters("end")]))
      .toEqual([expect.objectContaining({ metric: "jsHeapUsedSize", step: "middle", delta: 30 })]);
  });
  it("does not fail a rebound below the fixed baseline or changes to auxiliary counters", () => {
    const points = [
      { ...counters("base"), metrics: { ...counters("base").metrics, nativeBytes: 0 } },
      counters("lower", 500),
      { ...counters("end", 1010), metrics: { ...counters("end", 1010).metrics, nativeBytes: 999 } },
    ];
    expect(findMemoryThresholdFailures(points)).toEqual([]);
  });
  it("requires zero counters to remain zero and does not round small thresholds up", () => {
    expect(findMemoryThresholdFailures([counters("base", 0, 0, 1), counters("end", 0, 0, 1)])).toEqual([]);
    expect(findMemoryThresholdFailures([counters("base", 0, 0, 1), counters("end", 1, 1, 2)]))
      .toHaveLength(3);
  });
  it.each([NaN, Infinity, -1])("rejects invalid required measurements %s", value => {
    expect(() => findMemoryThresholdFailures([counters("base"), counters("end", value)])).toThrow();
  });
  it("rejects missing required counters and insufficient evidence", () => {
    expect(() => findMemoryThresholdFailures([counters("base"), { step: "end", metrics: { nodes: 100 } }])).toThrow();
    expect(() => findMemoryThresholdFailures([counters("base")])).toThrow();
  });
});

it("rejects mismatched mounted state and free checkpoints with business rows", () => {
  const point = (step: string, tableRoots: number, rows: number, stateSignature: string) => ({
    ...counters(step), metrics: { ...counters(step).metrics, tableRoots, rows }, stateSignature,
  });
  const baseline = [point("free-base", 0, 0, "/free"), point("mounted-base", 2, 60, "/table;scroll=0")];
  expect(() => findMemoryStateFailures([...baseline,
    point("mounted-checkpoint", 1, 24, "/table;scroll=500"), point("free-end", 0, 0, "/free"),
  ])).toThrow(/state/);
  expect(() => findMemoryStateFailures([...baseline,
    point("mounted-end", 2, 60, "/table;scroll=0"), point("free-checkpoint", 0, 30, "/free"),
  ])).toThrow(/state/);
});

it("rejects a mounted checkpoint on the free route while retaining an earlier numeric failure", () => {
  const free = { ...counters("free-base", 100), metrics: { ...counters("free-base", 100).metrics, tableRoots: 0, rows: 0 }, stateSignature: "/free", expectedState: "free" as const };
  const mounted = { ...counters("mounted-base", 100), metrics: { ...counters("mounted-base", 100).metrics, tableRoots: 1, rows: 4 }, stateSignature: "/table", expectedState: "mounted" as const };
  const result = compareMemoryCheckpoints([
    free, mounted, { ...mounted, step: "mounted-10", metrics: { ...mounted.metrics, jsHeapUsedSize: 103 } },
    { ...mounted, step: "mounted-50", metrics: { ...mounted.metrics, jsHeapUsedSize: NaN } },
    { ...free, step: "mounted-100", expectedState: "mounted" },
    { ...free, step: "free-end" },
  ]);
  expect(result.failures).toEqual([expect.objectContaining({ reference: "mounted-base", step: "mounted-10" })]);
  expect(result.stateErrors).toEqual([
    expect.stringContaining("mounted-100"),
    expect.stringContaining("Invalid or missing jsHeapUsedSize at mounted-50"),
  ]);
});

describe("retention criteria", () => {
  const series = (perCycle: number, extra: (index: number) => Partial<Record<"nodes" | "jsEventListeners", number>> = () => ({})) =>
    [0, 10, 50, 100, 200, 300].map(index => ({ step: `cycle-${index}`, metrics: {
      ...counters("", 5_000_000 + (index < 10 ? 0 : 200_000 + index * perCycle)).metrics, ...extra(index) } }));

  it("accepts one-time growth before cycle 10 and up to 50 bytes per cycle", () => {
    expect(assessMemoryRetention(series(50), true)).toMatchObject({ status: "PASS", failures: [] });
  });
  it("rejects more than 50 bytes per cycle in both late segments", () => {
    expect(assessMemoryRetention(series(51), true)).toMatchObject({ status: "FAIL", reviews: [],
      failures: [expect.objectContaining({ metric: "jsHeapUsedSize", reference: "cycle-100", step: "cycle-200" }),
        expect.objectContaining({ metric: "jsHeapUsedSize", reference: "cycle-200", step: "cycle-300" })] });
  });
  it("does not let an early drop hide later growth", () => {
    const points = series(100).map(point => point.step === "cycle-10"
      ? { ...point, metrics: { ...point.metrics, jsHeapUsedSize: 9_000_000 } } : point);
    expect(assessMemoryRetention(points, true)).toMatchObject({ status: "FAIL",
      failures: [expect.objectContaining({ reference: "cycle-100", step: "cycle-200" }),
        expect.objectContaining({ reference: "cycle-200", step: "cycle-300" })] });
  });
  const withHeap = (points: ReturnType<typeof series>, heap: Record<number, number>) => points.map(point => {
    const index = Number(point.step.split("-")[1]);
    return index in heap ? { ...point, metrics: { ...point.metrics, jsHeapUsedSize: point.metrics.jsHeapUsedSize + heap[index]! } } : point;
  });
  it("accepts a one-time step that stops growing", () => {
    // 50→100회 사이에 13KB가 한 번 늘고 멈춘 실제 계열과 같은 형태다.
    expect(assessMemoryRetention(withHeap(series(0), { 100: 13_200, 200: 13_200, 300: 13_200 }), true))
      .toMatchObject({ status: "PASS", failures: [], reviews: [] });
  });
  it("does not fail one low reading at cycle 100", () => {
    expect(assessMemoryRetention(withHeap(series(0), { 100: -13_304 }), true))
      .toMatchObject({ status: "PASS", failures: [], reviews: [] });
  });
  it("sends growth that starts after cycle 200 to review instead of passing it", () => {
    const result = assessMemoryRetention(withHeap(series(0), { 300: 6_000 }), true);
    expect(result).toMatchObject({ status: "REVIEW", failures: [],
      reviews: [expect.objectContaining({ reference: "cycle-200", step: "cycle-300", delta: 6_000 })] });
  });
  it("sends overall growth above the limit to review when only one segment grows", () => {
    const result = assessMemoryRetention(withHeap(series(0), { 200: 15_000, 300: 15_000 }), true);
    expect(result).toMatchObject({ status: "REVIEW", failures: [],
      reviews: [expect.objectContaining({ reference: "cycle-10", step: "cycle-300" }),
        expect.objectContaining({ reference: "cycle-50", step: "cycle-300", delta: 15_000 }),
        expect.objectContaining({ reference: "cycle-100", step: "cycle-200" })] });
  });
  it("sends a one-time step above the overall limit to review even when no late segment grows", () => {
    const result = assessMemoryRetention(withHeap(series(0), { 50: 15_000, 100: 15_000, 200: 15_000, 300: 15_000 }), true);
    expect(result).toMatchObject({ status: "REVIEW", failures: [],
      reviews: [expect.objectContaining({ reference: "cycle-10", step: "cycle-300", delta: 15_000 })] });
  });
  it("sends growth that continues after cycle 100 to review when only the first segment exceeds", () => {
    // 100→200회 반복당 90B, 200→300회 정확히 50B로 끝까지 늘어나는 계열이다.
    const result = assessMemoryRetention(withHeap(series(0), { 200: 9_000, 300: 14_000 }), true);
    expect(result).toMatchObject({ status: "REVIEW", failures: [],
      reviews: [expect.objectContaining({ reference: "cycle-50", step: "cycle-300", delta: 14_000 }),
        expect.objectContaining({ reference: "cycle-100", step: "cycle-200", delta: 9_000 })] });
  });
  it("does not let a low cycle 100 reading hide growth that continues", () => {
    const result = assessMemoryRetention(withHeap(series(0), { 100: -6_000, 200: 9_000, 300: 14_000 }), true);
    expect(result).toMatchObject({ status: "REVIEW", failures: [],
      reviews: [expect.objectContaining({ reference: "cycle-50", step: "cycle-300", delta: 14_000 }),
        expect.objectContaining({ reference: "cycle-100", step: "cycle-200" })] });
  });
  it("uses cycle 100 as the late reference when cycle 50 is lower", () => {
    const result = assessMemoryRetention(withHeap(series(0), { 50: -6_000, 200: 9_000, 300: 14_000 }), true);
    expect(result.reviews).toContainEqual(expect.objectContaining({ reference: "cycle-100", step: "cycle-300", delta: 14_000 }));
  });
  it("passes one low cycle 100 reading followed by growth within the limit", () => {
    // 100회만 낮게 측정되고 마지막 구간이 반복당 49B인 계열이다. 50회 기준 증가는 4.9KB다.
    expect(assessMemoryRetention(withHeap(series(0), { 100: -6_000, 300: 4_900 }), true))
      .toMatchObject({ status: "PASS", failures: [], reviews: [] });
  });
  it("keeps count failures ahead of a byte review", () => {
    const points = withHeap(series(0, index => ({ nodes: index === 300 ? 101 : 100 })), { 300: 6_000 });
    expect(assessMemoryRetention(points, true).status).toBe("FAIL");
  });
  it.each(["nodes", "jsEventListeners"] as const)("rejects a single extra %s even when it later recovers", metric => {
    const result = assessMemoryRetention(series(0, index => ({ [metric]: index === 100 ? 101 : 100 })), true);
    expect(result).toMatchObject({ status: "FAIL", failures: [expect.objectContaining({ metric, step: "cycle-100", delta: 1 })] });
  });
  it("checks each checkpoint series against its own cycle 10", () => {
    const mounted = series(0).map(point => ({ ...point, step: point.step.replace("cycle", "mounted"),
      metrics: { ...point.metrics, nodes: 900 } }));
    expect(assessMemoryRetention([...series(0), ...mounted], true).status).toBe("PASS");
    mounted.at(-1)!.metrics.nodes = 901;
    expect(assessMemoryRetention([...series(0), ...mounted], true).failures)
      .toEqual([expect.objectContaining({ metric: "nodes", reference: "mounted-10", step: "mounted-300" })]);
  });
  it("never reports a byte PASS when bytes are not judged, but still rejects count growth there", () => {
    expect(assessMemoryRetention(series(2000), false)).toMatchObject({ status: "NOT_RUN", failures: [] });
    expect(assessMemoryRetention(series(0, index => ({ nodes: 100 + index })), false).status).toBe("FAIL");
  });
  it("compares the settled table-free checkpoints with cycle 10, or the free baseline", () => {
    const free = (step: string, listeners = 100) => ({ ...counters(step, 5_200_000, 100, listeners), expectedState: "free" as const });
    const cycles = series(0).map(point => ({ ...point, expectedState: "free" as const }));
    expect(assessMemoryRetention([free("free-baseline", 99), ...cycles, free("unmounted"), free("final-idle")], true).status).toBe("PASS");
    expect(assessMemoryRetention([free("free-baseline"), ...cycles, free("unmounted"), free("final-idle", 101)], true).failures)
      .toEqual([expect.objectContaining({ metric: "jsEventListeners", reference: "cycle-10", step: "final-idle" })]);
    expect(assessMemoryRetention([free("free-baseline"), ...series(0), free("unmounted-idle", 101)], true).failures)
      .toEqual([expect.objectContaining({ reference: "free-baseline", step: "unmounted-idle" })]);
  });
  it("treats missing checkpoints and counters as invalid", () => {
    expect(assessMemoryRetention([], true).status).toBe("INVALID");
    expect(assessMemoryRetention(series(0).filter(point => point.step !== "cycle-100"), true).status).toBe("INVALID");
    expect(assessMemoryRetention(series(NaN), true).status).toBe("INVALID");
  });
});
