import { maxRetainedBytesPerCycle } from "./memory-growth";

/** 장시간 시험의 한 주기. at은 시작부터 지난 시간(ms)이다. */
export type LongRunSample = { at: number; heap: number; nodes: number; listeners: number };
export type LongRunLatency = { at: number; total: number };
export type LongRunStatus = "PASS" | "FAIL" | "INVALID";

export const longRunWindowMs = 10 * 60_000;
export const longRunLimits = { heapGrowth: 0.01, latencyGrowth: 0.1, minimumWindowSamples: 60 } as const;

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

function findInvalidity(samples: readonly Record<string, number>[], counts: readonly number[], elapsedMs: number, requiredMs: number) {
  const errors: string[] = [];
  if (elapsedMs < requiredMs) errors.push(`Elapsed ${Math.round(elapsedMs)}ms is shorter than ${requiredMs}ms`);
  if (samples.some(sample => Object.values(sample).some(value => !Number.isFinite(value) || value < 0))) errors.push("Invalid sample value");
  counts.forEach((count, index) => {
    if (count < longRunLimits.minimumWindowSamples) errors.push(`Window ${index + 1} has only ${count} samples`);
  });
  return errors;
}

/**
 * 10분 구간의 힙 중앙값을 비교한다. 두 구간이 모두 주기당 50B를 넘거나 마지막이 처음보다 1% 넘게 크면 FAIL이다.
 * 같은 화면 상태에서 잰 DOM 노드와 리스너는 늘지 않아야 한다.
 */
export function assessLongRunHeap(samples: readonly LongRunSample[], elapsedMs: number, requiredMs: number) {
  const windows = splitWindows(samples, elapsedMs);
  const counts = windows.map(items => items.length);
  const errors = findInvalidity(samples, counts, elapsedMs, requiredMs);
  if (errors.length) return { status: "INVALID" as LongRunStatus, errors, failures: [] as string[], counts };
  const medians = windows.map(items => longRunQuantile(items.map(({ sample }) => sample.heap), 0.5));
  // 힙이 두 수준을 오가면 낮은 수준과 높은 수준을 따로 확인할 수 있게 구간의 끝값도 남긴다.
  const ranges = windows.map(items => { const heaps = items.map(({ sample }) => sample.heap); return [longRunQuantile(heaps, 0), longRunQuantile(heaps, 1)]; });
  const centers = windows.map(items => longRunQuantile(items.map(({ index }) => index), 0.5));
  const slopes = [1, 2].map(index => (medians[index]! - medians[index - 1]!) / (centers[index]! - centers[index - 1]!));
  const growth = medians[2]! / medians[0]! - 1;
  const failures: string[] = [];
  if (slopes.every(slope => slope > maxRetainedBytesPerCycle)) failures.push("heap-slope");
  if (growth > longRunLimits.heapGrowth) failures.push("heap-growth");
  for (const key of ["nodes", "listeners"] as const) {
    const peak = (index: number) => longRunQuantile(windows[index]!.map(({ sample }) => sample[key]), 1);
    if (peak(2) > peak(0)) failures.push(key);
  }
  return { status: (failures.length ? "FAIL" : "PASS") as LongRunStatus, errors, failures, counts, medians, ranges, slopes, growth };
}

/** 첫 10분과 마지막 10분의 주기 지연 p95를 비교한다. 10% 넘게 늘면 FAIL이다. */
export function assessLongRunLatency(samples: readonly LongRunLatency[], elapsedMs: number, requiredMs: number) {
  const windows = splitWindows(samples, elapsedMs);
  const counts = windows.map(items => items.length);
  const errors = findInvalidity(samples, counts, elapsedMs, requiredMs);
  if (errors.length) return { status: "INVALID" as LongRunStatus, errors, failures: [] as string[], counts };
  const p95 = windows.map(items => longRunQuantile(items.map(({ sample }) => sample.total), 0.95));
  const growth = p95[2]! / p95[0]! - 1;
  const failures = growth > longRunLimits.latencyGrowth ? ["latency-p95"] : [];
  return { status: (failures.length ? "FAIL" : "PASS") as LongRunStatus, errors, failures, counts, p95, growth };
}
