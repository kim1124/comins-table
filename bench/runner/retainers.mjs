// node bench/runner/retainers.mjs <file.heapsnapshot.gz> [이름 정규식]  분리된 DOM의 최단 강한 보유 경로를 출력한다.
// node bench/runner/retainers.mjs <file.heapsnapshot.gz> --registry     등록부가 가리키는 생존 객체의 경로를 종류별로 출력한다.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const heap = JSON.parse(gunzipSync(readFileSync(process.argv[2])));
const pattern = new RegExp(process.argv[3]?.startsWith("--") ? "." : process.argv[3] ?? "^(Detached )?<(table|section|main|div)", "u");
const { node_fields: nf, node_types: nt, edge_fields: ef, edge_types: et } = heap.snapshot.meta;
const W = nf.length, E = ef.length, N = heap.nodes.length / W;
const edgeCount = nf.indexOf("edge_count"), detached = nf.indexOf("detachedness"), id = nf.indexOf("id");
const start = new Uint32Array(N + 1);
for (let i = 0; i < N; i += 1) start[i + 1] = start[i] + heap.nodes[i * W + edgeCount];
const label = i => `${nt[0][heap.nodes[i * W]]}:${heap.strings[heap.nodes[i * W + 1]].slice(0, 90)}@${heap.nodes[i * W + id]}`;
const parent = new Int32Array(N).fill(-1), via = new Int32Array(N), queue = [0];
parent[0] = 0;
for (let q = 0; q < queue.length; q += 1) {
  const from = queue[q];
  for (let e = start[from]; e < start[from + 1]; e += 1) {
    const type = et[0][heap.edges[e * E]], to = heap.edges[e * E + 2] / W;
    if (type === "weak" || parent[to] >= 0) continue;
    parent[to] = from; via[to] = e; queue.push(to);
  }
}
const edgeName = e => { const type = et[0][heap.edges[e * E]], value = heap.edges[e * E + 1]; return `${type}:${type === "element" || type === "hidden" ? value : heap.strings[value]}`; };
const printPath = hit => {
  const path = [];
  for (let i = hit; i !== 0; i = parent[i]) path.unshift(`  --${edgeName(via[i])}--> ${label(i)}`);
  console.log(`${label(hit)}\n${path.join("\n")}`);
};
if (process.argv.includes("--registry")) {
  const child = (from, name) => {
    for (let e = start[from]; e < start[from + 1]; e += 1) if (["property", "internal", "weak"].includes(et[0][heap.edges[e * E]]) && heap.strings[heap.edges[e * E + 1]] === name) return heap.edges[e * E + 2] / W;
  };
  const groups = new Map();
  for (let i = 0; i < N; i += 1) {
    if (nt[0][heap.nodes[i * W]] !== "object") continue;
    const kind = child(i, "kind"), ref = child(i, "ref");
    if (kind === undefined || ref === undefined || heap.strings[heap.nodes[ref * W + 1]] !== "WeakRef") continue;
    const target = child(ref, "target");
    if (target === undefined) throw new Error("WeakRef target edge not found");
    const name = heap.strings[heap.nodes[kind * W + 1]];
    groups.set(name, [...(groups.get(name) ?? []), target]);
  }
  for (const [kind, targets] of groups) {
    console.log(`== ${kind}: ${targets.length}`);
    if (parent[targets[0]] < 0) console.log("  강한 경로 없음"); else printPath(targets.at(-1));
  }
} else {
  const hits = queue.filter(i => heap.nodes[i * W + detached] === 2 && pattern.test(heap.strings[heap.nodes[i * W + 1]]));
  console.log(`reachable detached: ${queue.filter(i => heap.nodes[i * W + detached] === 2).length}, matched: ${hits.length}`);
  hits.slice(0, 3).forEach(printPath);
}
