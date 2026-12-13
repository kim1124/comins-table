import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";

import { SyntaxKind, createScanner, isTokenKind, skipTrivia } from "typescript/unstable/ast";
import { API, DiagnosticCategory } from "typescript/unstable/sync";

import { exampleContexts, exampleParityExceptions } from "./documentation-example-contexts.mjs";

const marker = /^<!-- comins-doc-example: ([a-z0-9]+(?:-[a-z0-9]+)*) -->$/u;
const displayProperties = new Set(["label", "title", "alt", "aria-label", "placeholder"]);
const jsTsLanguages = new Set([
  "ts", "tsx", "js", "jsx", "javascript", "typescript", "mjs", "cjs", "mts", "cts",
  "javascriptreact", "typescriptreact",
]);
const suppression = /@ts-(?:ignore|nocheck|expect-error)\b/u;

function fenceLine(line) {
  const quote = /^(?: {0,3}>[ \t]?)+/u.exec(line)?.[0] ?? "";
  const rest = line.slice(quote.length);
  return {
    text: rest.replace(/^[ \t]*/u, ""),
    depth: quote.split(">").length - 1,
    indented: /^(?: {4}| {0,3}\t)/u.test(rest),
  };
}

export function extractDocumentationExamples(path, markdown) {
  const lines = markdown.split(/\r?\n/u);
  const examples = [];

  for (let index = 0; index < lines.length; index += 1) {
    const { text, depth, indented } = fenceLine(lines[index]);
    const opening = /^(`{3,}|~{3,})[ \t]*(\S*)/u.exec(text);
    if (!opening) continue;

    const [, fence, info] = opening;
    const language = info.toLowerCase();
    const first = index + 1;
    const closing = new RegExp(`^${fence[0]}{${fence.length},}[ \\t]*$`, "u");
    let closed = false;
    while (++index < lines.length) {
      const candidate = fenceLine(lines[index]);
      if ((depth && candidate.depth < depth) || (indented && !candidate.indented && candidate.text)) break;
      if (candidate.depth === depth && candidate.indented === indented && closing.test(candidate.text)) {
        closed = true;
        break;
      }
    }
    if (!closed && index < lines.length) index -= 1;
    if (!jsTsLanguages.has(language)) continue;

    if (depth || indented || (language !== "ts" && language !== "tsx")) {
      examples.push({ path, line: first, error: "Write JavaScript and TypeScript examples in top-level ts or tsx fences." });
      continue;
    }

    examples.push({
      path,
      line: first + 1,
      id: marker.exec(lines[first - 2]?.trim() ?? "")?.[1],
      extension: language === "tsx" ? "tsx" : "ts",
      code: lines.slice(first, index).join("\n"),
      closed,
    });
  }
  return examples;
}

export function checkDocumentationExamples(root, examples, entrypoints, {
  contexts = exampleContexts,
  exceptions = exampleParityExceptions,
} = {}) {
  const violations = [];
  const pairs = new Map();
  const prepared = [];
  const usedContexts = new Set();

  for (const example of examples) {
    const location = `${example.path}:${example.line}`;
    if (example.error) {
      violations.push(`${location} DOC001 ${example.error}`);
      continue;
    }
    if (!example.closed) violations.push(`${location} DOC001 Unclosed TypeScript fence`);
    if (!example.id) violations.push(`${location} DOC001 Missing example ID immediately above fence`);

    const guide = /^docs\/(user|ko)\/(.+\.md)$/u.exec(example.path);
    const guidePath = guide?.[2].replace(/(^|\/)(\d+)-[^/]+\.md$/u, "$1$2") ?? example.path;
    const key = `${guidePath}/${example.id}`;
    const language = guide?.[1] ?? "standalone";
    if (!pairs.has(key)) pairs.set(key, {});
    const pair = pairs.get(key);
    if (pair[language]) violations.push(`${location} DOC001 Duplicate example ID: ${example.id}`);
    const context = contexts[key];
    if (context) usedContexts.add(key);
    const prefix = ["export {};", context?.before, ""].filter((part) => part !== undefined).join("\n");
    const source = `${prefix}${example.code}\n${context?.after ?? ""}\n`;
    const preparedExample = { ...example, prefix, source };
    pair[language] = preparedExample;
    prepared.push(preparedExample);
  }
  for (const key of Object.keys(contexts)) {
    if (!usedContexts.has(key)) violations.push(`DOC001 Unused documentation example context: ${key}`);
  }

  const fingerprints = compileExamples(root, prepared, entrypoints, violations);
  const usedExceptions = new Set();
  for (const [key, { user, ko }] of pairs) {
    if (!user && !ko) continue;
    if (user && ko && user.extension === ko.extension && fingerprints.get(user) === fingerprints.get(ko)) continue;

    if (exceptions[key]?.trim()) {
      usedExceptions.add(key);
      continue;
    }
    const anchor = ko ?? user;
    const detail = ko && user
      ? `Differs from ${user.path}:${user.line}`
      : `Missing ${ko ? "English" : "Korean"} example`;
    violations.push(`${anchor.path}:${anchor.line} DOC002 ${detail} (${key})`);
  }
  for (const key of Object.keys(exceptions)) {
    if (!usedExceptions.has(key)) violations.push(`DOC002 Unused documentation example parity exception: ${key}`);
  }
  return violations;
}

function compileExamples(root, examples, entrypoints, violations) {
  const fingerprints = new Map();
  if (examples.length === 0) return fingerprints;

  const directory = mkdtempSync(join(tmpdir(), "comins-doc-examples-"));
  const api = new API({ cwd: root });
  let snapshot;
  try {
    symlinkSync(resolve(root, "node_modules"), join(directory, "node_modules"), "junction");
    const configPath = join(directory, "tsconfig.json");
    const files = new Map(examples.map((example, index) => [
      join(directory, `example-${index}.${example.extension}`), example,
    ]));
    for (const [file, example] of files) writeFileSync(file, example.source);

    const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
    const paths = Object.fromEntries(Object.entries(entrypoints).map(([specifier, { source }]) => [
      specifier, [resolve(root, source)],
    ]));
    const cssExport = pkg.exports?.["./styles.css"];
    const supportFiles = [];
    if (typeof cssExport === "string" && existsSync(resolve(root, cssExport))) {
      const styleTypes = join(directory, "styles.d.ts");
      writeFileSync(styleTypes, 'declare module "comins-table/styles.css" {}\n');
      supportFiles.push(styleTypes);
    }
    writeFileSync(configPath, JSON.stringify({
      extends: resolve(root, "tsconfig.json"),
      compilerOptions: {
        paths,
        types: [],
        noUncheckedSideEffectImports: true,
        declaration: false,
        declarationMap: false,
      },
      files: [...files.keys(), ...supportFiles],
      include: [],
    }));

    snapshot = api.updateSnapshot({ openProjects: [configPath] });
    const project = snapshot.getProject(configPath);
    if (!project) throw new Error("Could not load documentation examples TypeScript project");

    const diagnostics = [
      ...project.program.getConfigFileParsingDiagnostics(),
      ...project.program.getGlobalDiagnostics(),
      ...project.program.getProgramDiagnostics(),
      ...project.program.getSyntacticDiagnostics(),
      ...project.program.getSemanticDiagnostics(),
    ];
    for (const diagnostic of diagnostics) {
      if (diagnostic.category !== DiagnosticCategory.Error) continue;
      const example = diagnostic.fileName && files.get(resolve(diagnostic.fileName));
      let location = diagnostic.fileName ? relative(root, diagnostic.fileName) : "Documentation examples";
      if (example) {
        const offset = diagnostic.pos - example.prefix.length;
        const inFence = offset >= 0 && offset <= example.code.length;
        const line = inFence ? example.code.slice(0, offset).split("\n").length - 1 : 0;
        location = `${example.path}:${example.line + line}${inFence ? "" : " (example context)"}`;
      }
      violations.push(`${location} TS${diagnostic.code} ${diagnostic.text}`);
    }

    for (const [file, example] of files) {
      const source = project.program.getSourceFile(file);
      if (!source) throw new Error(`TypeScript did not load ${example.path}:${example.line}`);
      const offset = findSuppression(source, example);
      if (offset !== undefined) {
        const line = example.line + example.code.slice(0, offset).split("\n").length - 1;
        violations.push(`${example.path}:${line} DOC001 TypeScript suppression directive`);
      }
      fingerprints.set(example, JSON.stringify(codeShape(source, {
        source,
        scanner: createScanner(true, source.languageVariant),
        checker: project.checker,
        sourceDirectory: resolve(root, "src") + sep,
        reads: readProperties(source),
      })));
    }
    return fingerprints;
  } finally {
    snapshot?.dispose();
    api.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

function findSuppression(source, example) {
  if (!suppression.test(example.code)) return undefined;
  const from = example.prefix.length;
  const to = from + example.code.length;
  const scanner = createScanner(false, source.languageVariant);
  let found;

  // AST leaves delimit literals, including regexes, JSX text and interpolated
  // templates. Scan only the trivia and punctuation outside those tokens.
  function scan(start, end) {
    if (found !== undefined || start >= end || end <= from || start >= to) return;
    scanner.setText(source.text, start, end - start);
    for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
      if (kind !== SyntaxKind.SingleLineCommentTrivia && kind !== SyntaxKind.MultiLineCommentTrivia) continue;
      const match = scanner.getTokenText().search(suppression);
      if (match < 0) continue;
      const at = scanner.getTokenStart() + match;
      if (at >= from && at < to) {
        found = at - from;
        return;
      }
    }
  }

  function walk(node) {
    if (found !== undefined || node.end <= from || node.pos >= to || node.kind === SyntaxKind.JsxText) return;
    let start = node.pos;
    if (isTokenKind(node.kind)) {
      scan(start, Math.min(node.end, skipTrivia(source.text, start)));
      return;
    }
    node.forEachChild((child) => {
      scan(start, child.pos);
      walk(child);
      start = Math.max(start, child.end);
    });
    scan(start, node.end);
  }
  walk(source);
  return found;
}

function readProperties(source) {
  const reads = new Set();
  function walk(node, displayed = false) {
    if (!displayed && node.kind === SyntaxKind.PropertyAccessExpression) reads.add(node.name.text);
    if (!displayed && node.kind === SyntaxKind.ElementAccessExpression) reads.add(node.argumentExpression.text);
    if (node.kind === SyntaxKind.BindingElement && node.parent.kind === SyntaxKind.ObjectBindingPattern) {
      reads.add((node.propertyName ?? node.name).text);
    }
    node.forEachChild((child) => {
      walk(child, isDisplayText(node, child, displayed));
    });
  }
  walk(source);
  return reads;
}

function codeShape(node, context, displayText = false) {
  const { scanner, source } = context;
  if (node.kind === SyntaxKind.JsxText) {
    return source.text.slice(node.pos, node.end).trim() ? [node.kind] : undefined;
  }
  if (node.kind === SyntaxKind.JsxExpression && !node.expression) return undefined;
  if (isTokenKind(node.kind)) {
    const isString = [
      SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral,
      SyntaxKind.TemplateHead, SyntaxKind.TemplateMiddle, SyntaxKind.TemplateTail,
    ].includes(node.kind);
    const text = isString
      ? displayText ? "" : node.text
      : source.text.slice(skipTrivia(source.text, node.pos), node.end);
    return [node.kind, text];
  }

  // TS omits some tokens from its children, including unary operators and
  // type-only import/export modifiers. Include tokens in the gaps as well.
  const parts = [];
  let start = node.pos;
  function appendTokens(end) {
    if (start >= end) return;
    scanner.setText(source.text, start, end - start);
    for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
      if (kind !== SyntaxKind.CommaToken && kind !== SyntaxKind.SemicolonToken) parts.push(scanner.getTokenText());
    }
  }
  node.forEachChild((child) => {
    appendTokens(child.pos);
    const shape = codeShape(child, context, isDisplayText(node, child, displayText, context));
    if (shape) parts.push(shape);
    start = Math.max(start, child.end);
  });
  appendTokens(node.end);
  return [node.kind, parts];
}

// Translate display copy while preserving module paths, identifiers, operators,
// filter values, and the expressions interpolated into displayed strings.
function isDisplayText(node, child, inherited, context) {
  switch (node.kind) {
    case SyntaxKind.PropertyAssignment: {
      if (child !== node.initializer) return false;
      if (inherited === "headerOverrides") return true;
      const name = node.name.text;
      if (!context || context.reads.has(name) || (!displayProperties.has(name) && name !== "headerOverrides")) return false;
      const type = context.checker.getContextualType(node.parent);
      if (!type) return false;
      const types = type.isUnionType() ? type.getTypes() : [type];
      const displayProperty = types.some((member) =>
        context.checker.getPropertyOfType(member, name)?.declarations.some((declaration) => {
          const path = declaration.resolve()?.getSourceFile().fileName;
          return path && resolve(path).startsWith(context.sourceDirectory);
        })
      );
      return displayProperty && (name === "headerOverrides" ? name : true);
    }
    case SyntaxKind.JsxAttribute: {
      const tag = node.parent.parent.tagName;
      return child === node.initializer && tag.kind === SyntaxKind.Identifier &&
        /^[a-z][a-z0-9]*$/u.test(tag.text) && displayProperties.has(node.name.text);
    }
    case SyntaxKind.JsxExpression:
      return inherited || [SyntaxKind.JsxElement, SyntaxKind.JsxFragment].includes(node.parent?.kind);
    case SyntaxKind.TemplateExpression:
    case SyntaxKind.TemplateSpan:
      return inherited && child !== node.expression;
    case SyntaxKind.ConditionalExpression:
      return inherited && (child === node.whenTrue || child === node.whenFalse);
    case SyntaxKind.ParenthesizedExpression:
      return inherited;
    case SyntaxKind.ObjectLiteralExpression:
      return inherited === "headerOverrides" ? inherited : false;
    default:
      return false;
  }
}
