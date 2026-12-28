// Fills a DEVELOPMENT database with invented people, projects and timesheets.
//   npm run seed-demo
import { randomBytes } from "node:crypto";
import { admin, ok, stop, visitor } from "./client.mjs";

if (process.env.ALLOW_DEMO_DATA !== "yes") {
  stop("Demo data is only for development. Set ALLOW_DEMO_DATA=yes in .env.local to allow it. Never do this in production.");
}
const already = await ok(admin.from("employees").select("email"), "Could not read the database");
if (already.length) stop("This database already has employees, so nothing was changed.");

const password = process.env.DEMO_PASSWORD ?? `demo-${randomBytes(6).toString("hex")}`;
const PEOPLE = [ // number, first, last, department, title, manager, role
  ["DEMO-001", "Avery", "Stone", "Administration", "Operations Director", null, "super_admin"],
  ["DEMO-002", "Harper", "Lane", "Human Resources", "HR Manager", "DEMO-001", "hr_admin"],
  ["DEMO-003", "Morgan", "Reed", "Field Operations", "Field Manager", "DEMO-001", "manager"],
  ["DEMO-004", "Casey", "Brooks", "GIS & Geospatial", "GIS Manager", "DEMO-001", "manager"],
  ["DEMO-005", "Jamie", "Cole", "Field Operations", "Field Technician", "DEMO-003", "employee"],
  ["DEMO-006", "Riley", "Park", "Field Operations", "Field Technician", "DEMO-003", "employee"],
  ["DEMO-007", "Skyler", "Dunn", "Field Operations", "Pole Fielding Lead", "DEMO-003", "employee"],
  ["DEMO-008", "Quinn", "Avila", "GIS & Geospatial", "GIS Analyst", "DEMO-004", "employee"],
  ["DEMO-009", "Rowan", "Hayes", "Data & Technology", "Data Analyst", "DEMO-004", "employee"],
  ["DEMO-010", "Emerson", "Fox", "Quality Control", "QC Specialist", "DEMO-004", "employee"],
];
const PROJECTS = [
  ["DEMO-P1", "Northside fiber survey", "Example Telecom", "DEMO-003", "Austin, TX"],
  ["DEMO-P2", "Pole inventory 2026", "Sample Utility Co", "DEMO-003", "Dallas, TX"],
  ["DEMO-P3", "GIS base map update", "Example Telecom", "DEMO-004", "Remote"],
  ["DEMO-P4", "Internal operations", "UrbanLink Networks", "DEMO-001", "Remote"],
];
const day = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const mail = (p) => `${p[1]}.${p[2]}@example.com`.toLowerCase();

console.log("Creating people and logins...");
await ok(admin.from("locations").insert([{ name: "Austin" }, { name: "Dallas" }]), "Offices");
const departments = new Map((await ok(admin.from("departments").select("id, name"), "Departments")).map((d) => [d.name, d.id]));
const ids = new Map();
for (const p of PEOPLE) {
  const row = await ok(admin.from("employees").insert({
    employee_number: p[0], first_name: p[1], last_name: p[2], email: mail(p), department_id: departments.get(p[3]) ?? null, designation: p[4],
    manager_id: ids.get(p[5]) ?? null, joining_date: "2024-02-05",
  }).select("id").single(), p[0]);
  ids.set(p[0], row.id);
  const { data, error } = await admin.auth.admin.createUser({ email: mail(p), password, email_confirm: true });
  if (error) stop(`${mail(p)}: ${error.message}`);
  await ok(admin.from("profiles").update({ employee_id: row.id }).eq("id", data.user.id), "Link login");
  await ok(admin.from("user_roles").insert({ profile_id: data.user.id, role_key: p[6] }), "Role");
}
const projects = await ok(admin.from("projects").insert(PROJECTS.map((p) => ({
  code: p[0], name: p[1], client_name: p[2], manager_id: ids.get(p[3]), location: p[4], start_date: "2026-01-05", status: "active",
}))).select("id, code"), "Projects");
const project = new Map(projects.map((p) => [p.code, p.id]));
const TEAM = { "Field Operations": ["DEMO-P1", "DEMO-P2"], "GIS & Geospatial": ["DEMO-P3", "DEMO-P1"], "Data & Technology": ["DEMO-P3"], "Quality Control": ["DEMO-P3", "DEMO-P2"], "Human Resources": [], Administration: [] };
const assignments = PEOPLE.flatMap((p) => [...TEAM[p[3]], "DEMO-P4"].map((code) => ({ project_id: project.get(code), employee_id: ids.get(p[0]) })));
await ok(admin.from("project_assignments").insert(assignments), "Assignments");
await ok(admin.from("company_settings").update({ setup_completed_at: new Date(Date.now() - 60 * 86400000).toISOString() }).eq("id", true), "Settings");

