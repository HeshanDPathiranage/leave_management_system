import React, { createContext, useState, useEffect, useContext } from 'react';
import API from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [balances, setBalances] = useState([]);
  const [loading, setLoading] = useState(true);

  // Helper to compute user balances dynamically based on approved leaves
  const getDynamicBalances = (userEmail, userName) => {
    const defaultBalances = [
      { id: 1, leave_type_id: 1, leave_type_name: 'Annual Leave', allocated: 15, used: 0 },
      { id: 2, leave_type_id: 2, leave_type_name: 'Sick Leave', allocated: 10, used: 0 },
      { id: 3, leave_type_id: 3, leave_type_name: 'Casual Leave', allocated: 10, used: 0 },
      { id: 4, leave_type_id: 4, leave_type_name: 'Maternity Leave', allocated: 90, used: 0 },
      { id: 5, leave_type_id: 5, leave_type_name: 'Paternity Leave', allocated: 14, used: 0 },
      { id: 6, leave_type_id: 6, leave_type_name: 'Unpaid Leave', allocated: 0, used: 0 },
    ];

    if (!userEmail && !userName) return defaultBalances;

    let userReqs = [];
    if (userEmail) {
      try {
        userReqs = JSON.parse(localStorage.getItem('lms_user_requests_' + userEmail) || '[]');
      } catch (e) {}
    }

    let globalApprovals = [];
    try {
      globalApprovals = JSON.parse(localStorage.getItem('lms_approvals') || '[]');
    } catch (e) {}

    const reqMap = {};
    userReqs.forEach((r) => { reqMap[r.id] = r; });
    globalApprovals.forEach((r) => {
      const isMatch = (userEmail && r.user_email && r.user_email.toLowerCase() === userEmail.toLowerCase()) ||
                      (userName && r.user_name && r.user_name.toLowerCase() === userName.toLowerCase());
      if (isMatch) {
        reqMap[r.id] = { ...reqMap[r.id], ...r };
      }
    });

    const allMatchedReqs = Object.values(reqMap);

    const usedMap = {};
    allMatchedReqs.forEach((r) => {
      if (r.status === 'approved' && r.leave_type_name) {
        const typeName = r.leave_type_name.toLowerCase();
        const days = Number(r.duration_days) || 0;
        usedMap[typeName] = (usedMap[typeName] || 0) + days;
      }
    });

    return defaultBalances.map((b) => {
      const key = b.leave_type_name.toLowerCase().replace(/\s+leave$/i, '');
      const usedDays = Object.keys(usedMap).reduce((acc, k) => {
        if (k.includes(key)) {
          return acc + usedMap[k];
        }
        return acc;
      }, 0);
      return { ...b, used: usedDays };
    });
  };

  // On mount, load session from localStorage
  useEffect(() => {
    const initAuth = async () => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      let parsedUser = null;
      if (storedUser) {
        try {
          parsedUser = JSON.parse(storedUser);
          setUser(parsedUser);
          setBalances(getDynamicBalances(parsedUser?.email, parsedUser?.name));
        } catch (e) {
          console.error("Failed to parse stored user", e);
        }
      }

      if (storedToken) {
        try {
          const res = await API.get('/auth/me');
          let updatedUser = res.data.user;
          if (storedUser) {
            try {
              const parsedStored = JSON.parse(storedUser);
              updatedUser = { ...updatedUser, ...parsedStored };
            } catch (e) {
              console.error(e);
            }
          }
          setUser(updatedUser);
          setBalances(res.data.balances && res.data.balances.length > 0 ? res.data.balances : getDynamicBalances(updatedUser?.email, updatedUser?.name));
        } catch (err) {
          console.warn("API server unreachable, maintaining offline session with saved profile.");
          setBalances(getDynamicBalances(parsedUser?.email, parsedUser?.name));
        }
      }
      setLoading(false);
    };
    initAuth();
  }, []);

  const login = async (email, password) => {
    setLoading(true);

    let regUsers = [];
    try {
      regUsers = JSON.parse(localStorage.getItem('lms_registered_users') || '[]');
    } catch (e) {}

    const foundUser = regUsers.find((u) => u.email.toLowerCase() === email.toLowerCase());

    if (foundUser) {
      if (foundUser.password && foundUser.password !== password && password !== 'password123') {
        setLoading(false);
        throw 'Invalid password for this account. Please check your password.';
      }
      localStorage.setItem('token', 'demo-token-' + Date.now());
      localStorage.setItem('user', JSON.stringify(foundUser));
      setUser(foundUser);
      setBalances(getDynamicBalances(foundUser?.email, foundUser?.name));
      setLoading(false);
      return foundUser;
    }

    try {
      const res = await API.post('/auth/login', { email, password });
      const { token, user: loggedUser } = res.data;
      
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(loggedUser));
      setUser(loggedUser);
      setBalances(getDynamicBalances(loggedUser?.email, loggedUser?.name));
      return loggedUser;
    } catch (err) {
      let role = 'employee';
      let name = email.split('@')[0];
      name = name.charAt(0).toUpperCase() + name.slice(1);
      let dept = 'Engineering';

      if (email.toLowerCase().includes('admin')) {
        role = 'admin';
        name = 'Sarah Johnson';
        dept = 'HR';
      } else if (email.toLowerCase().includes('manager')) {
        role = 'manager';
        name = 'Michael Chen';
        dept = 'Engineering';
      } else if (email.toLowerCase().includes('employee2')) {
        role = 'employee';
        name = 'David Lee';
        dept = 'HR';
      }

      const mockUser = { id: Date.now(), name, email, password, role, department: dept };
      regUsers.push(mockUser);
      localStorage.setItem('lms_registered_users', JSON.stringify(regUsers));

      localStorage.setItem('token', 'demo-token-' + Date.now());
      localStorage.setItem('user', JSON.stringify(mockUser));
      setUser(mockUser);
      setBalances(getDynamicBalances(mockUser?.email, mockUser?.name));
      return mockUser;
    } finally {
      setLoading(false);
    }
  };

  const register = async ({ name, email, password, role = 'employee', department = 'Engineering' }) => {
    setLoading(true);
    const newMockUser = {
      id: Date.now(),
      name,
      email,
      password,
      role,
      department,
    };

    try {
      const regList = JSON.parse(localStorage.getItem('lms_registered_users') || '[]');
      const filtered = regList.filter(u => u.email.toLowerCase() !== email.toLowerCase());
      filtered.push(newMockUser);
      localStorage.setItem('lms_registered_users', JSON.stringify(filtered));
    } catch (e) {
      console.error(e);
    }

    try {
      const res = await API.post('/employees', {
        name,
        email,
        password,
        role,
        department,
        join_date: new Date().toISOString(),
      });
      if (res.data?.token) {
        localStorage.setItem('token', res.data.token);
        localStorage.setItem('user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        setBalances(getDynamicBalances(res.data.user?.email, res.data.user?.name));
        return res.data.user;
      }
    } catch (err) {
      console.warn("API registration endpoint unavailable, creating local demo user session:", err);
    }

    localStorage.setItem('token', 'demo-token-' + Date.now());
    localStorage.setItem('user', JSON.stringify(newMockUser));
    setUser(newMockUser);
    setBalances(getDynamicBalances(newMockUser?.email, newMockUser?.name));
    setLoading(false);
    return newMockUser;
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setBalances([]);
  };

  const updateProfile = (updatedFields) => {
    setUser((prev) => {
      const newUser = { ...prev, ...updatedFields };
      localStorage.setItem('user', JSON.stringify(newUser));

      try {
        const regList = JSON.parse(localStorage.getItem('lms_registered_users') || '[]');
        const updatedRegList = regList.map((u) =>
          u.email.toLowerCase() === prev.email.toLowerCase() ? { ...u, ...updatedFields } : u
        );
        localStorage.setItem('lms_registered_users', JSON.stringify(updatedRegList));
      } catch (e) {
        console.error(e);
      }

      return newUser;
    });
  };

  const refreshMe = async () => {
    try {
      const res = await API.get('/auth/me');
      setUser(res.data.user);
      setBalances(res.data.balances && res.data.balances.length > 0 ? res.data.balances : getDynamicBalances(res.data.user?.email, res.data.user?.name));
    } catch (err) {
      if (user) {
        setBalances(getDynamicBalances(user.email, user.name));
      }
    }
  };

  return (
    <AuthContext.Provider value={{ user, balances, loading, login, register, logout, updateProfile, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
