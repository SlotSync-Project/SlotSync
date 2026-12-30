import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/axiosClient';

export default function AuditReports() {
  const [period, setPeriod] = useState('weekly');
  const [department, setDepartment] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = useCallback(async (overrideParams = {}) => {
    try {
      setLoading(true);
      setError('');
      const params = {
        period: overrideParams.period || period,
        department: overrideParams.department || department,
      };
      if (overrideParams.start_date !== undefined) {
        if (overrideParams.start_date) params.start_date = overrideParams.start_date;
      } else if (startDate) {
        params.start_date = startDate;
      }
      if (overrideParams.end_date !== undefined) {
        if (overrideParams.end_date) params.end_date = overrideParams.end_date;
      } else if (endDate) {
        params.end_date = endDate;
      }

      const res = await api.get('/reports/audit', { params });
      if (res.data.success) {
        setReport(res.data.data);
        setStartDate(res.data.data.startDate);
        setEndDate(res.data.data.endDate);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate audit report');
    } finally {
      setLoading(false);
    }
  }, [period, department, startDate, endDate]);

  useEffect(() => {
    fetchReport({ period: 'weekly', department: 'all', start_date: '', end_date: '' });
  }, []);

  const handlePeriodSwitch = (nextPeriod) => {
    setPeriod(nextPeriod);
    fetchReport({ period: nextPeriod, start_date: '', end_date: '' });
  };

  const handleExportCSV = () => {
    if (!report) return;
    const rows = [
      ['DEPARTMENTAL AUDIT REPORT', `${report.startDate} to ${report.endDate}`],
      [],
      ['FACULTY TEACHING HOURS & SUBSTITUTION TALLIES'],
      [
        'Faculty Name',
        'Employee ID',
        'Department',
        'Scheduled Weekly Hours',
        'Lectures Conducted',
        'Conducted Hours',
        'Approved Leaves',
        'Disrupted Slots',
        'Substitutions Covered',
      ],
      ...(report.facultyAudit || []).map((f) => [
        `"${f.name}"`,
        f.faculty_code || '',
        `"${f.department}"`,
        f.scheduled_weekly_hours,
        f.lectures_conducted,
        f.conducted_hours,
        f.approved_leaves_count,
        f.disrupted_slots_count,
        f.substitutions_covered,
      ]),
      [],
      ['UNIT-WISE SYLLABUS COVERAGE'],
      ['Batch', 'Subject Code', 'Subject Name', 'Unit', 'Unit Title', 'Covered', 'Total', 'Completion %'],
      ...(report.syllabusCoverage || []).map((u) => [
        u.batch_name,
        u.subject_code,
        `"${u.subject_name}"`,
        `Unit ${u.unit_number}`,
        `"${u.unit_title}"`,
        u.covered_topics,
        u.total_topics,
        `${u.completion_percent}%`,
// draft
