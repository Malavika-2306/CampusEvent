import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Calendar, CheckCheck, LogOut, Sparkles } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { StatusBadge } from './StatusBadge';
import { formatDateTime } from '../lib/format';

export function Navbar() {
  const { user, logout, notifications, unreadCount, markNotificationRead, markAllRead } =
    useAuth();
  const [openBell, setOpenBell] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    setOpenBell(false);
    navigate('/');
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Sparkles size={18} />
          </span>
          <span>CampusActivities</span>
        </Link>

        <nav className="nav-links">
          <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Events
          </NavLink>
          <NavLink to="/clubs" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Clubs
          </NavLink>
          {user && user.role === 'STUDENT' && (
            <NavLink
              to="/my-activities"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              My Activities
            </NavLink>
          )}
          {user && user.role === 'ORGANIZER' && (
            <NavLink
              to="/organizer"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              Organizer
            </NavLink>
          )}
          {user && user.role === 'ADMIN' && (
            <NavLink
              to="/admin"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            >
              Admin
            </NavLink>
          )}
        </nav>

        <div className="nav-actions">
          {user ? (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setOpenBell((prev) => !prev)}
                aria-label="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && <span className="badge badge-blue">{unreadCount}</span>}
              </button>

              {openBell && (
                <div className="popover">
                  <div
                    className="row-between"
                    style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}
                  >
                    <strong style={{ fontSize: '0.92rem' }}>Notifications</strong>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={markAllRead}
                      >
                        <CheckCheck size={14} /> Mark all read
                      </button>
                    )}
                  </div>
                  <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                    {notifications.length === 0 ? (
                      <p className="muted" style={{ padding: 16, margin: 0, fontSize: '0.88rem' }}>
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={async () => {
                            if (!n.read) await markNotificationRead(n.id);
                            setOpenBell(false);
                            if (n.link) navigate(n.link);
                          }}
                          style={{
                            padding: '11px 14px',
                            borderBottom: '1px solid var(--border)',
                            cursor: 'pointer',
                            background: n.read ? '#fff' : 'var(--primary-soft)',
                          }}
                        >
                          <div className="row-between" style={{ marginBottom: 3 }}>
                            <strong style={{ fontSize: '0.85rem' }}>{n.title}</strong>
                            {!n.read && <span className="badge badge-blue">New</span>}
                          </div>
                          <p style={{ margin: '0 0 4px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                            {n.message}
                          </p>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {formatDateTime(n.createdAt)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              <Link
                to="/profile"
                className="row-gap"
                style={{ fontSize: '0.86rem', padding: '4px 8px', borderRadius: 8 }}
                title="View profile & club memberships"
              >
                <span style={{ fontWeight: 600 }}>{user.name.split(' ')[0]}</span>
                <StatusBadge status={user.role} />
              </Link>

              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                <LogOut size={15} />
                <span className="hide-mobile">Sign out</span>
              </button>
            </>
          ) : (
            <Link to="/auth" className="btn btn-primary btn-sm">
              <Calendar size={15} /> Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
