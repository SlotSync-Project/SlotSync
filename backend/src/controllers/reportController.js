const { query } = require('../config/db');

function resolveDateRange(period, startDate, endDate) {
  const today = new Date();
  const cleanEnd = endDate
    ? String(endDate).slice(0, 10)
    : today.toISOString().slice(0, 10);

  if (startDate) {
    return {
      startDate: String(startDate).slice(0, 10),
      endDate: cleanEnd,
    };
  }

  const endObj = new Date(`${cleanEnd}T00:00:00Z`);
  const startObj = new Date(endObj);
  if (period === 'monthly') {
    startObj.setUTCDate(startObj.getUTCDate() - 29);
  } else {
    startObj.setUTCDate(startObj.getUTCDate() - 6);
  }

  return {
    startDate: startObj.toISOString().slice(0, 10),
    endDate: cleanEnd,
  };
}

async function getAuditReport(req, res) {
  try {
    const period = req.query.period === 'monthly' ? 'monthly' : 'weekly';
    const department = req.query.department && req.query.department !== 'all' ? req.query.department.trim() : null;
    const { startDate, endDate } = resolveDateRange(period, req.query.start_date, req.query.end_date);

    if (endDate < startDate) {
      return res.status(400).json({
        success: false,
        message: 'End date must be on or after start date',
      });
    }

    // 1. Unit-wise Syllabus Coverage per Batch & Subject
    const deptFilterPair = department ? `WHERE b.department = $1` : '';
    const pairParams = department ? [department] : [];
