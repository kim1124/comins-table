import { maxRetainedBytesPerCycle } from "./memory-growth";

/** 장시간 시험의 한 주기. at은 시작부터 지난 시간(ms)이다. */
export type LongRunSample = { at: number; heap: number; nodes: number; listeners: number };
/** latencies는 조작 이름별로 입력부터 DOM 반영과 layout까지 걸린 시간(ms)이다. */
export type LongRunLatency = { at: number; latencies: Record<string, number> };
export type LongRunStatus = "PASS" | "FAIL" | "REVIEW" | "INVALID";

export const longRunWindowMs = 10 * 60_000;
// 조작 하나의 증가는 1ms 이하면 판정하지 않는다. 브라우저 시계와 짧은 조작의 흔들림을 지연 증가로 보지 않기 위해서다.
export const longRunLimits = { heapGrowth: 0.01, latencyGrowth: 0.1, minimumLatencyDeltaMs: 1, minimumWindowSamples: 60 } as const;
// 비율 경계는 이 값만큼 넘어야 초과로 본다. 정확히 10%가 부동소수점 오차로 넘었다고 판정되지 않게 한다.
const ratioTolerance = 1e-9;
/** 지연을 재는 조작. 첫 표본에서 정하지 않고 고정한다. 바꾸면 `memory-long-run.spec.ts`의 측정도 함께 바꾼다. */
export const longRunLatencyNames = ["virtualScroll", "fillDown", "sort", "paste", "hideGroup", "showGroup", "autoRowResize", "openFilter", "applyFilter", "expandDetail", "enterTable", "leaveTable"] as const;
/** `pmset`을 읽지 못한 상태 문자열의 표식. */
export const longRunPowerUnavailable = "POWER_STATE_UNAVAILABLE";
/** 조작 하나의 측정값. 판정할 수 없으면 value가 NaN이고 reason에 이유를 남긴다. */
export type LongRunMeasurement = { value: number; reason?: string };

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
 * 낮은 수준이 표본의 10%보다 드물면 10% 분위수가 가린다. 구간마다 두 번째로 작은 값(floor)도 뒤 구간·전체 평균 기울기와 증가율로 보고 REVIEW로만 남긴다.
 * 저점이 구간에 한 번뿐이면 floor도 보지 못하므로 구간 최솟값(minimums)을 결과에 남겨 사람이 확인한다.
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
    if (growth > longRunLimits.heapGrowth + ratioTolerance) (name === "high" ? reviews : failures).push(`heap-growth${label}`);
    return [name, { heaps, slopes, average, growth }];
  }));
  // 표본 하나의 저점은 GC 시점에 따라 생긴다. 두 번 이상 관측된 낮은 수준만 본다.
  // 기울기는 구간 중앙이 아니라 floor 표본끼리의 주기 차이로 나눈다. 40분 실행은 구간 사이가 5분 비어 5초 간격이면 차이가 60주기 이상이다.
  // 차이가 작아도 분모를 늘리지 않는다. 늘리면 실제 누수의 기울기가 희석된다.
  const picks = windows.map(items => [...items].sort((a, b) => a.sample.heap - b.sample.heap)[1]!);
  const floors = picks.map(({ sample }) => sample.heap);
  const floorSlope = (from: number, to: number) => (floors[to]! - floors[from]!) / (picks[to]!.index - picks[from]!.index);
  const floor = { heaps: floors, indexes: picks.map(({ index }) => index), slopes: [floorSlope(0, 1), floorSlope(1, 2)], average: floorSlope(0, 2), minimums: windows.map(items => Math.min(...items.map(({ sample }) => sample.heap))), growth: floors[2]! / floors[0]! - 1 };
  // 가운데 구간에만 저점이 드물면 뒤 구간 기울기가 음수가 되므로 첫→마지막 평균도 본다.
  if (floor.slopes[1]! > maxRetainedBytesPerCycle || floor.average > maxRetainedBytesPerCycle) reviews.push("heap-slope-floor");
  if (floor.growth > longRunLimits.heapGrowth + ratioTolerance) reviews.push("heap-growth-floor");
  Object.assign(levels, { floor });
  for (const key of ["nodes", "listeners"] as const) {
    // 첫 구간의 튄 값 하나가 증가를 가리지 않도록 중앙값과 최댓값을 모두 본다.
    if ([0.5, 1].some(ratio => { const values = read(key, ratio); return values[2]! > values[0]!; })) failures.push(key);
  }
  const status: LongRunStatus = failures.length ? "FAIL" : reviews.length ? "REVIEW" : "PASS";
  return { status, errors, failures, reviews, counts, levels };
}

