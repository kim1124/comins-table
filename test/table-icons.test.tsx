// @vitest-environment jsdom

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CominsTableIcon,
  CominsTableIconButton,
  NeutralIcon,
  type CominsTableIconName,
} from "../src/table-icons";
import { iconData } from "../src/shared/icon-data";

const modulePath = resolve(process.cwd(), "src/table-icons.tsx");
// Pinned directly from the original 1.3.2 distribution, never generated from
// the Comins renderer. This remains usable after the React package is removed.
const originalShapes = JSON.parse(readFileSync(
  resolve(process.cwd(), "test/fixtures/icon-license/radix-1.3.2-shapes.json"),
  "utf8",
)) as Record<keyof typeof iconData, {
  width: number;
  height: number;
  viewBox: string;
  fill: string;
  xmlns: string;
  paths: { d: string; fill: string; fillRule: string; clipRule: string }[];
}>;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: ReturnType<typeof createRoot> | undefined;
let container: HTMLDivElement | undefined;

describe("private Comins Table icon primitives", () => {
  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = undefined;
    container = undefined;
  });

  it("defines the module-owned icon primitive boundary", () => {
    expect(existsSync(modulePath)).toBe(true);
    const source = readFileSync(modulePath, "utf8");

    expect(source).toContain("export function CominsTableIcon");
    expect(source).toContain("export const CominsTableIconButton");
    expect(source).not.toContain('from "@radix-ui/react-icons"');
  });

  it("preserves every original used SVG shape without a framework dependency", () => {
    expect(iconData).toEqual(originalShapes);
    expect(Object.keys(originalShapes)).toEqual([
      "CaretSortIcon", "ChevronLeftIcon", "ChevronRightIcon", "DoubleArrowLeftIcon",
      "DoubleArrowRightIcon", "DragHandleDots2Icon", "MagnifyingGlassIcon",
    ]);

    for (const name of Object.keys(originalShapes) as (keyof typeof iconData)[]) {
      const svgDocument = new DOMParser().parseFromString(
        renderToStaticMarkup(<NeutralIcon name={name} />), "image/svg+xml",
      );
      const svg = svgDocument.documentElement;
      const original = originalShapes[name];
      for (const attr of ["width", "height", "viewBox", "fill", "xmlns"] as const) {
        expect(svg.getAttribute(attr)).toBe(String(original[attr]));
      }
      const paths = [...svg.querySelectorAll("path")];
      expect(paths).toHaveLength(original.paths.length);
      paths.forEach((path, index) => {
        expect(path.getAttribute("d")).toBe(original.paths[index].d);
        expect(path.getAttribute("fill")).toBe(original.paths[index].fill);
        expect(path.getAttribute("fill-rule")).toBe(original.paths[index].fillRule);
        expect(path.getAttribute("clip-rule")).toBe(original.paths[index].clipRule);
      });
    }
  });

  it("maps every Core semantic icon to a decorative 15px Radix SVG", () => {
    const names: CominsTableIconName[] = [
      "columnMove",
      "disclosureCollapsed",
      "disclosureExpanded",
      "filter",
      "sortAscending",
      "sortDescending",
      "sortUnsorted",
    ];
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    act(() => root?.render(names.map((name) => <CominsTableIcon key={name} name={name} />)));

    for (const name of names) {
      const icon = container.querySelector<SVGElement>(`svg[data-comins-icon='${name}']`);
      expect(icon).not.toBeNull();
      expect(icon?.getAttribute("aria-hidden")).toBe("true");
      expect(icon?.getAttribute("focusable")).toBe("false");
      expect(icon?.getAttribute("height")).toBe("15");
      expect(icon?.getAttribute("width")).toBe("15");
      expect(icon?.classList.contains("comins-table-icon")).toBe(true);
    }
  });

  it("uses the disclosure Chevron family for sorted states", () => {
    expect(renderToStaticMarkup(<CominsTableIcon name="sortAscending" />)).toContain(`d="${originalShapes.ChevronRightIcon.paths[0].d}"`);
    expect(renderToStaticMarkup(<CominsTableIcon name="sortDescending" />)).toContain(`d="${originalShapes.ChevronRightIcon.paths[0].d}"`);
    expect(renderToStaticMarkup(<CominsTableIcon name="sortUnsorted" />)).toContain(`d="${originalShapes.CaretSortIcon.paths[0].d}"`);
  });

  it("preserves the geometry for every semantic icon and the Playground surfaces", () => {
    const semanticShapes: Record<CominsTableIconName, keyof typeof iconData> = {
      columnMove: "DragHandleDots2Icon",
      disclosureCollapsed: "ChevronRightIcon",
      disclosureExpanded: "ChevronRightIcon",
      filter: "MagnifyingGlassIcon",
      sortAscending: "ChevronRightIcon",
      sortDescending: "ChevronRightIcon",
      sortUnsorted: "CaretSortIcon",
    };
    for (const [name, shape] of Object.entries(semanticShapes)) {
      expect(renderToStaticMarkup(<CominsTableIcon className="custom-icon" name={name as CominsTableIconName} />))
        .toContain(`d="${originalShapes[shape].paths[0].d}"`);
    }

    const docs = readFileSync(resolve(process.cwd(), "example/src/components/docs/DocsTopNav.tsx"), "utf8");
    const pagination = readFileSync(resolve(process.cwd(), "example/src/features/PaginationFeature.tsx"), "utf8");
    expect(docs).toContain('name="MagnifyingGlassIcon"');
    for (const name of ["ChevronLeftIcon", "ChevronRightIcon", "DoubleArrowLeftIcon", "DoubleArrowRightIcon"]) {
      expect(pagination).toContain(`name="${name}"`);
    }
    expect(docs + pagination).not.toContain("@radix-ui/react-icons");
  });

  it("forwards SVG refs, color, attributes and native events", () => {
    const ref = createRef<SVGSVGElement>();
    const onClick = vi.fn();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root?.render(
      <NeutralIcon aria-label="Custom search" className="custom-svg" color="red"
        height={20} name="MagnifyingGlassIcon" onClick={onClick} ref={ref} width={20} />,
    ));
    const svg = container.querySelector("svg");
    expect(ref.current).toBe(svg);
    expect(svg?.getAttribute("width")).toBe("20");
    expect(svg?.getAttribute("height")).toBe("20");
    expect(svg?.getAttribute("aria-label")).toBe("Custom search");
    expect(svg?.getAttribute("class")).toBe("custom-svg");
    expect(svg?.querySelector("path")?.getAttribute("fill")).toBe("red");
    act(() => svg?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("forwards the enabled icon button ref and native click event", () => {
    const ref = createRef<HTMLButtonElement>();
    const onClick = vi.fn();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root?.render(
      <CominsTableIconButton aria-label="Sort" icon="sortUnsorted" onClick={onClick} ref={ref} />,
    ));
    const button = container.querySelector("button");
    expect(ref.current).toBe(button);
    expect(button?.disabled).toBe(false);
    act(() => button?.click());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.calls[0][0].nativeEvent).toBeInstanceOf(MouseEvent);
  });

  it("keeps accessible state and native button behavior on the icon button", () => {
    const onClick = vi.fn();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <CominsTableIconButton
          aria-expanded="false"
          aria-label="Expand details"
          className="site-button"
          disabled
          icon="disclosureCollapsed"
          onClick={onClick}
        />,
      );
    });

    const button = container.querySelector<HTMLButtonElement>("button");
    expect(button?.type).toBe("button");
    expect(button?.disabled).toBe(true);
    expect(button?.getAttribute("aria-label")).toBe("Expand details");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    expect(button?.classList.contains("comins-table-icon-button")).toBe(true);
    expect(button?.classList.contains("site-button")).toBe(true);
    expect(button?.querySelector("svg[data-comins-icon='disclosureCollapsed']")).not.toBeNull();

    act(() => button?.click());
    expect(onClick).not.toHaveBeenCalled();
  });
});
