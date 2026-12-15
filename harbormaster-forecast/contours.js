// Marching-squares isobar extractor for a scalar pressure grid (cols x rows).
// Returns [{ level, points: [[u, v], ...] }] in grid coordinates (u in [0, cols-1], v in [0, rows-1]).

function interp(v0, v1, level) {
  const dv = v1 - v0;
  if (Math.abs(dv) < 1e-9) return 0.5;
  return Math.max(0, Math.min(1, (level - v0) / dv));
}

// Edge table for marching squares:
// Corners: 0=TL (i,j), 1=TR (i+1,j), 2=BR (i+1,j+1), 3=BL (i,j+1)
// Edges: 0=Top(0-1), 1=Right(1-2), 2=Bottom(3-2), 3=Left(0-3)
const CASE_EDGES = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [[3, 0], [2, 1]], // saddle
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [[0, 1], [3, 2]], // saddle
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

    // Extend forward from pts[pts.length - 1]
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
      if (keyPt(seg[0]) === tailKey) {
        pts.push(seg[1]);
      } else {
        pts.push(seg[0]);
      }
    }

    // Extend backward from pts[0]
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
      if (keyPt(seg[1]) === headKey) {
        pts.unshift(seg[0]);
      } else {
        pts.unshift(seg[1]);
      }
    }

    if (pts.length >= 2) {
      polylines.push(pts);
    }
  }

  return polylines;
}

export function extractIsobars(values, cols, rows, levels) {
  if (!values || cols < 2 || rows < 2 || !levels || levels.length === 0) return [];

  let minV = Infinity;
  let maxV = -Infinity;
  for (let idx = 0; idx < values.length; idx++) {
    const v = values[idx];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const result = [];
  for (const level of levels) {
    if (level < minV || level > maxV) continue;
    const segments = [];
    for (let j = 0; j < rows - 1; j++) {
      const rowOffset = j * cols;
      for (let i = 0; i < cols - 1; i++) {
        const tl = values[rowOffset + i];
        const tr = values[rowOffset + i + 1];
        const br = values[rowOffset + cols + i + 1];
        const bl = values[rowOffset + cols + i];

        let mask = 0;
        if (tl >= level) mask |= 8;
        if (tr >= level) mask |= 4;
        if (br >= level) mask |= 2;
        if (bl >= level) mask |= 1;

        if (mask === 0 || mask === 15) continue;

        let pairs = CASE_EDGES[mask];
        if (mask === 5 || mask === 10) {
          const avg = 0.25 * (tl + tr + br + bl);
          if (avg < level) {
            pairs = mask === 5 ? [[3, 2], [0, 1]] : [[3, 0], [2, 1]];
          }
        }

        for (const [e0, e1] of pairs) {
          segments.push([
            edgePoint(e0, i, j, tl, tr, br, bl, level),
            edgePoint(e1, i, j, tl, tr, br, bl, level),
          ]);
        }
      }
    }

    const polylines = chainSegments(segments);
    for (const points of polylines) {
      result.push({ level, points });
    }
  }

  return result;
}
