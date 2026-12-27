const { query } = require('../config/db');

function resolveDateRange(period, startDate, endDate) {
  const today = new Date();
  const cleanEnd = endDate
    ? String(endDate).slice(0, 10)
    : today.toISOString().slice(0, 10);

  if (startDate) {
    return {
      startDate: String(startDate).slice(0, 10),
      endDate: cleanEnd,
    };
  }

  const endObj = new Date(`${cleanEnd}T00:00:00Z`);
  const startObj = new Date(endObj);
  if (period === 'monthly') {
    startObj.setUTCDate(startObj.getUTCDate() - 29);
  } else {
    startObj.setUTCDate(startObj.getUTCDate() - 6);
  }

  return {
    startDate: startObj.toISOString().slice(0, 10),
    endDate: cleanEnd,
  };
}

async function getAuditReport(req, res) {
  try {
    const period = req.query.period === 'monthly' ? 'monthly' : 'weekly';
    const department = req.query.department && req.query.department !== 'all' ? req.query.department.trim() : null;
    const { startDate, endDate } = resolveDateRange(period, req.query.start_date, req.query.end_date);

    if (endDate < startDate) {
      return res.status(400).json({
        success: false,
        message: 'End date must be on or after start date',
      });
    }

    // 1. Unit-wise Syllabus Coverage per Batch & Subject
    const deptFilterPair = department ? `WHERE b.department = $1` : '';
    const pairParams = department ? [department] : [];

    const unitCoverageRes = await query(
      `SELECT 
         b.id AS batch_id,
         b.name AS batch_name,
         b.department,
         sub.id AS subject_id,
         sub.code AS subject_code,
         sub.name AS subject_name,
         st.unit_number,
         st.unit_title,
         COUNT(st.id)::int AS total_topics,
         COUNT(tc.id)::int AS covered_topics,
         COALESCE(
           (SELECT string_agg(DISTINCT u.name, ', ')
            FROM schedules sc2
            JOIN users u ON sc2.faculty_id = u.id
            WHERE sc2.batch_id = b.id AND sc2.subject_id = sub.id),
           'Unassigned'
         ) AS faculty_names
       FROM (SELECT DISTINCT batch_id, subject_id FROM schedules) pairs
       JOIN batches b ON pairs.batch_id = b.id
       JOIN subjects sub ON pairs.subject_id = sub.id
       JOIN syllabus_topics st ON st.subject_id = sub.id
       LEFT JOIN topic_completions tc
         ON tc.syllabus_topic_id = st.id AND tc.batch_id = b.id
       ${deptFilterPair}
       GROUP BY b.id, b.name, b.department, sub.id, sub.code, sub.name, st.unit_number, st.unit_title
       ORDER BY b.name ASC, sub.code ASC, st.unit_number ASC`,
      pairParams
    );

    const syllabusCoverage = unitCoverageRes.rows.map((r) => ({
      ...r,
      pending_topics: Math.max(0, r.total_topics - r.covered_topics),
      completion_percent:
        r.total_topics > 0 ? Math.round((r.covered_topics / r.total_topics) * 100) : 0,
    }));

    // 2. Faculty Teaching Hours & Substitution Tallies in Selected Period
    const facFilter = department ? `AND u.department = $3` : '';
    const facParams = department ? [startDate, endDate, department] : [startDate, endDate];

    const facultyAuditRes = await query(
      `SELECT 
         u.id,
         u.name,
         u.faculty_id AS faculty_code,
         u.department,
         u.designation,
         COALESCE((
           SELECT SUM(ts.duration_hours)::float
           FROM schedules sc
           JOIN time_slots ts ON sc.time_slot_id = ts.id
           WHERE sc.faculty_id = u.id
         ), 0) AS scheduled_weekly_hours,
         COALESCE((
           SELECT COUNT(*)::int
           FROM lecture_logs ll
           WHERE ll.faculty_id = u.id
             AND ll.lecture_date BETWEEN $1::date AND $2::date
// draft
