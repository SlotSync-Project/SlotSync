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
