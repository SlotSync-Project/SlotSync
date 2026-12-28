const express = require('express');
const router = express.Router();
const {
  createLeave,
  getLeavesDashboard,
  reviewLeave,
  getRecommendations,
  assignSubstitute,
  respondToSubstitution,
  cancelLeave,
} = require('../controllers/leaveController');
const { verifyToken, requireRole } = require('../middleware/authMiddleware');

router.use(verifyToken);

// Faculty views own leaves & incoming duties; HOD/Admin views all
router.get('/', getLeavesDashboard);
router.post('/', requireRole('faculty'), createLeave);
router.put('/:id/cancel', cancelLeave);

// HOD only: Approve or reject leaves & allot substitutes
router.put('/:id/review', requireRole('hod'), reviewLeave);
router.get('/substitutions/:subId/recommendations', requireRole('hod'), getRecommendations);
router.post('/substitutions/:subId/assign', requireRole('hod'), assignSubstitute);

// Allotted substitute faculty acknowledges or declines
router.put('/substitutions/:subId/respond', respondToSubstitution);

module.exports = router;
