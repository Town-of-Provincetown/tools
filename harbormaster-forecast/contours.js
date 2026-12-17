// Null-safe marching-squares isobar extractor for a scalar pressure grid (cols x rows).
// Skips any cell containing null, undefined, or non-finite values (never zero-fills).
// Returns [{ level, points: [[u, v], ...] }] in grid coordinates (u in [0, cols-1], v in [0, rows-1]).

function interp(v0, v1, level) {
  const dv = v1 - v0;
  if (Math.abs(dv) < 1e-9) return 0.5;
  return Math.max(0, Math.min(1, (level - v0) / dv));
}

const CASE_EDGES = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [[3, 0], [2, 1]],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [[0, 1], [3, 2]],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];

function edgePoint(edge, i, j, tl, tr, br, bl, level) {
  switch (edge) {
    case 0:
      return [i + interp(tl, tr, level), j];
    case 1:
      return [i + 1, j + interp(tr, br, level)];
    case 2:
      return [i + interp(bl, br, level), j + 1];
    case 3:
      return [i, j + interp(tl, bl, level)];
    default:
      return [i, j];
  }
}

function keyPt(pt) {
  return `${Math.round(pt[0] * 1000)},${Math.round(pt[1] * 1000)}`;
}

function chainSegments(segments) {
  if (segments.length === 0) return [];
  const adj = new Map();
  const addAdj = (k, segIdx) => {
    let list = adj.get(k);
    if (!list) {
      list = [];
      adj.set(k, list);
    }
    list.push(segIdx);
  };

  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    addAdj(keyPt(seg[0]), s);
    addAdj(keyPt(seg[1]), s);
  }

  const used = new Uint8Array(segments.length);
  const polylines = [];

  for (let s = 0; s < segments.length; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const pts = [segments[s][0], segments[s][1]];

    while (true) {
      const tailKey = keyPt(pts[pts.length - 1]);
      const candidates = adj.get(tailKey);
      let nextIdx = -1;
      if (candidates) {
        for (const c of candidates) {
          if (!used[c]) {
            nextIdx = c;
            break;
          }
        }
      }
      if (nextIdx === -1) break;
      used[nextIdx] = 1;
      const seg = segments[nextIdx];
      pts.push(keyPt(seg[0]) === tailKey ? seg[1] : seg[0]);
    }

    while (true) {
      const headKey = keyPt(pts[0]);
      const candidates = adj.get(headKey);
      let prevIdx = -1;
      if (candidates) {
        for (const c of candidates) {
          if (!used[c]) {
            prevIdx = c;
            break;
          }
        }
      }
      if (prevIdx === -1) break;
      used[prevIdx] = 1;
      const seg = segments[prevIdx];
      pts.unshift(keyPt(seg[0]) === headKey ? seg[1] : seg[0]);
    }

    polylines.push(pts);
  }

  return polylines;
}

export function extractIsobars(values, cols, rows, levels) {
  const contours = [];
  if (!values || cols < 2 || rows < 2) return contours;

  for (const level of levels) {
    const segments = [];
    for (let j = 0; j < rows - 1; j++) {
      const rowOffset = j * cols;
      for (let i = 0; i < cols - 1; i++) {
        const tl = values[rowOffset + i];
        const tr = values[rowOffset + i + 1];
        const bl = values[rowOffset + cols + i];
        const br = values[rowOffset + cols + i + 1];
        if (![tl, tr, br, bl].every((v) => typeof v === 'number' && Number.isFinite(v))) {
          continue;
        }
        const mask =
          (tl >= level ? 8 : 0) |
          (tr >= level ? 4 : 0) |
          (br >= level ? 2 : 0) |
          (bl >= level ? 1 : 0);
        const pairs = CASE_EDGES[mask];
        if (pairs.length === 0) continue;
        for (const [e0, e1] of pairs) {
          segments.push([
            edgePoint(e0, i, j, tl, tr, br, bl, level),
            edgePoint(e1, i, j, tl, tr, br, bl, level),
          ]);
        }
      }
    }
    for (const points of chainSegments(segments)) {
      if (points.length >= 2) {
        contours.push({ level, points });
      }
    }
  }

  return contours;
}
