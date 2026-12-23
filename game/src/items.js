// items.js — item lanterns, boost pads, and the four comeback items:
// Turbo Star (boost), Rocket Lantern (homes to the kart ahead),
// Peel (dropped trap, one clean spin), Bubble Shield (blocks one hit).
import { ITEM_ROWS, BOOST_PADS, pointAt } from "./track.js";

export const ITEM_INFO = {
  turbo:  { label: "TURBO STAR",     icon: "★", color: "#ffd93f" },
  rocket: { label: "ROCKET LANTERN", icon: "➤", color: "#ff5964" },
  peel:   { label: "PEEL",           icon: "◐", color: "#ffe74c" },
  shield: { label: "BUBBLE SHIELD",  icon: "◎", color: "#6ee7ff" },
};

// Weighted by position: trailers draw comebacks, the leader draws defence.
export function rollItem(place, rand) {
  const table = place <= 2
    ? [["peel", 4], ["shield", 3], ["turbo", 2], ["rocket", 1]]
    : place <= 5
      ? [["turbo", 3], ["rocket", 3], ["peel", 2], ["shield", 2]]
      : [["turbo", 4], ["rocket", 4], ["shield", 1], ["peel", 1]];
  let total = 0;
  for (const [, w] of table) total += w;
  let r = rand() * total;
  for (const [name, w] of table) { r -= w; if (r <= 0) return name; }
  return "turbo";
}

export function makePickups(track) {
  const lanterns = [];
  for (const frac of ITEM_ROWS) {
    for (const lateral of [-64, 0, 64]) {
      const p = pointAt(track, frac * track.samples.length, lateral);
      lanterns.push({ x: p.x, y: p.y, active: true, respawn: 0, bob: lanterns.length * 0.9 });
    }
  }
  const pads = BOOST_PADS.map((pad) => {
    const p = pointAt(track, pad.at * track.samples.length, pad.lateral);
    return { x: p.x, y: p.y, angle: p.angle };
  });
  return { lanterns, pads, rockets: [], peels: [] };
}

export function hitKart(victim, events) {
  if (victim.shield > 0) {
    victim.shield = 0;
    events.push({ type: "shieldpop", x: victim.x, y: victim.y, kart: victim });
    return false;
  }
  if (victim.spin > 0) return false;   // exactly one spin per hit
  victim.spin = 1.15;
  victim.drifting = false; victim.driftCharge = 0; victim.boost = 0;
  events.push({ type: "spin", x: victim.x, y: victim.y, kart: victim });
  return true;
}

export function useItem(k, world, racers, events) {
  if (!k.item || k.spin > 0) return;
  const item = k.item; k.item = null;
  if (item === "turbo") {
    k.boost = Math.max(k.boost, 1.5);
    events.push({ type: "turbo", x: k.x, y: k.y, kart: k });
  } else if (item === "shield") {
    k.shield = 9;
    events.push({ type: "shield", x: k.x, y: k.y, kart: k });
  } else if (item === "peel") {
    const bx = k.x - Math.cos(k.angle) * 46, by = k.y - Math.sin(k.angle) * 46;
    world.peels.push({ x: bx, y: by, owner: k.id, age: 0 });
    events.push({ type: "peel", x: bx, y: by, kart: k });
  } else if (item === "rocket") {
    // Target the nearest racer ahead on progress; leader fires straight.
    let target = null, bestGap = Infinity;
    for (const r of racers) {
      const gap = r.progress - k.progress;
      if (r !== k && gap > 0 && gap < bestGap) { bestGap = gap; target = r; }
    }
    world.rockets.push({
      x: k.x + Math.cos(k.angle) * 40, y: k.y + Math.sin(k.angle) * 40,
      angle: k.angle, speed: 640, owner: k.id, target, life: 6, sample: k.sample,
    });
    events.push({ type: "rocket", x: k.x, y: k.y, kart: k });
  }
}

export function stepItems(world, racers, track, dt, rand, events) {
  for (const l of world.lanterns) {
    if (!l.active) {
      l.respawn -= dt;
      if (l.respawn <= 0) l.active = true;
      continue;
    }
    for (const k of racers) {
      if (k.item || k.itemCooldown > 0 || k.finished) continue;
      if ((k.x - l.x) ** 2 + (k.y - l.y) ** 2 < 42 * 42) {
        l.active = false; l.respawn = 6;
        k.item = rollItem(k.place, rand);
        k.itemCooldown = 1.2;
        events.push({ type: "pickup", x: l.x, y: l.y, kart: k });
        break;
      }
    }
  }
  for (const pad of world.pads) {
    for (const k of racers) {
      if ((k.x - pad.x) ** 2 + (k.y - pad.y) ** 2 < 52 * 52 && k.spin <= 0) {
        if (k.boost < 0.55) events.push({ type: "pad", x: pad.x, y: pad.y, kart: k });
        k.boost = Math.max(k.boost, 0.85);
      }
    }
  }
  for (let i = world.rockets.length - 1; i >= 0; i--) {
    const r = world.rockets[i];
    r.life -= dt;
    if (r.target && !r.target.finished) {
      const want = Math.atan2(r.target.y - r.y, r.target.x - r.x);
      let turn = want - r.angle;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      r.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
    }
    r.x += Math.cos(r.angle) * r.speed * dt;
    r.y += Math.sin(r.angle) * r.speed * dt;
    let dead = r.life <= 0;
    for (const k of racers) {
      if (k.id === r.owner || k.finished) continue;
      if ((k.x - r.x) ** 2 + (k.y - r.y) ** 2 < 40 * 40) {
        hitKart(k, events);
        events.push({ type: "boom", x: r.x, y: r.y, kart: k });
        dead = true; break;
      }
    }
    if (dead) world.rockets.splice(i, 1);
  }
  for (let i = world.peels.length - 1; i >= 0; i--) {
    const p = world.peels[i];
    p.age += dt;
    let dead = p.age > 40;
    for (const k of racers) {
      if (k.finished || (k.id === p.owner && p.age < 1.2)) continue;
      if ((k.x - p.x) ** 2 + (k.y - p.y) ** 2 < 34 * 34) {
        hitKart(k, events);
        dead = true; break;
      }
    }
    if (dead) world.peels.splice(i, 1);
  }
}
