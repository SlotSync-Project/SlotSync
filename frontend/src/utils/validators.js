const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{6,100}$/;
const FACULTY_CODE_REGEX = /^[A-Za-z0-9-]{3,30}$/;
const PHONE_REGEX = /^\+?[0-9\s-]{10,16}$/;
const BATCH_NAME_REGEX = /^[A-Za-z0-9-]{2,25}$/;
const SUBJECT_CODE_REGEX = /^[A-Za-z0-9-]{2,20}$/;

export function validateLoginForm({ email, password }) {
  const errors = {};
  if (!EMAIL_REGEX.test(String(email || '').trim())) {
    errors.email = 'Enter a valid email address';
  }
  if (!password || String(password).length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }
  return errors;
}

export function validateRegistrationForm({
  name,
  email,
  password,
  role,
  department,
  customDept,
  facultyId,
  phone,
}) {
  const errors = {};
  if (!name || name.trim().length < 2) {
    errors.name = 'Full name must be at least 2 characters';
  }
  if (!EMAIL_REGEX.test(String(email || '').trim())) {
    errors.email = 'Enter a valid institutional email address';
  }
  if (!PASSWORD_REGEX.test(String(password || ''))) {
    errors.password = 'Password needs 6+ characters with at least 1 letter and 1 number';
  }
  const finalDept = department === 'OTHER' ? String(customDept || '').trim() : department;
  if (!finalDept || finalDept.length < 2) {
    errors.department = 'Please select or enter a department';
  }
  if (role === 'faculty' && !String(facultyId || '').trim()) {
    errors.facultyId = 'Faculty ID is required for faculty accounts';
  } else if (facultyId && !FACULTY_CODE_REGEX.test(facultyId.trim())) {
    errors.facultyId = 'Use 3–30 alphanumeric characters or hyphens (e.g. CSE-FAC-001)';
  }
  if (phone && phone.trim()) {
    const digits = phone.replace(/\D/g, '');
    if (!PHONE_REGEX.test(phone.trim()) || digits.length < 10 || digits.length > 13) {
      errors.phone = 'Enter a valid 10–13 digit phone number';
    }
  }
  return errors;
}

export function validateProfileForm({ name, phone, currentPassword, newPassword, confirmPassword }) {
  const errors = {};
  if (!name || name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters';
  }
  if (phone && phone.trim()) {
    const digits = phone.replace(/\D/g, '');
    if (!PHONE_REGEX.test(phone.trim()) || digits.length < 10 || digits.length > 13) {
      errors.phone = 'Enter a valid 10–13 digit phone number';
    }
  }
  if (newPassword) {
    if (!currentPassword) {
      errors.currentPassword = 'Enter your current password';
    }
    if (!PASSWORD_REGEX.test(newPassword)) {
      errors.newPassword = 'New password needs 6+ chars with letters and numbers';
    }
    if (newPassword !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }
  }
  return errors;
}

export function validateBatchForm({ name, classroom, department, semester, student_count }) {
  const errors = {};
  if (!BATCH_NAME_REGEX.test(String(name || '').trim())) {
    errors.name = 'Batch code must be 2–25 alphanumeric/hyphen chars (e.g. CSE-3A)';
  }
  if (!classroom || classroom.trim().length < 3) {
    errors.classroom = 'Permanent classroom must be at least 3 characters';
  }
  if (!department || department.trim().length < 2) {
    errors.department = 'Department is required';
  }
  const sem = parseInt(semester, 10);
  if (Number.isNaN(sem) || sem < 1 || sem > 12) {
    errors.semester = 'Semester must be 1–12';
  }
  const count = parseInt(student_count, 10);
  if (Number.isNaN(count) || count < 1 || count > 300) {
    errors.student_count = 'Student strength must be 1–300';
  }
  return errors;
}

export function validateSubjectForm({ code, name, domain, department, semester, weekly_hours }) {
  const errors = {};
  if (!SUBJECT_CODE_REGEX.test(String(code || '').trim())) {
    errors.code = 'Subject code must be 2–20 alphanumeric chars (e.g. CS501)';
  }
  if (!name || name.trim().length < 2) {
    errors.name = 'Subject name is required';
  }
  if (!domain || domain.trim().length < 2) {
    errors.domain = 'Domain tag is required';
  }
  if (!department || department.trim().length < 2) {
    errors.department = 'Department is required';
  }
  const sem = parseInt(semester, 10);
  if (Number.isNaN(sem) || sem < 1 || sem > 12) {
    errors.semester = 'Semester must be 1–12';
  }
  const hrs = parseInt(weekly_hours, 10);
  if (Number.isNaN(hrs) || hrs < 1 || hrs > 12) {
    errors.weekly_hours = 'Weekly hours must be 1–12';
  }
  return errors;
}

export function validateLeaveForm({ start_date, end_date, reason }) {
  const errors = {};
  if (!start_date) {
    errors.start_date = 'Start date is required';
  }
  if (!end_date) {
    errors.end_date = 'End date is required';
  } else if (start_date && end_date < start_date) {
    errors.end_date = 'End date cannot be before start date';
  }
  const cleanReason = String(reason || '').trim();
  if (cleanReason.length < 5 || cleanReason.length > 500) {
    errors.reason = 'Reason must be between 5 and 500 characters';
  }
  return errors;
}

export function validateLectureLogForm({ batch_id, subject_id, lecture_date, remarks }) {
  const errors = {};
  if (!batch_id) {
    errors.batch_id = 'Select a batch';
  }
  if (!subject_id) {
    errors.subject_id = 'Select a subject';
  }
  if (!lecture_date) {
    errors.lecture_date = 'Lecture date is required';
  } else {
    const today = new Date().toISOString().slice(0, 10);
    if (lecture_date > today) {
      errors.lecture_date = 'Cannot log a completed lecture for a future date';
    }
  }
  if (remarks && remarks.length > 500) {
    errors.remarks = 'Remarks cannot exceed 500 characters';
  }
  return errors;
}

export function validateTopicForm({ unit_number, unit_title, topic_title }) {
  const errors = {};
  const unit = parseInt(unit_number, 10);
  if (Number.isNaN(unit) || unit < 1 || unit > 12) {
    errors.unit_number = 'Unit number must be 1–12';
  }
  if (!unit_title || unit_title.trim().length < 2) {
    errors.unit_title = 'Unit title must be at least 2 characters';
  }
  if (!topic_title || topic_title.trim().length < 3) {
    errors.topic_title = 'Topic title must be at least 3 characters';
  }
  return errors;
}
