import { maxRetainedBytesPerCycle } from "./memory-growth";

/** 장시간 시험의 한 주기. at은 시작부터 지난 시간(ms)이다. */
export type LongRunSample = { at: number; heap: number; nodes: number; listeners: number };
/** latencies는 조작 이름별로 입력부터 DOM 반영과 layout까지 걸린 시간(ms)이다. */
export type LongRunLatency = { at: number; latencies: Record<string, number> };
export type LongRunStatus = "PASS" | "FAIL" | "REVIEW" | "INVALID";

export const longRunWindowMs = 10 * 60_000;
// 조작 하나의 증가는 1ms 이하면 판정하지 않는다. 브라우저 시계와 짧은 조작의 흔들림을 지연 증가로 보지 않기 위해서다.
export const longRunLimits = { heapGrowth: 0.01, latencyGrowth: 0.1, minimumLatencyDeltaMs: 1, minimumWindowSamples: 60 } as const;

/** 가장 가까운 순위로 분위수를 구한다. */
export function longRunQuantile(values: readonly number[], ratio: number) {
  if (!values.length) throw new Error("Long-run quantile needs samples");
  return [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * ratio) - 1)]!;
}

/** 첫·가운데·마지막 10분으로 나눈다. 가운데 구간은 전체 시간의 중앙에 놓는다. */
function splitWindows<T extends { at: number }>(samples: readonly T[], elapsedMs: number) {
  const starts = [0, (elapsedMs - longRunWindowMs) / 2, elapsedMs - longRunWindowMs];
  return starts.map(start => samples.map((sample, index) => ({ sample, index }))
    .filter(({ sample }) => sample.at >= start && sample.at < start + longRunWindowMs));
}

function findInvalidity(times: readonly number[], values: readonly number[], counts: readonly number[], elapsedMs: number, requiredMs: number) {
  const errors: string[] = [];
  // 세 구간이 겹치면 기울기를 비교할 수 없다.
  if (!(requiredMs >= 3 * longRunWindowMs)) errors.push("Required time cannot hold three windows");
  if (!(elapsedMs >= requiredMs)) errors.push(`Elapsed ${Math.round(elapsedMs)}ms is shorter than ${requiredMs}ms`);
  if (times.some((time, index) => !Number.isFinite(time) || time < 0 || (index > 0 && time <= times[index - 1]!))) errors.push("Sample times must increase");
  if (values.some(value => !Number.isFinite(value) || value <= 0)) errors.push("Invalid sample value");
  counts.forEach((count, index) => {
    if (count < longRunLimits.minimumWindowSamples) errors.push(`Window ${index + 1} has only ${count} samples`);
  });
  return errors;
}

/**
 * 10분 구간의 힙을 비교한다. 중앙값의 두 구간이 모두 주기당 50B를 넘거나 마지막이 처음보다 1% 넘게 크면 FAIL이다.
 * 힙이 두 수준을 오가면 중앙값이 누수를 가릴 수 있다. 낮은 수준(10%)도 같은 방식으로 판정한다.
 * 낮은 수준·중앙값·높은 수준(90%) 중 하나라도 뒤 구간이나 전체 평균이 50B를 넘으면 REVIEW로 남기고 합격시키지 않는다.
 * 같은 화면 상태에서 잰 DOM 노드와 리스너는 늘지 않아야 한다.
 */
