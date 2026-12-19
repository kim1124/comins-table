import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parseSync } from "rolldown/utils";
import type { Plugin } from "vite";

/**
 * 최악의 압축기를 흉내 낸다. Comins 소스의 모듈 수준 함수 선언 중 한 번만 호출되는 것을
 * 호출 위치에 IIFE로 펼친다. 압축기가 함수 경계를 없애도 수명 분리가 유지되는지 확인하는 진단용이다.
 */
type Node = { type: string; start: number; end: number; [key: string]: unknown };
const isFunction = (node: Node) => node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression";

function children(node: Node) {
  const out: [Node, string][] = [];
  for (const key in node) {
    if (key === "start" || key === "end" || key === "type") continue;
    const value = node[key];
    if (Array.isArray(value)) for (const item of value) { if (item && typeof (item as Node).type === "string") out.push([item as Node, key]); }
    else if (value && typeof (value as Node).type === "string") out.push([value as Node, key]);
  }
  return out;
}

function patternNames(pattern: Node | null | undefined): string[] {
  if (!pattern) return [];
  switch (pattern.type) {
    case "Identifier": return [pattern.name as string];
    case "ArrayPattern": return (pattern.elements as (Node | null)[]).flatMap(patternNames);
    case "ObjectPattern": return (pattern.properties as Node[]).flatMap(property => patternNames((property.value ?? property.argument) as Node));
    case "AssignmentPattern": return patternNames(pattern.left as Node);
    case "RestElement": return patternNames(pattern.argument as Node);
    default: return [];
  }
}

/** 함수 안에서 선언되는 모든 이름(매개변수, 변수, 함수, 클래스, catch). 중첩 함수 포함. */
function declaredNames(root: Node) {
  const names = new Set<string>();
  (function walk(node: Node) {
    if (isFunction(node)) {
      if (node !== root && node.type === "FunctionDeclaration" && node.id) names.add((node.id as Node).name as string);
      if (node.type === "FunctionExpression" && node.id) names.add((node.id as Node).name as string);
      for (const parameter of node.params as Node[]) patternNames(parameter).forEach(name => names.add(name));
    }
    if (node.type === "VariableDeclarator") patternNames(node.id as Node).forEach(name => names.add(name));
    if (node.type === "ClassDeclaration" && node.id) names.add((node.id as Node).name as string);
    if (node.type === "CatchClause" && node.param) patternNames(node.param as Node).forEach(name => names.add(name));
    for (const [child] of children(node)) walk(child);
  })(root);
  return names;
}

function referencedNames(root: Node) {
  const names = new Set<string>();
  (function walk(node: Node, key: string, parent: Node | null) {
    if (node.type === "Identifier") {
      const property = parent?.type === "MemberExpression" && key === "property" && !parent.computed;
      const objectKey = parent?.type === "Property" && key === "key" && !parent.computed && !parent.shorthand;
      if (!property && !objectKey) names.add(node.name as string);
    }
    for (const [child, childKey] of children(node)) walk(child, childKey, node);
  })(root, "", null);
  return names;
}

