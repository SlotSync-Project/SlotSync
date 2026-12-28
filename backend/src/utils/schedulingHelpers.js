const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ALL_WEEK_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function getDayOfWeek(dateStr) {
  const clean = String(dateStr).slice(0, 10);
  const date = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return ALL_WEEK_DAYS[date.getUTCDay()];
}

function expandDateRange(startDate, endDate, maxDays = 31) {
  const start = new Date(`${String(startDate).slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${String(endDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }

  const dates = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < maxDays) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

async function getDepartmentDailyCap(department, queryFn) {
  const res = await queryFn(
    `SELECT department, max_daily_hours
     FROM department_settings
     WHERE department = $1 OR department = 'DEFAULT'`,
    [department || 'DEFAULT']
  );

  const exact = res.rows.find((r) => r.department === department);
  if (exact) return parseFloat(exact.max_daily_hours);

  const fallback = res.rows.find((r) => r.department === 'DEFAULT');
  if (fallback) return parseFloat(fallback.max_daily_hours);

  return 4.0;
}

function doesDomainMatch(facultyDomains, subjectDomain, subjectName = '') {
  if (!Array.isArray(facultyDomains) || facultyDomains.length === 0) {
    return { matched: false, matchedDomain: null };
  }

  const targetDomain = String(subjectDomain || '').toLowerCase().trim();
  const targetName = String(subjectName || '').toLowerCase().trim();

  for (const dom of facultyDomains) {
    const d = String(dom || '').toLowerCase().trim();
    if (!d) continue;
    if (
      (targetDomain && (d === targetDomain || d.includes(targetDomain) || targetDomain.includes(d))) ||
      (targetName && (d === targetName || d.includes(targetName) || targetName.includes(d)))
    ) {
      return { matched: true, matchedDomain: dom };
    }
  }

  return { matched: false, matchedDomain: null };
}

// College runs on Indian time, whatever timezone the server is in
function todayIST() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

module.exports = {
  todayIST,
  DAYS_OF_WEEK,
  getDayOfWeek,
  expandDateRange,
  getDepartmentDailyCap,
  doesDomainMatch,
};
