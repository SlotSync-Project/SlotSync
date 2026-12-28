const { todayIST } = require('../utils/schedulingHelpers');
const { pool, query } = require('../config/db');
const { DAYS_OF_WEEK } = require('../utils/schedulingHelpers');
const { validateLectureLogInput, validateSyllabusTopicInput } = require('../utils/validators');

async function getAssignments(req, res) {
  try {
    const isReviewer = ['admin', 'hod'].includes(req.user.role);
    const filterFacultyId =
      isReviewer && req.query.faculty_id ? parseInt(req.query.faculty_id, 10) : req.user.id;

    // Distinct (batch, subject) pairs either from regular schedule or allotted substitutions
    let pairsRes;
    if (isReviewer && !req.query.faculty_id) {
      pairsRes = await query(
        `SELECT DISTINCT
           b.id AS batch_id,
           b.name AS batch_name,
           b.classroom,
           b.department,
           b.semester,
           sub.id AS subject_id,
           sub.code AS subject_code,
           sub.name AS subject_name,
           sub.domain AS subject_domain,
           COALESCE(
             (SELECT string_agg(DISTINCT u.name, ', ')
              FROM schedules sc2
              JOIN users u ON sc2.faculty_id = u.id
              WHERE sc2.batch_id = b.id AND sc2.subject_id = sub.id),
             'Unassigned'
           ) AS faculty_names
         FROM schedules sc
         JOIN batches b ON sc.batch_id = b.id
         JOIN subjects sub ON sc.subject_id = sub.id
         ORDER BY b.name ASC, sub.code ASC`
      );
    } else {
      pairsRes = await query(
        `SELECT DISTINCT
           b.id AS batch_id,
           b.name AS batch_name,
           b.classroom,
           b.department,
           b.semester,
           sub.id AS subject_id,
           sub.code AS subject_code,
           sub.name AS subject_name,
           sub.domain AS subject_domain
         FROM (
           SELECT batch_id, subject_id FROM schedules WHERE faculty_id = $1
           UNION
           SELECT sc.batch_id, sc.subject_id
           FROM substitutions s
           JOIN leave_requests lr ON s.leave_id = lr.id
           JOIN schedules sc ON s.schedule_id = sc.id
           WHERE s.substitute_faculty_id = $1
             AND lr.status IN ('approved', 'active')
             AND s.status IN ('assigned', 'accepted')
         ) active_pairs
         JOIN batches b ON active_pairs.batch_id = b.id
         JOIN subjects sub ON active_pairs.subject_id = sub.id
         ORDER BY b.name ASC, sub.code ASC`,
        [filterFacultyId]
      );
    }

    // Compute syllabus completion counts for each pair
    const enriched = [];
    for (const pair of pairsRes.rows) {
      const statsRes = await query(
        `SELECT 
           COUNT(st.id)::int AS total_topics,
           COUNT(tc.id)::int AS completed_topics
         FROM syllabus_topics st
         LEFT JOIN topic_completions tc
           ON tc.syllabus_topic_id = st.id AND tc.batch_id = $1
         WHERE st.subject_id = $2`,
        [pair.batch_id, pair.subject_id]
      );
      const { total_topics, completed_topics } = statsRes.rows[0];
      const completion_percent =
        total_topics > 0 ? Math.round((completed_topics / total_topics) * 100) : 0;

      enriched.push({
        ...pair,
        total_topics,
        completed_topics,
        pending_topics: Math.max(0, total_topics - completed_topics),
        completion_percent,
      });
    }

    return res.status(200).json({
      success: true,
      data: enriched,
    });
  } catch (err) {
    console.error('Get Syllabus Assignments Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load syllabus assignments',
      error: err.message,
    });
  }
}

