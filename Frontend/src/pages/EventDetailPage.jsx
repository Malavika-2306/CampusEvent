import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  MapPin,
  Megaphone,
  Ticket,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime, formatTimeRange } from '../lib/format';
import { downloadEventIcs } from '../lib/ics';
import { useAuth } from '../context/useAuth';
import { StatusBadge } from '../components/StatusBadge';

export function EventDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshNotifications } = useAuth();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadEvent = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get(`/events/${id}`);
      setEvent(data.event);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  const handleRegister = async () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const data = await api.post(`/events/${id}/register`);
      setNotice(data.message);
      await loadEvent();
      await refreshNotifications();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await api.del(`/events/${id}/register`);
      setNotice('Your registration has been cancelled.');
      await loadEvent();
      await refreshNotifications();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="container page">
        <div className="card muted">Loading event details...</div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="container page">
        <div className="alert alert-error">{error || 'Event not found'}</div>
        <Link to="/" className="btn btn-secondary">
          <ArrowLeft size={16} /> Back to Events
        </Link>
      </div>
    );
  }

  const myReg = event.myRegistration;
  const isActiveReg = myReg && myReg.status !== 'CANCELLED';
  const pct = Math.min(100, Math.round(((event.registeredCount || 0) / event.capacity) * 100));
  const hasEnded = new Date(event.endTime) < new Date();

  return (
    <div className="container page">
      <div style={{ marginBottom: 16 }}>
        <Link to="/" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} /> All Events
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          {event.bannerUrl && (
            <img
              src={event.bannerUrl}
              alt={event.title}
              style={{
                width: '100%',
                maxHeight: 240,
                objectFit: 'cover',
                borderRadius: 10,
                marginBottom: 16,
              }}
            />
          )}
          <div className="row-between" style={{ marginBottom: 12 }}>
            <div className="row-gap">
              <span className="badge badge-blue">{event.category}</span>
              <StatusBadge status={event.status} />
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => downloadEventIcs(event)}
            >
              <CalendarPlus size={15} /> Add to Calendar
            </button>
          </div>

          <h1 style={{ margin: '0 0 10px', fontSize: '1.75rem', lineHeight: 1.25 }}>
            {event.title}
          </h1>

          <p style={{ margin: '0 0 20px', color: 'var(--text-muted)', whiteSpace: 'pre-line' }}>
            {event.description}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.94rem' }}>
            <div className="row-gap">
              <Calendar size={17} color="var(--primary)" />
              <span>{formatTimeRange(event.startTime, event.endTime)}</span>
            </div>
            {event.venue && (
              <div className="row-gap">
                <MapPin size={17} color="var(--primary)" />
                <span>
                  {event.venue.name} ({event.venue.building}, room cap {event.venue.capacity})
                </span>
              </div>
            )}
            {event.club && (
              <div className="row-gap">
                <Users size={17} color="var(--primary)" />
                <span>
                  Hosted by{' '}
                  <Link
                    to={`/clubs/${event.club.id}`}
                    style={{ color: 'var(--primary)', fontWeight: 600 }}
                  >
                    {event.club.name}
                  </Link>
                </span>
              </div>
            )}
          </div>

          <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '22px 0' }} />

          <div>
            <h3 className="row-gap" style={{ margin: '0 0 12px', fontSize: '1.05rem' }}>
              <Megaphone size={18} color="var(--primary)" /> Event Announcements
            </h3>
            {!event.announcements || event.announcements.length === 0 ? (
              <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                No announcements posted for this event yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {event.announcements.map((a) => (
                  <div
                    key={a.id}
                    style={{
                      padding: 12,
                      borderRadius: 9,
                      background: 'var(--surface-muted)',
                    }}
                  >
                    <div className="row-between" style={{ marginBottom: 4 }}>
                      <strong>{a.title}</strong>
                      <span className="muted" style={{ fontSize: '0.78rem' }}>
                        {formatDateTime(a.createdAt)}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                      {a.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <h2 style={{ margin: '0 0 14px', fontSize: '1.2rem' }}>Registration & Attendance</h2>

          <div className="row-between" style={{ fontSize: '0.9rem', marginBottom: 6 }}>
            <span>Seats filled</span>
            <strong>
              {event.registeredCount} / {event.capacity}
            </strong>
          </div>
          <div className="progress-track" style={{ marginBottom: 8 }}>
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <p className="muted" style={{ margin: '0 0 18px', fontSize: '0.85rem' }}>
            {event.spotsRemaining > 0
              ? `${event.spotsRemaining} seats remaining`
              : `Event is full · ${event.waitlistedCount || 0} on waitlist`}
          </p>

          {user && user.role !== 'STUDENT' ? (
            <div className="muted" style={{ fontSize: '0.9rem' }}>
              Event registration and waitlist sign-up are restricted to Student accounts.
            </div>
          ) : isActiveReg ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="ticket-box">
                <div className="row-gap" style={{ justifyContent: 'center', marginBottom: 4 }}>
                  <Ticket size={18} color="var(--primary)" />
                  <StatusBadge status={myReg.status} />
                </div>
                <div className="ticket-code">{myReg.checkInCode}</div>
                <div className="muted" style={{ fontSize: '0.82rem' }}>
                  {myReg.checkedInAt ? (
                    <span className="row-gap" style={{ justifyContent: 'center', color: 'var(--success)' }}>
                      <CheckCircle2 size={15} /> Checked in at {formatDateTime(myReg.checkedInAt)}
                    </span>
                  ) : myReg.status === 'REGISTERED' ? (
                    'Show this check-in code to the organizer at entry'
                  ) : (
                    'You will be auto-promoted if a registered seat opens'
                  )}
                </div>
              </div>

              {!hasEnded && !myReg.checkedInAt && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={handleCancel}
                >
                  {busy ? 'Updating...' : 'Cancel Registration'}
                </button>
              )}
            </div>
          ) : event.status !== 'APPROVED' ? (
            <div className="alert alert-error" style={{ marginBottom: 0 }}>
              Registrations are only open for approved events (currently {event.status}).
            </div>
          ) : hasEnded ? (
            <div className="muted">This event has already ended.</div>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={busy}
              onClick={handleRegister}
            >
              {busy
                ? 'Submitting...'
                : !user
                  ? 'Sign in as Student to Register'
                  : event.spotsRemaining > 0
                    ? 'Register for Event'
                    : 'Join Waitlist'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