export function inlineSingleUseFunctions(code: string, allowed: Set<string>) {
  const inlined: string[] = [];
  const skipped: string[] = [];
  for (let pass = 0; pass < 8; pass++) {
    const program = parseSync("chunk.js", code, { lang: "js" }).program as unknown as Node;
    const declarations = new Map<string, Node>();
    for (const statement of program.body as Node[]) {
      if (statement.type !== "FunctionDeclaration" || !statement.id || statement.async || statement.generator) continue;
      const name = (statement.id as Node).name as string;
      if (allowed.has(name.replace(/\$\d+$/, ""))) declarations.set(name, statement);
    }
    const references = new Map<string, { node: Node; parent: Node | null; key: string; functions: Node[] }[]>();
    (function walk(node: Node, key: string, parent: Node | null, functions: Node[]) {
      if (node.type === "Identifier" && declarations.has(node.name as string)) {
        const declarationName = (parent?.type === "FunctionDeclaration" && key === "id");
        const property = parent?.type === "MemberExpression" && key === "property" && !parent.computed;
        const objectKey = parent?.type === "Property" && key === "key" && !parent.computed && !parent.shorthand;
        if (!declarationName && !property && !objectKey) {
          const list = references.get(node.name as string) ?? [];
          list.push({ node, parent, key, functions });
          references.set(node.name as string, list);
        }
      }
      const next = isFunction(node) ? [...functions, node] : functions;
      for (const [child, childKey] of children(node)) walk(child, childKey, node, next);
    })(program, "", null, []);

    const edits: { start: number; end: number; text: string }[] = [];
    const claimed: Node[] = [];
    const eligible = new Map<string, Node>();
    for (const [name, declaration] of declarations) {
      const uses = references.get(name) ?? [];
      if (uses.length !== 1) continue;
      const [use] = uses;
      if (use.parent?.type !== "CallExpression" || use.key !== "callee" || use.functions.length === 0) continue;
      eligible.set(name, declaration);
    }
    for (const [name, declaration] of eligible) {
      const [use] = references.get(name)!;
      // 펼쳐질 다른 함수 안의 호출은 그 함수가 펼쳐진 다음 pass에서 처리한다.
      if ([...eligible.values()].some(other => other !== declaration && other.start <= use.node.start && use.node.end <= other.end)) continue;
      if (claimed.some(other => (other.start <= use.node.start && use.node.end <= other.end) || (declaration.start <= other.start && other.end <= declaration.end))) continue;
      const own = declaredNames(declaration);
      const free = [...referencedNames(declaration.body as Node)].filter(identifier => !own.has(identifier));
      const enclosing = new Set(use.functions.flatMap(fn => [...declaredNames(fn)]));
      const conflict = free.find(identifier => enclosing.has(identifier));
      if (conflict) { skipped.push(`${name} (shadowed: ${conflict})`); continue; }
      const source = code.slice(declaration.start, declaration.end);
      edits.push({ start: use.node.start, end: use.node.end, text: `(${source})` });
      edits.push({ start: declaration.start, end: declaration.end, text: "" });
      claimed.push(declaration);
      inlined.push(name);
    }
    if (edits.length === 0) break;
    edits.sort((left, right) => right.start - left.start);
    for (const edit of edits) code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
  }
  return { code, inlined, skipped };
}

async function collectSourceFunctionNames(sourceRoot: string) {
  const names = new Set<string>();
  async function walk(directory: string) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(file);
      else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.|\.d\.ts$/.test(entry.name)) {
        const source = await readFile(file, "utf8");
        const program = parseSync(file, source, { lang: file.endsWith("x") ? "tsx" : "ts" }).program as unknown as Node;
        for (const statement of program.body as Node[]) {
          const declaration = (statement.type === "ExportNamedDeclaration" ? statement.declaration : statement) as Node | null;
          if (declaration?.type === "FunctionDeclaration" && declaration.id) names.add((declaration.id as Node).name as string);
        }
      }
    }
  }
  await walk(path.join(sourceRoot, "src"));
  return names;
}

/** only를 주면 그 이름의 함수만 펼친다. 위치 하나가 단독으로 데이터를 남기는지 가리는 데 쓴다. */
export function forceInlineCominsFunctions(sourceRoot: string, report: (result: { inlined: string[]; skipped: string[] }) => void, only?: Set<string>): Plugin {
  let allowed: Set<string> | undefined;
  return {
    name: "comins-force-inline-single-use",
    apply: "build",
    async buildStart() {
      const names = await collectSourceFunctionNames(sourceRoot);
      allowed = only ? new Set([...names].filter(name => only.has(name))) : names;
    },
    renderChunk(code) {
      const result = inlineSingleUseFunctions(code, allowed!);
      report({ inlined: result.inlined, skipped: result.skipped });
      return { code: result.code, map: null };
    },
  };
}
