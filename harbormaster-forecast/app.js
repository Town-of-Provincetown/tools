import { loadCatalogPin } from './catalog.mjs';
import { loadLocalData } from './local-data.js';
import {
  LOCAL_BOUNDS,
  clamp,
  clampView,
  formatLatLon,
  formatScaleBar,
  getPresetView,
  isInLocalDemCoverage,
  latLonToWorld,
  worldToLatLon,
} from './geo.js';
import { LAND_POLYGONS, PLACE_LABELS, isRegionalLand } from './coastlines.js';
import { extractIsobars } from './contours.js';
import {
  WAVE_COVERAGE_BOUNDS,
  createSimulatedProvider,
  formatPressureDelta,
  mbToInHg,
} from './provider.js';

const el = (id) => document.getElementById(id);
const slider = el('scrub');
const chart = el('chart');
const RAD = Math.PI / 180;

const { pin } = await loadCatalogPin();
const provider = createSimulatedProvider(pin.simulation.models);
const data = await loadLocalData();

const decodeGrid = (k) =>
  new Int16Array(Uint8Array.from(atob(data[k]), (c) => c.charCodeAt(0)).buffer);
const core = decodeGrid('core');
const town = decodeGrid('town');

function reach(x, z) {
  const fine = Math.abs(x) < 7984 && Math.abs(z) < 5984;
  const g = fine ? core : town;
  const cell = fine ? 31.25 : 62.5;
  const u = (x + (fine ? 8000 : 20000)) / cell - 0.5;
  const v = (z + (fine ? 6000 : 14000)) / cell - 0.5;
  if (u < 0 || v < 0 || u >= 511 || v >= 383) return NaN;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = u - i;
  const b = v - j;
  const k = j * 512 + i;
  return pin.spatial.local_datum_offset_ft + pin.spatial.grid.scale_ft * ((1 - b) * ((1 - a) * g[k] + a * g[k + 1]) + b * ((1 - a) * g[k + 512] + a * g[k + 513]));
}

function perimeter(b) {
  let level = Infinity;
  b.ring.forEach(([x, z], i) => {
    const [u, v] = b.ring[(i + 1) % b.ring.length];
    const n = Math.max(1, Math.ceil(Math.hypot(x - u, z - v) / 5));
    for (let j = 0; j < n; j++) {
      level = Math.min(level, reach(x + ((u - x) * j) / n, z + ((v - z) * j) / n));
    }
  });
  return level;
}

function shape(points) {
  const path = new Path2D();
  for (const [x, z] of points) path.lineTo(x, z);
  return path;
}

const homes = data.homes.map(([id, addr, x, z, ring]) => {
  const path = shape(ring);
  path.closePath();
  return {
    id,
    addr,
    x,
    z,
    ring,
    path,
    r: Math.max(...ring.map(([a, b]) => Math.hypot(a - x, b - z))),
  };
});

const roads = data.roads.map(([name, width, pts]) => ({
  name,
  width,
  path: shape(pts),
  pts,
}));

// Precompute regional land Path2Ds in world coordinates
const landShapes = LAND_POLYGONS.map((poly) => ({
  ...poly,
  path: shape(poly.ring.map(([lon, lat]) => {
    const p = latLonToWorld(lat, lon);
    return [p.x, p.z];
  })),
}));
landShapes.forEach((l) => l.path.closePath());

// Forecast & UI state
let hours = 24;
let start = 0;
let time = 10.75;
let selected = homes.find((b) => b.addr === pin.simulation.default_address) || homes[0];
let lastProperty = selected;
let point = { x: selected.x, z: selected.z };

let activeLayer = 'wind'; // 'wind' | 'water' | 'pressure' | 'waves' | 'combined'
let activePreset = 'street';
function setActivePreset(id) {
  activePreset = id;
  document.querySelectorAll('[data-preset]').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.preset === id))
  );
}
const combinedOverlays = { wind: true, water: true, pressure: true, waves: false };
let windIsobars = false;
const pressureOpts = { shading: true, interval: 4, track: true };
let waveComponent = 'total'; // 'total' | 'wind' | 'swell'

let windOrder = Object.keys(provider.windModels);
let enabledWind = new Set(windOrder);
const activeWind = () => windOrder.filter((m) => enabledWind.has(m));

let waveOrder = Object.keys(provider.waveModels);
let enabledWave = new Set(waveOrder);
const activeWave = () => waveOrder.filter((m) => enabledWave.has(m));

const day = (t) => pin.simulation.days[Math.floor(t / 24)] || 'Wed, Dec 16';
const clock = (t, short = false) =>
  (Math.floor(t) % 12 || 12) +
  (short ? '' : ':' + String(Math.round(t * 60) % 60).padStart(2, '0')) +
  (t % 24 < 12 ? ' AM' : ' PM');
const bearing = (d) =>
  ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][
    Math.round(((d % 360) + 360) % 360 / 22.5) % 16
  ];

const base = el('base');
const flow = el('flow');
const barbs = el('barbs');
const ctx = base.getContext('2d');
const fx = flow.getContext('2d');
const bc = barbs.getContext('2d');

let W = 0;
let H = 0;
let cx = point.x + 100;
let cz = point.z + 45;
let scale = 0.78;
let terrain = null;
let lastContourCount = 0;

const screen = (x, z) => [(x - cx) * scale + W / 2, (z - cz) * scale + H / 2];
const world = (a, b) => ({ x: cx + (a - W / 2) / scale, z: cz + (b - H / 2) / scale });

// Color ramps
const windRamp = [
  [72, 85, 190],
  [9, 142, 208],
  [16, 181, 137],
  [255, 192, 60],
  [238, 82, 67],
  [172, 37, 137],
];
function windColor(s) {
  const n = clamp(s / 10, 0, 5);
  const i = Math.min(4, Math.floor(n));
  return 'rgb(' + windRamp[i].map((v, k) => Math.round(v + (n - i) * (windRamp[i + 1][k] - v))).join(',') + ')';
}

const waveRamp = [
  [12, 59, 94],
  [14, 116, 144],
  [20, 184, 166],
  [245, 158, 11],
  [234, 88, 12],
  [185, 28, 28],
];
function waveColor(ft) {
  const n = clamp(ft / 3, 0, 5);
  const i = Math.min(4, Math.floor(n));
  return 'rgb(' + waveRamp[i].map((v, k) => Math.round(v + (n - i) * (waveRamp[i + 1][k] - v))).join(',') + ')';
}

function pressureColor(mb) {
  // 984 mb (deep blue-indigo) -> 1012 mb (neutral slate) -> 1028 mb (warm amber-tan)
  const t = clamp((mb - 984) / 44, 0, 1);
  if (t < 0.5) {
    const u = t * 2;
    const r = Math.round(52 + u * (190 - 52));
    const g = Math.round(78 + u * (212 - 78));
    const b = Math.round(168 + u * (224 - 168));
    return `rgb(${r},${g},${b})`;
  }
  const u = (t - 0.5) * 2;
  const r = Math.round(190 + u * (229 - 190));
  const g = Math.round(212 + u * (196 - 212));
  const b = Math.round(224 + u * (150 - 224));
  return `rgb(${r},${g},${b})`;
}

// Layer visibility helpers
const showWindLayer = () => activeLayer === 'wind' || (activeLayer === 'combined' && combinedOverlays.wind);
const showWaterLayer = () => activeLayer === 'water' || (activeLayer === 'combined' && combinedOverlays.water);
const showPressureContours = () =>
  activeLayer === 'pressure' ||
  (activeLayer === 'wind' && windIsobars) ||
  (activeLayer === 'combined' && combinedOverlays.pressure);
const showPressureShading = () =>
  (activeLayer === 'pressure' && pressureOpts.shading) ||
  (activeLayer === 'combined' && combinedOverlays.pressure && !combinedOverlays.wind && !combinedOverlays.waves);
const showWaveLayer = () => activeLayer === 'waves' || (activeLayer === 'combined' && combinedOverlays.waves);

function buildIsobarIntervalSelect() {
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', 'Isobar interval');
  for (const iv of [2, 4, 8]) {
    const opt = document.createElement('option');
    opt.value = String(iv);
    opt.textContent = `${iv} mb isobars`;
    if (pressureOpts.interval === iv) opt.selected = true;
    sel.append(opt);
  }
  sel.onchange = () => {
    pressureOpts.interval = +sel.value;
    update();
  };
  return sel;
}

