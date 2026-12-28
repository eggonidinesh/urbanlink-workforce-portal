import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { safeCell, toCsv, toPdf, toXlsx } from "@/lib/export";
import { searchAndSort } from "@/lib/table";

const table = {
  title: "Report", columns: [{ key: "name", label: "Name" }, { key: "hours", label: "Hours", numeric: true }],
  rows: [{ name: '=HYPERLINK("x")', hours: 1.5 }, { name: "Zoë, 日本 \u2192 long ".repeat(20), hours: -2 }],
};

describe("exports", () => {
  it("never lets typed text run as a formula", () => {
    expect(safeCell("=1+1")).toBe("'=1+1");
    expect(toCsv(table)).toContain(`"'=HYPERLINK(""x"")",1.5`);
    expect(toCsv(table)).toContain(",-2");
  });
  it("creates Excel and PDF files with any characters", async () => {
    expect((await toXlsx(table)).subarray(0, 2).toString()).toBe("PK");
    expect(Buffer.from(await toPdf({ ...table, rows: Array.from({ length: 80 }, () => table.rows).flat() })).subarray(0, 5).toString()).toBe("%PDF-");
  });
  it("exports what the screen shows: same search, same order", () => {
    const rows = [{ name: "Item 10" }, { name: "Item 9" }, { name: "Other" }];
    expect(searchAndSort(rows, ["name"], new URLSearchParams("q=item&sort=name")).map((r) => r.name)).toEqual(["Item 9", "Item 10"]);
  });
});