/** 필수 조작 목록과 각 표본의 키가 정확히 같은지 본다. 값은 자기 소유 속성만 읽는다. */
function findLatencyKeyErrors(samples: readonly LongRunLatency[], names: readonly string[]) {
  const errors: string[] = [];
  if (!names.length) errors.push("No measured interaction");
  if (new Set(names).size !== names.length) errors.push("Duplicate interaction name");
  if (names.includes("total")) errors.push("Reserved interaction name: total");
  const expected = [...names].sort().join("\n");
  const broken = samples.filter(sample => Object.keys(sample.latencies).sort().join("\n") !== expected || names.some(name => !Object.hasOwn(sample.latencies, name))).length;
  if (broken) errors.push(`${broken} samples do not match the interaction list`);
  return errors;
}

const readLatency = (sample: LongRunLatency, name: string) => Object.hasOwn(sample.latencies, name) ? sample.latencies[name]! : Number.NaN;

/** 첫 10분과 마지막 10분의 상호작용 지연 p95를 비교한다. 합계나 조작 하나가 10% 넘게 늘면 FAIL이다. */
export function assessLongRunLatency(samples: readonly LongRunLatency[], elapsedMs: number, requiredMs: number, names: readonly string[] = longRunLatencyNames) {
  const windows = splitWindows(samples, elapsedMs);
  const counts = windows.map(items => items.length);
  const errors = [...findInvalidity(samples.map(sample => sample.at), samples.flatMap(sample => names.map(name => readLatency(sample, name))), counts, elapsedMs, requiredMs), ...findLatencyKeyErrors(samples, names)];
  if (errors.length) return { status: "INVALID" as LongRunStatus, errors, failures: [] as string[], counts };
  const failures: string[] = [];
  const compare = (name: string, read: (sample: LongRunLatency) => number, minimumDelta: number) => {
    const p95 = windows.map(items => longRunQuantile(items.map(({ sample }) => read(sample)), 0.95));
    const delta = p95[2]! - p95[0]!, growth = p95[2]! / p95[0]! - 1;
    if (growth > longRunLimits.latencyGrowth + ratioTolerance && delta > minimumDelta) failures.push(name);
    return [name, { p95, growth }];
  };
  const interactions = Object.fromEntries([
    compare("total", sample => names.reduce((sum, name) => sum + readLatency(sample, name), 0), 0),
    ...names.map(name => compare(name, sample => readLatency(sample, name), longRunLimits.minimumLatencyDeltaMs)),
  ]);
  return { status: (failures.length ? "FAIL" : "PASS") as LongRunStatus, errors, failures, counts, interactions };
}

/**
 * 가상 스크롤 지연. scrollTop 대입부터 네이티브 scroll까지는 제품이 할 일이 없는 frame 대기라 뺀다.
 * 그 사이에 React 커밋이 있었거나 네이티브 scroll이 없으면 대기에 제품 작업이 섞였을 수 있어 판정하지 않는다.
 * 커밋은 시각이 아니라 두 시점의 누적 수로 비교한다. 브라우저 시계는 뭉개져서 앞뒤 커밋의 시각이 같을 수 있다.
 */
export function computeScrollLatency(input: { start: number; acted: number; nativeScrollAt?: number; end: number; commitsAtActed: number; commitsAtScroll?: number }): LongRunMeasurement {
  const { start, acted, nativeScrollAt, end, commitsAtActed, commitsAtScroll } = input;
  if (!Number.isFinite(start) || !(acted >= start)) return { value: Number.NaN, reason: "invalid scroll start" };
  if (commitsAtScroll !== undefined && commitsAtScroll !== commitsAtActed) return { value: Number.NaN, reason: "commit before native scroll" };
  if (commitsAtScroll === undefined || nativeScrollAt === undefined || !(nativeScrollAt >= acted) || !(end >= nativeScrollAt)) return { value: Number.NaN, reason: "native scroll not observed before the end" };
  return { value: acted - start + end - nativeScrollAt };
}

/**
 * 자동 높이 지연. 대상 행의 크기 변화가 전달된 뒤, 커밋이 두 frame 동안 멈추기 전 마지막 React 커밋(layout 포함)까지 잰다.
 * commitsAtResize는 크기 변화가 전달된 시점의 커밋 수다. 시계가 뭉개질 수 있어 시각이 아니라 순서로 그 뒤의 커밋을 가린다.
 * windowAtResize·windowAtEnd는 Table이 렌더한 행 범위다. 클릭 전이 아니라 크기 변화가 전달된 시점과 비교해야 그 뒤의 커밋이 바꾼 것만 남는다.
 */
