import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Check, ShieldCheck, Users, X } from 'lucide-react';
import { api } from '../lib/api';
import { formatTimeRange } from '../lib/format';
import { StatusBadge } from '../components/StatusBadge';

export function AdminPage() {
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [notes, setNotes] = useState({});
  const [venueForm, setVenueForm] = useState({ name: '', building: '', capacity: 60 });

  const loadOverview = async () => {
    setLoading(true);
    try {
      const [overviewData, usersData] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/users'),
      ]);
      setOverview(overviewData);
      setUsers(usersData.users || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const reviewEvent = async (id, status) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/admin/events/${id}/status`, {
        status,
        reviewNote: notes[id] || '',
      });
      setNotice(`Event marked as ${status}.`);
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const reviewClub = async (id, status) => {
    setError('');
    setNotice('');
    try {
      await api.patch(`/admin/clubs/${id}/status`, {
        status,
        reviewNote: notes[id] || '',
      });
      setNotice(`Club marked as ${status}.`);
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const updateUserRole = async (userId, role) => {
    setError('');
    setNotice('');
    try {
      const data = await api.patch(`/admin/users/${userId}/role`, { role });
      setNotice(`Updated ${data.user.name} to ${data.user.role}.`);
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddVenue = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/venues', {
        ...venueForm,
        capacity: Number(venueForm.capacity),
      });
      setNotice(`Added venue "${venueForm.name}".`);
      setVenueForm({ name: '', building: '', capacity: 60 });
      await loadOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="container page">
        <div className="card muted">Loading admin console...</div>
      </div>
    );
  }

  return (
    <div className="container page">
      <div className="row-gap" style={{ marginBottom: 6 }}>
        <ShieldCheck size={24} color="var(--primary)" />
        <h1 style={{ margin: 0 }}>Campus Admin Console</h1>
      </div>
      <p className="muted" style={{ margin: '0 0 22px' }}>
        Review pending clubs and events (with venue schedule conflict checks), manage campus
        spaces, and assign Student or Organizer roles.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {overview?.stats && (
        <div className="stats-grid" style={{ marginBottom: 24 }}>
          <div className="card">
            <div className="muted" style={{ fontSize: '0.82rem' }}>Total Users</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800 }}>{overview.stats.users}</div>
          </div>
          <div className="card">
            <div className="muted" style={{ fontSize: '0.82rem' }}>Approved Clubs</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800 }}>{overview.stats.approvedClubs}</div>
          </div>
          <div className="card">
            <div className="muted" style={{ fontSize: '0.82rem' }}>Approved Events</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800 }}>{overview.stats.approvedEvents}</div>
          </div>
          <div className="card">
            <div className="muted" style={{ fontSize: '0.82rem' }}>Confirmed RSVPs</div>
            <div style={{ fontSize: '1.65rem', fontWeight: 800 }}>{overview.stats.activeRegistrations}</div>
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 22 }}>
        <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
          Pending Event Approvals ({overview?.pendingEvents?.length || 0})
        </h2>
        {!overview?.pendingEvents?.length ? (
          <p className="muted" style={{ margin: 0 }}>No events awaiting review.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {overview.pendingEvents.map((ev) => (
              <div
                key={ev.id}
                style={{ padding: 14, border: '1px solid var(--border)', borderRadius: 10 }}
              >
                <div className="row-between" style={{ marginBottom: 6 }}>
                  <div>
                    <strong>{ev.title}</strong> · <span className="muted">{ev.club?.name}</span>
                  </div>
                  <StatusBadge status={ev.status} />
                </div>
                <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.86rem' }}>
                  {formatTimeRange(ev.startTime, ev.endTime)} · {ev.venue?.name} (cap {ev.capacity}) · Submitted by {ev.createdBy?.name}
                </p>
                <p style={{ margin: '0 0 12px', fontSize: '0.9rem' }}>{ev.description}</p>
                <div className="row-gap">
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    value={notes[ev.id] || ''}
                    onChange={(e) => setNotes({ ...notes, [ev.id]: e.target.value })}
                    placeholder="Optional review note..."
                  />
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    onClick={() => reviewEvent(ev.id, 'APPROVED')}
                  >
                    <Check size={14} /> Approve
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => reviewEvent(ev.id, 'REJECTED')}
                  >
                    <X size={14} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 22 }}>
        <div className="card">
          <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
            Pending Club Proposals ({overview?.pendingClubs?.length || 0})
          </h2>
          {!overview?.pendingClubs?.length ? (
            <p className="muted" style={{ margin: 0 }}>No clubs awaiting review.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {overview.pendingClubs.map((club) => (
                <div
                  key={club.id}
                  style={{ padding: 14, border: '1px solid var(--border)', borderRadius: 10 }}
                >
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <strong>{club.name}</strong>
                    <span className="badge badge-blue">{club.category}</span>
                  </div>
                  <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.88rem' }}>
                    {club.description}
                  </p>
                  <div className="row-gap">
                    <input
                      className="input"
                      style={{ flex: 1 }}
                      value={notes[club.id] || ''}
                      onChange={(e) => setNotes({ ...notes, [club.id]: e.target.value })}
                      placeholder="Optional review note..."
                    />
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      onClick={() => reviewClub(club.id, 'APPROVED')}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => reviewClub(club.id, 'REJECTED')}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="row-gap" style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
            <Building2 size={18} color="var(--primary)" /> Campus Venues
          </h2>

          <form onSubmit={handleAddVenue} style={{ marginBottom: 16 }}>
            <div className="grid-2" style={{ gap: 10 }}>
              <div className="field">
                <label htmlFor="v-name">Venue Name</label>
                <input
                  id="v-name"
                  className="input"
                  value={venueForm.name}
                  onChange={(e) => setVenueForm({ ...venueForm, name: e.target.value })}
                  required
                  placeholder="Maker Studio 101"
                />
              </div>
              <div className="field">
                <label htmlFor="v-bldg">Building</label>
                <input
                  id="v-bldg"
                  className="input"
                  value={venueForm.building}
                  onChange={(e) => setVenueForm({ ...venueForm, building: e.target.value })}
                  required
                  placeholder="Design Center"
                />
              </div>
            </div>
            <div className="row-gap">
              <input
                type="number"
                min={1}
                className="input"
                style={{ width: 130 }}
                value={venueForm.capacity}
                onChange={(e) => setVenueForm({ ...venueForm, capacity: e.target.value })}
                required
              />
              <button type="submit" className="btn btn-primary btn-sm">
                Add Venue
              </button>
            </div>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {overview?.venues?.map((v) => (
              <div
                key={v.id}
                className="row-between"
                style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--surface-muted)' }}
              >
                <div>
                  <strong style={{ fontSize: '0.9rem' }}>{v.name}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>{v.building}</div>
                </div>
                <span className="badge badge-slate">Cap {v.capacity}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 22 }}>
        <div className="card">
          <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
            All Clubs ({overview?.allClubs?.length || 0})
          </h2>
          {!overview?.allClubs?.length ? (
            <p className="muted">No clubs found.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Club</th>
                    <th>Stats</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.allClubs.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link to={`/clubs/${c.id}`} style={{ fontWeight: 600 }}>
                          {c.name}
                        </Link>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>{c.category}</div>
                      </td>
                      <td style={{ fontSize: '0.84rem' }}>
                        {c._count?.memberships || 0} members · {c._count?.events || 0} events
                      </td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                      <td>
                        {c.status === 'APPROVED' ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => reviewClub(c.id, 'ARCHIVED')}
                          >
                            Archive
                          </button>
                        ) : c.status === 'ARCHIVED' ? (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            onClick={() => reviewClub(c.id, 'APPROVED')}
                          >
                            Restore
                          </button>
                        ) : (
                          <span className="muted" style={{ fontSize: '0.8rem' }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
            All Campus Events ({overview?.allEvents?.length || 0})
          </h2>
          {!overview?.allEvents?.length ? (
            <p className="muted">No events found.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Venue</th>
                    <th>RSVPs</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.allEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td>
                        <Link to={`/events/${ev.id}`} style={{ fontWeight: 600 }}>
                          {ev.title}
                        </Link>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>{ev.club?.name}</div>
                      </td>
                      <td style={{ fontSize: '0.84rem' }}>{ev.venue?.name}</td>
                      <td style={{ fontSize: '0.84rem' }}>
                        {ev.registeredCount} / {ev.capacity}
                      </td>
                      <td>
                        <StatusBadge status={ev.status} />
                      </td>
                      <td>
                        {ev.status === 'APPROVED' ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => reviewEvent(ev.id, 'CANCELLED')}
                          >
                            Cancel
                          </button>
                        ) : (
                          <span className="muted" style={{ fontSize: '0.8rem' }}>—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h2 className="row-gap" style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
          <Users size={18} color="var(--primary)" /> Users & Role Management ({users.length})
        </h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name & Email</th>
                <th>Student ID</th>
                <th>Role</th>
                <th>Assign Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{u.name}</div>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>{u.email}</div>
                  </td>
                  <td style={{ fontSize: '0.84rem' }}>{u.studentId || '—'}</td>
                  <td>
                    <StatusBadge status={u.role} />
                  </td>
                  <td>
                    {u.role === 'ADMIN' ? (
                      <span className="muted" style={{ fontSize: '0.8rem' }}>Protected</span>
                    ) : (
                      <div className="row-gap">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={u.role === 'STUDENT'}
                          onClick={() => updateUserRole(u.id, 'STUDENT')}
                        >
                          Make Student
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={u.role === 'ORGANIZER'}
                          onClick={() => updateUserRole(u.id, 'ORGANIZER')}
                        >
                          Make Organizer
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
