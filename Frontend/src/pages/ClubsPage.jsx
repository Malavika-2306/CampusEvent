import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/useAuth';

export function ClubsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [clubs, setClubs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    api
      .get('/categories')
      .then((d) => setCategories(d.categories || []))
      .catch(() => {});
  }, []);

  const loadClubs = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (category) params.set('category', category);
    try {
      const data = await api.get(`/clubs?${params.toString()}`);
      setClubs(data.clubs || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClubs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, category]);

  const toggleMembership = async (club) => {
    if (!user) {
      navigate('/auth');
      return;
    }
    setBusyId(club.id);
    setError('');
    try {
      if (club.myMembershipRole) {
        await api.del(`/clubs/${club.id}/join`);
      } else {
        await api.post(`/clubs/${club.id}/join`);
      }
      await loadClubs();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="container page">
      <div className="row-between" style={{ marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: '0 0 4px' }}>Campus Clubs & Organizations</h1>
          <p className="muted" style={{ margin: 0 }}>
            Find communities that match your interests and follow their upcoming events.
          </p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 22 }}>
        <div style={{ position: 'relative', marginBottom: 12 }}>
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
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clubs by name or mission..."
          />
        </div>

        <div className="chips">
          <button
            type="button"
            className={`chip ${category === '' ? 'active' : ''}`}
            onClick={() => setCategory('')}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card muted">Loading clubs...</div>
      ) : clubs.length === 0 ? (
        <div className="card muted">No clubs match your filters.</div>
      ) : (
        <div className="grid-3">
          {clubs.map((club) => (
            <article
              key={club.id}
              className="card"
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}
            >
              <div>
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <span className="badge badge-blue">{club.category}</span>
                  {club.myMembershipRole && (
                    <span className="badge badge-green">{club.myMembershipRole}</span>
                  )}
                </div>

                <Link to={`/clubs/${club.id}`}>
                  <h3 style={{ margin: '0 0 8px' }}>{club.name}</h3>
                </Link>
                <p className="muted" style={{ margin: 0, fontSize: '0.88rem' }}>
                  {club.description}
                </p>
              </div>

              <div>
                <div className="row-between muted" style={{ fontSize: '0.84rem', marginBottom: 12 }}>
                  <span className="row-gap">
                    <Users size={15} /> {club.memberCount} members
                  </span>
                  <span>{club.eventCount} events</span>
                </div>

                <div className="row-gap">
                  <Link
                    to={`/clubs/${club.id}`}
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                  >
                    View Club
                  </Link>
                  <button
                    type="button"
                    className={`btn btn-sm ${club.myMembershipRole ? 'btn-danger' : 'btn-primary'}`}
                    disabled={busyId === club.id || club.myMembershipRole === 'OFFICER'}
                    onClick={() => toggleMembership(club)}
                  >
                    {club.myMembershipRole === 'OFFICER'
                      ? 'Officer'
                      : club.myMembershipRole
                        ? 'Leave'
                        : 'Join'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
