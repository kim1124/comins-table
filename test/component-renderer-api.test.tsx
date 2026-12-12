// @vitest-environment jsdom

import { createRef, type ReactElement } from "react";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CominsTable, type CominsTableColumn, type CominsTableRef } from "../src";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

type Row = {
  enabled: boolean;
  id: string;
  items?: Array<{ data?: { group: string }; disabled?: boolean; label: string; value: string }>;
  name: string;
  optionA: boolean;
  progress: number;
  role: "owner" | "viewer";
};

const baseRows: Row[] = [
  { enabled: true, id: "a", name: "Alpha", optionA: true, progress: 40, role: "owner" },
  { enabled: false, id: "b", name: "Beta", optionA: false, progress: 80, role: "viewer" },
];

const listRows: Row[] = [
  {
    enabled: true,
    id: "a",
    items: Array.from({ length: 24 }, (_, index) => ({
      data: { group: index % 2 === 0 ? "even" : "odd" },
      label: `Alpha item ${index + 1}`,
      value: `alpha-${index + 1}`,
    })),
    name: "Alpha",
    optionA: true,
    progress: 40,
    role: "owner",
  },
  {
    enabled: false,
    id: "b",
    items: Array.from({ length: 12 }, (_, index) => ({
      data: { group: "beta" },
      label: `Beta item ${index + 1}`,
      value: `beta-${index + 1}`,
    })),
    name: "Beta",
    optionA: false,
    progress: 80,
    role: "viewer",
  },
];

const shortListRows: Row[] = [
  {
    ...listRows[0],
    id: "c",
    items: Array.from({ length: 5 }, (_, index) => ({
      data: { group: "short" },
      label: `Short item ${index + 1}`,
      value: `short-${index + 1}`,
    })),
    name: "Gamma",
  },
];

const largeListRows: Row[] = [
  {
    ...listRows[0],
    items: Array.from({ length: 10_000 }, (_, index) => ({
      data: { group: "large" },
      label: `Large item ${index + 1}`,
      value: `large-${index + 1}`,
    })),
  },
];

let root: ReturnType<typeof createRoot> | undefined;
let container: HTMLDivElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

function render(element: ReactElement) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);

  act(() => {
    root?.render(element);
  });

  return container;
}