function renderLayerOptions() {
  const container = el('layer-options');
  container.replaceChildren();

  if (activeLayer === 'wind') {
    const lbl = document.createElement('label');
    lbl.className = 'chip-check';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = windIsobars;
    cb.onchange = () => {
      windIsobars = cb.checked;
      renderLayerOptions();
      update();
    };
    lbl.append(cb, 'Pressure isobars');
    container.append(lbl);
    if (windIsobars) {
      container.append(buildIsobarIntervalSelect());
    }
  } else if (activeLayer === 'water') {
    const note = document.createElement('span');
    note.className = 'muted';
    note.textContent = 'MacMillan DEM inundation shown inside local harbor coverage';
    container.append(note);
  } else if (activeLayer === 'pressure') {
    const shLbl = document.createElement('label');
    shLbl.className = 'chip-check';
    const shCb = document.createElement('input');
    shCb.type = 'checkbox';
    shCb.checked = pressureOpts.shading;
    shCb.onchange = () => {
      pressureOpts.shading = shCb.checked;
      update();
    };
    shLbl.append(shCb, 'Shading');

    const trLbl = document.createElement('label');
    trLbl.className = 'chip-check';
    const trCb = document.createElement('input');
    trCb.type = 'checkbox';
    trCb.checked = pressureOpts.track;
    trCb.onchange = () => {
      pressureOpts.track = trCb.checked;
      update();
    };
    trLbl.append(trCb, 'Storm track');

    container.append(shLbl, buildIsobarIntervalSelect(), trLbl);
  } else if (activeLayer === 'waves') {
    container.append(buildWaveComponentPicker());
    const guideBtn = document.createElement('button');
    guideBtn.type = 'button';
    guideBtn.textContent = 'Wave model guide';
    guideBtn.onclick = () => openWaveGuide(activeWave()[0]);
    container.append(guideBtn);
  } else if (activeLayer === 'combined') {
    const items = [
      ['wind', 'Wind'],
      ['water', 'Water'],
      ['pressure', 'Pressure'],
      ['waves', 'Waves'],
    ];
    for (const [key, label] of items) {
      const lbl = document.createElement('label');
      lbl.className = 'chip-check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = combinedOverlays[key];
      cb.onchange = () => {
        combinedOverlays[key] = cb.checked;
        renderLayerOptions();
        update();
      };
      lbl.append(cb, label);
      container.append(lbl);
    }
    if (combinedOverlays.pressure) {
      container.append(buildIsobarIntervalSelect());
    }
    if (combinedOverlays.waves) {
      container.append(buildWaveComponentPicker());
    }
  }
}

function buildWaveComponentPicker() {
  const wrap = document.createElement('div');
  wrap.className = 'bar-group';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Wave component');
  const comps = [
    ['total', 'Total'],
    ['wind', 'Wind waves'],
    ['swell', 'Swell'],
  ];
  for (const [val, text] of comps) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.setAttribute('aria-pressed', String(waveComponent === val));
    btn.onclick = () => {
      waveComponent = val;
      renderLayerOptions();
      modelList();
      update();
    };
    wrap.append(btn);
  }
  return wrap;
}

function renderLegend() {
  const bar = el('legend-bar');
  bar.replaceChildren();

  if (showWindLayer()) {
    bar.insertAdjacentHTML(
      'beforeend',
      `<b>Wind (kt)</b><div class="scale"><span>0</span><span>10</span><span>20</span><span>30</span><span>40</span><span>50+</span></div><span>Barbs point upwind · White streaks move downwind</span>`
    );
  }
  if (showWaveLayer()) {
    const outCov = `<span><i style="background:#2c3e4c;border:1px dashed #94a3b8"></i>Outside model coverage</span>`;
    if (showWindLayer()) {
      bar.insertAdjacentHTML(
        'beforeend',
        `<b>Waves (ft)</b><span><i style="background:#06b6d4"></i>Crests &amp; arrow show travel direction (toward · color shading uses Wind)</span>${outCov}`
      );
    } else {
      bar.insertAdjacentHTML(
        'beforeend',
        `<b>Waves Hs (ft)</b><div class="wave-scale"><span>0</span><span>3</span><span>6</span><span>9</span><span>12</span><span>15+</span></div><span><i style="background:#06b6d4"></i>Crests &amp; arrow show travel direction (toward)</span>${outCov}`
      );
    }
  }
  if (showPressureContours() || showPressureShading()) {
    const scaleHtml = showPressureShading()
      ? `<div class="pressure-scale"><span>984</span><span>998</span><span>1012</span><span>1020</span><span>1028</span></div>`
      : '';
    const contourHtml = showPressureContours()
      ? `<span><i style="width:18px;height:0;border-top:2px solid #1b364a"></i>Isobars (${pressureOpts.interval} mb)</span><span><b style="color:#b91c1c">L</b> Low · <b style="color:#1d4ed8">H</b> High</span>`
      : '';
    bar.insertAdjacentHTML(
      'beforeend',
      `<b>Pressure (mb / hPa)</b>${scaleHtml}${contourHtml}`
    );
  }
  if (showWaterLayer()) {
    const localNote = scale <= 0.025 ? '<span>Local DEM shown inside harbor box</span>' : '';
    bar.insertAdjacentHTML(
      'beforeend',
      `<b>Water (local DEM, ft MLLW)</b><span><i style="background:#e3bd80"></i>Exposed flats</span><span><i style="background:#12e3ee"></i>Extra water scenario</span>${localNote}`
    );
  }
  if (!bar.children.length) {
    bar.insertAdjacentHTML(
      'beforeend',
      `<span class="muted">No map overlays selected — check an overlay above.</span>`
    );
  }
}

const raster = document.createElement('canvas');
const rc = raster.getContext('2d');
const field = document.createElement('canvas');
const fc = field.getContext('2d');
field.width = 64;
field.height = 38;

function move() {
  const next = clampView(cx, cz, scale, W, H);
  cx = next.cx;
  cz = next.cz;
  scale = next.scale;
  terrain = null;
  drawMap();
  renderLegend();
}

function zoom(f, a = W / 2, b = H / 2) {
  setActivePreset(null);
  const p = world(a, b);
  const nextScale = clampView(cx, cz, scale * f, W, H).scale;
  scale = nextScale;
  cx = p.x - (a - W / 2) / scale;
  cz = p.z - (b - H / 2) / scale;
  move();
}

function locate(x, z, s) {
  cx = x;
  cz = z;
  scale = s;
  move();
}

for (const btn of document.querySelectorAll('[data-preset]')) {
  btn.onclick = () => {
    setActivePreset(btn.dataset.preset);
    const view = getPresetView(btn.dataset.preset, W, H);
    if (view) locate(view.cx, view.cz, view.scale);
  };
}

for (const btn of document.querySelectorAll('[data-layer]')) {
  btn.onclick = () => {
    activeLayer = btn.dataset.layer;
    document.querySelectorAll('[data-layer]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b === btn))
    );
    renderLayerOptions();
    update();
  };
}

el('focus').onclick = () => {
  setActivePreset(null);
  const target = selected || point;
  const s = isInLocalDemCoverage(target.x, target.z)
    ? Math.min(W / 420, H / 340)
    : Math.max(scale, Math.min(W / 320000, H / 220000));
  locate(target.x, target.z, s);
};
el('plus').onclick = () => zoom(1.6);
el('minus').onclick = () => zoom(1 / 1.6);

function terrainImage(level, extra, showInundation) {
  const w = raster.width;
  const h = raster.height;
  if (!w || !h) return;
  if (!terrain) {
    terrain = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const p = world(((i + 0.5) * W) / w, ((j + 0.5) * H) / h);
        terrain[j * w + i] = reach(p.x, p.z);
      }
    }
  }
  const img = rc.createImageData(w, h);
  const pixels = new Uint32Array(img.data.buffer);
  for (let i = 0; i < pixels.length; i++) {
    const v = terrain[i];
    if (!isFinite(v)) {
      pixels[i] = 0x00000000; // transparent outside local DEM
    } else if (showInundation) {
      pixels[i] = v <= level ? 0x151a100c : v <= level + extra ? 0xf7eee310 : v <= 10 ? 0xf580bde3 : 0xdbdfece6;
    } else {
      pixels[i] = v <= 5.2 ? 0x00000000 : 0x88dfece6;
    }
  }
  rc.putImageData(img, 0, 0);

  // Clip strictly to LOCAL_BOUNDS so local raster never leaks outside coverage
  const [x0, z0] = screen(LOCAL_BOUNDS.minX, LOCAL_BOUNDS.minZ);
  const [x1, z1] = screen(LOCAL_BOUNDS.maxX, LOCAL_BOUNDS.maxZ);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, z0, x1 - x0, z1 - z0);
  ctx.clip();
  ctx.drawImage(raster, 0, 0, W, H);
  ctx.restore();
}

