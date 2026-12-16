import { evalTideSurge, evalWind, FALLBACK_CATALOG_PIN } from './catalog.mjs';
import { LAT0, LON0, isInLocalDemCoverage, latLonToWorld } from './geo.js';

const RAD = Math.PI / 180;
const MB_TO_INHG = 0.029529983;

export function mbToInHg(mb) {
  return mb * MB_TO_INHG;
}

export function formatPressureDelta(delta3h) {
  if (delta3h === null || !Number.isFinite(delta3h)) {
    return '3h change: Unavailable (requires ≥ 3h history)';
  }
  const mb = Math.abs(delta3h) < 0.05 ? 0 : delta3h;
  const inHgRaw = mbToInHg(delta3h);
  const inHg = Math.abs(inHgRaw) < 0.005 ? 0 : inHgRaw;
  const mbStr = (mb > 0 ? '+' : '') + mb.toFixed(1);
  const inHgStr = (inHg > 0 ? '+' : '') + inHg.toFixed(2);
  return `3h change: ${mbStr} mb (${inHgStr} inHg)`;
}

export const WIND_MODELS = FALLBACK_CATALOG_PIN.simulation.models;

export const WAVE_COVERAGE_BOUNDS = Object.freeze({
  minLat: 22,
  maxLat: 58,
  minLon: -84,
  maxLon: -36,
});

export const WAVE_MODELS = {
  WW3: { id: 'WW3', name: 'NOAA WAVEWATCH III', shortName: 'WW3', color: '#0e7490' },
  WAM: { id: 'WAM', name: 'ECMWF WAM', shortName: 'WAM', color: '#2563eb' },
  GWAM: { id: 'GWAM', name: 'DWD GWAM', shortName: 'GWAM', color: '#9333ea' },
};

export const WAVE_MODEL_GUIDES = {
  WW3: {
    id: 'WW3',
    name: 'NOAA WAVEWATCH III (WW3)',
    shortName: 'WW3',
    source: 'NOAA / NCEP Marine Modeling and Analysis Branch (simulated scenario)',
    updateSchedule: '4× daily (00Z, 06Z, 12Z, 18Z) with ~3.5-hour synoptic latency',
    strengths:
      'Strong representation of US East Coast continental-shelf fetch, coastal wind-wave growth, and Cape Cod Bay wave-period transitions.',
    limitations:
      'Coarse regional/global grid spacing cannot resolve shelter behind the Provincetown East Breakwater, Long Point shoaling, or individual property wave exposure.',
  },
  WAM: {
    id: 'WAM',
    name: 'ECMWF WAM',
    shortName: 'WAM',
    source: 'European Centre for Medium-Range Weather Forecasts (simulated scenario)',
    updateSchedule: '2× daily (00Z, 12Z) coupled with IFS atmospheric winds',
    strengths:
      'Consistent North Atlantic swell propagation and directional spectrum balance during rapidly deepening coastal lows.',
    limitations:
      'Global/regional resolution smooths narrow peninsula geometry and cannot resolve harbor entrance diffraction, breakwater lee, or seawall overtopping.',
  },
  GWAM: {
    id: 'GWAM',
    name: 'DWD GWAM',
    shortName: 'GWAM',
    source: 'Deutscher Wetterdienst Global Wave Model (simulated scenario)',
    updateSchedule: '2× daily (00Z, 12Z) driven by ICON global winds',
    strengths:
      'Independent wind-forcing comparison against US and ECMWF runs, useful for spotting timing and swell-direction spread.',
    limitations:
      'Open-water regional output only; excludes local harbor bathymetry, breakwater protection, and parcel-level runup or overtopping.',
  },
};

const WAVE_MODEL_PARAMS = {
  WW3: { delay: 0.0, windScale: 1.0, swellScale: 1.0, periodBias: 0.0, dirShift: 0 },
  WAM: { delay: 0.75, windScale: 0.94, swellScale: 1.08, periodBias: 0.6, dirShift: -8 },
  GWAM: { delay: -0.5, windScale: 1.06, swellScale: 0.92, periodBias: -0.4, dirShift: 9 },
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, u) {
  return a + (b - a) * u;
}

function normalizeDeg(deg) {
  return ((Math.round(deg) % 360) + 360) % 360;
}