describe("comins-table component renderer API", () => {
  it("uses cell renderer before components and format", () => {
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Name",
        cell: {
          format: ({ value }) => `format:${String(value)}`,
          components: [
            {
              type: "button",
              props: ({ value }) => ({ children: `component:${String(value)}` }),
            },
          ],
          renderer: ({ value }) => <span data-testid="custom-name">renderer:{String(value)}</span>,
        },
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);

    expect(element.querySelector("[data-testid='custom-name']")?.textContent).toBe("renderer:Alpha");
    expect(element.textContent).not.toContain("component:Alpha");
    expect(element.textContent).not.toContain("format:Alpha");
  });

  it("renders cell components without formatted value by direction order", () => {
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Name",
        cell: {
          format: ({ value }) => `format:${String(value)}`,
          components: [
            {
              direction: "left",
              id: "left-action",
              type: "button",
              props: { children: "left" },
            },
            {
              direction: "right",
              id: "right-action",
              type: "button",
              props: { children: "right" },
            },
          ],
        },
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);
    const cell = element.querySelector("[data-testid='cell-a-name']");

    expect(cell?.textContent).toBe("leftright");
    expect(cell?.textContent).not.toContain("format:Alpha");
    expect(cell?.querySelector("[data-comins-component-direction='left'] button")?.textContent).toBe("left");
    expect(cell?.querySelector("[data-comins-component-direction='right'] button")?.textContent).toBe("right");
  });

  it("renders cell input and select only for the single selected row", () => {
    const ref = createRef<CominsTableRef<Row>>();
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Name",
        cell: {
          format: ({ value }) => `name:${String(value)}`,
          components: [
            {
              type: "input",
              props: ({ value }) => ({ "aria-label": "name-input", value: String(value) }),
            },
          ],
        },
      },
      {
        field: "role",
        label: "Role",
        cell: {
          format: ({ value }) => `role:${String(value)}`,
          components: [
            {
              options: [
                { label: "Owner", value: "owner" },
                { label: "Viewer", value: "viewer" },
              ],
              props: ({ value }) => ({ "aria-label": "role-select", value: String(value) }),
              type: "select",
            },
          ],
        },
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} ref={ref} />);

    expect(element.querySelector("[data-testid='cell-a-name']")?.textContent).toBe("name:Alpha");
    expect(element.querySelector("[data-testid='cell-a-role']")?.textContent).toBe("role:owner");
    expect(element.querySelector("[aria-label='name-input']")).toBeNull();
    expect(element.querySelector("[aria-label='role-select']")).toBeNull();

    act(() => {
      ref.current?.setSelectedRow(0);
    });

    expect(element.querySelector("[data-testid='cell-a-name'] input[aria-label='name-input']")).not.toBeNull();
    expect(element.querySelector("[data-testid='cell-a-role'] select[aria-label='role-select']")).not.toBeNull();
    expect(element.querySelector("[data-testid='cell-b-name']")?.textContent).toBe("name:Beta");
    expect(element.querySelector("[data-testid='cell-b-role']")?.textContent).toBe("role:viewer");

    act(() => {
      ref.current?.setSelectedRows([0, 1]);
    });

    expect(element.querySelector("[aria-label='name-input']")).toBeNull();
    expect(element.querySelector("[aria-label='role-select']")).toBeNull();
    expect(element.querySelector("[data-testid='cell-a-name']")?.textContent).toBe("name:Alpha");
    expect(element.querySelector("[data-testid='cell-a-role']")?.textContent).toBe("role:owner");
  });

  it.each([undefined, null])("preserves default header labels and sorting with %s components", (components) => {
    const onChangeSortModel = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [{
      field: "name",
      header: {
        // @ts-expect-error JavaScript 소비자의 null 입력에 대한 기존 런타임 호환성도 검증한다.
        components,
      },
      label: "Name",
      sort: true,
    }];
    const element = render(<CominsTable columns={columns} data={[baseRows[1]!, baseRows[0]!]} getRowId={(row) => row.id} onChangeSortModel={onChangeSortModel} />);
    const header = element.querySelector<HTMLElement>("[data-testid='header-name']");

    expect(header?.textContent).toContain("Name");
    expect(header?.querySelector(".comins-table__component-slot")).toBeNull();

    act(() => header?.click());

    expect(header?.getAttribute("aria-sort")).toBe("ascending");
    expect(onChangeSortModel).toHaveBeenLastCalledWith([{ columnId: "name", direction: "asc" }]);
    expect(Array.from(element.querySelectorAll("tbody [data-testid^='cell-']"), (cell) => cell.textContent)).toEqual(["Alpha", "Beta"]);
  });

  it("preserves empty consumer header array constructor and species getters", () => {
    const readConstructor = vi.fn();
    const readSpecies = vi.fn();
    class HeaderComponents extends Array<never> {
      static get [Symbol.species]() {
        readSpecies();
        return Array;
      }
    }
    const components = new HeaderComponents();
    Object.defineProperty(components, "constructor", {
      get() {
        readConstructor();
        return HeaderComponents;
      },
    });
    const columns: Array<CominsTableColumn<Row>> = [{ field: "name", header: { components }, label: "Name" }];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);

    expect(element.querySelector("[data-testid='header-name']")?.textContent).toContain("Name");
    expect(element.querySelector(".comins-table__component-slot")).toBeNull();
    // 빈 배열도 소비자 정의 ArraySpeciesCreate 경로를 생략해서는 안 된다.
    expect(readConstructor).toHaveBeenCalled();
    expect(readSpecies).toHaveBeenCalled();
  });

  it("preserves header slot indices across directions and public button payloads", () => {
    const onClick = vi.fn();
    const onChangeSortModel = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [{
      field: "name",
      header: {
        components: [
          { direction: "right", props: { children: "Right" }, type: "button", onClick },
          { direction: "left", props: { children: "Left" }, type: "button" },
          { direction: "right", id: "named-action", props: { children: "Named" }, type: "button" },
        ],
      },
      label: "Name",
      sort: true,
    }];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} onChangeSortModel={onChangeSortModel} />);
    const header = element.querySelector("[data-testid='header-name']");
    const slots = Array.from(header?.querySelectorAll<HTMLElement>(".comins-table__component-slot") ?? []);

    expect(slots.map((slot) => slot.dataset.cominsComponentId)).toEqual(["button-1", "button-0", "named-action"]);
    expect(slots.map((slot) => slot.dataset.cominsComponentDirection)).toEqual(["left", "right", "right"]);

    act(() => slots[1]?.querySelector<HTMLButtonElement>("button")?.click());

    expect(onClick).toHaveBeenCalledWith(expect.objectContaining({
      column: expect.objectContaining({ field: "name", id: "name", index: 0, label: "Name" }),
      layout: expect.objectContaining({ hidden: false }),
      sort: { count: 0, direction: null, enabled: true, priority: null },
    }));
    expect(onClick.mock.calls[0]?.[0]).not.toHaveProperty("row");
    expect(onChangeSortModel).not.toHaveBeenCalled();
  });

  it("keeps header input and select components visible without row selection", () => {
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        header: {
          components: [
            {
              type: "input",
              props: { "aria-label": "header-input", value: "Header" },
            },
            {
              options: [
                { label: "Owner", value: "owner" },
                { label: "Viewer", value: "viewer" },
              ],
              props: { "aria-label": "header-select", value: "owner" },
              type: "select",
            },
          ],
        },
        label: "Name",
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);

    expect(element.querySelector("thead input[aria-label='header-input']")).not.toBeNull();
    expect(element.querySelector("thead select[aria-label='header-select']")).not.toBeNull();
  });

  it("commits input component changes only on Enter or blur", () => {
    const onValueChange = vi.fn();

    function Harness() {
      const [rows, setRows] = useState(baseRows);
      const columns: Array<CominsTableColumn<Row>> = [
        {
          field: "name",
          label: "Name",
          cell: {
            components: [
              {
                type: "input",
                props: ({ value }) => ({ "aria-label": "name-input", value: String(value) }),
                onValueChange: ({ row, value }) => {
                  onValueChange(value);
                  setRows((current) =>
                    current.map((item) => (item.id === row.id ? { ...item, name: value } : item)),
                  );
                },
              },
            ],
          },
        },
      ];

      return <CominsTable columns={columns} data={rows} getRowId={(row) => row.id} />;
    }

    const element = render(<Harness />);
    const row = element.querySelector("[data-testid='row-a']");

    act(() => {
      row?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const input = element.querySelector<HTMLInputElement>("input[aria-label='name-input']");
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

    act(() => {
      setValue?.call(input, "Draft Alpha");
      input?.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      input?.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(onValueChange).not.toHaveBeenCalled();

    act(() => {
      input?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    });

    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenLastCalledWith("Draft Alpha");

    act(() => {
      input?.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });

    expect(onValueChange).toHaveBeenCalledTimes(1);

    const nextInput = element.querySelector<HTMLInputElement>("input[aria-label='name-input']");

    act(() => {
      setValue?.call(nextInput, "Blur Alpha");
      nextInput?.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      nextInput?.dispatchEvent(new Event("change", { bubbles: true }));
      nextInput?.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });

    expect(onValueChange).toHaveBeenCalledTimes(2);
    expect(onValueChange).toHaveBeenLastCalledWith("Blur Alpha");
  });

  it("updates the table model when a cell input commits on Enter or blur", () => {
    const onChangeData = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Name",
        cell: {
          components: [
            {
              type: "input",
              props: ({ value }) => ({ "aria-label": "name-model-input", value: String(value) }),
            },
          ],
        },
      },
    ];
    const element = render(
      <CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} onChangeData={onChangeData} />,
    );

    act(() => {
      element.querySelector("[data-testid='row-a']")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const input = element.querySelector<HTMLInputElement>("input[aria-label='name-model-input']");
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

    act(() => {
      setValue?.call(input, "Committed Alpha");
      input?.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      input?.dispatchEvent(new Event("change", { bubbles: true }));
      input?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    });

    expect(onChangeData).toHaveBeenLastCalledWith([
      { ...baseRows[0], name: "Committed Alpha" },
      baseRows[1],
    ]);
    expect(element.querySelector<HTMLInputElement>("input[aria-label='name-model-input']")?.value).toBe("Committed Alpha");

    act(() => {
      element.querySelector("[data-testid='row-b']")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(element.querySelector("[data-testid='cell-a-name']")?.textContent).toContain("Committed Alpha");

    const nextInput = element.querySelector<HTMLInputElement>("input[aria-label='name-model-input']");

    act(() => {
      setValue?.call(nextInput, "Committed Beta");
      nextInput?.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      nextInput?.dispatchEvent(new Event("change", { bubbles: true }));
      nextInput?.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });

    expect(onChangeData).toHaveBeenLastCalledWith([
      { ...baseRows[0], name: "Committed Alpha" },
      { ...baseRows[1], name: "Committed Beta" },
    ]);
    expect(element.querySelector<HTMLInputElement>("input[aria-label='name-model-input']")?.value).toBe("Committed Beta");
  });

  it("passes row column value payload to cell button event", () => {
    const onClick = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Name",
        cell: {
          components: [
            {
              type: "button",
              props: ({ value }) => ({ children: String(value) }),
              onClick,
            },
          ],
        },
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);

    act(() => {
      element.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(onClick).toHaveBeenCalledWith(
      expect.objectContaining({
        column: expect.objectContaining({ field: "name", id: "name", index: 0 }),
        row: expect.objectContaining({ data: baseRows[0], id: "a", index: 0, selected: false }),
        value: "Alpha",
      }),
    );
  });

  it("supports controlled checkbox update and cross-cell disabled recalculation", () => {
    function Harness() {
      const [rows, setRows] = useState(baseRows);
      const columns: Array<CominsTableColumn<Row>> = [
        {
          field: "enabled",
          label: "Enabled",
          cell: {
            components: [
              {
                type: "checkbox",
                props: ({ value }) => ({ checked: Boolean(value), "aria-label": "enabled-a" }),
                onCheckedChange: ({ row, checked }) => {
                  setRows((prev) =>
                    prev.map((item) =>
                      item.id === row.id
                        ? { ...item, enabled: checked, optionA: checked ? item.optionA : false }
                        : item,
                    ),
                  );
                },
              },
            ],
          },
        },
        {
          field: "optionA",
          label: "Option A",
          cell: {
            components: [
              {
                type: "checkbox",
                props: ({ row, value }) => ({
                  checked: Boolean(value),
                  disabled: !row.data.enabled,
                  "aria-label": `option-${row.id}`,
                }),
              },
            ],
          },
        },
      ];

      return <CominsTable columns={columns} data={rows} getRowId={(row) => row.id} />;
    }

    const element = render(<Harness />);

    expect(element.querySelector<HTMLInputElement>("input[aria-label='option-a']")?.disabled).toBe(false);

    act(() => {
      element.querySelector<HTMLInputElement>("input[aria-label='enabled-a']")?.click();
    });

    expect(element.querySelector<HTMLInputElement>("input[aria-label='option-a']")?.disabled).toBe(true);
  });

  it("does not route built-in component interactions to cell or row callbacks", () => {
    const onClickCell = vi.fn();
    const onClickRow = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Button",
        cell: {
          components: [
            {
              type: "button",
              props: { children: "Button" },
            },
          ],
        },
      },
      {
        field: "enabled",
        label: "Checkbox",
        cell: {
          components: [
            {
              type: "checkbox",
              props: ({ value }) => ({ checked: Boolean(value), "aria-label": "enabled-checkbox" }),
            },
          ],
        },
      },
      {
        field: "role",
        id: "role-radio",
        label: "Radio",
        cell: {
          components: [
            {
              type: "radio",
              options: [
                { label: "Owner", value: "owner" },
                { label: "Viewer", value: "viewer" },
              ],
              props: ({ value }) => ({ value: String(value) }),
            },
          ],
        },
      },
      {
        field: "role",
        id: "role-select",
        label: "Select",
        cell: {
          components: [
            {
              type: "select",
              options: [
                { label: "Owner", value: "owner" },
                { label: "Viewer", value: "viewer" },
              ],
              props: ({ value }) => ({ "aria-label": "role-select", value: String(value) }),
            },
          ],
        },
      },
    ];
    const element = render(
      <CominsTable
        columns={columns}
        data={baseRows}
        getRowId={(row) => row.id}
        onClickCell={onClickCell}
        onClickRow={onClickRow}
      />,
    );

    act(() => {
      element.querySelector<HTMLButtonElement>(".comins-table__component-button")?.click();
      element.querySelector<HTMLInputElement>("input[aria-label='enabled-checkbox']")?.click();
      element.querySelector<HTMLInputElement>("input[type='radio']")?.click();
      element.querySelector<HTMLSelectElement>("select[aria-label='role-select']")?.click();
    });

    expect(onClickCell).not.toHaveBeenCalled();
    expect(onClickRow).not.toHaveBeenCalled();
  });

  it("marks controlled radio value as checked per row", () => {
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "role",
        label: "Role",
        cell: {
          components: [
            {
              type: "radio",
              options: [
                { label: "Owner", value: "owner" },
                { label: "Viewer", value: "viewer" },
              ],
              props: ({ value }) => ({ value: String(value) }),
            },
          ],
        },
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);
    const groups = element.querySelectorAll("[role='radiogroup']");
    const firstRowRadios = groups[0]?.querySelectorAll<HTMLInputElement>("input[type='radio']");
    const secondRowRadios = groups[1]?.querySelectorAll<HTMLInputElement>("input[type='radio']");

    expect(firstRowRadios?.[0]?.checked).toBe(true);
    expect(firstRowRadios?.[1]?.checked).toBe(false);
    expect(secondRowRadios?.[0]?.checked).toBe(false);
    expect(secondRowRadios?.[1]?.checked).toBe(true);
    expect(firstRowRadios?.[0]?.name).not.toBe(secondRowRadios?.[0]?.name);
  });

  it("uses header renderer before header component and label", () => {
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Name",
        header: {
          components: [
            {
              type: "button",
              props: { children: "Header Component" },
            },
          ],
          renderer: ({ column }) => <span data-testid="header-custom">Header Renderer {column.id}</span>,
        },
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);

    expect(element.querySelector("[data-testid='header-custom']")?.textContent).toBe("Header Renderer name");
    expect(element.textContent).not.toContain("Header Component");
  });

  it("provides ordered multi-sort metadata to custom header renderers", () => {
    const columns: Array<CominsTableColumn<Row>> = ["name", "progress"].map((field) => ({
      field,
      label: field,
      sort: true,
      header: {
        renderer: ({ column, sort }) => (
          <span
            data-count={sort.count}
            data-direction={sort.direction ?? "none"}
            data-priority={sort.priority ?? "none"}
            data-testid={`sort-payload-${column.id}`}
          >
            {column.label}
          </span>
        ),
      },
    }));
    const element = render(
      <CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} multiSort />,
    );
    const nameHeader = element.querySelector<HTMLElement>("[data-testid='header-name']")!;
    const progressHeader = element.querySelector<HTMLElement>("[data-testid='header-progress']")!;

    act(() => nameHeader.click());
    act(() => progressHeader.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })));

    expect(element.querySelector("[data-testid='sort-payload-name']")).toMatchObject({
      dataset: expect.objectContaining({ count: "2", direction: "asc", priority: "1" }),
    });
    expect(element.querySelector("[data-testid='sort-payload-progress']")).toMatchObject({
      dataset: expect.objectContaining({ count: "2", direction: "asc", priority: "2" }),
    });
  });

  it("opens inline header menu, calls before/open/select, and closes after item select", () => {
    const onBeforeChange = vi.fn(() => true);
    const onOpenChange = vi.fn();
    const onSelect = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Name",
        header: {
          components: [
            {
              direction: "right",
              items: [
                { label: "정보", value: "info" },
                { type: "divider" },
                { label: "도움말", type: "label" },
              ],
              onBeforeChange,
              onOpenChange,
              onSelect,
              type: "menu",
            },
          ],
        },
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);
    const trigger = element.querySelector<HTMLButtonElement>("[aria-haspopup='menu']");

    act(() => {
      trigger?.click();
    });

    expect(onBeforeChange).toHaveBeenCalledWith(expect.objectContaining({ open: true }));
    expect(onOpenChange).toHaveBeenCalledWith(expect.objectContaining({ open: true }));
    const menu = element.querySelector("[role='menu']");
    expect(menu).toBeTruthy();
    expect(document.body.querySelector("[role='menu']")).toBe(menu);

    act(() => {
      element.querySelector<HTMLButtonElement>("[role='menuitem']")?.click();
    });

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ value: "info" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(expect.objectContaining({ open: false }));
    expect(element.querySelector("[role='menu']")).toBeNull();
  });

  it("renders virtual-list collapsed preview with ellipsis only when items exceed five", () => {
    const columns: Array<CominsTableColumn<Row>> = [
      {
        cell: {
          components: [
            {
              type: "virtual-list",
              items: ({ row }) => row.data.items ?? [],
              props: {
                "aria-label": "기본 아이템",
                itemHeight: 28,
              },
            },
          ],
        },
        field: "items",
        label: "Items",
      },
    ];
    const element = render(
      <CominsTable columns={columns} data={[...listRows, ...shortListRows]} getRowId={(row) => row.id} rowHeight={180} />,
    );
    const firstList = element.querySelector<HTMLElement>("[data-testid='virtual-list-a-items']");
    const shortList = element.querySelector<HTMLElement>("[data-testid='virtual-list-c-items']");

    expect(firstList?.style.height).toBe("140px");
    expect(firstList?.querySelectorAll("[data-comins-virtual-list-item='true']")).toHaveLength(5);
    expect(firstList?.textContent).toContain("Alpha item 5");
    expect(firstList?.textContent).not.toContain("Alpha item 6");
    expect(firstList?.querySelector("[data-testid='virtual-list-overflow-a-items']")?.textContent).toBe("...");

    expect(shortList?.querySelectorAll("[data-comins-virtual-list-item='true']")).toHaveLength(5);
    expect(shortList?.querySelector("[data-testid='virtual-list-overflow-c-items']")).toBeNull();
  });

  it("reads only the rendered entries for a dense virtual-list preview", () => {
    const items = Array.from({ length: 24 }, (_, index) => ({ label: `Item ${index}`, value: String(index) }));
    const readLastEntry = vi.fn(() => ({ label: "Last item", value: "23" }));
    Object.defineProperty(items, 23, { get: readLastEntry });
    const columns: Array<CominsTableColumn<Row>> = [
      {
        cell: { components: [{ type: "virtual-list", items: ({ row }) => row.data.items ?? [] }] },
        field: "items",
        label: "Items",
      },
    ];
    const element = render(
      <CominsTable columns={columns} data={[{ ...listRows[0], items }]} getRowId={(row) => row.id} rowHeight={180} />,
    );

    expect(element.querySelectorAll("[data-comins-virtual-list-item='true']")).toHaveLength(5);
    expect(readLastEntry).not.toHaveBeenCalled();
  });

  it("cancels header menu open when onBeforeChange returns false", () => {
    const columns: Array<CominsTableColumn<Row>> = [
      {
        field: "name",
        label: "Name",
        header: {
          components: [
            {
              items: [{ label: "정보", value: "info" }],
              onBeforeChange: () => false,
              type: "menu",
            },
          ],
        },
      },
    ];
    const element = render(<CominsTable columns={columns} data={baseRows} getRowId={(row) => row.id} />);

    act(() => {
      element.querySelector<HTMLButtonElement>("[aria-haspopup='menu']")?.click();
    });

    expect(document.body.querySelector("[role='menu']")).toBeNull();
  });

  it("selects the owning row from a virtual-list item without invoking cell or row click callbacks", () => {
    const onClickCell = vi.fn();
    const onClickItem = vi.fn();
    const onClickRow = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [
      {
        cell: {
          components: [
            {
              type: "virtual-list",
              items: ({ row }) => row.data.items ?? [],
              onClickItem,
            },
          ],
        },
        field: "items",
        label: "Items",
      },
    ];
    const element = render(
      <CominsTable
        columns={columns}
        data={listRows}
        getRowId={(row) => row.id}
        onClickCell={onClickCell}
        onClickRow={onClickRow}
        rowHeight={180}
      />,
    );
    const firstItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-a-items'] [data-comins-virtual-list-item='true']",
    );

    act(() => {
      firstItem?.click();
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");
    expect(element.querySelector("[data-testid='cell-a-items']")?.getAttribute("data-selected")).toBeNull();
    expect(firstItem?.getAttribute("aria-selected")).toBe("true");
    expect(onClickItem).toHaveBeenCalledTimes(1);
    expect(onClickCell).not.toHaveBeenCalled();
    expect(onClickRow).not.toHaveBeenCalled();
  });

  it("applies Ctrl, Cmd, and Shift Row selection semantics from virtual-list items", () => {
    const columns: Array<CominsTableColumn<Row>> = [
      {
        cell: {
          components: [
            {
              type: "virtual-list",
              items: ({ row }) => row.data.items ?? [],
            },
          ],
        },
        field: "items",
        label: "Items",
      },
    ];
    const element = render(<CominsTable columns={columns} data={listRows} getRowId={(row) => row.id} rowHeight={180} />);
    const firstItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-a-items'] [data-comins-virtual-list-item='true']",
    );
    const secondItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-b-items'] [data-comins-virtual-list-item='true']",
    );

    act(() => {
      firstItem?.click();
      secondItem?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");
    expect(element.querySelector("[data-testid='row-b']")?.getAttribute("data-selected-row")).toBe("true");

    act(() => {
      firstItem?.click();
      secondItem?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true }));
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");
    expect(element.querySelector("[data-testid='row-b']")?.getAttribute("data-selected-row")).toBe("true");

    act(() => {
      firstItem?.click();
      secondItem?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: true }));
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");
    expect(element.querySelector("[data-testid='row-b']")?.getAttribute("data-selected-row")).toBe("true");
  });

  it("selects the owning row from virtual-list Enter and Space activation", () => {
    const onClickCell = vi.fn();
    const onClickItem = vi.fn();
    const onClickRow = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [
      {
        cell: {
          components: [
            {
              type: "virtual-list",
              items: ({ row }) => row.data.items ?? [],
              onClickItem,
            },
          ],
        },
        field: "items",
        label: "Items",
      },
    ];
    const element = render(
      <CominsTable
        columns={columns}
        data={listRows}
        getRowId={(row) => row.id}
        onClickCell={onClickCell}
        onClickRow={onClickRow}
        rowHeight={180}
      />,
    );
    const firstItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-a-items'] [data-comins-virtual-list-item='true']",
    );
    const secondItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-b-items'] [data-comins-virtual-list-item='true']",
    );

    act(() => {
      firstItem?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" }));
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");
    expect(firstItem?.getAttribute("aria-selected")).toBe("true");

    act(() => {
      secondItem?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: " " }));
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBeNull();
    expect(element.querySelector("[data-testid='row-b']")?.getAttribute("data-selected-row")).toBe("true");
    expect(secondItem?.getAttribute("aria-selected")).toBe("true");
    expect(onClickItem).toHaveBeenCalledTimes(2);
    expect(onClickCell).not.toHaveBeenCalled();
    expect(onClickRow).not.toHaveBeenCalled();
  });

  it("rejects virtual-list item activation for disabled rows and disabled items", () => {
    const onClickItem = vi.fn();
    const disabledRows = listRows.map((row) =>
      row.id === "a"
        ? {
            ...row,
            items: row.items?.map((item, index) => (index === 0 ? { ...item, disabled: true } : item)),
          }
        : row,
    );
    const columns: Array<CominsTableColumn<Row>> = [
      {
        cell: {
          components: [
            {
              type: "virtual-list",
              items: ({ row }) => row.data.items ?? [],
              onClickItem,
            },
          ],
        },
        field: "items",
        label: "Items",
      },
    ];
    const element = render(
      <CominsTable
        columns={columns}
        data={disabledRows}
        getRowId={(row) => row.id}
        rowHeight={180}
        rowProps={{ disabled: (row) => row.id === "b" }}
      />,
    );
    const disabledItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-a-items'] [data-comins-virtual-list-item='true']",
    );
    const disabledRowItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-b-items'] [data-comins-virtual-list-item='true']",
    );

    act(() => {
      disabledItem?.click();
      disabledRowItem?.click();
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBeNull();
    expect(element.querySelector("[data-testid='row-b']")?.getAttribute("data-selected-row")).toBeNull();
    expect(onClickItem).not.toHaveBeenCalled();
  });

  it("selects the owning row exclusively while expanding virtual-list More", () => {
    const onClickItem = vi.fn();
    const onContextMenuItem = vi.fn();
    const columns: Array<CominsTableColumn<Row>> = [
      {
        cell: {
          components: [
            {
              type: "virtual-list",
              items: ({ row }) => row.data.items ?? [],
              onClickItem,
              onContextMenuItem,
              props: {
                "aria-label": "알파 아이템",
                itemHeight: 28,
                more: true,
              },
            },
          ],
        },
        field: "items",
        label: "Items",
      },
    ];
    const element = render(<CominsTable columns={columns} data={listRows} getRowId={(row) => row.id} rowHeight={120} />);
    const firstList = element.querySelector("[data-testid='virtual-list-a-items']");

    expect(firstList?.querySelectorAll("[data-comins-virtual-list-item='true']")).toHaveLength(5);

    const overflowButton = firstList?.querySelector<HTMLButtonElement>("[data-testid='virtual-list-overflow-a-items']");

    expect(overflowButton?.tagName).toBe("BUTTON");

    act(() => {
      overflowButton?.click();
    });

    expect(firstList?.getAttribute("data-comins-virtual-list-expanded")).toBe("true");
    expect(firstList?.querySelectorAll("[data-comins-virtual-list-item='true']").length).toBeLessThan(24);
    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");

    const firstItem = firstList?.querySelector<HTMLButtonElement>("[data-comins-virtual-list-item='true']");

    act(() => {
      firstItem?.click();
    });

    expect(firstItem?.getAttribute("aria-selected")).toBe("true");
    expect(onClickItem).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ value: "alpha-1" }),
        itemIndex: 0,
        value: "alpha-1",
      }),
    );

    act(() => {
      firstItem?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    });

    expect(onContextMenuItem).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ value: "alpha-1" }),
        itemIndex: 0,
        value: "alpha-1",
      }),
    );

    const secondItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-b-items'] [data-comins-virtual-list-item='true']",
    );

    act(() => {
      secondItem?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");
    expect(element.querySelector("[data-testid='row-b']")?.getAttribute("data-selected-row")).toBe("true");

    act(() => {
      firstList?.querySelector<HTMLButtonElement>("[data-testid='virtual-list-overflow-a-items']")?.click();
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");
    expect(element.querySelector("[data-testid='row-b']")?.getAttribute("data-selected-row")).toBeNull();
    expect(firstList?.getAttribute("data-comins-virtual-list-expanded")).toBe("true");
  });

  it("gates virtual-list search and full scroll behind a single selected row", () => {
    const searchFilter = vi.fn(
      ({ item, itemIndex, value }) => itemIndex === 1 || item.label.toLowerCase().includes(String(value).toLowerCase()),
    );
    const columns: Array<CominsTableColumn<Row>> = [
      {
        cell: {
          components: [
            {
              type: "virtual-list",
              items: ({ row }) => row.data.items ?? [],
              props: {
                "aria-label": "검색 아이템",
                itemHeight: 28,
                more: true,
                searchable: true,
              },
              searchFilter,
            },
          ],
        },
        field: "items",
        label: "Items",
      },
    ];
    const rows = [
      largeListRows[0],
      {
        ...largeListRows[0],
        id: "b",
        name: "Beta",
      },
    ];
    const element = render(
      <CominsTable columns={columns} data={rows} getRowId={(row) => row.id} rowHeight={120} />,
    );
    const firstList = element.querySelector<HTMLElement>("[data-testid='virtual-list-a-items']");

    expect(firstList?.querySelectorAll("[data-comins-virtual-list-item='true']")).toHaveLength(5);
    expect(firstList?.textContent).not.toContain("Large item 10000");
    expect(firstList?.querySelector("[data-testid='virtual-list-overflow-a-items']")?.tagName).toBe("BUTTON");

    const firstSearch = element.querySelector<HTMLInputElement>("[data-testid='virtual-list-search-a-items']");

    expect(firstSearch).toBeNull();
    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBeNull();

    act(() => {
      const itemsViewport = firstList?.querySelector<HTMLElement>(".comins-table__component-virtual-list-items");

      if (itemsViewport) {
        itemsViewport.scrollTop = (10_000 - 5) * 28;
        itemsViewport.dispatchEvent(new Event("scroll", { bubbles: true }));
      }
    });

    expect(firstList?.querySelectorAll("[data-comins-virtual-list-item='true']")).toHaveLength(5);
    expect(firstList?.textContent).not.toContain("Large item 10000");

    act(() => {
      firstList?.querySelector<HTMLButtonElement>("[data-comins-virtual-list-item='true']")?.click();
    });

    const selectedSearch = element.querySelector<HTMLInputElement>("[data-testid='virtual-list-search-a-items']");

    expect(selectedSearch).not.toBeNull();
    expect(firstList?.querySelector("[data-testid='virtual-list-overflow-a-items']")?.tagName).toBe("BUTTON");

    act(() => {
      firstList?.querySelector<HTMLButtonElement>("[data-testid='virtual-list-overflow-a-items']")?.click();
    });

    expect(firstList?.getAttribute("data-comins-virtual-list-expanded")).toBe("true");

    act(() => {
      const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

      valueSetter?.call(selectedSearch, "9999");
      selectedSearch?.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      selectedSearch?.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(firstList?.querySelectorAll("[data-comins-virtual-list-item='true']").length).toBeLessThan(30);
    expect(firstList?.textContent).toContain("Large item 9999");
    expect(searchFilter).toHaveBeenCalledWith(
      expect.objectContaining({
        item: expect.objectContaining({ value: "large-1" }),
        itemIndex: 0,
        value: "9999",
      }),
    );
    expect(searchFilter.mock.calls[0]?.[0]).not.toHaveProperty("column");
    expect(searchFilter.mock.calls[0]?.[0]).not.toHaveProperty("row");

    const secondItem = element.querySelector<HTMLButtonElement>(
      "[data-testid='virtual-list-b-items'] [data-comins-virtual-list-item='true']",
    );

    act(() => {
      secondItem?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
    });

    expect(element.querySelector("[data-testid='row-a']")?.getAttribute("data-selected-row")).toBe("true");
    expect(element.querySelector("[data-testid='row-b']")?.getAttribute("data-selected-row")).toBe("true");
    expect(element.querySelector("[data-testid='virtual-list-search-a-items']")).toBeNull();
    expect(firstList?.querySelectorAll("[data-comins-virtual-list-item='true']")).toHaveLength(5);
    expect(firstList?.querySelector("[data-testid='virtual-list-overflow-a-items']")?.tagName).toBe("BUTTON");
  });
});

it.each(["initially disabled", "disabled during edit"])(
  "blocks Enter and blur commits for a built-in input that is %s",
  (phase) => {
    const changeData = vi.fn();
    const commitValue = vi.fn();
    const columns = (disabled: boolean): CominsTableColumn<Row>[] => [
      { field: "id" },
      { field: "name", cell: {
        props: { disabled },
        components: [{ type: "input", props: payload => ({ value: String(payload.value) }), onValueChange: commitValue }],
      } },
    ];
    const table = (disabled: boolean) => <CominsTable columns={columns(disabled)} data={baseRows}
      getRowId={row => row.id} onChangeData={changeData} />;
    render(table(phase === "initially disabled"));
    act(() => container!.querySelector<HTMLElement>("[data-testid='cell-a-id']")!.click());
    const input = container!.querySelector<HTMLInputElement>("[data-testid='cell-a-name'] input")!;
    if (phase === "disabled during edit") input.focus();
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "edited");
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
    });
    if (phase === "disabled during edit") act(() => root!.render(table(true)));
    act(() => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(changeData).not.toHaveBeenCalled();
    expect(commitValue).not.toHaveBeenCalled();
    expect(input.disabled).toBe(true);
  },
);

