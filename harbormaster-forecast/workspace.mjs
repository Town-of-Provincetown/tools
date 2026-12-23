// Only presentation state lives here. The existing chart slider remains the
// single cursor, including simulation, DST and shared-link behavior.
export function mountWorkspace(slider, redraw) {
  const doc = slider.ownerDocument;
  const cursor = doc.getElementById('time-cursor');
  const toggle = doc.getElementById('toggle-readings');
  const readings = doc.getElementById('readings');
  const comparison = doc.getElementById('comparison');
  function disclose(open) {
    if (!open && readings.contains(doc.activeElement)) toggle.focus();
    toggle.setAttribute('aria-expanded', String(open));
    readings.hidden = !open;
  }
  // Let feature inspection reopen the sheet before the map hands off focus.
  doc.getElementById('inspect-center')?.addEventListener('click', () => disclose(true));
  toggle.addEventListener('click', () => disclose(readings.hidden));
  readings.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented &&
        !event.target.matches('input, select, textarea')) {
      disclose(false);
      event.stopPropagation();
    }
  });
  comparison.addEventListener('toggle', () => {
    if (comparison.open) redraw();
  });
  cursor.addEventListener('input', () => {
    slider.value = cursor.value;
    slider.dispatchEvent(new Event('input'));
  });
  return function sync() {
    cursor.max = slider.max;
    cursor.value = slider.value;
    cursor.setAttribute('aria-valuetext', slider.getAttribute('aria-valuetext'));
  };
}
