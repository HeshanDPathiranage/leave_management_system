import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  CircularProgress,
  IconButton,
  Avatar,
  Chip,
  Badge,
  Popover,
  List,
  ListItem,
  ListItemText,
  Divider,
  Button,
  Menu,
  MenuItem,
  ListItemIcon,
} from '@mui/material';
import {
  NotificationsNoneOutlined as BellIcon,
  MoreHoriz as MoreIcon,
  CheckCircle as CheckIcon,
  BarChartOutlined as BarChartIcon,
  ShowChartOutlined as AreaChartIcon,
  DownloadOutlined as DownloadIcon,
  Check as CheckMarkIcon,
  CalendarMonth as CalendarIcon,
  FilterList as FilterIcon,
} from '@mui/icons-material';
import { BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import API from '../services/api';

const Dashboard = () => {
  const { user, balances } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [userRequests, setUserRequests] = useState([]);
  const [recentRequestsList, setRecentRequestsList] = useState([]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token || token.startsWith('demo-token')) return;
    const loadStats = async () => {
      try {
        const res = await API.get('/dashboard/summary');
        setStats(res.data);
      } catch (err) {}
    };
    loadStats();
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const loadUserRequests = async () => {
      if (token && !token.startsWith('demo-token')) {
        try {
          const res = await API.get('/leave-requests');
          setUserRequests(res.data);
          return;
        } catch (err) {}
      }

      const userKey = 'lms_user_requests_' + (user?.email || 'default');
      let userSaved = [];
      try {
        userSaved = JSON.parse(localStorage.getItem(userKey) || '[]');
      } catch (e) {}

      let globalApprovals = [];
      try {
        globalApprovals = JSON.parse(localStorage.getItem('lms_approvals') || '[]');
      } catch (e) {}

      const reqMap = {};
      userSaved.forEach((r) => {
        if (r && r.id) reqMap[r.id] = r;
      });

      globalApprovals.forEach((r) => {
        if (!r) return;
        const matchesUser =
          (user?.email && r.user_email && r.user_email.toLowerCase() === user.email.toLowerCase()) ||
          (user?.name && r.user_name && r.user_name.toLowerCase() === user.name.toLowerCase()) ||
          (user?.id && r.user_id === user.id);
        if (matchesUser) {
          reqMap[r.id] = { ...(reqMap[r.id] || {}), ...r };
        }
      });

      setUserRequests(Object.values(reqMap));
    };
    loadUserRequests();
  }, [user]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const loadApprovals = async () => {
      if (token && !token.startsWith('demo-token')) {
        try {
          const res = await API.get('/leave-requests');
          setRecentRequestsList(res.data);
          return;
        } catch (err) {}
      }

      const saved = localStorage.getItem('lms_approvals');
      setRecentRequestsList(saved ? JSON.parse(saved) : []);
    };
    if (user?.role === 'admin' || user?.role === 'manager') {
      loadApprovals();
    }
  }, [user]);

  // Compute dynamic user balances matching logged-in user
  const defaultCategories = [
    { name: 'Annual Leave', defaultAlloc: 15, color: '#1976d2' },
    { name: 'Sick Leave', defaultAlloc: 10, color: '#00c853' },
    { name: 'Casual Leave', defaultAlloc: 10, color: '#7c4dff' },
  ];

  const displayBalances = defaultCategories.map((cat) => {
    const catKey = cat.name.toLowerCase().replace(/\s+leave$/i, '');
    const found = balances.find(
      (b) =>
        b.leave_type_name &&
        b.leave_type_name.toLowerCase().includes(catKey)
    );

    // Sum approved days for this leave type directly from user requests
    let approvedDaysFromReqs = 0;
    userRequests.forEach((r) => {
      if (r.status === 'approved' && r.leave_type_name) {
        const reqType = r.leave_type_name.toLowerCase();
        if (reqType.includes(catKey)) {
          approvedDaysFromReqs += Number(r.duration_days) || 0;
        }
      }
    });

    const allocated = found ? found.allocated : cat.defaultAlloc;
    const used = Math.max(found ? found.used : 0, approvedDaysFromReqs);
    const left = Math.max(0, allocated - used);
    const percentage = allocated > 0 ? Math.round((left / allocated) * 100) : 100;
    return {
      title: cat.name,
      total: allocated,
      used,
      left,
      percentage,
      color: cat.color,
    };
  });

  // Calculate true upcoming approved leave for the current user (end_date >= today, sorted by start_date)
  const todayStr = new Date().toISOString().split('T')[0];
  const upcomingApprovedLeave = (() => {
    const approvedUpcoming = userRequests.filter((r) => {
      if (r.status !== 'approved') return false;
      const endStr = r.end_date ? (typeof r.end_date === 'string' ? r.end_date.split('T')[0] : '') : '';
      return endStr ? endStr >= todayStr : true;
    });

    approvedUpcoming.sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
    return approvedUpcoming.length > 0 ? approvedUpcoming[0] : null;
  })();

  // Dynamic monthly chart data
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthMap = {};
  months.forEach((m) => {
    monthMap[m] = { name: m, Annual: 0, Sick: 0, Casual: 0 };
  });

  const requestsForChart = (user?.role === 'admin' || user?.role === 'manager' ? recentRequestsList : userRequests).filter((r) => r.status === 'approved');
  requestsForChart.forEach((req) => {
    if (req.start_date) {
      const d = new Date(req.start_date);
      const monthName = months[d.getMonth()];
      const type = (req.leave_type_name || '').toLowerCase();
      if (monthMap[monthName]) {
        if (type.includes('annual')) monthMap[monthName].Annual += Number(req.duration_days) || 1;
        else if (type.includes('sick')) monthMap[monthName].Sick += Number(req.duration_days) || 1;
        else if (type.includes('casual')) monthMap[monthName].Casual += Number(req.duration_days) || 1;
      }
    }
  });

  const navigate = useNavigate();

  // Recent Requests Settings & Filter State
  const [requestsMenuAnchor, setRequestsMenuAnchor] = useState(null);
  const [requestsStatusFilter, setRequestsStatusFilter] = useState('all'); // 'all' | 'approved' | 'pending' | 'rejected'
  const [requestsSortOrder, setRequestsSortOrder] = useState('newest'); // 'newest' | 'oldest' | 'longest'

  let filteredRecentRequests = [...recentRequestsList];
  if (requestsStatusFilter !== 'all') {
    filteredRecentRequests = filteredRecentRequests.filter((r) => r.status === requestsStatusFilter);
  }
  if (requestsSortOrder === 'oldest') {
    filteredRecentRequests.sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
  } else if (requestsSortOrder === 'longest') {
    filteredRecentRequests.sort((a, b) => (b.duration_days || 0) - (a.duration_days || 0));
  } else {
    filteredRecentRequests.sort((a, b) => new Date(b.start_date) - new Date(a.start_date));
  }

  const handleExportRequestsCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,Employee,Leave Type,Start Date,End Date,Duration (Days),Status\n";
    filteredRecentRequests.forEach((req) => {
      csvContent += `"${req.user_name || req.name || 'Employee'}",${req.leave_type_name},${req.start_date},${req.end_date},${req.duration_days || 1},${req.status}\n`;
    });
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Recent_Requests_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setRequestsMenuAnchor(null);
  };

  // Leave Overview Settings & Customization State
  const [overviewMenuAnchor, setOverviewMenuAnchor] = useState(null);
  const [timeHorizon, setTimeHorizon] = useState('6months'); // '6months' | 'fullYear' | '3months'
  const [categoryFilter, setCategoryFilter] = useState('all'); // 'all' | 'annual' | 'sick' | 'casual'
  const [chartType, setChartType] = useState('bar'); // 'bar' | 'area'

  const currentMonthIdx = new Date().getMonth();
  let slicedMonths = months.slice(0, Math.max(5, currentMonthIdx) + 1);
  if (timeHorizon === '3months') {
    const start = Math.max(0, currentMonthIdx - 2);
    slicedMonths = months.slice(start, currentMonthIdx + 1);
  } else if (timeHorizon === 'fullYear') {
    slicedMonths = months;
  }

  const dynamicChartData = slicedMonths.map((m) => {
    const raw = monthMap[m];
    return {
      name: m,
      Annual: categoryFilter === 'all' || categoryFilter === 'annual' ? raw.Annual : 0,
      Sick: categoryFilter === 'all' || categoryFilter === 'sick' ? raw.Sick : 0,
      Casual: categoryFilter === 'all' || categoryFilter === 'casual' ? raw.Casual : 0,
    };
  });

  const handleExportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,Month,Annual Leave (Days),Sick Leave (Days),Casual Leave (Days)\n";
    dynamicChartData.forEach((row) => {
      csvContent += `${row.name},${row.Annual},${row.Sick},${row.Casual}\n`;
    });
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Leave_Overview_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setOverviewMenuAnchor(null);
  };

  const { notifications, markAllAsRead } = useNotifications();
  const [notifAnchor, setNotifAnchor] = useState(null);

  const handleNotifClick = (event) => {
    setNotifAnchor(event.currentTarget);
    if (user?.email) markAllAsRead(user.email);
  };

  const handleNotifClose = () => {
    setNotifAnchor(null);
  };

  const notifOpen = Boolean(notifAnchor);

  // Filter notifications strictly for current logged in user only
  const userNotifs = notifications.filter(
    (n) => (n.user_email && n.user_email === user?.email) || (n.user_id && n.user_id === user?.id)
  );
  const unreadCount = userNotifs.filter((n) => !n.read).length;

  const isManagerOrAdmin = user?.role === 'admin' || user?.role === 'manager';
  const chartData = dynamicChartData;

  const userName = user?.name || 'Employee';
  const userRoleTitle = user?.role
    ? user.role.charAt(0).toUpperCase() + user.role.slice(1)
    : 'Employee';
  const userInitials = userName.split(' ').map((n) => n[0]).join('').toUpperCase();

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <Box sx={{ p: { xs: 2, md: 4 }, bgcolor: 'background.default', color: 'text.primary', minHeight: '100vh' }}>
      {/* Top Header Bar */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
        <Box>
          <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '15px', fontWeight: 600 }}>
            Welcome {userRoleTitle},
          </Typography>
          <Typography variant="h4" sx={{ fontWeight: 800, color: 'text.primary', letterSpacing: '-0.5px' }}>
            {userName}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <IconButton
            onClick={handleNotifClick}
            sx={{ bgcolor: 'background.paper', boxShadow: '0 2px 8px rgba(0,0,0,0.04)', p: 1.2 }}
          >
            <Badge color="error" badgeContent={unreadCount} variant={unreadCount > 0 ? 'standard' : 'dot'}>
              <BellIcon sx={{ color: 'text.secondary' }} />
            </Badge>
          </IconButton>

          {/* Notification Popover Drawer */}
          <Popover
            open={notifOpen}
            anchorEl={notifAnchor}
            onClose={handleNotifClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            PaperProps={{
              sx: { width: 340, borderRadius: 3, boxShadow: '0 8px 30px rgba(0,0,0,0.12)', p: 2, mt: 1 },
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                Notifications
              </Typography>
              {unreadCount > 0 && (
                <Chip label={`${unreadCount} New`} size="small" color="primary" sx={{ fontWeight: 700, fontSize: '10px' }} />
              )}
            </Box>
            <Divider sx={{ mb: 1 }} />

            {userNotifs.length === 0 ? (
              <Box sx={{ py: 3, textAlign: 'center' }}>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  No recent notifications.
                </Typography>
              </Box>
            ) : (
              <List sx={{ p: 0, maxHeight: 320, overflowY: 'auto' }}>
                {userNotifs.map((n) => (
                  <React.Fragment key={n.id}>
                    <ListItem
                      alignItems="flex-start"
                      sx={{
                        px: 1,
                        py: 1.2,
                        borderRadius: 2,
                        bgcolor: n.read ? 'transparent' : 'action.hover',
                      }}
                    >
                      <ListItemText
                        primary={
                          <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: '13.5px', color: n.type === 'error' ? '#ef4444' : 'text.primary' }}>
                            {n.title}
                          </Typography>
                        }
                        secondaryTypographyProps={{ component: 'div' }}
                        secondary={
                          <Box sx={{ mt: 0.5 }}>
                            <Typography variant="body2" sx={{ fontSize: '12.5px', color: 'text.secondary', lineHeight: 1.4 }}>
                              {n.message}
                            </Typography>
                            <Typography variant="caption" sx={{ fontSize: '10.5px', color: 'text.disabled', mt: 0.5, display: 'block' }}>
                              {n.timestamp}
                            </Typography>
                          </Box>
                        }
                      />
                    </ListItem>
                    <Divider component="li" />
                  </React.Fragment>
                ))}
              </List>
            )}
          </Popover>
          <Avatar
            src={user?.avatar || undefined}
            sx={{
              bgcolor: user?.avatarColor || '#1976d2',
              color: '#ffffff',
              fontWeight: 700,
              width: 44,
              height: 44,
              fontSize: '16px',
            }}
          >
            {!user?.avatar && userInitials}
          </Avatar>
        </Box>
      </Box>

      {/* Top Row: 3 Balance Cards + 1 Upcoming Leave Card */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        {displayBalances.map((bal, idx) => (
          <Grid item xs={12} sm={6} md={3} key={idx}>
            <Card
              sx={{
                borderRadius: 4,
                boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
                bgcolor: 'background.paper',
                height: '100%',
                p: 2.5,
              }}
            >
              <Box sx={{ textAlign: 'center', mb: 2 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
                  {bal.title}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                  {bal.left} / {bal.total} Days | {bal.percentage}%
                </Typography>
              </Box>

              {/* Circular Gauge */}
              <Box sx={{ display: 'flex', justifyContent: 'center', my: 2 }}>
                <Box sx={{ position: 'relative', display: 'inline-flex' }}>
                  <CircularProgress
                    variant="determinate"
                    value={100}
                    size={110}
                    thickness={4}
                    sx={{ color: 'action.hover' }}
                  />
                  <CircularProgress
                    variant="determinate"
                    value={bal.percentage}
                    size={110}
                    thickness={4}
                    sx={{
                      color: bal.color,
                      position: 'absolute',
                      left: 0,
                      strokeLinecap: 'round',
                    }}
                  />
                  <Box
                    sx={{
                      top: 0,
                      left: 0,
                      bottom: 0,
                      right: 0,
                      position: 'absolute',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Typography variant="h4" sx={{ fontWeight: 800, color: 'text.primary', lineHeight: 1 }}>
                      {bal.left}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, fontSize: '11px', mt: 0.5 }}>
                      Days Left
                    </Typography>
                  </Box>
                </Box>
              </Box>

              <Typography variant="subtitle2" sx={{ textAlign: 'center', fontWeight: 700, color: 'text.primary', mt: 1 }}>
                {bal.title}
              </Typography>
            </Card>
          </Grid>
        ))}

        {/* Card 4: Upcoming Approved Leave */}
        <Grid item xs={12} sm={6} md={3}>
          <Card
            sx={{
              borderRadius: 4,
              boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
              bgcolor: 'background.paper',
              height: '100%',
              p: 2.5,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 800, color: 'text.primary', letterSpacing: '0.5px', mb: 2, display: 'block' }}>
              UPCOMING APPROVED LEAVE
            </Typography>

            {upcomingApprovedLeave ? (
              <Box
                sx={{
                  bgcolor: 'action.hover',
                  borderRadius: 3,
                  p: 2,
                  mt: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0288d1', mb: 0.5 }}>
                  {formatDate(upcomingApprovedLeave.start_date)} - {formatDate(upcomingApprovedLeave.end_date)} ({upcomingApprovedLeave.duration_days} Day{upcomingApprovedLeave.duration_days > 1 ? 's' : ''})
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                  <Typography variant="caption" sx={{ color: '#0284c7', fontWeight: 600 }}>
                    • {upcomingApprovedLeave.leave_type_name}
                  </Typography>
                  <Chip
                    icon={<CheckIcon sx={{ fontSize: '14px !important', color: '#059669 !important' }} />}
                    label="(Approved)"
                    size="small"
                    sx={{
                      bgcolor: 'transparent',
                      color: '#059669',
                      fontWeight: 700,
                      fontSize: '11px',
                      height: '20px',
                      p: 0,
                    }}
                  />
                </Box>
              </Box>
            ) : (
              <Box
                sx={{
                  bgcolor: 'action.hover',
                  borderRadius: 3,
                  p: 2.5,
                  mt: 1,
                  textAlign: 'center',
                }}
              >
                <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                  No upcoming approved leaves.
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.disabled', display: 'block', mt: 0.5 }}>
                  Submit requests via My Leave Requests.
                </Typography>
              </Box>
            )}
          </Card>
        </Grid>
      </Grid>

      {/* Bottom Row: Recent Requests (Admin/Manager only) & Leave Overview Chart */}
      <Grid container spacing={3}>
        {/* Left Section: Recent Requests (Visible only for Admin & Manager) */}
        {isManagerOrAdmin && (
          <Grid item xs={12} lg={7}>
            <Card sx={{ borderRadius: 4, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', bgcolor: 'background.paper', p: 3, height: '100%' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'text.primary', letterSpacing: '0.5px' }}>
                  RECENT REQUESTS
                </Typography>
                <IconButton size="small" onClick={(e) => setRequestsMenuAnchor(e.currentTarget)}>
                  <MoreIcon sx={{ color: 'text.secondary' }} />
                </IconButton>

                {/* Recent Requests Settings & Filter Menu */}
                <Menu
                  anchorEl={requestsMenuAnchor}
                  open={Boolean(requestsMenuAnchor)}
                  onClose={() => setRequestsMenuAnchor(null)}
                  PaperProps={{
                    elevation: 4,
                    sx: { borderRadius: 3, minWidth: 230, p: 1 },
                  }}
                >
                  <Typography variant="caption" sx={{ px: 2, py: 0.8, fontWeight: 800, color: 'text.disabled', display: 'block', textTransform: 'uppercase', fontSize: '10.5px' }}>
                    Status Filter
                  </Typography>
                  <MenuItem onClick={() => { setRequestsStatusFilter('all'); setRequestsMenuAnchor(null); }} selected={requestsStatusFilter === 'all'}>
                    <ListItemText primary="All Statuses" />
                  </MenuItem>
                  <MenuItem onClick={() => { setRequestsStatusFilter('approved'); setRequestsMenuAnchor(null); }} selected={requestsStatusFilter === 'approved'}>
                    <ListItemText primary="Approved Requests Only" />
                  </MenuItem>
                  <MenuItem onClick={() => { setRequestsStatusFilter('pending'); setRequestsMenuAnchor(null); }} selected={requestsStatusFilter === 'pending'}>
                    <ListItemText primary="Pending Approvals Only" />
                  </MenuItem>
                  <MenuItem onClick={() => { setRequestsStatusFilter('rejected'); setRequestsMenuAnchor(null); }} selected={requestsStatusFilter === 'rejected'}>
                    <ListItemText primary="Rejected Requests Only" />
                  </MenuItem>

                  <Divider sx={{ my: 1 }} />
                  <Typography variant="caption" sx={{ px: 2, py: 0.8, fontWeight: 800, color: 'text.disabled', display: 'block', textTransform: 'uppercase', fontSize: '10.5px' }}>
                    Sort Order
                  </Typography>
                  <MenuItem onClick={() => { setRequestsSortOrder('newest'); setRequestsMenuAnchor(null); }} selected={requestsSortOrder === 'newest'}>
                    <ListItemText primary="Newest First" />
                  </MenuItem>
                  <MenuItem onClick={() => { setRequestsSortOrder('oldest'); setRequestsMenuAnchor(null); }} selected={requestsSortOrder === 'oldest'}>
                    <ListItemText primary="Oldest First" />
                  </MenuItem>
                  <MenuItem onClick={() => { setRequestsSortOrder('longest'); setRequestsMenuAnchor(null); }} selected={requestsSortOrder === 'longest'}>
                    <ListItemText primary="Longest Duration" />
                  </MenuItem>

                  <Divider sx={{ my: 1 }} />
                  <MenuItem onClick={() => { navigate('/approvals'); setRequestsMenuAnchor(null); }}>
                    <ListItemIcon><CalendarIcon fontSize="small" color="action" /></ListItemIcon>
                    <ListItemText primary="Manage All Approvals" />
                  </MenuItem>
                  <MenuItem onClick={handleExportRequestsCSV}>
                    <ListItemIcon><DownloadIcon fontSize="small" color="primary" /></ListItemIcon>
                    <ListItemText primary="Export Requests (CSV)" primaryTypographyProps={{ color: 'primary.main', fontWeight: 700 }} />
                  </MenuItem>
                </Menu>
              </Box>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {filteredRecentRequests.length === 0 ? (
                  <Box sx={{ py: 3, textAlign: 'center' }}>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      No matching employee requests found.
                    </Typography>
                  </Box>
                ) : (
                  filteredRecentRequests.slice(0, 5).map((req) => {
                    const reqName = req.user_name || req.name || 'Employee';
                    const reqInitials = reqName ? reqName.split(' ').map((n) => n[0]).join('').toUpperCase() : 'U';
                    const statusColors = {
                      approved: { bg: '#e8f5e9', color: '#00c853' },
                      rejected: { bg: '#ffebee', color: '#ef5350' },
                      pending: { bg: '#fff3e0', color: '#ff9800' },
                    }[req.status] || { bg: 'rgba(0,0,0,0.05)', color: '#666' };

                    return (
                      <Box
                        key={req.id}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          p: 1.8,
                          borderRadius: 3,
                          border: '1px solid',
                          borderColor: 'divider',
                          '&:hover': { bgcolor: 'action.hover' },
                          transition: 'all 0.2s',
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                          <Avatar
                            sx={{
                              width: 44,
                              height: 44,
                              borderRadius: '50%',
                              bgcolor: '#1976d2',
                              fontWeight: 700,
                              fontSize: '15px',
                            }}
                          >
                            {reqInitials}
                          </Avatar>
                          <Box>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                              {reqName}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                              {req.leave_type_name} • {formatDate(req.start_date)} to {formatDate(req.end_date)} • {req.duration_days} Day{req.duration_days > 1 ? 's' : ''}
                            </Typography>
                          </Box>
                        </Box>

                        <Chip
                          label={(req.status || 'pending').toUpperCase()}
                          size="small"
                          sx={{
                            bgcolor: statusColors.bg,
                            color: statusColors.color,
                            fontWeight: 700,
                            borderRadius: '12px',
                            px: 1.5,
                            height: '28px',
                            fontSize: '11px',
                          }}
                        />
                      </Box>
                    );
                  })
                )}
              </Box></Card>
          </Grid>
        )}

        {/* Right Section: Leave Overview Bar Chart (Full Width for Employee) */}
        <Grid item xs={12} lg={isManagerOrAdmin ? 5 : 12}>
          <Card sx={{ borderRadius: 4, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', bgcolor: 'background.paper', p: 3, height: '100%' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, color: 'text.primary', letterSpacing: '0.5px' }}>
                LEAVE OVERVIEW
              </Typography>
              <IconButton size="small" onClick={(e) => setOverviewMenuAnchor(e.currentTarget)}>
                <MoreIcon sx={{ color: 'text.secondary' }} />
              </IconButton>

              {/* Leave Overview Custom Settings Menu */}
              <Menu
                anchorEl={overviewMenuAnchor}
                open={Boolean(overviewMenuAnchor)}
                onClose={() => setOverviewMenuAnchor(null)}
                PaperProps={{
                  elevation: 4,
                  sx: { borderRadius: 3, minWidth: 230, p: 1 },
                }}
              >
                <Typography variant="caption" sx={{ px: 2, py: 0.8, fontWeight: 800, color: 'text.disabled', display: 'block', textTransform: 'uppercase', fontSize: '10.5px' }}>
                  Chart Display Mode
                </Typography>
                <MenuItem onClick={() => { setChartType('bar'); setOverviewMenuAnchor(null); }} selected={chartType === 'bar'}>
                  <ListItemIcon><BarChartIcon fontSize="small" /></ListItemIcon>
                  <ListItemText primary="Bar Chart View" />
                </MenuItem>
                <MenuItem onClick={() => { setChartType('area'); setOverviewMenuAnchor(null); }} selected={chartType === 'area'}>
                  <ListItemIcon><AreaChartIcon fontSize="small" /></ListItemIcon>
                  <ListItemText primary="Area Trend View" />
                </MenuItem>

                <Divider sx={{ my: 1 }} />
                <Typography variant="caption" sx={{ px: 2, py: 0.8, fontWeight: 800, color: 'text.disabled', display: 'block', textTransform: 'uppercase', fontSize: '10.5px' }}>
                  Time Range
                </Typography>
                <MenuItem onClick={() => { setTimeHorizon('3months'); setOverviewMenuAnchor(null); }} selected={timeHorizon === '3months'}>
                  <ListItemText primary="Past 3 Months" />
                </MenuItem>
                <MenuItem onClick={() => { setTimeHorizon('6months'); setOverviewMenuAnchor(null); }} selected={timeHorizon === '6months'}>
                  <ListItemText primary="6 Months (Jan - Current)" />
                </MenuItem>
                <MenuItem onClick={() => { setTimeHorizon('fullYear'); setOverviewMenuAnchor(null); }} selected={timeHorizon === 'fullYear'}>
                  <ListItemText primary="Full Year (Jan - Dec)" />
                </MenuItem>

                <Divider sx={{ my: 1 }} />
                <Typography variant="caption" sx={{ px: 2, py: 0.8, fontWeight: 800, color: 'text.disabled', display: 'block', textTransform: 'uppercase', fontSize: '10.5px' }}>
                  Leave Type Filter
                </Typography>
                <MenuItem onClick={() => { setCategoryFilter('all'); setOverviewMenuAnchor(null); }} selected={categoryFilter === 'all'}>
                  <ListItemText primary="All Leave Categories" />
                </MenuItem>
                <MenuItem onClick={() => { setCategoryFilter('annual'); setOverviewMenuAnchor(null); }} selected={categoryFilter === 'annual'}>
                  <ListItemText primary="Annual Leave Only" />
                </MenuItem>
                <MenuItem onClick={() => { setCategoryFilter('sick'); setOverviewMenuAnchor(null); }} selected={categoryFilter === 'sick'}>
                  <ListItemText primary="Sick Leave Only" />
                </MenuItem>
                <MenuItem onClick={() => { setCategoryFilter('casual'); setOverviewMenuAnchor(null); }} selected={categoryFilter === 'casual'}>
                  <ListItemText primary="Casual Leave Only" />
                </MenuItem>

                <Divider sx={{ my: 1 }} />
                <MenuItem onClick={handleExportCSV}>
                  <ListItemIcon><DownloadIcon fontSize="small" color="primary" /></ListItemIcon>
                  <ListItemText primary="Export Overview (CSV)" primaryTypographyProps={{ color: 'primary.main', fontWeight: 700 }} />
                </MenuItem>
              </Menu>
            </Box>

            {/* Custom Chart Legend */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3, flexWrap: 'wrap' }}>
              {(categoryFilter === 'all' || categoryFilter === 'annual') && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: '#1976d2' }} />
                  <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>Annual</Typography>
                </Box>
              )}
              {(categoryFilter === 'all' || categoryFilter === 'sick') && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: '#00c853' }} />
                  <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>Sick</Typography>
                </Box>
              )}
              {(categoryFilter === 'all' || categoryFilter === 'casual') && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: '#7c4dff' }} />
                  <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>Casual</Typography>
                </Box>
              )}
            </Box>

            {/* Recharts Chart View */}
            <Box sx={{ width: '100%', height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'area' ? (
                  <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.2)' }} />
                    {(categoryFilter === 'all' || categoryFilter === 'annual') && <Area type="monotone" dataKey="Annual" stroke="#1976d2" fill="#1976d2" fillOpacity={0.3} />}
                    {(categoryFilter === 'all' || categoryFilter === 'sick') && <Area type="monotone" dataKey="Sick" stroke="#00c853" fill="#00c853" fillOpacity={0.3} />}
                    {(categoryFilter === 'all' || categoryFilter === 'casual') && <Area type="monotone" dataKey="Casual" stroke="#7c4dff" fill="#7c4dff" fillOpacity={0.3} />}
                  </AreaChart>
                ) : (
                  <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} />
                    <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.2)' }} />
                    {(categoryFilter === 'all' || categoryFilter === 'annual') && <Bar dataKey="Annual" fill="#1976d2" radius={[4, 4, 0, 0]} barSize={14} />}
                    {(categoryFilter === 'all' || categoryFilter === 'sick') && <Bar dataKey="Sick" fill="#00c853" radius={[4, 4, 0, 0]} barSize={14} />}
                    {(categoryFilter === 'all' || categoryFilter === 'casual') && <Bar dataKey="Casual" fill="#7c4dff" radius={[4, 4, 0, 0]} barSize={14} />}
                  </BarChart>
                )}
              </ResponsiveContainer>
            </Box>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Dashboard;
