import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { validateBatchForm, validateSubjectForm } from '../utils/validators';

export default function Scheduling() {
  const { user } = useAuth();
  const isAdmin = ['admin', 'hod'].includes(user?.role);

  const [metadata, setMetadata] = useState({
    daysOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    timeSlots: [],
    batches: [],
    subjects: [],
    faculty: [],
    departmentSettings: [],
  });
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [activeTab, setActiveTab] = useState('timetable');
  const [viewMode, setViewMode] = useState(isAdmin ? 'batch' : 'my_schedule');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [selectedFacultyId, setSelectedFacultyId] = useState('');

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    batch_id: '',
    subject_id: '',
    faculty_id: '',
    day_of_week: 'Monday',
    time_slot_id: '',
  });
  const [availabilityList, setAvailabilityList] = useState([]);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [submittingAssign, setSubmittingAssign] = useState(false);

  const [capDept, setCapDept] = useState('Computer Science & Engineering');
  const [capHours, setCapHours] = useState('4');

  const [newBatch, setNewBatch] = useState({
    name: '',
    department: 'Computer Science & Engineering',
    semester: '5',
    classroom: '',
    student_count: '60',
  });

  const [newSubject, setNewSubject] = useState({
    code: '',
    name: '',
    department: 'Computer Science & Engineering',
    semester: '5',
    domain: '',
    weekly_hours: '4',
  });

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [metaRes, schedRes] = await Promise.all([
        api.get('/schedules/metadata'),
        api.get('/schedules'),
      ]);

      if (metaRes.data.success) {
        const meta = metaRes.data.data;
        setMetadata(meta);
        if (!selectedBatchId && meta.batches.length > 0) {
          setSelectedBatchId(String(meta.batches[0].id));
        }
        if (!selectedFacultyId && meta.faculty.length > 0) {
          setSelectedFacultyId(String(meta.faculty[0].id));
        }
      }
      if (schedRes.data.success) {
        setSchedules(schedRes.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load scheduling data');
    } finally {
      setLoading(false);
    }
  }, [selectedBatchId, selectedFacultyId]);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    async function loadAvailability() {
      if (!isAdmin || !showAssignModal || !assignForm.day_of_week || !assignForm.time_slot_id) {
        return;
      }
      try {
        setCheckingAvail(true);
        const res = await api.get('/schedules/availability', {
          params: {
            day_of_week: assignForm.day_of_week,
            time_slot_id: assignForm.time_slot_id,
          },
        });
        if (res.data.success) {
          setAvailabilityList(res.data.data);
        }
      } catch (err) {
        console.warn('Availability check failed:', err.message);
      } finally {
        setCheckingAvail(false);
      }
    }
    loadAvailability();
  }, [isAdmin, showAssignModal, assignForm.day_of_week, assignForm.time_slot_id]);

  const openAssignModal = (day = 'Monday', slotId = '') => {
    const defaultBatch =
      viewMode === 'batch' && selectedBatchId
        ? selectedBatchId
        : metadata.batches[0]?.id
        ? String(metadata.batches[0].id)
        : '';
    const defaultSlot = slotId
      ? String(slotId)
      : metadata.timeSlots[0]?.id
      ? String(metadata.timeSlots[0].id)
      : '';
    const defaultSubject = metadata.subjects[0]?.id ? String(metadata.subjects[0].id) : '';
    const defaultFaculty =
      viewMode === 'faculty' && selectedFacultyId
        ? selectedFacultyId
        : metadata.faculty[0]?.id
        ? String(metadata.faculty[0].id)
        : '';

    setAssignForm({
      batch_id: defaultBatch,
      subject_id: defaultSubject,
      faculty_id: defaultFaculty,
      day_of_week: day,
      time_slot_id: defaultSlot,
    });
    setError('');
    setShowAssignModal(true);
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmittingAssign(true);
      setError('');
      setSuccessMsg('');
      const res = await api.post('/schedules', {
        batch_id: parseInt(assignForm.batch_id, 10),
        subject_id: parseInt(assignForm.subject_id, 10),
        faculty_id: parseInt(assignForm.faculty_id, 10),
        day_of_week: assignForm.day_of_week,
        time_slot_id: parseInt(assignForm.time_slot_id, 10),
      });

      if (res.data.success) {
        setSuccessMsg(res.data.message);
        setShowAssignModal(false);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to schedule lecture');
    } finally {
      setSubmittingAssign(false);
    }
  };

  const handleDeleteSchedule = async (scheduleId) => {
    if (!window.confirm('Remove this lecture from the timetable?')) return;
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.delete(`/schedules/${scheduleId}`);
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove schedule entry');
    }
  };

  const handleUpdateDailyCap = async (e) => {
    e.preventDefault();
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.put('/schedules/settings/daily-cap', {
        department: capDept,
        max_daily_hours: parseFloat(capHours),
      });
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update daily cap');
    }
  };

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    const errs = validateBatchForm(newBatch);
    if (Object.keys(errs).length > 0) {
      setError(Object.values(errs)[0]);
      return;
    }
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.post('/schedules/batches', newBatch);
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        setNewBatch({
          name: '',
          department: 'Computer Science & Engineering',
          semester: '5',
          classroom: '',
          student_count: '60',
        });
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create batch');
    }
  };

  const handleDeleteBatch = async (id, name) => {
    if (!window.confirm(`Delete batch "${name}" and all its scheduled classes?`)) return;
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.delete(`/schedules/batches/${id}`);
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        if (String(id) === selectedBatchId) setSelectedBatchId('');
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete batch');
    }
  };

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    const errs = validateSubjectForm(newSubject);
    if (Object.keys(errs).length > 0) {
      setError(Object.values(errs)[0]);
      return;
    }
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.post('/schedules/subjects', newSubject);
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        setNewSubject({
          code: '',
          name: '',
          department: 'Computer Science & Engineering',
          semester: '5',
          domain: '',
          weekly_hours: '4',
        });
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create subject');
    }
  };

  const handleDeleteSubject = async (id) => {
    if (!window.confirm('Delete this subject?')) return;
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.delete(`/schedules/subjects/${id}`);
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete subject');
    }
  };

  const filteredSchedules = schedules.filter((sc) => {
    if (viewMode === 'my_schedule') return sc.faculty_id === user?.id;
    if (viewMode === 'batch') return String(sc.batch_id) === String(selectedBatchId);
    if (viewMode === 'faculty') return String(sc.faculty_id) === String(selectedFacultyId);
    return true;
  });

  const activeBatch = metadata.batches.find((b) => String(b.id) === String(selectedBatchId));
  const activeFaculty = metadata.faculty.find((f) => String(f.id) === String(selectedFacultyId));

  const activeFacDept =
    viewMode === 'my_schedule' ? user?.department : activeFaculty?.department;
  const activeCapObj =
    metadata.departmentSettings.find((d) => d.department === activeFacDept) ||
    metadata.departmentSettings.find((d) => d.department === 'DEFAULT');
  const activeDailyCap = activeCapObj ? activeCapObj.max_daily_hours : 4;

  const getDailyHours = (day) =>
    filteredSchedules
      .filter((s) => s.day_of_week === day)
      .reduce((sum, s) => sum + (s.duration_hours || 1), 0);

  const getCellEntry = (day, slotId) =>
    filteredSchedules.find(
      (s) => s.day_of_week === day && Number(s.time_slot_id) === Number(slotId)
    );

  return (
    <div className="container-fluid px-4 py-4">
      {/* Header */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-4 gap-3">
        <div>
          <h4 className="fw-semibold mb-1 text-dark">
            {isAdmin ? 'Batch Scheduling & Clash Prevention' : 'Weekly Timetable'}
          </h4>
          <p className="text-muted small mb-0">
            Dedicated batch classrooms, double-booking guards, and daily teaching hour limits
          </p>
        </div>

        {isAdmin && (
          <button
            className="btn btn-sm btn-ink px-3 py-2"
            onClick={() => openAssignModal()}
            disabled={metadata.batches.length === 0 || metadata.subjects.length === 0}
          >
            <i className="bi bi-plus-lg me-1" />
            Assign Lecture
          </button>
        )}
      </div>

      {/* Alerts */}
      {error && (
        <div className="alert alert-danger alert-dismissible fade show py-2 px-3 small rounded-3 border-0" role="alert">
          <i className="bi bi-exclamation-triangle me-2" />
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

      {/* Daily Teaching Hours Cap Bar (Admin) */}
      {isAdmin && (
        <div className="minimal-card p-3 px-4 mb-4">
          <div className="row align-items-center g-3">
            <div className="col-12 col-lg-6">
              <div className="text-muted small fw-medium mb-1">Daily Teaching Hours Cap</div>
              <div className="d-flex flex-wrap gap-2">
                {metadata.departmentSettings.map((ds) => (
                  <span key={ds.department} className="pill pill-neutral">
                    {ds.department}: <strong className="text-dark">{ds.max_daily_hours}h</strong>
                  </span>
                ))}
              </div>
            </div>

            <div className="col-12 col-lg-6">
              <form className="row g-2 align-items-center justify-content-lg-end" onSubmit={handleUpdateDailyCap}>
                <div className="col-auto">
                  <select
                    className="form-select form-select-sm"
                    value={capDept}
                    onChange={(e) => setCapDept(e.target.value)}
                  >
                    <option value="DEFAULT">DEFAULT</option>
                    <option value="Computer Science & Engineering">Computer Science &amp; Engineering</option>
                    <option value="Information Technology">Information Technology</option>
                    {[...new Set(metadata.batches.map((b) => b.department))].map(
                      (d) =>
                        d !== 'Computer Science & Engineering' &&
                        d !== 'Information Technology' && (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        )
                    )}
                  </select>
                </div>
                <div className="col-auto" style={{ width: '80px' }}>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="12"
                    className="form-control form-control-sm"
                    value={capHours}
                    onChange={(e) => setCapHours(e.target.value)}
                    required
                  />
                </div>
                <div className="col-auto">
                  <button type="submit" className="btn btn-sm btn-subtle px-3">
                    Update Cap
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="mb-4">
        <div className="segmented-tabs">
          <button
            className={`segmented-tab ${activeTab === 'timetable' ? 'active' : ''}`}
            onClick={() => setActiveTab('timetable')}
          >
            Timetable Grid
          </button>
          {isAdmin && (
            <>
              <button
                className={`segmented-tab ${activeTab === 'batches' ? 'active' : ''}`}
                onClick={() => setActiveTab('batches')}
              >
                Batches &amp; Classrooms ({metadata.batches.length})
              </button>
              <button
                className={`segmented-tab ${activeTab === 'subjects' ? 'active' : ''}`}
                onClick={() => setActiveTab('subjects')}
              >
                Subjects &amp; Domains ({metadata.subjects.length})
              </button>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: TIMETABLE GRID */}
      {activeTab === 'timetable' && (
        <div className="minimal-card overflow-hidden">
          <div className="px-4 py-3 border-bottom d-flex flex-wrap gap-3 align-items-center justify-content-between" style={{ borderColor: '#e2e8f0' }}>
            <div className="segmented-tabs">
              {!isAdmin && (
                <button
                  className={`segmented-tab ${viewMode === 'my_schedule' ? 'active' : ''}`}
                  onClick={() => setViewMode('my_schedule')}
                >
                  My Schedule
                </button>
              )}
              <button
                className={`segmented-tab ${viewMode === 'batch' ? 'active' : ''}`}
                onClick={() => setViewMode('batch')}
              >
                By Batch
              </button>
              {isAdmin && (
                <button
                  className={`segmented-tab ${viewMode === 'faculty' ? 'active' : ''}`}
                  onClick={() => setViewMode('faculty')}
                >
                  By Faculty
                </button>
              )}
            </div>

            <div className="d-flex align-items-center gap-2 flex-wrap">
              {viewMode === 'batch' && (
                <>
                  <select
                    className="form-select form-select-sm"
                    style={{ minWidth: '220px' }}
                    value={selectedBatchId}
                    onChange={(e) => setSelectedBatchId(e.target.value)}
                  >
                    {metadata.batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} — {b.classroom}
                      </option>
                    ))}
                  </select>
                  {activeBatch && (
                    <span className="pill pill-neutral">
                      <i className="bi bi-door-closed" />
                      {activeBatch.classroom}
                    </span>
                  )}
                </>
              )}

              {viewMode === 'faculty' && (
                <select
                  className="form-select form-select-sm"
                  style={{ minWidth: '240px' }}
                  value={selectedFacultyId}
                  onChange={(e) => setSelectedFacultyId(e.target.value)}
                >
                  {metadata.faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.faculty_id})
                    </option>
                  ))}
                </select>
              )}

              {viewMode === 'my_schedule' && (
                <span className="pill pill-neutral">{user?.name}</span>
              )}
            </div>
          </div>

          {loading ? (
            <div className="text-center py-5 text-muted small">Loading timetable...</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-bordered align-middle mb-0" style={{ borderColor: '#e2e8f0' }}>
                <thead className="text-center" style={{ backgroundColor: '#f8fafc' }}>
                  <tr>
                    <th style={{ width: '12%' }} className="small text-uppercase text-muted fw-semibold py-3">
                      Day
                    </th>
                    {metadata.timeSlots.map((slot) => (
                      <th key={slot.id} style={{ width: '14.6%' }} className="py-2">
                        <div className="fw-semibold text-dark small">{slot.label}</div>
                        <div className="text-muted fw-normal" style={{ fontSize: '0.72rem' }}>
                          {slot.start_time} – {slot.end_time}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {metadata.daysOfWeek.map((day) => {
                    const dayHours = getDailyHours(day);
                    return (
                      <tr key={day}>
                        <td className="text-center bg-light">
                          <div className="fw-semibold text-dark small">{day}</div>
                          {(viewMode === 'faculty' || viewMode === 'my_schedule') && (
                            <span
                              className={`pill mt-1 ${
                                dayHours >= activeDailyCap ? 'pill-warning' : 'pill-neutral'
                              }`}
                            >
                              {dayHours}/{activeDailyCap}h
                            </span>
                          )}
                        </td>

                        {metadata.timeSlots.map((slot) => {
                          const entry = getCellEntry(day, slot.id);
                          return (
                            <td key={slot.id} className="p-2" style={{ verticalAlign: 'top' }}>
                              {entry ? (
                                <div className="slot-card position-relative">
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      className="btn btn-sm text-muted p-0 position-absolute top-0 end-0 me-2 mt-1"
                                      title="Remove"
                                      onClick={() => handleDeleteSchedule(entry.id)}
                                    >
                                      <i className="bi bi-x" />
                                    </button>
                                  )}
                                  <div className="font-monospace text-muted" style={{ fontSize: '0.7rem' }}>
                                    {entry.subject_code}
                                  </div>
                                  <div className="fw-semibold text-dark small lh-sm mb-1 pe-3">
                                    {entry.subject_name}
                                  </div>
                                  {viewMode === 'batch' ? (
                                    <div className="text-secondary" style={{ fontSize: '0.74rem' }}>
                                      {entry.faculty_name}
                                    </div>
                                  ) : (
                                    <div className="text-secondary" style={{ fontSize: '0.74rem' }}>
                                      {entry.batch_name} &middot; {entry.classroom}
                                    </div>
                                  )}
                                </div>
                              ) : isAdmin && viewMode === 'batch' ? (
                                <button
                                  type="button"
                                  className="slot-empty-btn"
                                  onClick={() => openAssignModal(day, slot.id)}
                                >
                                  + Assign
                                </button>
                              ) : (
                                <div className="text-center py-3 text-muted small opacity-50">—</div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BATCHES & PERMANENT CLASSROOMS */}
      {isAdmin && activeTab === 'batches' && (
        <div className="row g-4">
          <div className="col-12 col-lg-4">
            <div className="minimal-card p-4">
              <h6 className="fw-semibold mb-1">Add Batch &amp; Classroom</h6>
              <p className="text-muted small mb-3">
                Each batch maps permanently to one dedicated classroom.
              </p>
              <form onSubmit={handleCreateBatch}>
                <div className="mb-3">
                  <label className="form-label small fw-medium text-secondary">Batch Name *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. CSE-3C"
                    value={newBatch.name}
                    onChange={(e) => setNewBatch({ ...newBatch, name: e.target.value })}
                    required
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-medium text-secondary">Permanent Classroom *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. LH-303 (Academic Block A)"
                    value={newBatch.classroom}
                    onChange={(e) => setNewBatch({ ...newBatch, classroom: e.target.value })}
                    required
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-medium text-secondary">Department *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={newBatch.department}
                    onChange={(e) => setNewBatch({ ...newBatch, department: e.target.value })}
                    required
                  />
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label small fw-medium text-secondary">Semester</label>
                    <input
                      type="number"
                      min="1"
                      max="12"
                      className="form-control"
                      value={newBatch.semester}
                      onChange={(e) => setNewBatch({ ...newBatch, semester: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-medium text-secondary">Strength</label>
                    <input
                      type="number"
                      min="1"
                      className="form-control"
                      value={newBatch.student_count}
                      onChange={(e) => setNewBatch({ ...newBatch, student_count: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-ink w-100 py-2">
                  Create Batch
                </button>
              </form>
            </div>
          </div>

          <div className="col-12 col-lg-8">
            <div className="minimal-card overflow-hidden">
              <div className="px-4 py-3 border-bottom" style={{ borderColor: '#e2e8f0' }}>
                <h6 className="fw-semibold mb-0">Batches &amp; Allocated Classrooms</h6>
              </div>
              <div className="table-responsive">
                <table className="table table-minimal mb-0">
                  <thead>
                    <tr>
                      <th>Batch</th>
                      <th>Classroom</th>
                      <th>Department</th>
                      <th>Semester</th>
                      <th>Strength</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metadata.batches.map((b) => (
                      <tr key={b.id}>
                        <td className="fw-semibold text-dark small">{b.name}</td>
                        <td>
                          <span className="pill pill-neutral">{b.classroom}</span>
                        </td>
                        <td className="small text-secondary">{b.department}</td>
                        <td className="small">Sem {b.semester}</td>
                        <td className="small">{b.student_count}</td>
                        <td className="text-end">
                          <button
                            className="btn btn-sm btn-subtle text-danger px-2 py-1"
                            onClick={() => handleDeleteBatch(b.id, b.name)}
                          >
                            <i className="bi bi-trash" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUBJECTS & DOMAINS */}
      {isAdmin && activeTab === 'subjects' && (
        <div className="row g-4">
          <div className="col-12 col-lg-4">
            <div className="minimal-card p-4">
              <h6 className="fw-semibold mb-1">Add Subject</h6>
              <p className="text-muted small mb-3">
                Subject domains link to faculty profiles for substitute matching.
              </p>
              <form onSubmit={handleCreateSubject}>
                <div className="row g-2 mb-3">
                  <div className="col-5">
                    <label className="form-label small fw-medium text-secondary">Code *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="CS505"
                      value={newSubject.code}
                      onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-7">
                    <label className="form-label small fw-medium text-secondary">Weekly Hours</label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      className="form-control"
                      value={newSubject.weekly_hours}
                      onChange={(e) => setNewSubject({ ...newSubject, weekly_hours: e.target.value })}
                    />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-medium text-secondary">Subject Name *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Computer Networks"
                    value={newSubject.name}
                    onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })}
                    required
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-medium text-secondary">Domain Tag *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Computer Networks"
                    value={newSubject.domain}
                    onChange={(e) => setNewSubject({ ...newSubject, domain: e.target.value })}
                    required
                  />
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-8">
                    <label className="form-label small fw-medium text-secondary">Department *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={newSubject.department}
                      onChange={(e) => setNewSubject({ ...newSubject, department: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-4">
                    <label className="form-label small fw-medium text-secondary">Sem</label>
                    <input
                      type="number"
                      min="1"
                      max="12"
                      className="form-control"
                      value={newSubject.semester}
                      onChange={(e) => setNewSubject({ ...newSubject, semester: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-ink w-100 py-2">
                  Add Subject
                </button>
              </form>
            </div>
          </div>

          <div className="col-12 col-lg-8">
            <div className="minimal-card overflow-hidden">
              <div className="px-4 py-3 border-bottom" style={{ borderColor: '#e2e8f0' }}>
                <h6 className="fw-semibold mb-0">Subjects &amp; Domain Mapping</h6>
              </div>
              <div className="table-responsive">
                <table className="table table-minimal mb-0">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Subject</th>
                      <th>Domain</th>
                      <th>Department</th>
                      <th>Sem</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metadata.subjects.map((s) => (
                      <tr key={s.id}>
                        <td className="font-monospace fw-semibold small">{s.code}</td>
                        <td className="fw-medium text-dark small">{s.name}</td>
                        <td>
                          <span className="pill pill-info">{s.domain}</span>
                        </td>
                        <td className="small text-secondary">{s.department}</td>
                        <td className="small">Sem {s.semester}</td>
                        <td className="text-end">
                          <button
                            className="btn btn-sm btn-subtle text-danger px-2 py-1"
                            onClick={() => handleDeleteSubject(s.id)}
                          >
                            <i className="bi bi-trash" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ASSIGN LECTURE MODAL */}
      {showAssignModal && (
        <div
          className="modal show d-block"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
          tabIndex="-1"
        >
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content border-0 rounded-4 overflow-hidden shadow">
              <form onSubmit={handleAssignSubmit}>
                <div className="modal-header border-bottom bg-white px-4 py-3">
                  <h6 className="modal-title fw-semibold">Assign Lecture Slot</h6>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowAssignModal(false)}
                  />
                </div>
                <div className="modal-body p-4">
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Batch *</label>
                      <select
                        className="form-select"
                        value={assignForm.batch_id}
                        onChange={(e) => setAssignForm({ ...assignForm, batch_id: e.target.value })}
                        required
                      >
                        {metadata.batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.classroom})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Subject *</label>
                      <select
                        className="form-select"
                        value={assignForm.subject_id}
                        onChange={(e) => setAssignForm({ ...assignForm, subject_id: e.target.value })}
                        required
                      >
                        {metadata.subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} — {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Day *</label>
                      <select
                        className="form-select"
                        value={assignForm.day_of_week}
                        onChange={(e) => setAssignForm({ ...assignForm, day_of_week: e.target.value })}
                        required
                      >
                        {metadata.daysOfWeek.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Time Slot *</label>
                      <select
                        className="form-select"
                        value={assignForm.time_slot_id}
                        onChange={(e) =>
                          setAssignForm({ ...assignForm, time_slot_id: e.target.value })
                        }
                        required
                      >
                        {metadata.timeSlots.map((ts) => (
                          <option key={ts.id} value={ts.id}>
                            {ts.label} ({ts.start_time} – {ts.end_time})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="form-label small fw-medium text-secondary d-flex justify-content-between">
                      <span>Faculty Member *</span>
                      {checkingAvail && <span className="text-muted small">Checking availability...</span>}
                    </label>

                    <select
                      className="form-select mb-2"
                      value={assignForm.faculty_id}
                      onChange={(e) => setAssignForm({ ...assignForm, faculty_id: e.target.value })}
                      required
                    >
                      {(availabilityList.length > 0 ? availabilityList : metadata.faculty).map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} —{' '}
                          {f.statusReason
                            ? `${f.statusReason} (${f.currentDailyHours}/${f.maxDailyHours}h)`
                            : f.department}
                        </option>
                      ))}
                    </select>

                    {availabilityList.length > 0 && (
                      <div className="p-2 bg-light rounded-3 border" style={{ maxHeight: '150px', overflowY: 'auto' }}>
                        <div className="d-flex flex-column gap-1">
                          {availabilityList.map((f) => (
                            <div
                              key={f.id}
                              className={`d-flex justify-content-between align-items-center px-2 py-1 rounded small ${
                                String(assignForm.faculty_id) === String(f.id) ? 'bg-white border' : ''
                              }`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => setAssignForm({ ...assignForm, faculty_id: String(f.id) })}
                            >
                              <span className="fw-medium text-dark">{f.name}</span>
                              <span className={`pill ${f.available ? 'pill-success' : 'pill-danger'}`}>
                                {f.available
                                  ? `Available (${f.currentDailyHours}/${f.maxDailyHours}h)`
                                  : f.statusReason}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="modal-footer border-top bg-light px-4 py-3">
                  <button
                    type="button"
                    className="btn btn-sm btn-subtle px-3"
                    onClick={() => setShowAssignModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-sm btn-ink px-4"
                    disabled={submittingAssign}
                  >
                    {submittingAssign ? 'Validating...' : 'Assign Lecture'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
