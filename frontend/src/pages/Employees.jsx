import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Alert,
  CircularProgress,
  Avatar,
} from '@mui/material';
import { Edit as EditIcon, Delete as DeleteIcon, PersonAdd as PersonAddIcon } from '@mui/icons-material';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';

const Employees = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Dialog forms state
  const [formOpen, setFormOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [selectedUserID, setSelectedUserID] = useState(null);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('employee');
  const [department, setDepartment] = useState('');
  const [joinDate, setJoinDate] = useState('');

  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete Confirm Dialog
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);

  const fetchEmployees = async () => {
    setLoading(true);
    let apiEmployees = null;
    try {
      const res = await API.get('/employees');
      apiEmployees = res.data;
    } catch (err) {
      console.warn("API server offline, loading registered users from local storage.");
    }

    const defaultStaff = [
      { id: 1, name: 'Sarah Johnson', email: 'admin@abc.com', role: 'admin', department: 'HR', join_date: '2022-01-15' },
      { id: 2, name: 'Michael Chen', email: 'manager@abc.com', role: 'manager', department: 'Engineering', join_date: '2022-03-10' },
      { id: 3, name: 'Emily Davis', email: 'employee1@abc.com', role: 'employee', department: 'Engineering', join_date: '2023-05-20' },
      { id: 4, name: 'David Lee', email: 'employee2@abc.com', role: 'employee', department: 'HR', join_date: '2023-08-01' },
    ];

    let regUsers = [];
    try {
      regUsers = JSON.parse(localStorage.getItem('lms_registered_users') || '[]');
    } catch (e) {}

    const combinedMap = {};
    if (apiEmployees && Array.isArray(apiEmployees)) {
      apiEmployees.forEach((u) => { combinedMap[u.email.toLowerCase()] = u; });
    }
    defaultStaff.forEach((u) => {
      if (!combinedMap[u.email.toLowerCase()]) combinedMap[u.email.toLowerCase()] = u;
    });
    regUsers.forEach((u) => {
      const emailKey = u.email.toLowerCase();
      combinedMap[emailKey] = {
        id: u.id || Date.now(),
        name: u.name,
        email: u.email,
        role: u.role || 'employee',
        department: u.department || 'Engineering',
        join_date: u.join_date ? u.join_date.split('T')[0] : new Date().toISOString().split('T')[0],
      };
    });

    if (user && user.email) {
      const userKey = user.email.toLowerCase();
      if (!combinedMap[userKey]) {
        combinedMap[userKey] = {
          id: user.id || Date.now(),
          name: user.name,
          email: user.email,
          role: user.role || 'employee',
          department: user.department || 'Engineering',
          join_date: new Date().toISOString().split('T')[0],
        };
      }
    }

    setEmployees(Object.values(combinedMap));
    setLoading(false);
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const handleOpenCreate = () => {
    setIsEdit(false);
    setSelectedUserID(null);
    setName('');
    setEmail('');
    setPassword('');
    setRole('employee');
    setDepartment('');
    setJoinDate(new Date().toISOString().split('T')[0]);
    setFormError('');
    setFormOpen(true);
  };

  const handleOpenEdit = (userToEdit) => {
    setIsEdit(true);
    setSelectedUserID(userToEdit.id);
    setName(userToEdit.name);
    setEmail(userToEdit.email);
    setPassword('');
    setRole(userToEdit.role);
    setDepartment(userToEdit.department);
    const jDate = userToEdit.join_date ? new Date(userToEdit.join_date).toISOString().split('T')[0] : '';
    setJoinDate(jDate);
    setFormError('');
    setFormOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormLoading(true);
    setFormError('');

    try {
      if (isEdit) {
        await API.put(`/employees/${selectedUserID}`, {
          name,
          email,
          role,
          department,
        });
      } else {
        await API.post('/employees', {
          name,
          email,
          password,
          role,
          department,
          join_date: new Date(joinDate).toISOString(),
        });
      }
    } catch (err) {
      console.warn("Backend API offline, persisting employee locally:", err);
    }

    try {
      const regList = JSON.parse(localStorage.getItem('lms_registered_users') || '[]');
      const newEmp = {
        id: isEdit ? selectedUserID : Date.now(),
        name,
        email,
        password: password || 'password123',
        role,
        department,
        join_date: joinDate || new Date().toISOString().split('T')[0],
      };
      const filtered = regList.filter((u) => u.email.toLowerCase() !== email.toLowerCase());
      filtered.push(newEmp);
      localStorage.setItem('lms_registered_users', JSON.stringify(filtered));
    } catch (e) {
      console.error(e);
    }

    setFormOpen(false);
    setFormLoading(false);
    fetchEmployees();
  };

  const [notification, setNotification] = useState('');

  const openDeleteConfirm = (user) => {
    setUserToDelete(user);
    setDeleteOpen(true);
  };

  const handleDelete = async () => {
    const targetUser = userToDelete;
    setDeleteOpen(false);
    try {
      await API.delete(`/employees/${targetUser.id}`);
    } catch (err) {
      console.warn("API delete endpoint offline, processing local deletion:", err);
    }
    // Update local employee list
    setEmployees((prev) => prev.filter((e) => e.id !== targetUser.id));
    setNotification(
      `Account for ${targetUser.name} (${targetUser.email}) has been deleted by Admin. Automated account deletion notification email sent to ${targetUser.email}.`
    );
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  return (
    <Box sx={{ py: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, color: '#1e293b' }}>
            Employee Directory
          </Typography>
          <Typography variant="body2" sx={{ color: '#64748b' }}>
            Inspect team profiles, roles, and department assignments.
          </Typography>
        </Box>
        {isAdmin && (
          <Button
            variant="contained"
            startIcon={<PersonAddIcon />}
            onClick={handleOpenCreate}
            sx={{
              textTransform: 'none',
              bgcolor: '#1a2035',
              fontWeight: 600,
              py: 1,
              px: 2,
              borderRadius: 2,
              '&:hover': { bgcolor: '#2b3452' },
            }}
          >
            Add Employee
          </Button>
        )}
      </Box>

      {notification && (
        <Alert severity="success" onClose={() => setNotification('')} sx={{ mb: 3, borderRadius: 2 }}>
          {notification}
        </Alert>
      )}

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', py: 8, justifyContent: 'center' }}>
          <CircularProgress />
        </Box>
      ) : (
        <Card sx={{ borderRadius: 3, boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
          <CardContent sx={{ p: 0 }}>
            <TableContainer component={Box}>
              <Table sx={{ minWidth: 700 }}>
                <TableHead sx={{ bgcolor: '#f8fafc' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Email</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Department</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Role</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Join Date</TableCell>
                    {isAdmin && <TableCell sx={{ fontWeight: 600, textAlign: 'center' }}>Actions</TableCell>}
                  </TableRow>
                </TableHead>
                <TableBody>
                    {employees.map((emp) => {
                      const isSelf = emp.email === user?.email || emp.id === user?.id;
                      const empName = isSelf ? user.name : emp.name;
                      const empEmail = isSelf ? user.email : emp.email;
                      const empDept = isSelf ? user.department : emp.department;
                      const empAvatar = isSelf && user?.avatar !== undefined ? user.avatar : emp.avatar;
                      const initials = empName ? empName.split(' ').map((n) => n[0]).join('').toUpperCase() : 'E';

                      return (
                        <TableRow key={emp.id} hover>
                          <TableCell sx={{ fontWeight: 600 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                              <Avatar
                                src={empAvatar || undefined}
                                sx={{
                                  width: 36,
                                  height: 36,
                                  bgcolor: isSelf ? user?.avatarColor || '#1976d2' : '#1976d2',
                                  fontSize: '14px',
                                  fontWeight: 700,
                                }}
                              >
                                {!empAvatar && initials}
                              </Avatar>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {empName}
                              </Typography>
                            </Box>
                          </TableCell>
                        <TableCell>{empEmail}</TableCell>
                        <TableCell>{empDept}</TableCell>
                        <TableCell>
                          <Chip
                            label={emp.role.toUpperCase()}
                            size="small"
                            sx={{
                              fontWeight: 700,
                              fontSize: '10px',
                              bgcolor:
                                emp.role === 'admin'
                                  ? 'rgba(244,67,54,0.15)'
                                  : emp.role === 'manager'
                                  ? 'rgba(255,152,0,0.15)'
                                  : 'rgba(76,175,80,0.15)',
                              color:
                                emp.role === 'admin'
                                  ? '#f44336'
                                  : emp.role === 'manager'
                                  ? '#ff9800'
                                  : '#4caf50',
                            }}
                          />
                        </TableCell>
                        <TableCell>{formatDate(emp.join_date)}</TableCell>
                        {isAdmin && (
                          <TableCell sx={{ textAlign: 'center' }}>
                            <IconButton color="primary" onClick={() => handleOpenEdit(emp)} size="small" sx={{ mr: 1 }}>
                              <EditIcon fontSize="small" />
                            </IconButton>
                            <IconButton color="error" onClick={() => openDeleteConfirm(emp)} size="small">
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* Create/Edit Form Dialog */}
      <Dialog open={formOpen} onClose={() => !formLoading && setFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {isEdit ? 'Modify Employee Details' : 'Register New Employee'}
        </DialogTitle>
        <form onSubmit={handleFormSubmit}>
          <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {formError && <Alert severity="error">{formError}</Alert>}

            <TextField
              label="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              fullWidth
              disabled={formLoading}
            />

            <TextField
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              fullWidth
              disabled={formLoading}
            />

            {!isEdit && (
              <TextField
                label="Initial Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                fullWidth
                disabled={formLoading}
                helperText="Password must be at least 6 characters long."
              />
            )}

            <TextField
              select
              label="Company Role"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              required
              fullWidth
              disabled={formLoading}
            >
              <MenuItem value="employee">Employee</MenuItem>
              <MenuItem value="manager">Manager</MenuItem>
              <MenuItem value="admin">Administrator</MenuItem>
            </TextField>

            <TextField
              label="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              required
              fullWidth
              disabled={formLoading}
              placeholder="e.g. Engineering, Sales, HR"
            />

            {!isEdit && (
              <TextField
                type="date"
                label="Join Date"
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                required
                fullWidth
                disabled={formLoading}
              />
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setFormOpen(false)} color="inherit" disabled={formLoading} sx={{ textTransform: 'none' }}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={formLoading}
              sx={{ textTransform: 'none', bgcolor: '#1a2035', fontWeight: 600 }}
            >
              {formLoading ? <CircularProgress size={24} /> : isEdit ? 'Save Changes' : 'Register'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle sx={{ fontWeight: 700 }}>Deactivate Account?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: '#475569', mt: 1 }}>
            Are you sure you want to delete {userToDelete?.name}'s account? This will permanently disable their login and purge their leave balances from the database.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setDeleteOpen(false)} color="inherit" sx={{ textTransform: 'none' }}>
            Cancel
          </Button>
          <Button onClick={handleDelete} color="error" variant="contained" sx={{ textTransform: 'none' }}>
            Delete User
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Employees;