// Smooth piecewise storm track for Low center (t in hours 0..48)
function lowTrackPosition(u, modelOffsetLat, modelOffsetLon) {
  // Keyframes: t=0 Mid-Atlantic, t=12 Cape Cod Bay / Outer Cape, t=24 Gulf of Maine, t=48 Nova Scotia / North Atlantic
  const pts = [
    [0, 36.2, -74.8, 1001],
    [6, 38.9, -72.6, 994],
    [12, 41.9, -70.0, 986],
    [18, 43.4, -67.8, 987],
    [24, 44.6, -65.4, 989],
    [36, 45.9, -62.2, 992],
    [48, 46.8, -59.5, 995],
  ];
  const cu = clamp(u, -4, 52);
  if (cu <= pts[0][0]) {
    const f = (cu - pts[0][0]) / 6;
    return {
      lat: pts[0][1] + f * (pts[1][1] - pts[0][1]) + modelOffsetLat,
      lon: pts[0][2] + f * (pts[1][2] - pts[0][2]) + modelOffsetLon,
      mb: pts[0][3] + f * (pts[1][3] - pts[0][3]),
    };
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (cu <= b[0] || i === pts.length - 2) {
      const f = (cu - a[0]) / (b[0] - a[0]);
      return {
        lat: lerp(a[1], b[1], f) + modelOffsetLat,
        lon: lerp(a[2], b[2], f) + modelOffsetLon,
        mb: lerp(a[3], b[3], f),
      };
    }
  }
  const last = pts[pts.length - 1];
  return { lat: last[1] + modelOffsetLat, lon: last[2] + modelOffsetLon, mb: last[3] };
}

