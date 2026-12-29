-- Module 1: User Authentication & Role Management Schema
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(180) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (role IN ('admin', 'hod', 'faculty')),
    department VARCHAR(120) NOT NULL,
    faculty_id VARCHAR(60) UNIQUE,
    designation VARCHAR(100),
    subject_domains TEXT[] DEFAULT '{}',
    phone VARCHAR(25),
    is_active BOOLEAN DEFAULT TRUE,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Upgrade existing users table role constraint cleanly if migrating from M1
DO $$
BEGIN
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
    UPDATE users SET role = 'hod' WHERE role = 'coordinator';
    ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'hod', 'faculty'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department);
CREATE INDEX IF NOT EXISTS idx_users_faculty_id ON users(faculty_id);

-- Module 2: Batch Scheduling & Clash Prevention Schema
CREATE TABLE IF NOT EXISTS time_slots (
    id SERIAL PRIMARY KEY,
    slot_number INTEGER NOT NULL UNIQUE,
    label VARCHAR(60) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    duration_hours NUMERIC(4,2) NOT NULL DEFAULT 1.00
);

CREATE TABLE IF NOT EXISTS department_settings (
    id SERIAL PRIMARY KEY,
    department VARCHAR(120) NOT NULL UNIQUE,
    max_daily_hours NUMERIC(4,2) NOT NULL DEFAULT 4.00,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS batches (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    department VARCHAR(120) NOT NULL,
    semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 12),
    classroom VARCHAR(60) NOT NULL UNIQUE,
    student_count INTEGER DEFAULT 60,
    academic_year VARCHAR(30) DEFAULT '2026-2027',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subjects (
    id SERIAL PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    department VARCHAR(120) NOT NULL,
    semester INTEGER NOT NULL DEFAULT 1,
    domain VARCHAR(120) NOT NULL,
    weekly_hours INTEGER NOT NULL DEFAULT 4,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS schedules (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    faculty_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day_of_week VARCHAR(15) NOT NULL CHECK (day_of_week IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday')),
    time_slot_id INTEGER NOT NULL REFERENCES time_slots(id) ON DELETE RESTRICT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_batch_day_slot UNIQUE (batch_id, day_of_week, time_slot_id),
    CONSTRAINT uq_faculty_day_slot UNIQUE (faculty_id, day_of_week, time_slot_id)
);

CREATE INDEX IF NOT EXISTS idx_schedules_batch ON schedules(batch_id);
CREATE INDEX IF NOT EXISTS idx_schedules_faculty ON schedules(faculty_id);
CREATE INDEX IF NOT EXISTS idx_schedules_day_slot ON schedules(day_of_week, time_slot_id);

-- Module 3: Faculty Leave & Substitute Recommendation Schema
CREATE TABLE IF NOT EXISTS leave_requests (
    id SERIAL PRIMARY KEY,
    faculty_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    leave_type VARCHAR(20) NOT NULL CHECK (leave_type IN ('planned', 'emergency')),
    reason TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    review_notes TEXT,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_leave_dates CHECK (end_date >= start_date)
);

ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS review_notes TEXT;
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE;

DO $$
BEGIN
    ALTER TABLE leave_requests DROP CONSTRAINT IF EXISTS leave_requests_status_check;
    ALTER TABLE leave_requests ADD CONSTRAINT leave_requests_status_check
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'active'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_leaves_faculty ON leave_requests(faculty_id);
CREATE INDEX IF NOT EXISTS idx_leaves_dates ON leave_requests(start_date, end_date);

CREATE TABLE IF NOT EXISTS substitutions (
    id SERIAL PRIMARY KEY,
    leave_id INTEGER NOT NULL REFERENCES leave_requests(id) ON DELETE CASCADE,
    schedule_id INTEGER NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
    substitution_date DATE NOT NULL,
    original_faculty_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    substitute_faculty_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'unassigned',
    requested_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT,
    responded_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_schedule_sub_date UNIQUE (schedule_id, substitution_date)
);

DO $$
BEGIN
    ALTER TABLE substitutions DROP CONSTRAINT IF EXISTS substitutions_status_check;
    ALTER TABLE substitutions ADD CONSTRAINT substitutions_status_check
        CHECK (status IN ('unassigned', 'assigned', 'pending', 'accepted', 'declined'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_subs_leave ON substitutions(leave_id);
CREATE INDEX IF NOT EXISTS idx_subs_substitute ON substitutions(substitute_faculty_id, substitution_date);
CREATE INDEX IF NOT EXISTS idx_subs_original ON substitutions(original_faculty_id, substitution_date);

-- Notifications (Assignment & Leave Approval Messages)
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL DEFAULT 'info',
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);

-- Module 4: Daily Lecture Logging & Syllabus Tracker Schema
CREATE TABLE IF NOT EXISTS syllabus_topics (
    id SERIAL PRIMARY KEY,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    unit_number INTEGER NOT NULL,
    unit_title VARCHAR(180) NOT NULL,
    topic_title VARCHAR(220) NOT NULL,
    sequence_order INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_syllabus_subject ON syllabus_topics(subject_id, unit_number, sequence_order);

CREATE TABLE IF NOT EXISTS lecture_logs (
    id SERIAL PRIMARY KEY,
    faculty_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    schedule_id INTEGER REFERENCES schedules(id) ON DELETE SET NULL,
    substitution_id INTEGER REFERENCES substitutions(id) ON DELETE SET NULL,
    lecture_date DATE NOT NULL,
    time_slot_id INTEGER REFERENCES time_slots(id) ON DELETE SET NULL,
    is_substitution BOOLEAN DEFAULT FALSE,
    remarks TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lecture_logs_faculty ON lecture_logs(faculty_id, lecture_date DESC);
CREATE INDEX IF NOT EXISTS idx_lecture_logs_batch_sub ON lecture_logs(batch_id, subject_id);

CREATE TABLE IF NOT EXISTS topic_completions (
    id SERIAL PRIMARY KEY,
    batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    syllabus_topic_id INTEGER NOT NULL REFERENCES syllabus_topics(id) ON DELETE CASCADE,
    lecture_log_id INTEGER REFERENCES lecture_logs(id) ON DELETE SET NULL,
    completed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    completed_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_batch_syllabus_topic UNIQUE (batch_id, syllabus_topic_id)
);

CREATE INDEX IF NOT EXISTS idx_topic_completions_batch ON topic_completions(batch_id);
