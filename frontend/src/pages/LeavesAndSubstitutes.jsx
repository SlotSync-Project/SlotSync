import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { validateLeaveForm } from '../utils/validators';

export default function LeavesAndSubstitutes() {
  const { user } = useAuth();
  const canReview = ['admin', 'hod'].includes(user?.role);
  const isHod = user?.role === 'hod';

  const [leaves, setLeaves] = useState([]);
  const [incomingSubs, setIncomingSubs] = useState([]);
  const [facultyList, setFacultyList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [activeTab, setActiveTab] = useState('leaves');
  const [statusFilter, setStatusFilter] = useState('all');

  const todayStr = new Date().toLocaleDateString('en-CA');
  const [leaveForm, setLeaveForm] = useState({
    faculty_id: '',
    leave_type: 'emergency',
    start_date: todayStr,
    end_date: todayStr,
    reason: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const [recModalData, setRecModalData] = useState(null);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [assigningId, setAssigningId] = useState(null);

  const fetchLeaves = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [leavesRes, metaRes] = await Promise.all([
        api.get('/leaves'),
        canReview ? api.get('/schedules/metadata') : Promise.resolve({ data: { success: false } }),
      ]);

      if (leavesRes.data.success) {
        setLeaves(leavesRes.data.data.leaves || []);
        setIncomingSubs(leavesRes.data.data.incomingSubstitutions || []);
      }
      if (metaRes.data.success) {
        const fac = metaRes.data.data.faculty || [];
        setFacultyList(fac);
        if (fac.length > 0 && !leaveForm.faculty_id) {
          setLeaveForm((prev) => ({ ...prev, faculty_id: String(fac[0].id) }));
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load leave and substitution data');
    } finally {
      setLoading(false);
    }
  }, [canReview]);

  useEffect(() => {
    fetchLeaves();
  }, [fetchLeaves]);

  const handleCreateLeave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const errs = validateLeaveForm(leaveForm);
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setSubmittingLeave(true);
      const payload = {
        leave_type: leaveForm.leave_type,