export function createSimulatedProvider(models = WIND_MODELS) {
  const getWaterLevel = evalTideSurge;
  const meta = { simulated: true, label: "Simulated weather, wave & water data", sourceNotice: "Fictional storm scenario" };

  function getPressureCenters(t, model = 'ECMWF') {
    const [delay, bias, shift] = models[model] || models.ECMWF;
    const u = t - delay;
    const modelOffsetLat = shift * 0.015;
    const modelOffsetLon = shift * 0.02;
    const low = lowTrackPosition(u, modelOffsetLat, modelOffsetLon);
    const lowMb = Math.round((low.mb - bias * 0.35) * 10) / 10;

    // Continental high building east behind the storm
    const highWestLat = lerp(43.2, 41.4, clamp(u / 48, 0, 1));
    const highWestLon = lerp(-82.5, -72.0, clamp(u / 48, 0, 1));
    const highWestMb = Math.round((1024 + 2.5 * Math.sin((u / 48) * Math.PI) + bias * 0.1) * 10) / 10;

    // Offshore Bermuda / North Atlantic high
    const highEastLat = lerp(32.8, 35.2, clamp(u / 48, 0, 1));
    const highEastLon = lerp(-54.5, -47.5, clamp(u / 48, 0, 1));
    const highEastMb = 1025.0;

    return [
      { id: 'L1', type: 'L', lat: low.lat, lon: low.lon, mb: lowMb, radiusDeg: 6.2 },
      { id: 'H1', type: 'H', lat: highWestLat, lon: highWestLon, mb: highWestMb, radiusDeg: 8.5 },
      { id: 'H2', type: 'H', lat: highEastLat, lon: highEastLon, mb: highEastMb, radiusDeg: 10.5 },
    ];
  }

  function getPressure(t, model = 'ECMWF', lat = LAT0, lon = LON0) {
    const centers = getPressureCenters(t, model);
    const base = 1014.5 - 0.12 * (lat - 40);
    let p = base;
    for (const c of centers) {
      const dLat = lat - c.lat;
      const dLon = (lon - c.lon) * Math.cos(clamp(c.lat, -70, 70) * RAD);
      const r2 = (dLat * dLat + dLon * dLon) / (c.radiusDeg * c.radiusDeg);
      const anomaly = c.mb - base;
      p += anomaly * Math.exp(-r2);
    }
    return p;
  }

  function getPressureReading(t, model = 'ECMWF', lat = LAT0, lon = LON0) {
    const mb = getPressure(t, model, lat, lon);
    const inHg = mbToInHg(mb);
    if (t < 3) {
      return {
        mb,
        inHg,
        delta3h: null,
        tendency: 'unavailable',
        tendencyLabel: 'Unavailable (needs 3h history)',
      };
    }
    const prevMb = getPressure(t - 3, model, lat, lon);
    const delta3h = mb - prevMb;
    let tendency = 'steady';
    let tendencyLabel = 'Steady';
    if (delta3h <= -3.0) {
      tendency = 'falling';
      tendencyLabel = 'Falling rapidly';
    } else if (delta3h <= -0.5) {
      tendency = 'falling';
      tendencyLabel = 'Falling';
    } else if (delta3h >= 3.0) {
      tendency = 'rising';
      tendencyLabel = 'Rising rapidly';
    } else if (delta3h >= 0.5) {
      tendency = 'rising';
      tendencyLabel = 'Rising';
    }
    return { mb, inHg, delta3h, tendency, tendencyLabel };
  }

  function getLowTrack(model = 'ECMWF') {
    const pts = [];
    for (let t = 0; t <= 48; t += 3) {
      const c = getPressureCenters(t, model)[0];
      pts.push({ t, lat: c.lat, lon: c.lon, mb: c.mb });
    }
    return pts;
  }

  function getWind(t, model = 'ECMWF', lat = LAT0, lon = LON0, worldPoint = null) {
    const [delay, bias, shift] = models[model] || models.ECMWF;
    const u = t - delay;
    const p = worldPoint || latLonToWorld(lat, lon);
    const distFt = Math.hypot(p.x, p.z);

    if (distFt < 25000) return evalWind(t, model, p, models);

    // Local Provincetown wind formula (preserved for harbor/town fidelity)
    const peak = Math.exp(-(((u - 9) / 8) ** 2));
    const lx = p.x / 3700;
    const lz = p.z / 3700;
    const localSpeed =
      10 +
      (24 + bias) * peak +
      3 * Math.sin(u * 0.55) +
      4 * Math.sin(lx + 0.6 * lz - u * 0.28) +
      3 * Math.cos(lz - lx * 0.5 + u * 0.45);
    const localDeg =
      95 +
      155 / (1 + Math.exp((13 - u) / 2.5)) +
      shift +
      12 * Math.sin(u / 4) +
      9 * Math.cos(lx + u * 0.2) +
      6 * Math.sin(lz);

    // Synoptic geostrophic/cyclonic circulation around pressure centers
    const dStep = 0.25;
    const dPdLon =
      (getPressure(t, model, lat, lon + dStep) - getPressure(t, model, lat, lon - dStep)) /
      (2 * dStep * Math.max(0.25, Math.cos(lat * RAD)));
    const dPdLat =
      (getPressure(t, model, lat + dStep, lon) - getPressure(t, model, lat - dStep, lon)) /
      (2 * dStep);

    // Geostrophic wind in NH: u_g ~ -dP/dlat, v_g ~ +dP/dlon, with ~18 deg surface cross-isobar inflow
    const gx = -dPdLat;
    const gz = dPdLon;
    const gradMag = Math.hypot(gx, gz);
    const inflowRad = 18 * RAD;
    // Rotate slightly toward low pressure
    const wx = gx * Math.cos(inflowRad) - gz * Math.sin(inflowRad);
    const wy = gx * Math.sin(inflowRad) + gz * Math.cos(inflowRad);
    // Meteorological "from" direction: vector (wx, wy) points toward (east, north)
    const towardDeg = (Math.atan2(wx, wy) / RAD + 360) % 360;
    const synopticFromDeg = (towardDeg + 180) % 360;
    const synopticSpeed = clamp(6 + gradMag * 12.5 + bias * 0.6, 3, 58);

    const blend = clamp((distFt - 25000) / 140000, 0, 1);
    // Shortest-angle interpolation
    const diff = ((((synopticFromDeg - localDeg) % 360) + 540) % 360) - 180;
    const speed = lerp(localSpeed, synopticSpeed, blend);
    const deg = localDeg + diff * blend;

    return {
      speed: Math.max(1, Math.round(speed)),
      deg: normalizeDeg(deg),
    };
  }

  function isInWaveCoverage(lat, lon) {
    return (
      lat >= WAVE_COVERAGE_BOUNDS.minLat &&
      lat <= WAVE_COVERAGE_BOUNDS.maxLat &&
      lon >= WAVE_COVERAGE_BOUNDS.minLon &&
      lon <= WAVE_COVERAGE_BOUNDS.maxLon
    );
  }

  function getWave(t, waveModel = 'WW3', lat = LAT0, lon = LON0, component = 'total', isLand = false) {
    if (!isInWaveCoverage(lat, lon)) {
      return { available: false, reason: 'Outside wave model coverage' };
    }
    if (isLand) {
      return {
        available: false,
        reason: 'Unavailable on land (regional models cannot resolve breakwater shelter or property exposure)',
      };
    }

    const params = WAVE_MODEL_PARAMS[waveModel] || WAVE_MODEL_PARAMS.WW3;
    const u = t - params.delay;

    // Smooth Gaussian bay/harbor sheltering compared to open Atlantic (avoids artificial bounding-box edges)
    const bayWeight = Math.exp(-(((lat - 41.88) / 0.22) ** 2 + ((lon + 70.30) / 0.30) ** 2));
    const harborWeight = Math.exp(-(((lat - 42.04) / 0.035) ** 2 + ((lon + 70.18) / 0.045) ** 2));
    const fetchFactor = clamp(1 - 0.28 * bayWeight - 0.28 * harborWeight, 0.52, 1.0);

    // Local wind forcing from storm
    const windAtPt = getWind(t - params.delay * 0.5, 'ECMWF', lat, lon);
    const stormPulse = Math.exp(-(((u - 11.5) / 8.5) ** 2));
    const spatialVar = 1 + 0.12 * Math.sin(lat * 0.4 + lon * 0.3);

    // Wind waves (wind sea): shorter period, aligned near local wind direction
    const windSeaHeight = clamp(
      (0.8 + 0.17 * windAtPt.speed * stormPulse + 0.06 * windAtPt.speed) *
        fetchFactor *
        params.windScale *
        spatialVar,
      0.4,
      18
    );
    const windSeaPeriod = clamp(3.6 + 0.42 * Math.sqrt(windSeaHeight * 3.28) + params.periodBias * 0.5, 3.5, 9.2);
    const windSeaFromDeg = normalizeDeg(windAtPt.deg + params.dirShift * 0.6);

    // Swell: longer period, propagating from SE/ESE storm fetch, peaking slightly after wind peak
    const swellPulse = Math.exp(-(((u - 14.5) / 10.5) ** 2));
    const swellAtten = clamp(1 - 0.45 * bayWeight - 0.35 * harborWeight, 0.38, 1.0);
    const swellHeight = clamp(
      (1.3 + 7.2 * swellPulse * (0.85 + 0.15 * Math.cos((lat - 41) * 0.25))) *
        swellAtten *
        params.swellScale,
      0.6,
      16
    );
    const swellPeriod = clamp(8.8 + 4.4 * swellPulse + params.periodBias, 8.0, 15.0);
    const swellFromDeg = normalizeDeg(122 + 24 * Math.sin(u / 14) + params.dirShift + (lon + 70) * 0.6);

    // Total significant wave height: sqrt(Hs_wind^2 + Hs_swell^2)
    const totalHeight = Math.hypot(windSeaHeight, swellHeight);
    const eWind = windSeaHeight * windSeaHeight;
    const eSwell = swellHeight * swellHeight;
    const eSum = eWind + eSwell || 1;
    const totalPeriod = (windSeaPeriod * eWind + swellPeriod * eSwell) / eSum;

    // Energy-weighted vector mean direction
    const wx = eWind * Math.sin(windSeaFromDeg * RAD) + eSwell * Math.sin(swellFromDeg * RAD);
    const wy = eWind * Math.cos(windSeaFromDeg * RAD) + eSwell * Math.cos(swellFromDeg * RAD);
    const totalFromDeg = normalizeDeg(Math.atan2(wx, wy) / RAD);

    const windSea = {
      heightFt: Math.round(windSeaHeight * 10) / 10,
      periodSec: Math.round(windSeaPeriod * 10) / 10,
      fromDeg: windSeaFromDeg,
      towardDeg: (windSeaFromDeg + 180) % 360,
    };
    const swell = {
      heightFt: Math.round(swellHeight * 10) / 10,
      periodSec: Math.round(swellPeriod * 10) / 10,
      fromDeg: swellFromDeg,
      towardDeg: (swellFromDeg + 180) % 360,
    };
    const total = {
      heightFt: Math.round(totalHeight * 10) / 10,
      periodSec: Math.round(totalPeriod * 10) / 10,
      fromDeg: totalFromDeg,
      towardDeg: (totalFromDeg + 180) % 360,
    };

    const chosen = component === 'wind' ? windSea : component === 'swell' ? swell : total;
    return {
      available: true,
      model: waveModel,
      component,
      heightFt: chosen.heightFt,
      periodSec: chosen.periodSec,
      fromDeg: chosen.fromDeg,
      towardDeg: chosen.towardDeg,
      windSea,
      swell,
      total,
    };
  }

  function getCoverage(lat, lon, x, z, isLand) {
    return {
      localDem: isInLocalDemCoverage(x, z),
      pressure: true,
      wind: true,
      wave: isInWaveCoverage(lat, lon) && !isLand,
      waveInDomain: isInWaveCoverage(lat, lon),
    };
  }

  return {
    meta,
    windModels: models,
    waveModels: WAVE_MODELS,
    waveModelGuides: WAVE_MODEL_GUIDES,
    getWaterLevel,
    getPressureCenters,
    getPressure,
    getPressureReading,
    getLowTrack,
    getWind,
    getWave,
    getCoverage,
  };
}
