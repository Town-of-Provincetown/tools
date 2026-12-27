// The units a person can choose. Readings, colors and warning speeds stay in the station's
// own units. Only what the page shows is converted.

const unit = (id, label, name, digits, to, more = {}) => Object.freeze({
  id, label, name, digits, to, ...more,
  /** The number alone, without a minus sign on zero. */
  text: (v, d = digits) => to(v).toFixed(d).replace(/^-(0(\.0+)?)$/, '$1'),
  /** A forecast as a range. One forecast alone, or a range that rounds to one number, reads "about". */
  range(low, high, only) {
    const [a, b] = [low ?? only, high ?? only].map(v => this.text(v));
    return a === b ? `~${a}` : `${a}–${b}`;
  },
  show(v, d = digits) { return this.text(v, d) + (label[0] === '°' ? '' : ' ') + label; },
});
const same = v => v;

// axis: { step, span } sets the Timeline's grid. span also sets the smallest range in History.
export const UNITS = Object.freeze({
  wind: [unit('kt', 'kt', 'knots', 0, same, { axis: { step: 10, span: 30 } }), unit('mph', 'mph', 'mph', 0, v => v * 1.150779, { axis: { step: 10, span: 30 } })],
  temp: [unit('f', '°F', '°F', 0, same, { axis: { step: 10, span: 20 } }), unit('c', '°C', '°C', 0, v => (v - 32) / 1.8, { axis: { step: 5, span: 10 } })],
  rain: [unit('in', 'in', 'inches', 2, same, { axis: { step: .2, span: .2 } }), unit('mm', 'mm', 'mm', 1, v => v * 25.4, { axis: { step: 5, span: 5 } })],
  pressure: [unit('inhg', 'inHg', 'inHg', 2, same, { axis: { step: .5, span: .5 } }), unit('mb', 'mb', 'mb', 1, v => v * 33.86389, { axis: { step: 20, span: 20 } })],
});

/** The unit in use for each kind of reading. An unknown or missing choice falls back to the first. */
export const pick = (chosen = {}) => Object.fromEntries(Object.entries(UNITS).map(([kind, list]) => [kind, list.find(u => u.id === chosen?.[kind]) ?? list[0]]));
