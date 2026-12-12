// 판정 규칙은 본 실행 전에 고정한다. 결과를 본 뒤 임계값을 바꾸지 않는다.
export const RULES = {
  countSlopeMin: 0.2, // 개/사이클. 5사이클에 한 건까지 검출 대상이다.
  countMonotonicMin: 0.9, // 감소하지 않은 구간의 비율
  legacyRatio: 0.02,
  byteFloor: 10, // B/사이클. max-opt=1 정상 실행의 잡음(1 이하)을 보고 누수 모드 실행 전에 고정했다.
};

// 양측 95% Student t 임계값
const T95 = [NaN, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];

export function linear(xs, ys) {
  const n = xs.length;
  if (n < 3 || n !== ys.length || ![...xs, ...ys].every(Number.isFinite)) throw new Error("Invalid series");
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i += 1) { sxx += (xs[i] - mx) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); }
  const slope = sxy / sxx;
  let sse = 0;
  for (let i = 0; i < n; i += 1) sse += (ys[i] - my - slope * (xs[i] - mx)) ** 2;
  const half = (T95[n - 2] ?? 1.96) * Math.sqrt(sse / (n - 2) / sxx);
  return { slope, low: slope - half, high: slope + half };
}

export function scoreGrowth(xs, ys) {
  const fit = linear(xs, ys);
  let kept = 0;
  for (let i = 1; i < ys.length; i += 1) if (ys[i] >= ys[i - 1]) kept += 1;
  const monotonic = kept / (ys.length - 1);
  const fail = fit.slope >= RULES.countSlopeMin && fit.low > 0 && monotonic >= RULES.countMonotonicMin && ys.at(-1) > ys[0];
  return { ...fit, monotonic, first: ys[0], last: ys.at(-1), fail };
}

/** 한 번 생기고 멈추는 V8 원형 객체와 계속 쌓이는 객체를 가르는 보조 판정. 원래 판정을 대신하지 않는다. */
export function scoreLateGrowth(xs, ys) {
  const half = Math.floor(xs.length / 2);
  return scoreGrowth(xs.slice(half), ys.slice(half));
}

export function scoreRetired(alive) {
  return { alive, fail: alive > 0 };
}

// 바이트는 자기상관 잡음이 있으므로 신뢰구간 하한이 0보다 크면 FAIL로 둔다(가장 엄격한 규칙).
export function scoreBytes(xs, ys) {
  const fit = linear(xs, ys);
  return { ...fit, fail: fit.low > 0 };
}

/** 최적화 단계를 제한한 실행용. 잡음 하한을 넘는 지속 증가만 FAIL로 본다. */
export function scoreByteFloor(xs, ys) {
  const fit = linear(xs, ys);
  return { ...fit, fail: fit.slope >= RULES.byteFloor && fit.low > 0 };
}

// memory-growth.ts의 규칙: 모든 후속 지점을 최초 기준과 비교한다.
export function scoreLegacy(ys) {
  const delta = Math.max(...ys.slice(1)) - ys[0];
  return { growth: delta / ys[0], finalGrowth: ys.at(-1) / ys[0] - 1, fail: delta > ys[0] * RULES.legacyRatio };
}
