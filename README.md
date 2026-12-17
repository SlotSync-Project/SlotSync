# SlotSync -- Smart Academic Scheduling System

**Academic Project \| Master of Computer Applications (MCA)**\
**Institution:** MES's Institute of Management & Career Courses (IMCC),
Pune\
**Project Team:** Vaishnavi Chandan and project teammate(s)

------------------------------------------------------------------------

## 1. Project Overview

SlotSync is a web-based academic scheduling and departmental management
system intended to support the preparation, maintenance, and monitoring
of college timetables.

The system is designed around three user roles---Admin, Head of
Department (HOD), and Faculty. It aims to bring key scheduling
information, including faculty availability, courses, divisions,
subjects, classrooms, and time slots, into a centralized application.

The project focuses on reducing manual scheduling effort and preventing
common timetable conflicts, such as assigning the same faculty member,
division, or classroom to more than one class during the same time slot.

> **Development status:** SlotSync is being developed module by module.
> The repository contains the current implementation; features described
> as planned or under development are part of the intended scope and
> should not be assumed to be fully operational.

## 2. Problem Statement

In many academic departments, timetable preparation and updates involve
maintaining information across spreadsheets, documents, or manual
records. This can make it difficult to:

-   Avoid faculty double-booking.
-   Prevent a classroom or laboratory from being assigned to multiple
    divisions at the same time.
-   Maintain consistent information about courses, divisions, subjects,
    faculty, and rooms.
-   Make timetable changes when faculty availability changes.
-   Monitor faculty teaching workload and syllabus completion.
-   Coordinate timetable-related information between the HOD and faculty
    members.

SlotSync is proposed as a centralized system to organize this
information and support more reliable academic scheduling.

## 3. Project Objectives

The objectives of SlotSync are to:

1.  Provide secure login and role-based access for Admin, HOD, and
    Faculty.
2.  Maintain academic master data such as faculty, courses, divisions,
    subjects, rooms, and time slots.
3.  Support timetable creation, storage, viewing, and updates.
4.  Prevent faculty, division, and room scheduling conflicts.
5.  Provide a workflow for faculty leave and substitute allocation.
6.  Help monitor subject-wise syllabus progress.
7.  Provide faculty workload information and departmental reports.
8.  Improve communication about timetable changes and academic
    announcements.

## 4. Scope and Functional Modules

The project is organized into six functional modules.

  -----------------------------------------------------------------------
  Module                              Scope
  ----------------------------------- -----------------------------------
  **1. Authentication and Role        User login, password hashing,
  Management**                        JWT-based authentication, and
                                      role-based authorization for Admin,
                                      HOD, and Faculty.

  **2. Academic Data and Timetable    Management of faculty, courses,
  Scheduling**                        divisions, subjects, rooms, time
                                      slots, and timetable entries;
                                      timetable generation and clash
                                      prevention.

  **3. Faculty Leave and              Faculty leave requests, HOD
  Substitution**                      approval or rejection, and
                                      substitute faculty allocation.

  **4. Syllabus Progress Tracking**   Faculty updates on completed topics
                                      and HOD monitoring of subject-wise
                                      progress.

  **5. Faculty Workload and Reports** Teaching-period summaries, workload
                                      monitoring, and weekly or monthly
                                      departmental reports.

  **6. Notifications and              Timetable change notifications,
  Administration**                    announcements, academic calendar
                                      information, and administrative
                                      functions.
  -----------------------------------------------------------------------

**Implementation note:** The table describes the approved project scope.
The completion status of each feature must be judged from the current
source code and tests. A module appearing in the project plan or backend
startup message does not, by itself, mean every feature in that module
is complete.

## 5. User Roles and Responsibilities

### Admin

-   Oversees the application.
-   Manages user accounts and role assignments.
-   Performs system-level administrative tasks.

### Head of Department (HOD)

-   Maintains departmental academic information.
-   Manages faculty and scheduling resources.
-   Creates, reviews, and manages departmental timetables.
-   Handles faculty leave and substitution workflows as those features
    are implemented.
-   Reviews workload and syllabus progress information as those features
    are implemented.

### Faculty

-   Views their assigned timetable.
-   Uses faculty-facing academic functions made available by the system.
-   Submits leave requests and updates syllabus progress when the
    corresponding workflows are available.

## 6. Technology Stack

The project uses the following technologies in its current development
setup. Refer to the dependency files in the repository for the exact
installed versions.

  Layer                     Technology
  ------------------------- -----------------------------
  Frontend                  React, Vite, Bootstrap, CSS
  Backend                   Node.js, Express.js
  Database                  PostgreSQL
  Authentication            JSON Web Token (JWT)
  Password hashing          bcrypt
  HTTP requests             Axios
  API testing               Postman
  Version control           Git and GitHub
  Development environment   Visual Studio Code

## 7. System Architecture

SlotSync follows a client--server architecture:

1.  The **frontend** provides the user interface for the different
    roles.
2.  The **backend API** receives requests, validates input, applies
    authentication and authorization rules, and executes application
    logic.
3.  The **PostgreSQL database** stores user, academic, resource, and
    timetable information.
4.  The frontend communicates with the backend through HTTP API
    requests.

The backend is organized into source modules such as routes,
controllers, middleware, configuration, and services. Refer to the
current repository structure for the exact file locations.

## 8. Database Design