it("keeps checkbox state with its row when fixed virtual slots are recycled", () => {
  const columns: CominsTableColumn<{ id: string; value: string }>[] = [{
    field: "value", label: "Value",
    cell: { components: [{ type: "checkbox", props: { defaultChecked: false } }] },
  }];
  const rows = Array.from({ length: 40 }, (_, index) => ({ id: String(index), value: "A" }));
  const view = render(<CominsTable data={rows} columns={columns} getRowId={row => row.id} rowHeight={40} buffer-size={0} virtualized />);
  const viewport = view.querySelector<HTMLElement>(".comins-table__body-viewport")!;
  const before = view.querySelector<HTMLInputElement>("[data-testid='row-0'] input")!;
  act(() => before.click());
  expect(before.checked).toBe(true);
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  try {
    act(() => {
      viewport.scrollTop = 800;
      viewport.dispatchEvent(new Event("scroll"));
      vi.advanceTimersByTime(16);
    });
  } finally {
    vi.useRealTimers();
  }
  const after = view.querySelector<HTMLInputElement>("tr[data-comins-row-data-index] input")!;
  expect(after.closest("tr")?.dataset.testid).not.toBe("row-0");
  expect(view.querySelector("[data-testid='row-0']")).toBeNull();
  expect(after).not.toBe(before);
  expect(after.checked).toBe(false);
});

