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
// draft
