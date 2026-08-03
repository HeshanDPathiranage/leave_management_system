import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Drawer,
  IconButton,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  GridView as DashboardIcon,
  Create as LeaveIcon,
  CalendarMonth as CalendarIcon,
  PeopleOutline as GroupIcon,
  SettingsOutlined as SettingsIcon,
  Logout as LogoutIcon,
} from '@mui/icons-material';
import { useAuth } from '../context/AuthContext';

const drawerWidth = 84;

const Sidebar = ({ mobileOpen, handleDrawerToggle }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user) return null;

  const menuItems = [
    { text: 'Dashboard', icon: <DashboardIcon />, path: '/', roles: ['employee', 'manager', 'admin'] },
    { text: 'Leave Requests', icon: <LeaveIcon />, path: '/leaves', roles: ['employee', 'manager', 'admin'] },
    { text: 'Approvals', icon: <CalendarIcon />, path: '/approvals', roles: ['manager', 'admin'] },
    { text: 'Employees', icon: <GroupIcon />, path: '/employees', roles: ['employee', 'manager', 'admin'] },
  ];

  const visibleMenuItems = menuItems.filter((item) => item.roles ? item.roles.includes(user.role) : true);

  const drawerContent = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        height: '100vh',
        bgcolor: 'background.paper',
        borderRight: '1px solid',
        borderColor: 'divider',
        py: 3,
        boxSizing: 'border-box',
        justifyContent: 'space-between',
      }}
    >
      {/* Brand Logo */}
      <Typography
        variant="h6"
        sx={{
          fontWeight: 800,
          color: 'text.primary',
          letterSpacing: '-0.5px',
          mb: { xs: 2, sm: 4 },
          fontSize: '20px',
        }}
      >
        LMS
      </Typography>

      {/* Nav Icons Stack */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: { xs: 1, sm: 2 }, flexGrow: 1, alignItems: 'center', overflowY: 'auto', width: '100%' }}>
        {visibleMenuItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Tooltip key={item.text} title={item.text} placement="right" arrow>
              <IconButton
                onClick={() => {
                  navigate(item.path);
                  if (mobileOpen && handleDrawerToggle) handleDrawerToggle();
                }}
                sx={{
                  width: 48,
                  height: 48,
                  borderRadius: '14px',
                  bgcolor: isActive ? '#e3f2fd' : 'transparent',
                  color: isActive ? '#1976d2' : '#64748b',
                  '&:hover': {
                    bgcolor: isActive ? '#e3f2fd' : '#f1f5f9',
                    color: isActive ? '#1976d2' : '#1e293b',
                  },
                  transition: 'all 0.2s ease-in-out',
                }}
              >
                {item.icon}
              </IconButton>
            </Tooltip>
          );
        })}
      </Box>

      {/* Bottom Icons (Settings & Logout) */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, alignItems: 'center', pt: 1, mt: 'auto' }}>
        <Tooltip title="Settings" placement="right" arrow>
          <IconButton
            onClick={() => {
              navigate('/settings');
              if (mobileOpen && handleDrawerToggle) handleDrawerToggle();
            }}
            sx={{
              width: 48,
              height: 48,
              borderRadius: '14px',
              bgcolor: location.pathname === '/settings' ? '#e3f2fd' : 'transparent',
              color: location.pathname === '/settings' ? '#1976d2' : '#64748b',
              '&:hover': { bgcolor: location.pathname === '/settings' ? '#e3f2fd' : '#f1f5f9', color: location.pathname === '/settings' ? '#1976d2' : '#1e293b' },
            }}
          >
            <SettingsIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="Sign Out" placement="right" arrow>
          <IconButton
            onClick={() => {
              logout();
              if (mobileOpen && handleDrawerToggle) handleDrawerToggle();
            }}
            sx={{
              width: 48,
              height: 48,
              borderRadius: '14px',
              color: '#ef4444',
              '&:hover': { bgcolor: '#fef2f2' },
            }}
          >
            <LogoutIcon />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );

  return (
    <Box
      component="nav"
      sx={{ width: { lg: drawerWidth }, flexShrink: { lg: 0 } }}
    >
      {/* Mobile Temporary Drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', lg: 'none' },
          '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
        }}
      >
        {drawerContent}
      </Drawer>

      {/* Desktop Permanent Drawer */}
      <Drawer
        variant="permanent"
        open
        sx={{
          display: { xs: 'none', lg: 'block' },
          '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth, borderRight: 'none' },
        }}
      >
        {drawerContent}
      </Drawer>
    </Box>
  );
};

export default Sidebar;
export { drawerWidth };