export function computeAutoHeightLatency(input: { start: number; h0: number; h1: number; commitsAtResize?: number; commits: readonly number[]; windowAtResize?: string; windowAtEnd: string; viewportKept: boolean; settled: boolean }): LongRunMeasurement {
  const { start, h0, h1, commitsAtResize, commits, windowAtResize, windowAtEnd, viewportKept, settled } = input;
  if (!Number.isFinite(start)) return { value: Number.NaN, reason: "invalid automatic height start" };
  if (!(Math.abs(h1 - h0) > 0.5)) return { value: Number.NaN, reason: "row height did not change" };
  if (commitsAtResize === undefined || windowAtResize === undefined) return { value: Number.NaN, reason: "row resize not observed" };
  // slice는 음수를 끝에서부터 세고 NaN을 0으로 읽어, 크기 변화 전의 커밋을 뒤의 것으로 만든다.
  if (!Number.isInteger(commitsAtResize) || commitsAtResize < 0) return { value: Number.NaN, reason: "invalid commit count at the row resize" };
  const after = commits.slice(commitsAtResize);
  if (!after.length) return { value: Number.NaN, reason: "no commit after the row resize" };
  // 앞 단계가 빠져도 멈추지 못한 것으로 끝나므로, 앞 단계의 사유를 먼저 본다.
  if (!settled) return { value: Number.NaN, reason: "table did not settle" };
  // 커밋만으로는 어느 컴포넌트가 바뀌었는지 모른다. 크기 변화 뒤 Table이 렌더하는 행 범위가 바뀌어야 높이 인덱스에 반영된 것으로 본다.
  if (!viewportKept || windowAtResize === windowAtEnd) return { value: Number.NaN, reason: "table window did not change" };
  return { value: Math.max(...after) - start };
}

/** 한 주기에서 잴 수 없던 조작과 사유. 도중에 끊긴 주기(finished=false)는 실행하지 못한 조작을 누락으로 세지 않는다. */
export function explainUnmeasured(input: { latencies: Record<string, number>; reasons: Record<string, string>; names: readonly string[]; finished: boolean }): Record<string, string> {
  const { latencies, reasons, names, finished } = input;
  const found = { ...reasons };
  for (const name of new Set([...names, ...Object.keys(latencies)])) {
    if (!names.includes(name)) found[name] ??= "not in the interaction list";
    else if (!Object.hasOwn(latencies, name)) { if (finished) found[name] ??= "not measured"; }
    else if (!(Number.isFinite(latencies[name]) && latencies[name]! > 0)) found[name] ??= "latency is not a positive number";
  }
  return found;
}

