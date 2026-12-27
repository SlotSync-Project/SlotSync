const { pool, query } = require('../config/db');
const {
  DAYS_OF_WEEK,
  getDayOfWeek,
  expandDateRange,
  doesDomainMatch,
} = require('../utils/schedulingHelpers');
const { validateLeaveInput } = require('../utils/validators');

async function computeRecommendationsForSlot(subId, queryFn) {
  const slotRes = await queryFn(
    `SELECT 
       sub.id AS substitution_id,
       sub.leave_id,
       sub.schedule_id,
       to_char(sub.substitution_date, 'YYYY-MM-DD') AS substitution_date,
       sub.original_faculty_id,
       sub.substitute_faculty_id,
       sub.status AS substitution_status,
       lr.leave_type,
       lr.status AS leave_status,
       sc.batch_id,
       b.name AS batch_name,
       b.classroom,
       b.department AS batch_department,
       sc.subject_id,
       subj.code AS subject_code,
       subj.name AS subject_name,
       subj.domain AS subject_domain,
       sc.day_of_week,
       sc.time_slot_id,
       ts.slot_number,
       ts.label AS slot_label,
       to_char(ts.start_time, 'HH24:MI') AS start_time,
       to_char(ts.end_time, 'HH24:MI') AS end_time,
       ts.duration_hours::float AS duration_hours,
       orig.name AS original_faculty_name,
       orig.department AS original_department
     FROM substitutions sub
     JOIN leave_requests lr ON sub.leave_id = lr.id
     JOIN schedules sc ON sub.schedule_id = sc.id
     JOIN batches b ON sc.batch_id = b.id
     JOIN subjects subj ON sc.subject_id = subj.id
     JOIN time_slots ts ON sc.time_slot_id = ts.id
     JOIN users orig ON sub.original_faculty_id = orig.id
     WHERE sub.id = $1`,
    [subId]
  );

  if (slotRes.rowCount === 0) {
    return null;
  }

  const slot = slotRes.rows[0];

  const [candidatesRes, onLeaveRes, regularBusyRes, subBusyRes, regularLoadRes, subLoadRes, settingsRes] =
    await Promise.all([
      queryFn(
        `SELECT id, name, email, department, faculty_id AS faculty_code, designation, subject_domains
         FROM users
         WHERE role = 'faculty' AND is_active = TRUE AND id != $1
         ORDER BY name ASC`,
        [slot.original_faculty_id]
      ),
      queryFn(
        `SELECT faculty_id, leave_type, status
         FROM leave_requests
         WHERE status IN ('approved', 'active', 'pending')
           AND $1::date BETWEEN start_date AND end_date`,
        [slot.substitution_date]
      ),
      queryFn(
        `SELECT sc.faculty_id, b.name AS batch_name, b.classroom, subj.name AS subject_name
         FROM schedules sc
         JOIN batches b ON sc.batch_id = b.id
         JOIN subjects subj ON sc.subject_id = subj.id
         WHERE sc.day_of_week = $1 AND sc.time_slot_id = $2`,
        [slot.day_of_week, slot.time_slot_id]
      ),
      queryFn(
        `SELECT sub.substitute_faculty_id AS faculty_id, b.name AS batch_name, b.classroom
         FROM substitutions sub
         JOIN leave_requests lr ON sub.leave_id = lr.id
         JOIN schedules sc ON sub.schedule_id = sc.id
         JOIN batches b ON sc.batch_id = b.id
         WHERE lr.status IN ('approved', 'active')
           AND sub.substitution_date = $1::date
           AND sc.time_slot_id = $2
           AND sub.status IN ('assigned', 'pending', 'accepted')
           AND sub.id != $3`,
        [slot.substitution_date, slot.time_slot_id, subId]
      ),
      queryFn(
        `SELECT sc.faculty_id, COALESCE(SUM(ts.duration_hours), 0)::float AS hours
         FROM schedules sc
         JOIN time_slots ts ON sc.time_slot_id = ts.id
         WHERE sc.day_of_week = $1
         GROUP BY sc.faculty_id`,
        [slot.day_of_week]
      ),
      queryFn(
        `SELECT sub.substitute_faculty_id AS faculty_id, COALESCE(SUM(ts.duration_hours), 0)::float AS hours
         FROM substitutions sub
         JOIN leave_requests lr ON sub.leave_id = lr.id
         JOIN schedules sc ON sub.schedule_id = sc.id
         JOIN time_slots ts ON sc.time_slot_id = ts.id
         WHERE lr.status IN ('approved', 'active')
           AND sub.substitution_date = $1::date
           AND sub.status IN ('assigned', 'pending', 'accepted')
           AND sub.id != $2
         GROUP BY sub.substitute_faculty_id`,
        [slot.substitution_date, subId]
      ),
      queryFn(`SELECT department, max_daily_hours::float AS max_daily_hours FROM department_settings`),
    ]);

  const onLeaveMap = new Map(onLeaveRes.rows.map((r) => [r.faculty_id, r]));
  const regularBusyMap = new Map(regularBusyRes.rows.map((r) => [r.faculty_id, r]));
  const subBusyMap = new Map(subBusyRes.rows.map((r) => [r.faculty_id, r]));
  const regularLoadMap = new Map(regularLoadRes.rows.map((r) => [r.faculty_id, r.hours]));
  const subLoadMap = new Map(subLoadRes.rows.map((r) => [r.faculty_id, r.hours]));
  const capMap = new Map(settingsRes.rows.map((r) => [r.department, r.max_daily_hours]));
  const defaultCap = capMap.get('DEFAULT') ?? 4.0;

  const recommended = [];
  const ineligible = [];

  for (const cand of candidatesRes.rows) {
    const leaveInfo = onLeaveMap.get(cand.id);
    const regularConflict = regularBusyMap.get(cand.id);
    const subConflict = subBusyMap.get(cand.id);
    const regularHours = regularLoadMap.get(cand.id) || 0;
    const subHours = subLoadMap.get(cand.id) || 0;
    const currentDailyHours = Number((regularHours + subHours).toFixed(2));
    const maxDailyHours = capMap.get(cand.department) ?? defaultCap;

    const domainCheck = doesDomainMatch(cand.subject_domains, slot.subject_domain, slot.subject_name);
    const sameDepartment =
      cand.department === slot.batch_department || cand.department === slot.original_department;

    if (leaveInfo) {
      ineligible.push({
        ...cand,
        currentDailyHours,
        maxDailyHours,
        domainMatch: domainCheck.matched,
        reason: `On ${leaveInfo.leave_type} leave (${leaveInfo.status}) on ${slot.substitution_date}`,
      });
      continue;
    }

    if (regularConflict) {
      ineligible.push({
        ...cand,
        currentDailyHours,
        maxDailyHours,
        domainMatch: domainCheck.matched,
        reason: `Busy teaching ${regularConflict.subject_name} for ${regularConflict.batch_name} (${regularConflict.classroom})`,
      });
      continue;
    }

    if (subConflict) {
      ineligible.push({
        ...cand,
        currentDailyHours,
        maxDailyHours,
        domainMatch: domainCheck.matched,
        reason: `Already assigned substitution for ${subConflict.batch_name} (${subConflict.classroom})`,
      });
      continue;
    }

    if (currentDailyHours + slot.duration_hours > maxDailyHours) {
      ineligible.push({
        ...cand,
        currentDailyHours,
        maxDailyHours,
        domainMatch: domainCheck.matched,
        reason: `Daily teaching limit reached (${currentDailyHours}/${maxDailyHours} hrs)`,
      });
      continue;
    }

    const remainingCapacity = Number((maxDailyHours - currentDailyHours).toFixed(2));
    const score =
      (domainCheck.matched ? 100 : 0) +
      (sameDepartment ? 30 : 0) +
      remainingCapacity * 10;

    recommended.push({
      ...cand,
      currentDailyHours,
      maxDailyHours,
      remainingCapacity,
      domainMatch: domainCheck.matched,
      matchedDomain: domainCheck.matchedDomain,
      sameDepartment,
      score: Number(score.toFixed(1)),
      matchReasons: [
        domainCheck.matched ? `Domain match: ${domainCheck.matchedDomain}` : 'Cross-domain backup',
        sameDepartment ? 'Same department' : 'Inter-departmental',
        `Free in ${slot.slot_label} (${currentDailyHours}/${maxDailyHours} hrs used)`,
      ],
    });
  }

  recommended.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.currentDailyHours !== b.currentDailyHours) return a.currentDailyHours - b.currentDailyHours;
    return a.name.localeCompare(b.name);
  });

  return { slot, recommended, ineligible };
}