function drawMap() {
  if (!W || !H) return;
  const mWind = activeWind()[0];
  const mWave = activeWave()[0];

  // 1. Ocean base fill
  ctx.fillStyle = '#133a4f';
  ctx.fillRect(0, 0, W, H);

  // 2. Scalar field shading
  if (showWindLayer()) {
    for (let i = 0; i < 64; i++) {
      for (let j = 0; j < 38; j++) {
        const p = world(((i + 0.5) * W) / 64, ((j + 0.5) * H) / 38);
        const { lat, lon } = worldToLatLon(p.x, p.z);
        fc.fillStyle = windColor(provider.getWind(time, mWind, lat, lon, p).speed);
        fc.fillRect(i, j, 1, 1);
      }
    }
    ctx.drawImage(field, 0, 0, W, H);
  } else if (showWaveLayer()) {
    for (let i = 0; i < 64; i++) {
      for (let j = 0; j < 38; j++) {
        const p = world(((i + 0.5) * W) / 64, ((j + 0.5) * H) / 38);
        const { lat, lon } = worldToLatLon(p.x, p.z);
        const wv = provider.getWave(time, mWave, lat, lon, waveComponent, false);
        fc.fillStyle = wv.available ? waveColor(wv.heightFt) : '#2c3e4c';
        fc.fillRect(i, j, 1, 1);
      }
    }
    ctx.drawImage(field, 0, 0, W, H);
  } else if (showPressureShading()) {
    for (let i = 0; i < 64; i++) {
      for (let j = 0; j < 38; j++) {
        const p = world(((i + 0.5) * W) / 64, ((j + 0.5) * H) / 38);
        const { lat, lon } = worldToLatLon(p.x, p.z);
        fc.fillStyle = pressureColor(provider.getPressure(time, mWind, lat, lon));
        fc.fillRect(i, j, 1, 1);
      }
    }
    ctx.drawImage(field, 0, 0, W, H);
  }

  // 3. Regional land polygons (masks wave shading over land)
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cz);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const landFill = showWaveLayer() ? '#d7e0dc' : showWindLayer() || showPressureShading() ? '#dde6e2cc' : '#dce5e1';
  ctx.fillStyle = landFill;
  ctx.strokeStyle = '#537280';
  ctx.lineWidth = Math.max(0.8 / scale, 0.5);
  for (const l of landShapes) {
    ctx.fill(l.path);
    ctx.stroke(l.path);
  }
  ctx.restore();

  if (showWaveLayer()) {
    drawWaveCoverageMask();
  }

  // 4. Local MacMillan DEM, roads, and buildings (only when local bounds intersect viewport)
  const [lx0, lz0] = screen(LOCAL_BOUNDS.minX, LOCAL_BOUNDS.minZ);
  const [lx1, lz1] = screen(LOCAL_BOUNDS.maxX, LOCAL_BOUNDS.maxZ);
  const localVisible = lx1 > 0 && lx0 < W && lz1 > 0 && lz0 < H;

  if (localVisible && (showWaterLayer() || scale > 0.025)) {
    terrainImage(provider.getWaterLevel(time).total, +el('extra').value, showWaterLayer());
  }

  let roadLabel = null;
  if (localVisible && scale > 0.03) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cz);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    let best = Infinity;
    for (const { path, name, width, pts } of roads) {
      const commercial = name === 'Commercial Street';
      ctx.lineWidth = Math.max(0.65 / scale, width * 0.76);
      ctx.strokeStyle = commercial ? '#fff7d9' : '#ffffffcb';
      ctx.stroke(path);
      if (commercial) {
        for (let i = 1; i < pts.length; i++) {
          const [x, z] = pts[i];
          const [u, v] = pts[i - 1];
          const d = Math.hypot(x - cx, z - cz);
          if (d < best) {
            best = d;
            roadLabel = [x, z, Math.atan2(z - v, x - u)];
          }
        }
      }
    }
    if (scale > 0.055) {
      ctx.lineWidth = 0.7 / scale;
      for (const b of homes) {
        if (Math.abs(b.x - cx) > W / 2 / scale + b.r || Math.abs(b.z - cz) > H / 2 / scale + b.r) continue;
        ctx.fillStyle = '#324b5cbb';
        ctx.fill(b.path);
        if (scale > 0.13) {
          ctx.strokeStyle = '#ffffffcb';
          ctx.stroke(b.path);
        }
      }
      if (selected) {
        ctx.fillStyle = '#ffdb58';
        ctx.fill(selected.path);
        ctx.strokeStyle = '#102c45';
        ctx.lineWidth = 2 / scale;
        ctx.stroke(selected.path);
      }
    }
    ctx.restore();
  } else if (localVisible && lx1 - lx0 > 18) {
    // Subtle local DEM coverage box at regional zoom
    ctx.save();
    ctx.strokeStyle = '#ffffff70';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.strokeRect(lx0, lz0, lx1 - lx0, lz1 - lz0);
    ctx.restore();
  }

  if (roadLabel && scale > 0.085) {
    let [x, z, a] = roadLabel;
    if (Math.cos(a) < 0) a += Math.PI;
    ctx.save();
    ctx.translate(...screen(x, z));
    ctx.rotate(a);
    ctx.textAlign = 'center';
    ctx.font = '600 12px system-ui';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fff9e8';
    ctx.fillStyle = '#394752';
    ctx.strokeText('Commercial Street', 0, 4);
    ctx.fillText('Commercial Street', 0, 4);
    ctx.restore();
  }

  // 5. Regional place labels
  const spanFt = W / scale;
  ctx.save();
  ctx.textAlign = 'center';
  for (const pl of PLACE_LABELS) {
    if (spanFt < pl.minSpanFt || spanFt > pl.maxSpanFt) continue;
    const wp = latLonToWorld(pl.lat, pl.lon);
    const [sx, sy] = screen(wp.x, wp.z);
    if (sx < -40 || sx > W + 40 || sy < -20 || sy > H + 20) continue;
    ctx.font = pl.kind === 'water' ? 'italic 600 11px system-ui' : '600 11px system-ui';
    ctx.lineWidth = 3;
    ctx.strokeStyle = pl.kind === 'water' ? '#0e2d3fcc' : '#f4f8facc';
    ctx.fillStyle = pl.kind === 'water' ? '#cfe8f3' : '#183749';
    ctx.strokeText(pl.name, sx, sy);
    ctx.fillText(pl.name, sx, sy);
  }
  ctx.restore();

  // 6. Pressure isobars, storm track, and H/L centers
  lastContourCount = 0;
  if (showPressureContours()) {
    drawPressureOverlay(mWind);
  }

  // Caption
  const activeModel = activeLayer === 'waves' ? mWave : mWind;
  const ptLL = worldToLatLon(point.x, point.z);
  const pRead = provider.getPressureReading(time, mWind, ptLL.lat, ptLL.lon);
  const contourNote =
    showPressureContours() && lastContourCount === 0 ? ' · No isobar in view (point reading active)' : '';
  el('caption').textContent = `${activeModel} · ${clock(time)} ET · ${provider
    .getWaterLevel(time)
    .total.toFixed(1)} ft · ${pRead.mb.toFixed(1)} mb${contourNote}`;

  drawBarbs();
  particles(0);
}

function drawWaveCoverageMask() {
  const sw = latLonToWorld(WAVE_COVERAGE_BOUNDS.minLat, WAVE_COVERAGE_BOUNDS.minLon);
  const ne = latLonToWorld(WAVE_COVERAGE_BOUNDS.maxLat, WAVE_COVERAGE_BOUNDS.maxLon);
  const [sx0, sy0] = screen(sw.x, sw.z);
  const [sx1, sy1] = screen(ne.x, ne.z);
  const left = Math.min(sx0, sx1);
  const right = Math.max(sx0, sx1);
  const top = Math.min(sy0, sy1);
  const bottom = Math.max(sy0, sy1);

  if (left <= 0 && top <= 0 && right >= W && bottom >= H) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
  ctx.clip('evenodd');
  ctx.fillStyle = 'rgba(22, 40, 54, 0.52)';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let d = -H; d < W + H; d += 14) {
    ctx.moveTo(d, 0);
    ctx.lineTo(d + H, H);
  }
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
  ctx.setLineDash([]);

  const strips = [
    { x: 0, y: 0, w: Math.min(W, left), h: H },
    { x: Math.max(0, right), y: 0, w: Math.max(0, W - right), h: H },
    { x: 0, y: 0, w: W, h: Math.min(H, top) },
    { x: 0, y: Math.max(0, bottom), w: W, h: Math.max(0, H - bottom) },
  ];
  let best = strips[0];
  for (const s of strips) {
    if (s.w * s.h > best.w * best.h) best = s;
  }
  if (best.w >= 110 && best.h >= 30) {
    const cxLbl = best.x + best.w / 2;
    const cyLbl = best.y + best.h / 2;
    ctx.font = '600 11px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = best.w >= 180 ? ['Outside wave model coverage'] : ['Outside wave', 'model coverage'];
    lines.forEach((line, idx) => {
      const ly = cyLbl + (idx - (lines.length - 1) / 2) * 14;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0f2534ee';
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeText(line, cxLbl, ly);
      ctx.fillText(line, cxLbl, ly);
    });
  }
  ctx.restore();
}

