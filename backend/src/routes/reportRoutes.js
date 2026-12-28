const express = require('express');
const router = express.Router();
const { getAuditReport } = require('../controllers/reportController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

router.use(verifyToken);
router.use(requireRole('admin', 'hod'));

router.get('/audit', getAuditReport);

module.exports = router;