console.log("Creating eight weeks of timesheets...");
const types = new Map((await ok(admin.from("work_types").select("id, name"), "Work types")).map((t) => [t.name, t.id]));
const WORK = { "Field Operations": ["Pole fielding", "HUB fielding", "Buried fiber fielding"], "GIS & Geospatial": ["GIS mapping"], "Data & Technology": ["Data analysis", "Dashboard development"], "Quality Control": ["Quality control"], "Human Resources": ["Administrative work"], Administration: ["Meetings"] };
const signIn = async (p) => { const c = visitor(); const { error } = await c.auth.signInWithPassword({ email: mail(p), password }); if (error) stop(`Sign-in for ${mail(p)}: ${error.message}`); return c; };
const clients = new Map(); for (const p of PEOPLE) clients.set(p[0], await signIn(p));
const now = await ok(clients.get("DEMO-001").rpc("period_info"), "Period");

for (let week = 8; week >= 0; week--) {
  const start = day(now.period_start, -7 * week);
  for (const [n, p] of PEOPLE.entries()) {
    if (p[0] === "DEMO-001" || (week === 2 && n === 5)) continue; // one missing timesheet on purpose
    const codes = [...TEAM[p[3]], "DEMO-P4"], work = WORK[p[3]], c = clients.get(p[0]);
    const entries = [];
    const days = week === 0 ? 1 : 5;
    for (let d = 0; d < days; d++) {
      const long = (n + week + d) % 4 === 0;
      entries.push({ work_date: day(start, d), project_id: project.get(codes[(d + week) % codes.length]), work_type_id: types.get(work[d % work.length]),
        description: ["Site walk and measurements", "Record updates", "Route review", "Photo review and upload", "Weekly wrap-up"][d], start_time: "08:00", end_time: long ? "18:00" : "16:30", break_minutes: 30, billable: codes[(d + week) % codes.length] !== "DEMO-P4" });
    }
    const id = await ok(c.rpc("save_timesheet", { p_date: start, p_entries: entries }), `Timesheet ${p[0]}`);
    if (week === 0) continue;
    await ok(c.rpc("submit_timesheet", { p_id: id }), "Submit");
    if (week === 1) continue;                       // left waiting for approval
    const reviewer = clients.get(p[5]);
    if (week === 2 && n === 7) await ok(reviewer.rpc("decide_timesheets", { p_ids: [id], p_decision: "rejected", p_comment: "Wednesday is on the wrong project. Please correct it." }), "Reject");
    else await ok(reviewer.rpc("decide_timesheets", { p_ids: [id], p_decision: "approved" }), "Approve");
  }
}
console.log(`\nDone. Password for every demo login: ${password}\n`);
for (const p of [PEOPLE[0], PEOPLE[1], PEOPLE[2], PEOPLE[4]]) console.log(`  ${p[6].padEnd(12)} ${mail(p)}`);
console.log("\nThese people are invented. Delete this database's data before using real employees.\n");
