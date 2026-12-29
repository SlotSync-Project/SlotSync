const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{6,100}$/;
const FACULTY_CODE_REGEX = /^[A-Za-z0-9-]{3,30}$/;
const PHONE_REGEX = /^\+?[0-9\s-]{10,16}$/;
const BATCH_NAME_REGEX = /^[A-Za-z0-9-]{2,25}$/;
const SUBJECT_CODE_REGEX = /^[A-Za-z0-9-]{2,20}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function buildResult(errors) {
  const keys = Object.keys(errors);
  return {
    valid: keys.length === 0,
    errors,
    message: keys.length > 0 ? errors[keys[0]] : null,
  };
}

function validateRegistration(body) {
  const errors = {};
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim();
  const password = String(body.password || '');
  const role = String(body.role || '').toLowerCase().trim();
  const department = String(body.department || '').trim();
  const facultyId = body.faculty_id ? String(body.faculty_id).trim() : '';
  const phone = body.phone ? String(body.phone).trim() : '';

  if (name.length < 2 || name.length > 120) {
    errors.name = 'Full name must be between 2 and 120 characters';
  }

  if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid institutional email address';
  }

  if (!PASSWORD_REGEX.test(password)) {
    errors.password = 'Password must be at least 6 characters and include both letters and numbers';
  }

  if (!['admin', 'hod', 'faculty'].includes(role)) {
    errors.role = 'Role must be admin, hod, or faculty';
  }

  if (department.length < 2) {
    errors.department = 'Department name is required (at least 2 characters)';
  }

  if (role === 'faculty' && !facultyId) {
    errors.faculty_id = 'Faculty ID / Employee Code is required for faculty members';
  } else if (facultyId && !FACULTY_CODE_REGEX.test(facultyId)) {
    errors.faculty_id = 'Faculty ID must be 3–30 alphanumeric characters or hyphens (e.g. CSE-FAC-001)';
  }

  if (phone) {
    const digits = phone.replace(/\D/g, '');
    if (!PHONE_REGEX.test(phone) || digits.length < 10 || digits.length > 13) {
      errors.phone = 'Phone number must contain 10–13 digits';
    }
  }

  return buildResult(errors);
}

function validateProfileUpdate(body) {
  const errors = {};
  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (name.length < 2 || name.length > 120) {
      errors.name = 'Full name must be between 2 and 120 characters';
    }
  }

  if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== '') {
    const phone = String(body.phone).trim();
    const digits = phone.replace(/\D/g, '');
    if (!PHONE_REGEX.test(phone) || digits.length < 10 || digits.length > 13) {
      errors.phone = 'Phone number must contain 10–13 digits';
    }
  }

  if (body.newPassword) {
    if (!body.currentPassword) {
      errors.currentPassword = 'Current password is required to set a new password';
    }
    if (!PASSWORD_REGEX.test(String(body.newPassword))) {
      errors.newPassword = 'New password must be at least 6 characters with letters and numbers';
    }
  }

  return buildResult(errors);
}

function validateBatchInput(body) {
  const errors = {};
  const name = String(body.name || '').trim();
  const department = String(body.department || '').trim();
  const classroom = String(body.classroom || '').trim();
  const semester = parseInt(body.semester, 10);
  const studentCount = parseInt(body.student_count || 60, 10);

  if (!BATCH_NAME_REGEX.test(name)) {
    errors.name = 'Batch name must be 2–25 alphanumeric characters or hyphens (e.g. CSE-3A)';
  }
  if (department.length < 2) {
    errors.department = 'Department is required';
  }
  if (classroom.length < 3 || classroom.length > 60) {
    errors.classroom = 'Permanent classroom must be 3–60 characters';
  }
  if (Number.isNaN(semester) || semester < 1 || semester > 12) {
    errors.semester = 'Semester must be between 1 and 12';
  }
  if (Number.isNaN(studentCount) || studentCount < 1 || studentCount > 300) {
    errors.student_count = 'Student strength must be between 1 and 300';
  }

  return buildResult(errors);
}

