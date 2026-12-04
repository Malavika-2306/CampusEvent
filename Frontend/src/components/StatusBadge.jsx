const STATUS_STYLES = {
  APPROVED: 'badge-green',
  REGISTERED: 'badge-green',
  PENDING: 'badge-amber',
  WAITLISTED: 'badge-amber',
  REJECTED: 'badge-red',
  CANCELLED: 'badge-red',
  DRAFT: 'badge-slate',
  ARCHIVED: 'badge-slate',
  STUDENT: 'badge-blue',
  ORGANIZER: 'badge-amber',
  ADMIN: 'badge-green',
};

export function StatusBadge({ status }) {
  if (!status) return null;
  const cls = STATUS_STYLES[status] || 'badge-slate';
  return <span className={`badge ${cls}`}>{status}</span>;
}
