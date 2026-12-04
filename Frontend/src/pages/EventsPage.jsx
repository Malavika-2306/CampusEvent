import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../lib/api';
import { EventCard } from '../components/EventCard';

export function EventsPage() {
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [timeframe, setTimeframe] = useState('upcoming');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/categories')
      .then((d) => setCategories(d.categories || []))
      .catch(() => {});
  }, []);

  const updateSearch = (val) => {
    setLoading(true);
    setSearch(val);
  };

  const updateCategory = (val) => {
    setLoading(true);
    setCategory(val);
  };

  const updateTimeframe = (val) => {
    setLoading(true);
    setTimeframe(val);
  };

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (category) params.set('category', category);
    params.set('timeframe', timeframe);

    api
      .get(`/events?${params.toString()}`)
      .then((data) => {
        if (active) {
          setEvents(data.events || []);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, category, timeframe]);

  return (
    <div className="container page">
      <section className="hero">
        <h1>Discover Campus Life</h1>
        <p>
          Explore upcoming hackathons, workshops, screenings, and student organization
          events across campus.
        </p>
      </section>

      <div className="card" style={{ marginBottom: 22 }}>
        <div className="row-between" style={{ marginBottom: 14 }}>
          <div style={{ position: 'relative', flex: '1 1 280px' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 36 }}
              value={search}
              onChange={(e) => updateSearch(e.target.value)}
              placeholder="Search events, clubs, or topics..."
            />
          </div>

          <div className="chips">
            {['upcoming', 'past', 'all'].map((tf) => (
              <button
                key={tf}
                type="button"
                className={`chip ${timeframe === tf ? 'active' : ''}`}
                onClick={() => updateTimeframe(tf)}
              >
                {tf === 'upcoming' ? 'Upcoming' : tf === 'past' ? 'Past' : 'All'}
              </button>
            ))}
          </div>
        </div>

        <div className="chips">
          <button
            type="button"
            className={`chip ${category === '' ? 'active' : ''}`}
            onClick={() => updateCategory('')}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip ${category === cat ? 'active' : ''}`}
              onClick={() => updateCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card muted">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="card muted">No events match your current filters.</div>
      ) : (
        <div className="grid-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}
    </div>
  );
}
