import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifs, setShowNotifs] = useState(false);
  const notifRef = useRef(null);

  const loadNotifications = async () => {
    if (!isAuthenticated) return;
    try {
      const res = await api.get('/notifications');
      if (res.data.success) {
        setNotifications(res.data.data || []);
        setUnreadCount(res.data.unreadCount || 0);
      }
    } catch {
      // Ignore silent background notification errors
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [isAuthenticated, location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifs(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkRead = async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    setShowNotifs(false);
    logout();
    navigate('/login');
  };

  const roleBadge = () => {
    if (user?.role === 'admin') return { label: 'Admin', cls: 'pill-info' };
    if (user?.role === 'hod') return { label: 'HOD', cls: 'pill-warning' };
    return { label: 'Faculty', cls: 'pill-success' };
  };

  return (
    <nav className="navbar navbar-expand-lg minimal-navbar sticky-top py-2">
      <div className="container-fluid px-4">
        <Link className="navbar-brand d-flex align-items-center gap-2 text-decoration-none" to="/">
          <div
            className="d-flex align-items-center justify-content-center rounded-2 text-white fw-semibold"
            style={{
              width: '32px',
              height: '32px',
              fontSize: '15px',
              backgroundColor: '#0f172a',
            }}
          >
            <i className="bi bi-mortarboard" />
          </div>
          <span className="fw-semibold fs-6 text-dark">SlotSync</span>
        </Link>

        <div className="d-flex align-items-center gap-2 flex-wrap">
          {isAuthenticated && user ? (
            <>
              <div className="d-flex align-items-center gap-1 flex-wrap">
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    className={`nav-item-link ${location.pathname === '/admin' ? 'active' : ''}`}
                  >
                    <i className="bi bi-shield-lock" />
                    <span>Admin</span>
                  </Link>
                )}

                {user.role === 'hod' && (
                  <Link
                    to="/hod"
                    className={`nav-item-link ${location.pathname === '/hod' ? 'active' : ''}`}
                  >
                    <i className="bi bi-speedometer2" />
                    <span>Overview</span>
                  </Link>
                )}

                {user.role === 'hod' && (
                  <Link
                    to="/faculty-accounts"
                    className={`nav-item-link ${location.pathname === '/faculty-accounts' ? 'active' : ''}`}
                  >
                    <i className="bi bi-people" />
                    <span>Faculty</span>
                  </Link>
                )}

                {user.role === 'faculty' && (
                  <Link
                    to="/faculty"
                    className={`nav-item-link ${location.pathname === '/faculty' ? 'active' : ''}`}
                  >
                    <i className="bi bi-grid" />
                    <span>Workload</span>
                  </Link>
                )}

                <Link
                  to="/scheduling"
                  className={`nav-item-link ${location.pathname === '/scheduling' ? 'active' : ''}`}
                >
                  <i className="bi bi-calendar3" />
                  <span>{user.role === 'faculty' ? 'Timetable' : 'Scheduling'}</span>
                </Link>

                <Link
                  to="/leaves"
                  className={`nav-item-link ${location.pathname === '/leaves' ? 'active' : ''}`}
                >
                  <i className="bi bi-arrow-left-right" />
                  <span>{user.role === 'hod' ? 'Leave Approvals' : 'Leaves & Subs'}</span>
                </Link>

                <Link
                  to="/syllabus"
                  className={`nav-item-link ${location.pathname === '/syllabus' ? 'active' : ''}`}
                >
                  <i className="bi bi-journal-check" />
                  <span>{user.role === 'faculty' ? 'Syllabus & Logs' : 'Faculty Progress'}</span>
                </Link>

                {(user.role === 'admin' || user.role === 'hod') && (
                  <Link
                    to="/reports"
                    className={`nav-item-link ${location.pathname === '/reports' ? 'active' : ''}`}
                  >
                    <i className="bi bi-file-earmark-bar-graph" />
                    <span>Reports</span>
                  </Link>
                )}

                <Link
                  to="/profile"
                  className={`nav-item-link ${location.pathname === '/profile' ? 'active' : ''}`}
                >
                  <i className="bi bi-person" />
                  <span>Profile</span>
                </Link>
              </div>

              {/* Notification Bell */}
              <div className="position-relative ms-1" ref={notifRef}>
                <button
                  type="button"
