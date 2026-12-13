import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CominsTable, type CominsTableColumn } from "../src";

it("parses each nested column once while preserving flat, nested, and missing cell values", () => {
  type Row = { auditPlain: string; auditAddress?: { city: string } | null };
  const columns: CominsTableColumn<Row>[] = [
    { field: "auditPlain", label: "Plain" },
    { field: "auditAddress.city", label: "City" },
  ];
  const data: Row[] = [
    { auditPlain: "Alpha", auditAddress: { city: "Seoul" } },
    { auditPlain: "Beta", auditAddress: null },
    { auditPlain: "Gamma", auditAddress: { city: "Busan" } },
  ];
  const split = String.prototype.split;
  let plainCalls = 0;
  let nestedCalls = 0;
  let markup: string;
  try {
    String.prototype.split = function (this: string, separator: string | RegExp, limit?: number) {
      if (separator === ".") {
        if (String(this) === "auditPlain") plainCalls += 1;
        if (String(this) === "auditAddress.city") nestedCalls += 1;
      }
      return Reflect.apply(split, this, [separator, limit]);
    } as typeof split;
    markup = renderToStaticMarkup(<CominsTable columns={columns} data={data} />);
  } finally {
    String.prototype.split = split;
  }
  expect([...markup.matchAll(/<td[^>]*>(.*?)<\/td>/gu)].map(match => match[1])).toEqual([
    "Alpha", "Seoul", "Beta", "", "Gamma", "Busan",
  ]);
  expect({ plainCalls, nestedCalls }).toEqual({ plainCalls: 0, nestedCalls: 1 });
});
