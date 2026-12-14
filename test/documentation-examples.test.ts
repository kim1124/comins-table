import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  checkDocumentationExamples,
  extractDocumentationExamples,
} from "../scripts/check-documentation-examples.mjs";
import {
  collectDocumentationContractEvidence,
  loadDocumentationManifest,
  validateDocumentationContract,
} from "../scripts/check-documentation-contract.mjs";
import { exampleContexts } from "../scripts/documentation-example-contexts.mjs";

const root = process.cwd();
const manifest = loadDocumentationManifest(root);

function markdown(code: string, language = "tsx") {
  return ["# Example", "", "<!-- comins-doc-example: sample -->", `\x60\x60\x60${language}`, code, "\x60\x60\x60"].join("\n");
}

function check(code: string, before?: string) {
  const examples = extractDocumentationExamples("README.md", markdown(code));
  const contexts = before ? { "README.md/sample": { before } } : {};
  return checkDocumentationExamples(root, examples, manifest.publicApi.entrypoints, { contexts });
}

function checkPair(english: string, korean: string, exceptions = {}, guide = "01-test.md") {
  const examples = [
    ...extractDocumentationExamples(`docs/user/${guide}`, markdown(english)),
    ...extractDocumentationExamples(`docs/ko/${guide}`, markdown(korean)),
  ];
  return checkDocumentationExamples(root, examples, manifest.publicApi.entrypoints, { contexts: {}, exceptions });
}

