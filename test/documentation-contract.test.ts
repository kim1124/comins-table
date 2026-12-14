import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  collectDocumentationContractEvidence,
  collectTypeScriptExports,
  loadDocumentationManifest,
  validateDocumentationContract,
} from "../scripts/check-documentation-contract.mjs";

const root = process.cwd();
const manifest = loadDocumentationManifest(root);
const evidence = collectDocumentationContractEvidence(root, manifest);

function validate(nextManifest: typeof manifest) {
  return validateDocumentationContract(root, nextManifest, evidence);
}

describe("documentation contract", () => {
  it("matches the current feature, route, evidence, and public export inventory", () => {
    expect(validate(manifest)).toEqual([]);
  });

  it("requires a framework classification for every public API entry", () => {
    const nextManifest = structuredClone(manifest);
    delete nextManifest.publicApi.entrypoints["comins-table/vue"].framework;
    expect(validate(nextManifest)).toContain(
      "entrypoint comins-table/vue has invalid or missing framework classification",
    );
  });

  it("rejects unknown framework classifications", () => {
    const nextManifest = structuredClone(manifest);
    nextManifest.publicApi.entrypoints["comins-table/core"].framework = "shared";
    expect(validate(nextManifest)).toContain(
      "entrypoint comins-table/core has invalid or missing framework classification",
    );
  });

  it.each([
    ["comins-table", "neutral", "react"],
    ["comins-table/clipboard", "neutral", "react"],
    ["comins-table/selection", "neutral", "react"],
    ["comins-table/core", "react", "neutral"],
    ["comins-table/vue", "react", "vue"],
  ])("rejects an incorrect framework for %s", (specifier, incorrect, expected) => {
    const nextManifest = structuredClone(manifest);
    nextManifest.publicApi.entrypoints[specifier].framework = incorrect;
    expect(validate(nextManifest)).toContain(`entrypoint ${specifier} must use framework ${expected}`);
  });

  it("checks all package API entries even when React consumers omit Vue", () => {
    const nextManifest = structuredClone(manifest);
    delete nextManifest.publicApi.entrypoints["comins-table/vue"];
    expect(validate(nextManifest)).toContain(
      "package API entrypoint inventory has unclassified values: comins-table/vue",
    );
    const nextEvidence = structuredClone(evidence);
    nextEvidence.packageApiEntrypoints.push("comins-table/unrecorded");
    expect(validateDocumentationContract(root, manifest, nextEvidence)).toContain(
      "package API entrypoint inventory has unclassified values: comins-table/unrecorded",
    );
  });

  it("detects missing and unrecorded Vue exports independently from root exports", () => {
    const nextManifest = structuredClone(manifest);
    nextManifest.publicApi.entrypoints["comins-table/vue"].exports = ["CominsMissingVueApi"];
    const violations = validate(nextManifest);
    expect(violations).toContain(
      "entrypoint comins-table/vue has unclassified values: CominsCellComponent, CominsCellEventPayload, CominsCellRenderPayload, CominsCellSlotPayload, CominsColumnLayout, CominsColumnPinned, CominsContentSlotPayload, CominsCopyTarget, CominsHeaderComponent, CominsHeaderRenderPayload, CominsHeaderSlotPayload, CominsInputCommitEvent, CominsRowEventPayload, CominsSelectedCell, CominsTable, CominsTableColumn, CominsTableColumnGroup, CominsTableComponentOption, CominsTableMenuItem, CominsTableProps, CominsTableRef, CominsTableTheme, CominsTreeSlotPayload, CominsVirtualListItem, createCominsTableTransferCoordinator, useCominsViewport", "CominsVirtualListItem",
    );
    expect(violations).toContain("entrypoint comins-table/vue has stale values: CominsMissingVueApi");
  });

  it("collects the explicit generic SFC facade exports from source without dist", () => {
    // This fixture has source files only. The stock TS7 API owns export-name
    // inventory; vue-tsc separately verifies the generic SFC's actual types.
    const sourceOnlyRoot = mkdtempSync(resolve(tmpdir(), "comins-docs-vue-source-"));
    try {
      writeFileSync(resolve(sourceOnlyRoot, "tsconfig.json"), JSON.stringify({
        compilerOptions: { module: "ESNext", moduleResolution: "Bundler", noEmit: true, types: [] },
        include: ["*.ts"],
      }));
      writeFileSync(resolve(sourceOnlyRoot, "vue.ts"),
        readFileSync(resolve(root, "src/vue.ts"), "utf8")
          .replace("./vue/CominsTable.vue", "./CominsTable.vue")
          .replace("./vue/types", "./types"));
      writeFileSync(resolve(sourceOnlyRoot, "types.ts"), [
        "export type CominsTableColumn<TData extends object> = { field: keyof TData };",
        "export type CominsTableProps<TData extends object> = { data: readonly TData[] };",
        "export type CominsCellSlotPayload<TData extends object> = { row: TData };",
        "export type CominsContentSlotPayload = { defaultContent: unknown };",
        "export type CominsCellEventPayload<TData extends object> = { row: TData; event: MouseEvent };",
        "export type CominsCellRenderPayload<TData extends object> = { row: TData; value: unknown };",
        "export type CominsHeaderRenderPayload<TData extends object> = { field: keyof TData };",
        "export type CominsHeaderSlotPayload<TData extends object> = { field: keyof TData; defaultContent: unknown };",
        "export type CominsRowEventPayload<TData extends object> = { row: TData; event: MouseEvent };",
        "export type CominsTableRef<TData extends object> = { getSelectedRows: () => TData[] };",
        "export type CominsSelectedCell = { rowId: string | number; columnId: string; value: unknown };",
        "export type CominsTableTheme = { density: string };",
      ].join("\n"));
      writeFileSync(resolve(sourceOnlyRoot, "CominsTable.vue"),
        '<script setup lang="ts" generic="TData extends object">\n'
        + "defineProps<{ data: readonly TData[] }>();\n</script>\n<template><table /></template>\n");
      expect(collectTypeScriptExports(sourceOnlyRoot, {
        "comins-table/vue": { source: "vue.ts", framework: "vue" },
      })).toEqual({
        "comins-table/vue": ["CominsCellComponent", "CominsCellEventPayload", "CominsCellRenderPayload", "CominsCellSlotPayload", "CominsColumnLayout", "CominsColumnPinned", "CominsContentSlotPayload", "CominsCopyTarget", "CominsHeaderComponent", "CominsHeaderRenderPayload", "CominsHeaderSlotPayload", "CominsInputCommitEvent", "CominsRowEventPayload", "CominsSelectedCell", "CominsTable", "CominsTableColumn", "CominsTableColumnGroup", "CominsTableComponentOption", "CominsTableMenuItem", "CominsTableProps", "CominsTableRef", "CominsTableTheme", "CominsTreeSlotPayload", "CominsVirtualListItem", "createCominsTableTransferCoordinator", "useCominsViewport"],
      });
    } finally {
      rmSync(sourceOnlyRoot, { recursive: true, force: true });
    }
  });

  it("keeps the React shipped inventory separate from the experimental Vue subset", () => {
    expect(manifest.features.filter((feature) => feature.status === "shipped")).toHaveLength(28);
    expect(manifest.frameworkSupport.react).toEqual({ status: "shipped", featureInventory: "features" });
    const nextManifest = structuredClone(manifest);
    nextManifest.frameworkSupport.vue.status = "shipped";
    nextManifest.frameworkSupport.vue.shippedFeatureIds = ["basic"];
    expect(validate(nextManifest)).toContain(
      "Vue minimal Table preview must remain experimental with no shipped features",
    );
  });

  it("rejects a stale Vue stage, full parity claims and missing preview guides", () => {
    const nextManifest = structuredClone(manifest);
    nextManifest.frameworkSupport.vue.stage = "build-type-scaffold";
    nextManifest.frameworkSupport.vue.fullParity = "shipped";
    delete nextManifest.frameworkSupport.vue.guides.ko;
    expect(validate(nextManifest)).toEqual(expect.arrayContaining([
      "Vue minimal Table preview must remain experimental with no shipped features",
      "Vue full React feature parity must remain deferred",
      "Vue preview must have its ko guide: docs/ko/28-vue-preview.md",
    ]));
  });

  it("rejects missing, invented and duplicate Vue preview capabilities", () => {
    const nextManifest = structuredClone(manifest);
    nextManifest.frameworkSupport.vue.capabilities = ["sorting", "sorting", "tree-grid"];
    expect(validate(nextManifest)).toEqual(expect.arrayContaining([
      "Vue preview capabilities has unclassified values: tree-grid",
      "Vue preview capabilities contains duplicate values",
    ]));
    expect(validate(nextManifest).some((violation: string) =>
      violation.startsWith("Vue preview capabilities has stale values:") && violation.includes("row-selection"))).toBe(true);
  });

  it("fails when a public export loses its documentation classification", () => {
    const nextManifest = structuredClone(manifest);

    for (const classification of Object.values(nextManifest.publicApi.classifications)) {
      const index = classification.indexOf("CominsTable");
      if (index >= 0) classification.splice(index, 1);
    }

    expect(validate(nextManifest)).toContain(
      "root API classification has unclassified values: CominsTable",
    );
  });

  it("fails when a shipped Playground route loses its feature mapping", () => {
    const nextManifest = structuredClone(manifest);
    const pinning = nextManifest.features.find((feature) => feature.id === "column-pinning");

    expect(pinning).toBeDefined();
    pinning!.playgroundRoutes = [];

    const violations = validate(nextManifest);
    expect(violations).toContain("shipped feature has no Playground route: column-pinning");
    expect(violations).toContain(
      "Playground route manifest has unclassified values: column-pinning:/examples/column-pinning",
    );
  });

  it("fails when a shipped guide evidence path does not exist", () => {
    const nextManifest = structuredClone(manifest);
    const pinning = nextManifest.features.find((feature) => feature.id === "column-pinning");

    expect(pinning).toBeDefined();
    pinning!.guides.en = ["docs/user/missing-column-pinning.md"];

    expect(validate(nextManifest)).toContain(
      "missing evidence path for column-pinning: docs/user/missing-column-pinning.md",
    );
  });

  it("fails when a feature claims an API symbol that is not exported", () => {
    const nextManifest = structuredClone(manifest);
    const pinning = nextManifest.features.find((feature) => feature.id === "column-pinning");

    expect(pinning).toBeDefined();
    pinning!.apiSymbols.push("CominsMissingColumnPinningApi");

    expect(validate(nextManifest)).toContain(
      "feature references a non-exported API symbol: CominsMissingColumnPinningApi",
    );
  });

  it("fails when a stylesheet token loses its stability classification", () => {
    const nextManifest = structuredClone(manifest);
    const [token] = nextManifest.cssTokens["public-stable"].splice(0, 1);

    expect(token).toBeDefined();
    expect(validate(nextManifest)).toContain(`CSS token classification has unclassified values: ${token}`);
  });

  it("fails when a TypeScript documentation block loses its annotation", () => {
    const nextEvidence = structuredClone(evidence);
    const example = nextEvidence.docExamples.find((candidate) => candidate.kind === "compile");

    expect(example).toBeDefined();
    example!.kind = "missing";

    expect(validateDocumentationContract(root, manifest, nextEvidence)).toContain(
      `TypeScript example is missing annotation: ${example!.path}:${example!.line}`,
    );
  });

  it("fails when a structured restriction points to a guide without its marker", () => {
    const nextManifest = structuredClone(manifest);
    nextManifest.restrictions["client-only"] = ["docs/user/02-data-and-crud.md"];

    expect(validate(nextManifest)).toContain(
      "guide is missing restriction marker client-only: docs/user/02-data-and-crud.md",
    );
  });
});