async function getChecklist(req, res) {
  try {
    const { batch_id, subject_id } = req.query;
    if (!batch_id || !subject_id) {
      return res.status(400).json({
        success: false,
        message: 'batch_id and subject_id are required',
      });
    }

    const topicsRes = await query(
      `SELECT 
         st.id,
         st.subject_id,
         st.unit_number,
         st.unit_title,
         st.topic_title,
         st.sequence_order,
         (tc.id IS NOT NULL) AS completed,
         to_char(tc.completed_date, 'YYYY-MM-DD') AS completed_date,
         u.name AS completed_by_name
       FROM syllabus_topics st
       LEFT JOIN topic_completions tc
         ON tc.syllabus_topic_id = st.id AND tc.batch_id = $1
       LEFT JOIN users u ON tc.completed_by = u.id
       WHERE st.subject_id = $2
       ORDER BY st.unit_number ASC, st.sequence_order ASC, st.id ASC`,
      [batch_id, subject_id]
    );

    const unitsMap = new Map();
    for (const t of topicsRes.rows) {
      if (!unitsMap.has(t.unit_number)) {
        unitsMap.set(t.unit_number, {
          unit_number: t.unit_number,
          unit_title: t.unit_title,
          total_topics: 0,
          completed_topics: 0,
          topics: [],
        });
      }
      const unit = unitsMap.get(t.unit_number);
      unit.total_topics += 1;
      if (t.completed) unit.completed_topics += 1;
      unit.topics.push(t);
    }

    const units = Array.from(unitsMap.values()).map((u) => ({
      ...u,
      completion_percent:
        u.total_topics > 0 ? Math.round((u.completed_topics / u.total_topics) * 100) : 0,
    }));

    const total = topicsRes.rows.length;
    const completed = topicsRes.rows.filter((t) => t.completed).length;

    return res.status(200).json({
      success: true,
      data: {
        total_topics: total,
        completed_topics: completed,
        pending_topics: Math.max(0, total - completed),
        completion_percent: total > 0 ? Math.round((completed / total) * 100) : 0,
        units,
      },
    });
  } catch (err) {
    console.error('Get Syllabus Checklist Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load syllabus checklist',
      error: err.message,
    });
  }
}

