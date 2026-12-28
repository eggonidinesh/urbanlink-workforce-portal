import {
  ChartColumn,
  ClipboardCheck,
  Clock,
  FileClock,
  FolderKanban,
  FolderOpen,
  History,
  LayoutDashboard,
  Settings,
  UserRoundCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/config/permissions";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Any one of these shows the item. Omit for everyone. */
  anyOf?: readonly Permission[];
};
export type NavGroup = { label: string; items: readonly NavItem[] };

const GROUPS: readonly NavGroup[] = [
  {
    label: "My work",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/timesheets", label: "My timesheets", icon: Clock, anyOf: ["timesheets.own"] },
      { href: "/my-projects", label: "My projects", icon: FolderOpen, anyOf: ["projects.view_assigned"] },
    ],
  },
  {
    label: "Team",
    items: [
      { href: "/approvals", label: "Approvals", icon: ClipboardCheck, anyOf: ["timesheets.review", "timesheets.review_all"] },
      { href: "/team", label: "My team", icon: UserRoundCheck, anyOf: ["team.view"] },
      { href: "/records", label: "All timesheets", icon: FileClock, anyOf: ["team.view", "timesheets.view_all"] },
    ],
  },
  {
    label: "Manage",
    items: [
      { href: "/employees", label: "Employees", icon: Users, anyOf: ["employees.manage"] },
      { href: "/projects", label: "Projects", icon: FolderKanban, anyOf: ["projects.manage", "projects.view_hours"] },
      { href: "/reports", label: "Reports", icon: ChartColumn, anyOf: ["reports.view"] },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/settings", label: "Settings", icon: Settings, anyOf: ["settings.manage"] },
      { href: "/audit-log", label: "Audit log", icon: History, anyOf: ["audit.view"] },
    ],
  },
];

export function getNavGroups(permissions: readonly string[]): NavGroup[] {
  return GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !item.anyOf || item.anyOf.some((p) => permissions.includes(p)),
    ),
  })).filter((group) => group.items.length > 0);
}
