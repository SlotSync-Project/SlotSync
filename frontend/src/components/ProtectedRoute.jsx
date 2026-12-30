import React from 'react';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, isAuthenticated, loading } = useAuth();

  const { pathname } = useLocation();

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center vh-100">
        <div className="spinner-border text-dark spinner-border-sm" role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (user.must_change_password && pathname !== '/profile') {
    return <Navigate to="/profile" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="container py-5">
        <div className="minimal-card p-5 text-center mx-auto" style={{ maxWidth: '480px' }}>
          <div className="fs-3 text-danger mb-2">
            <i className="bi bi-shield-exclamation" />
          </div>
          <h5 className="fw-semibold text-dark mb-2">Access Restricted</h5>
          <p className="text-muted small mb-4">
            Your account ({user.name}) does not have permission to view this section.
          </p>
          <Link
            to={
              user.role === 'admin'
                ? '/admin'
                : user.role === 'hod'
                ? '/hod'
                : '/faculty'
            }
            className="btn btn-ink btn-sm px-4"
          >
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  return children;
}
