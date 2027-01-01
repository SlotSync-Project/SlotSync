import React, { useState } from 'react';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { validateProfileForm } from '../utils/validators';

export default function Profile() {
  const { user, updateUserProfile } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [designation, setDesignation] = useState(user?.designation || '');
  const [subjectDomains, setSubjectDomains] = useState(
    Array.isArray(user?.subject_domains) ? user.subject_domains.join(', ') : ''
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const errs = validateProfileForm({
      name,
      phone,
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (Object.keys(errs).length > 0) {
      setError(Object.values(errs)[0]);
      return;
    }

    try {
      setSaving(true);
      const payload = {
        name: name.trim(),
        phone: phone.trim() || null,
        designation: designation.trim() || null,
        subject_domains: subjectDomains
          ? subjectDomains.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
      };

      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const res = await api.put('/auth/profile', payload);
      if (res.data.success) {
        updateUserProfile(res.data.user);
        setSuccess('Profile updated successfully.');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-12 col-lg-7">
          <div className="minimal-card p-4 p-md-5">
            <div className="mb-4">
              <h4 className="fw-semibold text-dark mb-1">Profile &amp; Security</h4>
              <p className="text-muted small mb-0">
                Manage your academic details, subject domains, and password
              </p>
            </div>

            {user?.must_change_password && (

              <div className="alert alert-warning py-2 small">Change your temporary password below to start using SlotSync.</div>

            )}

            {error && (
              <div className="alert alert-danger py-2 px-3 small rounded-3 mb-4 border-0">
                <i className="bi bi-exclamation-circle me-2" />
                {error}
              </div>
            )}
            {success && (
              <div className="alert alert-success py-2 px-3 small rounded-3 mb-4 border-0">
                <i className="bi bi-check-circle me-2" />
                {success}
              </div>
            )}

            <form onSubmit={handleUpdate}>
              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label small fw-medium text-secondary">Full Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label small fw-medium text-secondary">Institutional Email</label>
                  <input
                    type="email"
                    className="form-control bg-light"
                    value={user?.email || ''}
                    disabled
                  />
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label small fw-medium text-secondary">Department</label>
                  <input
                    type="text"
                    className="form-control bg-light"
                    value={user?.department || ''}
                    disabled
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label small fw-medium text-secondary">Role</label>
                  <input
                    type="text"
                    className="form-control bg-light"
                    value={
                      user?.role === 'admin'
                        ? 'System Administrator'
                        : user?.role === 'hod'
                        ? 'HOD'
                        : 'Faculty Member'
                    }
                    disabled
                  />
                </div>
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label small fw-medium text-secondary">Designation</label>
                  <input
                    type="text"
                    className="form-control"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label small fw-medium text-secondary">Phone</label>
                  <input
                    type="text"
                    className="form-control"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98201 44500"
                  />
                </div>
              </div>

              {user?.role === 'faculty' && (
                <div className="mb-4">
                  <label className="form-label small fw-medium text-secondary">
                    Subject Domains (comma-separated)
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Operating Systems, Computer Networks, Database Systems"
                    value={subjectDomains}
                    onChange={(e) => setSubjectDomains(e.target.value)}
                  />
                </div>
              )}

              <hr className="my-4" style={{ borderColor: '#e2e8f0' }} />

              <div className="text-muted small fw-medium mb-3">
                Change Password (optional)
              </div>

              <div className="row g-3 mb-4">
                <div className="col-md-4">
                  <label className="form-label small fw-medium text-secondary">Current Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>

                <div className="col-md-4">
                  <label className="form-label small fw-medium text-secondary">New Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                  />
                </div>

                <div className="col-md-4">
                  <label className="form-label small fw-medium text-secondary">Confirm New</label>
                  <input
                    type="password"
                    className="form-control"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={6}
                  />
                </div>
              </div>

              <div className="d-flex justify-content-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-ink px-4 py-2"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
