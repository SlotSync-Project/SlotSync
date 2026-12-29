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
        email: 'ananya.sharma@college.edu',
        password_hash: defaultPasswordHash,
        role: 'faculty',
        department: 'Computer Science & Engineering',
        faculty_id: 'CSE-FAC-001',
        designation: 'Associate Professor',
        subject_domains: ['Compilers', 'Programming Languages', 'Operating Systems'],
        phone: '+91 98201 44511',
        is_active: true,
      },
      {
        name: 'Dr. Vikramaditya Nair',
        email: 'vikram.nair@college.edu',
        password_hash: defaultPasswordHash,
        role: 'faculty',
        department: 'Computer Science & Engineering',
        faculty_id: 'CSE-FAC-002',
        designation: 'Professor',
        subject_domains: ['Computer Architecture', 'Discrete Mathematics', 'Database Systems', 'Operating Systems'],
        phone: '+91 98201 44512',
        is_active: true,
      },
      {
        name: 'Prof. Sneha Iyer',
        email: 'sneha.iyer@college.edu',
        password_hash: defaultPasswordHash,
        role: 'faculty',
        department: 'Computer Science & Engineering',
        faculty_id: 'CSE-FAC-003',
        designation: 'Associate Professor',
        subject_domains: ['Operating Systems', 'Software Engineering', 'Compilers'],
        phone: '+91 98201 44513',
        is_active: true,
      },
      {
        name: 'Prof. Rohan Kulkarni',
        email: 'rohan.kulkarni@college.edu',
        password_hash: defaultPasswordHash,
        role: 'faculty',
        department: 'Computer Science & Engineering',
        faculty_id: 'CSE-FAC-004',
        designation: 'Assistant Professor',
        subject_domains: ['Operating Systems', 'Computer Networks', 'Database Systems'],
        phone: '+91 98201 44514',
        is_active: true,
      },
      {
        name: 'Prof. Priya Chatterjee',
        email: 'priya.chatterjee@college.edu',
        password_hash: defaultPasswordHash,
        role: 'faculty',
        department: 'Information Technology',
        faculty_id: 'IT-FAC-001',
        designation: 'Assistant Professor',
        subject_domains: ['Data Structures', 'Algorithms', 'Web Technologies'],
        phone: '+91 98201 44515',
        is_active: true,
      },
      {
        name: 'Dr. Karthik Subramanian',
        email: 'karthik.s@college.edu',
        password_hash: defaultPasswordHash,
        role: 'faculty',
        department: 'Information Technology',
        faculty_id: 'IT-FAC-002',
        designation: 'Professor',
        subject_domains: ['Web Technologies', 'Computer Networks', 'Database Systems'],
        phone: '+91 98201 44516',
        is_active: true,
      },
    ];

    for (const u of users) {
      const existing = await query(`SELECT id FROM users WHERE email = $1`, [u.email]);
      if (existing.rowCount === 0) {
        await query(
          `INSERT INTO users 
           (name, email, password_hash, role, department, faculty_id, designation, subject_domains, phone, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            u.name,
            u.email,
            u.password_hash,
            u.role,
            u.department,
            u.faculty_id,
            u.designation,
            u.subject_domains,
            u.phone,
            u.is_active,
          ]
        );
        console.log(`[Seed] Created ${u.role}: ${u.name} (${u.email})`);
      } else {
        await query(
          `UPDATE users
           SET name = $1, role = $2, department = $3, faculty_id = $4, designation = $5, subject_domains = $6, phone = $7
           WHERE email = $8`,
          [u.name, u.role, u.department, u.faculty_id, u.designation, u.subject_domains, u.phone, u.email]
        );
      }
    }

    // 2. Time Slots
    const timeSlots = [
      { slot_number: 1, label: 'Period 1', start_time: '09:00', end_time: '10:00', duration_hours: 1.0 },
      { slot_number: 2, label: 'Period 2', start_time: '10:00', end_time: '11:00', duration_hours: 1.0 },
      { slot_number: 3, label: 'Period 3', start_time: '11:15', end_time: '12:15', duration_hours: 1.0 },
      { slot_number: 4, label: 'Period 4', start_time: '12:15', end_time: '13:15', duration_hours: 1.0 },
      { slot_number: 5, label: 'Period 5', start_time: '14:00', end_time: '15:00', duration_hours: 1.0 },
      { slot_number: 6, label: 'Period 6', start_time: '15:00', end_time: '16:00', duration_hours: 1.0 },
    ];
    for (const ts of timeSlots) {
      await query(
        `INSERT INTO time_slots (slot_number, label, start_time, end_time, duration_hours)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (slot_number) DO NOTHING`,
        [ts.slot_number, ts.label, ts.start_time, ts.end_time, ts.duration_hours]
      );
    }

    // 3. Department Daily Caps
    const deptSettings = [
      { department: 'DEFAULT', max_daily_hours: 4.0 },
      { department: 'Computer Science & Engineering', max_daily_hours: 4.0 },
      { department: 'Information Technology', max_daily_hours: 4.0 },
    ];
    for (const ds of deptSettings) {
      await query(
        `INSERT INTO department_settings (department, max_daily_hours)
         VALUES ($1, $2) ON CONFLICT (department) DO NOTHING`,
        [ds.department, ds.max_daily_hours]
      );
    }

    // 4. Batches & Permanent Classrooms
    const batches = [
      { name: 'CSE-3A', department: 'Computer Science & Engineering', semester: 5, classroom: 'LH-301 (Academic Block A)', student_count: 62 },
      { name: 'CSE-3B', department: 'Computer Science & Engineering', semester: 5, classroom: 'LH-302 (Academic Block A)', student_count: 60 },
      { name: 'IT-2A', department: 'Information Technology', semester: 3, classroom: 'LH-204 (Academic Block B)', student_count: 58 },
    ];
    for (const b of batches) {
      await query(
        `INSERT INTO batches (name, department, semester, classroom, student_count)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (name) DO UPDATE SET classroom = EXCLUDED.classroom`,
        [b.name, b.department, b.semester, b.classroom, b.student_count]
      );
    }

    // 5. Subjects
    const subjects = [
      { code: 'CS501', name: 'Operating Systems', department: 'Computer Science & Engineering', semester: 5, domain: 'Operating Systems', weekly_hours: 4 },
      { code: 'CS502', name: 'Compiler Design', department: 'Computer Science & Engineering', semester: 5, domain: 'Compilers', weekly_hours: 4 },
      { code: 'CS503', name: 'Database Management Systems', department: 'Computer Science & Engineering', semester: 5, domain: 'Database Systems', weekly_hours: 4 },
      { code: 'CS504', name: 'Computer Architecture', department: 'Computer Science & Engineering', semester: 5, domain: 'Computer Architecture', weekly_hours: 3 },
      { code: 'IT301', name: 'Data Structures & Algorithms', department: 'Information Technology', semester: 3, domain: 'Algorithms', weekly_hours: 4 },
      { code: 'IT302', name: 'Web Technologies', department: 'Information Technology', semester: 3, domain: 'Web Technologies', weekly_hours: 4 },
    ];
    for (const s of subjects) {
      await query(
        `INSERT INTO subjects (code, name, department, semester, domain, weekly_hours)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (code) DO NOTHING`,
        [s.code, s.name, s.department, s.semester, s.domain, s.weekly_hours]
      );
    }

    const batchRows = (await query(`SELECT id, name FROM batches`)).rows;
    const subjectRows = (await query(`SELECT id, code FROM subjects`)).rows;
    const slotRows = (await query(`SELECT id, slot_number FROM time_slots`)).rows;
    const userRows = (await query(`SELECT id, email, name FROM users`)).rows;

    const batchMap = Object.fromEntries(batchRows.map((r) => [r.name, r.id]));
    const subMap = Object.fromEntries(subjectRows.map((r) => [r.code, r.id]));
    const slotMap = Object.fromEntries(slotRows.map((r) => [r.slot_number, r.id]));
    const userMap = Object.fromEntries(userRows.map((r) => [r.email, r.id]));

    // 6. Weekly Timetable
    const schedCount = await query(`SELECT COUNT(*)::int AS cnt FROM schedules`);
    if (schedCount.rows[0].cnt === 0) {
      const coordId = userMap['hod@college.edu'];
      const initialSchedules = [
        // Monday
        { batch: 'CSE-3A', subject: 'CS501', faculty: 'ananya.sharma@college.edu', day: 'Monday', slot: 1 },
        { batch: 'CSE-3A', subject: 'CS503', faculty: 'vikram.nair@college.edu', day: 'Monday', slot: 2 },
        { batch: 'CSE-3A', subject: 'CS502', faculty: 'sneha.iyer@college.edu', day: 'Monday', slot: 3 },
        { batch: 'CSE-3B', subject: 'CS504', faculty: 'vikram.nair@college.edu', day: 'Monday', slot: 1 },
        { batch: 'CSE-3B', subject: 'CS501', faculty: 'ananya.sharma@college.edu', day: 'Monday', slot: 2 },
        { batch: 'CSE-3B', subject: 'CS503', faculty: 'rohan.kulkarni@college.edu', day: 'Monday', slot: 4 },
        { batch: 'IT-2A', subject: 'IT301', faculty: 'priya.chatterjee@college.edu', day: 'Monday', slot: 1 },
        { batch: 'IT-2A', subject: 'IT302', faculty: 'karthik.s@college.edu', day: 'Monday', slot: 2 },

        // Tuesday
        { batch: 'CSE-3A', subject: 'CS502', faculty: 'ananya.sharma@college.edu', day: 'Tuesday', slot: 1 },
        { batch: 'CSE-3A', subject: 'CS504', faculty: 'vikram.nair@college.edu', day: 'Tuesday', slot: 2 },
        { batch: 'CSE-3B', subject: 'CS501', faculty: 'sneha.iyer@college.edu', day: 'Tuesday', slot: 1 },
        { batch: 'CSE-3B', subject: 'CS503', faculty: 'rohan.kulkarni@college.edu', day: 'Tuesday', slot: 3 },
        { batch: 'IT-2A', subject: 'IT302', faculty: 'karthik.s@college.edu', day: 'Tuesday', slot: 1 },
        { batch: 'IT-2A', subject: 'IT301', faculty: 'priya.chatterjee@college.edu', day: 'Tuesday', slot: 3 },

        // Wednesday
        { batch: 'CSE-3A', subject: 'CS501', faculty: 'ananya.sharma@college.edu', day: 'Wednesday', slot: 1 },
        { batch: 'CSE-3A', subject: 'CS503', faculty: 'vikram.nair@college.edu', day: 'Wednesday', slot: 2 },
        { batch: 'CSE-3B', subject: 'CS502', faculty: 'ananya.sharma@college.edu', day: 'Wednesday', slot: 3 },
        { batch: 'CSE-3B', subject: 'CS501', faculty: 'sneha.iyer@college.edu', day: 'Wednesday', slot: 2 },
        { batch: 'IT-2A', subject: 'IT301', faculty: 'priya.chatterjee@college.edu', day: 'Wednesday', slot: 2 },
        { batch: 'IT-2A', subject: 'IT302', faculty: 'karthik.s@college.edu', day: 'Wednesday', slot: 4 },

        // Thursday
        { batch: 'CSE-3A', subject: 'CS502', faculty: 'ananya.sharma@college.edu', day: 'Thursday', slot: 2 },
        { batch: 'CSE-3A', subject: 'CS504', faculty: 'vikram.nair@college.edu', day: 'Thursday', slot: 3 },
        { batch: 'CSE-3B', subject: 'CS503', faculty: 'rohan.kulkarni@college.edu', day: 'Thursday', slot: 1 },
        { batch: 'CSE-3B', subject: 'CS502', faculty: 'sneha.iyer@college.edu', day: 'Thursday', slot: 2 },
        { batch: 'IT-2A', subject: 'IT302', faculty: 'priya.chatterjee@college.edu', day: 'Thursday', slot: 1 },
        { batch: 'IT-2A', subject: 'IT301', faculty: 'karthik.s@college.edu', day: 'Thursday', slot: 3 },

        // Friday
        { batch: 'CSE-3A', subject: 'CS501', faculty: 'ananya.sharma@college.edu', day: 'Friday', slot: 1 },
        { batch: 'CSE-3A', subject: 'CS503', faculty: 'rohan.kulkarni@college.edu', day: 'Friday', slot: 4 },
        { batch: 'CSE-3B', subject: 'CS504', faculty: 'vikram.nair@college.edu', day: 'Friday', slot: 2 },
        { batch: 'CSE-3B', subject: 'CS501', faculty: 'sneha.iyer@college.edu', day: 'Friday', slot: 1 },
        { batch: 'IT-2A', subject: 'IT301', faculty: 'priya.chatterjee@college.edu', day: 'Friday', slot: 2 },
        { batch: 'IT-2A', subject: 'IT302', faculty: 'karthik.s@college.edu', day: 'Friday', slot: 3 },

        // Saturday
        { batch: 'CSE-3A', subject: 'CS502', faculty: 'ananya.sharma@college.edu', day: 'Saturday', slot: 1 },
        { batch: 'CSE-3B', subject: 'CS503', faculty: 'rohan.kulkarni@college.edu', day: 'Saturday', slot: 1 },
        { batch: 'IT-2A', subject: 'IT302', faculty: 'priya.chatterjee@college.edu', day: 'Saturday', slot: 1 },
      ];

      for (const sc of initialSchedules) {
        const bId = batchMap[sc.batch];
        const sId = subMap[sc.subject];
        const fId = userMap[sc.faculty];
        const tId = slotMap[sc.slot];
        if (bId && sId && fId && tId) {
          await query(
            `INSERT INTO schedules (batch_id, subject_id, faculty_id, day_of_week, time_slot_id, created_by)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT DO NOTHING`,
            [bId, sId, fId, sc.day, tId, coordId]
          );
        }
      }
      console.log(`[Seed] Inserted ${initialSchedules.length} weekly schedule entries.`);
    }

    // 7. Pre-loaded Syllabus Topics (Module 4)
    const topicCount = await query(`SELECT COUNT(*)::int AS cnt FROM syllabus_topics`);
    if (topicCount.rows[0].cnt === 0) {
      const syllabusSeed = {
        CS501: [
          { unit: 1, title: 'OS Fundamentals & Process Management', topic: 'OS Structure, System Calls & Process States' },
          { unit: 1, title: 'OS Fundamentals & Process Management', topic: 'CPU Scheduling Algorithms (FCFS, SJF, RR, Priority)' },
          { unit: 2, title: 'Process Synchronization & Deadlocks', topic: 'Critical Section Problem & Semaphores' },
          { unit: 2, title: 'Process Synchronization & Deadlocks', topic: 'Deadlock Prevention, Avoidance & Banker’s Algorithm' },
          { unit: 3, title: 'Memory & File Management', topic: 'Paging, Segmentation & Virtual Memory' },
          { unit: 3, title: 'Memory & File Management', topic: 'Page Replacement Policies & Disk Scheduling' },
        ],
        CS502: [
          { unit: 1, title: 'Lexical & Syntax Analysis', topic: 'Phases of Compiler & Lexical Analyzer Design' },
          { unit: 1, title: 'Lexical & Syntax Analysis', topic: 'Top-Down Parsing (LL(1)) & Predictive Parsers' },
          { unit: 2, title: 'Bottom-Up Parsing & Semantic Analysis', topic: 'LR, SLR, and LALR Parsers' },
          { unit: 2, title: 'Bottom-Up Parsing & Semantic Analysis', topic: 'Syntax-Directed Translation & Type Checking' },
          { unit: 3, title: 'Code Generation & Optimization', topic: 'Three-Address Code & Peephole Optimization' },
          { unit: 3, title: 'Code Generation & Optimization', topic: 'Register Allocation & Target Code Generation' },
        ],
        CS503: [
          { unit: 1, title: 'ER Modeling & Relational Algebra', topic: 'ER Diagrams, Keys & Relational Model' },
          { unit: 1, title: 'ER Modeling & Relational Algebra', topic: 'SQL Joins, Views & Aggregate Queries' },
          { unit: 2, title: 'Normalization & Schema Refinement', topic: 'Functional Dependencies & 1NF–3NF' },
          { unit: 2, title: 'Normalization & Schema Refinement', topic: 'BCNF & Multivalued Dependencies' },
          { unit: 3, title: 'Transactions & Concurrency Control', topic: 'ACID Properties & Serializability' },
          { unit: 3, title: 'Transactions & Concurrency Control', topic: 'Two-Phase Locking & Crash Recovery' },
        ],
        CS504: [
          { unit: 1, title: 'Processor Organization & ALU', topic: 'Instruction Formats & Addressing Modes' },
          { unit: 1, title: 'Processor Organization & ALU', topic: 'Booth’s Multiplication & Floating-Point Arithmetic' },
          { unit: 2, title: 'Pipelining & Control Unit', topic: 'Hardwired vs Microprogrammed Control' },
          { unit: 2, title: 'Pipelining & Control Unit', topic: 'Instruction Pipelining & Hazard Resolution' },
          { unit: 3, title: 'Memory Hierarchy', topic: 'Cache Mapping Techniques & Associative Memory' },
          { unit: 3, title: 'Memory Hierarchy', topic: 'I/O Organization & DMA Controller' },
        ],
        IT301: [
          { unit: 1, title: 'Linear Data Structures', topic: 'Asymptotic Complexity & Dynamic Arrays' },
          { unit: 1, title: 'Linear Data Structures', topic: 'Stacks, Queues & Linked Lists' },
          { unit: 2, title: 'Trees & Hashing', topic: 'Binary Search Trees & AVL Rotations' },
          { unit: 2, title: 'Trees & Hashing', topic: 'Hash Tables & Collision Resolution' },
          { unit: 3, title: 'Graphs & Sorting', topic: 'BFS, DFS & Dijkstra’s Shortest Path' },
          { unit: 3, title: 'Graphs & Sorting', topic: 'Merge Sort, Quick Sort & Heap Sort' },
        ],
        IT302: [
          { unit: 1, title: 'Web Foundations', topic: 'Semantic HTML5 & Responsive CSS Grid' },
          { unit: 1, title: 'Web Foundations', topic: 'Bootstrap Components & Layout System' },
          { unit: 2, title: 'JavaScript & React', topic: 'ES6+, Async/Await & Fetch API' },
          { unit: 2, title: 'JavaScript & React', topic: 'React Components, Hooks & State Management' },
          { unit: 3, title: 'Backend APIs & Databases', topic: 'REST API Design with Express.js' },
          { unit: 3, title: 'Backend APIs & Databases', topic: 'PostgreSQL Integration & JWT Auth' },
        ],
      };

      for (const [code, items] of Object.entries(syllabusSeed)) {
        const subjectId = subMap[code];
        if (!subjectId) continue;
        let seq = 1;
        for (const item of items) {
          await query(
            `INSERT INTO syllabus_topics (subject_id, unit_number, unit_title, topic_title, sequence_order)
             VALUES ($1, $2, $3, $4, $5)`,
            [subjectId, item.unit, item.title, item.topic, seq++]
          );
        }
      }
      console.log('[Seed] Pre-loaded syllabus units & topics for all subjects.');
    }

    // 8. Sample Daily Lecture Logs & Topic Completions (Modules 4, 5, 6)
    const logCount = await query(`SELECT COUNT(*)::int AS cnt FROM lecture_logs`);
    if (logCount.rows[0].cnt === 0) {
      const sampleLogs = [
        { faculty: 'ananya.sharma@college.edu', batch: 'CSE-3A', subject: 'CS501', daysAgo: 4, slot: 1, remarks: 'Completed Unit 1 process states and scheduling problems', coverCount: 3 },
        { faculty: 'ananya.sharma@college.edu', batch: 'CSE-3A', subject: 'CS502', daysAgo: 3, slot: 1, remarks: 'Covered compiler phases and LL(1) first/follow sets', coverCount: 2 },
        { faculty: 'vikram.nair@college.edu', batch: 'CSE-3A', subject: 'CS503', daysAgo: 2, slot: 2, remarks: 'Relational algebra and SQL join exercises', coverCount: 3 },
        { faculty: 'sneha.iyer@college.edu', batch: 'CSE-3B', subject: 'CS501', daysAgo: 2, slot: 2, remarks: 'Process synchronization and semaphore examples', coverCount: 2 },
        { faculty: 'priya.chatterjee@college.edu', batch: 'IT-2A', subject: 'IT301', daysAgo: 1, slot: 2, remarks: 'Stacks, queues, and linked list implementation', coverCount: 4 },
        { faculty: 'karthik.s@college.edu', batch: 'IT-2A', subject: 'IT302', daysAgo: 1, slot: 4, remarks: 'React hooks and state architecture lab', coverCount: 3 },
      ];

      for (const item of sampleLogs) {
        const facId = userMap[item.faculty];
        const bId = batchMap[item.batch];
        const sId = subMap[item.subject];
        const tId = slotMap[item.slot];
        const lDate = getPastDate(item.daysAgo);

        if (!facId || !bId || !sId) continue;

        const logIns = await query(
          `INSERT INTO lecture_logs (faculty_id, batch_id, subject_id, lecture_date, time_slot_id, is_substitution, remarks)
           VALUES ($1, $2, $3, $4::date, $5, FALSE, $6)
           RETURNING id`,
          [facId, bId, sId, lDate, tId, item.remarks]
        );
        const logId = logIns.rows[0].id;

        const topicsRes = await query(
          `SELECT id FROM syllabus_topics
           WHERE subject_id = $1
           ORDER BY unit_number ASC, sequence_order ASC
           LIMIT $2`,
          [sId, item.coverCount]
        );

        for (const tp of topicsRes.rows) {
          await query(
            `INSERT INTO topic_completions (batch_id, syllabus_topic_id, lecture_log_id, completed_by, completed_date)
             VALUES ($1, $2, $3, $4, $5::date)
             ON CONFLICT DO NOTHING`,
            [bId, tp.id, logId, facId, lDate]
          );
        }
      }
      console.log('[Seed] Inserted sample lecture logs and syllabus progress.');
    }

    // 9. Sample Leaves, Allotted Substitution & Assignment Message Notification (Module 3)
    const leaveCount = await query(`SELECT COUNT(*)::int AS cnt FROM leave_requests`);
    if (leaveCount.rows[0].cnt === 0) {
      const coordId = userMap['hod@college.edu'];
      const ananyaId = userMap['ananya.sharma@college.edu'];
      const snehaId = userMap['sneha.iyer@college.edu'];
      const rohanId = userMap['rohan.kulkarni@college.edu'];

      // A) Approved leave for Prof. Sneha Iyer on next Tuesday, with Prof. Ananya Sharma allotted as substitute
      const nextTuesday = getNextWeekdayDate(2);
      const snehaLeave = await query(
        `INSERT INTO leave_requests (faculty_id, start_date, end_date, leave_type, reason, status, reviewed_by, review_notes, reviewed_at)
         VALUES ($1, $2::date, $2::date, 'planned', 'Attending AICTE Faculty Development Program in Pune', 'approved', $3, 'Approved. Substitution arranged.', CURRENT_TIMESTAMP)
         RETURNING id`,
        [snehaId, nextTuesday, coordId]
      );

      const snehaSlotRes = await query(
        `SELECT sc.id, b.name AS batch_name, b.classroom, subj.code AS subject_code, subj.name AS subject_name,
                ts.label AS slot_label, to_char(ts.start_time, 'HH24:MI') AS start_time, to_char(ts.end_time, 'HH24:MI') AS end_time
         FROM schedules sc
         JOIN batches b ON sc.batch_id = b.id
         JOIN subjects subj ON sc.subject_id = subj.id
         JOIN time_slots ts ON sc.time_slot_id = ts.id
         WHERE sc.faculty_id = $1 AND sc.day_of_week = 'Tuesday'
         LIMIT 1`,
        [snehaId]
      );

      if (snehaSlotRes.rowCount > 0) {
        const sSlot = snehaSlotRes.rows[0];
        const subIns = await query(
          `INSERT INTO substitutions (leave_id, schedule_id, substitution_date, original_faculty_id, substitute_faculty_id, status, requested_by)
           VALUES ($1, $2, $3::date, $4, $5, 'assigned', $6)
           RETURNING id`,
          [snehaLeave.rows[0].id, sSlot.id, nextTuesday, snehaId, ananyaId, coordId]
        );

        await query(
          `INSERT INTO notifications (user_id, type, title, message, metadata)
           VALUES ($1, 'substitution_assigned', $2, $3, $4)`,
          [
            ananyaId,
            `Substitution Allotted: ${sSlot.batch_name} (${sSlot.subject_code})`,
            `You have been allotted by Dr. Arvind Deshmukh to cover ${sSlot.subject_code} – ${sSlot.subject_name} for ${sSlot.batch_name} (${sSlot.classroom}) on ${nextTuesday} (${sSlot.slot_label}, ${sSlot.start_time}–${sSlot.end_time}) on behalf of Prof. Sneha Iyer.`,
            JSON.stringify({ substitution_id: subIns.rows[0].id, substitution_date: nextTuesday }),
          ]
        );
      }

      // B) Pending Leave Request from Prof. Rohan Kulkarni on next Thursday (for HOD to Approve/Reject)
      const nextThursday = getNextWeekdayDate(4);
      const rohanLeave = await query(
        `INSERT INTO leave_requests (faculty_id, start_date, end_date, leave_type, reason, status)
         VALUES ($1, $2::date, $2::date, 'emergency', 'Family medical appointment in Mumbai', 'pending')
         RETURNING id`,
        [rohanId, nextThursday]
      );

      const rohanSlots = await query(
        `SELECT id FROM schedules WHERE faculty_id = $1 AND day_of_week = 'Thursday'`,
        [rohanId]
      );
      for (const rs of rohanSlots.rows) {
        await query(
          `INSERT INTO substitutions (leave_id, schedule_id, substitution_date, original_faculty_id, status)
           VALUES ($1, $2, $3::date, $4, 'unassigned')
           ON CONFLICT DO NOTHING`,
          [rohanLeave.rows[0].id, rs.id, nextThursday, rohanId]
        );
      }

      await query(
        `INSERT INTO notifications (user_id, type, title, message, metadata)
         VALUES ($1, 'leave_requested', $2, $3, $4)`,
        [
          coordId,
          'Pending Emergency Leave Request',
          `Prof. Rohan Kulkarni requested emergency leave for ${nextThursday} (${rohanSlots.rowCount} lecture slot(s) affected).`,
          JSON.stringify({ leave_id: rohanLeave.rows[0].id }),
        ]
      );

      console.log('[Seed] Created sample approved/pending leaves and assignment notifications.');
    }

    console.log('--- Complete Seed (M1–M6) Finished Successfully! ---');
    console.log('Demo Logins (Password: Password@123):');
    console.log('1. System Admin  : admin@college.edu (Vaishnavi)');
    console.log('2. HOD   : hod@college.edu (Dr. Arvind Deshmukh)');
    console.log('3. Faculty (CSE) : ananya.sharma@college.edu (Prof. Ananya Sharma)');
    console.log('4. Faculty (CSE) : vikram.nair@college.edu (Dr. Vikramaditya Nair)');
    console.log('5. Faculty (CSE) : sneha.iyer@college.edu (Prof. Sneha Iyer)');
    console.log('6. Faculty (CSE) : rohan.kulkarni@college.edu (Prof. Rohan Kulkarni)');
    console.log('7. Faculty (IT)  : priya.chatterjee@college.edu (Prof. Priya Chatterjee)');
    console.log('8. Faculty (IT)  : karthik.s@college.edu (Dr. Karthik Subramanian)');
  } catch (err) {
    console.error('Seed Error:', err);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

seed();
