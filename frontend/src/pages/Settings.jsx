import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  TextField,
  Button,
  Switch,
  FormControlLabel,
  Divider,
  Alert,
  Avatar,
  Paper,
  Tabs,
  Tab,
  MenuItem,
  InputAdornment,
  IconButton,
} from '@mui/material';
import {
  PersonOutlined as PersonIcon,
  NotificationsNoneOutlined as NotificationIcon,
  PaletteOutlined as ThemeIcon,
  SecurityOutlined as SecurityIcon,
  TuneOutlined as PolicyIcon,
  SaveOutlined as SaveIcon,
  Visibility,
  VisibilityOff,
  CheckCircleOutlined as CheckIcon,
  CloudUploadOutlined as UploadIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import { useAuth } from '../context/AuthContext';
import { useColorMode } from '../context/ThemeContext';

const Settings = () => {
  const { user, updateProfile } = useAuth();
  const { mode, setMode } = useColorMode();
  const [tabIndex, setTabIndex] = useState(0);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Notification preferences state
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [desktopPush, setDesktopPush] = useState(true);
  const [approvalReminders, setApprovalReminders] = useState(true);
  const [weeklyDigest, setWeeklyDigest] = useState(false);

  // Appearance & Security State
  const [themeMode, setThemeMode] = useState(mode || 'light');
  const [compactMode, setCompactMode] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactor, setTwoFactor] = useState(false);

  // Profile State
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [phone, setPhone] = useState(user?.phone || '+1 (555) 234-5678');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#1976d2');

  useEffect(() => {
    if (user) {
      if (user.name) setName(user.name);
      if (user.email) setEmail(user.email);
      if (user.department) setDepartment(user.department);
      if (user.phone) setPhone(user.phone);
      if (user.avatar !== undefined) setAvatar(user.avatar || '');
      if (user.avatarColor) setAvatarColor(user.avatarColor);
    }
  }, [user]);

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setErrorMsg('Image size exceeds 5MB limit. Please choose a smaller file.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatar(reader.result);
        setSuccessMsg('Profile photo selected. Click "Save Profile Changes" to apply across system.');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveImage = () => {
    setAvatar('');
    setSuccessMsg('Profile photo removed. Initial avatar will be displayed.');
  };

  const handleTabChange = (event, newValue) => {
    setTabIndex(newValue);
    setSuccessMsg('');
    setErrorMsg('');
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    if (updateProfile) {
      updateProfile({ name, email, department, phone, avatar, avatarColor });
    }
    setSuccessMsg('Profile details and avatar updated successfully!');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleSaveNotifications = (e) => {
    e.preventDefault();
    setSuccessMsg('Notification preferences saved!');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleSaveSecurity = (e) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      setErrorMsg('New password and confirm password do not match!');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('Security settings and password updated successfully!');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleSavePolicies = (e) => {
    e.preventDefault();
    setSuccessMsg('Leave system policies and rules updated!');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const userInitials = (name || 'Sarah Johnson')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  return (
    <Box sx={{ p: { xs: 2, md: 4 }, bgcolor: 'background.default', color: 'text.primary', minHeight: '100vh' }}>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" sx={{ fontWeight: 800, color: 'text.primary', letterSpacing: '-0.5px' }}>
          System Settings
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
          Manage your account profile, notification alerts, theme appearance, and leave policies.
        </Typography>
      </Box>

      {successMsg && (
        <Alert severity="success" icon={<CheckIcon />} sx={{ mb: 3, borderRadius: 3, fontWeight: 600 }}>
          {successMsg}
        </Alert>
      )}

      {errorMsg && (
        <Alert severity="error" sx={{ mb: 3, borderRadius: 3 }}>
          {errorMsg}
        </Alert>
      )}

      <Grid container spacing={4}>
        {/* Settings Navigation Tabs Sidebar */}
        <Grid item xs={12} md={3}>
          <Paper sx={{ borderRadius: 4, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', bgcolor: 'background.paper', overflow: 'hidden' }}>
            <Tabs
              orientation="vertical"
              value={tabIndex}
              onChange={handleTabChange}
              sx={{
                '& .MuiTab-root': {
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  textTransform: 'none',
                  fontWeight: 600,
                  fontSize: '15px',
                  py: 2,
                  px: 3,
                  minHeight: 56,
                  color: 'text.secondary',
                  '&.Mui-selected': {
                    bgcolor: 'action.selected',
                    color: 'primary.main',
                    fontWeight: 700,
                  },
                },
              }}
            >
              <Tab icon={<PersonIcon sx={{ mr: 1.5 }} />} label="Account Profile" />
              <Tab icon={<NotificationIcon sx={{ mr: 1.5 }} />} label="Notifications" />
              <Tab icon={<ThemeIcon sx={{ mr: 1.5 }} />} label="Appearance & Theme" />
              <Tab icon={<SecurityIcon sx={{ mr: 1.5 }} />} label="Security & Password" />
            </Tabs>
          </Paper>
        </Grid>

        {/* Main Settings Panel */}
        <Grid item xs={12} md={9}>
          {/* TAB 0: ACCOUNT PROFILE */}
          {tabIndex === 0 && (
            <Card sx={{ borderRadius: 4, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 3 }}>
                Personal Profile Details
              </Typography>
              <form onSubmit={handleSaveProfile}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, mb: 4, pb: 3, borderBottom: '1px solid', borderColor: 'divider', flexWrap: 'wrap' }}>
                  <Avatar
                    src={avatar || undefined}
                    imgProps={{
                      onLoad: () => {
                        setErrorMsg('');
                      },
                      onError: () => {
                        if (avatar && !avatar.startsWith('data:')) {
                          setErrorMsg('The image URL could not be loaded directly. Please check the URL or use "Upload Photo" to select an image from your device.');
                        }
                      },
                    }}
                    sx={{
                      width: 84,
                      height: 84,
                      bgcolor: avatarColor,
                      fontSize: '28px',
                      fontWeight: 800,
                      boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
                      border: '3px solid #ffffff',
                    }}
                  >
                    {!avatar && userInitials}
                  </Avatar>

                  <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
                      {name}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1.5 }}>
                      {user?.role?.toUpperCase()} • {department} Department
                    </Typography>

                    {/* Action Buttons: Upload Photo & Remove Photo */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mb: 2 }}>
                      <Button
                        variant="outlined"
                        component="label"
                        size="small"
                        startIcon={<UploadIcon />}
                        sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2 }}
                      >
                        Upload Photo
                        <input type="file" accept="image/*" hidden onChange={handleImageUpload} />
                      </Button>

                      {avatar && (
                        <Button
                          variant="outlined"
                          color="error"
                          size="small"
                          startIcon={<DeleteIcon />}
                          onClick={handleRemoveImage}
                          sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2 }}
                        >
                          Remove Photo
                        </Button>
                      )}
                    </Box>

                    {/* Fallback Color Swatches */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, mr: 0.5 }}>
                        Badge Color:
                      </Typography>
                      {['#1976d2', '#00c853', '#7c4dff', '#ff9800', '#ef5350', '#00bcd4', '#ec407a'].map((c) => (
                        <Box
                          key={c}
                          onClick={() => setAvatarColor(c)}
                          sx={{
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            bgcolor: c,
                            cursor: 'pointer',
                            border: avatarColor === c ? '2px solid #0f172a' : '2px solid transparent',
                            transition: 'transform 0.15s ease',
                            '&:hover': { transform: 'scale(1.15)' },
                          }}
                        />
                      ))}
                    </Box>
                  </Box>
                </Box>

                <Grid container spacing={3} sx={{ mb: 3 }}>
                  <Grid item xs={12}>
                    <TextField
                      label="Profile Image URL (Optional)"
                      placeholder="https://example.com/photo.jpg or data:image/..."
                      fullWidth
                      value={avatar}
                      onChange={(e) => {
                        let url = e.target.value.trim();
                        setErrorMsg('');
                        // If user pasted a Pinterest pin page URL instead of direct image URL, convert/clean it automatically
                        if (url.includes('pinterest.com/pin/') && !url.match(/\.(jpeg|jpg|gif|png|webp)/i)) {
                          const pinIdMatch = url.match(/pin\/(\d+)/);
                          if (pinIdMatch) {
                            url = `https://i.pinimg.com/736x/${pinIdMatch[1].slice(0, 2)}/${pinIdMatch[1].slice(2, 4)}/${pinIdMatch[1].slice(4, 6)}/${pinIdMatch[1]}.jpg`;
                          }
                        }
                        setAvatar(url);
                      }}
                      helperText="Paste a direct image link (ending in .jpg, .png) or click 'Upload Photo' above to upload from your phone/PC."
                      size="small"
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Full Name"
                      fullWidth
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Email Address"
                      type="email"
                      fullWidth
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Phone Number"
                      fullWidth
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Department"
                      fullWidth
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                    />
                  </Grid>
                </Grid>

                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    type="submit"
                    variant="contained"
                    startIcon={<SaveIcon />}
                    sx={{ textTransform: 'none', fontWeight: 700, px: 3, py: 1.2, bgcolor: '#1a2035', borderRadius: 2.5 }}
                  >
                    Save Profile Changes
                  </Button>
                </Box>
              </form>
            </Card>
          )}

          {/* TAB 1: NOTIFICATIONS */}
          {tabIndex === 1 && (
            <Card sx={{ borderRadius: 4, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 3 }}>
                Notification & Alert Preferences
              </Typography>
              <form onSubmit={handleSaveNotifications}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, mb: 4 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={emailAlerts}
                        onChange={(e) => setEmailAlerts(e.target.checked)}
                        color="primary"
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          Email Notifications
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748b' }}>
                          Receive instant email notifications when leave requests are approved or rejected.
                        </Typography>
                      </Box>
                    }
                  />
                  <Divider />

                  <FormControlLabel
                    control={
                      <Switch
                        checked={desktopPush}
                        onChange={(e) => setDesktopPush(e.target.checked)}
                        color="primary"
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          Desktop Notifications
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748b' }}>
                          Show browser push alerts for upcoming team leaves and balance updates.
                        </Typography>
                      </Box>
                    }
                  />
                  <Divider />

                  <FormControlLabel
                    control={
                      <Switch
                        checked={approvalReminders}
                        onChange={(e) => setApprovalReminders(e.target.checked)}
                        color="primary"
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          Manager Approval Reminders
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748b' }}>
                          Send daily pending approval queue reminders to managers.
                        </Typography>
                      </Box>
                    }
                  />
                  <Divider />

                  <FormControlLabel
                    control={
                      <Switch
                        checked={weeklyDigest}
                        onChange={(e) => setWeeklyDigest(e.target.checked)}
                        color="primary"
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          Weekly Summary Digest
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748b' }}>
                          Receive a Monday morning email report summarizing team leave schedules.
                        </Typography>
                      </Box>
                    }
                  />
                </Box>

                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    type="submit"
                    variant="contained"
                    startIcon={<SaveIcon />}
                    sx={{ textTransform: 'none', fontWeight: 700, px: 3, py: 1.2, bgcolor: '#1a2035', borderRadius: 2.5 }}
                  >
                    Save Preferences
                  </Button>
                </Box>
              </form>
            </Card>
          )}

          {/* TAB 2: APPEARANCE & THEME */}
          {tabIndex === 2 && (
            <Card sx={{ borderRadius: 4, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 3 }}>
                Interface Customization
              </Typography>
              <Grid container spacing={3} sx={{ mb: 4 }}>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Theme Style"
                    fullWidth
                    value={themeMode}
                    onChange={(e) => {
                      const val = e.target.value;
                      setThemeMode(val);
                      setMode(val);
                    }}
                  >
                    <MenuItem value="light">Default Clean Light Mode</MenuItem>
                    <MenuItem value="dark">Sleek Dark Mode (Beta)</MenuItem>
                    <MenuItem value="system">Follow Operating System Theme</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={compactMode}
                        onChange={(e) => setCompactMode(e.target.checked)}
                        color="primary"
                      />
                    }
                    label={
                      <Box sx={{ ml: 1 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          Compact Data Grid Mode
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748b' }}>
                          Reduce padding in tables for higher information density.
                        </Typography>
                      </Box>
                    }
                  />
                </Grid>
              </Grid>

              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  onClick={() => {
                    setMode(themeMode);
                    setSuccessMsg('Appearance preferences updated!');
                    setTimeout(() => setSuccessMsg(''), 4000);
                  }}
                  variant="contained"
                  startIcon={<SaveIcon />}
                  sx={{ textTransform: 'none', fontWeight: 700, px: 3, py: 1.2, bgcolor: '#1a2035', borderRadius: 2.5 }}
                >
                  Apply Theme Settings
                </Button>
              </Box>
            </Card>
          )}

          {/* TAB 3: SECURITY & PASSWORD */}
          {tabIndex === 3 && (
            <Card sx={{ borderRadius: 4, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', p: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 800, color: '#0f172a', mb: 3 }}>
                Security & Authentication
              </Typography>
              <form onSubmit={handleSaveSecurity}>
                <Grid container spacing={3} sx={{ mb: 4 }}>
                  <Grid item xs={12}>
                    <TextField
                      label="Current Password"
                      type={showPassword ? 'text' : 'password'}
                      fullWidth
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      InputProps={{
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton onClick={() => setShowPassword(!showPassword)}>
                              {showPassword ? <VisibilityOff /> : <Visibility />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="New Password"
                      type="password"
                      fullWidth
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      label="Confirm New Password"
                      type="password"
                      fullWidth
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </Grid>
                </Grid>

                <Divider sx={{ my: 3 }} />

                <Box sx={{ mb: 4 }}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={twoFactor}
                        onChange={(e) => setTwoFactor(e.target.checked)}
                        color="primary"
                      />
                    }
                    label={
                      <Box sx={{ ml: 1 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          Two-Factor Authentication (2FA)
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748b' }}>
                          Require an authenticator app OTP code during employee login.
                        </Typography>
                      </Box>
                    }
                  />
                </Box>

                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    type="submit"
                    variant="contained"
                    startIcon={<SaveIcon />}
                    sx={{ textTransform: 'none', fontWeight: 700, px: 3, py: 1.2, bgcolor: '#1a2035', borderRadius: 2.5 }}
                  >
                    Update Password & Security
                  </Button>
                </Box>
              </form>
            </Card>
          )}
        </Grid>
      </Grid>
    </Box>
  );
};

export default Settings;
