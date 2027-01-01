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
