// render.js — all drawing: sunset island, kerbed ribbon track, glowing
// item lanterns, eight distinct karts with drift sparks and boost
// flames, plus the HUD (place, lap, item slot, standings, minimap).
import { TRACK_HALF } from "./track.js";
import { ITEM_INFO } from "./items.js";

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Palm / pine / lantern-post decorations scattered off the ribbon.
export function makeDecor(track) {
  const rand = seeded(20261223);
  const decor = [];
  for (let i = 0; i < 340; i++) {
    const s = track.samples[(rand() * track.samples.length) | 0];
    const side = rand() < 0.5 ? -1 : 1;
    const dist = TRACK_HALF + 55 + rand() * 520;
    const x = s.x + s.nx * side * dist + (rand() - 0.5) * 160;
    const y = s.y + s.ny * side * dist + (rand() - 0.5) * 160;
    // Keep clear of every part of the ribbon, not just the seed sample.
    let clear = true;
    for (let j = 0; j < track.samples.length; j += 6) {
      const q = track.samples[j];
      if ((q.x - x) ** 2 + (q.y - y) ** 2 < (TRACK_HALF + 42) ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    const kind = rand();
    decor.push({ x, y, kind: kind < 0.55 ? "palm" : kind < 0.8 ? "pine" : "lantern", r: 16 + rand() * 22, rot: rand() * 6.28 });
  }
  return decor;
}

export class Renderer {
  constructor(canvas, track, decor) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.track = track; this.decor = decor;
    this.camX = 0; this.camY = 0; this.shake = 0;
    this.particles = [];
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.dpr = dpr;
  }
  burst(x, y, color, count, speed = 160, life = 0.6, size = 4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random()), max: life, color, size: size * (0.6 + Math.random()) });
    }
  }
  stepParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.exp(-2.2 * dt); p.vy *= Math.exp(-2.2 * dt);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  draw(game) {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const player = game.racers[0];
    const focus = game.state === "attract" ? game.racers[game.attractFocus % 8] : player;
    const lookX = focus.x + Math.cos(focus.angle) * 90;
    const lookY = focus.y + Math.sin(focus.angle) * 90;
    if (!this.camInit) { this.camX = lookX; this.camY = lookY; this.camInit = true; }
    const k = game.snapCamera ? 1 : 0.12;
    this.camX += (lookX - this.camX) * k;
    this.camY += (lookY - this.camY) * k;
    const zoom = Math.max(0.62, Math.min(1.05, Math.min(this.w, this.h) / 860));
    this.shake = Math.max(0, this.shake - 0.016);
    const shX = (Math.random() - 0.5) * this.shake * 14;
    const shY = (Math.random() - 0.5) * this.shake * 14;

    this.drawSea(game.time);
    ctx.save();
    ctx.translate(this.w / 2 + shX, this.h / 2 + shY);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.camX, -this.camY);
    this.view = { x: this.camX, y: this.camY, hw: this.w / zoom / 2 + 80, hh: this.h / zoom / 2 + 80 };
    this.drawIsland();
    this.drawTrack(game);
    this.drawPickups(game);
    for (const p of game.world.peels) this.drawPeel(p);
    const sorted = [...game.racers].sort((a, b) => a.y - b.y);
    for (const kart of sorted) this.drawKart(kart, game.time);
    for (const r of game.world.rockets) this.drawRocket(r, game.time);
    this.drawParticles();
    ctx.restore();

    this.drawHud(game, player);
    if (game.state === "attract") this.drawTitle(game);
    if (game.state === "countdown") this.drawCountdown(game);
    if (game.state === "finished") this.drawResults(game);
    if (game.message && game.messageT > 0) this.drawMessage(game);
  }

  drawSea(time) {
    const { ctx, w, h } = this;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#2b1a5e"); g.addColorStop(0.45, "#7b2d8b");
    g.addColorStop(0.75, "#e85d75"); g.addColorStop(1, "#ff9e5e");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Sun glitter bands on the water.
    ctx.globalAlpha = 0.16; ctx.fillStyle = "#ffd9a0";
    for (let i = 0; i < 26; i++) {
      const y = ((i * 97 + time * 14) % (h + 60)) - 30;
      const x = (i * 173) % w;
      ctx.fillRect(x, y, 60 + (i % 5) * 34, 3);
    }
    ctx.globalAlpha = 1;
  }

  ribbon(halfWidth, style) {
    const { ctx } = this, S = this.track.samples;
    ctx.beginPath();
    for (let i = 0; i <= S.length; i++) {
      const s = S[i % S.length];
      const x = s.x + s.nx * halfWidth, y = s.y + s.ny * halfWidth;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let i = S.length; i >= 0; i--) {
      const s = S[i % S.length];
      ctx.lineTo(s.x - s.nx * halfWidth, s.y - s.ny * halfWidth);
    }
    ctx.closePath(); ctx.fillStyle = style; ctx.fill();
  }

  drawIsland() {
    // Sand shore, then grass, both as fat ribbons under the track.
    this.ribbon(TRACK_HALF + 330, "#f2c879");
    this.ribbon(TRACK_HALF + 265, "#3f9e57");
    this.ribbon(TRACK_HALF + 250, "#47ad61");
    const { ctx } = this;
    for (const d of this.decor) {
      if (Math.abs(d.x - this.view.x) > this.view.hw || Math.abs(d.y - this.view.y) > this.view.hh) continue;
      if (d.kind === "palm") this.drawPalm(d);
      else if (d.kind === "pine") this.drawPine(d);
      else this.drawLanternPost(d);
    }
  }
  drawPalm(d) {
    const { ctx } = this;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath(); ctx.ellipse(d.x + 8, d.y + 10, d.r, d.r * 0.55, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#1e7a3c"; ctx.lineWidth = 7; ctx.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const a = d.rot + i * 0.9;
      ctx.beginPath(); ctx.moveTo(d.x, d.y);
      ctx.quadraticCurveTo(d.x + Math.cos(a) * d.r * 0.7, d.y + Math.sin(a) * d.r * 0.7,
        d.x + Math.cos(a) * d.r * 1.25, d.y + Math.sin(a) * d.r * 1.25 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = "#8a5a2b";
    ctx.beginPath(); ctx.arc(d.x, d.y, 6, 0, 6.29); ctx.fill();
  }
  drawPine(d) {
    const { ctx } = this;
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath(); ctx.ellipse(d.x + 7, d.y + 9, d.r, d.r * 0.5, 0, 0, 6.29); ctx.fill();
    for (const [r, c] of [[1, "#14532d"], [0.72, "#1b6b3a"], [0.45, "#22884a"]]) {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r * r, 0, 6.29); ctx.fill();
    }
  }
  drawLanternPost(d) {
    const { ctx } = this;
    const glow = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, 52);
    glow.addColorStop(0, "rgba(255,214,120,0.85)");
    glow.addColorStop(1, "rgba(255,160,60,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(d.x, d.y, 52, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffdf8e";
    ctx.beginPath(); ctx.arc(d.x, d.y, 9, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#8a4b12"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(d.x, d.y, 9, 0, 6.29); ctx.stroke();
  }

  drawTrack(game) {
    const { ctx } = this, S = this.track.samples;
    // Kerbs: alternating red/white blocks along both edges.
    for (let i = 0; i < S.length; i += 3) {
      const s = S[i], q = S[(i + 3) % S.length];
      ctx.fillStyle = (i / 3) % 2 ? "#e63946" : "#f8f9fa";
      for (const side of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(s.x + s.nx * side * (TRACK_HALF + 16), s.y + s.ny * side * (TRACK_HALF + 16));
        ctx.lineTo(q.x + q.nx * side * (TRACK_HALF + 16), q.y + q.ny * side * (TRACK_HALF + 16));
        ctx.lineTo(q.x + q.nx * side * TRACK_HALF, q.y + q.ny * side * TRACK_HALF);
        ctx.lineTo(s.x + s.nx * side * TRACK_HALF, s.y + s.ny * side * TRACK_HALF);
        ctx.closePath(); ctx.fill();
      }
    }
    this.ribbon(TRACK_HALF, "#333a4d");
    this.ribbon(TRACK_HALF - 10, "#3b4358");
    // Centre dashes.
    ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 5; ctx.setLineDash([26, 30]);
    ctx.beginPath();
    for (let i = 0; i <= S.length; i++) {
      const s = S[i % S.length];
      i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y);
    }
    ctx.stroke(); ctx.setLineDash([]);
    // Start / finish checker + gantry banner posts.
    const s0 = S[0];
    ctx.save(); ctx.translate(s0.x, s0.y); ctx.rotate(Math.atan2(s0.dy, s0.dx));
    for (let r = 0; r < 3; r++) for (let c = 0; c < 12; c++) {
      ctx.fillStyle = (r + c) % 2 ? "#111" : "#fff";
      ctx.fillRect(-18 + r * 12, -TRACK_HALF + c * (TRACK_HALF * 2 / 12), 12, TRACK_HALF * 2 / 12);
    }
    ctx.restore();
    for (const side of [1, -1]) {
      const gx = s0.x + s0.nx * side * (TRACK_HALF + 34);
      const gy = s0.y + s0.ny * side * (TRACK_HALF + 34);
      ctx.fillStyle = "#5b2a86";
      ctx.beginPath(); ctx.arc(gx, gy, 17, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ffd93f";
      ctx.beginPath(); ctx.arc(gx, gy, 10, 0, 6.29); ctx.fill();
    }
    // Grid slots.
    ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const back = 14 + Math.floor(i / 2) * 13;
      const s = S[S.length - back];
      const lat = i % 2 === 0 ? -52 : 52;
      ctx.save();
      ctx.translate(s.x + s.nx * lat, s.y + s.ny * lat);
      ctx.rotate(Math.atan2(s.dy, s.dx));
      ctx.strokeRect(-26, -17, 52, 34);
      ctx.restore();
    }
  }

  drawPickups(game) {
    const { ctx } = this;
    for (const pad of game.world.pads) {
      ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
      ctx.fillStyle = "#123a6d"; ctx.fillRect(-34, -40, 68, 80);
      ctx.fillStyle = "#39c2ff";
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 22 - 8, -26); ctx.lineTo(i * 22 + 12, 0); ctx.lineTo(i * 22 - 8, 26);
        ctx.lineTo(i * 22 - 20, 0); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    for (const l of game.world.lanterns) {
      if (!l.active) continue;
      const bob = Math.sin(game.time * 3 + l.bob) * 5;
      const glow = ctx.createRadialGradient(l.x, l.y + bob, 2, l.x, l.y + bob, 46);
      glow.addColorStop(0, "rgba(255,220,130,0.95)");
      glow.addColorStop(1, "rgba(255,140,40,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(l.x, l.y + bob, 46, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ff9f1c";
      ctx.beginPath(); ctx.ellipse(l.x, l.y + bob, 17, 21, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ffe8a3";
      ctx.beginPath(); ctx.ellipse(l.x, l.y + bob, 10, 14, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#7c2d12"; ctx.font = "bold 17px system-ui";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("?", l.x, l.y + bob + 1);
    }
  }

  drawPeel(p) {
    const { ctx } = this;
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath(); ctx.ellipse(3, 5, 16, 8, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#ffe74c"; ctx.lineWidth = 7; ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.4;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(Math.cos(a) * 12, Math.sin(a) * 12, Math.cos(a) * 19, Math.sin(a) * 19);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawRocket(r, time) {
    const { ctx } = this;
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.angle);
    const flame = 16 + Math.sin(time * 40) * 7;
    ctx.fillStyle = "#ff8c42";
    ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(-14 - flame, 0); ctx.lineTo(-14, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ff5964";
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 10, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffe8a3";
    ctx.beginPath(); ctx.ellipse(6, 0, 9, 6, 0, 0, 6.29); ctx.fill();
    ctx.restore();
  }

  drawKart(k, time) {
    const { ctx } = this;
    ctx.save(); ctx.translate(k.x, k.y);
    ctx.fillStyle = "rgba(0,0,0,0.30)";
    ctx.beginPath(); ctx.ellipse(5, 9, 30, 17, k.angle, 0, 6.29); ctx.fill();
    ctx.rotate(k.angle);
    // Boost flames.
    if (k.boost > 0) {
      const f = 30 + Math.sin(time * 42 + k.id) * 12;
      for (const off of [-9, 9]) {
        ctx.fillStyle = "#39c2ff";
        ctx.beginPath(); ctx.moveTo(-24, off - 5); ctx.lineTo(-24 - f, off); ctx.lineTo(-24, off + 5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#bdeaff";
        ctx.beginPath(); ctx.moveTo(-24, off - 2.5); ctx.lineTo(-24 - f * 0.55, off); ctx.lineTo(-24, off + 2.5); ctx.closePath(); ctx.fill();
      }
    }
    // Wheels.
    ctx.fillStyle = "#14161c";
    for (const [wx, wy] of [[16, -17], [16, 17], [-16, -18], [-16, 18]]) {
      ctx.beginPath(); ctx.roundRect(wx - 8, wy - 5, 16, 10, 4); ctx.fill();
    }
    // Body: nose, side pods, seat, spoiler.
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.roundRect(-24, -15, 50, 30, 10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(26, -9); ctx.lineTo(38, 0); ctx.lineTo(26, 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = k.dark;
    ctx.beginPath(); ctx.roundRect(-26, -19, 12, 38, 4); ctx.fill();   // spoiler
    ctx.beginPath(); ctx.roundRect(-8, -11, 20, 22, 7); ctx.fill();    // seat
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath(); ctx.roundRect(12, -4, 16, 8, 4); ctx.fill();      // nose stripe
    // Driver: suit + helmet with visor.
    ctx.fillStyle = k.dark;
    ctx.beginPath(); ctx.arc(-1, 0, 10, 0, 6.29); ctx.fill();
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(1, 0, 9, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#17202e";
    ctx.beginPath(); ctx.ellipse(6, 0, 5, 7, 0, 0, 6.29); ctx.fill();
    ctx.restore();

    // Name plate + place, readable at screenshot size.
    ctx.font = "bold 15px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const label = `${k.place} ${k.name}`;
    const wdt = ctx.measureText(label).width + 16;
    ctx.fillStyle = k.isPlayer ? "rgba(255,180,0,0.92)" : "rgba(10,12,28,0.72)";
    ctx.beginPath(); ctx.roundRect(k.x - wdt / 2, k.y - 52, wdt, 22, 11); ctx.fill();
    ctx.fillStyle = k.isPlayer ? "#231300" : "#fff";
    ctx.fillText(label, k.x, k.y - 40);
    if (k.shield > 0) {
      ctx.strokeStyle = "rgba(110,231,255,0.9)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(k.x, k.y, 38 + Math.sin(time * 5) * 3, 0, 6.29); ctx.stroke();
    }
    if (k.spin > 0) {
      ctx.fillStyle = "#ffe74c"; ctx.font = "bold 20px system-ui";
      for (let i = 0; i < 3; i++) {
        const a = time * 7 + i * 2.1;
        ctx.fillText("★", k.x + Math.cos(a) * 26, k.y - 26 + Math.sin(a) * 8);
      }
    }
  }

  drawParticles() {
    const { ctx } = this;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  panel(x, y, w, h, alpha = 0.72) {
    const { ctx } = this;
    ctx.fillStyle = `rgba(12,10,36,${alpha})`;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = "rgba(255,205,90,0.65)"; ctx.lineWidth = 2; ctx.stroke();
  }

  drawHud(game, player) {
    const { ctx, w, h } = this;
    if (game.state === "attract") return;
    // Place + lap, top-left, huge.
    this.panel(16, 14, 196, 92);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffd93f"; ctx.font = "900 52px system-ui";
    ctx.fillText(`${player.place}${["st", "nd", "rd"][player.place - 1] || "th"}`, 30, 66);
    ctx.fillStyle = "#fff"; ctx.font = "bold 21px system-ui";
    ctx.fillText(`LAP ${player.lap}/3`, 128, 50);
    ctx.font = "600 16px system-ui"; ctx.fillStyle = "#cfd6ff";
    ctx.fillText(formatTime(game.raceTime), 128, 76);
    // Item slot, top-centre.
    const ix = w / 2 - 46;
    this.panel(ix, 14, 92, 92, 0.8);
    if (player.item) {
      const info = ITEM_INFO[player.item];
      ctx.fillStyle = info.color; ctx.font = "900 46px system-ui"; ctx.textAlign = "center";
      ctx.fillText(info.icon, w / 2, 66);
      ctx.fillStyle = "#fff"; ctx.font = "bold 11px system-ui";
      ctx.fillText(info.label, w / 2, 94);
      ctx.fillStyle = "#ffd93f"; ctx.font = "bold 12px system-ui";
      ctx.fillText("SPACE", w / 2, 124);
    } else {
      ctx.fillStyle = "rgba(255,255,255,0.45)"; ctx.font = "900 34px system-ui"; ctx.textAlign = "center";
      ctx.fillText("?", w / 2, 62);
      ctx.font = "bold 11px system-ui";
      ctx.fillText("ITEM LANTERN", w / 2, 90);
    }
    // Standings, top-right.
    const sx = w - 176;
    this.panel(sx, 14, 160, 8 * 24 + 14);
    ctx.textAlign = "left"; ctx.font = "bold 16px system-ui";
    game.standings.forEach((k, i) => {
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.arc(sx + 20, 40 + i * 24, 7, 0, 6.29); ctx.fill();
      ctx.fillStyle = k.isPlayer ? "#ffd93f" : "#fff";
      ctx.fillText(`${i + 1}  ${k.name}${k.finished ? "  🏁" : ""}`, sx + 36, 46 + i * 24);
    });
    // Speed + drift charge, bottom-left.
    this.panel(16, h - 104, 210, 88);
    ctx.fillStyle = "#fff"; ctx.font = "900 40px system-ui"; ctx.textAlign = "left";
    ctx.fillText(`${Math.round(player.speed * 0.24)}`, 30, h - 52);
    ctx.font = "bold 15px system-ui"; ctx.fillStyle = "#cfd6ff";
    ctx.fillText("km/h", 112, h - 52);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath(); ctx.roundRect(30, h - 40, 180, 12, 6); ctx.fill();
    const charge = Math.min(1, player.driftCharge / 0.95);
    ctx.fillStyle = player.boost > 0 ? "#39c2ff" : charge > 0.98 ? "#ff8c42" : charge > 0.45 ? "#39c2ff" : "#ffd93f";
    if (charge > 0 || player.boost > 0) {
      ctx.beginPath(); ctx.roundRect(30, h - 40, 180 * (player.boost > 0 ? 1 : charge), 12, 6); ctx.fill();
    }
    ctx.fillStyle = "#fff"; ctx.font = "bold 11px system-ui";
    ctx.fillText(player.boost > 0 ? "BOOST!" : "DRIFT — SHIFT + STEER", 30, h - 20);
    this.drawMinimap(game);
    if (player.wrongWay && game.state === "racing") {
      ctx.fillStyle = "#ff5964"; ctx.font = "900 34px system-ui"; ctx.textAlign = "center";
      ctx.fillText("⚠ WRONG WAY!", w / 2, 160);
    }
    this.drawTouchPedals();
  }

  drawMinimap(game) {
    const { ctx, w, h } = this;
    const mw = 190, mh = 170, mx = w - mw - 16, my = h - mh - 16;
    this.panel(mx, my, mw, mh, 0.66);
    const S = this.track.samples;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const s of S) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y); }
    const scale = Math.min((mw - 24) / (maxX - minX), (mh - 24) / (maxY - minY));
    const px = (x) => mx + mw / 2 + (x - (minX + maxX) / 2) * scale;
    const py = (y) => my + mh / 2 + (y - (minY + maxY) / 2) * scale;
    ctx.strokeStyle = "#e8ecff"; ctx.lineWidth = 7; ctx.lineJoin = "round";
    ctx.beginPath();
    S.forEach((s, i) => i === 0 ? ctx.moveTo(px(s.x), py(s.y)) : ctx.lineTo(px(s.x), py(s.y)));
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = "#111";
    ctx.fillRect(px(S[0].x) - 5, py(S[0].y) - 5, 10, 10);
    for (const k of game.racers) {
      ctx.fillStyle = k.color;
      ctx.strokeStyle = k.isPlayer ? "#fff" : "rgba(0,0,0,0.5)";
      ctx.lineWidth = k.isPlayer ? 3 : 1;
      ctx.beginPath(); ctx.arc(px(k.x), py(k.y), k.isPlayer ? 7 : 5, 0, 6.29); ctx.fill(); ctx.stroke();
    }
  }

  drawTouchPedals() {
    if (!("ontouchstart" in window)) return;
    const { ctx, w, h } = this;
    ctx.globalAlpha = 0.4; ctx.fillStyle = "#0c0a24";
    const btn = (x, y, bw, bh, label) => {
      ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 16); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.fillStyle = "#fff";
      ctx.font = "900 26px system-ui"; ctx.textAlign = "center";
      ctx.fillText(label, x + bw / 2, y + bh / 2 + 9);
      ctx.globalAlpha = 0.4; ctx.fillStyle = "#0c0a24";
    };
    btn(14, h * 0.66, w * 0.13, h * 0.3, "◀");
    btn(w * 0.17, h * 0.66, w * 0.13, h * 0.3, "▶");
    btn(w * 0.74, h * 0.66, w * 0.11, h * 0.3, "▼");
    btn(w * 0.87, h * 0.66, w * 0.11, h * 0.3, "▲");
    btn(w * 0.74, h * 0.44, w * 0.11, h * 0.18, "DRIFT");
    btn(w * 0.87, h * 0.44, w * 0.11, h * 0.18, "ITEM");
    ctx.globalAlpha = 1;
  }

  drawTitle(game) {
    const { ctx, w, h } = this;
    const grad = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    grad.addColorStop(0, "rgba(20,8,54,0.88)");
    grad.addColorStop(1, "rgba(20,8,54,0)");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h * 0.62);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd93f";
    ctx.font = `900 ${Math.min(96, w / 9)}px system-ui`;
    ctx.shadowColor = "rgba(255,120,40,0.9)"; ctx.shadowBlur = 26;
    ctx.fillText("LANTERN GP", w / 2, h * 0.17);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff"; ctx.font = `bold ${Math.min(30, w / 34)}px system-ui`;
    ctx.fillText("SUNSET KART CUP — 8 KARTS · 3 LAPS · ITEM LANTERNS", w / 2, h * 0.17 + 48);
    ctx.font = "600 19px system-ui"; ctx.fillStyle = "#ffe8a3";
    ctx.fillText("Drift the hairpins for boost · grab a lantern · rocket the kart ahead · cross first!", w / 2, h * 0.17 + 82);
    // Controls card + start prompt, bottom centre over the live race.
    const cw = Math.min(760, w - 40);
    this.panel(w / 2 - cw / 2, h - 150, cw, 132, 0.82);
    ctx.fillStyle = "#fff"; ctx.font = "bold 19px system-ui";
    ctx.fillText("↑ / W drive    ↓ / S brake    ← → steer    SHIFT drift    SPACE item    M mute", w / 2, h - 108);
    ctx.font = "600 16px system-ui"; ctx.fillStyle = "#cfd6ff";
    ctx.fillText("Touch pedals work too. Blue chevron pads boost; sand slows you — unless it is the shortcut.", w / 2, h - 80);
    const pulse = 0.72 + Math.sin(game.time * 4) * 0.28;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#ffd93f"; ctx.font = "900 30px system-ui";
    ctx.fillText("PRESS ENTER OR TAP TO RACE", w / 2, h - 40);
    ctx.globalAlpha = 1;
  }

  drawCountdown(game) {
    const { ctx, w, h } = this;
    const n = Math.ceil(game.countdown);
    ctx.textAlign = "center";
    ctx.fillStyle = n <= 0 ? "#7ee081" : "#ffd93f";
    ctx.font = "900 150px system-ui";
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 24;
    ctx.fillText(n <= 0 ? "GO!" : String(n), w / 2, h * 0.42);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff"; ctx.font = "bold 24px system-ui";
    ctx.fillText("Hold ↑ — release on GO for a rocket start!", w / 2, h * 0.42 + 52);
  }

  drawMessage(game) {
    const { ctx, w } = this;
    ctx.textAlign = "center";
    ctx.globalAlpha = Math.min(1, game.messageT);
    ctx.fillStyle = "#ffd93f"; ctx.font = "900 44px system-ui";
    ctx.shadowColor = "rgba(0,0,0,0.7)"; ctx.shadowBlur = 16;
    ctx.fillText(game.message, w / 2, 190);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }

  drawResults(game) {
    const { ctx, w, h } = this;
    ctx.fillStyle = "rgba(14,8,40,0.55)"; ctx.fillRect(0, 0, w, h);
    const cw = Math.min(560, w - 40), ch = 470;
    const x = w / 2 - cw / 2, y = h / 2 - ch / 2;
    this.panel(x, y, cw, ch, 0.92);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd93f"; ctx.font = "900 52px system-ui";
    const place = game.racers[0].place;
    ctx.fillText(place === 1 ? "🏆 YOU WIN!" : `FINISHED ${place}${["st", "nd", "rd"][place - 1] || "th"}`, w / 2, y + 66);
    ctx.fillStyle = "#fff"; ctx.font = "bold 20px system-ui";
    ctx.fillText("LANTERN GP — FINAL STANDINGS", w / 2, y + 100);
    ctx.textAlign = "left"; ctx.font = "bold 21px system-ui";
    game.standings.forEach((k, i) => {
      const ry = y + 142 + i * 34;
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.arc(x + 52, ry - 7, 10, 0, 6.29); ctx.fill();
      ctx.fillStyle = k.isPlayer ? "#ffd93f" : "#fff";
      ctx.fillText(`${i + 1}.  ${k.name}`, x + 76, ry);
      ctx.textAlign = "right";
      ctx.fillText(k.finished ? formatTime(k.finishTime) : "racing…", x + cw - 40, ry);
      ctx.textAlign = "left";
    });
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd93f"; ctx.font = "900 24px system-ui";
    ctx.fillText("PRESS ENTER TO RACE AGAIN", w / 2, y + ch - 26);
  }
}

export function formatTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}
