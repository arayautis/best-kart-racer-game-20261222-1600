// track.js — the Sunset Lantern Circuit: a closed Catmull-Rom loop,
// sampled once into a ribbon the physics, AI, minimap and renderer share.

// Control points of one original coastal circuit (world units).
export const CONTROL = [
  [0, -620], [420, -600], [700, -420], [640, -140], [860, 60],
  [820, 360], [520, 470], [560, 720], [240, 860], [-80, 720],
  [-420, 820], [-720, 620], [-620, 300], [-880, 80], [-800, -260],
  [-520, -380], [-460, -640],
];

export const TRACK_HALF = 118;          // half the drivable width
export const SAMPLES_PER_SEGMENT = 26;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      pts.push(catmull(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const samples = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length], r = pts[(i - 1 + pts.length) % pts.length];
    let dx = q[0] - r[0], dy = q[1] - r[1];
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    return { x: p[0], y: p[1], dx, dy, nx: -dy, ny: dx, curve: 0 };
  });
  for (let i = 0; i < samples.length; i++) {
    const a = samples[(i - 4 + samples.length) % samples.length];
    const b = samples[(i + 4) % samples.length];
    samples[i].curve = Math.abs(Math.atan2(b.dy, b.dx) - Math.atan2(a.dy, a.dx));
    if (samples[i].curve > Math.PI) samples[i].curve = 2 * Math.PI - samples[i].curve;
  }
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { samples, length };
}

// Nearest sample near a hint index (karts move continuously, so a local
// window search is exact and cheap). Returns {index, lateral, dist}.
export function nearestOnTrack(track, x, y, hint) {
  const S = track.samples, n = S.length;
  let best = hint, bestD = Infinity;
  for (let o = -28; o <= 42; o++) {
    const i = ((hint + o) % n + n) % n;
    const d = (S[i].x - x) ** 2 + (S[i].y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const s = S[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, dist: Math.sqrt(bestD) };
}

export function pointAt(track, indexFloat, lateral) {
  const S = track.samples, n = S.length;
  const i = ((Math.floor(indexFloat) % n) + n) % n;
  const j = (i + 1) % n, f = indexFloat - Math.floor(indexFloat);
  const a = S[i], b = S[j];
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f;
  const dx = a.dx + (b.dx - a.dx) * f, dy = a.dy + (b.dy - a.dy) * f;
  return { x: x + nx * lateral, y: y + ny * lateral, angle: Math.atan2(dy, dx), nx, ny };
}

// Item lantern rows and boost pads, placed by sample fraction.
export const ITEM_ROWS = [0.10, 0.30, 0.52, 0.74, 0.90];
export const BOOST_PADS = [
  { at: 0.205, lateral: -46 }, { at: 0.205, lateral: 46 },
  { at: 0.625, lateral: 0 },
  { at: 0.845, lateral: -46 }, { at: 0.845, lateral: 46 },
];
// A sandy shortcut chord across the harbour hairpin: slower surface,
// shorter line — found by trying, rewarded when drifted cleanly.
export const SHORTCUT = { from: 0.335, to: 0.405 };