it("isolates independent radio groups with the same column and row IDs across two tables", () => {
  const columns: CominsTableColumn<{ id: string; value: string }>[] = [{
    field: "value", label: "Value",
    cell: { components: [{
      type: "radio",
      options: [{ label: "A", value: "A" }, { label: "B", value: "B" }],
    }] },
  }];
  const view = render(<><CominsTable data={[{ id: "same", value: "A" }]} columns={columns} getRowId={row => row.id} /><CominsTable data={[{ id: "same", value: "B" }]} columns={columns} getRowId={row => row.id} /></>);
  const groups = Array.from(view.querySelectorAll("[role='radiogroup']"), group => Array.from(group.querySelectorAll<HTMLInputElement>("input")));
  expect(groups[0]![0]!.name).not.toBe(groups[1]![0]!.name);
  expect(groups.map(group => group.map(radio => radio.checked))).toEqual([[true, false], [false, true]]);
});

it("commits a tree move only for the pointer that started it", () => {
  const changes = vi.fn();
  const columns: CominsTableColumn<{ id: string; value: string }>[] = [{ field: "value", label: "Value" }];
  const view = render(<CominsTable tree getRowId={row => row.id} data={[{ item: { id: "a", value: "A" } }, { item: { id: "b", value: "B" } }]} columns={columns} treeRowDrag={{}} onChangeData={changes} />);
  const source = view.querySelector<HTMLButtonElement>("[data-testid='row-drag-handle-a']")!;
  const target = view.querySelector<HTMLTableRowElement>("[data-testid='row-b']")!;
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => target });
  function pointer(type: string, pointerId: number) {
    const event = new MouseEvent(type, { button: 0, bubbles: true, cancelable: true, clientY: 1 });
    Object.defineProperty(event, "pointerId", { value: pointerId });
    return event;
  }
  try {
    act(() => source.dispatchEvent(pointer("pointerdown", 11)));
    act(() => window.dispatchEvent(pointer("pointerup", 22)));
    expect(changes).not.toHaveBeenCalled();
    act(() => window.dispatchEvent(pointer("pointerup", 11)));
    expect(changes).toHaveBeenCalledOnce();
    expect(changes.mock.calls[0]?.[0].map((node: { item: { id: string } }) => node.item.id)).toEqual(["b", "a"]);
  } finally {
    Reflect.deleteProperty(document, "elementFromPoint");
  }
});

