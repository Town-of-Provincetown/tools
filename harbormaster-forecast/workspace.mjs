// Only presentation state lives here. The existing chart slider remains the
// single cursor, including simulation, DST and shared-link behavior.
export function mountWorkspace(slider, redraw) {
  const doc = slider.ownerDocument;
  const cursor = doc.getElementById('time-cursor');
  const toggle = doc.getElementById('toggle-readings');
  const readings = doc.getElementById('readings');
  const comparison = doc.getElementById('comparison');
  // Browsers can leave a partially visible tab stop clipped on narrow screens.
  for (const row of doc.querySelectorAll('.controls-bar > .row')) {
    row.addEventListener('focusin', ({ target }) => {
      if (row.scrollWidth <= row.clientWidth) return;
      const bounds = row.getBoundingClientRect();
      const control = target.getBoundingClientRect();
      const ring = 5; // 3px outline plus 2px offset
      if (control.left < bounds.left + ring) row.scrollLeft += control.left - bounds.left - ring;
      else if (control.right > bounds.right - ring) row.scrollLeft += control.right - bounds.right + ring;
    });
  }
  function disclose(open) {
    if (!open && readings.contains(doc.activeElement)) toggle.focus();
    toggle.setAttribute('aria-expanded', String(open));
    readings.hidden = !open;
  }
  function showStations() {
    if (location.hash !== '#stations') return;
    disclose(true);
    doc.getElementById('water-details').open = true;
    const panel = doc.getElementById('station-observations');
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'center'});
  }
  window.addEventListener('hashchange', showStations);
  doc.querySelector('[data-section="stations"]')?.addEventListener('click', () => {
    if (location.hash === '#stations') showStations();
  });
  requestAnimationFrame(showStations);
  // Let feature inspection reopen the sheet before the map hands off focus.
  doc.getElementById('inspect-center')?.addEventListener('click', () => disclose(true));
  const feature = doc.getElementById('inspector-panel');
  new MutationObserver(changes => {
    if (!feature.hidden && readings.hidden && changes.some(change => change.oldValue !== null)) disclose(true);
  }).observe(feature,{attributes:true,attributeFilter:['hidden'],attributeOldValue:true});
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
