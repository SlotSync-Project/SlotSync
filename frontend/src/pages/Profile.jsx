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
