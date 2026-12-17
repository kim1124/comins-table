import { createHash } from "node:crypto";
import { findMemoryThresholdFailures, type MemoryPoint, type MemoryRetentionStatus, type MemoryThresholdFailure } from "./memory-growth";

export function createMemoryArtifactKey(evidence: {
  sources: Readonly<Record<string, string>>;
  buildMode: "development" | "production";
  browser: string;
  runtime: unknown;
  browserBundles: unknown;
  servedScripts: unknown;
}) {
  return createHash("sha256").update(JSON.stringify(evidence)).digest("hex");
}

export type NumericBudget = "PASS" | "FAIL" | "INVALID" | "NOT_RUN";
/** 보유 판정 결과. REVIEW는 소유자를 밝히기 전까지 출시를 막는다. */
export type RetentionBudget = NumericBudget | "REVIEW";
export type LifetimeObservation = "RELEASED_IN_SCOPE" | "SURVIVOR_OBSERVED" | "NOT_ASSESSED" | "INVALID";
export type DefectAttribution = "CONFIRMED_DEFECT" | "UNATTRIBUTED" | "NO_DEFECT_FOUND_IN_SCOPE";
export type CoverageResult = {
  id: string; artifact: string; layer: "lifetime" | "integration";
  phase: "retired" | "active" | "calibration-held" | "calibration-released";
  target: string; expectation: "released" | "retained" | "responsibility-satisfied";
  status: "VERIFIED" | "NOT_ASSESSED" | "INVALID" | "NOT_APPLICABLE";
  outcome: "SATISFIED" | "VIOLATED" | "UNRESOLVED"; evidence?: string;
};
export type CoverageRequirement = Pick<CoverageResult, "id" | "layer" | "phase" | "target" | "expectation">;
export type MemoryVerdictInput = {
  artifact: string;
  /** Frozen, approved inventory; never derive these lists from successful results. */
  requiredNumeric: readonly string[]; requiredCoverage: CoverageRequirement[];
  numeric: { id: string; artifact: string; status: NumericBudget; evidence?: string;
    /** 2%를 넘은 지표. 조사 신호로만 기록하며 출시를 막지 않는다. heapAttribution은 이전 결과와의 호환을 위해 받기만 한다. */
    failedMetrics?: readonly string[]; heapAttribution?: { cause: "V8_CODE" | "UNCONFIRMED"; evidence: string } }[];
  /** requiredNumeric의 각 실행에 대응하는 보유 판정과 주입 대조 결과. */
  retention: { id: string; artifact: string; status: MemoryRetentionStatus; control: "DETECTED" | "MISSED" | "NOT_RUN"; evidence?: string }[];
  coverage: CoverageResult[];
  lifetimeObservation: LifetimeObservation; defectAttribution: DefectAttribution;
  defects: { id: string; owner: "sdk" | "consumer" | "runtime" | "harness" | "mixed" | "unknown";
    resolution: "OPEN" | "FIXED_UNVERIFIED" | "VERIFIED_FIXED" | "NOT_APPLICABLE";
    artifact: string; regressionEvidence?: string }[];
};

export function assessNumericBudget(points: readonly MemoryPoint[], mode: "counter" | "diagnostic"): { status: NumericBudget; failures: MemoryThresholdFailure[]; error?: string } {
  if (mode === "diagnostic") return { status: "NOT_RUN", failures: [] };
  try {
    const failures = findMemoryThresholdFailures(points);
    return { status: failures.length ? "FAIL" : "PASS", failures };
  } catch (error) { return { status: "INVALID", failures: [], error: String(error) }; }
}

