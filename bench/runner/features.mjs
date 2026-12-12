// node bench/runner/features.mjs virtualization viewport ...
// 기능마다 정상 3회와 매회 누수 주입 1회를 새 브라우저에서 실행하고, 정상 실행의 신호와 대조군 검출 여부를 요약한다.
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cache, features } from "./build.mjs";
import { scoreLateGrowth } from "./score.mjs";

const runner = fileURLToPath(new URL("./run.mjs", import.meta.url));
const load = async out => {
  const { runs } = JSON.parse(await readFile(path.join(cache, out, "summary.json"), "utf8"));
  for (const run of runs) if (run.completed && run.kind === "count") run.scores.lateObjects = scoreLateGrowth(run.points.map(point => point.cycle), run.points.map(point => point.objects));
  return runs;
};
const pick = (runs, kind, key, read) => runs.filter(run => run.kind === kind).map(run => run.completed ? `${run.scores[key].fail ? "**FAIL**" : "PASS"} ${read(run.scores[key])}` : "실행 실패").join("<br>");

const reportOnly = process.argv.includes("--report-only");
for (const feature of process.argv.slice(2).filter(value => !value.startsWith("--"))) {
  if (!features.includes(feature)) throw new Error(`Unknown feature: ${feature}`);
  if (!reportOnly) for (const [mode, repeats] of [["none", 3], ["leak-every-cycle", 1]]) for (const kind of ["lifetime", "count"]) {
    const { status } = spawnSync(process.execPath, [runner, `--feature=${feature}`, `--only=${kind}`, `--modes=${mode}`, `--repeats=${repeats}`, `--out=p0/${feature}-${mode}-${kind}`], { stdio: "inherit" });
    if (status) console.log(`${feature} ${mode} ${kind}: exit ${status}`);
  }
  const rows = [];
  for (const mode of ["none", "leak-every-cycle"]) {
    const runs = [...await load(`p0/${feature}-${mode}-lifetime`), ...await load(`p0/${feature}-${mode}-count`)];
    const slope = score => score.slope.toFixed(2);
    rows.push(`| ${feature} | ${mode} | ${pick(runs, "lifetime", "retired", score => score.alive)} | ${pick(runs, "lifetime", "pending", score => `${score.alive} (대기 ${score.held})`)} | ${pick(runs, "lifetime", "store", slope)} | ${pick(runs, "count", "objects", score => `${slope(score)} (${score.first}→${score.last})`)} | ${pick(runs, "count", "lateObjects", slope)} | ${pick(runs, "count", "listeners", slope)} | ${pick(runs, "count", "nodes", slope)} |`);
  }
  await writeFile(path.join(cache, "p0", `${feature}.md`), ["| 기능 | 모드 | 퇴역 객체 | 응답 대기 중 보유 | 저장소 기울기 | 객체 기울기(30회) | 객체 기울기(후반 15회, 보조) | 리스너 | DOM |", "|---|---|---|---|---|---|---|---|---|", ...rows, ""].join("\n"));
  console.log(rows.join("\n"));
}
