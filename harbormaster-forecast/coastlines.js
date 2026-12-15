// Regional coastlines, islands, and place labels for Cape Cod Bay, New England, Northeast, and North Atlantic.
// Coordinates are [lon, lat] in WGS84 degrees.

export const LAND_POLYGONS = [
  {
    id: 'us-mainland-east',
    name: 'North America East Coast',
    detail: 'regional',
    ring: [
      [-92.0, 24.5],
      [-81.8, 24.6],
      [-80.2, 25.8],
      [-80.0, 27.1],
      [-80.6, 28.5],
      [-81.4, 30.7],
      [-80.8, 32.1],
      [-79.3, 33.1],
      [-77.9, 34.0],
      [-76.0, 35.2],
      [-75.5, 35.8],
      [-75.9, 36.9],
      [-76.3, 37.2],
      [-76.4, 38.2],
      [-76.2, 39.4],
      [-75.5, 39.2],
      [-75.1, 38.8],
      [-74.8, 39.0],
      [-74.0, 40.4],
      [-74.0, 40.7],
      [-73.7, 40.9],
      [-72.9, 41.25],
      [-72.1, 41.35],
      [-71.5, 41.4],
      [-71.2, 41.5],
      [-70.92, 41.62],
      [-70.72, 41.70],
      [-70.64, 41.74],
      // Cape Cod peninsula (south shore -> outer cape -> Provincetown hook -> Cape Cod Bay)
      [-70.63, 41.65],
      [-70.66, 41.52],
      [-70.48, 41.58],
      [-70.28, 41.64],
      [-70.12, 41.66],
      [-69.96, 41.67],
      [-69.94, 41.78],
      [-69.96, 41.88],
      [-69.98, 41.96],
      [-70.04, 42.035],
      [-70.12, 42.075],
      [-70.21, 42.080],
      [-70.245, 42.063],
      [-70.228, 42.038],
      [-70.196, 42.021],
      [-70.170, 42.030],
      [-70.172, 42.033],
      [-70.198, 42.026],
      [-70.205, 42.040],
      [-70.188, 42.050],
      [-70.15, 42.055],
      [-70.11, 42.03],
      [-70.07, 41.99],
      [-70.03, 41.93],
      [-70.01, 41.88],
      [-69.99, 41.80],
      [-70.05, 41.77],
      [-70.15, 41.74],
      [-70.28, 41.72],
      [-70.38, 41.73],
      [-70.49, 41.77],
      // Continue north along Plymouth & Massachusetts Bay
      [-70.53, 41.85],
      [-70.66, 41.96],
      [-70.71, 42.10],
      [-70.90, 42.26],
      [-71.03, 42.35],
      [-70.96, 42.45],
      [-70.82, 42.55],
      [-70.62, 42.65],
      [-70.78, 42.75],
      [-70.81, 42.90],
      [-70.70, 43.07],
      [-70.42, 43.35],
      [-70.24, 43.66],
      [-69.85, 43.82],
      [-69.10, 44.05],
      [-68.60, 44.32],
      [-68.15, 44.38],
      [-67.45, 44.62],
      [-67.00, 44.88],
      [-66.40, 45.12],
      [-65.40, 45.45],
      [-64.50, 45.75],
      [-64.70, 46.10],
      [-64.95, 46.90],
      [-65.40, 47.75],
      [-64.40, 48.80],
      [-67.00, 49.00],
      [-69.00, 48.20],
      [-66.50, 50.20],
      [-61.50, 50.20],
      [-57.50, 51.40],
      [-55.70, 52.30],
      [-57.50, 54.00],
      [-60.50, 56.50],
      [-64.50, 60.00],
      [-92.0, 62.0],
      [-92.0, 24.5],
    ],
  },
  {
    id: 'long-island',
    name: 'Long Island',
    detail: 'regional',
    ring: [
      [-74.02, 40.58],
      [-73.75, 40.78],
      [-73.15, 40.92],
      [-72.25, 41.12],
      [-71.86, 41.07],
      [-72.40, 40.82],
      [-73.30, 40.63],
      [-74.02, 40.58],
    ],
  },
  {
    id: 'marthas-vineyard',
    name: "Martha's Vineyard",
    detail: 'cape',
    ring: [
      [-70.83, 41.34],
      [-70.72, 41.43],
      [-70.56, 41.46],
      [-70.45, 41.38],
      [-70.51, 41.34],
      [-70.68, 41.34],
      [-70.83, 41.34],
    ],
  },
  {
    id: 'nantucket',
    name: 'Nantucket',
    detail: 'cape',
    ring: [
      [-70.24, 41.28],
      [-70.12, 41.30],
      [-70.00, 41.34],
      [-69.97, 41.27],
      [-70.06, 41.24],
      [-70.20, 41.26],
      [-70.24, 41.28],
    ],
  },
  {
    id: 'nova-scotia',
    name: 'Nova Scotia',
    detail: 'regional',
    ring: [
      [-66.35, 43.80],
      [-65.70, 44.55],
      [-64.75, 45.05],
      [-64.35, 45.40],
      [-63.30, 45.40],
      [-62.40, 45.70],
      [-61.40, 45.65],
      [-60.70, 46.85],
      [-59.85, 46.05],
      [-61.00, 45.45],
      [-62.30, 44.95],
      [-63.60, 44.60],
      [-64.35, 44.15],
      [-65.35, 43.55],
      [-66.05, 43.45],
      [-66.35, 43.80],
    ],
  },
  {
    id: 'pei',
    name: 'Prince Edward Island',
    detail: 'regional',
    ring: [
      [-64.40, 46.50],
      [-63.60, 46.55],
      [-62.10, 46.45],
      [-62.00, 46.15],
      [-63.10, 46.10],
      [-64.30, 46.40],
      [-64.40, 46.50],
    ],
  },
  {
    id: 'newfoundland',
    name: 'Newfoundland',
    detail: 'regional',
    ring: [
      [-59.35, 47.60],
      [-58.40, 49.10],
      [-56.90, 50.80],
      [-55.40, 51.60],
      [-55.60, 50.10],
      [-54.10, 49.40],
      [-53.00, 48.50],
      [-52.65, 47.55],
      [-53.10, 46.65],
      [-54.20, 47.00],
      [-55.80, 46.90],
      [-57.50, 47.60],
      [-59.35, 47.60],
    ],
  },
  {
    id: 'greenland-south',
    name: 'Greenland',
    detail: 'regional',
    ring: [
      [-52.0, 62.5],
      [-43.0, 62.5],
      [-42.5, 60.2],
      [-43.9, 59.8],
      [-46.2, 60.5],
      [-49.5, 61.5],
      [-52.0, 62.5],
    ],
  },
  {
    id: 'bermuda',
    name: 'Bermuda',
    detail: 'regional',
    ring: [
      [-64.89, 32.27],
      [-64.75, 32.35],
      [-64.65, 32.38],
      [-64.70, 32.31],
      [-64.83, 32.24],
      [-64.89, 32.27],
    ],
  },
];