function drawPressureOverlay(mWind) {
  if (pressureOpts.track && activeLayer === 'pressure') {
    const track = provider.getLowTrack(mWind);
    ctx.save();
    ctx.beginPath();
    track.forEach((pt, idx) => {
      const wp = latLonToWorld(pt.lat, pt.lon);
      const [sx, sy] = screen(wp.x, wp.z);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.strokeStyle = '#991b1b99';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const pt of track) {
      const wp = latLonToWorld(pt.lat, pt.lon);
      const [sx, sy] = screen(wp.x, wp.z);
      if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) continue;
      ctx.fillStyle = pt.t === Math.round(time / 3) * 3 ? '#b91c1c' : '#ffffff';
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Sample pressure grid across viewport
  const cols = 48;
  const rows = 30;
  const values = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const p = world((i * W) / (cols - 1), (j * H) / (rows - 1));
      const { lat, lon } = worldToLatLon(p.x, p.z);
      values[j * cols + i] = provider.getPressure(time, mWind, lat, lon);
    }
  }

  const iv = pressureOpts.interval;
  const levels = [];
  for (let lv = 960; lv <= 1044; lv += iv) levels.push(lv);

  const contours = extractIsobars(values, cols, rows, levels);
  lastContourCount = contours.length;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const c of contours) {
    ctx.beginPath();
    c.points.forEach(([u, v], idx) => {
      const sx = (u / (cols - 1)) * W;
      const sy = (v / (rows - 1)) * H;
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.strokeStyle = '#ffffffaa';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#18384c';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (c.points.length >= 4) {
      const mid = c.points[Math.floor(c.points.length / 2)];
      const lx = (mid[0] / (cols - 1)) * W;
      const ly = (mid[1] / (rows - 1)) * H;
      if (lx > 24 && lx < W - 24 && ly > 18 && ly < H - 18) {
        ctx.font = '700 11px system-ui';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fffffff0';
        ctx.fillStyle = '#143347';
        ctx.strokeText(String(c.level), lx, ly + 4);
        ctx.fillText(String(c.level), lx, ly + 4);
      }
    }
  }

  // Draw H / L centers
  for (const c of provider.getPressureCenters(time, mWind)) {
    const wp = latLonToWorld(c.lat, c.lon);
    const [sx, sy] = screen(wp.x, wp.z);
    if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
    const isLow = c.type === 'L';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.strokeStyle = isLow ? '#b91c1c55' : '#1d4ed855';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sx - 24, sy - 19, 48, 38, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '800 20px system-ui';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'white';
    ctx.fillStyle = isLow ? '#b91c1c' : '#1d4ed8';
    ctx.strokeText(c.type, sx, sy);
    ctx.fillText(c.type, sx, sy);
    ctx.font = '700 11px system-ui';
    ctx.strokeText(`${Math.round(c.mb)} mb`, sx, sy + 14);
    ctx.fillText(`${Math.round(c.mb)} mb`, sx, sy + 14);
  }
  ctx.restore();
}

function drawBarbs() {
  bc.clearRect(0, 0, W, H);
  const [a, b] = screen(point.x, point.z);
  const ptLL = worldToLatLon(point.x, point.z);

  bc.save();
  bc.translate(a, b);

  // Wind barbs (pointing upwind)
  if (showWindLayer()) {
    activeWind().forEach((m, i) => {
      const { speed, deg } = provider.getWind(time, m, ptLL.lat, ptLL.lon, point);
      const length = 42 + i * 16;
      bc.save();
      bc.rotate(deg * RAD);
      bc.beginPath();
      bc.moveTo(0, 0);
      bc.lineTo(0, -length);
      for (let n = Math.round(speed / 5), j = 0; n > 0; n -= 2, j++) {
        const y = -length + 6 * j;
        bc.moveTo(0, y);
        bc.lineTo(n === 1 ? 7 : 14, y - (n === 1 ? 4 : 8));
      }
      bc.lineWidth = 5;
      bc.strokeStyle = 'white';
      bc.stroke();
      bc.lineWidth = 2.5;
      bc.strokeStyle = provider.windModels[m][3];
      bc.stroke();
      bc.restore();
    });
  }

  // Distinct static wave travel direction indicator (pointing TOWARD)
  if (showWaveLayer()) {
    const isLand = isRegionalLand(ptLL.lat, ptLL.lon);
    const wv = provider.getWave(time, activeWave()[0], ptLL.lat, ptLL.lon, waveComponent, isLand);
    if (wv.available) {
      bc.save();
      bc.rotate(wv.towardDeg * RAD);
      bc.beginPath();
      bc.moveTo(0, 0);
      bc.lineTo(0, -48);
      bc.moveTo(-8, -36);
      bc.lineTo(0, -50);
      bc.lineTo(8, -36);
      bc.lineWidth = 6;
      bc.strokeStyle = '#092d43';
      bc.stroke();
      bc.lineWidth = 3;
      bc.strokeStyle = '#22d3ee';
      bc.stroke();
      bc.restore();
    }
  }

  if (selected) {
    bc.fillStyle = '#ffdb58';
    bc.strokeStyle = '#102e40';
    bc.lineWidth = 4;
    bc.beginPath();
    bc.arc(0, 0, 5, 0, Math.PI * 2);
    bc.stroke();
    bc.strokeStyle = 'white';
    bc.lineWidth = 2;
    bc.stroke();
    bc.fill();
  } else {
    bc.fillStyle = '#102e40';
    bc.strokeStyle = 'white';
    bc.lineWidth = 3;
    bc.beginPath();
    bc.arc(0, 0, 5, 0, Math.PI * 2);
    bc.fill();
    bc.stroke();
  }
  bc.restore();

  if (selected && scale > 0.03 && a > -20 && a < W + 20 && b > -20 && b < H + 20) {
    bc.font = '600 12px system-ui';
    const name = selected.addr || selected.id;
    const length = bc.measureText(name).width + 18;
    const left = clamp(a - length - 25, 6, W - length - 5);
    const top = clamp(b + 20, 50, H - 74);
    bc.fillStyle = '#102e40';
    bc.fillRect(left, top, length, 24);
    bc.fillStyle = 'white';
    bc.fillText(name, left + 9, top + 16);
  }

  // Scale bar on top canvas so animated flow never obscures it
  const sb = formatScaleBar(scale);
  bc.fillStyle = '#123044dd';
  bc.fillRect(W - 130, H - 42, 122, 34);
  bc.fillStyle = 'white';
  bc.font = '11px system-ui';
  bc.textAlign = 'start';
  bc.fillText(`${sb.label}   ↑ N`, W - 122, H - 26);
  bc.fillRect(W - 122, H - 19, Math.min(106, sb.px), 2);
}

const seeds = Array.from({ length: 420 }, () => [Math.random(), Math.random(), Math.random()]);
const waveSeeds = Array.from({ length: 130 }, () => [Math.random(), Math.random(), Math.random()]);
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let last = 0;

