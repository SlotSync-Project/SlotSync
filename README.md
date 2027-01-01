# SlotSync — Faculty Timetable, Substitute Allocation & Syllabus Monitoring System
> **Complete System Implemented: Modules 1 through 6**

A full-stack departmental operations portal built with **Node.js, Express.js, React, Bootstrap 5, and PostgreSQL** featuring three-tier Role-Based Access Control (**System Admin**, **HOD**, and **Faculty**), custom client & server validations, automated clash prevention, leave approval & substitute allotment with live assignment notifications, daily lecture & syllabus tracking, workload dashboards, and weekly/monthly audit reports.

---

## Roles & Permissions

- **Faculty:** timetable, leave applications, substitution duties, lecture logs and syllabus.
- **HOD:** approves or rejects leave, assigns substitutes, manages faculty accounts, timetable, syllabus and reports.
- **Admin:** manages all user accounts, timetable and reports. Does not decide leave.

New accounts get a temporary password that must be changed at first login.

---

## Modules Overview (M1–M6)

| Module | Title | Key Capabilities |
|---|---|---|
| **M1** | User Authentication & Role Management | JWT auth, bcrypt hashing, 3-role RBAC (`admin`, `hod`, `faculty`), accounts created by Admin/HOD, forced password change |
| **M2** | Batch Scheduling & Clash Prevention | Permanent batch classrooms, live availability preview, double-booking prevention, daily teaching hour caps |
| **M3** | Leave Approval & Substitute Recommendation | Faculty leave requests → HOD Accept/Reject → Substitute Recommendation Engine → Assignment Notifications |
| **M4** | Daily Lecture Logging & Syllabus Tracker | Pre-loaded unit-wise syllabus, batch-subject topic checklists, daily lecture logging (no future dates / duplicate slot guard) |
| **M5** | Faculty Dashboard & Workload Overview | Daily schedule & free period matrix, assigned substitution duties, unread assignment alerts, per-subject syllabus % |
| **M6** | Departmental Review & Audit Reports | Weekly & monthly reports with unit-wise coverage, faculty teaching hours, substitution tallies, Print & CSV Export |

---

## Custom Validations (Client & Server)

Implemented in [backend/src/utils/validators.js](file:///C:/Users/vaish/.gemini/antigravity/scratch/college-operations-platform/backend/src/utils/validators.js) and [frontend/src/utils/validators.js](file:///C:/Users/vaish/.gemini/antigravity/scratch/college-operations-platform/frontend/src/utils/validators.js):
- **Auth & Profile**: Institutional email format, password complexity (6+ chars with letters & numbers), employee/faculty ID (`3–30` alphanumeric/hyphen), phone (`10–13` digits).
- **Scheduling**: Unique batch code & permanently allocated classroom, subject code format, semester (`1–12`), daily cap (`1–12` hrs), strict clash & double-booking checks.
- **Leaves & Substitutions**: Date range validation (`end_date >= start_date`, max 31 days), reason length (`5–500` chars), no overlapping leaves, substitute clash & cap enforcement.
- **Lecture Logs & Syllabus**: Prevents logging future-dated lectures, prevents duplicate lecture log for the same `(faculty, batch, subject, date, period)`, remarks length (`<= 500` chars).

---

## Demo Accounts (Password: `Password@123`)

| Role | Name | Email | ID / Department |
|---|---|---|---|
| **Admin** | Vaishnavi (System Admin) | `admin@college.edu` | `SYS-ADM-001` (Administration) |
| **HOD** | Dr. Arvind Deshmukh | `hod@college.edu` | `CSE-CRD-001` (CSE) |
| **Faculty** | Prof. Ananya Sharma | `ananya.sharma@college.edu` | `CSE-FAC-001` (CSE) |
| **Faculty** | Dr. Vikramaditya Nair | `vikram.nair@college.edu` | `CSE-FAC-002` (CSE) |
| **Faculty** | Prof. Sneha Iyer | `sneha.iyer@college.edu` | `CSE-FAC-003` (CSE) |
| **Faculty** | Prof. Rohan Kulkarni | `rohan.kulkarni@college.edu` | `CSE-FAC-004` (CSE) |
| **Faculty** | Prof. Priya Chatterjee | `priya.chatterjee@college.edu` | `IT-FAC-001` (IT) |
| **Faculty** | Dr. Karthik Subramanian | `karthik.s@college.edu` | `IT-FAC-002` (IT) |

---

## Quick Start & Verification

### 1. Seed Database (Initializes M1–M6 Tables & Sample Data)
```cmd
cd C:\Users\vaish\.gemini\antigravity\scratch\college-operations-platform\backend
npm.cmd run db:seed
```

### 2. Run Backend & Frontend
```cmd
cd C:\Users\vaish\.gemini\antigravity\scratch\college-operations-platform\backend
npm.cmd run dev
```
```cmd
cd C:\Users\vaish\.gemini\antigravity\scratch\college-operations-platform\frontend
npm.cmd run dev
```
Open **`http://localhost:3000`**.

### 3. Run End-to-End API Verification (M1–M6)
```cmd
cd C:\Users\vaish\.gemini\antigravity\scratch\college-operations-platform\backend
npm.cmd run test
```
