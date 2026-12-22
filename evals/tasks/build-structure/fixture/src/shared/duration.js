const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Format a time span as '1시간 20분'. Spans under a minute return `underMinute`. */
function formatDuration(ms, { underMinute }) {
  if (ms < MINUTE) return underMinute;
  const hours = Math.floor(ms / HOUR);
  const minutes = Math.floor((ms % HOUR) / MINUTE);
  return [hours > 0 && `${hours}시간`, minutes > 0 && `${minutes}분`].filter(Boolean).join(' ');
}

module.exports = { formatDuration };
