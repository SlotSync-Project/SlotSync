import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import HodDashboard from './pages/HodDashboard';
import FacultyDashboard from './pages/FacultyDashboard';
import Scheduling from './pages/Scheduling';
import LeavesAndSubstitutes from './pages/LeavesAndSubstitutes';
import SyllabusTracker from './pages/SyllabusTracker';
import AuditReports from './pages/AuditReports';
import Profile from './pages/Profile';

function RootRedirect() {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center vh-100">
        <div className="spinner-border text-dark spinner-border-sm" role="status" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (user.role === 'hod') return <Navigate to="/hod" replace />;
  return <Navigate to="/faculty" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-vh-100 d-flex flex-column">
          <Navbar />
          <main className="flex-grow-1">
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<Login />} />

              {/* Module 1: System Admin (Full Platform Control) */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              {/* HOD Homepage (Progress, Leave Approvals & Substitute Allotments) */}
              <Route
                path="/hod"
                element={
                  <ProtectedRoute allowedRoles={['hod']}>
                    <HodDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/faculty-accounts"
                element={
                  <ProtectedRoute allowedRoles={['hod']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Module 5: Faculty Dashboard & Workload Overview */}
              <Route
                path="/faculty"
                element={
                  <ProtectedRoute allowedRoles={['faculty']}>
                    <FacultyDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Module 2: Batch Scheduling & Clash Prevention */}
              <Route
                path="/scheduling"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'hod', 'faculty']}>
                    <Scheduling />
                  </ProtectedRoute>
                }
              />

              {/* Module 3: Leave Approvals & Substitute Recommendation */}
              <Route
                path="/leaves"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'hod', 'faculty']}>
                    <LeavesAndSubstitutes />
                  </ProtectedRoute>
                }
              />

              {/* Module 4: Daily Lecture Logging & Syllabus Tracker */}
              <Route
                path="/syllabus"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'hod', 'faculty']}>
                    <SyllabusTracker />
                  </ProtectedRoute>
                }
              />

              {/* Module 6: Departmental Review & Audit Reports */}
              <Route
                path="/reports"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'hod']}>
                    <AuditReports />
                  </ProtectedRoute>
                }
              />

              {/* Shared Profile */}
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <Profile />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>

          <footer
            className="border-top bg-white py-3 text-center text-muted mt-auto"
            style={{ fontSize: '0.78rem', borderColor: '#e2e8f0' }}
          >
            <div className="container">
              SlotSync &middot; Departmental Operations &amp; Audit Platform &middot; 2026–2027
            </div>
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
