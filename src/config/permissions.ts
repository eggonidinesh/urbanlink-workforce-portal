/**
 * Permission names. Which role has which permission is stored in the database
 * (`role_permissions`) and can be changed under Settings > Permissions.
 */
export type Permission =
  | "timesheets.own"
  | "projects.view_assigned"
  | "team.view"
  | "timesheets.review"
  | "timesheets.review_all"
  | "timesheets.view_all"
  | "timesheets.reopen"
  | "projects.view_hours"
  | "projects.manage"
  | "employees.manage"
  | "reports.view"
  | "reports.export"
  | "settings.manage"
  | "permissions.manage"
  | "audit.view";
