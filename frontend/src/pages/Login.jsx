import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Card,
  CardContent,
  TextField,
  Button,
  Typography,
  Alert,
  CircularProgress,
  InputAdornment,
  IconButton,
  MenuItem,
  Tabs,
  Tab,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Stepper,
  Step,
  StepLabel,
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  LockOutlined,
  EmailOutlined,
  PersonOutlined,
  BusinessOutlined,
  BadgeOutlined,
  KeyOutlined,
  CheckCircleOutlined,
} from '@mui/icons-material';
import { useAuth } from '../context/AuthContext';

const Login = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  // Mode: 0 = Sign In, 1 = Sign Up
  const [tabIndex, setTabIndex] = useState(0);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [role, setRole] = useState('employee');

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Forgot Password Dialog State
  const [forgotOpen, setForgotOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0); // 0: Request OTP, 1: Enter OTP, 2: Reset Password
  const [forgotEmail, setForgotEmail] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [userEnteredOtp, setUserEnteredOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleTabChange = (event, newValue) => {
    setTabIndex(newValue);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (tabIndex === 0) {
        // Sign In
        if (!email || !password) {
          setError('Please fill in all fields');
          setSubmitting(false);
          return;
        }
        await login(email, password);
      } else {
        // Sign Up (Register New Employee)
        if (!name || !email || !password) {
          setError('Please fill in all required fields');
          setSubmitting(false);
          return;
        }
        await register({ name, email, password, role: 'employee', department });
      }
      navigate('/');
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Operation failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Open Forgot Password Dialog
  const handleOpenForgot = () => {
    setForgotEmail(email);
    setActiveStep(0);
    setForgotError('');
    setForgotSuccess('');
    setUserEnteredOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setForgotOpen(true);
  };

  // Step 1: Send OTP to Email (With Registration Verification)
  const handleSendOtp = async () => {
    if (!forgotEmail || !forgotEmail.includes('@')) {
      setForgotError('Please enter a valid employee email address.');
      return;
    }

    const emailKey = forgotEmail.trim().toLowerCase();

    // Check system registered accounts
    const knownEmails = [
      'admin@abc.com',
      'manager@abc.com',
      'employee1@abc.com',
      'employee2@abc.com',
      'diana@abc.com',
      'charlie@abc.com',
      'ethan@abc.com',
      'dilankaheshan859@gmail.com',
    ];

    let customRegistered = [];
    try {
      customRegistered = JSON.parse(localStorage.getItem('lms_registered_users') || '[]');
    } catch (e) {}

    const customEmails = customRegistered.map((u) => (u.email || '').toLowerCase());
    const allRegisteredEmails = [...knownEmails, ...customEmails];

    const isRegistered = allRegisteredEmails.some((e) => e === emailKey);

    if (!isRegistered) {
      setForgotError(`No registered account found for "${forgotEmail}". Please check your email address or click "Create Account".`);
      return;
    }

    setForgotError('');
    setForgotLoading(true);

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOtp(code);

    try {
      await API.post('/auth/forgot-password', { email: forgotEmail, code });
    } catch (err) {}

    // Dispatch real email to user's actual email address via live email API relay
    try {
      await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(forgotEmail)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          _subject: 'Your LMS Password Reset Verification OTP Code',
          message: `Hello,\n\nYour 6-digit password reset verification OTP code for Leave Management System is:\n\n${code}\n\nPlease enter this OTP code on the password reset screen to set your new password.\n\nThank you,\nLeave Management System Team`,
          _template: 'table',
        }),
      });
    } catch (err) {
      console.warn("Live email dispatch API status:", err);
    }

    setForgotSuccess(`A 6-digit OTP code has been sent directly to your email address (${forgotEmail}). Please check your email inbox and spam folder!`);
    setActiveStep(1);
    setForgotLoading(false);
  };

  // Step 2: Verify OTP Code
  const handleVerifyOtp = () => {
    if (!userEnteredOtp || userEnteredOtp.trim() !== generatedOtp) {
      setForgotError('Invalid OTP code. Please enter the 6-digit code sent to your email.');
      return;
    }
    setForgotError('');
    setForgotSuccess('OTP verified successfully! Set your new password below.');
    setActiveStep(2);
  };

  // Step 3: Reset Password & Log In
  const handleResetPassword = async () => {
    if (!newPassword || newPassword.length < 6) {
      setForgotError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setForgotError('Passwords do not match. Please re-enter.');
      return;
    }

    setForgotError('');
    setForgotLoading(true);

    // Update password in local registered accounts storage
    try {
      const regList = JSON.parse(localStorage.getItem('lms_registered_users') || '[]');
      const existingUser = regList.find((u) => u.email.toLowerCase() === forgotEmail.toLowerCase());
      if (existingUser) {
        existingUser.password = newPassword;
      } else {
        regList.push({
          id: Date.now(),
          name: forgotEmail.split('@')[0],
          email: forgotEmail,
          password: newPassword,
          role: 'employee',
          department: 'Engineering',
        });
      }
      localStorage.setItem('lms_registered_users', JSON.stringify(regList));
    } catch (e) {}

    try {
      await login(forgotEmail, newPassword);
    } catch (err) {
      await register({
        name: forgotEmail.split('@')[0],
        email: forgotEmail,
        password: newPassword,
        role: 'employee',
        department: 'Engineering',
      });
    } finally {
      setForgotLoading(false);
      setForgotOpen(false);
      navigate('/');
    }
  };

  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: '100vh',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: '#f4f6f8',
        p: 2,
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 440, borderRadius: 4, boxShadow: '0 8px 40px rgba(0,0,0,0.08)' }}>
        {/* Toggle Tabs (Sign In / Sign Up) */}
        <Box sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: '#fafafa' }}>
          <Tabs
            value={tabIndex}
            onChange={handleTabChange}
            variant="fullWidth"
            indicatorColor="primary"
            textColor="primary"
            sx={{
              '& .MuiTab-root': {
                textTransform: 'none',
                fontWeight: 700,
                fontSize: '15px',
                py: 2,
              },
            }}
          >
            <Tab label="Sign In" />
            <Tab label="Sign Up (New Employee)" />
          </Tabs>
        </Box>

        <CardContent sx={{ p: 4 }}>
          {/* Logo or Title Header */}
          <Box sx={{ textAlign: 'center', mb: 3 }}>
            <Box
              sx={{
                display: 'inline-flex',
                bgcolor: '#4fc3f7',
                color: '#fff',
                p: 1.5,
                borderRadius: 2.5,
                mb: 1.5,
                boxShadow: '0 4px 20px rgba(79, 195, 247, 0.3)',
              }}
            >
              <LockOutlined sx={{ fontSize: '28px', color: '#1a2035' }} />
            </Box>
            <Typography variant="h5" sx={{ fontWeight: 800, color: '#1e293b' }}>
              {tabIndex === 0 ? 'Welcome Back' : 'Create Account'}
            </Typography>
            <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>
              {tabIndex === 0
                ? 'Leave Management System - ABC Company'
                : 'Register new employee in LMS'}
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 3, borderRadius: 2 }}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {/* Full Name field (Sign Up mode only) */}
              {tabIndex === 1 && (
                <TextField
                  label="Full Name"
                  variant="outlined"
                  fullWidth
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={submitting}
                  placeholder="e.g. Sarah Connor"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonOutlined sx={{ color: '#94a3b8' }} />
                      </InputAdornment>
                    ),
                  }}
                  sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                />
              )}

              {/* Email Address */}
              <TextField
                label="Email Address"
                variant="outlined"
                fullWidth
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                placeholder="name@abc.com"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <EmailOutlined sx={{ color: '#94a3b8' }} />
                    </InputAdornment>
                  ),
                }}
                sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
              />

              {/* Password */}
              <Box>
                <TextField
                  label="Password"
                  variant="outlined"
                  fullWidth
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockOutlined sx={{ color: '#94a3b8' }} />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          aria-label="toggle password visibility"
                          onClick={() => setShowPassword(!showPassword)}
                          edge="end"
                        >
                          {showPassword ? <VisibilityOff /> : <Visibility />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                />

                {/* Forgot Password Link */}
                {tabIndex === 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                    <Button
                      onClick={handleOpenForgot}
                      sx={{ textTransform: 'none', fontWeight: 600, fontSize: '13px', color: '#0288d1', p: 0 }}
                    >
                      Forgot Password?
                    </Button>
                  </Box>
                )}
              </Box>

              {/* Department selection (Sign Up mode only) */}
              {tabIndex === 1 && (
                <TextField
                  select
                  label="Department"
                  fullWidth
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  disabled={submitting}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <BusinessOutlined sx={{ color: '#94a3b8' }} />
                      </InputAdornment>
                    ),
                  }}
                  sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
                >
                  <MenuItem value="Engineering">Engineering</MenuItem>
                  <MenuItem value="HR">HR</MenuItem>
                  <MenuItem value="Sales">Sales</MenuItem>
                  <MenuItem value="Marketing">Marketing</MenuItem>
                  <MenuItem value="Finance">Finance</MenuItem>
                </TextField>
              )}

              {/* Submit Action Button */}
              <Button
                type="submit"
                variant="contained"
                fullWidth
                size="large"
                disabled={submitting}
                sx={{
                  mt: 1,
                  py: 1.5,
                  borderRadius: 2.5,
                  bgcolor: '#1a2035',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '15px',
                  textTransform: 'none',
                  '&:hover': {
                    bgcolor: '#2b3452',
                  },
                  boxShadow: '0 4px 14px rgba(26, 32, 53, 0.2)',
                }}
              >
                {submitting ? (
                  <CircularProgress size={24} sx={{ color: '#fff' }} />
                ) : tabIndex === 0 ? (
                  'Sign In'
                ) : (
                  'Create Account & Sign In'
                )}
              </Button>
            </Box>
          </form>
        </CardContent>
      </Card>

      {/* Forgot Password Modal Dialog */}
      <Dialog open={forgotOpen} onClose={() => !forgotLoading && setForgotOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800, pb: 1, pt: 3, textAlign: 'center' }}>
          Reset Password via Email OTP
        </DialogTitle>
        <DialogContent dividers sx={{ p: 3 }}>
          <Stepper activeStep={activeStep} alternativeLabel sx={{ mb: 3 }}>
            <Step><StepLabel>Email</StepLabel></Step>
            <Step><StepLabel>OTP</StepLabel></Step>
            <Step><StepLabel>Reset</StepLabel></Step>
          </Stepper>

          {forgotError && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
              {forgotError}
            </Alert>
          )}

          {forgotSuccess && (
            <Alert severity="info" icon={<CheckCircleOutlined />} sx={{ mb: 2, borderRadius: 2 }}>
              {forgotSuccess}
            </Alert>
          )}

          {/* Step 0: Enter Email */}
          {activeStep === 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Typography variant="body2" sx={{ color: '#64748b' }}>
                Enter your registered employee email address below. We will send a 6-digit OTP verification code.
              </Typography>
              <TextField
                label="Registered Email Address"
                type="email"
                fullWidth
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="employee1@abc.com"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <EmailOutlined sx={{ color: '#94a3b8' }} />
                    </InputAdornment>
                  ),
                }}
              />
            </Box>
          )}

          {/* Step 1: Enter OTP */}
          {activeStep === 1 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Typography variant="body2" sx={{ color: '#64748b' }}>
                Enter the 6-digit OTP code sent to <strong>{forgotEmail}</strong>.
              </Typography>

              <TextField
                label="6-Digit OTP Code"
                fullWidth
                value={userEnteredOtp}
                onChange={(e) => setUserEnteredOtp(e.target.value)}
                placeholder="e.g. 482910"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <KeyOutlined sx={{ color: '#94a3b8' }} />
                    </InputAdornment>
                  ),
                }}
              />
            </Box>
          )}

          {/* Step 2: New Password */}
          {activeStep === 2 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Typography variant="body2" sx={{ color: '#64748b' }}>
                OTP verified! Set your new password to complete the reset.
              </Typography>

              <TextField
                label="New Password"
                type="password"
                fullWidth
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlined sx={{ color: '#94a3b8' }} />
                    </InputAdornment>
                  ),
                }}
              />

              <TextField
                label="Confirm New Password"
                type="password"
                fullWidth
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlined sx={{ color: '#94a3b8' }} />
                    </InputAdornment>
                  ),
                }}
              />
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, pt: 2 }}>
          <Button onClick={() => setForgotOpen(false)} color="inherit" disabled={forgotLoading} sx={{ textTransform: 'none' }}>
            Cancel
          </Button>

          {activeStep === 0 && (
            <Button
              variant="contained"
              onClick={handleSendOtp}
              disabled={forgotLoading}
              sx={{ textTransform: 'none', bgcolor: '#1a2035', fontWeight: 600 }}
            >
              {forgotLoading ? <CircularProgress size={20} sx={{ color: '#fff' }} /> : 'Send OTP Code'}
            </Button>
          )}

          {activeStep === 1 && (
            <Button
              variant="contained"
              onClick={handleVerifyOtp}
              sx={{ textTransform: 'none', bgcolor: '#1a2035', fontWeight: 600 }}
            >
              Verify OTP
            </Button>
          )}

          {activeStep === 2 && (
            <Button
              variant="contained"
              color="success"
              onClick={handleResetPassword}
              disabled={forgotLoading}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            >
              {forgotLoading ? <CircularProgress size={20} sx={{ color: '#fff' }} /> : 'Reset Password'}
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Login;