/** 실행 뒤 번들이 시작 때와 다르거나 읽을 수 없으면 사유를 돌려준다. */
export function findBundleProblem(before: unknown, read: () => unknown): string | undefined {
  try {
    return JSON.stringify(read()) !== JSON.stringify(before) ? "Bundle files changed during the run" : undefined;
  } catch (error) {
    return `Bundle files unreadable after the run: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** macOS `pmset -g batt`와 `pmset -g therm`의 출력에서 측정 조건이 깨진 이유를 찾는다. */
export function findPowerProblems(state: string) {
  if (state.includes(longRunPowerUnavailable)) return ["Power state unavailable"];
  const problems: string[] = [];
  if (!state.includes("'AC Power'")) problems.push("Not on AC power");
  for (const [line, kind] of state.matchAll(/^.*CPU_(Speed|Scheduler)_Limit.*$/gimu)) {
    const value = /^\s*CPU_(?:Speed|Scheduler)_Limit\s*=\s*(\d+)\s*$/iu.exec(line)?.[1];
    if (value === undefined) problems.push("CPU limit unreadable");
    else if (Number(value) < 100) problems.push(`CPU ${kind!.toLowerCase()} limited to ${value}%`);
  }
  // 열 상태를 알리는 문구가 없으면 정상으로 추정하지 않는다.
  if (!/thermal warning level|CPU_Speed_Limit/iu.test(state)) problems.push("Thermal state unknown");
  if (/(?:thermal|performance) warning level (?:set to|is)/iu.test(state)) problems.push("Thermal or performance warning");
  return [...new Set(problems)];
}

/** 실행 자체의 문제. 값이 비어 있어도 aborted가 undefined가 아니면 중단된 실행이다. */
export type LongRunProblems = { aborted?: string; reloaded: boolean | undefined; bundleProblem?: string; cleanupProblem?: string; warmupProblems: readonly string[]; pageErrors: readonly string[] };

function describeRunProblems(run: LongRunProblems) {
  return [
    ...(run.warmupProblems.length ? [`Unmeasured interaction during warmup: ${run.warmupProblems.join(", ")}`] : []),
    ...(run.aborted === undefined ? [] : [`Run aborted: ${run.aborted || "no message"}`]),
    ...(run.reloaded ? ["The document reloaded"] : run.reloaded === undefined ? ["The page did not answer after the run"] : []),
    ...(run.bundleProblem === undefined ? [] : [run.bundleProblem]),
    ...(run.cleanupProblem === undefined ? [] : [run.cleanupProblem]),
    ...(run.pageErrors.length ? [`${run.pageErrors.length} page errors`] : []),
  ];
}

/** 화면이 멈추면 읽기가 끝나지 않는다. 읽지 못했거나 제한 시간까지 답이 없으면 undefined를 돌려준다. */
export async function readLongRunReload(readOrigin: () => Promise<number>, origin: number, timeoutMs: number): Promise<boolean | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readOrigin().then(value => value !== origin, () => undefined),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), timeoutMs); }),
    ]);
  } finally { clearTimeout(timer); }
}

/**
 * 페이지를 정리한 뒤에 페이지 오류를 확정한다. 정리하는 동안 도착한 오류도 판정에 들어가야 한다.
 * 정리가 실패하거나 끝나지 않아도 result.json을 남길 수 있게 예외 대신 사유를 돌려준다.
 */
export async function closeLongRunPage(errors: readonly string[], close: () => Promise<unknown>, timeoutMs: number): Promise<{ pageErrors: string[]; problem?: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined, problem: string | undefined;
  try {
    await Promise.race([close(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`timed out after ${timeoutMs}ms`)), timeoutMs); })]);
  } catch (error) {
    problem = `Page cleanup failed: ${error instanceof Error ? error.message : String(error)}`;
  } finally { clearTimeout(timer); }
  return { pageErrors: [...errors], problem };
}

/**
 * result.json에 남길 최종 판정. 시간 판정에 조작 측정의 완전성, 전원·열 상태, 예행 여부, 실행 자체의 문제를 더한다.
 * 힙 모드도 조작이 빠지거나 측정할 수 없었으면 같은 부하를 반복했다고 볼 수 없어 INVALID다.
 */
export function finalizeLongRunVerdict<T extends { status: LongRunStatus; errors: string[] }>(input: { assessed: T; power: readonly string[]; trial: boolean; samples: readonly LongRunLatency[]; names: readonly string[]; run: LongRunProblems }): T {
  const { assessed, power, trial, samples, names, run } = input;
  const errors = [...findLatencyKeyErrors(samples, names)];
  const unmeasured = samples.filter(sample => names.some(name => !Number.isFinite(readLatency(sample, name)) || readLatency(sample, name) <= 0)).length;
  if (unmeasured) errors.push(`${unmeasured} samples have an unmeasured interaction`);
  // 기록이 하나도 없으면 문제가 없는 것이 아니라 확인하지 못한 것이다.
  if (!samples.length) errors.push("No interaction sample");
  errors.push(...new Set(power.length ? power.flatMap(findPowerProblems) : ["Power state unavailable"]));
  if (trial) errors.push("Trial run is not evidence");
  errors.push(...describeRunProblems(run));
  const added = errors.filter(error => !assessed.errors.includes(error));
  return added.length ? { ...assessed, status: "INVALID", errors: [...assessed.errors, ...added] } : assessed;
}

/** 예행 시간. 지정하지 않으면 정식 실행이다. */
export function parseTrialMs(value: string | undefined) {
  if (value === undefined) return undefined;
  const trialMs = Number(value);
  if (!(Number.isFinite(trialMs) && trialMs > 0)) throw new Error("MEMORY_LONG_TRIAL_MS must be a finite positive number");
  return trialMs;
}

/** 장시간 시험을 켰을 때만 예행 시간을 읽는다. 일반 E2E도 spec을 불러오므로 꺼진 상태에서 값을 검사하면 수집 전체가 실패한다. */
export function readLongRunOptions(env: Readonly<Record<string, string | undefined>>) {
  const enabled = env.MEMORY_LONG_RUN === "1";
  return { enabled, trialMs: enabled ? parseTrialMs(env.MEMORY_LONG_TRIAL_MS) : undefined };
}

// 예행에서 정상인 사유: 짧은 시간, 모자란 표본, 예행 표시, 실행 환경의 전원·열 상태.
const trialReasons = [
  /^Elapsed \d+ms is shorter than \d+ms$/u, /^Window \d has only \d+ samples$/u, /^Trial run is not evidence$/u,
  /^Power state unavailable$/u, /^Not on AC power$/u, /^CPU limit unreadable$/u, /^CPU (?:speed|scheduler) limited to \d+%$/u,
  /^Thermal state unknown$/u, /^Thermal or performance warning$/u,
];

/** 예행은 항상 INVALID이므로, 정상 사유가 아닌 오류를 골라 그 뒤에 가려지지 않게 한다. */
export const findTrialDefects = (errors: readonly string[]) => errors.filter(error => !trialReasons.some(reason => reason.test(error)));
