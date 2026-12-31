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
