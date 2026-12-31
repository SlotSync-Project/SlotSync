import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { validateLeaveForm } from '../utils/validators';

export default function LeavesAndSubstitutes() {
  const { user } = useAuth();
  const canReview = ['admin', 'hod'].includes(user?.role);
  const isHod = user?.role === 'hod';

  const [leaves, setLeaves] = useState([]);
  const [incomingSubs, setIncomingSubs] = useState([]);
  const [facultyList, setFacultyList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [activeTab, setActiveTab] = useState('leaves');
  const [statusFilter, setStatusFilter] = useState('all');

  const todayStr = new Date().toLocaleDateString('en-CA');
  const [leaveForm, setLeaveForm] = useState({
    faculty_id: '',
    leave_type: 'emergency',
    start_date: todayStr,
    end_date: todayStr,
    reason: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const [recModalData, setRecModalData] = useState(null);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [assigningId, setAssigningId] = useState(null);

  const fetchLeaves = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [leavesRes, metaRes] = await Promise.all([
        api.get('/leaves'),
        canReview ? api.get('/schedules/metadata') : Promise.resolve({ data: { success: false } }),
      ]);

      if (leavesRes.data.success) {
        setLeaves(leavesRes.data.data.leaves || []);
        setIncomingSubs(leavesRes.data.data.incomingSubstitutions || []);
      }
      if (metaRes.data.success) {
        const fac = metaRes.data.data.faculty || [];
        setFacultyList(fac);
        if (fac.length > 0 && !leaveForm.faculty_id) {
          setLeaveForm((prev) => ({ ...prev, faculty_id: String(fac[0].id) }));
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load leave and substitution data');
    } finally {
      setLoading(false);
    }
  }, [canReview]);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  const handleCreateLeave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const errs = validateLeaveForm(leaveForm);
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setSubmittingLeave(true);
      const payload = {
        leave_type: leaveForm.leave_type,
        start_date: leaveForm.start_date,
        end_date: leaveForm.end_date || leaveForm.start_date,
        reason: leaveForm.reason.trim(),
      };
      if (canReview && leaveForm.faculty_id) {
        payload.faculty_id = parseInt(leaveForm.faculty_id, 10);
      }

      const res = await api.post('/leaves', payload);
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        setLeaveForm((prev) => ({ ...prev, reason: '' }));
        setFieldErrors({});
        fetchLeaves();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit leave request');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleReviewLeave = async (leaveId, decision) => {
    const notePrompt =
      decision === 'rejected'
        ? window.prompt('Optional reason for rejecting this leave:', '')
        : '';
    if (decision === 'rejected' && notePrompt === null) return;

    try {
      setError('');
      setSuccessMsg('');
      const res = await api.put(`/leaves/${leaveId}/review`, {
        decision,
        review_notes: notePrompt || undefined,
      });
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        fetchLeaves();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to review leave request');
    }
  };

  const handleCancelLeave = async (leaveId) => {
    if (!window.confirm('Cancel this leave request and restore scheduled lectures?')) return;
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.put(`/leaves/${leaveId}/cancel`);
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        fetchLeaves();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to cancel leave');
    }
  };

  const openRecommendations = async (subId) => {
    try {
      setLoadingRecs(true);
      setError('');
      const res = await api.get(`/leaves/substitutions/${subId}/recommendations`);
      if (res.data.success) {
        setRecModalData(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate substitute recommendations');
    } finally {
      setLoadingRecs(false);
    }
  };

  const handleAllotSubstitute = async (subId, substituteFacultyId) => {
    try {
      setAssigningId(substituteFacultyId);
      setError('');
      setSuccessMsg('');
      const res = await api.post(`/leaves/substitutions/${subId}/assign`, {
        substitute_faculty_id: substituteFacultyId,
      });
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        setRecModalData(null);
        fetchLeaves();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to allot substitute');
    } finally {
      setAssigningId(null);
    }
  };

  const handleRespond = async (subId, action) => {
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.put(`/leaves/substitutions/${subId}/respond`, { action });
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        fetchLeaves();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update response');
    }
  };

  const pendingLeavesCount = leaves.filter((l) => l.status === 'pending').length;
  const approvedLeavesCount = leaves.filter((l) => ['approved', 'active'].includes(l.status)).length;
  const uncoveredSlotsCount = leaves
    .filter((l) => ['approved', 'active'].includes(l.status))
    .flatMap((l) => l.disruptedSlots || [])
    .filter((s) => s.status === 'unassigned' || s.status === 'declined').length;
  const incomingAllottedCount = incomingSubs.length;

  const filteredLeaves = leaves.filter((l) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'approved') return ['approved', 'active'].includes(l.status);
    return l.status === statusFilter;
  });

  const getLeaveStatusPill = (status) => {
    switch (status) {
      case 'approved':
      case 'active':
        return <span className="pill pill-success">Approved</span>;
      case 'pending':
        return <span className="pill pill-warning">Pending Review</span>;
      case 'rejected':
        return <span className="pill pill-danger">Rejected</span>;
      default:
        return <span className="pill pill-neutral">Cancelled</span>;
    }
  };

  const getSubStatusPill = (status) => {
    switch (status) {
      case 'accepted':
        return <span className="pill pill-success">Acknowledged</span>;
      case 'assigned':
      case 'pending':
        return <span className="pill pill-info">Allotted (Notified)</span>;
      case 'declined':
        return <span className="pill pill-danger">Declined</span>;
      default:
        return <span className="pill pill-neutral">Unassigned</span>;
    }
  };

  return (
    <div className="container-fluid px-4 py-4">
      <div className="mb-4">
        <h4 className="fw-semibold mb-1 text-dark">
          {canReview ? 'Leave Approvals & Substitute Allotment' : 'Leaves & Substitution Duties'}
        </h4>
        <p className="text-muted small mb-0">
          {canReview
            ? 'Review faculty leave requests, accept or reject them, and allot clash-free substitute faculty'
            : 'Apply for planned or emergency leave and view substitution duties allotted by HOD'}
        </p>
      </div>

      {error && (
        <div className="alert alert-danger alert-dismissible fade show py-2 px-3 small rounded-3 border-0" role="alert">
          <i className="bi bi-exclamation-circle me-2" />
          {error}
          <button type="button" className="btn-close btn-sm" onClick={() => setError('')} />
        </div>
      )}
      {successMsg && (
        <div className="alert alert-success alert-dismissible fade show py-2 px-3 small rounded-3 border-0" role="alert">
          <i className="bi bi-check-circle me-2" />
          {successMsg}
          <button type="button" className="btn-close btn-sm" onClick={() => setSuccessMsg('')} />
        </div>
      )}

      {/* KPI Strip */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Pending Approval</div>
            <div className={`fs-3 fw-semibold mt-1 ${pendingLeavesCount > 0 ? 'text-warning' : 'text-dark'}`}>
              {pendingLeavesCount}
            </div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Approved Leaves</div>
            <div className="fs-3 fw-semibold text-dark mt-1">{approvedLeavesCount}</div>
          </div>
        </div>
        <div className="col-6 col-lg-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Slots Needing Allotment</div>
            <div className={`fs-3 fw-semibold mt-1 ${uncoveredSlotsCount > 0 ? 'text-danger' : 'text-dark'}`}>
              {uncoveredSlotsCount}
            </div>
          </div>
        </div>
        {!canReview && (
          <div className="col-6 col-lg-3">
            <div className="minimal-card p-3">
              <div className="text-muted small fw-medium">My Allotted Duties</div>
              <div className="fs-3 fw-semibold text-dark mt-1">{incomingAllottedCount}</div>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="segmented-tabs">
          <button
            className={`segmented-tab ${activeTab === 'leaves' ? 'active' : ''}`}
            onClick={() => setActiveTab('leaves')}
          >
            {canReview ? 'Leave Requests & Allotments' : 'My Leave Applications'}
          </button>
          {!canReview && (
            <button
              className={`segmented-tab ${activeTab === 'incoming' ? 'active' : ''}`}
              onClick={() => setActiveTab('incoming')}
            >
              Allotted Substitution Duties ({incomingAllottedCount})
            </button>
          )}
        </div>

        {activeTab === 'leaves' && (
          <div className="segmented-tabs">
            {[
              { id: 'all', label: 'All' },
              { id: 'pending', label: 'Pending' },
              { id: 'approved', label: 'Approved' },
              { id: 'rejected', label: 'Rejected' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`segmented-tab ${statusFilter === f.id ? 'active' : ''}`}
                style={{ padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
                onClick={() => setStatusFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: LEAVES & SUBSTITUTE ALLOTMENT */}
      {activeTab === 'leaves' && (
        <div className="row g-4">
          {!canReview && (
          <div className="col-12 col-lg-4">
            <div className="minimal-card p-4">
              <h6 className="fw-semibold mb-1">
                {canReview ? 'Log Leave on Behalf of Faculty' : 'Apply for Leave'}
              </h6>
              <p className="text-muted small mb-3">
                Disrupted lecture slots are flagged automatically for HOD review and substitute allotment.
              </p>

              <form onSubmit={handleCreateLeave} noValidate>
                {canReview && (
                  <div className="mb-3">
                    <label className="form-label small fw-medium text-secondary">Faculty Member *</label>
                    <select
                      className="form-select"
                      value={leaveForm.faculty_id}
                      onChange={(e) => setLeaveForm({ ...leaveForm, faculty_id: e.target.value })}
                      required
                    >
                      {facultyList.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({f.faculty_id})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="mb-3">
                  <label className="form-label small fw-medium text-secondary d-block mb-2">
                    Leave Type
                  </label>
                  <div className="segmented-tabs w-100">
                    <button
                      type="button"
                      className={`segmented-tab flex-fill ${
                        leaveForm.leave_type === 'emergency' ? 'active' : ''
                      }`}
                      onClick={() => setLeaveForm({ ...leaveForm, leave_type: 'emergency' })}
                    >
                      Emergency
                    </button>
                    <button
                      type="button"
                      className={`segmented-tab flex-fill ${
                        leaveForm.leave_type === 'planned' ? 'active' : ''
                      }`}
                      onClick={() => setLeaveForm({ ...leaveForm, leave_type: 'planned' })}
                    >
                      Planned
                    </button>
                  </div>
                </div>

                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label small fw-medium text-secondary">From *</label>
                    <input
                      type="date"
                      className={`form-control ${fieldErrors.start_date ? 'is-invalid' : ''}`}
                      value={leaveForm.start_date}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLeaveForm((prev) => ({
                          ...prev,
                          start_date: val,
                          end_date: prev.end_date < val ? val : prev.end_date,
                        }));
                        setFieldErrors({ ...fieldErrors, start_date: '' });
                      }}
                    />
                    {fieldErrors.start_date && (
                      <div className="invalid-feedback">{fieldErrors.start_date}</div>
                    )}
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-medium text-secondary">To *</label>
                    <input
                      type="date"
                      className={`form-control ${fieldErrors.end_date ? 'is-invalid' : ''}`}
                      min={leaveForm.start_date}
                      value={leaveForm.end_date}
                      onChange={(e) => {
                        setLeaveForm({ ...leaveForm, end_date: e.target.value });
                        setFieldErrors({ ...fieldErrors, end_date: '' });
                      }}
                    />
                    {fieldErrors.end_date && (
                      <div className="invalid-feedback">{fieldErrors.end_date}</div>
                    )}
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-medium text-secondary">Reason *</label>
                  <textarea
                    rows="3"
                    className={`form-control ${fieldErrors.reason ? 'is-invalid' : ''}`}
                    placeholder="Minimum 5 characters (e.g. Medical appointment, FDP workshop)..."
                    value={leaveForm.reason}
                    onChange={(e) => {
                      setLeaveForm({ ...leaveForm, reason: e.target.value });
                      if (fieldErrors.reason) setFieldErrors({ ...fieldErrors, reason: '' });
                    }}
                  />
                  {fieldErrors.reason && (
                    <div className="invalid-feedback">{fieldErrors.reason}</div>
                  )}
                </div>

                <button type="submit" disabled={submittingLeave} className="btn btn-ink w-100 py-2">
                  {submittingLeave ? 'Submitting...' : 'Submit Leave Request'}
                </button>
              </form>
            </div>
          </div>
          )}


          <div className={canReview ? 'col-12' : 'col-12 col-lg-8'}>
            {loading ? (
              <div className="minimal-card p-5 text-center text-muted small">
                Loading leave records...
              </div>
            ) : filteredLeaves.length === 0 ? (
              <div className="minimal-card p-5 text-center text-muted">
                <i className="bi bi-calendar2-check fs-4 d-block mb-2 opacity-50" />
                <div className="fw-medium text-dark small mb-1">No Leave Records</div>
                <div className="small">No leaves match the selected filter.</div>
              </div>
            ) : (
              <div className="d-flex flex-column gap-3">
                {filteredLeaves.map((lv) => {
                  const isApproved = ['approved', 'active'].includes(lv.status);
                  return (
                    <div key={lv.id} className="minimal-card overflow-hidden">
                      <div
                        className="px-4 py-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2"
                        style={{ borderColor: '#e2e8f0' }}
                      >
                        <div>
                          <div className="d-flex align-items-center gap-2 flex-wrap">
                            <span className={`pill ${lv.leave_type === 'emergency' ? 'pill-danger' : 'pill-info'}`}>
                              {lv.leave_type === 'emergency' ? 'Emergency' : 'Planned'}
                            </span>
                            <span className="fw-semibold text-dark small">
                              {lv.start_date === lv.end_date
                                ? lv.start_date
                                : `${lv.start_date} – ${lv.end_date}`}
                            </span>
                            {canReview && (
                              <span className="pill pill-neutral">
                                {lv.faculty_name} ({lv.faculty_code})
                              </span>
                            )}
                            {getLeaveStatusPill(lv.status)}
                          </div>
                          <div className="text-muted small mt-1">{lv.reason}</div>
                          {lv.reviewed_by_name && (
                            <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                              Reviewed by {lv.reviewed_by_name}
                              {lv.review_notes ? ` · Note: ${lv.review_notes}` : ''}
                            </div>
                          )}
                        </div>

                        <div className="d-flex gap-2 flex-wrap">
                          {isHod && lv.status === 'pending' && (
                            <>
                              <button
                                className="btn btn-sm btn-ink"
                                onClick={() => handleReviewLeave(lv.id, 'approved')}
                              >
                                Accept Leave
                              </button>
                              <button
                                className="btn btn-sm btn-subtle text-danger"
                                onClick={() => handleReviewLeave(lv.id, 'rejected')}
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {(lv.status === 'pending' || isApproved) && (
                            <button
                              className="btn btn-sm btn-subtle text-muted"
                              onClick={() => handleCancelLeave(lv.id)}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>

                      {(lv.status === 'pending' || isApproved) && (
                        <div>
                          {lv.disruptedSlots.length === 0 ? (
                            <div className="p-3 px-4 text-muted small">
                              No scheduled lectures fall within this date range.
                            </div>
                          ) : (
                            <div className="table-responsive">
                              <table className="table table-minimal mb-0">
                                <thead>
                                  <tr>
                                    <th>Date &amp; Period</th>
                                    <th>Batch &amp; Room</th>
                                    <th>Subject</th>
                                    <th>Allotted Substitute</th>
                                    {isHod && <th className="text-end">Action</th>}
                                  </tr>
                                </thead>
                                <tbody>
                                  {lv.disruptedSlots.map((slot) => (
                                    <tr key={slot.id}>
                                      <td>
                                        <div className="fw-medium text-dark small">
                                          {slot.substitution_date} &middot; {slot.day_of_week}
                                        </div>
                                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                          {slot.slot_label} ({slot.start_time}–{slot.end_time})
                                        </div>
                                      </td>
                                      <td>
                                        <div className="fw-medium small">{slot.batch_name}</div>
                                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                          {slot.classroom}
                                        </div>
                                      </td>
                                      <td>
                                        <div className="small fw-medium text-dark">
                                          {slot.subject_code} &mdash; {slot.subject_name}
                                        </div>
                                        <span className="pill pill-neutral mt-1">
                                          {slot.subject_domain}
                                        </span>
                                      </td>
                                      <td>
                                        {getSubStatusPill(slot.status)}
                                        {slot.substitute_name && (
                                          <div className="small text-dark mt-1">
                                            {slot.substitute_name}
                                          </div>
                                        )}
                                      </td>
                                      {isHod && (
                                        <td className="text-end">
                                          {isApproved ? (
                                            <button
                                              className={`btn btn-sm ${
                                                slot.substitute_faculty_id ? 'btn-subtle' : 'btn-ink'
                                              }`}
                                              onClick={() => openRecommendations(slot.id)}
                                              disabled={loadingRecs}
                                            >
                                              {slot.substitute_faculty_id
                                                ? 'Reassign'
                                                : 'Allot Substitute'}
                                            </button>
                                          ) : (
                                            <span className="text-muted small">Approve first</span>
                                          )}
                                        </td>
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INCOMING ALLOTTED SUBSTITUTION DUTIES (FACULTY) */}
      {!canReview && activeTab === 'incoming' && (
        <div className="minimal-card overflow-hidden">
          <div className="px-4 py-3 border-bottom" style={{ borderColor: '#e2e8f0' }}>
            <h6 className="fw-semibold mb-0">Substitution Duties Allotted to Me</h6>
          </div>
          {incomingSubs.length === 0 ? (
            <div className="p-5 text-center text-muted small">
              No substitution duties have been allotted to you.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-minimal mb-0">
                <thead>
                  <tr>
                    <th>Date &amp; Period</th>
                    <th>Covering For</th>
                    <th>Batch &amp; Room</th>
                    <th>Subject</th>
                    <th>Allotted By</th>
                    <th>Status</th>
                    <th className="text-end">Acknowledgement</th>
                  </tr>
                </thead>
                <tbody>
                  {incomingSubs.map((sub) => (
                    <tr key={sub.id}>
                      <td>
                        <div className="fw-medium text-dark small">
                          {sub.substitution_date} &middot; {sub.day_of_week}
                        </div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                          {sub.slot_label} ({sub.start_time}–{sub.end_time})
                        </div>
                      </td>
                      <td>
                        <div className="fw-medium small text-dark">{sub.original_faculty_name}</div>
                        <span className={`pill mt-1 ${sub.leave_type === 'emergency' ? 'pill-danger' : 'pill-neutral'}`}>
                          {sub.leave_type}
                        </span>
                      </td>
                      <td>
                        <div className="fw-medium small">{sub.batch_name}</div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                          {sub.classroom}
                        </div>
                      </td>
                      <td>
                        <div className="fw-medium small text-dark">
                          {sub.subject_code} &mdash; {sub.subject_name}
                        </div>
                        <span className="pill pill-neutral mt-1">{sub.subject_domain}</span>
                      </td>
                      <td className="small text-secondary">
                        {sub.allotted_by_name || 'HOD'}
                      </td>
                      <td>{getSubStatusPill(sub.status)}</td>
                      <td className="text-end">
                        {sub.status === 'assigned' || sub.status === 'pending' ? (
                          <div className="d-inline-flex gap-2">
                            <button
                              className="btn btn-sm btn-ink"
                              onClick={() => handleRespond(sub.id, 'accept')}
                            >
                              Acknowledge
                            </button>
                            <button
                              className="btn btn-sm btn-subtle text-danger"
                              onClick={() => handleRespond(sub.id, 'decline')}
                            >
                              Decline
                            </button>
                          </div>
                        ) : (
                          <span className="text-muted small">
                            {sub.status === 'accepted' ? 'Confirmed' : 'Declined'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBSTITUTE RECOMMENDATION MODAL (COORDINATOR / ADMIN) */}
      {recModalData && (
        <div
          className="modal show d-block"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
          tabIndex="-1"
        >
          <div className="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable">
            <div className="modal-content border-0 rounded-4 overflow-hidden shadow">
              <div className="modal-header border-bottom bg-white px-4 py-3">
                <div>
                  <h6 className="modal-title fw-semibold text-dark mb-0">
                    Allot Substitute Faculty
                  </h6>
                  <div className="small text-muted">
                    {recModalData.slot.substitution_date} ({recModalData.slot.day_of_week}) &middot;{' '}
                    {recModalData.slot.slot_label} ({recModalData.slot.start_time}–{recModalData.slot.end_time}) &middot;{' '}
                    {recModalData.slot.batch_name} ({recModalData.slot.classroom}) &middot;{' '}
                    <strong className="text-dark">{recModalData.slot.subject_name}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setRecModalData(null)}
                />
              </div>

              <div className="modal-body p-4">
                <div className="text-muted small fw-medium mb-3">
                  Eligible Colleagues ({recModalData.recommended.length}) &mdash; ranked by domain match &amp; workload balance
                </div>

                {recModalData.recommended.length === 0 ? (
                  <div className="alert alert-warning small border-0">
                    No eligible colleagues are free during {recModalData.slot.slot_label} within daily limits.
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-2 mb-4">
                    {recModalData.recommended.map((cand, index) => (
                      <div key={cand.id} className="minimal-card p-3">
                        <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-3">
                          <div>
                            <div className="d-flex align-items-center gap-2 flex-wrap">
                              <span className="pill pill-neutral font-monospace">#{index + 1}</span>
                              <span className="fw-semibold text-dark">{cand.name}</span>
                              <span className="font-monospace small text-muted">{cand.faculty_code}</span>
                              {cand.domainMatch ? (
                                <span className="pill pill-success">
                                  Domain Match: {cand.matchedDomain}
                                </span>
                              ) : (
                                <span className="pill pill-neutral">Cross-Domain</span>
                              )}
                            </div>

                            <div className="small text-muted mt-1">
                              {cand.designation} &middot; {cand.department} &middot;{' '}
                              <span className="text-dark fw-medium">
                                Daily load: {cand.currentDailyHours}/{cand.maxDailyHours}h
                              </span>
                            </div>

                            <div className="d-flex flex-wrap gap-1 mt-2">
                              {(cand.subject_domains || []).map((dom) => (
                                <span key={dom} className="pill pill-neutral">
                                  {dom}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="flex-shrink-0">
                            <button
                              className="btn btn-sm btn-ink px-3"
                              disabled={assigningId === cand.id}
                              onClick={() =>
                                handleAllotSubstitute(recModalData.slot.substitution_id, cand.id)
                              }
                            >
                              {assigningId === cand.id
                                ? 'Allotting...'
                                : 'Allot & Notify Faculty'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {recModalData.ineligible.length > 0 && (
                  <div className="pt-3 border-top" style={{ borderColor: '#e2e8f0' }}>
                    <div className="text-muted small fw-medium mb-2">
                      Unavailable Colleagues ({recModalData.ineligible.length})
                    </div>
                    <div className="row g-2">
                      {recModalData.ineligible.map((ex) => (
                        <div key={ex.id} className="col-12 col-md-6">
                          <div className="p-2 px-3 rounded-3 border bg-light d-flex justify-content-between align-items-center small">
                            <div>
                              <div className="fw-medium text-dark">{ex.name}</div>
                              <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                                {ex.department}
                              </div>
                            </div>
                            <span className="pill pill-danger">{ex.reason}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-footer border-top bg-light px-4 py-3">
                <button
                  type="button"
                  className="btn btn-sm btn-subtle px-3"
                  onClick={() => setRecModalData(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
