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
