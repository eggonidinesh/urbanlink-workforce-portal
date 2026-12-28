import { describe, expect, it } from "vitest";
import { applyMapping, checkRows, EMPLOYEE_FIELDS, matchColumns, PROJECT_FIELDS, toIsoDate, type Row } from "@/lib/import";

const ctx = { existingIds: ["E1"], existingEmails: { "one@x.com": "E1" }, departments: ["Quality Control"], locations: [], allowUpdate: false };
const row = (patch: Row = {}): Row => ({ employee_number: "E2", first_name: "A", last_name: "B", email: "two@x.com", joining_date: "2026-01-05", ...patch });
const check = (...rows: Row[]) => checkRows("employees", rows, ctx);

describe("column matching", () => {
  it("recognises common headings", () => {
    const m = matchColumns(["Emp ID", "First Name", "Surname", "E-mail", "Dept", "Job Title", "Hire Date"], EMPLOYEE_FIELDS);
    expect(m).toEqual({ employee_number: 0, first_name: 1, last_name: 2, email: 3, department: 4, designation: 5, joining_date: 6 });
  });
  it("does not use one column twice", () => {
    const m = matchColumns(["Project ID", "Project Name", "Project Manager"], PROJECT_FIELDS);
    expect(m).toEqual({ code: 0, name: 1, manager: 2 });
  });
});

describe("cleaning", () => {
  it("reads US dates and Excel dates", () => {
    expect(toIsoDate("1/5/2026")).toBe("2026-01-05");
    expect(toIsoDate(new Date("2026-01-05T00:00:00Z"))).toBe("2026-01-05");
    expect(toIsoDate("31/31/2026")).toBe("31/31/2026");
  });
  it("understands option labels", () => {
    const [r] = applyMapping([["full time", "ON LEAVE"]], { employment_type: 0, status: 1 }, EMPLOYEE_FIELDS);
    expect([r!.employment_type, r!.status]).toEqual(["full_time", "on_leave"]);
  });
});

describe("checking", () => {
  it("accepts a good row", () => expect(check(row())).toEqual([{}]));
  it("flags missing and invalid values", () => {
    const [bad] = check(row({ first_name: "", email: "nope", joining_date: "soon", department: "Unknown" }));
    expect(Object.keys(bad!).sort()).toEqual(["department", "email", "first_name", "joining_date"]);
  });
  it("flags duplicates in the file and in the database", () => {
    const [a, b, c] = check(row(), row({ email: "TWO@x.com" }), row({ employee_number: "e1", email: "one@x.com" }));
    expect(a!.employee_number).toMatch(/more than once/);
    expect(b!.email).toMatch(/more than once/);
    expect(c!.employee_number).toMatch(/already exists/);
  });
  it("allows an existing person to be updated", () => {
    expect(checkRows("employees", [row({ employee_number: "E1", email: "one@x.com" })], { ...ctx, allowUpdate: true })).toEqual([{}]);
  });
  it("finds managers in the same file", () => {
    expect(check(row({ manager: "E3" }), row({ employee_number: "E3", email: "three@x.com" }))).toEqual([{}, {}]);
    expect(check(row({ manager: "E9" }))[0]!.manager).toMatch(/No employee/);
  });
});
