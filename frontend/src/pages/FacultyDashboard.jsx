import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function FacultyDashboard() {
  const { user } = useAuth();
  const todayRaw = WEEKDAYS[new Date().getDay()];
  const defaultDay = todayRaw === 'Sunday' ? 'Monday' : todayRaw;

  const [selectedDay, setSelectedDay] = useState(defaultDay);
  const [workload, setWorkload] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      const [workRes, assignRes, notifRes] = await Promise.all([
        api.get('/syllabus/workload-overview'),
        api.get('/syllabus/assignments'),
        api.get('/notifications'),
      ]);

      if (workRes.data.success) setWorkload(workRes.data.data);
      if (assignRes.data.success) setAssignments(assignRes.data.data || []);
      if (notifRes.data.success) {
        setNotifications((notifRes.data.data || []).filter((n) => !n.is_read));
      }
    } catch (err) {
      console.warn('Could not load faculty dashboard:', err.message);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleDismissNotification = async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } catch {
      // ignore
    }
  };

  const overallSyllabusPct =
    assignments.length > 0
      ? Math.round(
          assignments.reduce((sum, a) => sum + (a.completion_percent || 0), 0) /
            assignments.length
        )
      : 0;

  const activeDayData = workload?.dailyGrid?.find((d) => d.day === selectedDay);

  // Build unified 6-period timeline for selectedDay (Scheduled Lectures + Free Periods)
  const dayPeriods = [];
  if (activeDayData) {
    for (const lec of activeDayData.lectures || []) {
      dayPeriods.push({
        slot_number: lec.slot_number,
        label: lec.slot_label,
        time: `${lec.start_time} – ${lec.end_time}`,
        type: 'lecture',
        lec,
      });
    }
    for (const free of activeDayData.freePeriods || []) {
      dayPeriods.push({
        slot_number: free.slot_number,
        label: free.label,
        time: `${free.start_time} – ${free.end_time}`,
        type: 'free',
      });
    }
    dayPeriods.sort((a, b) => a.slot_number - b.slot_number);
  }

  return (
    <div className="container py-4">
      {/* Unread Substitution / Leave Messages */}
      {notifications.length > 0 && (
        <div className="d-flex flex-column gap-2 mb-4">
          {notifications.slice(0, 3).map((n) => (
            <div
              key={n.id}
              className="minimal-card p-3 px-4 d-flex justify-content-between align-items-start gap-3"
              style={{ borderLeft: '3px solid #0f172a' }}
            >
              <div>
                <div className="d-flex align-items-center gap-2">
                  <span className="pill pill-info">
                    <i className="bi bi-envelope" />
                    New Message
                  </span>
                  <span className="fw-semibold text-dark small">{n.title}</span>
                </div>
                <div className="text-secondary small mt-1">{n.message}</div>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-subtle flex-shrink-0"
                onClick={() => handleDismissNotification(n.id)}
              >
                Mark Read
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Faculty Header */}
      <div className="minimal-card p-4 mb-4">
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
          <div className="d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center fw-semibold text-white flex-shrink-0"
              style={{ width: '52px', height: '52px', fontSize: '1.2rem', backgroundColor: '#0f172a' }}
            >
              {user?.name ? user.name.replace(/^(Dr\.|Prof\.)\s+/i, '').charAt(0).toUpperCase() : 'F'}
            </div>
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <h4 className="fw-semibold mb-0 text-dark">{user?.name}</h4>
                <span className="pill pill-neutral font-monospace">
                  {user?.faculty_id || 'FACULTY'}
                </span>
              </div>
              <div className="text-muted small mt-1">
                {user?.designation || 'Faculty Member'} &middot; {user?.department}
              </div>
            </div>
          </div>

          <div className="d-flex gap-2 flex-wrap">
            <Link to="/syllabus" className="btn btn-sm btn-ink px-3 py-2">
              <i className="bi bi-journal-check me-1" />
              Log Lecture &amp; Syllabus
            </Link>
            <Link to="/leaves" className="btn btn-sm btn-subtle px-3 py-2">
              <i className="bi bi-arrow-left-right me-1" />
              Leaves &amp; Duties
            </Link>
          </div>
        </div>
      </div>

      {/* 4-KPI Workload Summary */}
      <div className="row g-3 mb-4">
        <div className="col-6 col-md-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Weekly Scheduled</div>
            <div className="fs-3 fw-semibold text-dark mt-1">
              {workload ? `${workload.totalWeeklyHours}h` : '—'}
            </div>
            <div className="text-muted" style={{ fontSize: '0.73rem' }}>
              Daily cap: {workload?.dailyCap ?? 4}h/day
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Lectures Conducted</div>
            <div className="fs-3 fw-semibold text-dark mt-1">
              {workload?.totalConducted ?? 0}
            </div>
            <div className="text-muted" style={{ fontSize: '0.73rem' }}>
              Logged in tracker
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Assigned Substitutions</div>
            <div className="fs-3 fw-semibold text-dark mt-1">
              {workload?.assignedSubstitutions?.length ?? 0}
            </div>
            <div className="text-muted" style={{ fontSize: '0.73rem' }}>
              Allotted duties
            </div>
          </div>
        </div>
        <div className="col-6 col-md-3">
          <div className="minimal-card p-3">
            <div className="text-muted small fw-medium">Syllabus Coverage</div>
            <div className="fs-3 fw-semibold text-dark mt-1">{overallSyllabusPct}%</div>
            <div className="text-muted" style={{ fontSize: '0.73rem' }}>
              Across {assignments.length} subject(s)
            </div>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="row g-4">
        {/* Left: Daily Schedule & Free Periods */}
        <div className="col-12 col-lg-7">
          <div className="minimal-card overflow-hidden mb-4">
            <div
              className="px-4 py-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2"
              style={{ borderColor: '#e2e8f0' }}
            >
              <div>
                <h6 className="fw-semibold text-dark mb-0">Daily Schedule &amp; Free Periods</h6>
                <span className="text-muted" style={{ fontSize: '0.76rem' }}>
                  {activeDayData
                    ? `${activeDayData.scheduledHours}/${workload?.dailyCap ?? 4}h scheduled · ${activeDayData.freePeriods?.length || 0} free period(s)`
                    : selectedDay}
                </span>
              </div>

              <div className="segmented-tabs">
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`segmented-tab ${selectedDay === d ? 'active' : ''}`}
                    style={{ padding: '0.3rem 0.6rem', fontSize: '0.78rem' }}
                    onClick={() => setSelectedDay(d)}
                  >
                    {d.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="p-5 text-center text-muted small">Loading workload...</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-minimal mb-0">
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th>Status</th>
                      <th>Subject / Batch</th>
                      <th>Classroom</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dayPeriods.map((p) => (
                      <tr key={p.slot_number}>
                        <td className="text-nowrap">
                          <div className="fw-medium text-dark small">{p.label}</div>
                          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                            {p.time}
                          </div>
                        </td>
                        <td>
                          {p.type === 'lecture' ? (
                            <span className="pill pill-info">Scheduled</span>
                          ) : (
                            <span className="pill pill-success">Free Period</span>
                          )}
                        </td>
                        <td>
                          {p.type === 'lecture' ? (
                            <div>
                              <div className="fw-medium text-dark small">{p.lec.subject_name}</div>
                              <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                                {p.lec.subject_code} &middot; {p.lec.batch_name}
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted small">Available for prep / substitution</span>
                          )}
                        </td>
                        <td className="small text-secondary">
                          {p.type === 'lecture' ? p.lec.classroom : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Assigned Substitution Duties */}
          <div className="minimal-card overflow-hidden">
            <div
              className="px-4 py-3 border-bottom d-flex justify-content-between align-items-center"
              style={{ borderColor: '#e2e8f0' }}
            >
              <h6 className="fw-semibold text-dark mb-0">Assigned Substitution Duties</h6>
              <Link to="/leaves" className="small text-decoration-none fw-medium text-dark">
                View all <i className="bi bi-arrow-right ms-1" />
              </Link>
            </div>
            {!workload?.assignedSubstitutions || workload.assignedSubstitutions.length === 0 ? (
              <div className="p-4 text-center text-muted small">
                No substitution duties currently assigned.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-minimal mb-0">
                  <thead>
                    <tr>
                      <th>Date &amp; Period</th>
                      <th>Subject &amp; Batch</th>
                      <th>Covering For</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {workload.assignedSubstitutions.map((sub) => (
                      <tr key={sub.id}>
                        <td>
                          <div className="fw-medium text-dark small">
                            {sub.substitution_date} &middot; {sub.day_of_week}
                          </div>
                          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                            {sub.slot_label} ({sub.start_time}–{sub.end_time})
                          </div>
                        </td>
                        <td>
                          <div className="fw-medium text-dark small">{sub.subject_name}</div>
                          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                            {sub.batch_name} &middot; {sub.classroom}
                          </div>
                        </td>
                        <td className="small text-secondary">{sub.original_faculty_name}</td>
                        <td>
                          <span className={`pill ${sub.status === 'accepted' ? 'pill-success' : 'pill-info'}`}>
                            {sub.status === 'accepted' ? 'Acknowledged' : 'Allotted'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right: Syllabus Completion per Subject + Specializations */}
        <div className="col-12 col-lg-5 d-flex flex-column gap-4">
          <div className="minimal-card p-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-semibold text-dark mb-0">Syllabus Completion per Subject</h6>
              <Link to="/syllabus" className="small text-decoration-none fw-medium text-dark">
                Tracker <i className="bi bi-arrow-right ms-1" />
              </Link>
            </div>

            {assignments.length === 0 ? (
              <div className="text-muted small">No subjects assigned yet.</div>
            ) : (
              <div className="d-flex flex-column gap-3">
                {assignments.map((a) => (
                  <div key={`${a.batch_id}-${a.subject_id}`} className="p-3 rounded-3 border bg-light">
                    <div className="d-flex justify-content-between align-items-start mb-1">
                      <div>
                        <div className="fw-semibold text-dark small">
                          {a.subject_code} &mdash; {a.subject_name}
                        </div>
                        <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                          {a.batch_name} &middot; {a.completed_topics}/{a.total_topics} topics covered
                        </div>
                      </div>
                      <span className="fw-semibold small text-dark">{a.completion_percent}%</span>
                    </div>
                    <div className="progress mt-2" style={{ height: '6px', backgroundColor: '#e2e8f0' }}>
                      <div
                        className="progress-bar"
                        style={{ width: `${a.completion_percent}%`, backgroundColor: '#0f172a' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="minimal-card p-4">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-semibold text-dark mb-0">Subject Domains</h6>
              <Link to="/profile" className="small text-muted text-decoration-none">
                Edit
              </Link>
            </div>
            <div className="d-flex flex-wrap gap-2 mt-2">
              {user?.subject_domains && user.subject_domains.length > 0 ? (
                user.subject_domains.map((dom) => (
                  <span key={dom} className="pill pill-neutral">
                    {dom}
                  </span>
                ))
              ) : (
                <span className="text-muted small">No domains added.</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
