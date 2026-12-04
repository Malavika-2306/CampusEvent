import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, MapPin, Ticket } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime, formatTimeRange } from '../lib/format';
import { StatusBadge } from '../components/StatusBadge';

export function MyActivitiesPage() {
  const [registrations, setRegistrations] = useState([]);
  const [tab, setTab] = useState('upcoming');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadRegistrations = async () => {
    setLoading(true);
    try {
      const data = await api.get('/me/registrations');
      setRegistrations(data.registrations || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRegistrations();
  }, []);

  const cancelRegistration = async (eventId) => {
    setBusyId(eventId);
    try {
      await api.del(`/events/${eventId}/register`);
      await loadRegistrations();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const now = new Date();
  const filtered = registrations.filter((reg) => {
    const ended = new Date(reg.event.endTime) < now;
    if (tab === 'waitlisted') return reg.status === 'WAITLISTED' && !ended;
    if (tab === 'past') return ended;
    return reg.status === 'REGISTERED' && !ended;
  });

  return (
    <div className="container page">
      <div className="row-between" style={{ marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: '0 0 4px' }}>My Activities</h1>
          <p className="muted" style={{ margin: 0 }}>
            Your registered events, waitlist positions, and entry check-in passes.
          </p>
        </div>

        <div className="chips">
          {[
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'waitlisted', label: 'Waitlisted' },
            { id: 'past', label: 'Past' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`chip ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card muted">Loading your schedule...</div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <p className="muted" style={{ margin: '0 0 12px' }}>
            No {tab} activities found.
          </p>
          <Link to="/" className="btn btn-primary btn-sm">
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="grid-2">
          {filtered.map((reg) => (
            <div key={reg.id} className="card">
              <div className="row-between" style={{ marginBottom: 10 }}>
                <StatusBadge status={reg.status} />
                <span className="badge badge-slate row-gap">
                  <Ticket size={13} /> {reg.checkInCode}
                </span>
              </div>

              <Link to={`/events/${reg.event.id}`}>
                <h3 style={{ margin: '0 0 6px' }}>{reg.event.title}</h3>
              </Link>
              <p className="muted" style={{ margin: '0 0 12px', fontSize: '0.86rem' }}>
                {reg.event.club?.name}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.86rem', marginBottom: 14 }}>
                <div className="row-gap muted">
                  <Calendar size={15} />
                  <span>{formatTimeRange(reg.event.startTime, reg.event.endTime)}</span>
                </div>
                {reg.event.venue && (
                  <div className="row-gap muted">
                    <MapPin size={15} />
                    <span>
                      {reg.event.venue.name} · {reg.event.venue.building}
                    </span>
                  </div>
                )}
                {reg.checkedInAt && (
                  <div className="row-gap" style={{ color: 'var(--success)' }}>
                    <CheckCircle2 size={15} />
                    <span>Checked in {formatDateTime(reg.checkedInAt)}</span>
                  </div>
                )}
              </div>

              <div className="row-gap">
                <Link to={`/events/${reg.event.id}`} className="btn btn-secondary btn-sm">
                  View Pass
                </Link>
                {tab !== 'past' && !reg.checkedInAt && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={busyId === reg.event.id}
                    onClick={() => cancelRegistration(reg.event.id)}
                  >
                    {busyId === reg.event.id ? 'Cancelling...' : 'Cancel'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
