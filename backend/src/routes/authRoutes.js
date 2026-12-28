const express = require('express');
const router = express.Router();
const { register, login, getMe, updateProfile } = require('../controllers/authController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

// Public routes
router.post('/login', login);

// Accounts are created by Admin (any role) or HOD (faculty only)
router.post('/register', verifyToken, requireRole('admin', 'hod'), register);

// Protected routes (any authenticated user)
router.get('/me', verifyToken, getMe);
router.put('/profile', verifyToken, updateProfile);

module.exports = router;