async function createLeave(req, res) {
  const client = await pool.connect();
  try {
    const validation = validateLeaveInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors,
      });
    }

    const { start_date, end_date, leave_type, reason } = req.body;
    const targetFacultyId = req.user.id;

    const cleanStart = String(start_date).slice(0, 10);
    const cleanEnd = end_date ? String(end_date).slice(0, 10) : cleanStart;
    const normalizedType = leave_type.toLowerCase().trim();

    const dates = expandDateRange(cleanStart, cleanEnd, 31);
    if (dates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid date range (end date must be on or after start date, max 31 days)',
      });
    }

    await client.query('BEGIN');

    const facRes = await client.query(
      `SELECT id, name, department, role, is_active FROM users WHERE id = $1`,
      [targetFacultyId]
    );
    if (facRes.rowCount === 0 || !facRes.rows[0].is_active || facRes.rows[0].role !== 'faculty') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Leave requests can only be submitted for active faculty members',
      });
    }
    const facultyUser = facRes.rows[0];

    const overlapRes = await client.query(
      `SELECT id, to_char(start_date, 'YYYY-MM-DD') AS start_date, to_char(end_date, 'YYYY-MM-DD') AS end_date, status
       FROM leave_requests
       WHERE faculty_id = $1 AND status IN ('pending', 'approved', 'active')
         AND NOT ($3::date < start_date OR $2::date > end_date)`,
      [targetFacultyId, cleanStart, cleanEnd]
    );

    if (overlapRes.rowCount > 0) {
      await client.query('ROLLBACK');
      const existing = overlapRes.rows[0];
      return res.status(409).json({
        success: false,
        message: `Overlapping ${existing.status} leave already exists for ${existing.start_date} to ${existing.end_date}.`,
      });
    }

    const leaveInsert = await client.query(
      `INSERT INTO leave_requests (faculty_id, start_date, end_date, leave_type, reason, status)
       VALUES ($1, $2::date, $3::date, $4, $5, 'pending')
       RETURNING id, faculty_id, to_char(start_date, 'YYYY-MM-DD') AS start_date, to_char(end_date, 'YYYY-MM-DD') AS end_date, leave_type, reason, status, created_at`,
      [targetFacultyId, cleanStart, cleanEnd, normalizedType, reason.trim()]
    );
    const leave = leaveInsert.rows[0];

    const disruptedSlots = [];
    for (const dateStr of dates) {
      const dayName = getDayOfWeek(dateStr);
      if (!DAYS_OF_WEEK.includes(dayName)) continue;

      const schedRes = await client.query(
        `SELECT sc.id AS schedule_id
         FROM schedules sc
         JOIN time_slots ts ON sc.time_slot_id = ts.id
         WHERE sc.faculty_id = $1 AND sc.day_of_week = $2
         ORDER BY ts.slot_number ASC`,
        [targetFacultyId, dayName]
      );

      for (const s of schedRes.rows) {
        const subIns = await client.query(
          `INSERT INTO substitutions (leave_id, schedule_id, substitution_date, original_faculty_id, status)
           VALUES ($1, $2, $3::date, $4, 'unassigned')
           ON CONFLICT (schedule_id, substitution_date) DO NOTHING
           RETURNING id`,
          [leave.id, s.schedule_id, dateStr, targetFacultyId]
        );
        if (subIns.rowCount > 0) {
          disruptedSlots.push(subIns.rows[0].id);
        }
      }
    }

    // Notify HODs about new leave request awaiting review
    const coordRes = await client.query(
      `SELECT id FROM users WHERE role = 'hod' AND is_active = TRUE`
    );
    for (const coord of coordRes.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, type, title, message, metadata)
         VALUES ($1, 'leave_requested', $2, $3, $4)`,
        [
          coord.id,
          `New ${normalizedType === 'emergency' ? 'Emergency' : 'Planned'} Leave Request`,
          `${facultyUser.name} (${facultyUser.department}) requested ${normalizedType} leave from ${cleanStart} to ${cleanEnd} (${disruptedSlots.length} lecture slot(s) affected).`,
          JSON.stringify({ leave_id: leave.id, faculty_id: targetFacultyId }),
        ]
      );
    }

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message: `Leave request submitted for HOD review. ${disruptedSlots.length} scheduled lecture slot(s) flagged.`,
      data: {
        leave,
        disruptedCount: disruptedSlots.length,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Create Leave Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit leave request',
      error: err.message,
    });
  } finally {
    client.release();
  }
}

async function getLeavesDashboard(req, res) {
  try {
    const canManageAll = ['admin', 'hod'].includes(req.user.role);
    const filterFacultyId =
      canManageAll && req.query.faculty_id ? parseInt(req.query.faculty_id, 10) : null;

    const leaveConditions = [];
    const leaveValues = [];
    let idx = 1;

    if (!canManageAll) {
      leaveConditions.push(`lr.faculty_id = $${idx++}`);
      leaveValues.push(req.user.id);
    } else if (filterFacultyId) {
      leaveConditions.push(`lr.faculty_id = $${idx++}`);
      leaveValues.push(filterFacultyId);
    }

    const leaveWhere = leaveConditions.length > 0 ? `WHERE ${leaveConditions.join(' AND ')}` : '';

    const leavesRes = await query(
      `SELECT 
         lr.id,
         lr.faculty_id,
         u.name AS faculty_name,
         u.faculty_id AS faculty_code,
         u.department AS faculty_department,
         to_char(lr.start_date, 'YYYY-MM-DD') AS start_date,
         to_char(lr.end_date, 'YYYY-MM-DD') AS end_date,
         lr.leave_type,
         lr.reason,
         lr.status,
         lr.review_notes,
         lr.reviewed_at,
         rev.name AS reviewed_by_name,
         lr.created_at
       FROM leave_requests lr
       JOIN users u ON lr.faculty_id = u.id
       LEFT JOIN users rev ON lr.reviewed_by = rev.id
       ${leaveWhere}
       ORDER BY 
         CASE lr.status WHEN 'pending' THEN 1 WHEN 'approved' THEN 2 WHEN 'active' THEN 2 ELSE 3 END,
         lr.created_at DESC`,
      leaveValues
    );

    const leaveIds = leavesRes.rows.map((l) => l.id);
    let slotsByLeave = new Map();

    if (leaveIds.length > 0) {
      const subsRes = await query(
        `SELECT 
           sub.id,
           sub.leave_id,
           sub.schedule_id,
           to_char(sub.substitution_date, 'YYYY-MM-DD') AS substitution_date,
           sub.original_faculty_id,
           sub.substitute_faculty_id,
           sub.status,
           sub.notes,
           sub.responded_at,
           subUser.name AS substitute_name,
           subUser.email AS substitute_email,
           subUser.faculty_id AS substitute_code,
           sc.day_of_week,
           sc.time_slot_id,
           ts.slot_number,
           ts.label AS slot_label,
           to_char(ts.start_time, 'HH24:MI') AS start_time,
           to_char(ts.end_time, 'HH24:MI') AS end_time,
           ts.duration_hours::float AS duration_hours,
           b.name AS batch_name,
           b.classroom,
           subj.code AS subject_code,
           subj.name AS subject_name,
           subj.domain AS subject_domain
         FROM substitutions sub
         JOIN schedules sc ON sub.schedule_id = sc.id
         JOIN time_slots ts ON sc.time_slot_id = ts.id
         JOIN batches b ON sc.batch_id = b.id
         JOIN subjects subj ON sc.subject_id = subj.id
         LEFT JOIN users subUser ON sub.substitute_faculty_id = subUser.id
         WHERE sub.leave_id = ANY($1::int[])
         ORDER BY sub.substitution_date ASC, ts.slot_number ASC`,
        [leaveIds]
      );

      for (const row of subsRes.rows) {
        if (!slotsByLeave.has(row.leave_id)) {
          slotsByLeave.set(row.leave_id, []);
        }
        slotsByLeave.get(row.leave_id).push(row);
      }
    }

    const leavesWithSlots = leavesRes.rows.map((l) => ({
      ...l,
      disruptedSlots: slotsByLeave.get(l.id) || [],
    }));

    const incomingRes = await query(
      `SELECT 
         sub.id,
         sub.leave_id,
         to_char(sub.substitution_date, 'YYYY-MM-DD') AS substitution_date,
         sub.status,
         sub.notes,
         sub.responded_at,
         lr.leave_type,
         orig.id AS original_faculty_id,
         orig.name AS original_faculty_name,
         orig.faculty_id AS original_faculty_code,
         orig.department AS original_department,
         reqBy.name AS allotted_by_name,
         sc.batch_id,
         sc.subject_id,
         sc.time_slot_id,
         sc.day_of_week,
         ts.slot_number,
         ts.label AS slot_label,
         to_char(ts.start_time, 'HH24:MI') AS start_time,
         to_char(ts.end_time, 'HH24:MI') AS end_time,
         ts.duration_hours::float AS duration_hours,
         b.name AS batch_name,
         b.classroom,
         subj.code AS subject_code,
         subj.name AS subject_name,
         subj.domain AS subject_domain
       FROM substitutions sub
       JOIN leave_requests lr ON sub.leave_id = lr.id
       JOIN users orig ON sub.original_faculty_id = orig.id
       LEFT JOIN users reqBy ON sub.requested_by = reqBy.id
       JOIN schedules sc ON sub.schedule_id = sc.id
       JOIN time_slots ts ON sc.time_slot_id = ts.id
       JOIN batches b ON sc.batch_id = b.id
       JOIN subjects subj ON sc.subject_id = subj.id
       WHERE lr.status IN ('approved', 'active')
         AND sub.substitute_faculty_id = $1
       ORDER BY sub.substitution_date ASC, ts.slot_number ASC`,
      [req.user.id]
    );

    return res.status(200).json({
      success: true,
      data: {
        leaves: leavesWithSlots,
        incomingSubstitutions: incomingRes.rows,
      },
    });
  } catch (err) {
    console.error('Get Leaves Dashboard Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load leave and substitution data',
      error: err.message,
    });
  }
}

async function reviewLeave(req, res) {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { decision, review_notes } = req.body;

    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: 'Decision must be either "approved" or "rejected"',
      });
    }

    await client.query('BEGIN');

    const leaveRes = await client.query(
      `SELECT lr.*, to_char(lr.start_date, 'YYYY-MM-DD') AS s_date, to_char(lr.end_date, 'YYYY-MM-DD') AS e_date, u.name AS faculty_name
       FROM leave_requests lr
       JOIN users u ON lr.faculty_id = u.id
       WHERE lr.id = $1`,
      [id]
    );

    if (leaveRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Leave request not found' });
    }

    const leave = leaveRes.rows[0];
    if (leave.status !== 'pending') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Leave request has already been ${leave.status}`,
      });
    }

    const updated = await client.query(
      `UPDATE leave_requests
       SET status = $1,
           reviewed_by = $2,
           review_notes = $3,
           reviewed_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING id, status, review_notes, reviewed_at`,
      [decision, req.user.id, review_notes ? review_notes.trim() : null, id]
    );

    if (decision === 'rejected') {
      await client.query(`DELETE FROM substitutions WHERE leave_id = $1`, [id]);
    }

    if (decision === 'approved') {
      const freed = await client.query(
        `UPDATE substitutions SET substitute_faculty_id = NULL, status = 'unassigned', updated_at = CURRENT_TIMESTAMP
         WHERE substitute_faculty_id = $1 AND substitution_date BETWEEN $2::date AND $3::date
         RETURNING id`,
        [leave.faculty_id, leave.s_date, leave.e_date]
      );
      if (freed.rowCount > 0) {
        await client.query(
          `INSERT INTO notifications (user_id, type, title, message, metadata)
           VALUES ($1, 'info', 'Substitute needed again', $2, '{}')`,
          [req.user.id, `${leave.faculty_name} is now on leave, so ${freed.rowCount} substitution slot(s) need a new substitute.`]
        );
      }
    }

    const dateLabel =
      leave.s_date === leave.e_date ? leave.s_date : `${leave.s_date} to ${leave.e_date}`;
    const noteSuffix = review_notes ? ` Note: ${review_notes.trim()}` : '';

    await client.query(
      `INSERT INTO notifications (user_id, type, title, message, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        leave.faculty_id,
        decision === 'approved' ? 'leave_approved' : 'leave_rejected',
        decision === 'approved' ? 'Leave Request Approved' : 'Leave Request Rejected',
        `Your ${leave.leave_type} leave for ${dateLabel} was ${decision} by ${req.user.name}.${noteSuffix}`,
        JSON.stringify({ leave_id: leave.id, decision }),
      ]
    );

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      message:
        decision === 'approved'
          ? `Leave approved for ${leave.faculty_name}. You can now allot substitute faculty for disrupted slots.`
          : `Leave request rejected for ${leave.faculty_name}.`,
      data: updated.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Review Leave Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to review leave request',
      error: err.message,
    });
  } finally {
    client.release();
  }
}

async function getRecommendations(req, res) {
  try {
    const { subId } = req.params;
    const analysis = await computeRecommendationsForSlot(subId, query);

    if (!analysis) {
      return res.status(404).json({
        success: false,
        message: 'Disrupted lecture slot not found',
      });
    }

    if (!['approved', 'active'].includes(analysis.slot.leave_status)) {
      return res.status(400).json({
        success: false,
        message: 'Leave must be approved by HOD before allotting substitute faculty',
      });
    }

    return res.status(200).json({
      success: true,
      data: analysis,
    });
  } catch (err) {
    console.error('Get Recommendations Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to compute substitute recommendations',
      error: err.message,
    });
  }
}

async function assignSubstitute(req, res) {
  const client = await pool.connect();
  try {
    const { subId } = req.params;
    const { substitute_faculty_id, notes } = req.body;

    if (!substitute_faculty_id) {
      return res.status(400).json({
        success: false,
        message: 'Please select a substitute faculty member',
      });
    }

    await client.query('BEGIN');

    const analysis = await computeRecommendationsForSlot(subId, (sql, params) =>
      client.query(sql, params)
    );

    if (!analysis) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Disrupted slot not found' });
    }

    if (!['approved', 'active'].includes(analysis.slot.leave_status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Leave must be approved before allotting a substitute faculty member',
      });
    }

    const targetId = parseInt(substitute_faculty_id, 10);
    const eligibleCandidate = analysis.recommended.find((c) => c.id === targetId);

    if (!eligibleCandidate) {
      await client.query('ROLLBACK');
      const ineligibleCandidate = analysis.ineligible.find((c) => c.id === targetId);
      return res.status(409).json({
        success: false,
        message: ineligibleCandidate
          ? `Cannot allot ${ineligibleCandidate.name}: ${ineligibleCandidate.reason}`
          : 'Selected faculty member is not eligible to substitute for this slot',
      });
    }

    const updateRes = await client.query(
      `UPDATE substitutions
       SET 
         substitute_faculty_id = $1,
         status = 'assigned',
         requested_by = $2,
         notes = COALESCE($3, notes),
         responded_at = NULL,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [targetId, req.user.id, notes ? notes.trim() : null, subId]
    );

    // Send assignment notification message to the allotted substitute faculty
    const slot = analysis.slot;
    await client.query(
      `INSERT INTO notifications (user_id, type, title, message, metadata)
       VALUES ($1, 'substitution_assigned', $2, $3, $4)`,
      [
        targetId,
        `Substitution Allotted: ${slot.batch_name} (${slot.subject_code})`,
        `You have been allotted by ${req.user.name} to cover ${slot.subject_code} – ${slot.subject_name} for ${slot.batch_name} (${slot.classroom}) on ${slot.substitution_date} (${slot.slot_label}, ${slot.start_time}–${slot.end_time}) on behalf of ${slot.original_faculty_name}.`,
        JSON.stringify({
          substitution_id: Number(subId),
          substitution_date: slot.substitution_date,
          batch_name: slot.batch_name,
          classroom: slot.classroom,
          subject_code: slot.subject_code,
        }),
      ]
    );

    // Notify the faculty on leave that coverage has been arranged
    await client.query(
      `INSERT INTO notifications (user_id, type, title, message, metadata)
       VALUES ($1, 'info', $2, $3, $4)`,
      [
        slot.original_faculty_id,
        `Substitute Arranged: ${slot.batch_name} (${slot.substitution_date})`,
        `${eligibleCandidate.name} has been allotted by ${req.user.name} to cover your ${slot.subject_name} lecture on ${slot.substitution_date} (${slot.slot_label}).`,
        JSON.stringify({ substitution_id: Number(subId) }),
      ]
    );

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      message: `Allotted ${eligibleCandidate.name} for ${slot.batch_name} (${slot.subject_name}) and sent assignment notification.`,
      data: updateRes.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Assign Substitute Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to allot substitute',
      error: err.message,
    });
  } finally {
    client.release();
  }
}

