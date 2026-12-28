<!-- The original brief, kept unedited. -->

Act as a senior full-stack software engineer, product designer, database architect and QA engineer.

Build a functional, production-oriented employee timesheet management web application for my company, UrbanLink Networks.

# 1. Product name and branding

Application name: UrbanLink Workforce Portal

Company website: https://urbanlinknetworks.com/

Analyze the reference website's branding, color palette, typography, logo and corporate visual identity. Create an original enterprise dashboard consistent with that branding.

Design requirements:

- Professional enterprise SaaS interface.
- Collapsible sidebar navigation.
- Clean dashboards and interactive tables.
- Responsive desktop, tablet and mobile layouts.
- Consistent colors, buttons, icons and typography.
- Use the company logo if available and authorized.
- Avoid unnecessary animations and decorative content.

# 2. Initial company setup wizard

When an administrator opens the application for the first time, provide a guided setup process.

**Step 1: Company information**
- Company name and logo
- Office locations
- Company time zone
- Working days
- Standard working hours

**Step 2: Departments**
Allow the administrator to create, edit or delete departments.

Provide editable default options:
- Telecom Engineering
- Field Operations
- GIS & Geospatial
- Data & Technology
- Quality Control
- Project Management
- Human Resources
- Administration

**Step 3: Employee data upload**
- Upload Excel (.xlsx) or CSV files.
- Download a sample employee upload template.
- Drag-and-drop file upload.
- Automatically detect column headers.
- Allow column mapping.
- Preview employee records before importing.
- Detect duplicate employee IDs and email addresses.
- Highlight missing or invalid information.
- Allow corrections before confirmation.
- Support adding employees individually.

Employee fields:
- Employee ID
- First name
- Last name
- Work email
- Department
- Designation
- Reporting manager
- Employment type
- Joining date
- Work location
- Employment status

**Step 4: Project setup**
- Create projects manually or upload projects in bulk.
- Project ID
- Project name
- Client name
- Project manager
- Assigned employees
- Project location
- Start and end dates
- Project status

**Step 5: Timesheet configuration**
- Weekly, biweekly or monthly submission.
- Configurable workweek start day.
- Standard working hours.
- Overtime tracking.
- Billable and non-billable hours.
- Holiday calendar.
- Submission deadlines.
- Approval hierarchy.

**Step 6: Review and launch**
Show a summary of all settings and imported data. Allow the administrator to review and modify everything before completing setup.

# 3. User roles and authentication

Implement secure authentication and role-based access control.

**Super Admin**
- Complete application access.
- Manage employees, projects and settings.
- Manage permissions.
- View all timesheets and reports.

**HR / Admin**
- Manage employee information.
- Track timesheet submissions.
- Export approved timesheets and attendance reports.

**Manager**
- View assigned employees.
- Approve or reject timesheets.
- Request corrections.
- Monitor project working hours.

**Employee**
- View personal dashboard.
- Submit and edit permitted timesheets.
- View assigned projects.
- Track approval status.
- Download personal timesheet history.

Employees must not have access to other employees' private information unless specifically authorized.

# 4. Admin dashboard

Display real-time information from the database:

- Total employees
- Active employees
- Total working hours
- Overtime hours
- Submitted timesheets
- Pending approvals
- Approved timesheets
- Rejected timesheets
- Missing submissions
- Department-wise working hours
- Project-wise working hours
- Weekly and monthly trends

Include filters for employee, department, project and date range.

All summary cards should open the corresponding detailed records when clicked.

# 5. Timesheet management

Build a user-friendly weekly timesheet interface.

Each entry should contain:
- Date
- Project
- Work type
- Task description
- Start time and end time, or manual hours
- Break duration
- Regular hours
- Overtime hours
- Billable status
- Employee comments

Include customizable work categories such as:
- HUB fielding
- Pole fielding
- JPA fielding
- Buried fiber fielding
- GIS mapping
- Photo documentation
- Data processing
- Data analysis
- Quality control
- Engineering support
- Dashboard development
- Meetings
- Training
- Travel
- Administrative work

Employees should be able to:
- Add multiple projects per day.
- Save drafts.
- Copy entries from a previous week.
- Automatically calculate total hours.
- Submit an entire weekly timesheet.
- View historical timesheets.
- Correct rejected timesheets.
- Download timesheets as PDF.

