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
