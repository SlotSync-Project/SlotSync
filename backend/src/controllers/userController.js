const { query } = require('../config/db');

function normalizeDomains(domains) {
  if (Array.isArray(domains)) {
    return domains.map((d) => String(d).trim()).filter(Boolean);
  }
  if (typeof domains === 'string') {
    return domains
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);
  }
  return [];
}

async function releaseDuties(userId) {
  await query(
    `UPDATE substitutions SET substitute_faculty_id = NULL, status = 'unassigned', updated_at = CURRENT_TIMESTAMP
     WHERE substitute_faculty_id = $1 AND substitution_date >= CURRENT_DATE`,
    [userId]
  );
}

async function getAllUsers(req, res) {
  try {
    const { department, search } = req.query;
    const role = req.user.role === 'hod' ? 'faculty' : req.query.role;

    const conditions = [];
    const values = [];
    let idx = 1;

    if (role && role !== 'all') {
      conditions.push(`role = $${idx++}`);
      values.push(role.toLowerCase().trim());
    }

    if (department && department !== 'all') {
      conditions.push(`department = $${idx++}`);
      values.push(department.trim());
    }

    if (search) {
      conditions.push(`(
        LOWER(name) LIKE $${idx} OR 
        LOWER(email) LIKE $${idx} OR 
        LOWER(COALESCE(faculty_id, '')) LIKE $${idx}
      )`);
      values.push(`%${search.toLowerCase().trim()}%`);
      idx++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