Add validation for negative hours, overlapping time entries, duplicate records and missing required fields.

# 6. Manager approval workflow

Implement the following workflow:

Draft → Submitted → Under Review → Approved or Rejected → Exported

Managers should be able to:
- Review individual employee timesheets.
- Approve individual or multiple timesheets.
- Reject timesheets with required comments.
- Request corrections.
- View previous submissions.

Approved timesheets should be locked against unauthorized editing. Authorized corrections must be recorded in an audit log.

# 7. Employee management

Create a searchable employee directory with:
- Employee profiles
- Department information
- Reporting manager
- Assigned projects
- Timesheet history
- Working hour summaries
- Employment status

Provide:
- Add Employee
- Edit Employee
- Bulk Upload
- Bulk Update
- Export Employees
- Deactivate Employee

Historical records must remain available when employees are deactivated.

# 8. Reports and exports

Generate:
- Weekly employee timesheet reports.
- Monthly employee timesheet reports.
- Department-wise reports.
- Project-wise working hour reports.
- Overtime reports.
- Billable and non-billable hour reports.
- Missing timesheet reports.
- Approved hours reports for payroll processing.

Support Excel, CSV and PDF exports.

Include selectable date ranges, search, sorting and filters.

# 9. Notifications

Implement configurable notifications for:
- Upcoming submission deadlines.
- Missing timesheets.
- Manager approval requests.
- Approved or rejected timesheets.
- Correction requests.

Provide in-app notifications and optional email notifications.

# 10. Technology stack

Use a maintainable, cost-effective stack suitable for a startup:

- Frontend: Next.js, TypeScript and Tailwind CSS
- UI components: shadcn/ui
- Database: PostgreSQL
- Authentication and database services: Supabase
- Charts: Recharts
- Excel and CSV handling: appropriate maintained libraries
- Automated testing: Playwright and unit tests

Keep the architecture modular so that the application can later migrate to AWS if required.

# 11. Database design

Create a properly structured relational database with:
- Users
- Employees
- Departments
- Roles
- Permissions
- Projects
- Project assignments
- Timesheets
- Timesheet entries
- Approvals
- Holidays
- Notifications
- Company settings
- Audit logs

Implement database migrations, foreign keys, indexes, appropriate constraints and row-level security.

Never expose database credentials or privileged API keys in frontend code.

# 12. Development execution plan

Build the application in the following sequence:

Phase 1: Project initialization and branding.

Phase 2: Database, authentication and role-based access.

Phase 3: Company setup wizard and employee bulk upload.

Phase 4: Employee and project management.

Phase 5: Timesheet entry and submission.

Phase 6: Manager approval workflow.

Phase 7: Dashboards and reports.

Phase 8: Notifications and audit logging.

Phase 9: Security testing, functional testing and deployment.

Before coding, show me the proposed application architecture, database schema, page structure and development plan.

Then implement each phase in order. At the end of each phase, show me what was completed, how I can test it and any decisions I need to make.

# 13. Final delivery requirements

- Build a working application, not just a visual prototype.
- Connect all forms, buttons, filters and dashboards to functional logic.
- Use persistent database storage instead of browser-only storage.
- Provide synthetic employee and project data for testing.
- Do not require real employee information during development.
- Provide a downloadable employee import template.
- Include loading states, validation and meaningful error messages.
- Provide a complete README and environment variable template.
- Include local installation and deployment instructions.
- Test the entire employee submission and manager approval workflow.
- Clearly identify anything that is mocked or not production-ready.

Do not add unnecessary features, microservices or AI integrations.

Start with Phase 1 and guide me through the development process step by step.

# Development and deployment requirements

- Use Claude Code as the primary development environment.
- Use GitHub for source code management and version control.
- Use Supabase for PostgreSQL, authentication, file storage and row-level security.
- Use Vercel for hosting and deployment.
- Maintain separate development and production environments.
- Guide me step by step through account setup, configuration and integration.
- Use synthetic employee data during development.
- Explain each implementation step before proceeding.
- Prioritize a functional MVP before implementing advanced features.
- Keep infrastructure costs and development complexity minimal.
- Do not deploy to production without my approval.
