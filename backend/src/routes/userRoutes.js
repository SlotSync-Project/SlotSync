const express = require('express');
const router = express.Router();
const { query } = require('../config/db');
const {
  getAllUsers,
  updateUserStatus,
  updateUser,
  deleteUser,
} = require('../controllers/userController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

// All routes here are restricted to Administrators / HODs
router.use(verifyToken);
router.use(requireRole('admin', 'hod'));

// HOD may manage faculty accounts only
router.param('id', async (req, res, next, id) => {
  if (req.user.role !== 'hod') return next();
  try {
    const r = await query('SELECT role FROM users WHERE id = $1', [id]);
    if (r.rowCount && r.rows[0].role !== 'faculty') {
      return res.status(403).json({ success: false, message: 'HOD can manage faculty accounts only' });
    }
    next();
  } catch (err) {
    next(err);
  }
});

router.get('/', getAllUsers);
router.put('/:id', updateUser);
router.put('/:id/status', updateUserStatus);
router.delete('/:id', deleteUser);

module.exports = router;
