export default function MobileActivity({ rows }) {
  if (!rows?.length) return null;
  const limit = Math.max(1, ...rows.map(row => Number(row.activeSessions) || 0));
  return <ul className='mobile-activity' aria-label='Activity by day'>{rows.map(row => (
    <li key={row.date}>
      <time dateTime={row.date}>{new Date(row.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time>
      <meter aria-hidden='true' min={0} max={limit} value={row.activeSessions} />
      <strong>{row.activeSessions}</strong>
    </li>
  ))}</ul>;
}
