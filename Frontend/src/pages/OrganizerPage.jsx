import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  Megaphone,
  Pencil,
  PlusCircle,
  QrCode,
  Trash2,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTime, formatTimeRange, toLocalDateTimeInput } from '../lib/format';
import { StatusBadge } from '../components/StatusBadge';

export function OrganizerPage() {
  const [clubs, setClubs] = useState([]);
  const [events, setEvents] = useState([]);
  const [venues, setVenues] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const defaultStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const defaultEnd = new Date(defaultStart.getTime() + 2 * 60 * 60 * 1000);
  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    category: 'Technology',
    clubId: '',
    venueId: '',
    startTime: toLocalDateTimeInput(defaultStart),
    endTime: toLocalDateTimeInput(defaultEnd),
    capacity: 30,
    bannerUrl: '',
  });

  const [editingEventId, setEditingEventId] = useState(null);
  const [editForm, setEditForm] = useState(null);

  const [clubForm, setClubForm] = useState({
    name: '',
    category: 'Technology',
    description: '',
  });

  const [clubNoticeForm, setClubNoticeForm] = useState({
    clubId: '',
    title: '',
    body: '',
  });

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [attendees, setAttendees] = useState([]);
  const [checkInCode, setCheckInCode] = useState('');
  const [announcementForm, setAnnouncementForm] = useState({ title: '', body: '' });

  const loadData = async () => {
    setLoading(true);
    try {
      const [orgData, venueData, catData] = await Promise.all([
        api.get('/me/organizer-data'),
        api.get('/venues'),
        api.get('/categories'),
      ]);
      const loadedClubs = orgData.clubs || [];
      const loadedVenues = venueData.venues || [];
      const loadedCategories = catData.categories || [];
      const firstApprovedClubId = loadedClubs.find((c) => c.status === 'APPROVED')?.id || '';

      setClubs(loadedClubs);
      setEvents(orgData.events || []);
      setVenues(loadedVenues);
      setCategories(loadedCategories);

      setEventForm((prev) => ({
        ...prev,
        clubId: prev.clubId || firstApprovedClubId,
        venueId: prev.venueId || loadedVenues[0]?.id || '',
        category: prev.category || loadedCategories[0] || 'Technology',
      }));
      setClubNoticeForm((prev) => ({
        ...prev,
        clubId: prev.clubId || firstApprovedClubId,
      }));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/events', {
        ...eventForm,
        startTime: new Date(eventForm.startTime).toISOString(),
        endTime: new Date(eventForm.endTime).toISOString(),
        capacity: Number(eventForm.capacity),
      });
      setNotice('Event submitted! Pending admin approval before appearing in the public feed.');
      setEventForm((prev) => ({ ...prev, title: '', description: '', bannerUrl: '' }));
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEditEvent = (ev) => {
    setEditingEventId(ev.id);
    setEditForm({
      title: ev.title,
      description: ev.description,
      category: ev.category,
      venueId: ev.venueId,
      startTime: toLocalDateTimeInput(new Date(ev.startTime)),
      endTime: toLocalDateTimeInput(new Date(ev.endTime)),
      capacity: ev.capacity,
      bannerUrl: ev.bannerUrl || '',
    });
  };

  const handleUpdateEvent = async (e) => {
    e.preventDefault();
    if (!editingEventId || !editForm) return;
    setError('');
    setNotice('');
    try {
      await api.patch(`/events/${editingEventId}`, {
        ...editForm,
        startTime: new Date(editForm.startTime).toISOString(),
        endTime: new Date(editForm.endTime).toISOString(),
        capacity: Number(editForm.capacity),
      });
      setNotice('Event updated successfully.');
      setEditingEventId(null);
      setEditForm(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCancelEvent = async (ev) => {
    if (!window.confirm(`Cancel "${ev.title}"? Registered students will be notified.`)) {
      return;
    }
    setError('');
    setNotice('');
    try {
      await api.del(`/events/${ev.id}`);
      setNotice(`"${ev.title}" has been cancelled.`);
      if (selectedEvent?.id === ev.id) {
        setSelectedEvent(null);
      }
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateClub = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await api.post('/clubs', clubForm);
      setNotice('Club proposal submitted!');
      setClubForm({ name: '', category: categories[0] || 'Technology', description: '' });
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleClubAnnouncement = async (e) => {
    e.preventDefault();
    if (!clubNoticeForm.clubId) return;
    setError('');
    setNotice('');
    try {
      await api.post(`/clubs/${clubNoticeForm.clubId}/announcements`, {
        title: clubNoticeForm.title,
        body: clubNoticeForm.body,
      });
      setNotice('Club announcement posted.');
      setClubNoticeForm((prev) => ({ ...prev, title: '', body: '' }));
    } catch (err) {
      setError(err.message);
    }
  };

  const openAttendees = async (event) => {
    setSelectedEvent(event);
    setError('');
    try {
      const data = await api.get(`/events/${event.id}/attendees`);
      setAttendees(data.attendees || []);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCheckIn = async (payload) => {
    if (!selectedEvent) return;
    setError('');
    setNotice('');
    try {
      const data = await api.post(`/events/${selectedEvent.id}/check-in`, payload);
      setNotice(`Checked in ${data.registration.user.name} (${data.registration.checkInCode})`);
      setCheckInCode('');
      await openAttendees(selectedEvent);
    } catch (err) {
      setError(err.message);
    }
  };

  const handlePostAnnouncement = async (e) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setError('');
    setNotice('');
    try {
      await api.post(`/events/${selectedEvent.id}/announcements`, announcementForm);
      setNotice('Announcement sent to registered attendees.');
      setAnnouncementForm({ title: '', body: '' });
    } catch (err) {
      setError(err.message);
    }
  };

  const exportCsv = () => {
    if (!selectedEvent || attendees.length === 0) return;
    const rows = [
      ['Name', 'Email', 'Student ID', 'Status', 'Check-In Code', 'Checked In At'],
      ...attendees.map((a) => [
        a.user.name,
        a.user.email,
        a.user.studentId || '',
        a.status,
        a.checkInCode,
        a.checkedInAt || '',
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedEvent.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-attendees.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const approvedClubs = clubs.filter((c) => c.status === 'APPROVED');
  const selectedVenue = venues.find((v) => v.id === eventForm.venueId);

  return (
    <div className="container page">
      <h1 style={{ margin: '0 0 6px' }}>Organizer Portal</h1>
      <p className="muted" style={{ margin: '0 0 22px' }}>
        Submit campus events, manage club proposals, and check in attendees at the door.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="grid-2" style={{ marginBottom: 24, alignItems: 'start' }}>
        <div className="card">
          <h2 className="row-gap" style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
            <PlusCircle size={18} color="var(--primary)" /> Create New Event
          </h2>

          {approvedClubs.length === 0 ? (
            <p className="muted">
              You need an approved club where you are an officer before creating an event.
            </p>
          ) : (
            <form onSubmit={handleCreateEvent}>
              <div className="field">
                <label htmlFor="ev-title">Event Title</label>
                <input
                  id="ev-title"
                  className="input"
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  required
                  placeholder="Spring React & API Workshop"
                />
              </div>

              <div className="grid-2" style={{ gap: 12 }}>
                <div className="field">
                  <label htmlFor="ev-club">Hosting Club</label>
                  <select
                    id="ev-club"
                    className="select"
                    value={eventForm.clubId}
                    onChange={(e) => setEventForm({ ...eventForm, clubId: e.target.value })}
                    required
                  >
                    {approvedClubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="ev-cat">Category</label>
                  <select
                    id="ev-cat"
                    className="select"
                    value={eventForm.category}
                    onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid-2" style={{ gap: 12 }}>
                <div className="field">
                  <label htmlFor="ev-venue">Venue</label>
                  <select
                    id="ev-venue"
                    className="select"
                    value={eventForm.venueId}
                    onChange={(e) => setEventForm({ ...eventForm, venueId: e.target.value })}
                    required
                  >
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.building} · cap {v.capacity})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="ev-cap">
                    Capacity {selectedVenue ? `(max ${selectedVenue.capacity})` : ''}
                  </label>
                  <input
                    id="ev-cap"
                    type="number"
                    min={1}
                    max={selectedVenue?.capacity || 10000}
                    className="input"
                    value={eventForm.capacity}
                    onChange={(e) => setEventForm({ ...eventForm, capacity: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid-2" style={{ gap: 12 }}>
                <div className="field">
                  <label htmlFor="ev-start">Start Time</label>
                  <input
                    id="ev-start"
                    type="datetime-local"
                    className="input"
                    value={eventForm.startTime}
                    onChange={(e) => setEventForm({ ...eventForm, startTime: e.target.value })}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="ev-end">End Time</label>
                  <input
                    id="ev-end"
                    type="datetime-local"
                    className="input"
                    value={eventForm.endTime}
                    onChange={(e) => setEventForm({ ...eventForm, endTime: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="ev-banner">Banner Image URL (optional)</label>
                <input
                  id="ev-banner"
                  type="url"
                  className="input"
                  value={eventForm.bannerUrl}
                  onChange={(e) => setEventForm({ ...eventForm, bannerUrl: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                />
              </div>

              <div className="field">
                <label htmlFor="ev-desc">Description</label>
                <textarea
                  id="ev-desc"
                  rows={3}
                  className="textarea"
                  value={eventForm.description}
                  onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                  required
                  minLength={10}
                  placeholder="Describe the agenda, speakers, and what students should bring..."
                />
              </div>

              <button type="submit" className="btn btn-primary">
                Submit Event Proposal
              </button>
            </form>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>Propose a New Club</h2>
            <form onSubmit={handleCreateClub}>
              <div className="field">
                <label htmlFor="club-name">Club Name</label>
                <input
                  id="club-name"
                  className="input"
                  value={clubForm.name}
                  onChange={(e) => setClubForm({ ...clubForm, name: e.target.value })}
                  required
                  placeholder="Robotics & Drones Club"
                />
              </div>

              <div className="field">
                <label htmlFor="club-cat">Category</label>
                <select
                  id="club-cat"
                  className="select"
                  value={clubForm.category}
                  onChange={(e) => setClubForm({ ...clubForm, category: e.target.value })}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="club-desc">Mission & Activities</label>
                <textarea
                  id="club-desc"
                  rows={3}
                  className="textarea"
                  value={clubForm.description}
                  onChange={(e) => setClubForm({ ...clubForm, description: e.target.value })}
                  required
                  minLength={10}
                  placeholder="Explain what your organization does and who can join..."
                />
              </div>

              <button type="submit" className="btn btn-secondary">
                Submit Club Proposal
              </button>
            </form>

            {clubs.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <strong style={{ fontSize: '0.88rem' }}>Your Clubs</strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                  {clubs.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'var(--surface-muted)',
                      }}
                    >
                      <div className="row-between">
                        <Link to={`/clubs/${c.id}`} style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                          {c.name}
                        </Link>
                        <StatusBadge status={c.status} />
                      </div>
                      {c.reviewNote && (
                        <div className="muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                          {c.reviewNote}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {approvedClubs.length > 0 && (
            <div className="card">
              <h2 className="row-gap" style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>
                <Megaphone size={18} color="var(--primary)" /> Post Club Announcement
              </h2>
              <form onSubmit={handleClubAnnouncement}>
                <div className="field">
                  <label htmlFor="cn-club">Club</label>
                  <select
                    id="cn-club"
                    className="select"
                    value={clubNoticeForm.clubId}
                    onChange={(e) =>
                      setClubNoticeForm({ ...clubNoticeForm, clubId: e.target.value })
                    }
                  >
                    {approvedClubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="cn-title">Headline</label>
                  <input
                    id="cn-title"
                    className="input"
                    value={clubNoticeForm.title}
                    onChange={(e) =>
                      setClubNoticeForm({ ...clubNoticeForm, title: e.target.value })
                    }
                    required
                    placeholder="Weekly meetup moved to Lab 204"
                  />
                </div>
                <div className="field">
                  <label htmlFor="cn-body">Message</label>
                  <textarea
                    id="cn-body"
                    rows={2}
                    className="textarea"
                    value={clubNoticeForm.body}
                    onChange={(e) =>
                      setClubNoticeForm({ ...clubNoticeForm, body: e.target.value })
                    }
                    required
                    placeholder="Share updates with club members..."
                  />
                </div>
                <button type="submit" className="btn btn-secondary btn-sm">
                  Publish Announcement
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {editingEventId && editForm && (
        <div className="card" style={{ marginBottom: 24, borderColor: 'var(--primary)' }}>
          <div className="row-between" style={{ marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Edit Event</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEditingEventId(null);
                setEditForm(null);
              }}
            >
              Cancel Edit
            </button>
          </div>
          <form onSubmit={handleUpdateEvent}>
            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="edit-title">Title</label>
                <input
                  id="edit-title"
                  className="input"
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="edit-cat">Category</label>
                <select
                  id="edit-cat"
                  className="select"
                  value={editForm.category}
                  onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="edit-venue">Venue</label>
                <select
                  id="edit-venue"
                  className="select"
                  value={editForm.venueId}
                  onChange={(e) => setEditForm({ ...editForm, venueId: e.target.value })}
                >
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (cap {v.capacity})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="edit-cap">Capacity</label>
                <input
                  id="edit-cap"
                  type="number"
                  min={1}
                  className="input"
                  value={editForm.capacity}
                  onChange={(e) => setEditForm({ ...editForm, capacity: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="grid-2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="edit-start">Start Time</label>
                <input
                  id="edit-start"
                  type="datetime-local"
                  className="input"
                  value={editForm.startTime}
                  onChange={(e) => setEditForm({ ...editForm, startTime: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="edit-end">End Time</label>
                <input
                  id="edit-end"
                  type="datetime-local"
                  className="input"
                  value={editForm.endTime}
                  onChange={(e) => setEditForm({ ...editForm, endTime: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="edit-banner">Banner URL (optional)</label>
              <input
                id="edit-banner"
                type="url"
                className="input"
                value={editForm.bannerUrl}
                onChange={(e) => setEditForm({ ...editForm, bannerUrl: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="edit-desc">Description</label>
              <textarea
                id="edit-desc"
                rows={3}
                className="textarea"
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm">
              Save Event Changes
            </button>
          </form>
        </div>
      )}

      <div className="card" style={{ marginBottom: 24 }}>
        <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>Managed Events</h2>
        {loading ? (
          <p className="muted">Loading events...</p>
        ) : events.length === 0 ? (
          <p className="muted">No events created yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Schedule & Venue</th>
                  <th>Status</th>
                  <th>Registrations</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <Link to={`/events/${ev.id}`} style={{ fontWeight: 600 }}>
                        {ev.title}
                      </Link>
                      <div className="muted" style={{ fontSize: '0.8rem' }}>
                        {ev.club?.name}
                      </div>
                    </td>
                    <td style={{ fontSize: '0.84rem' }}>
                      <div>{formatTimeRange(ev.startTime, ev.endTime)}</div>
                      <div className="muted">{ev.venue?.name}</div>
                    </td>
                    <td>
                      <StatusBadge status={ev.status} />
                      {ev.reviewNote && (
                        <div className="muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                          {ev.reviewNote}
                        </div>
                      )}
                    </td>
                    <td>
                      {ev.registeredCount} / {ev.capacity}
                    </td>
                    <td>
                      <div className="row-gap">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openAttendees(ev)}
                        >
                          <Users size={14} /> Roster
                        </button>
                        {ev.status !== 'CANCELLED' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => startEditEvent(ev)}
                            >
                              <Pencil size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleCancelEvent(ev)}
                            >
                              <Trash2 size={14} /> Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedEvent && (
        <div className="card">
          <div className="row-between" style={{ marginBottom: 16 }}>
            <div>
              <h2 style={{ margin: '0 0 4px', fontSize: '1.15rem' }}>
                Roster & Check-In: {selectedEvent.title}
              </h2>
              <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                {attendees.filter((a) => a.checkedInAt).length} checked in ·{' '}
                {attendees.filter((a) => a.status === 'REGISTERED').length} registered
              </p>
            </div>

            <div className="row-gap">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={exportCsv}
                disabled={attendees.length === 0}
              >
                <Download size={14} /> Export CSV
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedEvent(null)}
              >
                Close
              </button>
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: 18 }}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCheckIn({ checkInCode });
              }}
              className="row-gap"
            >
              <input
                className="input"
                style={{ flex: 1 }}
                value={checkInCode}
                onChange={(e) => setCheckInCode(e.target.value)}
                placeholder="Enter ticket code (e.g. CA-DEMO01)"
                required
              />
              <button type="submit" className="btn btn-primary btn-sm">
                <QrCode size={15} /> Check In Code
              </button>
            </form>

            <form onSubmit={handlePostAnnouncement} className="row-gap">
              <input
                className="input"
                style={{ flex: 1 }}
                value={announcementForm.title}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, title: e.target.value })}
                placeholder="Announcement title"
                required
              />
              <input
                className="input"
                style={{ flex: 1.5 }}
                value={announcementForm.body}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, body: e.target.value })}
                placeholder="Message to registered attendees"
                required
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                <Megaphone size={15} /> Notify
              </button>
            </form>
          </div>

          {attendees.length === 0 ? (
            <p className="muted">No registrations for this event yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Email / ID</th>
                    <th>Status</th>
                    <th>Code</th>
                    <th>Attendance</th>
                  </tr>
                </thead>
                <tbody>
                  {attendees.map((a) => (
                    <tr key={a.id}>
                      <td>{a.user.name}</td>
                      <td style={{ fontSize: '0.84rem' }}>
                        <div>{a.user.email}</div>
                        <div className="muted">{a.user.studentId || '—'}</div>
                      </td>
                      <td>
                        <StatusBadge status={a.status} />
                      </td>
                      <td>
                        <code>{a.checkInCode}</code>
                      </td>
                      <td>
                        {a.checkedInAt ? (
                          <span className="row-gap" style={{ color: 'var(--success)', fontSize: '0.84rem' }}>
                            <CheckCircle2 size={15} /> {formatDateTime(a.checkedInAt)}
                          </span>
                        ) : a.status === 'REGISTERED' ? (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            onClick={() => handleCheckIn({ userId: a.user.id })}
                          >
                            Mark Checked In
                          </button>
                        ) : (
                          <span className="muted">Waitlisted</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
