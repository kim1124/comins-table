import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseSync } from "rolldown/utils";
import { expect, it } from "vitest";

type Node = { type: string; [key: string]: unknown };
const root = path.resolve(import.meta.dirname, "../src");

/** 함수 이름이 CominsLifetime 등록 외의 자리에서 그대로 쓰이면 압축기가 다시 렌더 안으로 합칠 수 있다. */
function findLifetimeUses(file: string, source: string) {
  const registered = new Set<string>();
  const direct: string[] = [];
  const visit = (node: Node, visitor: (node: Node, parent: Node | null, key: string) => boolean, parent: Node | null = null, key = "") => {
    if (!visitor(node, parent, key)) return;
    for (const [childKey, value] of Object.entries(node)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        if (child && typeof child === "object" && typeof (child as Node).type === "string") visit(child as Node, visitor, node, childKey);
      }
    }
  };
  const program = parseSync(file, source, { lang: file.endsWith("x") ? "tsx" : "ts" }).program as unknown as Node;
  const isRegistry = (node: Node) => node.type === "VariableDeclarator" && (node.id as Node).name === "CominsLifetime";
  visit(program, node => {
    if (!isRegistry(node)) return true;
    const object = ((node.init as Node).arguments as Node[])[0]!;
    for (const property of object.properties as Node[]) registered.add((property.value as Node).name as string);
    return false;
  });
  visit(program, (node, parent, key) => {
    if (isRegistry(node) || node.type === "ImportDeclaration" || node.type === "ExportSpecifier" || node.type.startsWith("TS")) return false;
    const name = node.type === "Identifier" ? node.name as string : "";
    const declaration = parent?.type === "FunctionDeclaration" && key === "id";
    const member = (parent?.type === "MemberExpression" && key === "property") || (parent?.type === "Property" && key === "key" && !parent.shorthand);
    if (registered.has(name) && !declaration && !member) direct.push(name);
    return true;
  });
  return { registered, direct };
}

it("calls every registered lifetime function through CominsLifetime", () => {
  const direct: string[] = [];
  let count = 0;
  for (const name of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/.test(name)) continue;
    const source = readFileSync(path.join(root, name), "utf8");
    if (!source.includes("const CominsLifetime =")) continue;
    const result = findLifetimeUses(name, source);
    count += result.registered.size;
    direct.push(...result.direct.map(item => `${name}: ${item}`));
  }
  expect(count).toBeGreaterThan(0);
  expect(direct).toEqual([]);
});

it("detects a lifetime function that is called directly or passed by value", () => {
  const source = (use: string) => `function create() { return () => {}; }\nfunction Table() { ${use}; }\nconst CominsLifetime = Object.freeze({ create });`;
  expect(findLifetimeUses("a.tsx", source("CominsLifetime.create()")).direct).toEqual([]);
  expect(findLifetimeUses("a.tsx", source("create()")).direct).toEqual(["create"]);
  expect(findLifetimeUses("a.tsx", source("useState(create)")).direct).toEqual(["create"]);
});