The core scheduling database includes the following entities:

  -----------------------------------------------------------------------
  Entity                              Purpose
  ----------------------------------- -----------------------------------
  `roles`                             Stores available application roles.

  `users`                             Stores user account details and the
                                      associated role.

  `faculty`                           Stores faculty-specific information
                                      linked to a user account.

  `courses`                           Stores course information.

  `divisions`                         Stores divisions associated with
                                      courses.

  `subjects`                          Stores subjects associated with
                                      courses.

  `faculty_subjects`                  Maps faculty members to the
                                      subjects they can teach.

  `rooms`                             Stores classroom and laboratory
                                      information.

  `time_slots`                        Stores days, period numbers, and
                                      start/end times.

  `timetable_entries`                 Connects divisions, subjects,
                                      faculty, rooms, and time slots.
  -----------------------------------------------------------------------

### Key relationships

-   One role can be associated with multiple users.
-   A user can have zero or one faculty profile.
-   One course can contain multiple divisions and subjects.
-   Faculty members and subjects have a many-to-many relationship
    through `faculty_subjects`.
-   Each timetable entry references one division, one subject, one
    faculty member, one room, and one time slot.

### Timetable clash prevention

The database design uses unique constraints on timetable entries to
prevent the following conflicts:

``` sql
UNIQUE (division_id, time_slot_id)
UNIQUE (faculty_id, time_slot_id)
UNIQUE (room_id, time_slot_id)
```

These constraints ensure that: - A division cannot have two timetable
entries in the same time slot. - A faculty member cannot be assigned to
two timetable entries in the same time slot. - A room cannot be
allocated to two timetable entries in the same time slot.

Other primary-key, foreign-key, unique, and check constraints help
maintain data integrity.

## 9. Authentication and Data Security

The authentication design includes:

-   Password hashing using bcrypt before storage.
-   Password verification using bcrypt comparison.
-   JWT-based authentication for protected API requests.
-   Role-based middleware to restrict access to authorized roles.
-   Environment variables for database credentials and the JWT secret.

The database column `users.password` is defined to store the password
hash, not the user's plain-text password. The `VARCHAR(255)` size is the
storage capacity for that value; it does not define the permitted length
of a raw password.

Any password-length or complexity policy should be documented as
implemented only after the corresponding backend validation has been
added and tested.

The `.env` file contains local secrets and must not be committed to
GitHub.

## 10. Repository Setup and Execution

### Prerequisites

Install the following before running the project:

-   Node.js and npm
-   PostgreSQL
-   Git
-   Visual Studio Code (recommended)

### 10.1 Clone the repository

``` bash
git clone <REPOSITORY_URL>
cd <REPOSITORY_FOLDER>
```

Replace the placeholders with the actual GitHub repository URL and
folder name.

### 10.2 Configure the backend

Open a terminal in the backend directory:

``` powershell
cd backend
npm.cmd install
```

Create a `.env` file in the backend directory. Use the variable names
expected by the backend configuration. For example:

``` env
DB_USER=postgres
DB_HOST=localhost
DB_NAME=college_ops
DB_PASSWORD=your_postgresql_password
DB_PORT=5432
JWT_SECRET=replace_with_a_long_random_secret
```

Use the database name and credentials configured for your local
PostgreSQL installation. Never commit real credentials.

### 10.3 Initialize the database

Create the PostgreSQL database specified in `.env`.

If the repository contains database setup scripts, execute the relevant
schema and seed scripts against that database. Check the current backend
documentation and SQL files for the correct order and paths. Avoid
repeatedly running non-idempotent table-creation scripts.

### 10.4 Start the backend

From the backend directory, run:

``` powershell
npm.cmd run dev
```

The current development setup uses `nodemon` with `src/server.js` and is
configured for port `5000`. Confirm the actual command and port in the
current `package.json` and environment configuration if they have
changed.

### 10.5 Start the frontend

If the repository contains a separate frontend application, open a
second terminal, navigate to its directory, install its dependencies,
and run its development script. For a Vite frontend, the commands are
typically:

``` powershell
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Vite in the terminal.

## 11. API Testing

Postman can be used to test the backend endpoints.

The authentication login endpoint in the current project design is:

``` text
POST http://localhost:5000/api/auth/login
```

Example JSON request:

``` json
{
  "email": "test_user_email",
  "password": "test_user_password"
}
```

Set the request header to:

``` text
Content-Type: application/json
```

Use only local test accounts configured in your own database. Do not
publish passwords, access tokens, or secret environment values.

For the latest list of endpoints, refer to the backend route files.
Development and test endpoints may be changed or removed as the project
evolves.

## 12. Testing and Validation

The project should be validated at multiple levels:

-   **Authentication testing:** valid login, invalid credentials,
    missing fields, and token verification.
-   **Authorization testing:** permitted role access and rejection of
    unauthorized roles.
-   **Database testing:** primary keys, foreign keys, unique
    constraints, and check constraints.
-   **Scheduling testing:** division, faculty, and room conflict
    scenarios.
-   **Workflow testing:** leave, substitution, syllabus progress, and
    reporting when those modules are implemented.

Only features that have been executed and verified should be reported as
completed.

## 13. Limitations and Future Enhancements

The intended future enhancements include:

-   Constraint-aware automatic timetable generation.
-   Faculty leave approval and substitute allocation.
-   Syllabus progress dashboards.
-   Faculty workload analysis and reports.
-   Notifications for timetable changes and announcements.
-   Additional validation, audit information, and administrative
    controls.

These items should be updated as implementation progresses.

## 14. Academic Project Information

**Project Title:** SlotSync -- Smart Academic Scheduling System\
**Programme:** Master of Computer Applications (MCA)\
**Institution:** MES's Institute of Management & Career Courses (IMCC),
Pune\
**Project Team:** Vaishnavi Chandan and project teammate(s)

------------------------------------------------------------------------

SlotSync is an academic software project focused on applying database
design, web application development, authentication, and scheduling
concepts to a practical college-management problem.
