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
// draft
