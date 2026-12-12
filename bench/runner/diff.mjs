// node bench/runner/diff.mjs <first.gz> <last.gz>  두 스냅샷에서 늘어난 object 노드를 보유 간선별 개수로 비교한다.
// V8은 스냅샷을 전달한 뒤 ID 표를 비우므로 추적을 켜지 않은 실행에서는 객체 ID를 비교할 수 없다.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const read = file => {
  const heap = JSON.parse(gunzipSync(readFileSync(file)));
  const { node_fields: nf, node_types: nt, edge_fields: ef, edge_types: et } = heap.snapshot.meta;
  const W = nf.length, E = ef.length, groups = new Map();
  const label = i => `${nt[0][heap.nodes[i * W]]}:${heap.strings[heap.nodes[i * W + 1]].replace(/@\d+/gu, "@").replace(/127\.0\.0\.1:\d+/gu, "host").slice(0, 70)}`;
  let edge = 0;
  for (let from = 0; from < heap.nodes.length / W; from += 1) {
    const end = edge + heap.nodes[from * W + nf.indexOf("edge_count")];
    for (; edge < end; edge += 1) {
      const kind = et[0][heap.edges[edge * E]], to = heap.edges[edge * E + 2] / W;
      if (kind === "weak" || nt[0][heap.nodes[to * W]] !== "object") continue;
      const key = `${label(from)} --${kind}:${["element", "hidden"].includes(kind) ? "#" : heap.strings[heap.edges[edge * E + 1]].replace(/\d+/gu, "#")}--> ${label(to)}`;
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
  }
  return groups;
};
const before = read(process.argv[2]), after = read(process.argv[3]);
const changes = [...after].map(([key, count]) => [key, count - (before.get(key) ?? 0)]).filter(([, delta]) => delta > 0).sort((a, b) => b[1] - a[1]);
for (const [key, delta] of changes.slice(0, 20)) console.log(`+${delta}`.padStart(6), key);
