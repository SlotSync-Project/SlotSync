import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';

export default function HodDashboard() {
  const { user } = useAuth();
  const [facultyProgress, setFacultyProgress] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [progRes, leavesRes] = await Promise.all([
        api.get('/syllabus/workload-overview', { params: { scope: 'department' } }),
        api.get('/leaves'),
      ]);
      if (progRes.data.success) {
        setFacultyProgress(progRes.data.data || []);
      }
      if (leavesRes.data.success) {
        setLeaves(leavesRes.data.data.leaves || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load hod overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleQuickReview = async (leaveId, decision) => {
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.put(`/leaves/${leaveId}/review`, { decision });
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to review leave');
    }
  };

  const pendingLeaves = leaves.filter((l) => l.status === 'pending');
  const uncoveredSlots = leaves
    .filter((l) => ['approved', 'active'].includes(l.status))
    .flatMap((l) => l.disruptedSlots || [])
    .filter((s) => s.status === 'unassigned' || s.status === 'declined');

  const departments = [...new Set(facultyProgress.map((f) => f.department))];
  const filteredFaculty =
    deptFilter === 'all'
      ? facultyProgress
      : facultyProgress.filter((f) => f.department === deptFilter);

  const avgSyllabusPct =
    filteredFaculty.length > 0
      ? Math.round(
          filteredFaculty.reduce((sum, f) => sum + (f.syllabus_percent || 0), 0) /
            filteredFaculty.length
        )
      : 0;

  return (
    <div className="container-fluid px-4 py-4">
      {/* Header */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-4 gap-3">
        <div>
          <h4 className="fw-semibold mb-1 text-dark">HOD Overview</h4>
          <p className="text-muted small mb-0">
            {user?.name} &middot; Monitor faculty progress, approve leaves, and allot substitutes
          </p>
        </div>

        <div className="d-flex flex-wrap gap-2">
          <Link to="/scheduling" className="btn btn-sm btn-subtle px-3 py-2">
            <i className="bi bi-calendar3 me-1" />
            Scheduling
          </Link>
          <Link to="/leaves" className="btn btn-sm btn-ink px-3 py-2">
            <i className="bi bi-arrow-left-right me-1" />
            Leave Approvals &amp; Allotments
          </Link>
          <Link to="/reports" className="btn btn-sm btn-subtle px-3 py-2">
            <i className="bi bi-file-earmark-bar-graph me-1" />
            Audit Reports
          </Link>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger alert-dismissible fade show py-2 px-3 small rounded-3 border-0">
          <i className="bi bi-exclamation-circle me-2" />
          {error}
          <button type="button" className="btn-close btn-sm" onClick={() => setError('')} />
        </div>
      )}
      {successMsg && (
        <div className="alert alert-success alert-dismissible fade show py-2 px-3 small rounded-3 border-0">
          <i className="bi bi-check-circle me-2" />
          {successMsg}
          <button type="button" className="btn-close btn-sm" onClick={() => setSuccessMsg('')} />
        </div>
      )}

      {/* KPI Strip */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Active Faculty</div>
            <div className="fs-3 fw-semibold text-dark mt-1">{facultyProgress.length}</div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Pending Leave Requests</div>
            <div className={`fs-3 fw-semibold mt-1 ${pendingLeaves.length > 0 ? 'text-warning' : 'text-dark'}`}>
              {pendingLeaves.length}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Slots Needing Substitute</div>
            <div className={`fs-3 fw-semibold mt-1 ${uncoveredSlots.length > 0 ? 'text-danger' : 'text-dark'}`}>
              {uncoveredSlots.length}
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Avg Syllabus Coverage</div>
            <div className="fs-3 fw-semibold text-dark mt-1">{avgSyllabusPct}%</div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* Pending Leave Approvals Panel */}
        <div className="col-12 col-xl-5">
          <div className="minimal-card overflow-hidden h-100">
            <div
              className="px-4 py-3 border-bottom d-flex justify-content-between align-items-center"
              style={{ borderColor: '#e2e8f0' }}
            >
              <h6 className="fw-semibold mb-0 text-dark">Pending Leave Approvals</h6>
              <Link to="/leaves" className="small text-decoration-none fw-medium text-dark">
                Allot Substitutes <i className="bi bi-arrow-right ms-1" />
              </Link>
            </div>

            {loading ? (
              <div className="p-4 text-center text-muted small">Loading requests...</div>
            ) : pendingLeaves.length === 0 ? (
              <div className="p-5 text-center text-muted small">
                <i className="bi bi-check2-circle fs-4 d-block mb-2 opacity-50" />
                No pending leave requests to review.
              </div>
            ) : (
              <div className="d-flex flex-column divide-y">
                {pendingLeaves.map((lv) => (
                  <div key={lv.id} className="p-3 px-4 border-bottom" style={{ borderColor: '#f1f5f9' }}>
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <div>
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <span className="fw-semibold text-dark small">{lv.faculty_name}</span>
                          <span className={`pill ${lv.leave_type === 'emergency' ? 'pill-danger' : 'pill-info'}`}>
                            {lv.leave_type}
                          </span>
                        </div>
                        <div className="text-muted small mt-1">
                          {lv.start_date === lv.end_date
                            ? lv.start_date
                            : `${lv.start_date} – ${lv.end_date}`}{' '}
                          &middot; {lv.disruptedSlots?.length || 0} slot(s) affected
                        </div>
                        <div className="text-secondary mt-1" style={{ fontSize: '0.8rem' }}>
                          {lv.reason}
                        </div>
                      </div>

                      <div className="d-flex gap-1 flex-shrink-0">
                        <button
                          className="btn btn-sm btn-ink"
                          onClick={() => handleQuickReview(lv.id, 'approved')}
                        >
                          Approve
                        </button>
                        <button
                          className="btn btn-sm btn-subtle text-danger"
                          onClick={() => handleQuickReview(lv.id, 'rejected')}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Faculty Progress & Workload Monitor */}
        <div className="col-12 col-xl-7">
          <div className="minimal-card overflow-hidden h-100">
            <div
              className="px-4 py-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2"
              style={{ borderColor: '#e2e8f0' }}
            >
              <h6 className="fw-semibold mb-0 text-dark">Faculty Progress &amp; Workload</h6>
              <select
                className="form-select form-select-sm"
                style={{ width: 'auto', minWidth: '180px' }}
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="p-4 text-center text-muted small">Loading faculty progress...</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-minimal mb-0">
                  <thead>
                    <tr>
                      <th>Faculty</th>
                      <th>Weekly Load</th>
                      <th>Conducted</th>
                      <th>Subs Done</th>
                      <th style={{ width: '28%' }}>Syllabus Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFaculty.map((fac) => (
                      <tr key={fac.id}>
                        <td>
                          <div className="fw-semibold text-dark small">{fac.name}</div>
                          <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                            {fac.faculty_code} &middot; {fac.department}
                          </div>
                        </td>
                        <td className="small text-dark">
                          {fac.weekly_hours}h ({fac.weekly_lectures} cls)
                        </td>
                        <td className="small text-dark">{fac.lectures_conducted}</td>
                        <td className="small text-dark">{fac.substitutions_done}</td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <div className="progress flex-grow-1" style={{ height: '6px', backgroundColor: '#e2e8f0' }}>
                              <div
                                className="progress-bar"
                                style={{
                                  width: `${fac.syllabus_percent}%`,
                                  backgroundColor: '#0f172a',
                                }}
                              />
                            </div>
                            <span className="small fw-medium text-dark" style={{ minWidth: '36px' }}>
                              {fac.syllabus_percent}%
                            </span>
                          </div>
                          <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                            {fac.completed_topics}/{fac.total_topics} topics
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
