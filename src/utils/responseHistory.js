const REQUEST_STATUS_LABELS = {
  active: 'Active',
  fulfilled: 'Fulfilled',
  cancelled: 'Cancelled',
  expired: 'Expired',
  removed: 'Removed',
};

const RESPONSE_STATUS_LABELS = {
  accepted: 'Accepted',
  withdrawn: 'Withdrawn',
  donated: 'Donated',
};

export function formatHistoryDate(value, locale) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return 'Date unavailable';
  return date.toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Map one database history row to the non-identifying review row (#37). */
export function summarizeResponseHistory(item) {
  const removed = item?.request_status === 'removed' || !item?.request_id;
  return {
    removed,
    date: formatHistoryDate(item?.responded_at),
    hospital: removed ? 'Request removed' : item.hospital_name || 'Hospital unavailable',
    city: removed ? 'No longer available' : item.city || 'City unavailable',
    bloodGroup: removed ? 'No longer available' : item.blood_group || 'Blood group unavailable',
    responseStatus: RESPONSE_STATUS_LABELS[item?.response_status] || 'Unknown',
    requestStatus: REQUEST_STATUS_LABELS[removed ? 'removed' : item?.request_status] || 'Unknown',
    canOpenDashboard: !removed && item?.request_status === 'active' && item?.response_status === 'accepted',
  };
}