export function assessLongRunHeap(samples: readonly LongRunSample[], elapsedMs: number, requiredMs: number) {
  const windows = splitWindows(samples, elapsedMs);
  const counts = windows.map(items => items.length);
  const errors = findInvalidity(samples.map(sample => sample.at), samples.flatMap(sample => [sample.heap, sample.nodes, sample.listeners]), counts, elapsedMs, requiredMs);
  if (errors.length) return { status: "INVALID" as LongRunStatus, errors, failures: [] as string[], reviews: [] as string[], counts };
  const read = (key: "heap" | "nodes" | "listeners", ratio: number) => windows.map(items => longRunQuantile(items.map(({ sample }) => sample[key]), ratio));
  const centers = windows.map(items => longRunQuantile(items.map(({ index }) => index), 0.5));
  const slope = (values: readonly number[], from: number, to: number) => (values[to]! - values[from]!) / (centers[to]! - centers[from]!);
  const failures: string[] = [], reviews: string[] = [];
  const levels = Object.fromEntries(([["low", 0.1], ["median", 0.5], ["high", 0.9]] as const).map(([name, ratio]) => {
    const heaps = read("heap", ratio);
    const slopes = [slope(heaps, 0, 1), slope(heaps, 1, 2)], average = slope(heaps, 0, 2), growth = heaps[2]! / heaps[0]! - 1;
    const label = name === "median" ? "" : `-${name}`;
    if (name !== "high" && slopes.every(value => value > maxRetainedBytesPerCycle)) failures.push(`heap-slope${label}`);
    else if (slopes[1]! > maxRetainedBytesPerCycle || average > maxRetainedBytesPerCycle) reviews.push(`heap-slope${label}`);
    if (growth > longRunLimits.heapGrowth) (name === "high" ? reviews : failures).push(`heap-growth${label}`);
    return [name, { heaps, slopes, average, growth }];
  }));
  for (const key of ["nodes", "listeners"] as const) {
    // 첫 구간의 튄 값 하나가 증가를 가리지 않도록 중앙값과 최댓값을 모두 본다.
    if ([0.5, 1].some(ratio => { const values = read(key, ratio); return values[2]! > values[0]!; })) failures.push(key);
  }
  const status: LongRunStatus = failures.length ? "FAIL" : reviews.length ? "REVIEW" : "PASS";
  return { status, errors, failures, reviews, counts, levels };
}

/** 첫 10분과 마지막 10분의 상호작용 지연 p95를 비교한다. 합계나 조작 하나가 10% 넘게 늘면 FAIL이다. */
export function assessLongRunLatency(samples: readonly LongRunLatency[], elapsedMs: number, requiredMs: number) {
  const windows = splitWindows(samples, elapsedMs);
  const counts = windows.map(items => items.length);
  const names = Object.keys(samples[0]?.latencies ?? {});
  const errors = findInvalidity(samples.map(sample => sample.at), samples.flatMap(sample => names.map(name => sample.latencies[name] ?? Number.NaN)), counts, elapsedMs, requiredMs);
  if (!names.length) errors.push("No measured interaction");
  if (errors.length) return { status: "INVALID" as LongRunStatus, errors, failures: [] as string[], counts };
  const failures: string[] = [];
  const compare = (name: string, read: (sample: LongRunLatency) => number, minimumDelta: number) => {
    const p95 = windows.map(items => longRunQuantile(items.map(({ sample }) => read(sample)), 0.95));
    const delta = p95[2]! - p95[0]!, growth = p95[2]! / p95[0]! - 1;
    if (growth > longRunLimits.latencyGrowth && delta > minimumDelta) failures.push(name);
    return [name, { p95, growth }];
  };
  const interactions = Object.fromEntries([
    compare("total", sample => names.reduce((sum, name) => sum + sample.latencies[name]!, 0), 0),
    ...names.map(name => compare(name, sample => sample.latencies[name]!, longRunLimits.minimumLatencyDeltaMs)),
  ]);
  return { status: (failures.length ? "FAIL" : "PASS") as LongRunStatus, errors, failures, counts, interactions };
}

/** macOS `pmset -g batt`와 `pmset -g therm`의 출력에서 측정 조건이 깨진 이유를 찾는다. */
export function findPowerProblems(state: string) {
  const problems: string[] = [];
  if (!state.includes("'AC Power'")) problems.push("Not on AC power");
  for (const [, kind, value] of state.matchAll(/CPU_(Speed|Scheduler)_Limit\s*=\s*(\d+)/gu)) {
    if (Number(value) < 100) problems.push(`CPU ${kind!.toLowerCase()} limited to ${value}%`);
  }
  // 열 상태를 알리는 문구가 없으면 정상으로 추정하지 않는다.
  if (!/thermal warning level|CPU_Speed_Limit/iu.test(state)) problems.push("Thermal state unknown");
  if (/(?:thermal|performance) warning level (?:set to|is)/iu.test(state)) problems.push("Thermal or performance warning");
  return problems;
}