function particles(dt) {
  if (!W || !H) return;
  fx.clearRect(0, 0, W, H);

  if (showWindLayer()) {
    const mWind = activeWind()[0];
    for (const seed of seeds) {
      let [x, y, q] = seed;
      const p = world(x * W, y * H);
      const { lat, lon } = worldToLatLon(p.x, p.z);
      const { speed, deg } = provider.getWind(time, mWind, lat, lon, p);
      const dx = -Math.sin(deg * RAD);
      const dy = Math.cos(deg * RAD);
      const len = (0.34 + q) * speed;
      seed[0] = (x + (dt * dx * speed * 2) / W + 1) % 1;
      seed[1] = (y + (dt * dy * speed * 2) / H + 1) % 1;
      const a = x * W;
      const b = y * H;
      const grad = fx.createLinearGradient(a, b, a - dx * len, b - dy * len);
      grad.addColorStop(0, '#fff');
      grad.addColorStop(1, '#ffffff00');
      fx.globalAlpha = scale > 0.5 ? 0.45 : 0.78;
      fx.strokeStyle = grad;
      fx.lineWidth = 1.6;
      fx.beginPath();
      fx.moveTo(a, b);
      fx.lineTo(a - dx * len, b - dy * len);
      fx.stroke();
    }
  }

  if (showWaveLayer()) {
    const mWave = activeWave()[0];
    const sw = latLonToWorld(WAVE_COVERAGE_BOUNDS.minLat, WAVE_COVERAGE_BOUNDS.minLon);
    const ne = latLonToWorld(WAVE_COVERAGE_BOUNDS.maxLat, WAVE_COVERAGE_BOUNDS.maxLon);
    const [sx0, sy0] = screen(sw.x, sw.z);
    const [sx1, sy1] = screen(ne.x, ne.z);
    const left = Math.min(sx0, sx1);
    const right = Math.max(sx0, sx1);
    const top = Math.min(sy0, sy1);
    const bottom = Math.max(sy0, sy1);

    fx.save();
    fx.beginPath();
    fx.rect(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
    fx.clip();

    fx.beginPath();
    fx.rect(0, 0, W, H);
    for (const poly of LAND_POLYGONS) {
      poly.ring.forEach(([lon, lat], idx) => {
        const wp = latLonToWorld(lat, lon);
        const [sx, sy] = screen(wp.x, wp.z);
        if (idx === 0) fx.moveTo(sx, sy);
        else fx.lineTo(sx, sy);
      });
      fx.closePath();
    }
    fx.clip('evenodd');

    fx.globalAlpha = 0.85;
    for (const seed of waveSeeds) {
      let [x, y, q] = seed;
      const p = world(x * W, y * H);
      const { lat, lon } = worldToLatLon(p.x, p.z);
      const isDryLocal = isInLocalDemCoverage(p.x, p.z) && reach(p.x, p.z) > 5.2;
      const isLand = isDryLocal || isRegionalLand(lat, lon);
      const wv = provider.getWave(time, mWave, lat, lon, waveComponent, isLand);
      if (!wv.available) {
        if (dt > 0) {
          seed[0] = (x + 0.013) % 1;
          seed[1] = (y + 0.017) % 1;
        }
        continue;
      }
      const rad = wv.towardDeg * RAD;
      const dx = Math.sin(rad);
      const dy = -Math.cos(rad);
      const speedPx = 12 + wv.periodSec * 2.2;
      seed[0] = (x + (dt * dx * speedPx) / W + 1) % 1;
      seed[1] = (y + (dt * dy * speedPx) / H + 1) % 1;
      const a = x * W;
      const b = y * H;
      const crestHalf = 6 + Math.min(10, wv.heightFt * 0.8) + q * 3;
      fx.save();
      fx.translate(a, b);
      fx.rotate(rad);
      fx.strokeStyle = '#67e8f9';
      fx.lineWidth = 2.2;
      fx.beginPath();
      fx.moveTo(-crestHalf, 2);
      fx.quadraticCurveTo(0, -3, crestHalf, 2);
      fx.stroke();
      fx.restore();
    }
    fx.restore();
  }
  fx.globalAlpha = 1;
}

function frame(now) {
  if (W && playing && now - last > 32) {
    particles(Math.min(0.1, (now - last) / 1000));
    last = now;
  }
  requestAnimationFrame(frame);
}

function playback() {
  el('play').textContent = playing ? 'Pause' : 'Play';
  el('play').setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation');
}
el('play').onclick = () => {
  playing = !playing;
  playback();
  if (!playing) particles(0);
};
playback();
requestAnimationFrame(frame);

function pick(b, p) {
  selected = b || null;
  if (b) lastProperty = b;
  point = p;
  el('address').value = b?.addr || '';
  update();
}

const addresses = new Map();
for (const b of homes.filter((b) => b.addr).sort((a, b) => a.addr.localeCompare(b.addr, 'en', { numeric: true }))) {
  const name = b.addr + ' · ' + b.id;
  addresses.set(name, b);
  const option = document.createElement('option');
  option.value = name;
  el('addresses').append(option);
}
el('address').onfocus = (e) => e.target.select();
el('address').onchange = (e) => {
  const val = e.target.value.trim();
  const b = addresses.get(val) || homes.find((b) => b.addr?.toLowerCase() === val.toLowerCase());
  if (b) {
    pick(b, { x: b.x, z: b.z });
    el('focus').click();
  } else {
    el('address').value = selected?.addr || '';
    el('reading').textContent = 'No match. Choose a listed address or tap the map.';
  }
};

barbs.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(-clamp(e.deltaY, -150, 150) * 0.003), e.offsetX, e.offsetY);
};
const touches = new Map();
let moved = false;
let origin;
barbs.onpointerdown = (e) => {
  barbs.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, [e.offsetX, e.offsetY]);
  moved = touches.size > 1;
  origin = [e.offsetX, e.offsetY];
};
barbs.onpointermove = (e) => {
  if (!touches.has(e.pointerId)) return;
  const [x, y] = touches.get(e.pointerId);
  const a = e.offsetX;
  const b = e.offsetY;
  const other = [...touches].find(([id]) => id !== e.pointerId)?.[1];
  if (other) {
    const [u, v] = other;
    zoom(Math.hypot(a - u, b - v) / Math.max(1, Math.hypot(x - u, y - v)), u, v);
  } else if (moved || Math.hypot(a - origin[0], b - origin[1]) > 4) {
    moved = true;
    setActivePreset(null);
    cx -= (a - x) / scale;
    cz -= (b - y) / scale;
    move();
  }
  touches.set(e.pointerId, [a, b]);
};
barbs.onpointercancel = (e) => touches.delete(e.pointerId);
barbs.onpointerup = (e) => {
  touches.delete(e.pointerId);
  if (moved) return;
  const p = world(e.offsetX, e.offsetY);
  const b = isInLocalDemCoverage(p.x, p.z)
    ? homes.find((h) => Math.hypot(h.x - p.x, h.z - p.z) < h.r + 1 && ctx.isPointInPath(h.path, p.x, p.z))
    : null;
  pick(b, p);
  if (e.offsetX < 95 || e.offsetY < 112 || e.offsetX > W - 95 || e.offsetY > H - 98) {
    setActivePreset(null);
    locate(p.x, p.z, scale);
  }
};

function rowOrder(order, activeFn) {
  const top = activeFn()[0];
  return [top, ...order.filter((m) => m !== top)];
}

