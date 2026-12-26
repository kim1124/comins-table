import { describe, expect, it } from "vitest";

import {
  collectDocumentationContractEvidence,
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

  it("keeps the shipped SSR boundary separate from unsupported server integrations", () => {
    const ssr = manifest.features.find((feature) => feature.id === "ssr");
    const serverComponents = manifest.features.find((feature) => feature.id === "react-server-components");

    expect(ssr).toMatchObject({
      status: "shipped",
      description: expect.stringContaining("same initial data and props"),
      playgroundRoutes: [],
      tests: expect.arrayContaining(["test/ssr.test.tsx", "scripts/verify-ssr.mjs"]),
    });
    for (const supported of [/\bReact 18\b/u, /\b19\b/u, /initial Table HTML with renderToString/u, /hydrating it with hydrateRoot/u]) {
      expect(ssr?.description).toMatch(supported);
    }
    expect(serverComponents).toMatchObject({
      status: "unsupported",
      playgroundRoutes: [],
      description: expect.stringContaining("React Server Components and Next.js App Router are outside the supported SSR contract."),
    });
    expect(serverComponents?.description).toContain("Streaming SSR integrations have not been validated.");
  });

  it("requires a Playground route if any SSR guide is outside the hydration restriction list", () => {
    const nextManifest = structuredClone(manifest);
    const ssr = nextManifest.features.find((feature) => feature.id === "ssr");
    ssr!.guides.ko.push("docs/ko/02-data-and-crud.md");

    expect(validate(nextManifest)).toContain("shipped feature has no Playground route: ssr");
  });

  it("requires a Playground route when an SSR guide is removed from the hydration restriction list", () => {
    const nextManifest = structuredClone(manifest);
    nextManifest.restrictions["ssr-hydration"] = ["docs/user/01-quick-start.md"];

    expect(validate(nextManifest)).toContain("shipped feature has no Playground route: ssr");
  });

  it.each(["en", "ko"] as const)("requires a Playground route when SSR has no %s guides", (language) => {
    const nextManifest = structuredClone(manifest);
    const ssr = nextManifest.features.find((feature) => feature.id === "ssr");
    ssr!.guides[language] = [];

    expect(validate(nextManifest)).toContain("shipped feature has no Playground route: ssr");
  });

  it.each([
    ["ko", "docs/user/01-quick-start.md"],
    ["en", "docs/ko/01-quick-start.md"],
  ] as const)("requires a Playground route when the %s SSR guide points to the other language: %s", (language, path) => {
    const nextManifest = structuredClone(manifest);
    const ssr = nextManifest.features.find((feature) => feature.id === "ssr");
    ssr!.guides[language] = [path];

    expect(validate(nextManifest)).toContain("shipped feature has no Playground route: ssr");
  });

  it("requires a Playground route for other shipped runtime-boundary entries", () => {
    const nextManifest = structuredClone(manifest);
    const ssr = nextManifest.features.find((feature) => feature.id === "ssr");
    ssr!.id = "other-runtime-boundary";

    expect(validate(nextManifest)).toContain(
      "shipped feature has no Playground route: other-runtime-boundary",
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

  it("fails when a TypeScript documentation block loses its example ID", () => {
    const nextEvidence = structuredClone(evidence);
    const example = nextEvidence.docExamples.find((candidate) => candidate.path === "README.md");

    expect(example?.id).toBe("readme");
    delete example!.id;

    expect(validateDocumentationContract(root, manifest, nextEvidence)).toContain(
      `${example!.path}:${example!.line} DOC001 Missing example ID immediately above fence`,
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
