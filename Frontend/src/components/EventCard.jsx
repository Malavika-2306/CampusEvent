import { Link } from 'react-router-dom';
import { Calendar, MapPin, Users } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { formatTimeRange } from '../lib/format';

const CATEGORY_ACCENTS = {
  Technology: 'linear-gradient(135deg, #1d4ed8, #0284c7)',
  'Arts & Culture': 'linear-gradient(135deg, #be185d, #7c3aed)',
  'Sports & Recreation': 'linear-gradient(135deg, #047857, #0d9488)',
  Academic: 'linear-gradient(135deg, #4338ca, #2563eb)',
  Career: 'linear-gradient(135deg, #0f172a, #334155)',
  'Community Service': 'linear-gradient(135deg, #b45309, #d97706)',
  Wellness: 'linear-gradient(135deg, #0f766e, #10b981)',
};

export function EventCard({ event }) {
  const pct = Math.min(100, Math.round(((event.registeredCount || 0) / event.capacity) * 100));
  const fallbackGradient =
    CATEGORY_ACCENTS[event.category] || 'linear-gradient(135deg, #2563eb, #0f766e)';

  return (
    <article
      className="card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 14,
        overflow: 'hidden',
        padding: 0,
      }}
    >
      <div>
        {event.bannerUrl ? (
          <img
            src={event.bannerUrl}
            alt={event.title}
            style={{ width: '100%', height: 132, objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <div style={{ height: 10, background: fallbackGradient }} />
        )}

        <div style={{ padding: '18px 20px 0' }}>
          <div className="row-between" style={{ marginBottom: 10 }}>
            <span className="badge badge-blue">{event.category}</span>
            {event.myRegistration && event.myRegistration.status !== 'CANCELLED' ? (
              <StatusBadge status={event.myRegistration.status} />
            ) : (
              <span className="badge badge-slate">
                {event.spotsRemaining > 0 ? `${event.spotsRemaining} seats left` : 'Waitlist open'}
              </span>
            )}
          </div>

          <Link to={`/events/${event.id}`}>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.08rem', lineHeight: 1.35 }}>
              {event.title}
            </h3>
          </Link>

          <p
            className="muted"
            style={{
              margin: '0 0 14px',
              fontSize: '0.88rem',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {event.description}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.85rem' }}>
            <div className="row-gap muted">
              <Calendar size={15} />
              <span>{formatTimeRange(event.startTime, event.endTime)}</span>
            </div>
            {event.venue && (
              <div className="row-gap muted">
                <MapPin size={15} />
                <span>
                  {event.venue.name} · {event.venue.building}
                </span>
              </div>
            )}
            {event.club && (
              <div className="row-gap muted">
                <Users size={15} />
                <Link to={`/clubs/${event.club.id}`} style={{ textDecoration: 'underline' }}>
                  {event.club.name}
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ padding: '0 20px 20px' }}>
        <div className="row-between" style={{ fontSize: '0.78rem', marginBottom: 5 }}>
          <span className="muted">Capacity</span>
          <span>
            {event.registeredCount || 0} / {event.capacity}
          </span>
        </div>
        <div className="progress-track" style={{ marginBottom: 12 }}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <Link to={`/events/${event.id}`} className="btn btn-secondary btn-sm" style={{ width: '100%' }}>
          View Details
        </Link>
      </div>
    </article>
  );
}
