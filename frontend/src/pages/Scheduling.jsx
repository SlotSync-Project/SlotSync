import React, { useState, useEffect, useCallback } from 'react';
import api from '../api/axiosClient';
import { useAuth } from '../context/AuthContext';
import { validateBatchForm, validateSubjectForm } from '../utils/validators';

export default function Scheduling() {
  const { user } = useAuth();
  const isAdmin = ['admin', 'hod'].includes(user?.role);

  const [metadata, setMetadata] = useState({
    daysOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    timeSlots: [],
    batches: [],
    subjects: [],
    faculty: [],
    departmentSettings: [],
  });
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [activeTab, setActiveTab] = useState('timetable');
  const [viewMode, setViewMode] = useState(isAdmin ? 'batch' : 'my_schedule');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [selectedFacultyId, setSelectedFacultyId] = useState('');

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    batch_id: '',
    subject_id: '',
    faculty_id: '',
    day_of_week: 'Monday',
    time_slot_id: '',
  });
  const [availabilityList, setAvailabilityList] = useState([]);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [submittingAssign, setSubmittingAssign] = useState(false);

  const [capDept, setCapDept] = useState('Computer Science & Engineering');
  const [capHours, setCapHours] = useState('4');

  const [newBatch, setNewBatch] = useState({
    name: '',
    department: 'Computer Science & Engineering',
    semester: '5',
    classroom: '',
    student_count: '60',
  });

  const [newSubject, setNewSubject] = useState({
// draft
