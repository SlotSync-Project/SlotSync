import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';

export default function AdminDashboard() {
  const isHod = useAuth().user?.role === 'hod';
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedDept, setSelectedDept] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [editingUser, setEditingUser] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'faculty',
    department: 'Computer Science & Engineering',
    faculty_id: '',
    designation: 'Assistant Professor',
    subject_domains: '',
    phone: '',
  });

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError('');
      const params = {};
      if (selectedRole !== 'all') params.role = selectedRole;
      if (selectedDept !== 'all') params.department = selectedDept;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await api.get('/users', { params });
      if (res.data.success) {
        setUsers(res.data.data);
        setStats(res.data.stats);
        setDepartments(res.data.departments);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load user directory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      fetchUsers();
    }, 250);
    return () => clearTimeout(delayDebounce);
  }, [selectedRole, selectedDept, searchTerm]);

  const handleToggleStatus = async (user) => {
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.put(`/users/${user.id}/status`, {
        is_active: !user.is_active,
      });
      if (res.data.success) {
        setSuccessMsg(res.data.message);
        fetchUsers();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update user status');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.put(`/users/${editingUser.id}`, {
        name: editingUser.name,
        department: editingUser.department,
        designation: editingUser.designation,
        subject_domains: editingUser.subject_domains,
        role: editingUser.role,
        faculty_id: editingUser.faculty_id,
        phone: editingUser.phone,
      });

      if (res.data.success) {
        setSuccessMsg('User profile updated');
        setEditingUser(null);
        fetchUsers();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update user');
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      setError('');
      setSuccessMsg('');
      const res = await api.post('/auth/register', {
        ...newUser,
        subject_domains: newUser.subject_domains
          ? newUser.subject_domains.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
      });

      if (res.data.success) {
        setSuccessMsg(`Account created for ${newUser.name}`);
        setShowAddModal(false);
        setNewUser({
          name: '',
          email: '',
          password: '',
          role: 'faculty',
          department: 'Computer Science & Engineering',
          faculty_id: '',
          designation: 'Assistant Professor',
          subject_domains: '',
          phone: '',
        });
        fetchUsers();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create user');
    }
  };

  const getRolePill = (role) => {
    if (role === 'admin') return { label: 'Admin', cls: 'pill-info' };
    if (role === 'hod') return { label: 'HOD', cls: 'pill-warning' };
    return { label: 'Faculty', cls: 'pill-neutral' };
  };

  return (
    <div className="container-fluid px-4 py-4">
      {/* Header */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center mb-4 gap-3">
        <div>
          <h4 className="fw-semibold mb-1 text-dark">{isHod ? 'Faculty Accounts' : 'System Administration'}</h4>
          <p className="text-muted small mb-0">
            {isHod ? 'Create and manage faculty accounts' : 'Manage all user accounts, roles and access'}
          </p>
        </div>

        <div className="d-flex flex-wrap gap-2">
          <Link to="/scheduling" className="btn btn-sm btn-subtle px-3 py-2">
            <i className="bi bi-calendar3 me-1" />
            Scheduling
          </Link>
          <Link to="/leaves" className="btn btn-sm btn-subtle px-3 py-2">
            <i className="bi bi-arrow-left-right me-1" />
            Leaves
          </Link>
          <Link to="/syllabus" className="btn btn-sm btn-subtle px-3 py-2">
            <i className="bi bi-journal-check me-1" />
            Progress
          </Link>
          <Link to="/reports" className="btn btn-sm btn-subtle px-3 py-2">
            <i className="bi bi-file-earmark-bar-graph me-1" />
            Reports
          </Link>
          <button
            className="btn btn-sm btn-ink px-3 py-2"
            onClick={() => setShowAddModal(true)}
          >
            <i className="bi bi-plus-lg me-1" />
            Add User
          </button>
        </div>
      </div>

      {/* Notifications */}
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
      {stats && (
        <div className="row g-3 mb-4">
          <div className="col-6 col-md-4 col-xl">
            <div className="minimal-card p-3">
              <div className="text-muted small fw-medium">Total Users</div>
              <div className="fs-4 fw-semibold text-dark mt-1">{stats.total_users || 0}</div>
            </div>
          </div>
          <div className="col-6 col-md-4 col-xl">
            <div className="minimal-card p-3">
              <div className="text-muted small fw-medium">Faculty</div>
              <div className="fs-4 fw-semibold text-dark mt-1">{stats.total_faculty || 0}</div>
            </div>
          </div>
          {!isHod && (
<div className="col-6 col-md-4 col-xl">
            <div className="minimal-card p-3">
              <div className="text-muted small fw-medium">HODs</div>
              <div className="fs-4 fw-semibold text-dark mt-1">{stats.total_hods || 0}</div>
            </div>
          </div>
)}
          {!isHod && (
<div className="col-6 col-md-6 col-xl">
            <div className="minimal-card p-3">
              <div className="text-muted small fw-medium">Admins</div>
              <div className="fs-4 fw-semibold text-dark mt-1">{stats.total_admins || 0}</div>
            </div>
          </div>
)}
          <div className="col-12 col-md-6 col-xl">
            <div className="minimal-card p-3">
              <div className="text-muted small fw-medium">Active Accounts</div>
              <div className="fs-4 fw-semibold text-dark mt-1">{stats.active_users || 0}</div>
            </div>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="minimal-card p-3 mb-4">
        <div className="row g-2 align-items-center">
          <div className="col-12 col-md-5">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-white border-end-0 text-muted">
                <i className="bi bi-search" />
              </span>
              <input
                type="text"
                className="form-control border-start-0"
                placeholder="Search by name, email, or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="col-6 col-md-3">
            <select hidden={isHod}
              className="form-select form-select-sm"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
            >
              <option value="all">All Roles</option>
              <option value="faculty">Faculty</option>
              {!isHod && <option value="hod">HOD</option>}
              {!isHod && <option value="admin">Admin</option>}
            </select>
          </div>

          <div className="col-6 col-md-4">
            <select
              className="form-select form-select-sm"
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Directory Table */}
      <div className="minimal-card overflow-hidden">
        <div className="px-4 py-3 border-bottom d-flex justify-content-between align-items-center" style={{ borderColor: '#e2e8f0' }}>
          <h6 className="fw-semibold text-dark mb-0">{isHod ? 'Faculty Directory' : 'Platform Users Directory'}</h6>
          <span className="text-muted small">{users.length} total</span>
        </div>

        <div className="table-responsive">
          <table className="table table-minimal mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Code</th>
                <th>Department</th>
                <th>Subject Domains</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-5 text-muted small">
                    Loading directory...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-5 text-muted small">
                    No users match your filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const pill = getRolePill(u.role);
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="fw-semibold text-dark small">{u.name}</div>
                        <div className="text-muted" style={{ fontSize: '0.76rem' }}>
                          {u.email}
                        </div>
                      </td>

                      <td>
                        <span className={`pill ${pill.cls}`}>{pill.label}</span>
                      </td>

                      <td>
                        {u.faculty_id ? (
                          <span className="font-monospace small text-secondary">{u.faculty_id}</span>
                        ) : (
                          <span className="text-muted small">—</span>
                        )}
                      </td>

                      <td>
                        <div className="small text-dark">{u.department}</div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                          {u.designation || u.role}
                        </div>
                      </td>

                      <td>
                        {u.subject_domains && u.subject_domains.length > 0 ? (
                          <div className="d-flex flex-wrap gap-1">
                            {u.subject_domains.slice(0, 3).map((dom) => (
                              <span key={dom} className="pill pill-neutral">
                                {dom}
                              </span>
                            ))}
                            {u.subject_domains.length > 3 && (
                              <span
                                className="pill pill-neutral"
                                title={u.subject_domains.slice(3).join(', ')}
                              >
                                +{u.subject_domains.length - 3}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted small">—</span>
                        )}
                      </td>

                      <td>
                        <span className={`pill ${u.is_active ? 'pill-success' : 'pill-danger'}`}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="text-end">
                        <div className="d-inline-flex gap-1">
                          <button
                            className="btn btn-sm btn-subtle px-2 py-1"
                            title="Edit"
                            onClick={() =>
                              setEditingUser({
                                ...u,
                                subject_domains: Array.isArray(u.subject_domains)
                                  ? u.subject_domains.join(', ')
                                  : '',
                              })
                            }
                          >
                            <i className="bi bi-pencil" />
                          </button>
                          {u.id !== currentUser.id && (
                            <>
                              <button
                                className="btn btn-sm btn-subtle px-2 py-1"
                                title={u.is_active ? 'Deactivate' : 'Activate'}
                                onClick={() => handleToggleStatus(u)}
                              >
                                <i className={`bi ${u.is_active ? 'bi-pause' : 'bi-play'}`} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div
          className="modal show d-block"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
          tabIndex="-1"
        >
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content border-0 rounded-4 overflow-hidden shadow">
              <form onSubmit={handleSaveEdit}>
                <div className="modal-header border-bottom bg-white px-4 py-3">
                  <h6 className="modal-title fw-semibold">Edit User Profile</h6>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setEditingUser(null)}
                  />
                </div>
                <div className="modal-body p-4">
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Full Name</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingUser.name}
                        onChange={(e) =>
                          setEditingUser({ ...editingUser, name: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Email</label>
                      <input
                        type="email"
                        className="form-control bg-light"
                        value={editingUser.email}
                        disabled
                      />
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Role</label>
                      <select
                        className="form-select"
                        value={editingUser.role}
                        onChange={(e) =>
                          setEditingUser({ ...editingUser, role: e.target.value })
                        }
                        disabled={editingUser.id === currentUser.id}
                      >
                        <option value="faculty">Faculty Member</option>
                        {!isHod && <option value="hod">HOD</option>}
                        {!isHod && <option value="admin">System Administrator</option>}
                      </select>
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Employee / Faculty ID</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingUser.faculty_id || ''}
                        onChange={(e) =>
                          setEditingUser({ ...editingUser, faculty_id: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Department</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingUser.department}
                        onChange={(e) =>
                          setEditingUser({ ...editingUser, department: e.target.value })
                        }
                        required
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Designation</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editingUser.designation || ''}
                        onChange={(e) =>
                          setEditingUser({ ...editingUser, designation: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-medium text-secondary">
                      Subject Domains (comma-separated)
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Operating Systems, Computer Networks, Database Systems"
                      value={editingUser.subject_domains}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, subject_domains: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="form-label small fw-medium text-secondary">Phone</label>
                    <input
                      type="text"
                      className="form-control"
                      value={editingUser.phone || ''}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, phone: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="modal-footer border-top bg-light px-4 py-3">
                  <button
                    type="button"
                    className="btn btn-sm btn-subtle px-3"
                    onClick={() => setEditingUser(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-sm btn-ink px-4">
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAddModal && (
        <div
          className="modal show d-block"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)' }}
          tabIndex="-1"
        >
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content border-0 rounded-4 overflow-hidden shadow">
              <form onSubmit={handleCreateUser}>
                <div className="modal-header border-bottom bg-white px-4 py-3">
                  <h6 className="modal-title fw-semibold">Provision New User</h6>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowAddModal(false)}
                  />
                </div>
                <div className="modal-body p-4">
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Full Name *</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Dr. Meenakshi Sundaram"
                        value={newUser.name}
                        onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Email *</label>
                      <input
                        type="email"
                        className="form-control"
                        placeholder="meenakshi@college.edu"
                        value={newUser.email}
                        onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Role *</label>
                      <select
                        className="form-select"
                        value={newUser.role}
                        onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                      >
                        <option value="faculty">Faculty Member</option>
                        {!isHod && <option value="hod">HOD</option>}
                        {!isHod && <option value="admin">System Administrator</option>}
                      </select>
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Initial Password *</label>
                      <input
                        type="password"
                        className="form-control"
                        value={newUser.password}
                        onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                        required
                        minLength={6}
                      />
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Department *</label>
                      <input
                        type="text"
                        className="form-control"
                        value={newUser.department}
                        onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                        required
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Employee / Faculty ID</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. CSE-FAC-010"
                        value={newUser.faculty_id}
                        onChange={(e) => setNewUser({ ...newUser, faculty_id: e.target.value })}
                        required={newUser.role === 'faculty'}
                      />
                    </div>
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Designation</label>
                      <input
                        type="text"
                        className="form-control"
                        value={newUser.designation}
                        onChange={(e) => setNewUser({ ...newUser, designation: e.target.value })}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-medium text-secondary">Phone</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="+91 98201 44520"
                        value={newUser.phone}
                        onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="form-label small fw-medium text-secondary">
                      Subject Domains (comma-separated)
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Data Structures, Cloud Computing, Algorithms"
                      value={newUser.subject_domains}
                      onChange={(e) =>
                        setNewUser({ ...newUser, subject_domains: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="modal-footer border-top bg-light px-4 py-3">
                  <button
                    type="button"
                    className="btn btn-sm btn-subtle px-3"
                    onClick={() => setShowAddModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-sm btn-ink px-4">
                    Create Account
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
