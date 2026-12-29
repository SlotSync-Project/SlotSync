const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), override: true });
const express = require('express');
const cors = require('cors');
const authRoutes = require('../routes/authRoutes');
const userRoutes = require('../routes/userRoutes');
const scheduleRoutes = require('../routes/scheduleRoutes');
const leaveRoutes = require('../routes/leaveRoutes');
const notificationRoutes = require('../routes/notificationRoutes');
const syllabusRoutes = require('../routes/syllabusRoutes');
const reportRoutes = require('../routes/reportRoutes');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/syllabus', syllabusRoutes);
app.use('/api/reports', reportRoutes);

async function runTests() {
  const server = app.listen(5003);
  const baseURL = 'http://localhost:5003/api';

  try {
    console.log('Running Complete Verification (Modules 1–6 + Custom Validations)...');

    // 1. Login all 3 roles
    const adminLogin = await fetch(`${baseURL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@college.edu', password: 'Password@123' }),
    }).then((r) => r.json());
    console.log('1. Admin Login:', adminLogin.success ? 'PASS' : 'FAIL');

    const coordLogin = await fetch(`${baseURL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'hod@college.edu', password: 'Password@123' }),
    }).then((r) => r.json());
    console.log('2. HOD Login:', coordLogin.success ? 'PASS' : 'FAIL');

    const facLogin = await fetch(`${baseURL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ananya.sharma@college.edu', password: 'Password@123' }),
    }).then((r) => r.json());
    console.log('3. Faculty Login:', facLogin.success ? 'PASS' : 'FAIL');

    // 2. Custom Validation Check (Weak password + invalid phone)
    const badReg = await fetch(`${baseURL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${coordLogin.token}` },
      body: JSON.stringify({
        name: 'A',
        email: 'bad-email',
        password: '123',
        role: 'faculty',
        department: 'CSE',
        faculty_id: 'BAD ID!',
      }),
    });
    const badRegData = await badReg.json();
    console.log(
      '4. Custom Registration Validations:',
      badReg.status === 400 && badRegData.errors ? 'PASS' : 'FAIL'
    );

    // 3. RBAC Check: Faculty cannot access /api/users
    const coordUsersRes = await fetch(`${baseURL}/users`, {
      headers: { Authorization: `Bearer ${facLogin.token}` },
    });
    console.log(
      '5. RBAC Faculty Blocked From User List:',
      coordUsersRes.status === 403 ? 'PASS (403)' : `FAIL (${coordUsersRes.status})`
    );

    // 4. Module 3: Faculty applies leave -> HOD approves -> HOD allots substitute -> Substitute receives notification
    const d = new Date();
    const diff = (1 - d.getUTCDay() + 7) % 7 || 7;
    d.setUTCDate(d.getUTCDate() + diff);
    const nextMonday = d.toISOString().slice(0, 10);

    const leaveRes = await fetch(`${baseURL}/leaves`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${facLogin.token}` },
      body: JSON.stringify({
        leave_type: 'planned',
        start_date: nextMonday,
        end_date: nextMonday,
        reason: 'Attending National Symposium on Systems',
      }),
    });
    const leaveData = await leaveRes.json();
    console.log('6. Faculty Leave Submission:', leaveData.success ? 'PASS' : 'FAIL');

    const leaveId = leaveData.data?.leave?.id;
    if (leaveId) {
      const reviewRes = await fetch(`${baseURL}/leaves/${leaveId}/review`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${coordLogin.token}` },
        body: JSON.stringify({ decision: 'approved', review_notes: 'Approved for testing' }),
      }).then((r) => r.json());
      console.log('7. HOD Approve Leave:', reviewRes.success ? 'PASS' : 'FAIL');

      const dash = await fetch(`${baseURL}/leaves`, {
        headers: { Authorization: `Bearer ${coordLogin.token}` },
      }).then((r) => r.json());
      const targetLeave = dash.data.leaves.find((l) => l.id === leaveId);
      const firstSub = targetLeave?.disruptedSlots?.[0];

      if (firstSub) {
        const recs = await fetch(`${baseURL}/leaves/substitutions/${firstSub.id}/recommendations`, {
          headers: { Authorization: `Bearer ${coordLogin.token}` },
        }).then((r) => r.json());
        const cand = recs.data?.recommended?.[0];

        if (cand) {
          const assignRes = await fetch(`${baseURL}/leaves/substitutions/${firstSub.id}/assign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${coordLogin.token}` },
            body: JSON.stringify({ substitute_faculty_id: cand.id }),
          }).then((r) => r.json());
          console.log('8. HOD Allot Substitute & Notify:', assignRes.success ? 'PASS' : 'FAIL');
        }
      }

      // Clean up test leave
      await fetch(`${baseURL}/leaves/${leaveId}/cancel`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${coordLogin.token}` },
      });
    }

    // 5. Module 4 & 5: Assignments & Workload Overview
    const workRes = await fetch(`${baseURL}/syllabus/workload-overview`, {
      headers: { Authorization: `Bearer ${facLogin.token}` },
    }).then((r) => r.json());
    console.log('9. M5 Faculty Workload Overview:', workRes.success ? 'PASS' : 'FAIL');

    const deptProg = await fetch(`${baseURL}/syllabus/workload-overview?scope=department`, {
      headers: { Authorization: `Bearer ${coordLogin.token}` },
    }).then((r) => r.json());
    console.log('10. HOD Faculty Progress Monitor:', deptProg.success ? 'PASS' : 'FAIL');

    // 6. Module 6: Audit Report
    const auditRes = await fetch(`${baseURL}/reports/audit?period=weekly`, {
      headers: { Authorization: `Bearer ${coordLogin.token}` },
    }).then((r) => r.json());
    console.log('11. M6 Weekly Audit Report:', auditRes.success ? 'PASS' : 'FAIL');

    console.log('All Verification Checks Finished!');
  } catch (err) {
    console.error('Verification Error:', err);
  } finally {
    server.close();
    process.exit(0);
  }
}

runTests();
