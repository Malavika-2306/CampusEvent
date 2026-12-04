import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Megaphone, Users } from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useAuth } from '../context/useAuth';
import { EventCard } from '../components/EventCard';
import { StatusBadge } from '../components/StatusBadge';

export function ClubDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [club, setClub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadClub = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get(`/clubs/${id}`);
      setClub(data.club);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadClub();
  }, [loadClub]);

  const handleMembership = async () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (club.myMembershipRole) {
        await api.del(`/clubs/${id}/join`);
      } else {
        await api.post(`/clubs/${id}/join`);
      }
      await loadClub();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="container page">
        <div className="card muted">Loading club profile...</div>
      </div>
    );
  }

  if (!club) {
    return (
      <div className="container page">
        <div className="alert alert-error">{error || 'Club not found'}</div>
        <Link to="/clubs" className="btn btn-secondary">
          <ArrowLeft size={16} /> Back to Clubs
        </Link>
      </div>
    );
  }

  return (
    <div className="container page">
      <div style={{ marginBottom: 16 }}>
        <Link to="/clubs" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} /> All Clubs
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: 22 }}>
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="row-gap" style={{ marginBottom: 10 }}>
              <span className="badge badge-blue">{club.category}</span>
              <StatusBadge status={club.status} />
            </div>
            <h1 style={{ margin: '0 0 8px' }}>{club.name}</h1>
            <p className="muted" style={{ margin: '0 0 14px', maxWidth: 720 }}>
              {club.description}
            </p>
            <div className="row-gap muted" style={{ fontSize: '0.88rem' }}>
              <Users size={16} />
              <span>{club.memberCount} members</span>
              {club.officers?.length > 0 && (
                <span>· Officers: {club.officers.map((o) => o.name).join(', ')}</span>
              )}
            </div>
          </div>

          {club.status === 'APPROVED' && (
            <button
              type="button"
              className={`btn ${club.myMembershipRole ? 'btn-danger' : 'btn-primary'}`}
              disabled={busy || club.myMembershipRole === 'OFFICER'}
              onClick={handleMembership}
            >
              {club.myMembershipRole === 'OFFICER'
                ? 'Club Officer'
                : club.myMembershipRole
                  ? 'Leave Club'
                  : 'Join Club'}
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 22 }}>
        <h2 className="row-gap" style={{ margin: '0 0 12px', fontSize: '1.12rem' }}>
          <Megaphone size={18} color="var(--primary)" /> Club Announcements
        </h2>
        {!club.announcements || club.announcements.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No announcements posted yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {club.announcements.map((a) => (
              <div
                key={a.id}
                style={{ padding: 12, borderRadius: 9, background: 'var(--surface-muted)' }}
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

      <h2 style={{ margin: '0 0 14px', fontSize: '1.25rem' }}>Hosted Events</h2>
      {!club.events || club.events.length === 0 ? (
        <div className="card muted">No approved events scheduled for this club yet.</div>
      ) : (
        <div className="grid-3">
          {club.events.map((ev) => (
            <EventCard key={ev.id} event={{ ...ev, club: { id: club.id, name: club.name } }} />
          ))}
        </div>
      )}
    </div>
  );
}
