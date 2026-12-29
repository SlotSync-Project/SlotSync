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
