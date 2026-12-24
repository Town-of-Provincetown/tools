// Only compare heights with a matching timestamp and the same pinned datum.
export function summarize({obs, fc, preds, obsStale, fcStale, built}) {
  const last = obs.at(-1);
  const previous = obs.at(-2);
  let trend = '';
  if (!obsStale && previous && last[0] > previous[0] && last[0] - previous[0] <= 20 * 60000) {
    trend = last[1] === previous[1] ? 'Steady' : last[1] > previous[1] ? 'Rising' : 'Falling';
  }
  const peak = fc.filter(([time]) => time > Math.max(last[0], built))
    .reduce((best, point) => !best || point[1] > best[1] ? point : best, null);
  const tide = peak && !fcStale && preds.find(([time]) => time === peak[0]);
  const surge = tide ? Math.round((peak[1] - tide[1]) * 10) / 10 : null;
  return {trend, peak, surge};
}
