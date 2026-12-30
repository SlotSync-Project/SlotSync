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
                  className="btn btn-sm btn-subtle position-relative px-2 py-1"
                  onClick={() => {
                    setShowNotifs(!showNotifs);
                    if (!showNotifs) loadNotifications();
                  }}
                  title="Messages & Notifications"
                >
                  <i className="bi bi-bell" />
                  {unreadCount > 0 && (
                    <span
                      className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
                      style={{ fontSize: '0.65rem' }}
                    >
                      {unreadCount}
                    </span>
                  )}
                </button>

                {showNotifs && (
                  <div
                    className="minimal-card position-absolute end-0 mt-2 shadow-lg overflow-hidden"
                    style={{ width: '360px', maxWidth: '92vw', zIndex: 1050 }}
                  >
                    <div
                      className="px-3 py-2 border-bottom d-flex justify-content-between align-items-center bg-light"
                      style={{ borderColor: '#e2e8f0' }}
                    >
                      <span className="fw-semibold small text-dark">
                        Messages &amp; Alerts ({unreadCount} unread)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-decoration-none small text-dark"
                          onClick={handleMarkAllRead}
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    <div style={{ maxHeight: '340px', overflowY: 'auto' }}>
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-muted small">No notifications yet.</div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-3 border-bottom ${n.is_read ? 'bg-white' : 'bg-light'}`}
                            style={{ borderColor: '#f1f5f9', cursor: n.is_read ? 'default' : 'pointer' }}
                            onClick={() => {
                              if (!n.is_read) handleMarkRead(n.id);
                            }}
                          >
                            <div className="d-flex justify-content-between align-items-start gap-2">
                              <div className="fw-semibold small text-dark">{n.title}</div>
                              {!n.is_read && (
                                <span
                                  className="rounded-circle bg-primary flex-shrink-0 mt-1"
                                  style={{ width: '7px', height: '7px' }}
                                />
                              )}
                            </div>
                            <div className="text-secondary mt-1" style={{ fontSize: '0.78rem' }}>
                              {n.message}
                            </div>
                            <div className="text-muted mt-1" style={{ fontSize: '0.7rem' }}>
                              {new Date(n.created_at).toLocaleString()}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Chip */}
              <div
                className="d-flex align-items-center gap-2 border-start ps-3"
                style={{ borderColor: '#e2e8f0' }}
              >
                <div className="text-end d-none d-xl-block lh-sm">
                  <div className="fw-semibold text-dark" style={{ fontSize: '0.82rem' }}>
                    {user.name}
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                    {user.department}
                  </div>
                </div>

                <span className={`pill ${roleBadge().cls}`}>{roleBadge().label}</span>

                <button
                  onClick={handleLogout}
                  className="btn btn-sm btn-subtle text-muted px-2 py-1"
                  title="Sign out"
                >
                  <i className="bi bi-box-arrow-right" />
                </button>
              </div>
            </>
          ) : (
            <div className="d-flex gap-2">
              <Link to="/login" className="btn btn-sm btn-subtle px-3">
                Sign In
              </Link>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
