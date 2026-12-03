// Rupees with Indian digit grouping (1,50,000) and short dates (03 Dec 2026).
export function inr(value, places = 0) {
  const n = Number(value) || 0;
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: places, maximumFractionDigits: places });
}

export function num(value) {
  return (Number(value) || 0).toLocaleString('en-IN');
}

export function shortDate(stamp) {
  if (!stamp) return '';
  const d = new Date(String(stamp).slice(0, 10) + 'T00:00:00');
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function dateTime(stamp) {
  if (!stamp) return '';
  const [day, time = ''] = String(stamp).split(' ');
  return `${shortDate(day)}, ${time.slice(0, 5)}`;
}
