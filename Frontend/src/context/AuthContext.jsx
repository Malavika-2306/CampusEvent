import { useCallback, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../lib/api';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      setMemberships(data.memberships || []);
      await refreshNotifications();
    } catch {
      if (getStoredToken()) {
        setStoredToken(null);
      }
      setUser(null);
      setMemberships([]);
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (credentials) => {
    const data = await api.post('/auth/login', credentials);
    setStoredToken(data.token);
    setUser(data.user);
    await refreshUser();
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.post('/auth/register', payload);
    setStoredToken(data.token);
    setUser(data.user);
    await refreshUser();
    return data.user;
  };

  const updateProfile = async (payload) => {
    const data = await api.patch('/auth/me', payload);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setStoredToken(null);
      setUser(null);
      setMemberships([]);
      setNotifications([]);
      setUnreadCount(0);
    }
  };

  const markNotificationRead = async (id) => {
    await api.patch(`/notifications/${id}/read`);
    await refreshNotifications();
  };

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    await refreshNotifications();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        memberships,
        loading,
        notifications,
        unreadCount,
        login,
        register,
        updateProfile,
        logout,
        refreshUser,
        refreshNotifications,
        markNotificationRead,
        markAllRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