function validateSubjectInput(body) {
  const errors = {};
  const code = String(body.code || '').trim();
  const name = String(body.name || '').trim();
  const department = String(body.department || '').trim();
  const domain = String(body.domain || '').trim();
  const semester = parseInt(body.semester || 1, 10);
  const weeklyHours = parseInt(body.weekly_hours || 4, 10);

  if (!SUBJECT_CODE_REGEX.test(code)) {
    errors.code = 'Subject code must be 2–20 alphanumeric characters (e.g. CS501)';
  }
  if (name.length < 2) {
    errors.name = 'Subject name must be at least 2 characters';
  }
  if (department.length < 2) {
    errors.department = 'Department is required';
  }
  if (domain.length < 2) {
    errors.domain = 'Subject domain is required for substitute matching';
  }
  if (Number.isNaN(semester) || semester < 1 || semester > 12) {
    errors.semester = 'Semester must be between 1 and 12';
  }
  if (Number.isNaN(weeklyHours) || weeklyHours < 1 || weeklyHours > 12) {
    errors.weekly_hours = 'Weekly hours must be between 1 and 12';
  }

  return buildResult(errors);
}

function validateLeaveInput(body) {
  const errors = {};
  const startDate = String(body.start_date || '').slice(0, 10);
  const endDate = body.end_date ? String(body.end_date).slice(0, 10) : startDate;
  const leaveType = String(body.leave_type || '').toLowerCase().trim();
  const reason = String(body.reason || '').trim();

  if (!DATE_REGEX.test(startDate)) {
    errors.start_date = 'Valid start date (YYYY-MM-DD) is required';
  }
  if (!DATE_REGEX.test(endDate)) {
    errors.end_date = 'Valid end date (YYYY-MM-DD) is required';
  } else if (DATE_REGEX.test(startDate) && endDate < startDate) {
    errors.end_date = 'End date must be on or after start date';
  }

  if (!['planned', 'emergency'].includes(leaveType)) {
    errors.leave_type = 'Leave type must be either planned or emergency';
  }

  if (reason.length < 5 || reason.length > 500) {
    errors.reason = 'Reason must be between 5 and 500 characters';
  }

  return buildResult(errors);
}

function validateLectureLogInput(body) {
  const errors = {};
  const batchId = parseInt(body.batch_id, 10);
  const subjectId = parseInt(body.subject_id, 10);
  const lectureDate = String(body.lecture_date || '').slice(0, 10);
  const remarks = body.remarks ? String(body.remarks).trim() : '';

  if (Number.isNaN(batchId) || batchId <= 0) {
    errors.batch_id = 'Please select a valid batch';
  }
  if (Number.isNaN(subjectId) || subjectId <= 0) {
    errors.subject_id = 'Please select a valid subject';
  }
  if (!DATE_REGEX.test(lectureDate)) {
    errors.lecture_date = 'Valid lecture date (YYYY-MM-DD) is required';
  } else {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    if (lectureDate > today) {
      errors.lecture_date = 'Cannot log a completed lecture for a future date';
    }
  }

  if (remarks.length > 500) {
    errors.remarks = 'Remarks cannot exceed 500 characters';
  }

  return buildResult(errors);
}

function validateSyllabusTopicInput(body) {
  const errors = {};
  const subjectId = parseInt(body.subject_id, 10);
  const unitNumber = parseInt(body.unit_number, 10);
  const unitTitle = String(body.unit_title || '').trim();
  const topicTitle = String(body.topic_title || '').trim();

  if (Number.isNaN(subjectId) || subjectId <= 0) {
    errors.subject_id = 'Valid subject is required';
  }
  if (Number.isNaN(unitNumber) || unitNumber < 1 || unitNumber > 12) {
    errors.unit_number = 'Unit number must be between 1 and 12';
  }
  if (unitTitle.length < 2 || unitTitle.length > 180) {
    errors.unit_title = 'Unit title must be 2–180 characters';
  }
  if (topicTitle.length < 3 || topicTitle.length > 220) {
    errors.topic_title = 'Topic title must be 3–220 characters';
  }

  return buildResult(errors);
}

module.exports = {
  validateRegistration,
  validateProfileUpdate,
  validateBatchInput,
  validateSubjectInput,
  validateLeaveInput,
  validateLectureLogInput,
  validateSyllabusTopicInput,
};