const guides={
 ECMWF:{
  name:'Integrated Forecasting System (IFS)',
  source:'European Centre for Medium-Range Weather Forecasts',
  runs:'Main runs at 00 and 12 UTC, with shorter runs at 06 and 18 UTC.',
  use:'Tracking Atlantic storms several days ahead and anticipating sustained winds across Cape Cod Bay.',
  limit:'The global grid can smooth out sharp wind shifts along the narrow tip of the Cape.'
 },
 GFS:{
  name:'Global Forecast System',
  source:'NOAA National Centers for Environmental Prediction',
  runs:'Every six hours at 00, 06, 12 and 18 UTC.',
  use:'Comparing storm tracks and estimating when winds may turn as a front crosses the bay.',
  limit:'A sea breeze can reach the waterfront earlier or later than the global model suggests.'
 },
 HRRR:{
  name:'High-Resolution Rapid Refresh',
  source:'NOAA National Centers for Environmental Prediction',
  runs:'Every hour. Runs at 00, 06, 12 and 18 UTC extend farther ahead.',
  use:'Watching for short-term changes in coastal winds, sea breezes and thunderstorm outflows.',
  limit:'Even its 3 km grid can miss the timing of a gust at a pier. Coverage is regional and the forecast window is shorter than for global models.'
 },
 ICON:{
  name:'Icosahedral Nonhydrostatic Model (global)',
  source:'Deutscher Wetterdienst (German Weather Service)',
  runs:'Every six hours at 00, 06, 12 and 18 UTC.',
  use:'Checking whether another global model agrees on how strong onshore winds will be and how long they may last.',
  limit:'Provincetown lies outside the finer European grids. The global model cannot resolve shelter behind individual dunes or buildings.'
 }
}
function showGuide(m){
 const guide=guides[m]
 el('guideTitle').textContent=m
 el('guideName').textContent=guide.name
 el('guideSource').textContent=guide.source
 el('guideRuns').textContent=guide.runs
 el('guideUse').textContent=guide.use
 el('guideLimit').textContent=guide.limit
 el('guide').showModal()
}
function modelList() {
  const container = el('models');
  container.replaceChildren();

  const wTop = activeWind()[0];
  const windHdr = document.createElement('div');
  windHdr.className = 'model-band-hdr';
  windHdr.textContent = 'Mapped wind · ' + wTop;
  container.append(windHdr);

  for (const m of rowOrder(windOrder, activeWind)) {
    const row = document.createElement('div');
    row.className = 'model-row' + (m === wTop ? ' is-mapped' : '');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = enabledWind.has(m);
    box.disabled = box.checked && enabledWind.size === 1;
    box.style.accentColor = provider.windModels[m][3];
    box.setAttribute('aria-label', 'Display wind ' + m);
    box.onchange = () => {
      if (box.checked) enabledWind.add(m);
      else enabledWind.delete(m);
      windOrder = rowOrder(windOrder, activeWind);
      modelList();
      update();
      el('w-' + m)?.parentNode.querySelector('input').focus({ preventScroll: true });
    };
    const name = document.createElement('button');
    name.className = 'guide';
    name.setAttribute('aria-haspopup', 'dialog');
    name.onclick = () => showGuide(m);
    name.textContent = m;
    name.style.color = provider.windModels[m][3];
    const value = document.createElement('span');
    value.className = 'val';
    value.id = 'w-' + m;
    row.append(box, name, value);
    if (m !== wTop) {
      const btn = document.createElement('button');
      btn.textContent = '↑';
      btn.title = 'Map ' + m;
      btn.setAttribute('aria-label', 'Map wind ' + m);
      btn.onclick = () => {
        enabledWind.add(m);
        windOrder = [m, ...windOrder.filter((n) => n !== m)];
        modelList();
        update();
        el('w-' + m)?.parentNode.querySelector('input').focus({ preventScroll: true });
      };
      row.append(btn);
    }
    container.append(row);
  }

  // Spacer for Pressure chart band
  const pressHdr = document.createElement('div');
  pressHdr.className = 'model-band-hdr';
  pressHdr.style.height = '84px';
  pressHdr.style.alignItems = 'flex-start';
  pressHdr.style.paddingTop = '10px';
  pressHdr.textContent = `Pressure (mb) · ${wTop}`;
  container.append(pressHdr);

  // Wave models band
  const vTop = activeWave()[0];
  const waveHdr = document.createElement('div');
  waveHdr.className = 'model-band-hdr';
  const waveCompTag = waveComponent === 'wind' ? ' · Wind' : waveComponent === 'swell' ? ' · Swell' : '';
  waveHdr.textContent = `Mapped waves · ${vTop}${waveCompTag}`;
  container.append(waveHdr);

  for (const m of rowOrder(waveOrder, activeWave)) {
    const meta = provider.waveModels[m];
    const row = document.createElement('div');
    row.className = 'model-row' + (m === vTop ? ' is-mapped' : '');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = enabledWave.has(m);
    box.disabled = box.checked && enabledWave.size === 1;
    box.style.accentColor = meta.color;
    box.setAttribute('aria-label', 'Display wave ' + meta.name);
    box.onchange = () => {
      if (box.checked) enabledWave.add(m);
      else enabledWave.delete(m);
      waveOrder = rowOrder(waveOrder, activeWave);
      modelList();
      update();
      el('v-' + m)?.parentNode.querySelector('input').focus({ preventScroll: true });
    };
    const name = document.createElement('button');
    name.className = 'guide';
    name.setAttribute('aria-haspopup', 'dialog');
    name.onclick = () => openWaveGuide(m);
    name.setAttribute('aria-label', 'Open guide for ' + meta.name);
    name.textContent = m;
    name.style.color = meta.color;
    const value = document.createElement('span');
    value.className = 'val';
    value.id = 'v-' + m;

    const actions = document.createElement('span');
    actions.className = 'wave-actions';
    if (m !== vTop) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '↑';
      btn.title = 'Map ' + meta.name;
      btn.setAttribute('aria-label', 'Map wave ' + meta.name);
      btn.onclick = () => {
        enabledWave.add(m);
        waveOrder = [m, ...waveOrder.filter((n) => n !== m)];
        modelList();
        update();
        el('v-' + m)?.parentNode.querySelector('input').focus({ preventScroll: true });
      };
      actions.append(btn);
    }

    row.append(box, name, value, actions);
    container.append(row);
  }
}

let overlap = [];
function scenario() {
  const inLocal = isInLocalDemCoverage(point.x, point.z);
  const level = selected ? perimeter(selected) : inLocal ? reach(point.x, point.z) : NaN;
  const extra = +el('extra').value;
  const gap = provider.getWaterLevel(time).total + extra - level;
  overlap = [];
  const intervals = el('intervals');
  intervals.replaceChildren();
  el('threshold').textContent = isFinite(level)
    ? 'Grid level ' +
      level.toFixed(1) +
      ' ft MLLW · Scenario ' +
      (Math.abs(gap) < 0.05 ? '<0.05' : Math.abs(gap).toFixed(1)) +
      ' ft ' +
      (gap >= 0 ? 'above' : 'below')
    : 'Outside local DEM grid coverage';
  if (!isFinite(level)) return;
  intervals.append('48h overlap ');
  let from = null;
  for (let n = 0; n <= 193; n++) {
    const t = n / 4;
    const hit = n <= 192 && provider.getWaterLevel(t).total + extra >= level;
    if (hit && from === null) from = t;
    if (!hit && from !== null) {
      const a = from;
      const b = t - 0.25;
      const btn = document.createElement('button');
      overlap.push([a, b]);
      btn.textContent =
        day(a).slice(0, 3) +
        ' ' +
        clock(a) +
        (a === b ? '' : ' – ' + (Math.floor(a / 24) === Math.floor(b / 24) ? '' : day(b).slice(0, 3) + ' ') + clock(b));
      btn.onclick = () => windowAt(a);
      intervals.append(btn);
      from = null;
    }
  }
  if (!intervals.children.length) intervals.append('· none at 15-minute steps');
}

