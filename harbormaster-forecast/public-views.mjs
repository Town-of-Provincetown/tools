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

export function connectViews({select, embedded, render, readTime, saveMap, status}) {
  let child;
  let applied;
  let pending;
  let hydrated = false;
  let savedMap;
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
      render(recipes[view], time, savedMap);
      savedMap = undefined;
      select.value = view;
      applied = query;
      status.textContent = view === 'flood'
        ? 'Terrain and weather context only. This view does not predict flooding.'
        : '';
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
      if (!params.has('view') && params.size) return;
      const state = decode(location.search.slice(1));
      apply(state || {});
      if (!state) status.textContent = 'Invalid view. Showing Harbor overview.';
    }
    restore();
    window.addEventListener('popstate',restore);
  }
  mountLibrary(select,readTime,saveMap,(view,time,map) => {
    savedMap = map;
    applied = undefined;
    write(view,time,'push');
  });
  return sync;
}

const libraryKey = 'harbormaster-forecast:views:v1';
const limit = 24;
function validName(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= 48 && name === name.trim();
}

export function readLibrary(raw) {
  const items = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(items) || items.length > limit) throw new Error('Invalid library');
  return items.map(({name,view,time,map}) => {
    if (!validName(name) || typeof time !== 'string' || typeof view !== 'string' ||
        !decode(new URLSearchParams({time,view}).toString())) throw new Error('Invalid view');
    if (map !== undefined && (typeof map !== 'string' || map.length > 1024)) throw new Error('Invalid map');
    return map ? {name,view,time,map} : {name,view,time};
  });
}

function mountLibrary(select,readTime,saveMap,restore) {
  const el = id => document.getElementById(id);
  const dialog = el('my-views');
  const input = el('view-name');
  const saved = el('saved-views');
  const message = el('my-views-status');
  const remove = el('delete-view');
  let records = [];
  let snapshot;
  let current;
  function paint() {
    saved.replaceChildren(...records.map(({name}, index) => new Option(name, String(index))));
    el('local-list').hidden = records.length === 0;
    remove.textContent = 'Delete';
  }
  function load() {
    records = [];
    input.value = '';
    current = {view:select.value || 'harbor',time:readTime(),map:saveMap()};
    el('view-summary').textContent = current
      ? recipes[current.view].label + ' · ' + (current.time === 'now' ? 'Now' : current.time)
      : 'Choose a preset on the map before saving.';
    message.textContent = '';
    try {
      snapshot = localStorage.getItem(libraryKey);
      records = readLibrary(snapshot);
    } catch {
      current = null;
      message.textContent = 'Saved views unavailable. You can still share a link.';
    }
    input.disabled = el('save-view').disabled = !current;
    paint();
  }
  function write(next) {
    try {
      if (localStorage.getItem(libraryKey) !== snapshot) {
        load();
        message.textContent = 'Views changed in another tab. Review and try again.';
        return false;
      }
      const raw = JSON.stringify(next);
      localStorage.setItem(libraryKey,raw);
      snapshot = raw;
    } catch {
      message.textContent = 'Could not update local storage. No changes saved.';
      return false;
    }
    records = next;
    paint();
    return true;
  }
  el('open-views').onclick = () => {
    load();
    dialog.showModal();
    if (current) input.focus();
    else if (records.length) saved.focus();
  };
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') event.stopPropagation();
  });
  el('name-view').onsubmit = event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!current) return;
    if (!validName(name)) message.textContent = 'Enter a name.';
    else if (records.some(item => item.name.toLowerCase() === name.toLowerCase()))
      message.textContent = 'That name is already saved. Choose another.';
    else if (records.length >= limit) message.textContent = 'Delete a view before adding another.';
    else if (write([{name,...current},...records])) {
      input.value = '';
      message.textContent = 'Saved on this browser.';
      saved.focus();
      return;
    }
    input.focus();
  };
  el('apply-view').onclick = () => {
    const {view,time,map} = records[saved.selectedIndex];
    dialog.close();
    restore(view,time,map);
  };
  saved.onchange = () => { remove.textContent = 'Delete'; };
  remove.onblur = saved.onchange;
  remove.onclick = () => {
    if (remove.textContent === 'Delete') {
      remove.textContent = 'Confirm delete';
      return;
    }
    if (write(records.filter((_,i) => i !== saved.selectedIndex))) {
      message.textContent = 'View deleted.';
      if (records.length) saved.focus();
      else if (current) input.focus();
      else dialog.querySelector('button').focus();
    }
  };
}
