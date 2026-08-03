import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { CssBaseline, Box, AppBar, Toolbar, IconButton, Typography, CircularProgress } from '@mui/material';
import { Menu as MenuIcon } from '@mui/icons-material';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ColorModeProvider } from './context/ThemeContext';
import { NotificationProvider } from './context/NotificationContext';
import Sidebar, { drawerWidth } from './components/Sidebar';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import LeaveRequests from './pages/LeaveRequests';
import Approvals from './pages/Approvals';
import Employees from './pages/Employees';
import Settings from './pages/Settings';

// Protected Route Guard
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress size={50} />
      </Box>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

// Role-based Route Guard
const RoleRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress size={50} />
      </Box>
    );
  }

  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

// Main App Layout Wrapper
const AppLayout = () => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      {/* Mobile Top AppBar */}
      <AppBar
        position="fixed"
        sx={{
          width: { lg: `calc(100% - ${drawerWidth}px)` },
          ml: { lg: `${drawerWidth}px` },
          bgcolor: 'background.paper',
          color: 'text.primary',
          boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
          display: { lg: 'none' },
        }}
      >
        <Toolbar sx={{ px: 2 }}>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { lg: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" noWrap sx={{ flexGrow: 1, fontWeight: 700 }}>
            ABC Company
          </Typography>
        </Toolbar>
      </AppBar>

      {/* Responsive Navigation Sidebar Drawer */}
      <Sidebar mobileOpen={mobileOpen} handleDrawerToggle={handleDrawerToggle} />

      {/* Main Page Contents */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 0,
          width: { lg: `calc(100% - ${drawerWidth}px)` },
          mt: { xs: '64px', lg: 0 },
          bgcolor: 'background.default',
          color: 'text.primary',
          minHeight: '100vh',
          transition: 'all 0.3s ease',
        }}
      >
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/leaves" element={<LeaveRequests />} />
          
          <Route
            path="/approvals"
            element={
              <RoleRoute allowedRoles={['manager', 'admin']}>
                <Approvals />
              </RoleRoute>
            }
          />
          
          <Route
            path="/employees"
            element={
              <RoleRoute allowedRoles={['employee', 'manager', 'admin']}>
                <Employees />
              </RoleRoute>
            }
          />

          <Route path="/settings" element={<Settings />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Box>
    </Box>
  );
};

const App = () => {
  return (
    <ColorModeProvider>
      <CssBaseline />
      <AuthProvider>
        <NotificationProvider>
          <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route
                path="/*"
                element={
                  <ProtectedRoute>
                    <AppLayout />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </Router>
        </NotificationProvider>
      </AuthProvider>
    </ColorModeProvider>
  );
};

export default App;
