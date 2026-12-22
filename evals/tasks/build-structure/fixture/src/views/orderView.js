const { formatDuration } = require('../shared/duration');

/** One line for the order list. */
function renderOrder(order, now) {
  if (order.status === 'canceled') return `${order.id} 취소됨`;
  return `${order.id} 도착까지 ${formatDuration(order.arrivesAt - now, { underMinute: '곧 도착' })}`;
}

module.exports = { renderOrder };