it("gives numeric and string row IDs distinct React keys", () => {
  const rows = [{ id: 1 }, { id: "1" }];
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  render(<CominsTable data={rows} columns={[{ field: "id", label: "ID" }]} getRowId={row => row.id} />);
  try {
    expect(errors.mock.calls.flat().join(" ")).not.toContain("same key");
  } finally { errors.mockRestore(); }
});


it("does not recalculate an unchanged tree drag target every frame", () => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  const changes = vi.fn();
  const canDrop = vi.fn(() => true);
  const drag = vi.fn();
  const columns: CominsTableColumn<{ id: string; value: string }>[] = [{ field: "value", label: "Value" }];
  const view = render(<CominsTable tree getRowId={row => row.id} data={[{ item: { id: "a", value: "A" } }, { item: { id: "b", value: "B" } }]} columns={columns} treeRowDrag={{ canDrop }} onChangeData={changes} onRowDrag={drag} />);
  const source = view.querySelector<HTMLButtonElement>("[data-testid='row-drag-handle-a']")!;
  const target = view.querySelector<HTMLTableRowElement>("[data-testid='row-b']")!;
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => target });
  try {
    act(() => source.dispatchEvent(new MouseEvent("pointerdown", { button: 0, bubbles: true, cancelable: true, clientY: 1 })));
    act(() => vi.advanceTimersByTime(160));
    expect(drag).toHaveBeenCalledOnce();
    expect(canDrop.mock.calls.length).toBe(1);
    expect(changes).not.toHaveBeenCalled();
    act(() => window.dispatchEvent(new Event("pointercancel")));
  } finally {
    Reflect.deleteProperty(document, "elementFromPoint");
    vi.useRealTimers();
  }
});

