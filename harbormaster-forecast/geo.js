// Conformal Mercator projection centered at Provincetown Harbor, scaled to US feet.
export const LAT0 = 42.0525;
export const LON0 = -70.1840;
export const R_FT = 20902231;
export const RAD = Math.PI / 180;
export const COS0 = Math.cos(LAT0 * RAD);
export const ASINH_TAN_LAT0 = Math.asinh(Math.tan(LAT0 * RAD));
export const FT_PER_NM = 6076.12;

export const LOCAL_BOUNDS = {
  minX: -20000,
  maxX: 12000,
  minZ: -14000,
  maxZ: 10000,
};

export const MAX_SCALE = 4;
// Minimum scale supports North Atlantic view (~24M ft wide on typical viewport)
export const WORLD_PAN_BOUNDS = {
  minLat: 18,
  maxLat: 62,
  minLon: -90,
  maxLon: -25,
};

export function clamp(val, lo, hi) {
  return Math.max(lo, Math.min(hi, val));
}

export function latLonToWorld(lat, lon) {
  const clampedLat = clamp(lat, -85, 85);
  const x = R_FT * COS0 * (lon - LON0) * RAD;
  const z = -R_FT * COS0 * (Math.asinh(Math.tan(clampedLat * RAD)) - ASINH_TAN_LAT0);
  return { x, z };
}

export function worldToLatLon(x, z) {
  const lon = LON0 + x / (R_FT * COS0) / RAD;
  const lat = Math.atan(Math.sinh(ASINH_TAN_LAT0 - z / (R_FT * COS0))) / RAD;
  return { lat, lon };
}

export function isInLocalDemCoverage(x, z) {
  return (
    x > LOCAL_BOUNDS.minX &&
    x < LOCAL_BOUNDS.maxX &&
    z > LOCAL_BOUNDS.minZ &&
    z < LOCAL_BOUNDS.maxZ
  );
}

export const VIEW_PRESETS = [
  {
    id: 'street',
    label: 'Commercial St',
    group: 'local',
    x: -260,
    z: -280,
    spanFt: 2400,
  },
  {
    id: 'town',
    label: 'Town',
    group: 'local',
    x: -4000,
    z: -2000,
    spanFt: 31900,
  },
  {
    id: 'harbor',
    label: 'Harbor',
    group: 'regional',
    centerLat: 42.04,
    centerLon: -70.18,
    spanFt: 55000,
  },
  {
    id: 'bay',
    label: 'Cape Cod Bay',
    group: 'regional',
    centerLat: 41.88,
    centerLon: -70.30,
    spanFt: 360000,
  },
  {
    id: 'new-england',
    label: 'New England',
    group: 'regional',
    centerLat: 42.4,
    centerLon: -70.2,
    spanFt: 2400000,
  },
  {
    id: 'northeast',
    label: 'Northeast',
    group: 'regional',
    centerLat: 41.2,
    centerLon: -71.5,
    spanFt: 5800000,
  },
  {
    id: 'north-atlantic',
    label: 'North Atlantic',
    group: 'regional',
    centerLat: 40.5,
    centerLon: -63.0,
    spanFt: 14500000,
  },
];

export function getPresetView(presetId, width, height) {
  const preset = VIEW_PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;
  let cx;
  let cz;
  if (typeof preset.x === 'number' && typeof preset.z === 'number') {
    cx = preset.x;
    cz = preset.z;
  } else {
    const pt = latLonToWorld(preset.centerLat, preset.centerLon);
    cx = pt.x;
    cz = pt.z;
  }
  const w = Math.max(1, width || 800);
  const h = Math.max(1, height || 420);
  let scale;
  if (preset.id === 'street') {
    scale = Math.min(w / 2400, h / 1200);
  } else if (preset.id === 'town') {
    scale = Math.max(w / 31900, h / 23900);
  } else {
    scale = Math.min(w / preset.spanFt, h / (preset.spanFt * 0.68));
  }
  return { cx, cz, scale, preset };
}

export function getMinScale(width, height) {
  const sw = latLonToWorld(WORLD_PAN_BOUNDS.minLat, WORLD_PAN_BOUNDS.minLon);
  const ne = latLonToWorld(WORLD_PAN_BOUNDS.maxLat, WORLD_PAN_BOUNDS.maxLon);
  const spanX = Math.abs(ne.x - sw.x);
  const spanZ = Math.abs(sw.z - ne.z);
  return Math.max((width || 800) / spanX, (height || 420) / spanZ);
}

export function clampView(cx, cz, scale, width, height) {
  const w = Math.max(1, width || 800);
  const h = Math.max(1, height || 420);
  const minScale = getMinScale(w, h);
  const nextScale = clamp(scale, minScale, MAX_SCALE);

  const sw = latLonToWorld(WORLD_PAN_BOUNDS.minLat, WORLD_PAN_BOUNDS.minLon);
  const ne = latLonToWorld(WORLD_PAN_BOUNDS.maxLat, WORLD_PAN_BOUNDS.maxLon);
  const halfW = w / 2 / nextScale;
  const halfH = h / 2 / nextScale;

  const minCx = sw.x + halfW;
  const maxCx = ne.x - halfW;
  const minCz = ne.z + halfH;
  const maxCz = sw.z - halfH;

  const nextCx = minCx <= maxCx ? clamp(cx, minCx, maxCx) : (sw.x + ne.x) / 2;
  const nextCz = minCz <= maxCz ? clamp(cz, minCz, maxCz) : (ne.z + sw.z) / 2;
  return { cx: nextCx, cz: nextCz, scale: nextScale };
}

export function formatScaleBar(scale) {
  const maxWidthFt = 100 / Math.max(scale, 1e-9);
  if (maxWidthFt < 5280) {
    const stepsFt = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
    const size = stepsFt.filter((n) => n * scale <= 100).pop() || 10;
    return { label: `${size} ft`, px: size * scale };
  }
  const stepsNm = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
  const nm = stepsNm.filter((n) => n * FT_PER_NM * scale <= 115).pop() || 1;
  return { label: `${nm} nm`, px: nm * FT_PER_NM * scale };
}

export function formatLatLon(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}°${ns}, ${Math.abs(lon).toFixed(3)}°${ew}`;
}
