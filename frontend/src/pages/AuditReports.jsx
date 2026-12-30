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
      ]),
    ];

    const csvContent = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `departmental-audit-${report.period}-${report.endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container-fluid px-4 py-4">
      {/* Header */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-4 gap-3">
        <div>
          <h4 className="fw-semibold mb-1 text-dark">Departmental Review &amp; Audit Reports</h4>
          <p className="text-muted small mb-0">
            Weekly &amp; monthly syllabus coverage, faculty teaching hours, and substitution tallies
          </p>
        </div>

        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn btn-sm btn-subtle px-3 py-2"
            onClick={() => window.print()}
            disabled={!report}
          >
            <i className="bi bi-printer me-1" />
            Print
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ink px-3 py-2"
            onClick={handleExportCSV}
            disabled={!report}
          >
            <i className="bi bi-download me-1" />
            Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger py-2 px-3 small rounded-3 border-0">
          <i className="bi bi-exclamation-circle me-2" />
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="minimal-card p-3 px-4 mb-4">
        <div className="row g-3 align-items-center">
          <div className="col-auto">
            <div className="segmented-tabs">
              <button
                type="button"
                className={`segmented-tab ${period === 'weekly' ? 'active' : ''}`}
                onClick={() => handlePeriodSwitch('weekly')}
              >
                Weekly Report
              </button>
              <button
                type="button"
                className={`segmented-tab ${period === 'monthly' ? 'active' : ''}`}
                onClick={() => handlePeriodSwitch('monthly')}
              >
                Monthly Report
              </button>
            </div>
          </div>

          <div className="col-6 col-md-auto">
            <input
              type="date"
              className="form-control form-control-sm"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="col-6 col-md-auto">
            <input
              type="date"
              className="form-control form-control-sm"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div className="col-8 col-md-auto">
            <select
              className="form-select form-select-sm"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              <option value="all">All Departments</option>
              {(report?.departments || []).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="col-4 col-md-auto">
            <button
              type="button"
              className="btn btn-sm btn-ink px-3"
// draft
