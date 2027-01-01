import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { validateLectureLogForm, validateTopicForm } from '../utils/validators';

export default function SyllabusTracker() {
  const { user } = useAuth();
  const canManageTopics = ['admin', 'hod'].includes(user?.role);

  const [assignments, setAssignments] = useState([]);
  const [selectedPair, setSelectedPair] = useState(null);
  const [checklist, setChecklist] = useState(null);
  const [logs, setLogs] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadingChecklist, setLoadingChecklist] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Lecture Log Form
  const todayStr = new Date().toLocaleDateString('en-CA');
  const [logForm, setLogForm] = useState({
    lecture_date: todayStr,
    time_slot_id: '',
    is_substitution: false,
    remarks: '',
    covered_topic_ids: [],
  });
  const [logErrors, setLogErrors] = useState({});
  const [submittingLog, setSubmittingLog] = useState(false);

  // HOD/Admin Add Topic Form
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [topicForm, setTopicForm] = useState({
    unit_number: '1',
    unit_title: '',
    topic_title: '',
  });
  const [topicErrors, setTopicErrors] = useState({});

  const loadInitial = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [assignRes, logsRes, metaRes] = await Promise.all([
        api.get('/syllabus/assignments'),
        api.get('/syllabus/logs'),
        api.get('/schedules/metadata'),
      ]);

      if (assignRes.data.success) {
        const list = assignRes.data.data || [];
        setAssignments(list);
        if (list.length > 0 && !selectedPair) {
          setSelectedPair({ batch_id: list[0].batch_id, subject_id: list[0].subject_id });
        }
      }
      if (logsRes.data.success) {
        setLogs(logsRes.data.data || []);
      }
      if (metaRes.data.success) {
        setTimeSlots(metaRes.data.data.timeSlots || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load syllabus data');
    } finally {
      setLoading(false);
    }
  }, [selectedPair]);

  useEffect(() => {
    loadInitial();
  }, []);

  const loadChecklist = useCallback(async (pair) => {
    if (!pair) return;
    try {
      setLoadingChecklist(true);
      const res = await api.get('/syllabus/checklist', {
        params: { batch_id: pair.batch_id, subject_id: pair.subject_id },
      });
      if (res.data.success) {
        setChecklist(res.data.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load syllabus checklist');
    } finally {
      setLoadingChecklist(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPair) {
      loadChecklist(selectedPair);
      setLogForm((prev) => ({ ...prev, covered_topic_ids: [] }));
    }
  }, [selectedPair, loadChecklist]);

  const handleToggleTopic = async (topicId, nextCompleted) => {
    if (!selectedPair) return;
    try {
      setError('');
      const res = await api.post('/syllabus/toggle-topic', {
        batch_id: selectedPair.batch_id,
        syllabus_topic_id: topicId,
        completed: nextCompleted,
      });
      if (res.data.success) {
        loadChecklist(selectedPair);
        // Refresh assignment percentages
        const assignRes = await api.get('/syllabus/assignments');
        if (assignRes.data.success) setAssignments(assignRes.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update topic status');
    }
  };

  const toggleTopicInLogForm = (topicId) => {
    setLogForm((prev) => {
      const exists = prev.covered_topic_ids.includes(topicId);
      return {
        ...prev,
        covered_topic_ids: exists
          ? prev.covered_topic_ids.filter((id) => id !== topicId)
          : [...prev.covered_topic_ids, topicId],
      };
    });
  };

  const handleCreateLog = async (e) => {
    e.preventDefault();
    if (!selectedPair) return;
    setError('');
    setSuccessMsg('');

    const errs = validateLectureLogForm({
      batch_id: selectedPair.batch_id,
      subject_id: selectedPair.subject_id,
      lecture_date: logForm.lecture_date,
      remarks: logForm.remarks,
    });
    setLogErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setSubmittingLog(true);
      const res = await api.post('/syllabus/logs', {
        batch_id: selectedPair.batch_id,
        subject_id: selectedPair.subject_id,
        lecture_date: logForm.lecture_date,
        time_slot_id: logForm.time_slot_id ? parseInt(logForm.time_slot_id, 10) : null,
        is_substitution: logForm.is_substitution,
        remarks: logForm.remarks.trim(),
        covered_topic_ids: logForm.covered_topic_ids,
      });

      if (res.data.success) {
        setSuccessMsg(res.data.message);
        setLogForm((prev) => ({ ...prev, remarks: '', covered_topic_ids: [] }));
        loadChecklist(selectedPair);
        const [assignRes, logsRes] = await Promise.all([
          api.get('/syllabus/assignments'),
          api.get('/syllabus/logs'),
        ]);
        if (assignRes.data.success) setAssignments(assignRes.data.data || []);
        if (logsRes.data.success) setLogs(logsRes.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log lecture');
    } finally {
      setSubmittingLog(false);
    }
  };

  const handleAddTopic = async (e) => {
    e.preventDefault();
    if (!selectedPair) return;
    const errs = validateTopicForm(topicForm);
    setTopicErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setError('');
      const res = await api.post('/syllabus/topics', {
        subject_id: selectedPair.subject_id,
        unit_number: parseInt(topicForm.unit_number, 10),
        unit_title: topicForm.unit_title.trim(),
        topic_title: topicForm.topic_title.trim(),
      });
      if (res.data.success) {
        setSuccessMsg('Syllabus topic added');
        setTopicForm({ unit_number: topicForm.unit_number, unit_title: '', topic_title: '' });
        setShowAddTopic(false);
        loadChecklist(selectedPair);
        const assignRes = await api.get('/syllabus/assignments');
        if (assignRes.data.success) setAssignments(assignRes.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add topic');
    }
  };

  const handleDeleteTopic = async (topicId) => {
    if (!window.confirm('Delete this syllabus topic?')) return;
    try {
      const res = await api.delete(`/syllabus/topics/${topicId}`);
      if (res.data.success) {
        loadChecklist(selectedPair);
        const assignRes = await api.get('/syllabus/assignments');
        if (assignRes.data.success) setAssignments(assignRes.data.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete topic');
    }
  };

  const activeAssignment = assignments.find(
    (a) =>
      selectedPair &&
      a.batch_id === selectedPair.batch_id &&
      a.subject_id === selectedPair.subject_id
  );

  const pendingTopics = (checklist?.units || [])
    .flatMap((u) => u.topics.map((t) => ({ ...t, unit_number: u.unit_number })))
    .filter((t) => !t.completed);

  return (
    <div className="container-fluid px-4 py-4">
      <div className="mb-4">
        <h4 className="fw-semibold mb-1 text-dark">
          {canManageTopics ? 'Faculty Progress & Syllabus Tracker' : 'Daily Lecture Logging & Syllabus Tracker'}
        </h4>
        <p className="text-muted small mb-0">
          Track unit-wise syllabus completion per batch and record daily conducted lectures
        </p>
      </div>

      {error && (
        <div className="alert alert-danger alert-dismissible fade show py-2 px-3 small rounded-3 border-0">
          <i className="bi bi-exclamation-circle me-2" />
          {error}
          <button type="button" className="btn-close btn-sm" onClick={() => setError('')} />
        </div>
      )}
      {successMsg && (
        <div className="alert alert-success alert-dismissible fade show py-2 px-3 small rounded-3 border-0">
          <i className="bi bi-check-circle me-2" />
          {successMsg}
          <button type="button" className="btn-close btn-sm" onClick={() => setSuccessMsg('')} />
        </div>
      )}

      {loading ? (
        <div className="minimal-card p-5 text-center text-muted small">Loading subjects...</div>
      ) : assignments.length === 0 ? (
        <div className="minimal-card p-5 text-center text-muted small">
          No batch-subject assignments found yet.
        </div>
      ) : (
        <>
          {/* Assignment Cards Selector */}
          <div className="row g-3 mb-4">
            {assignments.map((a) => {
              const isSelected =
                selectedPair &&
                selectedPair.batch_id === a.batch_id &&
                selectedPair.subject_id === a.subject_id;
              return (
                <div key={`${a.batch_id}-${a.subject_id}`} className="col-12 col-sm-6 col-lg-4 col-xl-3">
// draft