describe("Markdown TypeScript examples", () => {
  it("reports a bad prop at its line in the document", () => {
    expect(check(`import { CominsTable } from "comins-table";
const heading = "예제 😀";
<CominsTable columns={[]} data={[]} typoProp={heading} />;`)).toEqual([
      expect.stringMatching(/^README\.md:7 TS2322 .*typoProp/u),
    ]);
  });

  it("rejects a missing export from a public entry point", () => {
    expect(check('import { missingHelper } from "comins-table/core";')).toEqual([
      expect.stringMatching(/^README\.md:5 TS2305 .*missingHelper/u),
    ]);
  });

  it("uses the declared context and rejects an undeclared name", () => {
    const before = 'import { CominsTable } from "comins-table";\ndeclare const rows: { id: string }[];';
    expect(check("<CominsTable columns={[]} data={rows} />;", before)).toEqual([]);
    expect(check("<CominsTable columns={[]} data={rowz} />;", before)).toEqual([
      expect.stringMatching(/^README\.md:5 TS(?:2304|2552) .*rowz/u),
    ]);
  });

  it.each([
    ['import "comins-table/styles.css";\nconst rows = [];', "const rows = [];"],
    ['const sort = { columnId: "name" };', 'const sort = { columnId: "age" };'],
    ['const target = <button>{`Name: ${1}`}</button>;', 'const target = <button>{`이름: ${2}`}</button>;'],
    ["const page = +1;", "const page = -1;"],
    ["let page = 1; page++;", "let page = 1; page--;"],
    [
      'import { CominsTable } from "comins-table";',
      'import type { CominsTable } from "comins-table";',
    ],
    [
      'const user = { label: "Admin" }; if (user.label === "Admin") console.log(user);',
      'const user = { label: "Guest" }; if (user.label === "Admin") console.log(user);',
    ],
    [
      'const result = ({ label: "Admin" }).label === "Admin";',
      'const result = ({ label: "Guest" }).label === "Admin";',
    ],
    [
      'import type { CominsTableColumn } from "comins-table";\nconst { label }: CominsTableColumn<{ name: string }> = { field: "name", label: "Admin" };\nconst result = label === "Admin";',
      'import type { CominsTableColumn } from "comins-table";\nconst { label }: CominsTableColumn<{ name: string }> = { field: "name", label: "Guest" };\nconst result = label === "Admin";',
    ],
    [
      '<button title={("Admin" as string) === "Admin" ? "Save" : "Cancel"} />;',
      '<button title={("Guest" as string) === "Admin" ? "저장" : "취소"} />;',
    ],
  ])("rejects differences in code even when both examples compile", (english, korean) => {
    expect(checkPair(english, korean)).toEqual([
      "docs/ko/01-test.md:5 DOC002 Differs from docs/user/01-test.md:5 (01/sample)",
    ]);
  });

  it("compares unnumbered guides by relative path", () => {
    expect(checkPair("const page = 1;", "const page = 2;", {}, "nested/README.md")).toEqual([
      "docs/ko/nested/README.md:5 DOC002 Differs from docs/user/nested/README.md:5 (nested/README.md/sample)",
    ]);
  });

  it("allows translated display copy and comments", () => {
    expect(checkPair(
      '// English\nimport type { CominsTableColumn } from "comins-table";\nconst column: CominsTableColumn<{ name: string }> = { field: "name", label: "Name" };\n<button title="Save">Save {column.field}</button>;',
      '// 한국어\nimport type { CominsTableColumn } from "comins-table";\nconst column: CominsTableColumn<{ name: string }> = { field: "name", label: "이름" };\n<button title="저장">저장 {column.field}</button>;',
    )).toEqual([]);
  });

  it("requires a reason for an intentional parity difference", () => {
    const english = "const pageSize = 10;";
    const korean = "const pageSize = 20;";
    expect(checkPair(english, korean, { "01/sample": "Use a larger regional dataset." })).toEqual([]);
    expect(checkPair(english, english, { "01/sample": "Use a larger regional dataset." })).toEqual([
      "DOC002 Unused documentation example parity exception: 01/sample",
    ]);
  });

  it("rejects legacy documentation fixture registrations", () => {
    const legacyManifest = {
      ...manifest,
      documentationExamples: {
        "column-pinning": { guide: "docs/user/22-column-pinning.md", fixture: "missing-fixture.tsx" },
      },
    };
    const evidence = collectDocumentationContractEvidence(root, legacyManifest);
    expect(validateDocumentationContract(root, legacyManifest, evidence)).toEqual([
      expect.stringContaining("DOC001 Remove legacy documentation fixture registrations"),
    ]);
  });

  it("type-checks the column pinning example from Markdown", () => {
    const guide = "docs/user/22-column-pinning.md";
    const [example] = extractDocumentationExamples(guide, readFileSync(join(root, guide), "utf8"));
    const brokenMarkdown = example.code.replace("] satisfies CominsTableColumnGroup[];", "];");
    expect(check(brokenMarkdown, `type Row = { id: string; name: string; amount: number; status: string };
declare const rows: Row[];`)).toEqual([
      expect.stringMatching(/^README\.md:\d+ TS2322 .*(?:columnGroups|pinned)/u),
    ]);
  });

  it("counts only TypeScript fences and preserves Markdown line numbers", () => {
    const source = [
      "\x60\x60\x60\x60md", "\x60\x60\x60ts", "not a code example", "\x60\x60\x60", "\x60\x60\x60\x60",
      "<!-- comins-doc-example: sample -->", "~~~TS title=sample", "const value = 1;", "~~~",
    ].join("\r\n");
    expect(extractDocumentationExamples("README.md", source)).toEqual([
      { path: "README.md", line: 8, id: "sample", extension: "ts", code: "const value = 1;", closed: true },
    ]);
  });

  it("type-checks uppercase TSX fences", () => {
    const examples = extractDocumentationExamples("README.md", markdown('const value: number = "wrong";', "TSX"));
    expect(checkDocumentationExamples(root, examples, manifest.publicApi.entrypoints, { contexts: {} })).toEqual([
      expect.stringMatching(/^README\.md:5 TS2322/u),
    ]);
  });

  it.each(["css", "sh", "json"])("leaves %s fences out of the TypeScript check", (language) => {
    expect(extractDocumentationExamples("README.md", markdown("plain text", language))).toEqual([]);
  });

  it.each([
    ["js", ""], ["jsx", ""], ["JavaScript", ""], ["typescript", ""],
    ["ts", "> "], ["tsx", "    "], ["ts", "\t"],
  ])("rejects %s fences with prefix %j", (language, prefix) => {
    const source = markdown("const value = 1;", language).split("\n").map((line) => prefix + line).join("\n");
    const examples = extractDocumentationExamples("README.md", source);
    expect(checkDocumentationExamples(root, examples, manifest.publicApi.entrypoints, { contexts: {} })).toEqual([
      expect.stringMatching(/^README\.md:4 DOC001 .*ts.*tsx/u),
    ]);
  });

  it.each([
    'const ok = 0; // @ts-ignore\nconst bad: number = "wrong";',
    'const value = (1 /* @ts-expect-error */ + 2);',
    'const last = 1; // @ts-nocheck',
    'function demo() { /* @ts-ignore */ }',
    '<div>{/*\n * @ts-ignore\n */}</div>;',
  ])("rejects suppression directives inside actual comments in %j", (code) => {
    expect(check(code)).toContainEqual(expect.stringMatching(/^README\.md:\d+ DOC001 TypeScript suppression directive/u));
  });

  it("allows directive-like text in strings, templates, regexes, and JSX text", () => {
    expect(check([
      'const text = "// @ts-ignore";',
      'const template = `/* @ts-nocheck */ ${text} // @ts-expect-error`;',
      'const pattern = /[/*] @ts-ignore/;',
      '<div>// @ts-ignore</div>;',
    ].join("\n"))).toEqual([]);
  });

  it.each([
    ["06-header", "header-select", "setHeaderFilter(value)", "setHeaderFilter({ wrong: true })"],
    ["06-header", "header-menu", "handleHeaderMenu(value)", "handleHeaderMenu({ wrong: true })"],
    ["19-row-expand", "detail-types", 'number | "auto"', "boolean"],
    ["19-row-expand", "detail-types", "row: CominsEventRow<TData>", "row: TData"],
    ["19-row-expand", "detail-types", "estimatedRowDetailHeight?: number", "estimatedRowDetailHeight: number"],
  ])("rejects type drift in %s %s", (guide, id, good, bad) => {
    const path = `docs/user/${guide}.md`;
    const example = extractDocumentationExamples(path, readFileSync(join(root, path), "utf8"))
      .find((candidate) => candidate.id === id)!;
    expect(example.code).toContain(good);
    const key = `${guide.slice(0, 2)}/${id}` as keyof typeof exampleContexts;
    const examples = [{ ...example, path: "README.md", code: example.code.replace(good, bad) }];
    expect(checkDocumentationExamples(root, examples, manifest.publicApi.entrypoints, {
      contexts: exampleContexts[key] ? { [`README.md/${id}`]: exampleContexts[key] } : {},
    })).toContainEqual(expect.stringMatching(/ TS(?:2322|2344|2345|2353) /u));
  });

  it("covers getOptionLabel in both value-list examples", () => {
    for (const language of ["user", "ko"]) {
      const path = `docs/${language}/21-column-filtering.md`;
      const example = extractDocumentationExamples(path, readFileSync(join(root, path), "utf8"))
        .find((candidate) => candidate.id === "value-filter");
      expect(example?.code).toMatch(/\bgetOptionLabel\s*:/u);
    }
  });
});
