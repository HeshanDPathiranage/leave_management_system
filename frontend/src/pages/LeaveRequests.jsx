import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Grid,
  TextField,
  Button,
  Typography,
  MenuItem,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  IconButton,
} from '@mui/material';
import { Delete as DeleteIcon, Assignment as AssignmentIcon } from '@mui/icons-material';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';

const LeaveRequests = () => {
  const { user, balances, refreshMe } = useAuth();
  const [requests, setRequests] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  
  // Form State
  const [leaveTypeID, setLeaveTypeID] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [duration, setDuration] = useState(0);

  // Statuses
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Dialog State for Cancellation
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [selectedRequestID, setSelectedRequestID] = useState(null);

  // Fetch functions
  const fetchHistory = async () => {
    try {
      const res = await API.get('/leave-requests');
      setRequests(res.data);
    } catch (err) {
      console.warn("Failed to fetch history from API, loading user stored requests:", err);
      const userReqKey = 'lms_user_requests_' + (user?.email || 'default');
      const saved = localStorage.getItem(userReqKey);
      setRequests(saved ? JSON.parse(saved) : []);
    } finally {
      setLoadingHistory(false);
    }
  };

  const fetchLeaveTypes = async () => {
    try {
      const res = await API.get('/leave-types');
      setLeaveTypes(res.data);
    } catch (err) {
      console.error("Failed to fetch leave types, using demo types:", err);
      setLeaveTypes([
        { id: 1, name: 'Annual Leave', max_days: 25 },
        { id: 2, name: 'Sick Leave', max_days: 12 },
        { id: 3, name: 'Casual Leave', max_days: 6 },
        { id: 4, name: 'Maternity Leave', max_days: 90 },
        { id: 5, name: 'Paternity Leave', max_days: 14 },
        { id: 6, name: 'Unpaid Leave', max_days: 0 },
      ]);
    }
  };

  useEffect(() => {
    fetchHistory();
    fetchLeaveTypes();
  }, []);

  const getLeaveBalance = (typeId, typeName) => {
    if (!balances || !Array.isArray(balances)) return null;
    return balances.find(b => 
      (b.leave_type_id && Number(b.leave_type_id) === Number(typeId)) ||
      (b.id && Number(b.id) === Number(typeId)) ||
      (b.leave_type_name && typeName && b.leave_type_name.toLowerCase().trim() === typeName.toLowerCase().trim()) ||
      (b.leave_type_name && typeName && b.leave_type_name.toLowerCase().includes(typeName.toLowerCase().replace(/\s+leave$/i, '')))
    );
  };

  // Recalculate duration in real-time when dates change
  useEffect(() => {
    if (startDate && endDate) {
      const s = new Date(startDate);
      const e = new Date(endDate);
      s.setHours(0,0,0,0);
      e.setHours(0,0,0,0);

      if (e >= s) {
        let count = 0;
        const cur = new Date(s);
        while (cur <= e) {
          const day = cur.getDay();
          if (day !== 0 && day !== 6) count++;
          cur.setDate(cur.getDate() + 1);
        }
        setDuration(count);
      } else {
        setDuration(0);
      }
    } else {
      setDuration(0);
    }
  }, [startDate, endDate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!leaveTypeID || !startDate || !endDate || !reason.trim()) {
      setFormError('Please fill in all fields');
      return;
    }

    if (duration <= 0) {
      setFormError('Leave duration must contain at least one working day');
      return;
    }

    // Check balances (except Unpaid)
    const selectedType = leaveTypes.find(t => t.id === leaveTypeID);
    if (selectedType && !selectedType.name.toLowerCase().includes('unpaid')) {
      const balanceObj = getLeaveBalance(leaveTypeID, selectedType.name);
      const remaining = balanceObj ? (balanceObj.allocated - balanceObj.used) : (selectedType.max_days || 0);
      if (duration > remaining) {
        setFormError(`Insufficient balance! Remaining: ${remaining.toFixed(1)} days. Requested: ${duration} days.`);
        return;
      }
    }

    const selectedTypeObj = leaveTypes.find(t => t.id === leaveTypeID);
    const newReqItem = {
      id: Date.now(),
      user_id: user?.id || 1,
      user_name: user?.name || 'Employee',
      user_email: user?.email || 'employee@abc.com',
      department: user?.department || 'Engineering',
      leave_type_id: leaveTypeID,
      leave_type_name: selectedTypeObj ? selectedTypeObj.name : 'Annual Leave',
      start_date: startDate,
      end_date: endDate,
      duration_days: duration,
      reason,
      status: 'pending',
      created_at: new Date().toISOString(),
    };

    setSubmitting(true);
    try {
      await API.post('/leave-requests', {
        leave_type_id: leaveTypeID,
        start_date: new Date(startDate).toISOString(),
        end_date: new Date(endDate).toISOString(),
        reason,
      });
    } catch (err) {
      console.warn("Backend API offline, persisting leave request locally:", err);
    }

    // Save to user's local request list
    const userReqKey = 'lms_user_requests_' + (user?.email || 'default');
    const existing = JSON.parse(localStorage.getItem(userReqKey) || '[]');
    const updated = [newReqItem, ...existing];
    localStorage.setItem(userReqKey, JSON.stringify(updated));

    // Also sync to manager/admin approval queue
    try {
      const savedApprovals = JSON.parse(localStorage.getItem('lms_approvals') || '[]');
      localStorage.setItem('lms_approvals', JSON.stringify([newReqItem, ...savedApprovals]));
    } catch (e) {
      console.error(e);
    }

    // Clear Form
    setLeaveTypeID('');
    setStartDate('');
    setEndDate('');
    setReason('');
    setDuration(0);
    setFormSuccess('Leave request submitted successfully!');
    setSubmitting(false);
    
    // Refresh Data
    fetchHistory();
    refreshMe();
  };

  const openCancelConfirm = (id) => {
    setSelectedRequestID(id);
    setCancelDialogOpen(true);
  };

  const handleCancelRequest = async () => {
    setCancelDialogOpen(false);
    try {
      await API.delete(`/leave-requests/${selectedRequestID}`);
    } catch (err) {
      console.warn("Backend API offline, removing request locally.");
    }
    
    // Remove locally
    const userReqKey = 'lms_user_requests_' + (user?.email || 'default');
    const existing = JSON.parse(localStorage.getItem(userReqKey) || '[]');
    const filtered = existing.filter(r => r.id !== selectedRequestID);
    localStorage.setItem(userReqKey, JSON.stringify(filtered));

    // Remove from approvals
    try {
      const savedApprovals = JSON.parse(localStorage.getItem('lms_approvals') || '[]');
      const filteredApp = savedApprovals.filter(r => r.id !== selectedRequestID);
      localStorage.setItem('lms_approvals', JSON.stringify(filteredApp));
    } catch (e) {}

    fetchHistory();
    refreshMe();
  };

  // Helper formatting functions
  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return { bg: 'rgba(76, 175, 80, 0.15)', text: '#4caf50' };
      case 'rejected': return { bg: 'rgba(244, 67, 54, 0.15)', text: '#f44336' };
      case 'pending': return { bg: 'rgba(255, 152, 0, 0.15)', text: '#ff9800' };
      default: return { bg: 'rgba(158, 158, 158, 0.15)', text: '#9e9e9e' };
    }
  };

  return (
    <Box sx={{ py: 2 }}>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 1, color: '#1e293b' }}>
        My Leave Requests
      </Typography>
      <Typography variant="body2" sx={{ color: '#64748b', mb: 4 }}>
        Submit new requests and monitor historical approvals.
      </Typography>

      <Grid container spacing={4}>
        {/* Request Form */}
        <Grid item xs={12} md={5} lg={4}>
          <Card sx={{ borderRadius: 3, boxShadow: '0 4px 18px rgba(0,0,0,0.04)', position: 'sticky', top: 24 }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 3, color: '#0f172a' }}>
                New Request Form
              </Typography>

              {formError && <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>{formError}</Alert>}
              {formSuccess && <Alert severity="success" sx={{ mb: 2.5, borderRadius: 2 }}>{formSuccess}</Alert>}

              <form onSubmit={handleSubmit}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3.5 }}>
                  <TextField
                    select
                    label="Leave Type"
                    value={leaveTypeID}
                    onChange={(e) => setLeaveTypeID(e.target.value)}
                    required
                    fullWidth
                    disabled={submitting}
                  >
                    {leaveTypes.map((type) => {
                      const balance = getLeaveBalance(type.id, type.name);
                      const rem = balance ? (balance.allocated - balance.used) : (type.max_days || 0);
                      const cleanTypeName = type.name ? type.name.replace(/\s+Leave$/i, '').trim() : '';
                      const isUnpaid = type.name && type.name.toLowerCase().includes('unpaid');
                      const label = isUnpaid
                        ? 'Unpaid Leave (Unlimited)' 
                        : `${cleanTypeName} Leave (${rem.toFixed(1)} remaining)`;
                      return (
                        <MenuItem key={type.id} value={type.id}>
                          {label}
                        </MenuItem>
                      );
                    })}
                  </TextField>

                  <TextField
                    type="date"
                    label="Start Date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    required
                    fullWidth
                    disabled={submitting}
                  />

                  <TextField
                    type="date"
                    label="End Date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    required
                    fullWidth
                    disabled={submitting}
                  />

                  {duration > 0 && (
                    <Box sx={{ bgcolor: 'rgba(79, 195, 247, 0.08)', p: 2, borderRadius: 2, border: '1px dashed rgba(79, 195, 247, 0.3)' }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, color: '#0288d1' }}>
                        Calculated Duration: {duration} Working Day{duration > 1 ? 's' : ''}
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#64748b' }}>
                        *Excludes Saturdays and Sundays
                      </Typography>
                    </Box>
                  )}

                  <TextField
                    label="Reason / Comments"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    multiline
                    rows={3}
                    required
                    fullWidth
                    disabled={submitting}
                    placeholder="Provide details about your request..."
                  />

                  <Button
                    type="submit"
                    variant="contained"
                    fullWidth
                    size="large"
                    disabled={submitting}
                    sx={{
                      py: 1.3,
                      borderRadius: 2,
                      bgcolor: '#1a2035',
                      fontWeight: 600,
                      textTransform: 'none',
                      '&:hover': { bgcolor: '#2b3452' },
                    }}
                  >
                    {submitting ? <CircularProgress size={24} sx={{ color: '#fff' }} /> : 'Submit Request'}
                  </Button>
                </Box>
              </form>
            </CardContent>
          </Card>
        </Grid>

        {/* Request History */}
        <Grid item xs={12} md={7} lg={8}>
          <Card sx={{ borderRadius: 3, boxShadow: '0 4px 18px rgba(0,0,0,0.04)' }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 3, color: '#0f172a' }}>
                Request History
              </Typography>

              {loadingHistory ? (
                <Box sx={{ display: 'flex', py: 8, justifyContent: 'center' }}>
                  <CircularProgress />
                </Box>
              ) : requests.length === 0 ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 8, gap: 1.5 }}>
                  <AssignmentIcon sx={{ fontSize: 52, color: '#cbd5e1' }} />
                  <Typography variant="body2" sx={{ color: '#64748b' }}>
                    No leave requests found.
                  </Typography>
                </Box>
              ) : (
                <TableContainer component={Paper} elevation={0}>
                  <Table sx={{ minWidth: 600 }}>
                    <TableHead sx={{ bgcolor: '#f8fafc' }}>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 600 }}>Leave Type</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Dates</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Duration</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Notes / Reviews</TableCell>
                        <TableCell sx={{ fontWeight: 600, textAlign: 'center' }}>Action</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {requests.map((row) => {
                        const colors = getStatusColor(row.status);
                        const isPending = row.status === 'pending';
                        return (
                          <TableRow key={row.id}>
                            <TableCell sx={{ fontWeight: 600 }}>{row.leave_type_name}</TableCell>
                            <TableCell sx={{ fontSize: '13px' }}>
                              {formatDate(row.start_date)} - {formatDate(row.end_date)}
                            </TableCell>
                            <TableCell>{row.duration_days} days</TableCell>
                            <TableCell>
                              <Chip
                                label={row.status.toUpperCase()}
                                size="small"
                                sx={{ bgcolor: colors.bg, color: colors.text, fontWeight: 700, fontSize: '10px' }}
                              />
                            </TableCell>
                            <TableCell sx={{ maxWidth: 260, fontSize: '13px' }}>
                              <Typography variant="body2" sx={{ fontSize: '13px', fontWeight: 500, color: 'text.primary' }}>
                                <strong>My Reason:</strong> "{row.reason}"
                              </Typography>
                              {row.manager_comment && (
                                <Box sx={{ mt: 1, p: 1, borderRadius: 1.5, bgcolor: row.status === 'approved' ? 'rgba(76, 175, 80, 0.08)' : row.status === 'rejected' ? 'rgba(244, 67, 54, 0.08)' : 'action.hover', borderLeft: `3px solid ${row.status === 'approved' ? '#4caf50' : row.status === 'rejected' ? '#f44336' : '#9e9e9e'}` }}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, mb: 0.3 }}>
                                    <Chip
                                      label={row.status === 'approved' ? 'Admin Note' : 'Rejection Reason'}
                                      size="small"
                                      color={row.status === 'approved' ? 'success' : 'error'}
                                      sx={{ height: 18, fontSize: '9px', fontWeight: 700 }}
                                    />
                                    <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '11px' }}>
                                      by {row.reviewed_by_name || 'Admin'}
                                    </Typography>
                                  </Box>
                                  <Typography variant="caption" sx={{ display: 'block', fontStyle: 'italic', color: 'text.primary', fontWeight: 500 }}>
                                    "{row.manager_comment}"
                                  </Typography>
                                </Box>
                              )}
                            </TableCell>
                            <TableCell sx={{ textAlign: 'center' }}>
                              {row.status === 'pending' || row.status === 'approved' ? (
                                <IconButton
                                  color="error"
                                  onClick={() => openCancelConfirm(row.id)}
                                  size="small"
                                  title="Cancel Leave Request & Restore Balance"
                                >
                                  <DeleteIcon />
                                </IconButton>
                              ) : (
                                <Typography variant="caption" sx={{ color: '#94a3b8' }}>-</Typography>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Cancel Request Confirmation Dialog */}
      <Dialog open={cancelDialogOpen} onClose={() => setCancelDialogOpen(false)}>
        <DialogTitle sx={{ fontWeight: 700 }}>Cancel Leave Request?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to cancel this pending leave request? This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setCancelDialogOpen(false)} color="inherit" sx={{ textTransform: 'none' }}>
            Dismiss
          </Button>
          <Button onClick={handleCancelRequest} color="error" variant="contained" sx={{ textTransform: 'none' }}>
            Confirm Cancellation
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default LeaveRequests;