async function addSyllabusTopic(req, res) {
  try {
    const validation = validateSyllabusTopicInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors,
      });
    }

    const { subject_id, unit_number, unit_title, topic_title } = req.body;

    const seqRes = await query(
      `SELECT COALESCE(MAX(sequence_order), 0)::int + 1 AS next_seq
       FROM syllabus_topics
       WHERE subject_id = $1 AND unit_number = $2`,
      [subject_id, unit_number]
    );

    const insertRes = await query(
      `INSERT INTO syllabus_topics (subject_id, unit_number, unit_title, topic_title, sequence_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        parseInt(subject_id, 10),
        parseInt(unit_number, 10),
        unit_title.trim(),
        topic_title.trim(),
        seqRes.rows[0].next_seq,
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Syllabus topic added',
      data: insertRes.rows[0],
    });
  } catch (err) {
    console.error('Add Syllabus Topic Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to add syllabus topic',
      error: err.message,
    });
  }
}

async function deleteSyllabusTopic(req, res) {
  try {
    const { id } = req.params;
    const del = await query(`DELETE FROM syllabus_topics WHERE id = $1 RETURNING id`, [id]);
    if (del.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Syllabus topic not found' });
    }
    return res.status(200).json({ success: true, message: 'Syllabus topic deleted' });
  } catch (err) {
    console.error('Delete Syllabus Topic Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete syllabus topic',
      error: err.message,
    });
  }
}

async function teaches(facultyId, batchId, subjectId) {
  const r = await query(
    `SELECT 1 FROM schedules WHERE faculty_id = $1 AND batch_id = $2 AND subject_id = $3
     UNION ALL
     SELECT 1 FROM substitutions s JOIN schedules sc ON sc.id = s.schedule_id
     WHERE s.substitute_faculty_id = $1 AND sc.batch_id = $2 AND sc.subject_id = $3
     LIMIT 1`,
    [facultyId, batchId, subjectId]
  );
  return r.rowCount > 0;
}

async function toggleTopicCompletion(req, res) {
  try {
    const { batch_id, syllabus_topic_id, completed, completed_date } = req.body;
    if (!batch_id || !syllabus_topic_id || typeof completed !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'batch_id, syllabus_topic_id, and completed (boolean) are required',
      });
    }

    if (req.user.role === 'faculty') {
      const t = await query('SELECT subject_id FROM syllabus_topics WHERE id = $1', [syllabus_topic_id]);
      if (!t.rowCount || !(await teaches(req.user.id, batch_id, t.rows[0].subject_id))) {
        return res.status(403).json({ success: false, message: 'You can update topics only for classes you teach' });
      }
    }
    if (completed_date && String(completed_date).slice(0, 10) > todayIST()) {
      return res.status(400).json({ success: false, message: 'Completion date cannot be in the future' });
    }

    const cleanDate = completed_date
      ? String(completed_date).slice(0, 10)
      : todayIST();

    if (completed) {
      await query(
        `INSERT INTO topic_completions (batch_id, syllabus_topic_id, completed_by, completed_date)
         VALUES ($1, $2, $3, $4::date)
         ON CONFLICT (batch_id, syllabus_topic_id)
         DO UPDATE SET completed_by = EXCLUDED.completed_by, completed_date = EXCLUDED.completed_date`,
        [batch_id, syllabus_topic_id, req.user.id, cleanDate]
      );
    } else {
      await query(
        `DELETE FROM topic_completions WHERE batch_id = $1 AND syllabus_topic_id = $2`,
        [batch_id, syllabus_topic_id]
      );
    }

    return res.status(200).json({
      success: true,
      message: completed ? 'Topic marked as covered' : 'Topic marked as pending',
    });
  } catch (err) {
    console.error('Toggle Topic Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update topic coverage',
      error: err.message,
    });
  }
}

async function getLectureLogs(req, res) {
  try {
    const isReviewer = ['admin', 'hod'].includes(req.user.role);
    const { faculty_id, batch_id, subject_id } = req.query;

    const conditions = [];
    const values = [];
    let idx = 1;

    if (!isReviewer) {
      conditions.push(`ll.faculty_id = $${idx++}`);
      values.push(req.user.id);
    } else if (faculty_id) {
      conditions.push(`ll.faculty_id = $${idx++}`);
      values.push(parseInt(faculty_id, 10));
    }

    if (batch_id) {
      conditions.push(`ll.batch_id = $${idx++}`);
      values.push(parseInt(batch_id, 10));
    }
    if (subject_id) {
      conditions.push(`ll.subject_id = $${idx++}`);
      values.push(parseInt(subject_id, 10));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const logsRes = await query(
      `SELECT 
         ll.id,
         ll.faculty_id,
         u.name AS faculty_name,
         u.faculty_id AS faculty_code,
         ll.batch_id,
         b.name AS batch_name,
         b.classroom,
         ll.subject_id,
         sub.code AS subject_code,
         sub.name AS subject_name,
         to_char(ll.lecture_date, 'YYYY-MM-DD') AS lecture_date,
         ll.time_slot_id,
         ts.label AS slot_label,
         to_char(ts.start_time, 'HH24:MI') AS start_time,
         to_char(ts.end_time, 'HH24:MI') AS end_time,
         COALESCE(ts.duration_hours::float, 1.0) AS duration_hours,
         ll.is_substitution,
         ll.remarks,
         ll.created_at,
         COALESCE(
           (SELECT json_agg(json_build_object(
             'id', st.id,
             'unit_number', st.unit_number,
             'topic_title', st.topic_title
           ) ORDER BY st.unit_number, st.sequence_order)
            FROM topic_completions tc
            JOIN syllabus_topics st ON tc.syllabus_topic_id = st.id
            WHERE tc.lecture_log_id = ll.id),
           '[]'::json
         ) AS covered_topics
       FROM lecture_logs ll
       JOIN users u ON ll.faculty_id = u.id
       JOIN batches b ON ll.batch_id = b.id
       JOIN subjects sub ON ll.subject_id = sub.id
       LEFT JOIN time_slots ts ON ll.time_slot_id = ts.id
       ${whereClause}
       ORDER BY ll.lecture_date DESC, ll.created_at DESC
       LIMIT 100`,
      values
    );

    return res.status(200).json({
      success: true,
      data: logsRes.rows,
    });
  } catch (err) {
    console.error('Get Lecture Logs Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve lecture logs',
      error: err.message,
    });
  }
}

async function createLectureLog(req, res) {
  const client = await pool.connect();
  try {
    const validation = validateLectureLogInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors,
      });
    }

    const {
      batch_id,
      subject_id,
      lecture_date,
      time_slot_id,
      is_substitution,
      remarks,
      covered_topic_ids,
    } = req.body;

    const facultyId =
      ['admin', 'hod'].includes(req.user.role) && req.body.faculty_id
        ? parseInt(req.body.faculty_id, 10)
        : req.user.id;

    const cleanDate = String(lecture_date).slice(0, 10);
    const slotId = time_slot_id ? parseInt(time_slot_id, 10) : null;

    if (req.user.role === 'faculty') {
      if (!(await teaches(facultyId, batch_id, subject_id))) {
        return res.status(403).json({ success: false, message: 'You can log lectures only for classes you teach' });
      }
      const ids = (Array.isArray(covered_topic_ids) ? covered_topic_ids : []).map((i) => parseInt(i, 10)).filter(Boolean);
      const wrong = await query('SELECT 1 FROM syllabus_topics WHERE id = ANY($1::int[]) AND subject_id <> $2', [ids, subject_id]);
      if (wrong.rowCount) {
        return res.status(400).json({ success: false, message: 'Topics must belong to the selected subject' });
      }
    }

    await client.query('BEGIN');

    {
      const dupCheck = await client.query(
        `SELECT id FROM lecture_logs
         WHERE faculty_id = $1 AND batch_id = $2 AND subject_id = $3
           AND lecture_date = $4::date AND time_slot_id IS NOT DISTINCT FROM $5::int`,
        [facultyId, batch_id, subject_id, cleanDate, slotId]
      );
      if (dupCheck.rowCount > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          success: false,
          message: 'A lecture log already exists for this batch, subject, date, and period.',
        });
      }
    }

    const logRes = await client.query(
      `INSERT INTO lecture_logs (faculty_id, batch_id, subject_id, lecture_date, time_slot_id, is_substitution, remarks)
       VALUES ($1, $2, $3, $4::date, $5, $6, $7)
       RETURNING id`,
      [
        facultyId,
        parseInt(batch_id, 10),
        parseInt(subject_id, 10),
        cleanDate,
        slotId,
        Boolean(is_substitution),
        remarks ? remarks.trim() : null,
      ]
    );
    const logId = logRes.rows[0].id;

    const topicIds = Array.isArray(covered_topic_ids)
      ? covered_topic_ids.map((id) => parseInt(id, 10)).filter((id) => !Number.isNaN(id))
      : [];

    for (const topicId of topicIds) {
      await client.query(
        `INSERT INTO topic_completions (batch_id, syllabus_topic_id, lecture_log_id, completed_by, completed_date)
         VALUES ($1, $2, $3, $4, $5::date)
         ON CONFLICT (batch_id, syllabus_topic_id)
         DO UPDATE SET lecture_log_id = COALESCE(topic_completions.lecture_log_id, EXCLUDED.lecture_log_id),
                       completed_by = EXCLUDED.completed_by,
                       completed_date = EXCLUDED.completed_date`,
        [parseInt(batch_id, 10), topicId, logId, facultyId, cleanDate]
      );
    }

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message:
        topicIds.length > 0
          ? `Lecture logged and ${topicIds.length} syllabus topic(s) marked covered.`
          : 'Daily lecture logged successfully.',
      data: { id: logId, coveredCount: topicIds.length },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Create Lecture Log Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to record lecture log',
      error: err.message,
    });
  } finally {
    client.release();
  }
}

async function getWorkloadOverview(req, res) {
  try {
    const isReviewer = ['admin', 'hod'].includes(req.user.role);

    if (isReviewer && req.query.scope === 'department') {
      // HOD / Admin view of ALL faculty progress & workload
      const facultyRes = await query(
        `SELECT id, name, email, department, faculty_id AS faculty_code, designation, subject_domains
         FROM users
         WHERE role = 'faculty' AND is_active = TRUE
         ORDER BY department ASC, name ASC`
      );

      const settingsRes = await query(
        `SELECT department, max_daily_hours::float AS max_daily_hours FROM department_settings`
      );
      const capMap = new Map(settingsRes.rows.map((r) => [r.department, r.max_daily_hours]));
      const defaultCap = capMap.get('DEFAULT') ?? 4.0;

      const progressList = [];
      for (const fac of facultyRes.rows) {
        const [schedRes, logsRes, subsRes, leavesRes, pairsRes] = await Promise.all([
          query(
            `SELECT COUNT(*)::int AS weekly_lectures, COALESCE(SUM(ts.duration_hours), 0)::float AS weekly_hours
             FROM schedules sc
             JOIN time_slots ts ON sc.time_slot_id = ts.id
             WHERE sc.faculty_id = $1`,
            [fac.id]
          ),
          query(
            `SELECT COUNT(*)::int AS lectures_conducted
             FROM lecture_logs
             WHERE faculty_id = $1`,
            [fac.id]
          ),
          query(
            `SELECT COUNT(*)::int AS substitutions_done
             FROM substitutions s
             JOIN leave_requests lr ON s.leave_id = lr.id
             WHERE s.substitute_faculty_id = $1
               AND lr.status IN ('approved', 'active')
               AND s.status IN ('assigned', 'accepted')`,
            [fac.id]
          ),
          query(
            `SELECT 
               COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_leaves,
               COUNT(*) FILTER (WHERE status IN ('approved', 'active'))::int AS approved_leaves
             FROM leave_requests
             WHERE faculty_id = $1`,
            [fac.id]
          ),
          query(
            `SELECT DISTINCT sc.batch_id, sc.subject_id
             FROM schedules sc
             WHERE sc.faculty_id = $1`,
            [fac.id]
          ),
        ]);

        let totalTopics = 0;
        let completedTopics = 0;
        for (const p of pairsRes.rows) {
          const stRes = await query(
            `SELECT COUNT(st.id)::int AS tot, COUNT(tc.id)::int AS comp
             FROM syllabus_topics st
             LEFT JOIN topic_completions tc ON tc.syllabus_topic_id = st.id AND tc.batch_id = $1
             WHERE st.subject_id = $2`,
            [p.batch_id, p.subject_id]
          );
          totalTopics += stRes.rows[0].tot;
          completedTopics += stRes.rows[0].comp;
        }

        const syllabusPercent = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

        progressList.push({
          ...fac,
          daily_cap: capMap.get(fac.department) ?? defaultCap,
          weekly_lectures: schedRes.rows[0].weekly_lectures,
          weekly_hours: schedRes.rows[0].weekly_hours,
          lectures_conducted: logsRes.rows[0].lectures_conducted,
          substitutions_done: subsRes.rows[0].substitutions_done,
          pending_leaves: leavesRes.rows[0].pending_leaves,
          approved_leaves: leavesRes.rows[0].approved_leaves,
          total_topics: totalTopics,
          completed_topics: completedTopics,
          syllabus_percent: syllabusPercent,
        });
      }

      return res.status(200).json({
        success: true,
        data: progressList,
      });
    }

    // Personal Faculty Workload Overview (Module 5)
    const targetId =
      isReviewer && req.query.faculty_id ? parseInt(req.query.faculty_id, 10) : req.user.id;

    const [slotsRes, schedRes, subsRes, logsRes, capRes] = await Promise.all([
      query(
        `SELECT id, slot_number, label, to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time, duration_hours::float AS duration_hours
         FROM time_slots ORDER BY slot_number ASC`
      ),
      query(
        `SELECT sc.*, b.name AS batch_name, b.classroom, sub.code AS subject_code, sub.name AS subject_name,
                ts.slot_number, ts.label AS slot_label, to_char(ts.start_time, 'HH24:MI') AS start_time,
                to_char(ts.end_time, 'HH24:MI') AS end_time, ts.duration_hours::float AS duration_hours
         FROM schedules sc
         JOIN batches b ON sc.batch_id = b.id
         JOIN subjects sub ON sc.subject_id = sub.id
         JOIN time_slots ts ON sc.time_slot_id = ts.id
         WHERE sc.faculty_id = $1
         ORDER BY ts.slot_number ASC`,
        [targetId]
      ),
      query(
        `SELECT s.id, to_char(s.substitution_date, 'YYYY-MM-DD') AS substitution_date, s.status,
                sc.day_of_week, sc.time_slot_id, ts.label AS slot_label,
                to_char(ts.start_time, 'HH24:MI') AS start_time, to_char(ts.end_time, 'HH24:MI') AS end_time,
                b.name AS batch_name, b.classroom, sub.code AS subject_code, sub.name AS subject_name,
                orig.name AS original_faculty_name
         FROM substitutions s
         JOIN leave_requests lr ON s.leave_id = lr.id
         JOIN schedules sc ON s.schedule_id = sc.id
         JOIN time_slots ts ON sc.time_slot_id = ts.id
         JOIN batches b ON sc.batch_id = b.id
         JOIN subjects sub ON sc.subject_id = sub.id
         JOIN users orig ON s.original_faculty_id = orig.id
         WHERE s.substitute_faculty_id = $1
           AND lr.status IN ('approved', 'active')
           AND s.status IN ('assigned', 'accepted')
         ORDER BY s.substitution_date ASC, ts.slot_number ASC`,
        [targetId]
      ),
      query(`SELECT COUNT(*)::int AS total_conducted FROM lecture_logs WHERE faculty_id = $1`, [targetId]),
      query(
        `SELECT COALESCE(
           (SELECT max_daily_hours::float FROM department_settings WHERE department = $1),
           (SELECT max_daily_hours::float FROM department_settings WHERE department = 'DEFAULT'),
           4.0
         ) AS daily_cap`,
        [req.user.department]
      ),
    ]);

    const dailyGrid = DAYS_OF_WEEK.map((day) => {
      const dayLectures = schedRes.rows.filter((s) => s.day_of_week === day);
      const occupiedSlotIds = new Set(dayLectures.map((s) => s.time_slot_id));
      const freeSlots = slotsRes.rows.filter((ts) => !occupiedSlotIds.has(ts.id));
      const hours = dayLectures.reduce((sum, s) => sum + (s.duration_hours || 1), 0);

      return {
        day,
        scheduledHours: hours,
        lectures: dayLectures,
        freePeriods: freeSlots,
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        dailyCap: capRes.rows[0].daily_cap,
        totalWeeklyLectures: schedRes.rows.length,
        totalWeeklyHours: schedRes.rows.reduce((sum, s) => sum + (s.duration_hours || 1), 0),
        totalConducted: logsRes.rows[0].total_conducted,
        assignedSubstitutions: subsRes.rows,
        dailyGrid,
      },
    });
  } catch (err) {
    console.error('Get Workload Overview Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load workload overview',
      error: err.message,
    });
  }
}

module.exports = {
  getAssignments,
  getChecklist,
  addSyllabusTopic,
  deleteSyllabusTopic,
  toggleTopicCompletion,
  getLectureLogs,
  createLectureLog,
  getWorkloadOverview,
};
