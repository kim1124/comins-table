// node bench/runner/categories.mjs <before.heapsnapshot[.gz]> <after.heapsnapshot[.gz]> [출력 개수]
// 두 스냅샷의 JS 힙 바이트 차이를 V8 코드·메타데이터와 일반 객체로 나눈다. native·synthetic 노드는 JS 힙이 아니므로 뺀다.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const load = file => {
  const raw = readFileSync(file), heap = JSON.parse(file.endsWith(".gz") ? gunzipSync(raw) : raw);
  const { node_fields: nf, node_types: nt, edge_fields: ef, edge_types: et } = heap.snapshot.meta;
  const W = nf.length, E = ef.length, N = heap.nodes.length / W, SIZE = nf.indexOf("self_size"), EDGES = nf.indexOf("edge_count");
  const start = new Uint32Array(N + 1);
  for (let i = 0; i < N; i += 1) start[i + 1] = start[i] + heap.nodes[i * W + EDGES];
  const type = i => nt[0][heap.nodes[i * W]], size = i => heap.nodes[i * W + SIZE];
  const name = i => heap.strings[heap.nodes[i * W + 1]].replace(/\d+/gu, "#").slice(0, 60);
  // 강한 간선으로 가장 가까운 보유자.
  const parent = new Int32Array(N).fill(-1), via = new Int32Array(N), queue = [0]; parent[0] = 0;
  for (let q = 0; q < queue.length; q += 1) for (let e = start[queue[q]]; e < start[queue[q] + 1]; e += 1) {
    const to = heap.edges[e * E + 2] / W;
    if (et[0][heap.edges[e * E]] === "weak" || parent[to] >= 0) continue;
    parent[to] = queue[q]; via[to] = e; queue.push(to);
  }
  const edge = e => { const kind = et[0][heap.edges[e * E]], value = heap.edges[e * E + 1]; return kind === "element" || kind === "hidden" ? "#" : heap.strings[value].replace(/\d+/gu, "#").slice(0, 40); };
  const isCode = i => type(i) === "code" || type(i) === "object shape" || (type(i) === "hidden" && /^system \/|^\(/u.test(name(i)));
  const groups = new Map(), totals = {};
  for (let i = 1; i < N; i += 1) {
    // V8은 배열 리터럴이 공유하는 원소 저장소를 code로 표시하지만 소유자는 배열이다.
    const kind = type(i) === "code" && /^\(object (elements|properties)\)$/u.test(name(i)) ? "array" : type(i), bytes = size(i);
    if (kind === "native" || kind === "synthetic" || !bytes) continue;
    let category;
    if (kind === "code" || kind === "object shape") category = "V8 코드·메타데이터";
    else if (kind === "hidden") category = "V8 내부";
    else if (["array", "string", "concatenated string", "sliced string", "number"].includes(kind)) {
      // 내부 배열·문자열·숫자는 이름이 없으므로 가장 가까운 보유자로 나눈다.
      let owner = parent[i]; while (owner > 0 && ["array", "string", "concatenated string", "sliced string", "number", "hidden"].includes(type(owner)) || (owner > 0 && /^\(object (elements|properties)\)$/u.test(name(owner)))) owner = parent[owner];
      category = owner < 0 ? "보유 경로 없음" : owner === 0 || type(owner) === "synthetic" ? "V8 루트가 보유" : isCode(owner) ? "V8 코드가 보유" : "객체가 보유";
      category = `${kind.includes("string") ? "문자열" : kind === "array" ? "내부 배열" : "숫자"}: ${category}`;
    } else category = kind === "closure" ? "함수(closure)" : kind === "object" ? "객체" : kind;
    totals[category] ??= [0, 0]; totals[category][0] += bytes; totals[category][1] += 1;
    const holder = parent[i] < 0 ? "(경로 없음)" : `${type(parent[i])}:${name(parent[i])} .${edge(via[i])}`;
    const key = `${category} | ${kind}:${kind.includes("string") ? "" : name(i)} <- ${holder}`;
    const group = groups.get(key) ?? [0, 0]; group[0] += bytes; group[1] += 1; groups.set(key, group);
  }
  return { groups, totals };
};
const before = load(process.argv[2]), after = load(process.argv[3]), limit = Number(process.argv[4] ?? 15);
const sum = value => Object.values(value.totals).reduce((total, [bytes]) => total + bytes, 0), total = sum(after) - sum(before);
console.log(`JS 힙 합계 ${sum(before)} -> ${sum(after)} (${total >= 0 ? "+" : ""}${total}, ${(total / sum(before) * 100).toFixed(2)}%)`);
for (const [category, delta, count] of Object.keys({ ...before.totals, ...after.totals }).map(key => [key, (after.totals[key]?.[0] ?? 0) - (before.totals[key]?.[0] ?? 0), (after.totals[key]?.[1] ?? 0) - (before.totals[key]?.[1] ?? 0)]).sort((a, b) => b[1] - a[1])) if (delta || count) console.log(`${String(delta).padStart(9)} B ${String(count).padStart(6)}개 ${(delta / total * 100).toFixed(1).padStart(6)}%  ${category}`);
console.log("-- 증가 상위");
const changes = [...after.groups].map(([key, [bytes, count]]) => [key, bytes - (before.groups.get(key)?.[0] ?? 0), count - (before.groups.get(key)?.[1] ?? 0)]).sort((a, b) => b[1] - a[1]);
for (const [key, bytes, count] of changes.slice(0, limit)) console.log(`${String(bytes).padStart(9)} B ${String(count).padStart(6)}개  ${key}`);
