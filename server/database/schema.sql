
-- 1. Roles
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    role_name VARCHAR(20) UNIQUE NOT NULL
);

-- 2. Users
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role_id INTEGER NOT NULL REFERENCES roles(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Faculty
CREATE TABLE IF NOT EXISTS faculty (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    department VARCHAR(100) NOT NULL,
    max_periods_per_day INTEGER DEFAULT 4
);

-- 4. Courses
CREATE TABLE IF NOT EXISTS courses (
    id SERIAL PRIMARY KEY,
    course_name VARCHAR(100) UNIQUE NOT NULL
);

-- 5. Divisions
CREATE TABLE IF NOT EXISTS divisions (
    id SERIAL PRIMARY KEY,
    division_name VARCHAR(50) NOT NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
    UNIQUE (division_name, course_id)
);

-- 6. Subjects
CREATE TABLE IF NOT EXISTS subjects (
    id SERIAL PRIMARY KEY,
    subject_name VARCHAR(100) NOT NULL,
    course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
    weekly_periods INTEGER NOT NULL DEFAULT 3,
    is_lab BOOLEAN DEFAULT FALSE,
    UNIQUE (subject_name, course_id)
);

-- 7. Faculty subject expertise
CREATE TABLE IF NOT EXISTS faculty_subjects (
    id SERIAL PRIMARY KEY,
    faculty_id INTEGER REFERENCES faculty(id) ON DELETE CASCADE,
    subject_id INTEGER REFERENCES subjects(id) ON DELETE CASCADE,
    UNIQUE (faculty_id, subject_id)
);

-- 8. Rooms
CREATE TABLE IF NOT EXISTS rooms (
    id SERIAL PRIMARY KEY,
    room_name VARCHAR(50) UNIQUE NOT NULL,
    room_type VARCHAR(20) NOT NULL
        CHECK (room_type IN ('CLASSROOM', 'LAB')),
    capacity INTEGER NOT NULL DEFAULT 60
);

-- 9. Time slots
CREATE TABLE IF NOT EXISTS time_slots (
    id SERIAL PRIMARY KEY,
    day VARCHAR(15) NOT NULL,
    period_number INTEGER NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    UNIQUE (day, period_number),
    CHECK (end_time > start_time)
);

-- 10. Timetable entries
CREATE TABLE IF NOT EXISTS timetable_entries (
    id SERIAL PRIMARY KEY,
    division_id INTEGER NOT NULL
        REFERENCES divisions(id) ON DELETE CASCADE,
    subject_id INTEGER NOT NULL
        REFERENCES subjects(id),
    faculty_id INTEGER NOT NULL
        REFERENCES faculty(id),
    room_id INTEGER NOT NULL
        REFERENCES rooms(id),
    time_slot_id INTEGER NOT NULL
        REFERENCES time_slots(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT unique_division_slot
        UNIQUE (division_id, time_slot_id),

    CONSTRAINT unique_faculty_slot
        UNIQUE (faculty_id, time_slot_id),

    CONSTRAINT unique_room_slot
        UNIQUE (room_id, time_slot_id)
);