function update() {
  time = start + slider.value / 4;
  const { height, total, surge } = provider.getWaterLevel(time);
  const ptLL = worldToLatLon(point.x, point.z);
  const inLocal = isInLocalDemCoverage(point.x, point.z);
  const isLand = isRegionalLand(ptLL.lat, ptLL.lon);
  const mWind = activeWind()[0];
  const mWave = activeWave()[0];

  el('date').textContent = day(time);
  el('clock').textContent = clock(time);
  el('reading').textContent = selected
    ? `Footprint ${selected.id} · ${selected.addr ? 'Parcel address' : 'No address'} · ${formatLatLon(ptLL.lat, ptLL.lon)}`
    : inLocal
    ? `Harbor point · ${Math.round(1013485.78 + point.x)} E, ${Math.round(2846356.57 - point.z)} N · ${formatLatLon(ptLL.lat, ptLL.lon)}`
    : `Regional point · ${formatLatLon(ptLL.lat, ptLL.lon)} · Outside local DEM`;

  // Tide & surge (unchanged)
  el('astro').textContent = height.toFixed(1) + ' ft';
  el('total').textContent = total.toFixed(1) + ' ft';
  el('phase').textContent =
    (time - 4.5) % 6.25 === 0
      ? height > 5
        ? 'High tide'
        : 'Low tide'
      : provider.getWaterLevel(time + 0.01).height > height
      ? 'Rising'
      : 'Falling';
  el('surge').textContent = '+' + surge.toFixed(1) + ' ft surge';

  // Barometric pressure reading
  const pRead = provider.getPressureReading(time, mWind, ptLL.lat, ptLL.lon);
  el('press-model').textContent = mWind;
  el('press-val').textContent = `${pRead.mb.toFixed(1)} mb (hPa) · ${pRead.inHg.toFixed(2)} inHg`;
  const tendPill = el('press-tendency');
  tendPill.textContent = pRead.tendency === 'unavailable' ? 'Unavailable' : pRead.tendencyLabel;
  tendPill.className = 'pill-tag ' + (pRead.tendency === 'unavailable' ? 'warn' : pRead.tendency);
  el('press-delta').textContent = formatPressureDelta(pRead.delta3h);

  // Wave reading
  const compLabel = waveComponent === 'wind' ? 'Wind waves' : waveComponent === 'swell' ? 'Swell' : 'Total';
  el('wave-model-lbl').textContent = `${mWave} · ${compLabel}`;
  const wv = provider.getWave(time, mWave, ptLL.lat, ptLL.lon, waveComponent, isLand);
  const waveAct = el('wave-action');
  waveAct.replaceChildren();
  if (wv.available) {
    el('wave-val').textContent = `${wv.heightFt.toFixed(1)} ft · ${wv.periodSec.toFixed(1)} s`;
    el('wave-detail').textContent = `From ${bearing(wv.fromDeg)} (${wv.fromDeg}°) → toward ${bearing(
      wv.towardDeg
    )} (${wv.towardDeg}°)`;
  } else {
    el('wave-val').textContent = 'Unavailable';
    el('wave-detail').textContent = wv.reason;
    const bayBtn = document.createElement('button');
    bayBtn.type = 'button';
    bayBtn.className = 'inline-btn';
    bayBtn.textContent = 'Sample Cape Cod Bay water';
    bayBtn.onclick = () => {
      const bayPt = latLonToWorld(41.94, -70.24);
      pick(null, bayPt);
    };
    waveAct.append(bayBtn);
  }
  if (!selected && lastProperty) {
    const retBtn = document.createElement('button');
    retBtn.type = 'button';
    retBtn.className = 'inline-btn';
    retBtn.style.marginLeft = '4px';
    retBtn.textContent = `Return to ${lastProperty.addr || lastProperty.id}`;
    retBtn.onclick = () => {
      pick(lastProperty, { x: lastProperty.x, z: lastProperty.z });
    };
    waveAct.append(retBtn);
  }

  for (const m of windOrder) {
    const { speed, deg } = provider.getWind(time, m, ptLL.lat, ptLL.lon, point);
    const cell = el('w-' + m);
    if (cell) {
      cell.textContent = enabledWind.has(m)
        ? `${bearing(deg)} ${deg}° · ${speed}/${Math.round(speed * 1.32 + 2)}`
        : 'Hidden';
    }
  }
  for (const m of waveOrder) {
    const cell = el('v-' + m);
    if (!cell) continue;
    if (!enabledWave.has(m)) {
      cell.textContent = 'Hidden';
    } else {
      const r = provider.getWave(time, m, ptLL.lat, ptLL.lon, waveComponent, isLand);
      cell.textContent = r.available
        ? `${r.heightFt.toFixed(1)} ft · ${r.periodSec.toFixed(1)}s →${bearing(r.towardDeg)}`
        : isLand ? 'N/A (land)' : 'No coverage';
    }
  }

  slider.setAttribute(
    'aria-valuetext',
    [
      day(time),
      clock(time) + ' ET',
      height.toFixed(1) + ' ft astro',
      total.toFixed(1) + ' feet with surge',
      pRead.mb.toFixed(1) + ' mb',
      wv.available ? `${wv.heightFt.toFixed(1)} ft waves` : 'waves unavailable',
    ].join(', ')
  );
  el('prev').disabled = time === 0;
  el('next').disabled = time === 48;

  renderLegend();
  drawMap();
  scenario();
  draw();
}

el('extra').onchange = update;
el('low').onclick = () => windowAt(4.5);
el('high').onclick = () => windowAt(10.75);

function windowAt(t) {
  start = Math.max(0, Math.min(48 - hours, t - hours / 2));
  slider.max = hours * 4;
  slider.value = (t - start) * 4;
  update();
}

for (const btn of document.querySelectorAll('[data-hours]')) {
  btn.onclick = () => {
    hours = +btn.dataset.hours;
    document.querySelectorAll('[data-hours]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b === btn))
    );
    windowAt(time);
  };
}

function step(n) {
  const t = clamp(time + n / 4, 0, 48);
  if (t < start || t > start + hours) windowAt(t);
  else {
    slider.value = (t - start) * 4;
    update();
  }
}
el('prev').onclick = () => step(-1);
el('next').onclick = () => step(1);
slider.oninput = update;
slider.onkeydown = (e) => {
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    step(e.key === 'ArrowRight' ? 1 : -1);
  }
};

