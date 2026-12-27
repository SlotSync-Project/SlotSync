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

    return res.status(201).json({
      success: true,
      message: `Batch "${result.rows[0].name}" mapped to permanent classroom "${result.rows[0].classroom}"`,
      data: result.rows[0],
    });
  } catch (err) {
    console.error('Create Batch Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to create batch',
      error: err.message,
    });
  }
}

async function deleteBatch(req, res) {
  try {
    const { id } = req.params;
    const result = await query(`DELETE FROM batches WHERE id = $1 RETURNING id, name`, [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }
    return res.status(200).json({
      success: true,
      message: `Batch "${result.rows[0].name}" and its schedule entries deleted`,
    });
  } catch (err) {
    console.error('Delete Batch Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete batch',
      error: err.message,
    });
  }
}

async function createSubject(req, res) {
  try {
    const { code, name, department, semester, domain, weekly_hours } = req.body;
    const validation = validateSubjectInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors,
      });
    }

    const dupCheck = await query(`SELECT id FROM subjects WHERE LOWER(code) = LOWER($1)`, [code.trim()]);
    if (dupCheck.rowCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Subject code "${code.trim()}" already exists`,
      });
    }

    const result = await query(
      `INSERT INTO subjects (code, name, department, semester, domain, weekly_hours)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        code.trim().toUpperCase(),
        name.trim(),
        department.trim(),
        parseInt(semester || 1, 10),
        domain.trim(),
        parseInt(weekly_hours || 4, 10),
      ]
    );

    return res.status(201).json({
      success: true,
      message: `Subject "${result.rows[0].code} - ${result.rows[0].name}" created`,
      data: result.rows[0],
    });
  } catch (err) {
    console.error('Create Subject Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to create subject',
      error: err.message,
    });
  }
}

async function deleteSubject(req, res) {
  try {
    const { id } = req.params;
    const result = await query(`DELETE FROM subjects WHERE id = $1 RETURNING id, code, name`, [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Subject not found' });
    }
    return res.status(200).json({
      success: true,
      message: `Subject "${result.rows[0].code}" deleted`,
    });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete subject because it is currently assigned in the active timetable',
      });
    }
    console.error('Delete Subject Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete subject',
      error: err.message,
    });
  }
}

async function updateDailyCap(req, res) {
  try {
    const { department, max_daily_hours } = req.body;
    const dept = (department || 'DEFAULT').trim();
    const hours = parseFloat(max_daily_hours);

    if (Number.isNaN(hours) || hours < 1 || hours > 12) {
      return res.status(400).json({
        success: false,
        message: 'Daily teaching hours cap must be between 1 and 12 hours',
      });
    }

    const result = await query(
      `INSERT INTO department_settings (department, max_daily_hours, updated_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)
       ON CONFLICT (department)
       DO UPDATE SET max_daily_hours = EXCLUDED.max_daily_hours, updated_at = CURRENT_TIMESTAMP
       RETURNING id, department, max_daily_hours::float AS max_daily_hours, updated_at`,
      [dept, hours]
    );

    return res.status(200).json({
      success: true,
      message: `Daily teaching limit for "${dept}" set to ${hours} hrs/day`,
      data: result.rows[0],
    });
  } catch (err) {
    console.error('Update Daily Cap Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update daily teaching hours cap',
      error: err.message,
    });
  }
}

