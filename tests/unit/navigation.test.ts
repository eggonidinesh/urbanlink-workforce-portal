import { describe, expect, it } from "vitest";
import { getNavGroups } from "@/config/navigation";

const menu = (...permissions: string[]) => getNavGroups(permissions).flatMap((g) => g.items.map((i) => i.href));

describe("menu", () => {
  it("shows employees only their own work", () => {
    expect(menu("timesheets.own", "projects.view_assigned")).toEqual(["/dashboard", "/timesheets", "/my-projects"]);
  });
  it("hides groups that would be empty", () => {
    expect(getNavGroups([]).map((g) => g.label)).toEqual(["My work"]);
  });
  it("adds settings only with the settings permission", () => {
    expect(menu("employees.manage")).not.toContain("/settings");
    expect(menu("settings.manage")).toContain("/settings");
  });
});
