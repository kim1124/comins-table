import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { CominsTable } from "../src";
import { clampColumnWidth } from "../src/column-layout";

vi.mock("../src/column-layout", async (importOriginal) => {
  const original = await importOriginal<typeof import("../src/column-layout")>();
  return { ...original, clampColumnWidth: vi.fn(original.clampColumnWidth) };
});

it("preserves the unmeasured header and body widths without invoking the resize clamp", () => {
  const markup = renderToStaticMarkup(
    <CominsTable
      data={[{ id: 1, name: "Alpha", age: 29, active: true, role: "Owner" }]}
      columns={[
        { field: "name", label: "Name", width: 40 },
        { field: "age", label: "Age", width: 260, maxWidth: 150 },
        { field: "active", label: "Active" },
        { field: "role", label: "Role", width: 120 },
      ]}
      columnGroups={[{ id: "person", label: "Person", children: ["name", "age"] }]}
    />,
  );
  const expected = ['<col style="width:88px"/>', '<col style="width:150px"/>', '<col style="width:25%"/>', '<col style="width:120px"/>'];
  const rows = Array.from(markup.matchAll(/<colgroup>(.*?)<\/colgroup>/g), group => group[1]);
  expect(rows).toEqual([expected.join(""), expected.join("")]);
  expect(clampColumnWidth).not.toHaveBeenCalled();
});
