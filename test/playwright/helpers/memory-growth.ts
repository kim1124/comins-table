export type MemoryPoint = { step: string; metrics: Record<string, number>; stateSignature?: string; expectedState?: "free" | "mounted" };
export type MemoryGrowth = {
  step: string;
  reference: string;
  metric: string;
  before: number;
  after: number;
  delta: number;
};

export function findMemoryGrowth(points: readonly MemoryPoint[]): MemoryGrowth[] {
  if (points.length < 2) throw new Error("At least two comparable memory checkpoints are required");
  const baseline = points[0]!;
  const keys = Object.keys(baseline.metrics).sort();
  if (!keys.length) throw new Error("Memory counters are missing");
  for (const point of points) {
    if (Object.keys(point.metrics).sort().join("\0") !== keys.join("\0")) {
      throw new Error(`Memory counter coverage changed at ${point.step}`);
    }
    for (const key of keys) {
      const value = point.metrics[key]!;
      if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${key} at ${point.step}`);
    }
  }
  const failures: MemoryGrowth[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const current = points[index]!;
    const previous = points[index - 1]!;
    // 최초 기준과 직전 상태를 모두 비교하여 중간 증가 및 반등을 보존한다.
    for (const reference of previous === baseline ? [baseline] : [baseline, previous]) {
      for (const metric of keys) {
        const before = reference.metrics[metric]!;
        const after = current.metrics[metric]!;
        if (after > before) failures.push({ step: current.step, reference: reference.step, metric, before, after, delta: after - before });
      }
    }
  }
  return failures;
}

export const memoryCounterKeys = ["jsHeapUsedSize", "nodes", "jsEventListeners"] as const;

export type MemoryThresholdFailure = MemoryGrowth & { limit: number; growthPercent: number | null };

/** 2% 지표는 조사 신호다. 고정 기준 대비 세 DevTools 지표의 초과를 그대로 기록한다. */
export function findMemoryThresholdFailures(points: readonly MemoryPoint[]): MemoryThresholdFailure[] {
  if (points.length < 2) throw new Error("At least two comparable memory checkpoints are required");
  const baseline = points[0]!;
  for (const point of points) {
    for (const key of memoryCounterKeys) {
      const value = point.metrics[key];
      if (value === undefined || !Number.isFinite(value) || value < 0) throw new Error(`Invalid or missing ${key} at ${point.step}`);
    }
  }
  return points.slice(1).flatMap(current => memoryCounterKeys.flatMap(metric => {
    const before = baseline.metrics[metric]!, after = current.metrics[metric]!;
    const delta = after - before;
    // 정수 카운터도 반올림하지 않으며, 0 기준값은 양의 증가를 허용하지 않는다.
    if (delta <= before * 0.02) return [];
    return [{ step: current.step, reference: baseline.step, metric, before, after, delta,
      limit: before * 1.02, growthPercent: before === 0 ? null : delta / before * 100 }];
  }));
}

/** 카운터를 잰 V8 설정. */
export type MemoryV8Mode = "no-optimizer" | "default";
/** REVIEW: 후반 두 구간 중 하나만 기준을 넘었고 10→300회 평균이나 마지막 구간이 기준을 넘었다. 소유자를 밝히기 전까지 출시를 막는다. */
export type MemoryRetentionStatus = "PASS" | "FAIL" | "REVIEW" | "INVALID" | "NOT_RUN";
export const maxRetainedBytesPerCycle = 50;
/** 지속 증가를 보는 후반 구간. 두 구간이 모두 기준을 넘어야 반복할수록 커지는 보유로 판정한다. */
export const retentionSegments = [[100, 200], [200, 300]] as const;
export const noOptimizerArgs = ["--js-flags=--max-opt=1"];

/** 바이트는 배포 빌드에서 최적화 컴파일러를 끈 실행만 판정한다. 개발 빌드의 힙은 배포 결과를 대표하지 않는다.
 * 같은 화면 상태의 10회 시점과 비교해 반복할수록 커지는 개수와 바이트를 찾는다. */
export function assessMemoryRetention(points: readonly MemoryPoint[], judgeBytes: boolean): {
  status: MemoryRetentionStatus; judgeBytes: boolean; failures: MemoryGrowth[]; reviews: MemoryGrowth[]; errors: string[];
} {
  const groups = new Map<string, Map<number, MemoryPoint>>();
  for (const point of points) {
    const match = /^(.+)-(\d+)$/u.exec(point.step);
    if (!match) continue;
    const group = groups.get(match[1]!) ?? new Map<number, MemoryPoint>();
    group.set(Number(match[2]), point);
    groups.set(match[1]!, group);
  }
  const failures: MemoryGrowth[] = [], reviews: MemoryGrowth[] = [], errors: string[] = [];
  if (!groups.size) errors.push("Retention checkpoints are missing");
  for (const [name, group] of groups) {
    const missing = [10, 50, 100, 200, 300].filter(index => !group.has(index));
    if (missing.length) { errors.push(`${name}: missing checkpoints ${missing.join(", ")}`); continue; }
    const measured = [...group].filter(([index]) => index >= 10).map(([, point]) => point);
    const invalid = measured.flatMap(point => memoryCounterKeys.filter(key => {
      const value = point.metrics[key];
      return value === undefined || !Number.isFinite(value) || value < 0;
    }).map(key => `Invalid or missing ${key} at ${point.step}`));
    if (invalid.length) { errors.push(...invalid); continue; }
    const growthOf = (from: number, to: MemoryPoint, metric: typeof memoryCounterKeys[number]) => {
      const reference = group.get(from)!;
      const before = reference.metrics[metric]!, after = to.metrics[metric]!;
      return { step: to.step, reference: reference.step, metric, before, after, delta: after - before };
    };
    for (const point of measured) for (const metric of ["nodes", "jsEventListeners"] as const) {
      const growth = growthOf(10, point, metric);
      if (growth.delta > 0) failures.push(growth);
    }
    if (judgeBytes) {
      // 한 시점의 측정이 튀거나 한 번만 늘고 멈춘 증가를 누수로 세지 않도록, 후반 두 구간이 모두 늘어야 FAIL이다.
      const segments = retentionSegments.map(([from, to]) => growthOf(from, group.get(to)!, "jsHeapUsedSize"));
      const exceeded = segments.filter((item, index) => {
        const [from, to] = retentionSegments[index]!;
        return item.delta > (to - from) * maxRetainedBytesPerCycle;
      });
      if (exceeded.length === segments.length) failures.push(...exceeded);
      else {
        // 늦게 시작하거나 드물게 쌓이는 보유를 놓치지 않도록, 전체 증가나 마지막 구간이 기준을 넘으면 사람의 판단으로 넘긴다.
        const overall = growthOf(10, group.get(300)!, "jsHeapUsedSize");
        const overallExceeded = overall.delta > 290 * maxRetainedBytesPerCycle;
        const lastExceeded = exceeded.includes(segments[segments.length - 1]!);
        // 초반에 낮게 잰 값이 이후의 증가를 가리지 않도록 100회 이후의 증가도 본다.
        // 100회 한 시점만 낮게 측정된 경우는 누수가 아니므로 50·100회 중 높은 값을 기준으로 삼는다.
        const lateFrom = group.get(50)!.metrics.jsHeapUsedSize! >= group.get(100)!.metrics.jsHeapUsedSize! ? 50 : 100;
        const late = growthOf(lateFrom, group.get(300)!, "jsHeapUsedSize");
        const lateExceeded = late.delta > 200 * maxRetainedBytesPerCycle;
        if (overallExceeded || lastExceeded || lateExceeded) {
          reviews.push(...(overallExceeded ? [overall] : []), ...(lateExceeded ? [late] : []), ...exceeded);
        }
      }
    }
  }
  // 이탈 후 안정화 시점도 Table 없는 첫 반복 시점 또는 최초 free 기준과 개수를 비교한다.
  const free = points.filter(point => point.expectedState === "free");
  const freeReference = free.find(point => point.step.endsWith("-10")) ?? free[0];
  for (const point of free.slice(free.indexOf(freeReference!) + 1).filter(item => !/-\d+$/u.test(item.step))) {
    for (const metric of ["nodes", "jsEventListeners"] as const) {
      const before = freeReference!.metrics[metric], after = point.metrics[metric];
      if (!Number.isFinite(before) || !Number.isFinite(after)) errors.push(`Invalid or missing ${metric} at ${point.step}`);
      else if (after! > before!) failures.push({ step: point.step, reference: freeReference!.step, metric, before: before!, after: after!, delta: after! - before! });
    }
  }
  const status = failures.length ? "FAIL" : errors.length ? "INVALID" : reviews.length ? "REVIEW" : judgeBytes ? "PASS" : "NOT_RUN";
  return { status, judgeBytes, failures, reviews, errors };
}

/** mounted/free 각각의 최초 동일 상태 기준을 모든 후속 측정에 유지한다. */
export function compareMemoryCheckpoints(points: readonly MemoryPoint[]) {
  const free: MemoryPoint[] = [], mounted: MemoryPoint[] = [];
  const stateErrors: string[] = [];
  const invalidBaselines = new Set<MemoryPoint[]>();
  for (const point of points) {
    const { tableRoots: roots, rows } = point.metrics;
    if (roots === undefined || !Number.isInteger(roots) || roots < 0) {
      if (point.expectedState) {
        const expected = point.expectedState === "free" ? free : mounted;
        if (expected.length === 0) invalidBaselines.add(expected);
      }
      stateErrors.push(`Invalid table state at ${point.step}`);
      continue;
    }
    const observedState = roots === 0 ? "free" : "mounted";
    const state = point.expectedState ?? observedState;
    const group = state === "free" ? free : mounted;
    if (invalidBaselines.has(group)) continue;
    const baseline = group[0];
    if (rows === undefined || !Number.isInteger(rows) || rows < 0 ||
      state !== observedState || (roots === 0 && rows !== 0) || !point.stateSignature) {
      if (!baseline) invalidBaselines.add(group);
      stateErrors.push(`Invalid table state at ${point.step}`);
      continue;
    }
    if (baseline && (baseline.stateSignature !== point.stateSignature || baseline.metrics.rows !== rows || baseline.metrics.tableRoots !== roots)) {
      stateErrors.push(`Checkpoint state at ${point.step} differs from ${baseline.step}`);
      continue;
    }
    group.push(point);
  }
  const failures = [free, mounted].flatMap((group, index) => {
    const label = index === 0 ? "Free" : "Mounted";
    if (group.length < 2) {
      stateErrors.push(`${label} state: At least two comparable memory checkpoints are required`);
      return [];
    }
    return group.slice(1).flatMap(point => {
      try {
        return findMemoryThresholdFailures([group[0]!, point]);
      } catch (error) {
        stateErrors.push(`${label} state: ${String(error)}`);
        return [];
      }
    });
  });
  return { failures, stateErrors };
}

export function findMemoryStateFailures(points: readonly MemoryPoint[]): MemoryThresholdFailure[] {
  const { failures, stateErrors } = compareMemoryCheckpoints(points);
  if (stateErrors.length) throw new Error(stateErrors.join("\n"));
  return failures;
}

/** 수치 PASS는 제품 보유 결함 부재나 native 진단 완료를 의미하지 않는다. */
export function memoryAuditStatus(counter: readonly MemoryThresholdFailure[]) {
  return counter.length ? "FAIL" : "PASS";
}

/** 수치 결과와 별개로 브라우저 오류가 있으면 실행 완료 증거를 만들지 않는다. */
export function completeMemoryAudit(result: { completed: boolean; errors: readonly string[] }) {
  result.completed = false;
  if (result.errors.length) throw new Error(`Browser errors during memory measurement: ${result.errors.join("; ")}`);
  result.completed = true;
}
