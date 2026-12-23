// karts.js — the eight racers: arcade kart physics (drift, boost,
// off-track drag, one clean spin per hit) and rival AI that follows
// racing lines, drifts the hairpins and uses its items.
import { TRACK_HALF, nearestOnTrack, pointAt } from "./track.js";

export const RACERS = [
  { name: "YOU",    color: "#ffcf3f", dark: "#c78a00", skill: 1.00 },
  { name: "MIRA",   color: "#ff4d6d", dark: "#b3122f", skill: 0.985 },
  { name: "BIMO",   color: "#38b6ff", dark: "#0b6fb8", skill: 0.975 },
  { name: "SARI",   color: "#7ee081", dark: "#2e8b3a", skill: 0.965 },
  { name: "RAKA",   color: "#b388ff", dark: "#6a3ec9", skill: 0.955 },
  { name: "DEWI",   color: "#ff9f43", dark: "#c65d00", skill: 0.945 },
  { name: "JOKO",   color: "#4dd0c4", dark: "#128076", skill: 0.935 },
  { name: "PUTRI",  color: "#f7f7f7", dark: "#9aa3ad", skill: 0.925 },
];

export const TOTAL_LAPS = 3;

export function makeKart(track, i) {
  // Two-column starting grid behind the finish line (sample 0).
  const row = Math.floor(i / 2), col = i % 2;
  const back = 14 + row * 13;
  const lateral = col === 0 ? -52 : 52;
  const p = pointAt(track, track.samples.length - back, lateral);
  return {
    id: i, name: RACERS[i].name, color: RACERS[i].color, dark: RACERS[i].dark,
    skill: RACERS[i].skill, isPlayer: i === 0,
    x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, speed: 0,
    sample: track.samples.length - back, lateral,
    progress: -back, lap: 1, finished: false, finishTime: 0, place: i + 1,
    drifting: false, driftDir: 0, driftCharge: 0, boost: 0,
    spin: 0, shield: 0, item: null, itemCooldown: 0,
    offTrack: false, aiOffset: (i % 3 - 1) * 44, aiWobble: i * 1.7,
    wrongWay: false, lastProgress: -back, stuck: 0,
  };
}

const MAX_SPEED = 430;        // world units / second on tarmac
const BOOST_SPEED = 620;
const ACCEL = 360;
const TURN = 2.55;            // rad / second at full lock