function draw() {
  const w = chart.clientWidth;
  if (!w) return;
  const compact = w < 730;
  const left = compact ? 148 : 268;
  const width = w - left - 24;
  el('plot').classList.toggle('compact', compact);
  el('plot').style.setProperty('--labels', left + 'px');
  slider.style.left = left + 'px';
  slider.style.width = width + 'px';

  const x = (t) => left + ((t - start) * width) / hours;
  const ptLL = worldToLatLon(point.x, point.z);
  const isLand = isRegionalLand(ptLL.lat, ptLL.lon);
  const wRows = rowOrder(windOrder, activeWind);
  const vRows = rowOrder(waveOrder, activeWave);

  // Band vertical layout matching #models DOM heights
  const windTop = 28; // after 20px header + 8px top offset
  const rowYWind = wRows.map((_, i) => windTop + (i === 0 ? 0 : 44 + (i - 1) * 38));
  const windBottom = windTop + 44 + (wRows.length - 1) * 38;

  const pressTop = windBottom + 10;
  const pressHeight = 64;
  const pressBottom = pressTop + pressHeight;

  const waveHdrTop = pressBottom + 10;
  const waveTop = waveHdrTop + 20;
  const rowYWave = vRows.map((_, i) => waveTop + (i === 0 ? 0 : 44 + (i - 1) * 38));
  const waveBottom = waveTop + 44 + (vRows.length - 1) * 38;

  const tideTop = waveBottom + 16;
  const totalHeight = tideTop + 190;
  chart.style.height = totalHeight + 'px';

  const count = [24, 16, 12, 8, 6, 4, 3].find((n) => width / n >= 38) || 3;
  const stepW = width / count;
  let html = '';

  // Mapped highlight boxes behind wind[0] and wave[0]
  html += `<rect x="0" y="${windTop}" width="${w}" height="42" rx="8" fill="#eef9fa" stroke="#126779" stroke-width="2"/>`;

  html += `<rect x="0" y="${waveTop}" width="${w}" height="42" rx="8" fill="#eef9fa" stroke="#0e7490" stroke-width="2"/>`;

  // 1. Wind rows
  wRows.forEach((m, i) => {
    const y = rowYWind[i] + 7;
    if (!enabledWind.has(m)) {
      html += `<rect x="${left}" y="${y}" width="${width}" height="26" rx="4" fill="#f1f5f7"/>`;
      return;
    }
    for (let j = 0; j < count; j++) {
      const mid = start + (hours * (j + 0.5)) / count;
      const a = x(mid);
      const { speed, deg } = provider.getWind(mid, m, ptLL.lat, ptLL.lon, point);
      html += `<rect x="${a - stepW / 2}" y="${y}" width="${stepW - 1}" height="26" rx="3" fill="${windColor(speed)}"/>`;
      const ink = speed < 13 || speed >= 39 ? 'white' : '#102b40';
      html += `<g transform="translate(${a} ${y + 13})" fill="${ink}"><text x="5" y="4" text-anchor="middle" font-size="11.5" font-weight="700">${speed}</text><path transform="translate(-10 0) rotate(${deg + 180})" d="M0 -6L3.5 3 1 2V5H-1V2L-3.5 3Z"/></g>`;
    }
  });

  // 2. Pressure chart
  const mWind = activeWind()[0];
  let pMin = Infinity;
  let pMax = -Infinity;
  const pSamples = [];
  for (let i = 0; i <= hours * 2; i++) {
    const t = start + i * 0.5;
    const p = provider.getPressure(t, mWind, ptLL.lat, ptLL.lon);
    pSamples.push([t, p]);
    if (p < pMin) pMin = p;
    if (p > pMax) pMax = p;
  }
  const pLo = Math.floor((pMin - 2) / 4) * 4;
  const pHi = Math.ceil((pMax + 2) / 4) * 4;
  const py = (p) => pressTop + pressHeight - ((p - pLo) / Math.max(4, pHi - pLo)) * (pressHeight - 10) - 5;

  html += `<rect x="${left}" y="${pressTop}" width="${width}" height="${pressHeight}" rx="4" fill="#f8fbfc" stroke="#dce5e9"/>`;
  for (const lv of [pLo, Math.round((pLo + pHi) / 2), pHi]) {
    const yy = py(lv);
    html += `<path d="M${left} ${yy}h${width}" stroke="#e2ebef"/><text x="${left - 6}" y="${yy + 3}" fill="#536d7b" font-size="10" text-anchor="end">${lv}</text>`;
  }
  let pPath = '';
  pSamples.forEach(([t, p], idx) => {
    pPath += `${idx ? 'L' : 'M'}${x(t)} ${py(p)}`;
  });
  html += `<path d="${pPath}" fill="none" stroke="#1b4965" stroke-width="2.2"/>`;
  const curP = provider.getPressure(time, mWind, ptLL.lat, ptLL.lon);
  html += `<circle cx="${x(time)}" cy="${py(curP)}" r="4" fill="#1b4965" stroke="white" stroke-width="1.5"/>`;

  // 3. Wave comparison rows
  vRows.forEach((m, i) => {
    const y = rowYWave[i] + 7;
    if (!enabledWave.has(m)) {
      html += `<rect x="${left}" y="${y}" width="${width}" height="26" rx="4" fill="#f1f5f7"/>`;
      return;
    }
    const testW = provider.getWave(time, m, ptLL.lat, ptLL.lon, waveComponent, isLand);
    if (!testW.available) {
      html += `<rect x="${left}" y="${y}" width="${width}" height="26" rx="4" fill="#eef2f5"/><text x="${
        left + width / 2
      }" y="${y + 17}" fill="#536d7b" font-size="11" text-anchor="middle">${
        isLand ? (compact ? 'Select water' : 'Unavailable on land (tap water to inspect waves)') : 'Outside wave coverage'
      }</text>`;
      return;
    }
    for (let j = 0; j < count; j++) {
      const mid = start + (hours * (j + 0.5)) / count;
      const a = x(mid);
      const r = provider.getWave(mid, m, ptLL.lat, ptLL.lon, waveComponent, false);
      html += `<rect x="${a - stepW / 2}" y="${y}" width="${stepW - 1}" height="26" rx="3" fill="${waveColor(
        r.heightFt
      )}"/>`;
      const ink = r.heightFt < 6.5 || r.heightFt >= 12 ? 'white' : '#102b40';
      html += `<g transform="translate(${a} ${y + 13})" fill="${ink}"><text x="4" y="4" text-anchor="middle" font-size="11" font-weight="700">${r.heightFt.toFixed(
        1
      )}</text><path transform="translate(-11 0) rotate(${r.towardDeg})" d="M0 -6L3.5 3 1 2V5H-1V2L-3.5 3Z"/></g>`;
    }
  });

  // 4. Tide & Surge chart
  const teal = '#007f80';
  const navy = '#12394f';
  const label = (a, b, s, c = '#536d7b', anchor = 'middle', weight = 500) =>
    `<text x="${a}" y="${b}" fill="${c}" text-anchor="${anchor}" font-size="11" font-weight="${weight}">${s}</text>`;

  const ty = (t) => tideTop + 125 - provider.getWaterLevel(t).height * 8.4;
  const forecast = (t) => tideTop + 125 - provider.getWaterLevel(t).total * 8.4;

  html += `<defs><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#71d1c8" stop-opacity=".55"/><stop offset="1" stop-color="#a4e6dc" stop-opacity=".14"/></linearGradient></defs>`;
  html += label(8, tideTop + 20, 'Tide', teal, 'start', 700) + label(8, tideTop + 34, 'ft MLLW', teal, 'start');
  for (const n of [0, 5, 10]) {
    const v = tideTop + 125 - n * 8.4;
    html += `<path d="M${left} ${v}h${width}" stroke="#d7e5e7"/>${label(left - 6, v + 4, n, teal, 'end')}`;
  }

  const ticks = width > 720 ? 8 : width > 430 ? 6 : width > 270 ? 4 : width > 135 ? 2 : 1;
  for (let i = 0; i <= ticks; i++) {
    const t = start + (i * hours) / ticks;
    html += label(x(t), tideTop + 170, clock(t, t % 1 === 0));
    html += label(
      x(t),
      tideTop + 183,
      i === 0 || Math.floor(t / 24) > Math.floor((t - hours / ticks) / 24) ? day(t).slice(0, 3) : ''
    );
  }

  for (const [lo, hi] of overlap) {
    const l = x(Math.max(start, lo));
    const r = x(Math.min(start + hours, hi));
    if (r < l) continue;
    html += `<rect x="${l}" y="${tideTop + 12}" width="${Math.max(2, r - l)}" height="116" fill="#00becb" opacity=".13"/><path d="M${l} ${
      tideTop + 128
    }H${Math.max(l + 2, r)}" stroke="#009aa8" stroke-width="4"/>`;
  }

  let path = '';
  let met = '';
  for (let i = 0; i <= hours * 8; i++) {
    const t = start + i / 8;
    met += (i ? 'L' : 'M') + x(t) + ' ' + forecast(t);
    path += (i ? 'L' : 'M') + x(t) + ' ' + ty(t);
  }
  html += `<path d="${path}V${tideTop + 125}H${left}Z" fill="url(#sea)"/><path d="${path}" fill="none" stroke="${teal}" stroke-width="2.7" stroke-linecap="round" stroke-dasharray=".5 5"/><path d="${met}" stroke="#8039cd" stroke-width="2.4" stroke-dasharray="7 4" fill="none"/>`;

  const aTime = x(time);
  for (let t = 4.5; t < 48; t += 6.25) {
    if (t < start || t > start + hours) continue;
    const high = provider.getWaterLevel(t).height > 5;
    html += `<circle cx="${x(t)}" cy="${ty(t)}" r="3" fill="${teal}"/>`;
    if (x(t) > left + 13 && x(t) < w - 32) {
      html += label(
        x(t) + (Math.abs(x(t) - aTime) < 16 ? (x(t) >= aTime ? 4 : -4) : 0),
        forecast(t) - 7,
        high ? 'High' : 'Low',
        teal,
        Math.abs(x(t) - aTime) < 16 ? (x(t) >= aTime ? 'start' : 'end') : 'middle',
        650
      );
    }
  }

  // Shared vertical ET cursor across all 4 timeline bands
  const ax = x(time);
  const by = ty(time);
  html += `<path d="M${ax} 18V${tideTop + 145}" stroke="white" stroke-width="4"/><path d="M${ax} 18V${
    tideTop + 145
  }" stroke="#142f42" stroke-width="2"/>`;
  html += `<path d="M${left} ${tideTop + 145}h${width}" stroke="#bdd0d8" stroke-width="4" stroke-linecap="round"/><path d="M${left} ${
    tideTop + 145
  }H${ax}" stroke="${navy}" stroke-width="4"/>`;
  html += `<circle cx="${ax}" cy="${by}" r="4.5" stroke="white" stroke-width="1.5" fill="${teal}"/><circle cx="${ax}" cy="${forecast(
    time
  )}" r="4.5" stroke="white" stroke-width="1.5" fill="#8039cd"/><circle cx="${ax}" cy="${
    tideTop + 145
  }" r="11" fill="${navy}"/><path d="M${ax - 2} ${tideTop + 141}v8m4 -8v8" stroke="white" stroke-width="1.5"/>`;

  chart.innerHTML = html;
}

// Wave model guide dialog
function openWaveGuide(focusModelId) {
  const body = el('wave-guide-body');
  body.replaceChildren();
  let focusCard = null;
  for (const id of Object.keys(provider.waveModelGuides)) {
    const g = provider.waveModelGuides[id];
    const card = document.createElement('div');
    card.className = 'guide-card';
    if (focusModelId === id) {
      card.style.borderColor = provider.waveModels[id].color;
      card.style.borderWidth = '2px';
      card.style.background = '#eef9fa';
      focusCard = card;
    }
    card.innerHTML = `
      <h3 style="color:${provider.waveModels[id].color}">${g.name}</h3>
      <p><strong>Source:</strong> ${g.source}</p>
      <p><strong>Update schedule:</strong> ${g.updateSchedule}</p>
      <p><strong>Strengths:</strong> ${g.strengths}</p>
      <p><strong>Limitations:</strong> ${g.limitations}</p>
    `;
    body.append(card);
  }
  el('wave-guide').showModal();
  focusCard?.scrollIntoView({ block: 'nearest' });
}

el('open-wave-guide').onclick = () => openWaveGuide(activeWave()[0]);
el('close-wave-guide').onclick = () => el('wave-guide').close();
el('wave-guide').onclick = (e) => {
  if (e.target === el('wave-guide')) el('wave-guide').close();
};

renderLayerOptions();
modelList();
el('address').value = selected.addr;

new ResizeObserver(() => {
  W = base.clientWidth;
  H = base.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  for (const canvas of [base, flow, barbs]) {
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    canvas.getContext('2d').scale(ratio, ratio);
  }
  raster.width = W;
  raster.height = H;
  move();
  update();
}).observe(el('map'));
