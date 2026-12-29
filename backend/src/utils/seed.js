const bcrypt = require('bcryptjs');
const { pool, query, initDB } = require('../config/db');

function getNextWeekdayDate(targetDayIndex) {
  // 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  const d = new Date();
  const diff = (targetDayIndex - d.getUTCDay() + 7) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function getPastDate(daysAgo) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

async function seed() {
  console.log('--- Starting Complete Seed (M1–M6) ---');
  const dbReady = await initDB();
  if (!dbReady) {
    console.error('Cannot seed: Database is not ready.');
    process.exit(1);
  }

  try {
    const salt = await bcrypt.genSalt(10);
    const defaultPasswordHash = await bcrypt.hash('Password@123', salt);

    const legacyEmails = [
      'grace.hopper@college.edu',
      'john.vonneumann@college.edu',
      'ada.lovelace@college.edu',
      'barbara.liskov@college.edu',
      'tim.bernerslee@college.edu',
      'dennis.ritchie@college.edu',
    ];
    await query(`DELETE FROM users WHERE email = ANY($1::text[])`, [legacyEmails]);

    // 1. Users: 1 System Admin + 1 HOD + 6 Indian Faculty Members
    const users = [
      {
        name: 'Vaishnavi (System Admin)',
        email: 'admin@college.edu',
        password_hash: defaultPasswordHash,
        role: 'admin',
        department: 'Administration',
        faculty_id: 'SYS-ADM-001',
        designation: 'Platform Administrator',
        subject_domains: [],
        phone: '+91 98201 44500',
        is_active: true,
      },
      {
        name: 'Dr. Arvind Deshmukh',
        email: 'hod@college.edu',
        password_hash: defaultPasswordHash,
        role: 'hod',
        department: 'Computer Science & Engineering',
        faculty_id: 'CSE-CRD-001',
        designation: 'Head of Department',
        subject_domains: ['Theory of Computation', 'Artificial Intelligence', 'Algorithms'],
        phone: '+91 98201 44510',
        is_active: true,
      },
      {
        name: 'Prof. Ananya Sharma',
// draft
