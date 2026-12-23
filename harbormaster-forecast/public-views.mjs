// Public recipes for the live map only. Never serialize selected properties or device state.
export const recipes = {
  harbor: {label:'Harbor overview', extent:'harbor', style:'forecast', layer:'wind', wind:'ECMWF', hours:24},
  marine: {label:'Marine operations', extent:'bay', style:'nautical', layer:'waves', wind:'HRRR', hours:12},
  flood: {label:'Coastal flooding', extent:'town', style:'terrain', layer:'combined', wind:'HRRR', hours:12},
  storm: {label:'Storm watch', extent:'new-england', style:'forecast', layer:'pressure', wind:'GFS', hours:48},
};
export const schema = {view:Object.keys(recipes), time:'time'};

// Keep the standalone decoder available when the optional kit cannot load.
export function decode(query) {
  if (query.length > 512) return null;
  const params = new URLSearchParams(query);
  const view = params.get('view') ?? 'harbor';
  const time = params.get('time') ?? 'now';
  if (!Object.hasOwn(recipes, view)) return null;
  if (time !== 'now' && (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(time) ||
      !Number.isFinite(Date.parse(time)) || new Date(time).toISOString() !== time.slice(0,-1)+'.000Z')) return null;
  const expected = new URLSearchParams();
  if (params.has('time')) expected.set('time',time);
  if (params.has('view')) expected.set('view',view);
  return expected.toString() === query ? {view,time} : null;
}

export function connectViews({select, embedded, render, readTime, status}) {
  let child;
  let applied;
  let pending;
  let hydrated = false;
  for (const [id, recipe] of Object.entries(recipes)) select.add(new Option(recipe.label,id));

  function apply(fields, fromShell = false) {
    if (fromShell) {
      hydrated = true;
      if (pending) {
        const {view, time, mode} = pending;
        pending = undefined;
        // Let the kit finish acknowledging the preceding request first.
        queueMicrotask(() => child.change({view,time},mode));
        return;
      }
    }
    const {view='harbor', time='now'} = fields;
    const query = new URLSearchParams({time, view}).toString();
    // Acknowledging an edit must not reset the camera or other working controls.
    if (query !== applied) {
      render(recipes[view], time);
      select.value = view;
      applied = query;
      status.textContent = view === 'flood'
        ? 'Terrain and weather context only. This view does not predict flooding.'
        : 'The address shares this preset and time. Use Share for custom map settings.';
    }
  }

  function write(view, time, mode) {
    const query = new URLSearchParams({time, view}).toString();
    if (query === applied && mode !== 'push') return;
    if (mode === 'push') apply({view,time});
    applied = query;
    if (embedded) {
      if (!hydrated || !child.change({view,time},mode)) {
        pending = {view,time,mode};
        if (!hydrated) status.textContent = 'Use Share view to copy a standalone link.';
      }
    } else {
      history[mode + 'State'](history.state,'','?' + query);
    }
  }
  select.onchange = () => write(select.value,'now','push');
  const sync = () => {
    if (applied && select.value) write(select.value, readTime(), 'replace');
  };
  if (embedded) {
    import('/design-system/kit/state/v1.js').then(({publicState,childState}) => {
      child = childState({tool:'harbormaster-forecast',path:'home',codec:publicState(schema),render:fields => apply(fields,true)});
    }).catch(() => { status.textContent = 'Shared views unavailable. Use the standalone map.'; });
  } else {
    function restore() {
      const params = new URLSearchParams(location.search);
      if (!params.has('view') && !applied && !(params.size === 1 && params.has('time'))) return;
      const state = decode(location.search.slice(1));
      apply(state || {});
      if (!state) status.textContent = 'Invalid view. Showing Harbor overview.';
    }
    restore();
    window.addEventListener('popstate',restore);
  }
  return sync;
}
