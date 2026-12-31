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
              onClick={() => fetchReport()}
            >
              Apply
            </button>
          </div>
        </div>
      </div>

      {loading || !report ? (
        <div className="minimal-card p-5 text-center text-muted small">Generating audit report...</div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="row g-3 mb-4">
            <div className="col-6 col-md-3">
              <div className="minimal-card p-3">
                <div className="text-muted small fw-medium">Leaves in Period</div>
                <div className="fs-3 fw-semibold text-dark mt-1">{report.summary.total_leaves}</div>
                <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                  {report.summary.approved_leaves} approved &middot; {report.summary.pending_leaves} pending
                </div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="minimal-card p-3">
                <div className="text-muted small fw-medium">Disrupted Slots</div>
                <div className="fs-3 fw-semibold text-dark mt-1">
                  {report.summary.total_disrupted_slots}
                </div>
                <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                  {report.startDate} to {report.endDate}
                </div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="minimal-card p-3">
                <div className="text-muted small fw-medium">Substitutions Covered</div>
                <div className="fs-3 fw-semibold text-dark mt-1">{report.summary.covered_slots}</div>
                <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                  Allotted to eligible faculty
                </div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div className="minimal-card p-3">
                <div className="text-muted small fw-medium">Uncovered Slots</div>
                <div className={`fs-3 fw-semibold mt-1 ${report.summary.uncovered_slots > 0 ? 'text-danger' : 'text-dark'}`}>
                  {report.summary.uncovered_slots}
                </div>
                <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                  Needs immediate allotment
                </div>
              </div>
            </div>
          </div>

          {/* Table 1: Faculty Teaching Hours & Substitution Tallies */}
          <div className="minimal-card overflow-hidden mb-4">
            <div className="px-4 py-3 border-bottom" style={{ borderColor: '#e2e8f0' }}>
              <h6 className="fw-semibold text-dark mb-0">
                Faculty Teaching Hours &amp; Substitution Tallies
              </h6>
            </div>
            <div className="table-responsive">
              <table className="table table-minimal mb-0">
                <thead>
                  <tr>
                    <th>Faculty</th>
                    <th>Weekly Scheduled</th>
                    <th>Lectures Conducted</th>
                    <th>Hours Conducted</th>
                    <th>Leaves Taken</th>
                    <th>Disrupted Slots</th>
                    <th>Substitutions Covered</th>
                  </tr>
                </thead>
                <tbody>
                  {report.facultyAudit.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <div className="fw-semibold text-dark small">{f.name}</div>
                        <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                          {f.faculty_code} &middot; {f.department}
                        </div>
                      </td>
                      <td className="small text-dark">{f.scheduled_weekly_hours}h / wk</td>
                      <td className="small text-dark">{f.lectures_conducted}</td>
                      <td className="small text-dark fw-medium">{f.conducted_hours}h</td>
                      <td className="small text-dark">{f.approved_leaves_count}</td>
                      <td className="small text-dark">{f.disrupted_slots_count}</td>
                      <td>
                        <span className={`pill ${f.substitutions_covered > 0 ? 'pill-info' : 'pill-neutral'}`}>
                          {f.substitutions_covered} covered
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 2: Unit-Wise Syllabus Coverage */}
          <div className="minimal-card overflow-hidden">
            <div className="px-4 py-3 border-bottom" style={{ borderColor: '#e2e8f0' }}>
              <h6 className="fw-semibold text-dark mb-0">
                Unit-Wise Syllabus Coverage per Subject &amp; Batch
              </h6>
            </div>
            <div className="table-responsive">
              <table className="table table-minimal mb-0">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Subject</th>
                    <th>Faculty</th>
                    <th>Unit</th>
                    <th>Topics</th>
                    <th style={{ width: '22%' }}>Coverage</th>
                  </tr>
                </thead>
                <tbody>
                  {report.syllabusCoverage.map((row, idx) => (
                    <tr key={`${row.batch_id}-${row.subject_id}-${row.unit_number}-${idx}`}>
                      <td>
                        <span className="pill pill-neutral font-monospace">{row.batch_name}</span>
                      </td>
                      <td>
                        <div className="fw-medium text-dark small">
                          {row.subject_code} &mdash; {row.subject_name}
                        </div>
                      </td>
                      <td className="small text-secondary">{row.faculty_names}</td>
                      <td className="small text-dark">
                        <strong>Unit {row.unit_number}:</strong> {row.unit_title}
                      </td>
                      <td className="small text-muted">
                        {row.covered_topics} / {row.total_topics}
                      </td>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <div className="progress flex-grow-1" style={{ height: '6px', backgroundColor: '#e2e8f0' }}>
                            <div
                              className="progress-bar"
                              style={{
                                width: `${row.completion_percent}%`,
                                backgroundColor: '#0f172a',
                              }}
                            />
                          </div>
                          <span className="small fw-semibold text-dark" style={{ minWidth: '36px' }}>
                            {row.completion_percent}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
