// @vitest-environment jsdom
import { CaretSortIcon, ChevronRightIcon } from "@radix-ui/react-icons";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CominsTable } from "../src";

it("keeps sort SVG and path nodes stable through the three sort states", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const previous = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    act(() => root.render(<CominsTable
      columns={[{ field: "name", label: "Name", sort: true }]}
      data={[{ name: "Ada" }]}
    />));
    const button = host.querySelector<HTMLButtonElement>('[data-testid="sort-indicator-name"]')!;
    const initialSvg = button.querySelector("svg");
    const initialPath = initialSvg?.querySelector("path");
    for (const [state, name, RadixIcon] of [
      ["none", "sortUnsorted", CaretSortIcon],
      ["asc", "sortAscending", ChevronRightIcon],
      ["desc", "sortDescending", ChevronRightIcon],
      ["none", "sortUnsorted", CaretSortIcon],
    ] as const) {
      expect(button.getAttribute("data-sort-state")).toBe(state);
      const svg = button.querySelector("svg");
      const markup = renderToStaticMarkup(<RadixIcon
        aria-hidden="true" className="comins-table-icon" data-comins-icon={name} focusable="false"
      />);
      const template = document.createElement("template");
      template.innerHTML = markup;
      const expectedSvg = template.content.querySelector("svg")!;
      const attributes = (element: Element | null | undefined) =>
        Object.fromEntries([...element!.attributes].map(attribute => [attribute.name, attribute.value]));
      expect(svg?.namespaceURI).toBe(expectedSvg.namespaceURI);
      expect(attributes(svg)).toEqual(attributes(expectedSvg));
      expect(attributes(svg?.querySelector("path"))).toEqual(attributes(expectedSvg.querySelector("path")));
      expect(svg === initialSvg).toBe(true);
      expect(svg?.querySelector("path") === initialPath).toBe(true);
      act(() => button.click());
    }
  } finally {
    act(() => root.unmount());
    host.remove();
    globalThis.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});
