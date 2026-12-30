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
// draft
