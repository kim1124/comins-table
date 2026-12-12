const signed = (value, digits) => `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
const cell = (runs, key, format) => {
  const done = runs.filter(run => run.completed);
  if (!done.length) return "미실행";
  const failed = done.filter(run => run.scores[key].fail).length;
  const verdict = failed === done.length ? "**FAIL**" : failed === 0 ? "PASS" : `혼재 FAIL ${failed}/${done.length}`;
  return `${verdict} ${done.map(run => format(run.scores[key])).join(" / ")}`;
};
const columns = [
  ["L1 퇴역 객체 (개)", "lifetime", "retired", score => String(score.alive)],
  ["객체 수 기울기 (개/회)", "count", "objects", score => signed(score.slope, 2)],
  ["리스너 기울기", "count", "listeners", score => signed(score.slope, 2)],
  ["DOM 노드 기울기", "count", "nodes", score => signed(score.slope, 2)],
  ["저장소 크기 기울기 (항목/회)", "lifetime", "store", score => signed(score.slope, 1)],
  ["힙 바이트 기울기 (B/회, 300회)", "bytes", "bytes", score => signed(score.slope, 0)],
  ["바이트 기울기, 10 B/회 하한", "bytes", "byteFloor", score => signed(score.slope, 1)],
  ["기존 2% 규칙 (최대 증가)", "bytes", "legacy", score => `${signed(score.growth * 100, 2)}%`],
];

export function renderReport(summary) {
  const row = (label, runs) => `| ${label} | ${columns.map(([, kind, key, format]) => cell(runs.filter(run => run.kind === kind), key, format)).join(" | ")} |`;
  // 전체를 한 플래그로 돌린 실행은 진단 행이 아니라 본 표로 본다.
  const uniform = summary.runs.every(run => run.jsFlags);
  const normal = summary.runs.filter(run => uniform || !run.jsFlags), modes = [...new Set(normal.map(run => run.mode))];
  const diagnostic = summary.runs.filter(run => !uniform && run.jsFlags);
  return [
    "# 컬럼 그룹 하네스 검출력 파일럿", "",
    `- V8 플래그: ${uniform ? summary.runs[0].jsFlags : "기본"}`,
    `- commit ${summary.commit}, ${summary.runs.find(run => run.completed)?.browser}, Node ${summary.node}`,
    `- ${summary.startedAt} ~ ${summary.finishedAt}`,
    `- 개수: 예열 ${summary.countPlan.warmup}회 + ${summary.countPlan.cycles}회 매회 기록. 바이트: 예열 ${summary.bytePlan.warmup}회 + ${summary.bytePlan.cycles}회, ${summary.bytePlan.every}회마다 기록.`,
    "- 칸의 숫자는 독립 브라우저 반복 순서다.", "",
    `| 주입 모드 | ${columns.map(([title]) => title).join(" | ")} |`, `|${"---|".repeat(columns.length + 1)}`,
    ...modes.map(mode => row(mode, normal.filter(run => run.mode === mode))),
    ...(diagnostic.length ? [row("none, max-opt=1 (진단)", diagnostic)] : []), "",
    "## 보조 지표(판정표에 넣지 않음)", "",
    "| 주입 모드 | 스냅샷 array 바이트 기울기 (B/회) | 후반 150회 힙 기울기 (B/회) | 주입 해제 후 L1 | 실행 시간(초) |", "|---|---|---|---|---|",
    ...[...modes.map(mode => [mode, normal.filter(run => run.mode === mode)]), ...(diagnostic.length ? [["none, max-opt=1", diagnostic]] : [])].map(([label, runs]) => {
      const count = runs.filter(run => run.kind === "count"), lifetime = runs.filter(run => run.kind === "lifetime"), bytes = runs.filter(run => run.kind === "bytes");
      return `| ${label} | ${cell(count, "arrayBytes", score => signed(score.slope, 0))} | ${cell(bytes, "lateBytes", score => signed(score.slope, 0))} | ${lifetime.filter(run => run.completed).map(run => run.releasedControl.alive).join(" / ") || "-"} | ${runs.map(run => run.seconds.toFixed(0)).join(" / ")} |`;
    }), "",
    "## 실패한 실행", "", ...(summary.runs.filter(run => !run.completed).map(run => `- ${run.kind} ${run.mode} #${run.repeat}: ${run.error}`).concat("") ), "",
  ].join("\n");
}