it("indexes tree drag previews once per gesture and copies ancestors only on drop", () => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  const readDuringCopy = vi.fn();
  const getRowId = vi.fn((row: { id: string }) => row.id);
  const changes = vi.fn();
  const data = [
    { item: { id: "parent" }, expand: true, get copyProbe() { return readDuringCopy(); },
      children: [{ item: { id: "a" } }, { item: { id: "b" } }, { item: { id: "c" } }] },
  ];
  const view = render(<CominsTable tree data={data} getRowId={getRowId}
    columns={[{ field: "id", label: "ID" }]} treeRowDrag={{}} onChangeData={changes} />);
  const source = view.querySelector<HTMLButtonElement>("[data-testid='row-drag-handle-a']")!;
  let target = view.querySelector<HTMLTableRowElement>("[data-testid='row-b']")!;
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => target });
  const pointer = (type: string) => new MouseEvent(type, { button: 0, buttons: 1, bubbles: true, cancelable: true, clientY: 1 });
  try {
    getRowId.mockClear();
    act(() => source.dispatchEvent(pointer("pointerdown")));
    act(() => vi.advanceTimersByTime(32));
    const initialLookups = getRowId.mock.calls.length;
    target = view.querySelector<HTMLTableRowElement>("[data-testid='row-c']")!;
    act(() => window.dispatchEvent(pointer("pointermove")));
    // React renders the visible rows for the new preview, without rebuilding the move index.
    expect(getRowId.mock.calls.length - initialLookups).toBe(data[0]!.children.length + 1);
    expect(readDuringCopy).not.toHaveBeenCalled();
    expect(changes).not.toHaveBeenCalled();
    act(() => window.dispatchEvent(pointer("pointerup")));
    expect(readDuringCopy).toHaveBeenCalled();
    expect(changes.mock.calls[0]![0][0].children.map((node: { item: { id: string } }) => node.item.id)).toEqual(["b", "c", "a"]);
  } finally {
    Reflect.deleteProperty(document, "elementFromPoint");
    vi.useRealTimers();
  }
});
