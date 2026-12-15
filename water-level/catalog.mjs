export const FALLBACK_CATALOG_PIN = Object.freeze({
  schema_version: 1,
  consumer: 'water',
  release_version: 'v1.0.0',
  canonical_edition: '2026-12-14.1',
  catalog_release_url: 'https://github.com/Town-of-Provincetown/data-catalog/releases/tag/v1.0.0',
  reads: [
    { id: 'water.observed', edition: '2026-12-14.1' },
    { id: 'water.forecast', edition: '2026-12-14.1' },
    { id: 'water.astronomical', edition: '2026-12-14.1' },
    {
      id: 'water.station-pvhm3',
      edition: '2026-12-14.1',
      sha256: 'c97ef83574669a3895479dacd537199f0918ad90e51d61ec125afc7d74e5a863',
    },
  ],
  station: {
    nwps_lid: 'PVHM3',
    coops_station_id: '8446121',
    station_name: 'Provincetown Harbor',
    datum: 'MLLW',
    datum_epoch: '1983-2001',
    units: 'ft',
    missing_stage_threshold: -900,
    flood_categories: {
      action: 11.5,
      minor: 13.0,
      moderate: 14.0,
      major: 15.0,
    },
  },
  services: {
    nwps_gauge_url: 'https://api.water.noaa.gov/nwps/v1/gauges/pvhm3',
    nwps_stageflow_url: 'https://api.water.noaa.gov/nwps/v1/gauges/pvhm3/stageflow',
    nwps_web_url: 'https://water.noaa.gov/gauges/pvhm3',
    coops_datagetter_url: 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter',
    coops_application: 'ptown-harbor-tools',
    observed_max_age_seconds: 1200,
    forecast_max_age_seconds: 21600,
    astronomical_max_age_seconds: 86400,
    poll_interval_ms: 600000,
    astronomical_horizon_days: 10,
  },
  time: {
    source_basis: 'UTC',
    display_timezone: 'America/New_York',
  },
  attribution: 'NOAA National Water Prediction Service (NWPS) and NOAA CO-OPS',
});

export const DAY_MS = 864e5;

export async function loadCatalogPin(fetchFn = globalThis.fetch, url = './catalog-pin.json') {
  if (typeof fetchFn !== 'function') {
    return { pin: FALLBACK_CATALOG_PIN, source: 'inline-fallback' };
  }
  try {
    const res = await fetchFn(url);
    if (!res || !res.ok) {
      return { pin: FALLBACK_CATALOG_PIN, source: 'inline-fallback' };
    }
    const parsed = await res.json();
    if (!parsed || parsed.consumer !== 'water' || !parsed.services || !parsed.station) {
      return { pin: FALLBACK_CATALOG_PIN, source: 'inline-fallback' };
    }
    return { pin: parsed, source: 'catalog-pin.json' };
  } catch {
    return { pin: FALLBACK_CATALOG_PIN, source: 'inline-fallback' };
  }
}

export function buildCoopsPredictionsUrl(pin, nowMs, tEndMs) {
  const pad = n => String(n).padStart(2, '0');
  const ymd = t => {
    const d = new Date(t);
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
  };
  const params = new URLSearchParams({
    product: 'predictions',
    application: pin.services.coops_application,
    station: pin.station.coops_station_id,
    datum: pin.station.datum,
    units: 'english',
    time_zone: 'gmt',
    format: 'json',
    begin_date: ymd(nowMs),
    end_date: ymd(tEndMs + DAY_MS),
  });
  return `${pin.services.coops_datagetter_url}?${params.toString()}`;
}

export function parseNwpsStageflow(gaugeJson, stageflowJson, pin, nowMs = Date.now()) {
  const threshold = pin?.station?.missing_stage_threshold ?? -900;
  const ok = d => d && typeof d.primary === 'number' && Number.isFinite(d.primary) && d.primary > threshold;
  const obRaw = Array.isArray(stageflowJson?.observed?.data) ? stageflowJson.observed.data : [];
  const fcRaw = Array.isArray(stageflowJson?.forecast?.data) ? stageflowJson.forecast.data : [];
  const ob = obRaw.filter(ok);
  const fcd = fcRaw.filter(ok);

  const cats = {};
  const gCats = gaugeJson?.flood?.categories;
  const fallbackCats = pin?.station?.flood_categories || {};
  for (const k of ['action', 'minor', 'moderate', 'major']) {
    if (gCats && gCats[k] && typeof gCats[k].stage === 'number' && gCats[k].stage > threshold) {
      cats[k] = gCats[k].stage;
    } else if (!gCats && typeof fallbackCats[k] === 'number') {
      cats[k] = fallbackCats[k];
    }
  }

  const obs = ob.map(d => [Date.parse(d.validTime), d.primary]).filter(p => Number.isFinite(p[0]));
  const fc = fcd.map(d => [Date.parse(d.validTime), d.primary]).filter(p => Number.isFinite(p[0]));
  const fcIssued = stageflowJson?.forecast?.issuedTime ? Date.parse(stageflowJson.forecast.issuedTime) : NaN;

  const latestObsMs = obs.length ? obs[obs.length - 1][0] : NaN;
  const obsAgeSec = Number.isFinite(latestObsMs) ? (nowMs - latestObsMs) / 1000 : Infinity;
  const fcAgeSec = Number.isFinite(fcIssued) ? (nowMs - fcIssued) / 1000 : Infinity;

  return {
    obs,
    fc,
    fcIssued,
    cats,
    obsStale: obsAgeSec > (pin?.services?.observed_max_age_seconds ?? 1200),
    fcStale: fcAgeSec > (pin?.services?.forecast_max_age_seconds ?? 21600),
  };
}

export function parseCoopsPredictions(predJson, nowMs, tEndMs) {
  const list = Array.isArray(predJson?.predictions) ? predJson.predictions : [];
  return list
    .map(d => [Date.parse(String(d.t).replace(' ', 'T') + ':00Z'), +d.v])
    .filter(p => p[0] >= nowMs && p[0] <= tEndMs && Number.isFinite(p[1]));
}

export function getLayoutConfig(width) {
  const narrow = width < 520;
  return {
    narrow,
    marginRight: narrow ? 8 : 74,
    showRightCategoryLabels: !narrow,
  };
}
