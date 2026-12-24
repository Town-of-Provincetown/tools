// One schedule per provider across Forecast reloads, standalone tabs and WoodBlock.
// Keep the raw response and original request time. Only the Catalog adapter can
// decide whether an individual series is usable at the current wall clock.
import {stationUrls} from './stations.mjs';

const minute = 60000;
export const intervals = {usgs:10*minute, pvhm3:10*minute, coops:60*minute, kpvc:5*minute};

function retryDelay(header, now) {
  if (!header) return 0;
  const delay = /^\d+$/.test(header) ? Number(header)*1000 : Date.parse(header)-now;
  return Number.isFinite(delay) && delay>0 && now+delay<=8640000000000000 ? delay : 0;
}

// Wait for the write to become visible to the next lock holder. Synchronous
// localStorage writes can still be propagating to another renderer on unlock.
async function stationStorage() {
  const cache = await caches.open('harbormaster-forecast-stations-v1');
  const url = key => new URL('./station-cache/'+encodeURIComponent(key),import.meta.url);
  return {
    getItem: async key => (await cache.match(url(key)))?.text(),
    setItem: (key,value) => cache.put(url(key),new Response(value)),
  };
}

export function stationPoller({request = fetch, now = Date.now,
  storage = stationStorage, locks = globalThis.navigator?.locks} = {}) {
  const local = new Map();
  async function read(key, name) {
    const start = now();
    const interval = intervals[key];
    let prior = local.get(key);
    try {
      const saved = JSON.parse(await (await storage()).getItem(name) || 'null');
      if (saved && Number.isSafeInteger(saved.start) && saved.start <= start &&
          Number.isSafeInteger(saved.next) && saved.next > saved.start && saved.next <= 8640000000000000 &&
          [0,1,2,3].includes(saved.limits) &&
          (saved.limits ? saved.data === null : saved.next-saved.start <= interval+minute) &&
          (!prior || saved.start >= prior.start)) prior = saved;
    } catch { /* Private browsing or invalid cache. Keep the in-page schedule. */ }
    if (prior?.start <= start && prior.next > start) {
      local.set(key,prior);
      return prior;
    }

    let data = null, delay = interval, limits = 0;
    try {
      const response = await request(stationUrls(start)[key], {
        credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(12000),
      });
      if (response.status === 429) {
        limits = Math.min(3,(prior?.limits || 0)+1);
        delay = Math.max(interval * 2**limits, retryDelay(response.headers.get('Retry-After'),now()));
      } else if (response.ok) data = await response.json();
    } catch { /* One failed source never invalidates other stations. */ }
    // Cache failures too. A page reload must not bypass the provider's cooldown.
    const result = {start, next:now()+delay, limits, data};
    local.set(key,result);
    try { await (await storage()).setItem(name,JSON.stringify(result)); } catch { /* Storage may be disabled. */ }
    return result;
  }
  return key => {
    const name = 'harbormaster-forecast:station:v1:'+key;
    // Recheck the cache inside the lock, after any concurrent fetch has finished.
    if (!locks) return read(key,name);
    return locks.request(name,() => read(key,name)).catch(() => read(key,name));
  };
}

export function watchStations(receive,providers = Object.keys(intervals)) {
  const read = stationPoller();
  for (const key of providers) {
    let busy = false, timer;
    async function poll() {
      clearTimeout(timer);
      if (busy || document.hidden) return;
      busy = true;
      const result = await read(key);
      busy = false;
      // Long Retry-After values can exceed setTimeout's signed 32-bit limit.
      timer = setTimeout(poll, Math.min(2147483647, Math.max(1000,result.next-Date.now())));
      receive(key,result);
    }
    document.addEventListener('visibilitychange', poll);
    void poll();
  }
}
