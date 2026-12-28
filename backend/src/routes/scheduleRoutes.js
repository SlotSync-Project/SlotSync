const express = require('express');
const router = express.Router();
const {
  getMetadata,
  createBatch,
  deleteBatch,
  createSubject,
  deleteSubject,
  updateDailyCap,
  getSchedules,
  checkFacultyAvailability,
  createSchedule,
  deleteSchedule,
} = require('../controllers/scheduleController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

router.use(verifyToken);

// Accessible to Admin, HOD, and Faculty
router.get('/metadata', getMetadata);
router.get('/', getSchedules);
router.get('/availability', requireRole('admin', 'hod'), checkFacultyAvailability);

// Admin & HOD schedule management routes
router.post('/batches', requireRole('admin', 'hod'), createBatch);
router.delete('/batches/:id', requireRole('admin', 'hod'), deleteBatch);

router.post('/subjects', requireRole('admin', 'hod'), createSubject);
router.delete('/subjects/:id', requireRole('admin', 'hod'), deleteSubject);

router.put('/settings/daily-cap', requireRole('admin', 'hod'), updateDailyCap);

router.post('/', requireRole('admin', 'hod'), createSchedule);
router.delete('/:id', requireRole('admin', 'hod'), deleteSchedule);

module.exports = router;