export function evaluateMemoryVerdict(input: MemoryVerdictInput) {
  const blockers: string[] = [];
  const validText = (value: string | undefined) => Boolean(value?.trim());
  if (!validText(input.artifact)) blockers.push("artifact missing");
  for (const [name, ids] of [["numeric", input.requiredNumeric], ["coverage", input.requiredCoverage.map(item => item.id)]] as const) {
    if (!ids.length || new Set(ids).size !== ids.length || ids.some(id => !validText(id))) blockers.push(`${name} manifest invalid`);
  }
  // 2% 결과는 조사 신호다. 실행 증거가 있는지만 확인하고, 초과 여부는 출시 판정에 쓰지 않는다.
  const signalStates: NumericBudget[] = [];
  for (const id of input.requiredNumeric) {
    const matches = input.numeric.filter(item => item.id === id);
    if (matches.length !== 1) { blockers.push(`numeric ${id}: missing or duplicate`); signalStates.push(matches.some(item => item.status === "FAIL") ? "FAIL" : "NOT_RUN"); continue; }
    const item = matches[0]!;
    const valid = item.artifact === input.artifact && validText(item.evidence);
    if (!valid) blockers.push(`numeric ${id}: invalid evidence or artifact`);
    signalStates.push(item.status === "FAIL" ? "FAIL" : valid ? item.status : "INVALID");
  }
  // 출시 수치 판정은 보유 기준(DOM·리스너 증가 0, 지속 증가 50B/회)과 주입 대조로 한다.
  const retentionStates: RetentionBudget[] = [];
  for (const id of input.requiredNumeric) {
    const matches = input.retention.filter(item => item.id === id);
    if (matches.length !== 1) { blockers.push(`retention ${id}: missing or duplicate`); retentionStates.push(matches.some(item => item.status === "FAIL") ? "FAIL" : "NOT_RUN"); continue; }
    const item = matches[0]!;
    const valid = item.artifact === input.artifact && validText(item.evidence);
    if (!valid) blockers.push(`retention ${id}: invalid evidence or artifact`);
    const status: RetentionBudget = item.status === "FAIL" ? "FAIL" : valid ? item.status : "INVALID";
    retentionStates.push(status);
    if (status !== "PASS") blockers.push(`retention ${id}: ${status}`);
    if (item.control !== "DETECTED") blockers.push(`retention ${id}: injected control ${item.control}`);
  }
  // Preserve a recorded failure even when another required execution is missing or invalid.
  const aggregate = <T extends string>(states: readonly T[]) => (states.includes("FAIL" as T) ? "FAIL"
    : states.includes("INVALID" as T) ? "INVALID" : states.includes("REVIEW" as T) ? "REVIEW"
    : !states.length || states.includes("NOT_RUN" as T) ? "NOT_RUN" : "PASS") as RetentionBudget;
  const numericBudget = aggregate(retentionStates);
  const investigationSignal = aggregate(signalStates) as NumericBudget;
  const calibrations = new Map<string, { held: number; released: number }>();
  for (const { layer, phase, target } of input.requiredCoverage) {
    if (phase !== "calibration-held" && phase !== "calibration-released") continue;
    const key = JSON.stringify([layer, target]);
    const pair = calibrations.get(key) ?? { held: 0, released: 0 };
    if (phase === "calibration-held") pair.held += 1;
    else pair.released += 1;
    calibrations.set(key, pair);
  }
  for (const [target, pair] of calibrations) {
    if (pair.held !== 1 || pair.released !== 1) blockers.push(`calibration ${target}: requires one held and one released observation`);
  }
  for (const requirement of input.requiredCoverage) {
    const { id } = requirement;
    const matches = input.coverage.filter(item => item.id === id);
    if (matches.length !== 1) { blockers.push(`coverage ${id}: missing or duplicate`); continue; }
    const item = matches[0]!;
    for (const key of ["layer", "phase", "target", "expectation"] as const) {
      if (item[key] !== requirement[key]) blockers.push(`coverage ${id}: approved ${key} mismatch`);
    }
    if (item.artifact !== input.artifact || item.status !== "VERIFIED" || item.outcome !== "SATISFIED"
      || !validText(item.evidence) || !validText(item.target)) blockers.push(`coverage ${id}: not satisfied with valid evidence`);
    if (item.phase === "retired" && item.expectation === "retained") blockers.push(`coverage ${id}: retired target cannot expect retention`);
    if ((item.phase === "calibration-held" && item.expectation !== "retained") ||
      (item.phase === "calibration-released" && item.expectation !== "released")) {
      blockers.push(`coverage ${id}: invalid calibration expectation`);
    }
  }
  if (input.requiredCoverage.some(item => item.layer === "lifetime")
    && ["NOT_ASSESSED", "INVALID"].includes(input.lifetimeObservation)) blockers.push("lifetime observation incomplete");
  if (input.defectAttribution === "CONFIRMED_DEFECT" && !input.defects.length) blockers.push("confirmed defect resolution missing");
  for (const defect of input.defects) {
    if (defect.resolution !== "VERIFIED_FIXED" || defect.artifact !== input.artifact || !validText(defect.regressionEvidence)) {
      blockers.push(`defect ${defect.id}: unresolved for current artifact`);
    }
  }
  return { ...input, numericBudget, investigationSignal, releaseMemoryGate: blockers.length ? "BLOCKED" as const : "PASS" as const, blockers };
}
