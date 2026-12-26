const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const { validateRegistration, validateProfileUpdate } = require('../utils/validators');

function generateToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role, email: user.email },
    process.env.JWT_SECRET || 'college_ops_jwt_super_secret_key_2026_dev',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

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

async function register(req, res) {
  try {
    const {
      name,
      email,
      password,
      role,
      department,
      faculty_id,
      designation,
      subject_domains,
      phone,
    } = req.body;

    const validation = validateRegistration(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors,
      });
    }

    const normalizedRole = role.toLowerCase().trim();

    const normalizedEmail = email.toLowerCase().trim();

    if (req.user.role === 'hod' && normalizedRole !== 'faculty') {
      return res.status(403).json({ success: false, message: 'HOD can create faculty accounts only' });
    }

    // Check if email already exists
    const emailCheck = await query(`SELECT id FROM users WHERE LOWER(email) = $1`, [normalizedEmail]);
    if (emailCheck.rowCount > 0) {
      return res.status(409).json({
        success: false,
        message: 'A user with this email address already exists',
      });
    }

    // Check faculty_id uniqueness if provided
    let cleanFacultyId = faculty_id ? String(faculty_id).trim() : null;
    if (normalizedRole === 'faculty' && !cleanFacultyId) {
      return res.status(400).json({
        success: false,
        message: 'Faculty ID / Employee Code is required for faculty members',
      });
    }

    if (cleanFacultyId) {
      const idCheck = await query(`SELECT id FROM users WHERE LOWER(faculty_id) = $1`, [
        cleanFacultyId.toLowerCase(),
      ]);
      if (idCheck.rowCount > 0) {
        return res.status(409).json({
          success: false,
          message: 'A faculty member with this Faculty ID already exists',
        });
      }
    }

    const domainsArray = normalizeDomains(subject_domains);

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const insertResult = await query(
      `INSERT INTO users 
       (name, email, password_hash, role, department, faculty_id, designation, subject_domains, phone, is_active, must_change_password)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE)
       RETURNING id, name, email, role, department, faculty_id, designation, subject_domains, phone, is_active, created_at`,
      [
        name.trim(),
        normalizedEmail,
        passwordHash,
        normalizedRole,
        department.trim(),
        cleanFacultyId,
        designation ? designation.trim() : null,
        domainsArray,
        phone ? phone.trim() : null,
        true,
      ]
    );

    const newUser = insertResult.rows[0];
    return res.status(201).json({
      success: true,
      message: 'Account created. The user must change the password at first login.',
      user: newUser,
    });
  } catch (err) {
    console.error('Registration Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error during registration',
      error: err.message,
    });
  }
}

async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const result = await query(
      `SELECT id, name, email, password_hash, role, department, faculty_id, designation, subject_domains, phone, is_active, must_change_password, created_at 
       FROM users WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Account is deactivated. Please contact your administrator/HOD.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // Remove password_hash from response
    delete user.password_hash;

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user,
    });
  } catch (err) {
    console.error('Login Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Server error during login',
      error: err.message,
    });
  }
}

async function getMe(req, res) {
  try {
    return res.status(200).json({
      success: true,
      user: req.user,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve user profile',
    });
  }
}

async function updateProfile(req, res) {
  try {
    const { name, phone, designation, subject_domains, currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    const validation = validateProfileUpdate(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
        errors: validation.errors,
      });
    }

    const fields = [];
    const values = [];
    let idx = 1;

    if (name) {
      fields.push(`name = $${idx++}`);
      values.push(name.trim());
    }

    if (phone !== undefined) {
      fields.push(`phone = $${idx++}`);
      values.push(phone ? phone.trim() : null);
    }

    if (designation !== undefined) {
      fields.push(`designation = $${idx++}`);
      values.push(designation ? designation.trim() : null);
    }

    if (subject_domains !== undefined) {
      fields.push(`subject_domains = $${idx++}`);
      values.push(normalizeDomains(subject_domains));
    }

    // If changing password
    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({
          success: false,
          message: 'Current password is required to set a new password',
        });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'New password must be at least 6 characters long',
        });
      }

      const passCheck = await query(`SELECT password_hash FROM users WHERE id = $1`, [userId]);
      const isMatch = await bcrypt.compare(currentPassword, passCheck.rows[0].password_hash);
      if (!isMatch) {
        return res.status(400).json({
          success: false,
          message: 'Current password does not match',
        });
      }

      const salt = await bcrypt.genSalt(10);
      const newHash = await bcrypt.hash(newPassword, salt);
      if (newPassword === currentPassword) {
        return res.status(400).json({ success: false, message: 'New password must be different from the current one' });
      }
      fields.push('must_change_password = FALSE');
      fields.push(`password_hash = $${idx++}`);
      values.push(newHash);
    }

    fields.push(`updated_at = CURRENT_TIMESTAMP`);

    values.push(userId);
    const updateQuery = `
      UPDATE users 
      SET ${fields.join(', ')}
      WHERE id = $${idx}
      RETURNING id, name, email, role, department, faculty_id, designation, subject_domains, phone, is_active, must_change_password, updated_at
    `;

    const result = await query(updateQuery, values);

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      user: result.rows[0],
    });
  } catch (err) {
    console.error('Update Profile Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update profile',
      error: err.message,
    });
  }
}

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
};