// Precompute bounding boxes for fast rejection in isRegionalLand
const POLYGON_BOUNDS = LAND_POLYGONS.map((poly) => {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of poly.ring) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return { poly, minLon, maxLon, minLat, maxLat };
});

export function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isRegionalLand(lat, lon) {
  for (let i = 0; i < POLYGON_BOUNDS.length; i++) {
    const b = POLYGON_BOUNDS[i];
    if (lon < b.minLon || lon > b.maxLon || lat < b.minLat || lat > b.maxLat) continue;
    if (pointInRing(lon, lat, b.poly.ring)) return true;
  }
  return false;
}

export const PLACE_LABELS = [
  { name: 'Provincetown', lat: 42.055, lon: -70.186, minSpanFt: 25000, maxSpanFt: 4500000, kind: 'town' },
  { name: 'Long Point', lat: 42.033, lon: -70.168, minSpanFt: 18000, maxSpanFt: 120000, kind: 'town' },
  { name: 'Race Point', lat: 42.063, lon: -70.243, minSpanFt: 18000, maxSpanFt: 120000, kind: 'town' },
  { name: 'Wellfleet', lat: 41.930, lon: -70.030, minSpanFt: 80000, maxSpanFt: 700000, kind: 'town' },
  { name: 'Plymouth', lat: 41.958, lon: -70.667, minSpanFt: 120000, maxSpanFt: 1400000, kind: 'town' },
  { name: 'Cape Cod Bay', lat: 41.88, lon: -70.30, minSpanFt: 80000, maxSpanFt: 1200000, kind: 'water' },
  { name: 'Boston', lat: 42.360, lon: -71.059, minSpanFt: 250000, maxSpanFt: 8500000, kind: 'city' },
  { name: 'Nantucket', lat: 41.283, lon: -70.099, minSpanFt: 200000, maxSpanFt: 3500000, kind: 'town' },
  { name: 'Portland', lat: 43.661, lon: -70.255, minSpanFt: 600000, maxSpanFt: 9500000, kind: 'city' },
  { name: 'New York', lat: 40.713, lon: -74.006, minSpanFt: 1000000, maxSpanFt: 18000000, kind: 'city' },
  { name: 'Halifax', lat: 44.649, lon: -63.575, minSpanFt: 1800000, maxSpanFt: 20000000, kind: 'city' },
  { name: 'Gulf of Maine', lat: 43.1, lon: -68.4, minSpanFt: 1500000, maxSpanFt: 12000000, kind: 'water' },
  { name: 'North Atlantic', lat: 39.0, lon: -60.0, minSpanFt: 6000000, maxSpanFt: 26000000, kind: 'water' },
];
