const { pool, query } = require('../config/db');
const { DAYS_OF_WEEK, getDepartmentDailyCap } = require('../utils/schedulingHelpers');
const { validateBatchInput, validateSubjectInput } = require('../utils/validators');

async function getMetadata(req, res) {
  try {
    const [slotsRes, batchesRes, subjectsRes, facultyRes, settingsRes] = await Promise.all([
      query(`SELECT id, slot_number, label, to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time, duration_hours::float AS duration_hours FROM time_slots ORDER BY slot_number ASC`),
      query(`SELECT id, name, department, semester, classroom, student_count, academic_year, created_at FROM batches ORDER BY department ASC, semester ASC, name ASC`),
      query(`SELECT id, code, name, department, semester, domain, weekly_hours, created_at FROM subjects ORDER BY department ASC, code ASC`),
      query(`SELECT id, name, email, department, faculty_id, designation, subject_domains, is_active FROM users WHERE role = 'faculty' AND is_active = TRUE ORDER BY name ASC`),
      query(`SELECT id, department, max_daily_hours::float AS max_daily_hours, updated_at FROM department_settings ORDER BY department ASC`),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        daysOfWeek: DAYS_OF_WEEK,
        timeSlots: slotsRes.rows,
        batches: batchesRes.rows,
        subjects: subjectsRes.rows,
        faculty: facultyRes.rows,
        departmentSettings: settingsRes.rows,
      },
    });
  } catch (err) {
    console.error('Get Metadata Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load scheduling metadata',
      error: err.message,
    });
  }
}

async function createBatch(req, res) {
  try {
    const { name, department, semester, classroom, student_count, academic_year } = req.body;

    const validation = validateBatchInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors,
      });
    }
    const sem = parseInt(semester, 10);

    const dupCheck = await query(
      `SELECT name, classroom FROM batches WHERE LOWER(name) = LOWER($1) OR LOWER(classroom) = LOWER($2)`,
      [name.trim(), classroom.trim()]
    );

    if (dupCheck.rowCount > 0) {
      const existing = dupCheck.rows[0];
      const msg =
        existing.classroom.toLowerCase() === classroom.trim().toLowerCase()
          ? `Classroom "${classroom.trim()}" is already permanently allocated to batch "${existing.name}"`
          : `Batch "${name.trim()}" already exists`;
      return res.status(409).json({
        success: false,
        message: msg,
      });
    }

    const result = await query(
      `INSERT INTO batches (name, department, semester, classroom, student_count, academic_year)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        name.trim(),
        department.trim(),
        sem,
        classroom.trim(),
        parseInt(student_count || 60, 10),
        (academic_year || '2026-2027').trim(),
      ]
    );

