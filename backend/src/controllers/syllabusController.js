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
