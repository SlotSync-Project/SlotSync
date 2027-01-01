import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { validateLectureLogForm, validateTopicForm } from '../utils/validators';

export default function SyllabusTracker() {
  const { user } = useAuth();
  const canManageTopics = ['admin', 'hod'].includes(user?.role);

  const [assignments, setAssignments] = useState([]);
  const [selectedPair, setSelectedPair] = useState(null);
  const [checklist, setChecklist] = useState(null);
  const [logs, setLogs] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadingChecklist, setLoadingChecklist] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Lecture Log Form
  const todayStr = new Date().toLocaleDateString('en-CA');
  const [logForm, setLogForm] = useState({
    lecture_date: todayStr,
    time_slot_id: '',
    is_substitution: false,
    remarks: '',
    covered_topic_ids: [],
  });
  const [logErrors, setLogErrors] = useState({});
  const [submittingLog, setSubmittingLog] = useState(false);

  // HOD/Admin Add Topic Form
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [topicForm, setTopicForm] = useState({
    unit_number: '1',
    unit_title: '',
    topic_title: '',
  });
  const [topicErrors, setTopicErrors] = useState({});

  const loadInitial = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [assignRes, logsRes, metaRes] = await Promise.all([
        api.get('/syllabus/assignments'),
        api.get('/syllabus/logs'),
        api.get('/schedules/metadata'),
      ]);

      if (assignRes.data.success) {
        const list = assignRes.data.data || [];
        setAssignments(list);
        if (list.length > 0 && !selectedPair) {
          setSelectedPair({ batch_id: list[0].batch_id, subject_id: list[0].subject_id });
        }
      }
      if (logsRes.data.success) {
        setLogs(logsRes.data.data || []);
      }
      if (metaRes.data.success) {
        setTimeSlots(metaRes.data.data.timeSlots || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load syllabus data');
    } finally {
      setLoading(false);
    }
  }, [selectedPair]);

  useEffect(() => {
    loadInitial();
  }, []);

  const loadChecklist = useCallback(async (pair) => {
    if (!pair) return;
    try {
      setLoadingChecklist(true);
      const res = await api.get('/syllabus/checklist', {
        params: { batch_id: pair.batch_id, subject_id: pair.subject_id },
      });
      if (res.data.success) {
        setChecklist(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load syllabus checklist');
    } finally {
      setLoadingChecklist(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPair) {
      loadChecklist(selectedPair);
      setLogForm((prev) => ({ ...prev, covered_topic_ids: [] }));
    }
  }, [selectedPair, loadChecklist]);

  const handleToggleTopic = async (topicId, nextCompleted) => {
    if (!selectedPair) return;
    try {
      setError('');
      const res = await api.post('/syllabus/toggle-topic', {
        batch_id: selectedPair.batch_id,
        syllabus_topic_id: topicId,
        completed: nextCompleted,
      });
      if (res.data.success) {
        loadChecklist(selectedPair);
        // Refresh assignment percentages
        const assignRes = await api.get('/syllabus/assignments');
        if (assignRes.data.success) setAssignments(assignRes.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update topic status');
    }
  };

  const toggleTopicInLogForm = (topicId) => {
    setLogForm((prev) => {
      const exists = prev.covered_topic_ids.includes(topicId);
      return {
        ...prev,
        covered_topic_ids: exists
          ? prev.covered_topic_ids.filter((id) => id !== topicId)
          : [...prev.covered_topic_ids, topicId],
      };
    });
  };

  const handleCreateLog = async (e) => {
    e.preventDefault();
    if (!selectedPair) return;
    setError('');
    setSuccessMsg('');

    const errs = validateLectureLogForm({
      batch_id: selectedPair.batch_id,
      subject_id: selectedPair.subject_id,
      lecture_date: logForm.lecture_date,
      remarks: logForm.remarks,
    });
    setLogErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setSubmittingLog(true);
      const res = await api.post('/syllabus/logs', {
        batch_id: selectedPair.batch_id,
        subject_id: selectedPair.subject_id,
        lecture_date: logForm.lecture_date,
        time_slot_id: logForm.time_slot_id ? parseInt(logForm.time_slot_id, 10) : null,
        is_substitution: logForm.is_substitution,
        remarks: logForm.remarks.trim(),
        covered_topic_ids: logForm.covered_topic_ids,
      });

      if (res.data.success) {
        setSuccessMsg(res.data.message);
        setLogForm((prev) => ({ ...prev, remarks: '', covered_topic_ids: [] }));
        loadChecklist(selectedPair);
        const [assignRes, logsRes] = await Promise.all([
          api.get('/syllabus/assignments'),
          api.get('/syllabus/logs'),
        ]);
        if (assignRes.data.success) setAssignments(assignRes.data.data || []);
        if (logsRes.data.success) setLogs(logsRes.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log lecture');
    } finally {
      setSubmittingLog(false);
    }
  };

  const handleAddTopic = async (e) => {
    e.preventDefault();
    if (!selectedPair) return;
    const errs = validateTopicForm(topicForm);
    setTopicErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setError('');
      const res = await api.post('/syllabus/topics', {
        subject_id: selectedPair.subject_id,
        unit_number: parseInt(topicForm.unit_number, 10),
        unit_title: topicForm.unit_title.trim(),
        topic_title: topicForm.topic_title.trim(),
      });
      if (res.data.success) {
        setSuccessMsg('Syllabus topic added');
        setTopicForm({ unit_number: topicForm.unit_number, unit_title: '', topic_title: '' });
        setShowAddTopic(false);
        loadChecklist(selectedPair);
        const assignRes = await api.get('/syllabus/assignments');
        if (assignRes.data.success) setAssignments(assignRes.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add topic');
    }
  };

  const handleDeleteTopic = async (topicId) => {
    if (!window.confirm('Delete this syllabus topic?')) return;
    try {
      const res = await api.delete(`/syllabus/topics/${topicId}`);
      if (res.data.success) {
        loadChecklist(selectedPair);
        const assignRes = await api.get('/syllabus/assignments');
        if (assignRes.data.success) setAssignments(assignRes.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete topic');
    }
  };

  const activeAssignment = assignments.find(
    (a) =>
      selectedPair &&
      a.batch_id === selectedPair.batch_id &&
      a.subject_id === selectedPair.subject_id
  );

  const pendingTopics = (checklist?.units || [])
    .flatMap((u) => u.topics.map((t) => ({ ...t, unit_number: u.unit_number })))
    .filter((t) => !t.completed);

  return (
    <div className="container-fluid px-4 py-4">
      <div className="mb-4">
        <h4 className="fw-semibold mb-1 text-dark">
          {canManageTopics ? 'Faculty Progress & Syllabus Tracker' : 'Daily Lecture Logging & Syllabus Tracker'}
        </h4>
        <p className="text-muted small mb-0">
          Track unit-wise syllabus completion per batch and record daily conducted lectures
        </p>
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

      {loading ? (
        <div className="minimal-card p-5 text-center text-muted small">Loading subjects...</div>
      ) : assignments.length === 0 ? (
        <div className="minimal-card p-5 text-center text-muted small">
          No batch-subject assignments found yet.
        </div>
      ) : (
        <>
          {/* Assignment Cards Selector */}
          <div className="row g-3 mb-4">
            {assignments.map((a) => {
              const isSelected =
                selectedPair &&
                selectedPair.batch_id === a.batch_id &&
                selectedPair.subject_id === a.subject_id;
              return (
                <div key={`${a.batch_id}-${a.subject_id}`} className="col-12 col-sm-6 col-lg-4 col-xl-3">
                  <div
                    className={`minimal-card minimal-card-hover p-3 h-100 ${
                      isSelected ? 'border-dark' : ''
                    }`}
                    style={{
                      cursor: 'pointer',
                      borderWidth: isSelected ? '2px' : '1px',
                    }}
                    onClick={() =>
                      setSelectedPair({ batch_id: a.batch_id, subject_id: a.subject_id })
                    }
                  >
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="pill pill-neutral font-monospace">{a.batch_name}</span>
                      <span className="fw-semibold small text-dark">{a.completion_percent}%</span>
                    </div>
                    <div className="fw-semibold text-dark small">
                      {a.subject_code} &mdash; {a.subject_name}
                    </div>
                    <div className="text-muted mt-1" style={{ fontSize: '0.74rem' }}>
                      {a.completed_topics}/{a.total_topics} topics &middot; {a.pending_topics} pending
                    </div>
                    {a.faculty_names && (
                      <div className="text-muted mt-1" style={{ fontSize: '0.72rem' }}>
                        {a.faculty_names}
                      </div>
                    )}
                    <div className="progress mt-2" style={{ height: '5px', backgroundColor: '#e2e8f0' }}>
                      <div
                        className="progress-bar"
                        style={{ width: `${a.completion_percent}%`, backgroundColor: '#0f172a' }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="row g-4 mb-4">
            {/* Left: Unit-wise Syllabus Checklist */}
            <div className="col-12 col-lg-7">
              <div className="minimal-card overflow-hidden h-100">
                <div
                  className="px-4 py-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2"
                  style={{ borderColor: '#e2e8f0' }}
                >
                  <div>
                    <h6 className="fw-semibold text-dark mb-0">
                      {activeAssignment
                        ? `${activeAssignment.batch_name} · ${activeAssignment.subject_code} ${activeAssignment.subject_name}`
                        : 'Syllabus Checklist'}
                    </h6>
                    {checklist && (
                      <span className="text-muted" style={{ fontSize: '0.76rem' }}>
                        {checklist.completed_topics} covered &middot; {checklist.pending_topics} pending ({checklist.completion_percent}%)
                      </span>
                    )}
                  </div>

                  {canManageTopics && (
                    <button
                      type="button"
                      className="btn btn-sm btn-subtle"
                      onClick={() => setShowAddTopic(!showAddTopic)}
                    >
                      <i className="bi bi-plus-lg me-1" />
                      Add Topic
                    </button>
                  )}
                </div>

                {canManageTopics && showAddTopic && (
                  <form
                    onSubmit={handleAddTopic}
                    className="p-3 px-4 bg-light border-bottom"
                    style={{ borderColor: '#e2e8f0' }}
                    noValidate
                  >
                    <div className="row g-2">
                      <div className="col-3 col-sm-2">
                        <input
                          type="number"
                          min="1"
                          max="12"
                          className={`form-control form-control-sm ${topicErrors.unit_number ? 'is-invalid' : ''}`}
                          placeholder="Unit"
                          value={topicForm.unit_number}
                          onChange={(e) => setTopicForm({ ...topicForm, unit_number: e.target.value })}
                        />
                      </div>
                      <div className="col-9 col-sm-4">
                        <input
                          type="text"
                          className={`form-control form-control-sm ${topicErrors.unit_title ? 'is-invalid' : ''}`}
                          placeholder="Unit title"
                          value={topicForm.unit_title}
                          onChange={(e) => setTopicForm({ ...topicForm, unit_title: e.target.value })}
                        />
                      </div>
                      <div className="col-12 col-sm-4">
                        <input
                          type="text"
                          className={`form-control form-control-sm ${topicErrors.topic_title ? 'is-invalid' : ''}`}
                          placeholder="Topic title"
                          value={topicForm.topic_title}
                          onChange={(e) => setTopicForm({ ...topicForm, topic_title: e.target.value })}
                        />
                      </div>
                      <div className="col-12 col-sm-2">
                        <button type="submit" className="btn btn-sm btn-ink w-100">
                          Save
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {loadingChecklist ? (
                  <div className="p-5 text-center text-muted small">Loading checklist...</div>
                ) : !checklist || checklist.units.length === 0 ? (
                  <div className="p-5 text-center text-muted small">
                    No syllabus units defined for this subject yet.
                  </div>
                ) : (
                  <div className="p-4 d-flex flex-column gap-4">
                    {checklist.units.map((unit) => (
                      <div key={unit.unit_number}>
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <div className="fw-semibold text-dark small">
                            Unit {unit.unit_number}: {unit.unit_title}
                          </div>
                          <span className="pill pill-neutral">
                            {unit.completed_topics}/{unit.total_topics} ({unit.completion_percent}%)
                          </span>
                        </div>

                        <div className="d-flex flex-column gap-1">
                          {unit.topics.map((topic) => (
                            <div
                              key={topic.id}
                              className="d-flex justify-content-between align-items-center p-2 px-3 rounded-3 border bg-white"
                            >
                              <label
                                className="d-flex align-items-center gap-2 mb-0 flex-grow-1"
                                style={{ cursor: 'pointer' }}
                              >
                                <input
                                  type="checkbox"
                                  className="form-check-input mt-0"
                                  checked={topic.completed}
                                  onChange={(e) => handleToggleTopic(topic.id, e.target.checked)}
                                />
                                <span
                                  className={`small ${
                                    topic.completed
                                      ? 'text-muted text-decoration-line-through'
                                      : 'text-dark'
                                  }`}
                                >
                                  {topic.topic_title}
                                </span>
                              </label>

                              <div className="d-flex align-items-center gap-2">
                                {topic.completed && (
                                  <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                                    {topic.completed_date}
                                  </span>
                                )}
                                {canManageTopics && (
                                  <button
                                    type="button"
                                    className="btn btn-sm text-muted p-0"
                                    onClick={() => handleDeleteTopic(topic.id)}
                                    title="Delete topic"
                                  >
                                    <i className="bi bi-x" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Record Daily Lecture Log */}
            <div className="col-12 col-lg-5">
              <div className="minimal-card p-4 h-100">
                <h6 className="fw-semibold mb-1">Record Daily Lecture</h6>
                <p className="text-muted small mb-3">
                  Log a conducted lecture for{' '}
                  <strong>
                    {activeAssignment
                      ? `${activeAssignment.batch_name} (${activeAssignment.subject_code})`
                      : 'selected batch'}
                  </strong>{' '}
                  and tick off covered topics.
                </p>

                <form onSubmit={handleCreateLog} noValidate>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-medium text-secondary">Lecture Date *</label>
                      <input
                        type="date"
                        max={todayStr}
                        className={`form-control ${logErrors.lecture_date ? 'is-invalid' : ''}`}
                        value={logForm.lecture_date}
                        onChange={(e) => {
                          setLogForm({ ...logForm, lecture_date: e.target.value });
                          setLogErrors({ ...logErrors, lecture_date: '' });
                        }}
                      />
                      {logErrors.lecture_date && (
                        <div className="invalid-feedback">{logErrors.lecture_date}</div>
                      )}
                    </div>

                    <div className="col-6">
                      <label className="form-label small fw-medium text-secondary">Period</label>
                      <select
                        className="form-select"
                        value={logForm.time_slot_id}
                        onChange={(e) => setLogForm({ ...logForm, time_slot_id: e.target.value })}
                      >
                        <option value="">Any / Extra</option>
                        {timeSlots.map((ts) => (
                          <option key={ts.id} value={ts.id}>
                            {ts.label} ({ts.start_time})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="form-check mb-3">
                    <input
                      id="subCheck"
                      type="checkbox"
                      className="form-check-input"
                      checked={logForm.is_substitution}
                      onChange={(e) =>
                        setLogForm({ ...logForm, is_substitution: e.target.checked })
                      }
                    />
                    <label htmlFor="subCheck" className="form-check-label small text-secondary">
                      Conducted as allotted substitute lecture
                    </label>
                  </div>

                  {pendingTopics.length > 0 && (
                    <div className="mb-3">
                      <label className="form-label small fw-medium text-secondary">
                        Tick Covered Pending Topics (Optional)
                      </label>
                      <div
                        className="p-2 rounded-3 border bg-light d-flex flex-column gap-1"
                        style={{ maxHeight: '170px', overflowY: 'auto' }}
                      >
                        {pendingTopics.map((pt) => (
                          <label
                            key={pt.id}
                            className="d-flex align-items-center gap-2 small px-2 py-1 rounded bg-white border mb-0"
                            style={{ cursor: 'pointer' }}
                          >
                            <input
                              type="checkbox"
                              className="form-check-input mt-0"
                              checked={logForm.covered_topic_ids.includes(pt.id)}
                              onChange={() => toggleTopicInLogForm(pt.id)}
                            />
                            <span className="text-dark">
                              <span className="text-muted me-1">U{pt.unit_number}:</span>
                              {pt.topic_title}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mb-3">
                    <label className="form-label small fw-medium text-secondary">
                      Lecture Remarks / Summary
                    </label>
                    <textarea
                      rows="2"
                      className={`form-control ${logErrors.remarks ? 'is-invalid' : ''}`}
                      placeholder="Topics discussed, assignment notes, attendance highlights..."
                      value={logForm.remarks}
                      onChange={(e) => setLogForm({ ...logForm, remarks: e.target.value })}
                    />
                    {logErrors.remarks && (
                      <div className="invalid-feedback">{logErrors.remarks}</div>
                    )}
                  </div>

                  <button type="submit" disabled={submittingLog} className="btn btn-ink w-100 py-2">
                    {submittingLog ? 'Saving Lecture Log...' : 'Log Lecture & Update Syllabus'}
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* Recent Lecture Logs Table */}
          <div className="minimal-card overflow-hidden">
            <div
              className="px-4 py-3 border-bottom d-flex justify-content-between align-items-center"
              style={{ borderColor: '#e2e8f0' }}
            >
              <h6 className="fw-semibold text-dark mb-0">Recent Conducted Lecture Logs</h6>
              <span className="text-muted small">{logs.length} record(s)</span>
            </div>

            {logs.length === 0 ? (
              <div className="p-4 text-center text-muted small">No lectures logged yet.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-minimal mb-0">
                  <thead>
                    <tr>
                      <th>Date</th>
                      {canManageTopics && <th>Faculty</th>}
                      <th>Batch &amp; Subject</th>
                      <th>Type</th>
                      <th>Topics Covered</th>
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((lg) => (
                      <tr key={lg.id}>
                        <td className="text-nowrap">
                          <div className="fw-medium text-dark small">{lg.lecture_date}</div>
                          {lg.slot_label && (
                            <div className="text-muted" style={{ fontSize: '0.73rem' }}>
                              {lg.slot_label}
                            </div>
                          )}
                        </td>
                        {canManageTopics && (
                          <td className="small text-dark fw-medium">{lg.faculty_name}</td>
                        )}
                        <td>
                          <div className="fw-medium text-dark small">
                            {lg.subject_code} &mdash; {lg.subject_name}
                          </div>
                          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                            {lg.batch_name} &middot; {lg.classroom}
                          </div>
                        </td>
                        <td>
                          <span className={`pill ${lg.is_substitution ? 'pill-info' : 'pill-neutral'}`}>
                            {lg.is_substitution ? 'Substitution' : 'Regular'}
                          </span>
                        </td>
                        <td>
                          {Array.isArray(lg.covered_topics) && lg.covered_topics.length > 0 ? (
                            <div className="d-flex flex-wrap gap-1">
                              {lg.covered_topics.map((t) => (
                                <span key={t.id} className="pill pill-success">
                                  U{t.unit_number}: {t.topic_title}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted small">—</span>
                          )}
                        </td>
                        <td className="small text-secondary">{lg.remarks || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
