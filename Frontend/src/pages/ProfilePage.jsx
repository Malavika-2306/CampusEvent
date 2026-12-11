import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, User, Users } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { StatusBadge } from '../components/StatusBadge';

export function ProfilePage() {
  const { user, memberships, updateProfile, refreshUser } = useAuth();
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const form = draft ?? {
    name: user?.name || '',
    studentId: user?.studentId || '',
    department: user?.department || '',
  };

  const updateField = (field, value) => {
    setDraft({ ...form, [field]: value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await updateProfile(form);
      setDraft(null);
      setNotice('Profile updated successfully.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container page">
      <div className="row-gap" style={{ marginBottom: 6 }}>
        <User size={22} color="var(--primary)" />
        <h1 style={{ margin: 0 }}>My Profile</h1>
      </div>
      <p className="muted" style={{ margin: '0 0 22px' }}>
        Manage your campus account details.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Account Details</h2>
            <StatusBadge status={user?.role} />
          </div>

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="prof-email">Campus Email</label>
              <input id="prof-email" className="input" value={user?.email || ''} disabled />
            </div>

            <div className="field">
              <label htmlFor="prof-name">Full Name</label>
              <input
                id="prof-name"
                className="input"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                required
                minLength={2}
              />
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              {user?.role === 'STUDENT' && (
                <div className="field">
                  <label htmlFor="prof-id">Student ID</label>
                  <input
                    id="prof-id"
                    className="input"
                    value={form.studentId}
                    onChange={(e) => updateField('studentId', e.target.value)}
                    placeholder="STU-1024"
                  />
                </div>
              )}
              <div className="field">
                <label htmlFor="prof-dept">Department</label>
                <input
                  id="prof-dept"
                  className="input"
                  value={form.department}
                  onChange={(e) => updateField('department', e.target.value)}
                  placeholder="Computer Science"
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        {user?.role === 'ADMIN' ? (
          <div className="card">
            <h2 className="row-gap" style={{ margin: '0 0 10px', fontSize: '1.15rem' }}>
              <ShieldCheck size={18} color="var(--primary)" /> Administrator Account
            </h2>
            <p className="muted" style={{ margin: '0 0 14px', fontSize: '0.9rem' }}>
              Admin accounts review pending club and event proposals, manage campus venues, and
              assign Student or Organizer roles.
            </p>
            <Link to="/admin" className="btn btn-primary btn-sm">
              Open Admin Console
            </Link>
          </div>
        ) : (
          <div className="card">
            <h2 className="row-gap" style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
              <Users size={18} color="var(--primary)" />{' '}
              {user?.role === 'ORGANIZER' ? 'Managed Clubs' : 'My Club Memberships'} (
              {memberships.length})
            </h2>
            {memberships.length === 0 ? (
              <div>
                <p className="muted" style={{ margin: '0 0 12px' }}>
                  {user?.role === 'ORGANIZER'
                    ? 'You do not manage any clubs yet.'
                    : "You haven't joined any campus clubs yet."}
                </p>
                <Link
                  to={user?.role === 'ORGANIZER' ? '/organizer' : '/clubs'}
                  className="btn btn-secondary btn-sm"
                >
                  {user?.role === 'ORGANIZER' ? 'Open Organizer Portal' : 'Explore Clubs'}
                </Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {memberships.map((m) => (
                  <Link
                    key={m.id}
                    to={`/clubs/${m.club.id}`}
                    className="row-between"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      background: 'var(--surface-muted)',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '0.92rem' }}>{m.club.name}</strong>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {m.club.category}
                      </div>
                    </div>
                    <span className="badge badge-blue">{m.role}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
