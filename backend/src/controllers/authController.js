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
