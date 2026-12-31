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
// draft
