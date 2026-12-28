const express = require('express');
const router = express.Router();
const {
  getAssignments,
  getChecklist,
  addSyllabusTopic,
  deleteSyllabusTopic,
  toggleTopicCompletion,
  getLectureLogs,
  createLectureLog,
  getWorkloadOverview,
} = require('../controllers/syllabusController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

router.use(verifyToken);

router.get('/assignments', getAssignments);
router.get('/checklist', getChecklist);
router.post('/toggle-topic', toggleTopicCompletion);

router.get('/logs', getLectureLogs);
router.post('/logs', createLectureLog);

router.get('/workload-overview', getWorkloadOverview);

// HOD / Admin syllabus management
router.post('/topics', requireRole('admin', 'hod'), addSyllabusTopic);
router.delete('/topics/:id', requireRole('admin', 'hod'), deleteSyllabusTopic);

module.exports = router;
