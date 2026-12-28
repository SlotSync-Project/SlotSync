const jwt = require('jsonwebtoken');
const { query } = require('../config/db');

async function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication token missing or invalid format (Bearer token required)',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'college_ops_jwt_super_secret_key_2026_dev');

    const result = await query(
      `SELECT id, name, email, role, department, faculty_id, designation, subject_domains, phone, is_active, must_change_password, created_at 
       FROM users WHERE id = $1`,
      [decoded.userId]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({
        success: false,
        message: 'User associated with token no longer exists',
      });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Account is deactivated. Please contact your departmental hod.',
      });
    }

    const path = req.originalUrl.split('?')[0];
    if (user.must_change_password && !['/api/auth/me', '/api/auth/profile'].includes(path)) {
      return res.status(403).json({ success: false, message: 'Change your temporary password to continue' });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please log in again.',
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid authentication token',
    });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized: User authentication required',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Access requires ${allowedRoles.join(' or ')} privileges`,
      });
    }

    next();
  };
}

module.exports = {
  verifyToken,
  requireRole,
};