async function respondToSubstitution(req, res) {
  const client = await pool.connect();
  try {
    const { subId } = req.params;
    const { action, notes } = req.body;

    if (!['accept', 'decline'].includes(action)) {
      return res.status(400).json({
        success: false,
        message: 'Action must be either "accept" or "decline"',
      });
    }

    await client.query('BEGIN');

    const subRes = await client.query(
      `SELECT sub.*, lr.status AS leave_status, sc.batch_id, b.name AS batch_name, subj.name AS subject_name,
              to_char(sub.substitution_date, 'YYYY-MM-DD') AS s_date
       FROM substitutions sub
       JOIN leave_requests lr ON sub.leave_id = lr.id
       JOIN schedules sc ON sub.schedule_id = sc.id
       JOIN batches b ON sc.batch_id = b.id
       JOIN subjects subj ON sc.subject_id = subj.id
       WHERE sub.id = $1`,
      [subId]
    );

    if (subRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Substitution record not found' });
    }

    const sub = subRes.rows[0];
    if (!['approved', 'active'].includes(sub.leave_status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Associated leave is not active' });
    }

    if (sub.substitute_faculty_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Only the allotted substitute faculty can acknowledge this duty',
      });
    }

    const nextStatus = action === 'accept' ? 'accepted' : 'declined';
    const updated = await client.query(
      `UPDATE substitutions
       SET status = $1,
           notes = COALESCE($2, notes),
           responded_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [nextStatus, notes ? notes.trim() : null, subId]
    );

    if (sub.requested_by) {
      await client.query(
        `INSERT INTO notifications (user_id, type, title, message, metadata)
         VALUES ($1, 'info', $2, $3, $4)`,
        [
          sub.requested_by,
          `Substitution ${action === 'accept' ? 'Acknowledged' : 'Declined'}`,
          `${req.user.name} ${action === 'accept' ? 'acknowledged' : 'declined'} the allotted substitution for ${sub.batch_name} (${sub.subject_name}) on ${sub.s_date}.`,
          JSON.stringify({ substitution_id: Number(subId) }),
        ]
      );
    }

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      message:
        action === 'accept'
          ? 'Substitution duty acknowledged and confirmed.'
          : 'Substitution duty declined. HOD has been notified to reassign.',
      data: updated.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Respond Substitution Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update substitution acknowledgement',
      error: err.message,
    });
  } finally {
    client.release();
  }
}

async function cancelLeave(req, res) {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    await client.query('BEGIN');

    const leaveRes = await client.query(`SELECT * FROM leave_requests WHERE id = $1`, [id]);
    if (leaveRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Leave request not found' });
    }

    const leave = leaveRes.rows[0];
    if (!['admin', 'hod'].includes(req.user.role) && leave.faculty_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only cancel your own leave requests',
      });
    }

    if (['cancelled', 'rejected'].includes(leave.status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: `Leave is already ${leave.status}` });
    }

    await client.query(
      `UPDATE leave_requests SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [id]
    );
    await client.query(
      `INSERT INTO notifications (user_id, type, title, message, metadata)
       SELECT substitute_faculty_id, 'info', 'Substitution cancelled',
              'Your substitute duty on ' || to_char(substitution_date, 'YYYY-MM-DD') || ' is cancelled because the leave was withdrawn.', '{}'
       FROM substitutions WHERE leave_id = $1 AND substitute_faculty_id IS NOT NULL`,
      [id]
    );
    await client.query(`DELETE FROM substitutions WHERE leave_id = $1`, [id]);

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      message: 'Leave request cancelled and scheduled lectures restored.',
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Cancel Leave Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to cancel leave request',
      error: err.message,
    });
  } finally {
    client.release();
  }
}

module.exports = {
  createLeave,
  getLeavesDashboard,
  reviewLeave,
  getRecommendations,
  assignSubstitute,
  respondToSubstitution,
  cancelLeave,
};
