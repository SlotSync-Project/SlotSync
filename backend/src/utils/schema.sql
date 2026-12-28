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
// draft