export function stepKart(k, input, track, dt, raceTime) {
  const near = nearestOnTrack(track, k.x, k.y, k.sample);
  const prevSample = k.sample;
  k.sample = near.index; k.lateral = near.lateral;
  let delta = near.index - prevSample;
  const n = track.samples.length;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  if (!k.finished) k.progress += delta;
  k.offTrack = Math.abs(near.lateral) > TRACK_HALF;
  k.wrongWay = delta < -0.5 && k.speed > 60;

  if (k.spin > 0) {
    k.spin -= dt;
    k.angle += dt * 11;
    k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
  } else {
    const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
    const forward = k.vx * fx + k.vy * fy;
    const gripBase = k.drifting ? 2.1 : 7.5;
    // Steering bites harder at speed, never while stationary.
    const steerAuthority = Math.min(1, Math.abs(forward) / 130);
    const driftTurn = k.drifting ? 1.45 : 1;
    k.angle += input.steer * TURN * driftTurn * steerAuthority * dt * (forward < -5 ? -1 : 1);

    const cap = k.boost > 0 ? BOOST_SPEED : MAX_SPEED * (k.isPlayer ? 1 : k.skill);
    const surface = k.offTrack ? 0.52 : 1;
    if (input.throttle > 0) {
      const room = Math.max(0, 1 - forward / (cap * surface + 1));
      k.vx += fx * ACCEL * room * dt; k.vy += fy * ACCEL * room * dt;
    }
    if (input.brake > 0) {
      if (forward > 24) { k.vx -= fx * 520 * dt; k.vy -= fy * 520 * dt; }
      else { k.vx -= fx * 190 * dt; k.vy -= fy * 190 * dt; } // reverse
    }
    // Grip: kill sideways velocity, less while drifting so the kart slides.
    const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
    const fwd = k.vx * nfx + k.vy * nfy;
    const side = -k.vx * nfy + k.vy * nfx;
    const sideKept = side * Math.exp(-gripBase * dt);
    k.vx = nfx * fwd - nfy * sideKept;
    k.vy = nfy * fwd + nfx * sideKept;
    // Rolling drag, heavier off the tarmac.
    const drag = Math.exp(-(k.offTrack ? 0.85 : 0.16) * dt);
    k.vx *= drag; k.vy *= drag;
  }

  // Drift state: hold drift + steer at speed to charge; release to boost.
  const fwdNow = k.vx * Math.cos(k.angle) + k.vy * Math.sin(k.angle);
  if (k.spin <= 0 && input.drift && Math.abs(input.steer) > 0.25 && fwdNow > 190) {
    if (!k.drifting) { k.drifting = true; k.driftDir = Math.sign(input.steer); k.driftCharge = 0; }
    k.driftCharge = Math.min(1.6, k.driftCharge + dt);
  } else if (k.drifting) {
    k.drifting = false;
    if (k.driftCharge > 0.95) k.boost = Math.max(k.boost, 1.15);       // orange sparks
    else if (k.driftCharge > 0.45) k.boost = Math.max(k.boost, 0.65);  // blue sparks
    k.driftCharge = 0;
  }
  if (k.boost > 0) {
    k.boost -= dt;
    k.vx += Math.cos(k.angle) * 620 * dt;
    k.vy += Math.sin(k.angle) * 620 * dt;
  }
  if (k.shield > 0) k.shield -= dt;
  if (k.itemCooldown > 0) k.itemCooldown -= dt;

  k.x += k.vx * dt; k.y += k.vy * dt;
  k.speed = Math.hypot(k.vx, k.vy);

  // Lap counting off unwrapped progress (grid starts behind sample 0).
  const lapFloat = k.progress / track.samples.length;
  k.lap = Math.min(TOTAL_LAPS, Math.max(1, Math.floor(lapFloat) + 1));
  if (!k.finished && lapFloat >= TOTAL_LAPS) {
    k.finished = true; k.finishTime = raceTime;
  }
  // AI rescue: if a rival wedges on scenery, nudge it back to the ribbon.
  if (!k.isPlayer && raceTime > 2) {
    if (Math.abs(k.progress - k.lastProgress) < 0.02 && k.speed < 40) k.stuck += dt;
    else k.stuck = 0;
    k.lastProgress = k.progress;
    if (k.stuck > 2.2) {
      const p = pointAt(track, k.sample + 6, 0);
      k.x = p.x; k.y = p.y; k.angle = p.angle; k.vx = 0; k.vy = 0; k.stuck = 0;
    }
  }
}

// Rival brain: aim at a point up the ribbon on a personal racing line,
// brake for curvature, drift the tight bends, fire items with intent.
export function aiInput(k, track, racers, raceTime) {
  const lookAhead = 16 + k.speed * 0.075;
  const wobble = Math.sin(raceTime * 0.35 + k.aiWobble) * 26;
  const target = pointAt(track, k.sample + lookAhead, k.aiOffset + wobble);
  let want = Math.atan2(target.y - k.y, target.x - k.x) - k.angle;
  while (want > Math.PI) want -= 2 * Math.PI;
  while (want < -Math.PI) want += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, want * 2.4));

  // Rubber-banding, gentle: leaders ease off a touch, trailers push.
  const leader = Math.max(...racers.map((r) => r.progress));
  const gap = (leader - k.progress) / track.samples.length;
  const pace = 0.97 + Math.min(0.07, gap * 0.10) - (k.place === 1 ? 0.015 : 0);

  let curveAhead = 0;
  for (let o = 6; o < 34; o += 4) {
    curveAhead = Math.max(curveAhead, track.samples[(k.sample + o) % track.samples.length].curve);
  }
  const cornerSpeed = MAX_SPEED * k.skill * pace * (curveAhead > 0.85 ? 0.58 : curveAhead > 0.55 ? 0.74 : curveAhead > 0.32 ? 0.88 : 1);
  const throttle = k.speed < cornerSpeed + 30 ? 1 : 0;
  const brake = k.speed > cornerSpeed + 85 ? 1 : 0;
  const drift = curveAhead > 0.62 && k.speed > 250 && Math.abs(steer) > 0.45;
  return { steer, throttle, brake, drift, useItem: false };
}

export function rankRacers(racers) {
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((k, i) => { k.place = i + 1; });
  return sorted;
}

// Soft kart-to-kart bumps: separate overlapping karts, trade a little speed.
export function collideKarts(racers) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = 44;
      if (d2 > 0.01 && d2 < min * min) {
        const d = Math.sqrt(d2), push = (min - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          a.vx += ux * rel * 0.42; a.vy += uy * rel * 0.42;
          b.vx -= ux * rel * 0.42; b.vy -= uy * rel * 0.42;
        }
      }
    }
  }
}
