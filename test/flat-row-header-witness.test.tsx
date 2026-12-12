import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ColumnGroupFeature } from "../example/src/features/ColumnGroupFeature";
import { PlaygroundLocaleProvider } from "../example/src/i18n/playground-locale";

const { nested, bare } = vi.hoisted(() => ({ nested: vi.fn(), bare: vi.fn() }));
vi.mock("../src/react/body-renderer", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/react/body-renderer")>();
  const render: typeof original.renderCominsBodyRows = (env, output) => {
    const rows = original.renderCominsBodyRows(env, output);
    for (const row of rows) {
      if (isValidElement<{children?: ReactNode}>(row)) {
        if (row.type !== "tr") nested();
        else if (row.key !== null) bare();
      }
    }
    return rows;
  };
  return { ...original, renderCominsBodyRows: render };
});

it("passes the sixty keyed data rows to React without nested row elements", () => {
  const html = renderToStaticMarkup(<PlaygroundLocaleProvider><ColumnGroupFeature /></PlaygroundLocaleProvider>);
  expect((html.match(/data-comins-row-data-index=/g) ?? [])).toHaveLength(60);
  expect(nested).not.toHaveBeenCalled();
  expect(bare).toHaveBeenCalledTimes(60);
});