async function getSchedules(req, res) {
  try {
    const { batch_id, faculty_id, day_of_week, department } = req.query;

    const conditions = [];
    const values = [];
    let idx = 1;

    if (batch_id) {
      conditions.push(`sc.batch_id = $${idx++}`);
      values.push(parseInt(batch_id, 10));
    }
    if (faculty_id) {
      conditions.push(`sc.faculty_id = $${idx++}`);
      values.push(parseInt(faculty_id, 10));
    }
    if (day_of_week) {
      conditions.push(`sc.day_of_week = $${idx++}`);
      values.push(day_of_week.trim());
    }
    if (department && department !== 'all') {
      conditions.push(`b.department = $${idx++}`);
      values.push(department.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await query(
      `SELECT 
         sc.id,
         sc.batch_id,
         b.name AS batch_name,
         b.classroom,
         b.department AS batch_department,
         b.semester,
         sc.subject_id,
         sub.code AS subject_code,
         sub.name AS subject_name,
         sub.domain AS subject_domain,
         sc.faculty_id,
         u.name AS faculty_name,
         u.faculty_id AS faculty_code,
         u.department AS faculty_department,
         u.subject_domains AS faculty_domains,
         sc.day_of_week,
         sc.time_slot_id,
         ts.slot_number,
         ts.label AS slot_label,
         to_char(ts.start_time, 'HH24:MI') AS start_time,
         to_char(ts.end_time, 'HH24:MI') AS end_time,
         ts.duration_hours::float AS duration_hours,
         sc.created_at
       FROM schedules sc
       JOIN batches b ON sc.batch_id = b.id
       JOIN subjects sub ON sc.subject_id = sub.id
       JOIN users u ON sc.faculty_id = u.id
       JOIN time_slots ts ON sc.time_slot_id = ts.id
       ${whereClause}
       ORDER BY 
         CASE sc.day_of_week
           WHEN 'Monday' THEN 1
           WHEN 'Tuesday' THEN 2
           WHEN 'Wednesday' THEN 3
           WHEN 'Thursday' THEN 4
           WHEN 'Friday' THEN 5
           WHEN 'Saturday' THEN 6
         END,
         ts.slot_number ASC,
         b.name ASC`,
      values
    );

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (err) {
    console.error('Get Schedules Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve schedules',
      error: err.message,
    });
  }
}

async function checkFacultyAvailability(req, res) {
  try {
    const { day_of_week, time_slot_id } = req.query;

    if (!day_of_week || !time_slot_id || !DAYS_OF_WEEK.includes(day_of_week)) {
      return res.status(400).json({
        success: false,
        message: 'Valid day_of_week and time_slot_id are required',
      });
    }

    const slotRes = await query(
      `SELECT id, slot_number, label, duration_hours::float AS duration_hours FROM time_slots WHERE id = $1`,
      [time_slot_id]
    );
    if (slotRes.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Time slot not found' });
    }
    const slot = slotRes.rows[0];

    const [facultyRes, busyRes, dailyLoadRes, settingsRes] = await Promise.all([
      query(
        `SELECT id, name, department, faculty_id AS faculty_code, subject_domains
         FROM users WHERE role = 'faculty' AND is_active = TRUE ORDER BY name ASC`
      ),
      query(
        `SELECT sc.faculty_id, b.name AS batch_name, b.classroom, sub.name AS subject_name
         FROM schedules sc
         JOIN batches b ON sc.batch_id = b.id
         JOIN subjects sub ON sc.subject_id = sub.id
         WHERE sc.day_of_week = $1 AND sc.time_slot_id = $2`,
        [day_of_week, time_slot_id]
      ),
      query(
        `SELECT sc.faculty_id, COALESCE(SUM(ts.duration_hours), 0)::float AS total_hours
         FROM schedules sc
         JOIN time_slots ts ON sc.time_slot_id = ts.id
         WHERE sc.day_of_week = $1
         GROUP BY sc.faculty_id`,
        [day_of_week]
      ),
      query(`SELECT department, max_daily_hours::float AS max_daily_hours FROM department_settings`),
    ]);

    const busyMap = new Map(busyRes.rows.map((r) => [r.faculty_id, r]));
    const loadMap = new Map(dailyLoadRes.rows.map((r) => [r.faculty_id, r.total_hours]));
    const capMap = new Map(settingsRes.rows.map((r) => [r.department, r.max_daily_hours]));
    const defaultCap = capMap.get('DEFAULT') ?? 4.0;

    const availability = facultyRes.rows.map((fac) => {
      const conflict = busyMap.get(fac.id);
      const currentHours = loadMap.get(fac.id) || 0;
      const maxHours = capMap.get(fac.department) ?? defaultCap;
      const willExceedCap = currentHours + slot.duration_hours > maxHours;

      let statusReason = 'Available';
      if (conflict) {
        statusReason = `Busy in ${conflict.batch_name} (${conflict.classroom})`;
      } else if (willExceedCap) {
        statusReason = `Daily cap reached (${currentHours}/${maxHours} hrs)`;
      }

      return {
        ...fac,
        isBusyInSlot: Boolean(conflict),
        conflictDetail: conflict || null,
        currentDailyHours: currentHours,
        maxDailyHours: maxHours,
        willExceedCap,
        available: !conflict && !willExceedCap,
        statusReason,
      };
    });

    return res.status(200).json({
      success: true,
      data: availability,
    });
  } catch (err) {
    console.error('Check Availability Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to check faculty availability',
      error: err.message,
    });
  }
}

async function createSchedule(req, res) {
  const client = await pool.connect();
  try {
    const { batch_id, subject_id, faculty_id, day_of_week, time_slot_id } = req.body;

    if (!batch_id || !subject_id || !faculty_id || !day_of_week || !time_slot_id) {
      return res.status(400).json({
        success: false,
        message: 'Batch, subject, faculty, day of week, and time slot are all required',
      });
    }

    if (!DAYS_OF_WEEK.includes(day_of_week)) {
      return res.status(400).json({
        success: false,
        message: `Day of week must be one of: ${DAYS_OF_WEEK.join(', ')}`,
      });
    }

    await client.query('BEGIN');

    // Verify entities exist
    const [batchRes, subjectRes, facultyRes, slotRes] = await Promise.all([
      client.query(`SELECT id, name, classroom, department FROM batches WHERE id = $1`, [batch_id]),
      client.query(`SELECT id, code, name, domain FROM subjects WHERE id = $1`, [subject_id]),
      client.query(`SELECT id, name, role, department, is_active FROM users WHERE id = $1`, [faculty_id]),
      client.query(`SELECT id, label, to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time, duration_hours::float AS duration_hours FROM time_slots WHERE id = $1`, [time_slot_id]),
    ]);

    if (batchRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }
    if (subjectRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Subject not found' });
    }
    if (facultyRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Faculty member not found' });
    }
    if (slotRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Time slot not found' });
    }

    const batch = batchRes.rows[0];
    const faculty = facultyRes.rows[0];
    const slot = slotRes.rows[0];

    if (!faculty.is_active || faculty.role !== 'faculty') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Only active faculty members can be assigned to teaching slots',
      });
    }

    // Rule 1: Batch / Permanent Classroom Clash Check
    const batchClash = await client.query(
      `SELECT sc.id, sub.name AS subject_name, u.name AS faculty_name
       FROM schedules sc
       JOIN subjects sub ON sc.subject_id = sub.id
       JOIN users u ON sc.faculty_id = u.id
       WHERE sc.batch_id = $1 AND sc.day_of_week = $2 AND sc.time_slot_id = $3`,
      [batch_id, day_of_week, time_slot_id]
    );

    if (batchClash.rowCount > 0) {
      await client.query('ROLLBACK');
      const existing = batchClash.rows[0];
      return res.status(409).json({
        success: false,
        clashType: 'BATCH_CLASH',
        message: `Batch & classroom clash: ${batch.name} (${batch.classroom}) already has "${existing.subject_name}" with ${existing.faculty_name} during ${slot.label} on ${day_of_week}.`,
      });
    }

    // Rule 2: Faculty Double-Booking Prevention
    const facultyClash = await client.query(
      `SELECT sc.id, b.name AS batch_name, b.classroom, sub.name AS subject_name
       FROM schedules sc
       JOIN batches b ON sc.batch_id = b.id
       JOIN subjects sub ON sc.subject_id = sub.id
       WHERE sc.faculty_id = $1 AND sc.day_of_week = $2 AND sc.time_slot_id = $3`,
      [faculty_id, day_of_week, time_slot_id]
    );

    if (facultyClash.rowCount > 0) {
      await client.query('ROLLBACK');
      const existing = facultyClash.rows[0];
      return res.status(409).json({
        success: false,
        clashType: 'FACULTY_DOUBLE_BOOKING',
        message: `Double-booking prevented: ${faculty.name} is already teaching "${existing.subject_name}" for batch ${existing.batch_name} (${existing.classroom}) during ${slot.label} (${slot.start_time}-${slot.end_time}) on ${day_of_week}.`,
      });
    }

    const dutyClash = await client.query(
      `SELECT to_char(s.substitution_date, 'YYYY-MM-DD') AS d
       FROM substitutions s JOIN schedules sc ON sc.id = s.schedule_id
       WHERE s.substitute_faculty_id = $1 AND sc.day_of_week = $2 AND sc.time_slot_id = $3
         AND s.substitution_date >= CURRENT_DATE AND s.status IN ('assigned', 'pending', 'accepted')
       ORDER BY s.substitution_date LIMIT 1`,
      [faculty_id, day_of_week, time_slot_id]
    );
    if (dutyClash.rowCount > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        clashType: 'SUBSTITUTION_CLASH',
        message: `${faculty.name} has a substitute duty in this period on ${dutyClash.rows[0].d}.`,
      });
    }

    // Rule 3: Daily Teaching Hours Cap Enforcement
    const loadRes = await client.query(
      `SELECT COALESCE(SUM(ts.duration_hours), 0)::float AS current_hours
       FROM schedules sc
       JOIN time_slots ts ON sc.time_slot_id = ts.id
       WHERE sc.faculty_id = $1 AND sc.day_of_week = $2`,
      [faculty_id, day_of_week]
    );
    const currentHours = loadRes.rows[0].current_hours;
    const maxDailyHours = await getDepartmentDailyCap(
      faculty.department,
      (sql, params) => client.query(sql, params)
    );

    if (currentHours + slot.duration_hours > maxDailyHours) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        clashType: 'DAILY_HOUR_CAP',
        message: `Daily teaching limit exceeded: ${faculty.name} already has ${currentHours} hrs scheduled on ${day_of_week} (Department cap: ${maxDailyHours} hrs/day).`,
      });
    }

    // Insert validated clash-free schedule entry
    const insertRes = await client.query(
      `INSERT INTO schedules (batch_id, subject_id, faculty_id, day_of_week, time_slot_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [batch_id, subject_id, faculty_id, day_of_week, time_slot_id, req.user.id]
    );

    await client.query('COMMIT');

    const fullRow = await query(
      `SELECT 
         sc.id, sc.batch_id, b.name AS batch_name, b.classroom, b.department AS batch_department, b.semester,
         sc.subject_id, sub.code AS subject_code, sub.name AS subject_name, sub.domain AS subject_domain,
         sc.faculty_id, u.name AS faculty_name, u.faculty_id AS faculty_code,
         sc.day_of_week, sc.time_slot_id, ts.slot_number, ts.label AS slot_label,
         to_char(ts.start_time, 'HH24:MI') AS start_time,
         to_char(ts.end_time, 'HH24:MI') AS end_time,
         ts.duration_hours::float AS duration_hours
       FROM schedules sc
       JOIN batches b ON sc.batch_id = b.id
       JOIN subjects sub ON sc.subject_id = sub.id
       JOIN users u ON sc.faculty_id = u.id
       JOIN time_slots ts ON sc.time_slot_id = ts.id
       WHERE sc.id = $1`,
      [insertRes.rows[0].id]
    );

    return res.status(201).json({
      success: true,
      message: `Lecture scheduled for ${batch.name} (${batch.classroom}) with ${faculty.name}`,
      data: fullRow.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Create Schedule Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to create schedule entry',
      error: err.message,
    });
  } finally {
    client.release();
  }
}

async function deleteSchedule(req, res) {
  try {
    const { id } = req.params;
    const result = await query(`DELETE FROM schedules WHERE id = $1 RETURNING id`, [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Schedule entry not found' });
    }
    return res.status(200).json({
      success: true,
      message: 'Schedule entry removed successfully',
    });
  } catch (err) {
    console.error('Delete Schedule Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to remove schedule entry',
      error: err.message,
    });
  }
}

module.exports = {
  getMetadata,
  createBatch,
  deleteBatch,
  createSubject,
  deleteSubject,
  updateDailyCap,
  getSchedules,
  checkFacultyAvailability,
  createSchedule,
  deleteSchedule,
};
