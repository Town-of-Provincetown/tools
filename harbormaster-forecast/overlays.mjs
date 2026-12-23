import { buildStyle } from './maps/styles.mjs';

// Group by catalog source and vector sublayer so style-specific IDs and labels stay together.
export const overlays = [
  ['roads', 'Local roads & paths', 'Lines and street names', 'MassGIS / Town', ['roads', 'trails']],
  [
    'pier',
    'Pier & structures',
    'Pier footprint and coastal edges',
    'Town',
    ['pier', 'coastal_structures'],
  ],
  [
    'buildings',
    'Buildings & parcels',
    'Footprints · inspect for parcel ID',
    'MassGIS',
    ['buildings'],
  ],
  [
    'aids',
    'Navigation aids',
    'Colored marks and labels · not for navigation',
    'USCG',
    ['nav_aids'],
  ],
  ['grass', 'Eelgrass', 'Green habitat areas', 'MassDEP', ['eelgrass']],
  [
    'shore',
    'Historic shorelines',
    '1933 amber · 1994 purple · 2018 blue · planning only',
    'CZM / USGS',
    ['historical_shorelines'],
  ],
  [
    'depth',
    'Bathymetry',
    'Darker blue is shallower · contours and soundings',
    'NOAA ENC',
    ['shoals', 'depare', 'drgare', 'depcnt', 'sndwav', 'soundg', 'sbdare'],
  ],
  [
    'sat',
    'Satellite imagery',
    'Regional mosaic',
    'NASA / EOX',
    ['imagery.satellite-gibs-bluemarble', 'imagery.satellite-eox-s2cloudless'],
  ],
  [
    'aerial',
    'MassGIS aerial',
    'Spring 2023 orthophotos',
    'MassGIS',
    ['imagery.aerial-massgis-2023'],
  ],
  [
    'relief',
    'Hillshade',
    'Shaded elevation · NAVD88',
    'Town topobathymetry',
    ['terrain.topobathy-hillshade', 'terrain.topobathy-terrarium'],
  ],
].map(([id, name, legend, source, keys]) => ({ id, name, legend, source, keys }));

export function groupsFor(style) {
  const { layers } = buildStyle(style);
  return overlays.flatMap((group) => {
    const members = layers.filter(
      (l) =>
        group.keys.includes(l['source-layer'] || l.source) &&
        l.source !== 'basemap.protomaps-new-england',
    );
    if (!members.length) return [];
    const min = Math.min(...members.map((l) => l.minzoom ?? 0));
    const max = Math.max(...members.map((l) => l.maxzoom ?? Infinity));
    const visible = members.some((l) => l.layout?.visibility !== 'none');
    return [{ ...group, members, min, max, visible }];
  });
}

export function decodeOverlays(value) {
  const state = new Map();
  for (const token of (value || '').split(',')) {
    const match = /^([a-z]+):([01]):(100|[1-9]?\d)$/.exec(token);
    if (match && overlays.some((o) => o.id === match[1])) {
      state.set(match[1], { visible: match[2] === '1', opacity: Number(match[3]) });
    }
  }
  return state;
}

export function applyGroup(map, group, state, health) {
  for (const layer of group.members) {
    if (!map.getLayer(layer.id)) continue;
    map.setLayoutProperty(layer.id, 'visibility', state.visible ? 'visible' : 'none');
    // Preserve the shared client's outage masking and scale original paint values.
    if (
      (health.imageryUnavailable && layer.type === 'raster' && group.id !== 'relief') ||
      (health.reliefUnavailable && group.id === 'relief')
    )
      continue;
    const property =
      layer.type === 'symbol'
        ? 'text-opacity'
        : layer.type === 'hillshade'
          ? 'hillshade-exaggeration'
          : layer.type + '-opacity';
    const base = layer.paint?.[property] ?? 1;
    if (typeof base === 'number')
      map.setPaintProperty(layer.id, property, (base * state.opacity) / 100);
  }
}

// Keep arbitrary feature properties and internal fields out of the generic inspector.
const publicFields = new Set(
  (
    'id name struct_id addr loc_id ground_navd88_ft deck_navd88_ft station_ft ' +
    'uscg_ll_nr characteristic color focal_navd88_ft survey_year datum_indicator planning_only ' +
    'DRVAL1 DRVAL2 VALDCO VALSOU'
  ).split(' '),
);
export function inspectionFields(props) {
  return Object.fromEntries(
    Object.entries(props).filter(
      ([k, v]) => publicFields.has(k) && ['number', 'string', 'boolean'].includes(typeof v),
    ),
  );
}

export function mountOverlays(params, assets) {
  const settings = decodeOverlays(params.get('overlays'));
  const list = document.getElementById('overlay-list');
  const status = document.getElementById('overlay-status');
  let map = null;
  const scales = [];
  function updateScale() {
    if (!map) return;
    const zoom = map.getZoom();
    for (const { group, label } of scales) {
      label.textContent = zoom < group.min ? 'Zoom in' : zoom >= group.max ? 'Zoom out' : '';
    }
  }
  function render(controller, style, redraw) {
    map = controller?.map;
    scales.length = 0;
    list.replaceChildren();
    status.textContent = map
      ? 'Opacity is relative to the original style. Zoom limits apply within source coverage.'
      : 'Catalog overlays require WebGL. The basic map and address search remain available.';
    if (!map) return;
    for (const group of groupsFor(style)) {
      const state = settings.get(group.id) || { visible: group.visible, opacity: 100 };
      const card = document.createElement('div');
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = state.visible;
      check.id = 'overlay-' + group.id;
      const scale = document.createElement('small');
      scales.push({ group, label: scale });
      label.append(check, group.name, scale);
      const legend = document.createElement('small');
      const range = group.max === Infinity ? group.min + '+' : group.min + '–' + (group.max - 1);
      legend.textContent = group.legend + ' · z' + range;

      const editions = new Set(
        group.members.map((l) => assets.find((a) => a.id === l.source)?.edition).filter(Boolean),
      );

      const sources = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = [group.source, ...editions].join(' · ');
      sources.append(title);
      for (const source of new Set(group.members.map((l) => l.source))) {
        const asset = assets.find((a) => a.id === source);
        const line = document.createElement('p');
        line.textContent = source + ' · ' + (asset?.rights?.attribution || 'See source manifest');
        sources.append(line);
      }
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.setAttribute('aria-label', group.name + ' opacity');
      slider.value = state.opacity;
      const percent = document.createElement('span');
      const update = () => {
        state.visible = check.checked;
        state.opacity = Number(slider.value);
        slider.disabled = !state.visible;
        percent.textContent = state.opacity + '%';
        slider.setAttribute('aria-valuetext', percent.textContent);
        applyGroup(map, group, state, controller.getState());
      };
      check.onchange = slider.oninput = () => {
        update();
        settings.set(group.id, state);
        if (group.id === 'buildings') redraw();
      };
      card.append(label, legend, slider, percent, sources);
      list.append(card);
      update();
    }
    updateScale();
  }
  function share(query) {
    if (settings.size)
      query.set(
        'overlays',
        [...settings].map(([id, s]) => id + ':' + Number(s.visible) + ':' + s.opacity).join(','),
      );
  }
  render(null);
  return { render, updateScale, share, reset(value) {
    settings.clear();
    for (const [key, item] of decodeOverlays(value)) settings.set(key, item);
  }, visible: (id) => settings.get(id)?.visible !== false };
}
