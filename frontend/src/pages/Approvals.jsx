import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Tabs,
  Tab,
  Alert,
  Divider,
  Grid,
} from '@mui/material';
import { CheckCircleOutline, HighlightOff, HourglassEmpty } from '@mui/icons-material';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { Navigate } from 'react-router-dom';

const defaultDemoRequests = [
  {
    id: 101,
    user_id: 3,
    user_name: 'Emily Davis',
    user_email: 'employee1@abc.com',
    department: 'Engineering',
    leave_type_id: 3,
    leave_type_name: 'Casual Leave',
    start_date: '2026-08-10',
    end_date: '2026-08-11',
    duration_days: 1,
    reason: 'Family emergency and urgent personal work.',
    status: 'pending',
  },
  {
    id: 102,
    user_id: 4,
    user_name: 'David Lee',
    user_email: 'employee2@abc.com',
    department: 'HR',
    leave_type_id: 1,
    leave_type_name: 'Annual Leave',
    start_date: '2026-08-15',
    end_date: '2026-08-19',
    duration_days: 5,
    reason: 'Summer vacation trip with family.',
    status: 'pending',
  },
  {
    id: 103,
    user_id: 2,
    user_name: 'Michael Chen',
    user_email: 'manager@abc.com',
    department: 'Engineering',
    leave_type_id: 2,
    leave_type_name: 'Sick Leave',
    start_date: '2026-07-20',
    end_date: '2026-07-21',
    duration_days: 1,
    reason: 'Doctor appointment and fever rest.',
    status: 'approved',
    reviewed_by_name: 'Sarah Johnson',
    manager_comment: 'Approved. Get well soon!',
  },
  {
    id: 104,
    user_id: 5,
    user_name: 'Diana Employee',
    user_email: 'diana@abc.com',
    department: 'Engineering',
    leave_type_id: 2,
    leave_type_name: 'Sick Leave',
    start_date: '2026-07-20',
    end_date: '2026-07-21',
    duration_days: 2,
    reason: 'Fever and Rest',
    status: 'rejected',
    reviewed_by_name: 'Alice Admin',
    manager_comment: 'Rejected - High workload / Coverage quota',
  },
  {
    id: 105,
    user_id: 5,
    user_name: 'Diana Employee',
    user_email: 'diana@abc.com',
    department: 'Engineering',
    leave_type_id: 1,
    leave_type_name: 'Annual Leave',
    start_date: '2026-08-03',
    end_date: '2026-08-04',
    duration_days: 2,
    reason: 'Personal leave',
    status: 'approved',
    reviewed_by_name: 'Alice Admin',
    manager_comment: 'Approved',
  },
];

