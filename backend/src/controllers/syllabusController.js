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
