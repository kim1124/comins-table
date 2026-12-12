import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DocsArticle } from "../example/src/components/docs/DocsArticle";
import { createDocsPages } from "../example/src/docs/docsRoutes";
import { PlaygroundLocaleProvider } from "../example/src/i18n/playground-locale";

const { nested } = vi.hoisted(() => ({ nested: vi.fn() }));
vi.mock("react/jsx-runtime", async (importOriginal) => {
  const original = await importOriginal<typeof import("react/jsx-runtime")>();
  return {
    ...original,
    jsx: (...args: Parameters<typeof original.jsx>) => {
      checkChildren(args[1]);
      return original.jsx(...args);
    },
    jsxs: (...args: Parameters<typeof original.jsxs>) => {
      checkChildren(args[1]);
      return original.jsxs(...args);
    },
  };
});
vi.mock("react/jsx-dev-runtime", async (importOriginal) => {
  const original = await importOriginal<typeof import("react/jsx-dev-runtime")>();
  return {
    ...original,
    jsxDEV: (...args: Parameters<typeof original.jsxDEV>) => {
      checkChildren(args[1]);
      return original.jsxDEV(...args);
    },
  };
});
function checkChildren(props: unknown) {
  const { children, className } = props as { children?: unknown; className?: string };
  const inner = children && typeof children === "object" && "props" in children
    ? (children.props as { children?: unknown }).children
    : children;
  if (
    (className === "docs-article" || className === "feature-control-group") &&
    Array.isArray(inner) && inner.some(Array.isArray)
  ) {
    nested(className);
  }
}

it("renders code samples and dynamic column controls without a nested child array", () => {
  const pages = createDocsPages("en");
  for (const route of ["/api/props", "/examples/column-groups"]) {
    const page = pages.find(page => page.path === route)!;
    const html = renderToStaticMarkup(<PlaygroundLocaleProvider><DocsArticle page={page} /></PlaygroundLocaleProvider>);
    expect(html).toContain('class="docs-code"');
    if (route === "/examples/column-groups") {
      expect(html.includes("column-group-column-select")).toBe(true);
      expect((html.match(/data-comins-row-data-index=/g) ?? [])).toHaveLength(60);
    }
  }
  expect(nested).not.toHaveBeenCalled();
});