const Approvals = () => {
  const { user, refreshMe } = useAuth();
  const { addNotification } = useNotifications();
  const isManagerOrAdmin = user?.role === 'manager' || user?.role === 'admin';

  if (!isManagerOrAdmin) {
    return <Navigate to="/" replace />;
  }

  const [activeTab, setActiveTab] = useState(0); // 0 = Pending, 1 = History
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Review Dialog State
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [selectedReq, setSelectedReq] = useState(null);
  const [employeeBalances, setEmployeeBalances] = useState([]);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [comment, setComment] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const fetchRequests = async () => {
    setLoading(true);
    const token = localStorage.getItem('token');
    if (token && !token.startsWith('demo-token')) {
      try {
        const res = await API.get('/leave-requests');
        if (res.data && Array.isArray(res.data) && res.data.length > 0) {
          setRequests(res.data);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.warn("Failed to fetch leave requests from API, loading local stored approvals:", err);
      }
    }

    const reqMap = {};

    defaultDemoRequests.forEach((r) => {
      reqMap[r.id] = r;
    });

    try {
      const savedApprovals = JSON.parse(localStorage.getItem('lms_approvals') || '[]');
      savedApprovals.forEach((r) => {
        if (r && r.id) {
          reqMap[r.id] = { ...(reqMap[r.id] || {}), ...r };
        }
      });
    } catch (e) {}

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('lms_user_requests_')) {
          const userReqs = JSON.parse(localStorage.getItem(key) || '[]');
          if (Array.isArray(userReqs)) {
            userReqs.forEach((r) => {
              if (r && r.id) {
                reqMap[r.id] = {
                  ...r,
                  ...(reqMap[r.id]
                    ? {
                        status: reqMap[r.id].status,
                        manager_comment: reqMap[r.id].manager_comment,
                        reviewed_by_name: reqMap[r.id].reviewed_by_name,
                      }
                    : {}),
                };
              }
            });
          }
        }
      }
    } catch (e) {}

    const allCombined = Object.values(reqMap);
    allCombined.sort((a, b) => new Date(b.created_at || b.start_date) - new Date(a.created_at || a.start_date));

    setRequests(allCombined);
    try {
      localStorage.setItem('lms_approvals', JSON.stringify(allCombined));
    } catch (e) {}
    setLoading(false);
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
  };

  // Central Status Update Handler (Updates UI + LocalStorage + Notifications)
  const updateStatus = async (req, isApprove, managerComment = '') => {
    const newStatus = isApprove ? 'approved' : 'rejected';
    const reviewerName = user?.name || 'Manager';

    try {
      await API.post(`/leave-requests/${req.id}/${isApprove ? 'approve' : 'reject'}`, { comment: managerComment });
    } catch (err) {
      console.warn("Backend API offline, persisting approval state locally.");
    }

    setRequests((prev) => {
      const updated = prev.map((r) =>
        r.id === req.id
          ? {
              ...r,
              status: newStatus,
              reviewed_by_name: reviewerName,
              manager_comment: managerComment || (isApprove ? 'Approved' : 'Rejected'),
            }
          : r
      );
      localStorage.setItem('lms_approvals', JSON.stringify(updated));

      // Sync status update to requester's local storage
      if (req.user_email) {
        const userKey = 'lms_user_requests_' + req.user_email;
        try {
          const userSaved = JSON.parse(localStorage.getItem(userKey) || '[]');
          const userUpdated = userSaved.map((uReq) =>
            uReq.id === req.id
              ? { ...uReq, status: newStatus, reviewed_by_name: reviewerName, manager_comment: managerComment }
              : uReq
          );
          localStorage.setItem(userKey, JSON.stringify(userUpdated));
        } catch (e) {
          console.error(e);
        }
      }

      return updated;
    });

    if (refreshMe) {
      refreshMe();
    }

    addNotification({
      userId: req.user_id,
      userEmail: req.user_email || 'employee1@abc.com',
      title: isApprove ? 'Leave Approved! 🎉' : 'Leave Request Update',
      message: `Your ${req.leave_type_name} request (${formatDate(req.start_date)} - ${formatDate(req.end_date)}) was ${newStatus.toUpperCase()} by ${reviewerName}.`,
      type: isApprove ? 'success' : 'error',
    });
  };

  const openReviewDialog = async (req, initialComment = '') => {
    setSelectedReq(req);
    setComment(initialComment);
    setActionError('');
    setReviewDialogOpen(true);
    setLoadingBalances(true);

    try {
      const res = await API.get(`/employees/${req.user_id}/balances`);
      setEmployeeBalances(res.data);
    } catch (err) {
      console.warn("API server offline, computing employee balances from local requests history:", err);
      const defaultBals = [
        { id: 1, leave_type_id: 1, leave_type_name: 'Annual Leave', allocated: 25, used: 0 },
        { id: 2, leave_type_id: 2, leave_type_name: 'Sick Leave', allocated: 12, used: 0 },
        { id: 3, leave_type_id: 3, leave_type_name: 'Casual Leave', allocated: 6, used: 0 },
      ];
      let userReqs = [];
      try {
        const savedKey = 'lms_user_requests_' + (req.user_email || 'default');
        userReqs = JSON.parse(localStorage.getItem(savedKey) || '[]');
      } catch (e) {}

      const usedMap = {};
      userReqs.forEach(r => {
        if (r.status === 'approved' && r.leave_type_name) {
          const key = r.leave_type_name.toLowerCase();
          usedMap[key] = (usedMap[key] || 0) + (Number(r.duration_days) || 0);
        }
      });

      const computedBals = defaultBals.map(b => {
        const key = b.leave_type_name.toLowerCase().replace(/\s+leave$/i, '');
        const usedDays = Object.keys(usedMap).reduce((acc, k) => k.includes(key) ? acc + usedMap[k] : acc, 0);
        return { ...b, used: usedDays };
      });
      setEmployeeBalances(computedBals);
    } finally {
      setLoadingBalances(false);
    }
  };

  const handleModalReview = async (isApprove) => {
    setActionLoading(true);
    const defaultNote = isApprove ? 'Approved as requested' : 'Request rejected by manager';
    await updateStatus(selectedReq, isApprove, comment.trim() || defaultNote);
    setActionLoading(false);
    setReviewDialogOpen(false);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved':
        return { bg: 'rgba(76, 175, 80, 0.15)', text: '#4caf50' };
      case 'rejected':
        return { bg: 'rgba(244, 67, 54, 0.15)', text: '#f44336' };
      case 'pending':
        return { bg: 'rgba(255, 152, 0, 0.15)', text: '#ff9800' };
      default:
        return { bg: 'rgba(158, 158, 158, 0.15)', text: '#9e9e9e' };
    }
  };

  // Preset suggestions for quick typing
  const approvalPresets = [
    'Approved - Team work covered',
    'Approved - Enjoy your time off!',
    'Approved per verbal sync',
  ];

  const rejectionPresets = [
    'Rejected - Project deadline conflict',
    'Rejected - Insufficient advance notice',
    'Rejected - High workload / Coverage quota',
  ];

  // Filter requests based on tab
  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const historyRequests = requests.filter((r) => r.status !== 'pending');
  const displayRequests = activeTab === 0 ? pendingRequests : historyRequests;

  return (
    <Box sx={{ py: 2, bgcolor: 'background.default', color: 'text.primary' }}>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 1, color: 'text.primary' }}>
        Leave Approvals
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
        Review employee requests, check balances, and record approval/rejection notes.
      </Typography>

      <Paper sx={{ mb: 4, borderRadius: 3, boxShadow: '0 4px 18px rgba(0,0,0,0.02)', bgcolor: 'background.paper' }}>
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          indicatorColor="primary"
          textColor="primary"
          sx={{
            borderBottom: '1px solid',
            borderColor: 'divider',
            px: 2,
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: '15px' },
          }}
        >
          <Tab label={`Pending Queue (${pendingRequests.length})`} />
          <Tab label="Review History" />
        </Tabs>

        <CardContent sx={{ p: 0 }}>
          {loading ? (
            <Box sx={{ display: 'flex', py: 8, justifyContent: 'center' }}>
              <CircularProgress />
            </Box>
          ) : displayRequests.length === 0 ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 8, gap: 1.5 }}>
              <HourglassEmpty sx={{ fontSize: 52, color: 'text.secondary' }} />
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                No requests found in this list.
              </Typography>
            </Box>
          ) : (
            <TableContainer component={Box}>
              <Table sx={{ minWidth: 600 }}>
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Employee</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Department</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Leave Type</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Dates</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Duration</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 600, textAlign: 'center' }}>
                      {activeTab === 0 ? 'Actions & Notes' : 'Reviewer Notes & Decision'}
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {displayRequests.map((row) => {
                    const colors = getStatusColor(row.status);
                    return (
                      <TableRow key={row.id} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{row.user_name}</TableCell>
                        <TableCell>{row.department}</TableCell>
                        <TableCell sx={{ fontWeight: 500 }}>{row.leave_type_name}</TableCell>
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
                        <TableCell sx={{ textAlign: 'center' }}>
                          {row.status === 'pending' ? (
                            isManagerOrAdmin ? (
                              <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1 }}>
                                <Button
                                  variant="contained"
                                  color="success"
                                  size="small"
                                  startIcon={<CheckCircleOutline />}
                                  onClick={() => openReviewDialog(row, 'Approved - team coverage verified')}
                                  sx={{ textTransform: 'none', fontWeight: 600, px: 1.5 }}
                                >
                                  Approve
                                </Button>
                                <Button
                                  variant="contained"
                                  color="error"
                                  size="small"
                                  startIcon={<HighlightOff />}
                                  onClick={() => openReviewDialog(row, '')}
                                  sx={{ textTransform: 'none', fontWeight: 600, px: 1.5 }}
                                >
                                  Reject
                                </Button>
                              </Box>
                            ) : (
                              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                                Pending Review
                              </Typography>
                            )
                          ) : (
                            <Box sx={{ fontSize: '12px', color: 'text.secondary', textAlign: 'left', pl: 1, maxWidth: 220 }}>
                              <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, color: 'text.primary' }}>
                                Reviewed by: {row.reviewed_by_name || 'Admin/Manager'}
                              </Typography>
                              {row.manager_comment && (
                                <Box sx={{ mt: 0.5 }}>
                                  <Chip
                                    label={row.status === 'approved' ? 'Approval Note' : 'Rejection Reason'}
                                    size="small"
                                    color={row.status === 'approved' ? 'success' : 'error'}
                                    variant="outlined"
                                    sx={{ height: 18, fontSize: '9px', fontWeight: 700, mb: 0.5 }}
                                  />
                                  <Typography variant="caption" sx={{ display: 'block', fontStyle: 'italic', color: 'text.secondary' }}>
                                    "{row.manager_comment}"
                                  </Typography>
                                </Box>
                              )}
                              {isManagerOrAdmin && row.status === 'approved' && (
                                <Button
                                  variant="outlined"
                                  color="error"
                                  size="small"
                                  onClick={() => openReviewDialog(row, 'Revoked/Rejected by Manager')}
                                  sx={{ textTransform: 'none', fontWeight: 600, fontSize: '11px', mt: 1, py: 0.2 }}
                                >
                                  Reject / Restore Quota
                                </Button>
                              )}
                              {isManagerOrAdmin && row.status === 'rejected' && (
                                <Button
                                  variant="outlined"
                                  color="success"
                                  size="small"
                                  onClick={() => openReviewDialog(row, 'Re-Approved by Manager')}
                                  sx={{ textTransform: 'none', fontWeight: 600, fontSize: '11px', mt: 1, py: 0.2 }}
                                >
                                  Re-Approve
                                </Button>
                              )}
                            </Box>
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
      </Paper>

      {/* Review & Note Input Dialog */}
      <Dialog open={reviewDialogOpen} onClose={() => !actionLoading && setReviewDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, pb: 1 }}>Review Leave Request & Add Notes</DialogTitle>
        {selectedReq && (
          <DialogContent dividers sx={{ py: 2.5 }}>
            {actionError && <Alert severity="error" sx={{ mb: 2 }}>{actionError}</Alert>}

            {/* Request Summary details */}
            <Typography variant="subtitle2" color="text.secondary" gutterBottom sx={{ fontWeight: 700 }}>
              REQUEST DETAILS
            </Typography>
            <Grid container spacing={2} sx={{ mb: 2.5 }}>
              <Grid item xs={6}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Employee Name</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{selectedReq.user_name}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Department</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{selectedReq.department}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Leave Type</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{selectedReq.leave_type_name}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Duration</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, color: '#0288d1' }}>
                  {selectedReq.duration_days} working days
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Leave Dates</Typography>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {formatDate(selectedReq.start_date)} to {formatDate(selectedReq.end_date)}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>Employee Reason</Typography>
                <Typography variant="body2" sx={{ fontStyle: 'italic', bgcolor: 'action.hover', p: 1.5, borderRadius: 1.5, borderLeft: '3px solid #0288d1' }}>
                  "{selectedReq.reason}"
                </Typography>
              </Grid>
            </Grid>

            <Divider sx={{ my: 2 }} />

            {/* Requester's Leave Balances */}
            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, fontWeight: 700 }}>
              EMPLOYEE LEAVE BALANCE
            </Typography>
            {loadingBalances ? (
              <Box sx={{ display: 'flex', py: 2, justifyContent: 'center' }}>
                <CircularProgress size={24} />
              </Box>
            ) : (
              <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
                {employeeBalances.map((b) => {
                  const rem = b.allocated - b.used;
                  const isTarget = b.leave_type_id === selectedReq.leave_type_id;
                  return (
                    <Grid item xs={6} sm={4} key={b.id}>
                      <Box
                        sx={{
                          p: 1.2,
                          borderRadius: 2,
                          textAlign: 'center',
                          border: isTarget ? '2px solid #0288d1' : '1px solid',
                          borderColor: isTarget ? '#0288d1' : 'divider',
                          bgcolor: isTarget ? 'rgba(2, 136, 209, 0.04)' : 'background.paper',
                        }}
                      >
                        <Typography variant="caption" sx={{ fontWeight: 600, color: isTarget ? '#0288d1' : 'text.secondary', display: 'block', textTransform: 'uppercase', fontSize: '11px' }}>
                          {b.leave_type_name}
                        </Typography>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, mt: 0.2, color: isTarget ? '#0288d1' : 'text.primary' }}>
                          {b.leave_type_name === 'Unpaid' ? 'Unlimited' : `${rem.toFixed(1)} left`}
                        </Typography>
                      </Box>
                    </Grid>
                  );
                })}
              </Grid>
            )}

            <Divider sx={{ my: 2 }} />

            {/* Note & Reason Section */}
            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1, fontWeight: 700 }}>
              ADMIN / MANAGER NOTE OR REASON
            </Typography>
            
            {/* Quick Presets */}
            <Box sx={{ mb: 1.5 }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.8 }}>
                Quick Presets:
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.8 }}>
                {approvalPresets.map((preset, idx) => (
                  <Chip
                    key={`app-${idx}`}
                    label={preset}
                    size="small"
                    color="success"
                    variant="outlined"
                    onClick={() => setComment(preset)}
                    sx={{ cursor: 'pointer', fontSize: '11px', fontWeight: 500 }}
                  />
                ))}
                {rejectionPresets.map((preset, idx) => (
                  <Chip
                    key={`rej-${idx}`}
                    label={preset}
                    size="small"
                    color="error"
                    variant="outlined"
                    onClick={() => setComment(preset)}
                    sx={{ cursor: 'pointer', fontSize: '11px', fontWeight: 500 }}
                  />
                ))}
              </Box>
            </Box>

            <TextField
              label="Note / Rejection Reason"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              multiline
              rows={2.5}
              fullWidth
              placeholder="Enter approval note or rejection reason for the employee..."
              disabled={actionLoading}
            />
          </DialogContent>
        )}
        <DialogActions sx={{ px: 3, pb: 2.5, display: 'flex', gap: 1.5 }}>
          <Button
            onClick={() => setReviewDialogOpen(false)}
            color="inherit"
            disabled={actionLoading}
            sx={{ textTransform: 'none', mr: 'auto' }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            startIcon={<HighlightOff />}
            onClick={() => handleModalReview(false)}
            disabled={actionLoading}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Reject with Reason
          </Button>
          <Button
            variant="contained"
            color="success"
            startIcon={<CheckCircleOutline />}
            onClick={() => handleModalReview(true)}
            disabled={actionLoading}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Approve with Note
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Approvals;
