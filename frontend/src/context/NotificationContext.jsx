import React, { createContext, useState, useContext, useEffect } from 'react';

const NotificationContext = createContext(null);

const defaultNotifications = [
  {
    id: 1,
    user_id: 3, // Emily Davis
    user_email: 'employee1@abc.com',
    title: 'Leave Approved! 🎉',
    message: 'Your Casual Leave request (Aug 10 - Aug 11) was APPROVED by Manager Michael Chen.',
    type: 'success',
    timestamp: '2 hours ago',
    read: false,
  },
  {
    id: 2,
    user_id: 1, // Sarah Johnson (Admin)
    user_email: 'admin@abc.com',
    title: 'New Employee Registration 👤',
    message: 'A new employee (Sarah Connor - Engineering) has successfully registered.',
    type: 'info',
    timestamp: '3 hours ago',
    read: false,
  },
  {
    id: 3,
    user_id: 2, // Michael Chen (Manager)
    user_email: 'manager@abc.com',
    title: 'Pending Approval Queue ⏳',
    message: '2 team leave requests are currently awaiting your review and approval.',
    type: 'info',
    timestamp: '5 hours ago',
    read: false,
  },
];

export const NotificationProvider = ({ children }) => {
  const [notifications, setNotifications] = useState(() => {
    const saved = localStorage.getItem('lms_notifications');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      // Exclude hardcoded initial demo notifications with IDs 1, 2, 3
      return parsed.filter((n) => n.id !== 1 && n.id !== 2 && n.id !== 3);
    } catch (e) {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('lms_notifications', JSON.stringify(notifications));
  }, [notifications]);

  // Add a new notification (dispatched when Manager/Admin Approves or Rejects)
  const addNotification = ({ userId, userEmail, title, message, type = 'info' }) => {
    const newNotif = {
      id: Date.now(),
      user_id: userId,
      user_email: userEmail,
      title,
      message,
      type, // 'success', 'error', 'info'
      timestamp: 'Just now',
      read: false,
    };
    setNotifications((prev) => [newNotif, ...prev]);
  };

  // Mark all as read for current user
  const markAllAsRead = (userEmail) => {
    setNotifications((prev) =>
      prev.map((n) => (n.user_email === userEmail ? { ...n, read: true } : n))
    );
  };

  // Clear notification by ID
  const clearNotification = (id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        addNotification,
        markAllAsRead,
        clearNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);
