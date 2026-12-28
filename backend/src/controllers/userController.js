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

    const usersResult = await query(
      `SELECT id, name, email, role, department, faculty_id, designation, subject_domains, phone, is_active, created_at, updated_at
       FROM users
       ${whereClause}
       ORDER BY created_at DESC`,
      values
    );

    // Get aggregated statistics for the Admin Dashboard
    const statsResult = await query(`
      SELECT 
        COUNT(*) AS total_users,
        COUNT(*) FILTER (WHERE role = 'faculty') AS total_faculty,
        COUNT(*) FILTER (WHERE role = 'hod') AS total_hods,
        COUNT(*) FILTER (WHERE role = 'admin') AS total_admins,
        COUNT(*) FILTER (WHERE is_active = true) AS active_users,
        COUNT(*) FILTER (WHERE is_active = false) AS inactive_users,
        COUNT(DISTINCT department) AS total_departments
      FROM users
      ${req.user.role === 'hod' ? "WHERE role = 'faculty'" : ''}
    `);

    // Get unique departments for filter dropdown
    const deptResult = await query(`
      SELECT DISTINCT department FROM users WHERE department IS NOT NULL AND department != '' ORDER BY department ASC
    `);

    return res.status(200).json({
      success: true,
      data: usersResult.rows,
      stats: statsResult.rows[0],
      departments: deptResult.rows.map((r) => r.department),
    });
  } catch (err) {
    console.error('Get All Users Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve users',
      error: err.message,
    });
  }
}

async function updateUserStatus(req, res) {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    if (parseInt(id, 10) === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Administrators cannot deactivate their own account',
      });
    }

    if (typeof is_active !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'Field "is_active" must be a boolean (true or false)',
      });
    }

    const result = await query(
      `UPDATE users 
       SET is_active = $1, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $2 
       RETURNING id, name, email, role, is_active`,
      [is_active, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    if (!is_active) await releaseDuties(id);

    return res.status(200).json({
      success: true,
      message: `User account ${is_active ? 'activated' : 'deactivated'} successfully`,
      user: result.rows[0],
    });
  } catch (err) {
    console.error('Update Status Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update user status',
      error: err.message,
    });
  }
}

async function updateUser(req, res) {
  try {
    const { id } = req.params;
    const { name, department, designation, subject_domains, role, phone, faculty_id } = req.body;

    const existingUser = await query(`SELECT id FROM users WHERE id = $1`, [id]);
    if (existingUser.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Check unique faculty_id if being updated
    if (faculty_id) {
      const idCheck = await query(
        `SELECT id FROM users WHERE LOWER(faculty_id) = $1 AND id != $2`,
        [faculty_id.toLowerCase().trim(), id]
      );
      if (idCheck.rowCount > 0) {
        return res.status(409).json({
          success: false,
          message: 'Faculty ID is already in use by another user',
        });
      }
    }

    if (role && !['admin', 'hod', 'faculty'].includes(role.toLowerCase().trim())) {
      return res.status(400).json({
        success: false,
        message: 'Role must be admin, hod, or faculty',
      });
    }

    if (req.user.role === 'hod' && role && role.toLowerCase().trim() !== 'faculty') {
      return res.status(403).json({ success: false, message: 'HOD cannot change roles' });
    }
    if (phone && !/^\+?\d{10,13}$/.test(String(phone).replace(/[\s-]/g, ''))) {
      return res.status(400).json({ success: false, message: 'Phone number must be 10 to 13 digits' });
    }

    const domainsArray = subject_domains !== undefined ? normalizeDomains(subject_domains) : null;

    const result = await query(
      `UPDATE users 
       SET 
         name = COALESCE($1, name),
         department = COALESCE($2, department),
         designation = COALESCE($3, designation),
         subject_domains = COALESCE($4, subject_domains),
         role = COALESCE($5, role),
         phone = COALESCE($6, phone),
         faculty_id = COALESCE($7, faculty_id),
         updated_at = CURRENT_TIMESTAMP
       WHERE id = $8
       RETURNING id, name, email, role, department, faculty_id, designation, subject_domains, phone, is_active, updated_at`,
      [
        name ? name.trim() : null,
        department ? department.trim() : null,
        designation ? designation.trim() : null,
        domainsArray,
        role ? role.toLowerCase().trim() : null,
        phone ? phone.trim() : null,
        faculty_id ? faculty_id.trim() : null,
        id,
      ]
    );

    return res.status(200).json({
      success: true,
      message: 'User updated successfully',
      user: result.rows[0],
    });
  } catch (err) {
    console.error('Update User Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update user',
      error: err.message,
    });
  }
}

// Accounts are never hard-deleted, so lecture logs and leave history survive
async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    if (parseInt(id, 10) === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own account' });
    }
    const result = await query(
      `UPDATE users SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING name`,
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    await releaseDuties(id);
    return res.status(200).json({ success: true, message: `User "${result.rows[0].name}" deactivated` });
  } catch (err) {
    console.error('Deactivate User Error:', err);
    return res.status(500).json({ success: false, message: 'Failed to deactivate user' });
  }
}

module.exports = {
  getAllUsers,
  updateUserStatus,
  updateUser,
  deleteUser,
};
