export const FALLBACK_CATALOG_PIN = Object.freeze({
  schema_version: 1,
  consumer: "wind",
  release_version: "v1.0.0",
  canonical_edition: "2026-12-14.1",
  catalog_release_url: "https://github.com/Town-of-Provincetown/data-catalog/releases/tag/v1.0.0",
  synthetic: true,
  reads: [
    {
      id: "property.buildings",
      edition: "2026-12-14.1",
      sha256: "53a46f5f87cbecb4c274237d9576d34cf73fdc42139105f5f6aa25404d165281",
    },
    {
      id: "infrastructure.roads",
      edition: "2026-12-14.1",
    },
    {
      id: "flood.reach",
      edition: "2026-12-14.1",
      sha256: "dc0765a3b1d08ba82f593562f5b4ab7f13d5fb3b636790465198e33c35ad5677",
    },
    {
      id: "demo.wind-field",
      edition: "2026-12-14.1",
      sha256: "6429e3b9551535fa2ee246054150ac959a9bcbed90570eacb7eac60d29fb0663",
    },
    {
      id: "demo.tide-surge",
      edition: "2026-12-14.1",
      sha256: "67013533eb6efc7437e85059ae5270857b92f4c17e228408dc4c6d7ef2eee652",
    },
    {
      id: "demo.extra-water",
      edition: "2026-12-14.1",
      sha256: "a32eb6d5f35b42e7ea230d98b987ae573bf59965e73d82186591fe9074b74f8c",
    },
  ],
  spatial: {
    crs: "EPSG:2249",
    datum: "MLLW",
    datum_epoch: "1983-2001",
    local_datum_offset_ft: 5.462,
    frame_e0_ft: 1013485.78,
    frame_n0_ft: 2846356.57,
    grid: {
      width: 512,
      height: 384,
      scale_ft: 0.02,
      core_cell_ft: 31.25,
      town_cell_ft: 62.5,
      core_half_x_ft: 8000,
      core_half_z_ft: 6000,
      town_min_x_ft: -20000,
      town_min_z_ft: -14000,
    },
    datum_station: "NOAA NWPS PVHM3 / CO-OPS 8446121",
    orthometric_datum: "NAVD88",
    orthometric_epoch: "1988",
  },
  simulation: {
    synthetic: true,
    live_weather_active: false,
    default_address: "361 Commercial St",
    start_utc: "2026-12-14T05:00:00Z",
    display_timezone: "America/New_York",
    window_hours: 48,
    days: ['Mon, Dec 14', 'Tue, Dec 15', 'Wed, Dec 16'],
    models: {
      ECMWF: [0, 0, 0, '#008587'],
      GFS: [1.75, 5, 23, '#c44539'],
      HRRR: [-1.5, 3, -22, '#763cbb'],
      ICON: [0.75, -4, 12, '#165dc4'],
    },
  },
  map_client: {
    repository: "Town-of-Provincetown/data-catalog",
    commit: "73441213937b67326a81a56fb747ffd77b105b29",
    edition: "2026-12-16.8",
    manifest_sha256: "92ed1d9ae6872522f49f35a9209b9823110189ae5ac8d398552d09e1c839adab",
    renderer: "maplibre-gl@5.1.0",
    pmtiles: "pmtiles@4.2.1",
  },
  modules: {
    "maps/coords.mjs": {
      sha256: "e3ac3df8f03dddf092ecaac2865b9587985db7934441bacd8c1f767c8ad0157a",
      bytes: 24722,
    },
    "maps/resolver.mjs": {
      sha256: "39f5dc0494d2d86a5821caef581ff2cfc9e231aba5095b258dc5b1d877e5f3e4",
      bytes: 44968,
    },
    "maps/styles.mjs": {
      sha256: "e0d87f3c76ee0c87e28d40060aedade9cf10a98b0d1bfa041c338dc8a28cd6a5",
      bytes: 38168,
    },
    "maps/controls.mjs": {
      sha256: "97447101dff834a1b9ae52a23215026f4e3e2f899059d43496533a3155a4a127",
      bytes: 32637,
    },
    "maps/index.mjs": {
      sha256: "ed0fe0138d6f16ac318fe4d5fe1b77790317eabe47328c1bc5e095dde2108f55",
      bytes: 21079,
    },
    "maps/manifest.json": {
      sha256: "92ed1d9ae6872522f49f35a9209b9823110189ae5ac8d398552d09e1c839adab",
      bytes: 308053,
    },
    "maps/land-mask.mjs": {
      sha256: "1bd9c919f5a8c5d3583367970ad6e0e0a89bbfbca22ef1e9b1a6453f0620763a",
      bytes: 69752,
    },
    "maps/weather.mjs": {
      sha256: "8d8729ac4f03ab6a2ab035cc53d6280122853a8e2c175ab13e4229cf667dd37d",
      bytes: 28822,
    },
    "maps/flood.mjs": {
      sha256: "6a3ab1310d06dfef3cf7def8a6c7d780aa7374ddd46b705551ac7e64c4e6f28c",
      bytes: 11929,
    },
    "maps/buildings-index.json": {
      sha256: "c7743a4c791a78f8b3d1709a13d56130e9e603666a4216ff205302ccb28377f2",
      bytes: 1386011,
    },
  },
  attribution: "Town of Provincetown Harbor Tools / MacMillan Digital Twin (MassGIS footprints, roads, connected-water grids; synthetic weather & tide)",
  flood_grids: {
    "flood.reach-core": {
      edition: "2026-12-16.8",
      sha256: "5f7a0c7221976a7cfa9ca7f60b95b5b75f384f2369ad302375e457c28d02bd1a",
      bytes: 393216,
    },
    "flood.reach-town": {
      edition: "2026-12-16.8",
      sha256: "d3ba4d71a6bb7d6d0a31028a6d7071e48074f92c6c7e01e4da125433a3a3151e",
      bytes: 393216,
    },
    "flood.dem-core": {
      edition: "2026-12-16.8",
      sha256: "9c9434fc9c65c2909b7c27e562fd836c46458475b12ba23044ff129cf760dcdb",
      bytes: 393216,
    },
    "flood.dem-town": {
      edition: "2026-12-16.8",
      sha256: "1459e581091f82b89017e5dade1da1eaf73b57a96a8c0a6b0c3385c9db0cb94b",
      bytes: 393216,
    },
  },
});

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
    if (!parsed || parsed.consumer !== 'wind' || !parsed.spatial || !parsed.simulation) {
      return { pin: FALLBACK_CATALOG_PIN, source: 'inline-fallback' };
    }
    return { pin: parsed, source: 'catalog-pin.json' };
  } catch {
    return { pin: FALLBACK_CATALOG_PIN, source: 'inline-fallback' };
  }
}

export function evalWind(t, m, p, models = FALLBACK_CATALOG_PIN.simulation.models) {
  const [delay, bias, shift] = models[m];
  const u = t - delay;
  const peak = Math.exp(-(((u - 9) / 8) ** 2));
  const x = p.x / 3700;
  const z = p.z / 3700;
  const speed = 10 + (24 + bias) * peak + 3 * Math.sin(u * 0.55) + 4 * Math.sin(x + 0.6 * z - u * 0.28) + 3 * Math.cos(z - x * 0.5 + u * 0.45);
  const deg = 95 + 155 / (1 + Math.exp((13 - u) / 2.5)) + shift + 12 * Math.sin(u / 4) + 9 * Math.cos(x + u * 0.2) + 6 * Math.sin(z);
  return { speed: Math.max(1, Math.round(speed)), deg: Math.round(deg) };
}

export function evalTideSurge(t) {
  const height = 5.2 + 4.8 * Math.cos(((t - 10.75) * Math.PI) / 6.25);
  const surge = 0.38 + 2.05 * Math.exp(-(((t - 10) / 7) ** 2)) + 0.23 * Math.cos(t / 3);
  return { height, surge, total: height + surge };
}
