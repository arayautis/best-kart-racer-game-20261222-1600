// main.js — LANTERN GP game loop and race direction: attract mode
// (the cup racing itself behind the title), countdown with rocket
// start, three laps against seven rivals, items, finish and results.
import { buildTrack, pointAt } from "./track.js";
import { makeKart, stepKart, aiInput, rankRacers, collideKarts, TOTAL_LAPS } from "./karts.js";
import { makePickups, stepItems, useItem, ITEM_INFO } from "./items.js";
import { Renderer, makeDecor } from "./render.js";
import { Input } from "./input.js";
import { SoundBank } from "./audio.js";

const canvas = document.getElementById("game");
const statusEl = document.getElementById("status");
const track = buildTrack();
const renderer = new Renderer(canvas, track, makeDecor(track));
const input = new Input(canvas);
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

let randState = 987654321;
function rand() {
  randState = (randState * 1664525 + 1013904223) >>> 0;
  return randState / 4294967296;
}

const game = {
  state: "attract", time: 0, raceTime: 0, countdown: 0,
  racers: [], world: null, standings: [],
  message: "", messageT: 0, attractFocus: 0, attractT: 0,
  snapCamera: false, playerLapSeen: 1, goBoostArmed: false,
};

function resetRace() {
  game.racers = Array.from({ length: 8 }, (_, i) => makeKart(track, i));
  game.world = makePickups(track);
  game.standings = rankRacers(game.racers);
  game.raceTime = 0; game.playerLapSeen = 1;
  renderer.particles.length = 0;
  renderer.camInit = false;
}

function say(text, seconds = 2.2) {
  game.message = text; game.messageT = seconds;
  statusEl.textContent = text;
}

function startCountdown() {
  resetRace();
  game.state = "countdown";
  game.countdown = 3.6;
  game.snapCamera = true;
  say("ON THE GRID — 3 LAPS", 2.4);
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === "pickup") {
      renderer.burst(e.x, e.y, "#ffd93f", 16, 150, 0.6, 4);
      if (e.kart.isPlayer) { sound.pickup(); say(ITEM_INFO[e.kart.item].label + " — SPACE!", 1.6); }
    } else if (e.type === "pad" && e.kart.isPlayer) {
      sound.boost(); renderer.burst(e.x, e.y, "#39c2ff", 12, 180, 0.5, 4);
    } else if (e.type === "turbo") {
      renderer.burst(e.x, e.y, "#ffd93f", 18, 220, 0.6, 5);
      if (e.kart.isPlayer) sound.boost();
    } else if (e.type === "rocket") {
      if (e.kart.isPlayer) sound.rocket();
    } else if (e.type === "boom") {
      renderer.burst(e.x, e.y, "#ff8c42", 30, 300, 0.8, 6);
      renderer.burst(e.x, e.y, "#ff5964", 18, 200, 0.7, 5);
      if (e.kart.isPlayer) { sound.boom(); renderer.shake = 1; say("ROCKET HIT!", 1.6); }
      else if (game.racers[0].place > e.kart.place) say(`${e.kart.name} GOT ROCKETED!`, 1.6);
    } else if (e.type === "spin") {
      renderer.burst(e.x, e.y, "#ffe74c", 16, 190, 0.7, 4);
      if (e.kart.isPlayer) { sound.spin(); renderer.shake = 0.7; say("YOU SPUN OUT!", 1.6); }
    } else if (e.type === "shieldpop") {
      renderer.burst(e.x, e.y, "#6ee7ff", 20, 210, 0.6, 4);
      if (e.kart.isPlayer) { sound.shieldPop(); say("SHIELD SAVED YOU!", 1.6); }
    } else if (e.type === "shield" && e.kart.isPlayer) {
      sound.pickup();
    }
  }
}

// Rival item brains: fire rockets at the kart ahead, drop peels when
// leading, burn turbos on straights, raise shields when threatened.
function aiUseItems(dt) {
  for (const k of game.racers) {
    if (k.isPlayer || !k.item || k.spin > 0 || k.finished) continue;
    k.aiItemT = (k.aiItemT || 0) + dt;
    if (k.aiItemT < 0.8) continue;
    const ahead = game.racers.some((r) => r !== k && r.progress > k.progress && r.progress - k.progress < 90);
    const curve = track.samples[(k.sample + 14) % track.samples.length].curve;
    let fire = false;
    if (k.item === "rocket") fire = ahead && rand() < 0.05;
    else if (k.item === "peel") fire = k.place <= 3 && rand() < 0.03;
    else if (k.item === "turbo") fire = curve < 0.3 && rand() < 0.05;
    else if (k.item === "shield") fire = rand() < 0.03;
    if (fire) { k.aiItemT = 0; const ev = []; useItem(k, game.world, game.racers, ev); handleEvents(ev); }
  }
}

function stepRace(dt, playerDriven) {
  game.raceTime += dt;
  const events = [];
  for (const k of game.racers) {
    let inp;
    if (k.isPlayer && playerDriven) {
      inp = input.read();
      if (inp.useItem && k.item) useItem(k, game.world, game.racers, events);
    } else {
      inp = aiInput(k, track, game.racers, game.raceTime);
    }
    if (k.finished) inp = { ...aiInput(k, track, game.racers, game.raceTime), throttle: 0.55 };
    stepKart(k, inp, track, dt, game.raceTime);
    // Drift sparks: yellow, then blue, then orange at full charge.
    if (k.drifting && Math.random() < 0.75) {
      const color = k.driftCharge > 0.95 ? "#ff8c42" : k.driftCharge > 0.45 ? "#39c2ff" : "#ffd93f";
      renderer.burst(k.x - Math.cos(k.angle) * 18, k.y - Math.sin(k.angle) * 18, color, 2, 90, 0.4, 3.5);
    }
    if (k.offTrack && k.speed > 170 && Math.random() < 0.5) {
      renderer.burst(k.x, k.y, "#e8cf9a", 2, 80, 0.5, 4);
    }
  }
  collideKarts(game.racers);
  stepItems(game.world, game.racers, track, dt, rand, events);
  aiUseItems(dt);
  handleEvents(events);
  game.standings = rankRacers(game.racers);

  const player = game.racers[0];
  if (playerDriven && player.lap > game.playerLapSeen && !player.finished) {
    game.playerLapSeen = player.lap;
    if (player.lap === TOTAL_LAPS) { say("🏁 FINAL LAP!", 2.6); sound.lap(true); }
    else { say(`LAP ${player.lap} / ${TOTAL_LAPS}`, 2.2); sound.lap(false); }
  }
  if (playerDriven && player.finished && game.state === "racing") {
    game.state = "finished";
    sound.fanfare();
    renderer.burst(player.x, player.y, "#ffd93f", 60, 340, 1.2, 6);
    renderer.burst(player.x, player.y, "#ff5964", 40, 280, 1.1, 5);
    say(player.place === 1 ? "YOU CROSS FIRST!" : "FINISH!", 3);
  }
}

// --- Screenshot staging (?shot=cover|grid|items|finish) -------------
// Real game states, arranged so each frame shows the cup at its best.
function stageAt(frac, spread) {
  const n = track.samples.length;
  game.racers.forEach((k, i) => {
    const idx = frac * n - i * spread;
    const p = pointAt(track, idx, (i % 3 - 1) * 48);
    k.x = p.x; k.y = p.y; k.angle = p.angle;
    k.sample = ((Math.round(idx) % n) + n) % n;
    k.progress = n + idx;              // lap 2
    k.lap = 2;
    k.vx = Math.cos(p.angle) * 380; k.vy = Math.sin(p.angle) * 380;
    k.speed = 380;
  });
  game.standings = rankRacers(game.racers);
  renderer.camInit = false; game.snapCamera = true;
}
function stageShot(name) {
  resetRace();
  if (name === "grid") {
    game.state = "countdown"; game.countdown = 2.4; game.snapCamera = true;
    renderer.camInit = false;
    say("ON THE GRID — 3 LAPS", 99);
  } else if (name === "items") {
    game.state = "racing"; game.raceTime = 74.2;
    stageAt(0.545, 11);
    const p = game.racers[0];
    p.item = "rocket"; p.shield = 5;
    game.racers[1].item = "turbo";
    game.world.peels.push({ x: p.x - Math.cos(p.angle) * 90, y: p.y - Math.sin(p.angle) * 90, owner: 2, age: 2 });
    const ev = [];
    game.racers[3].item = "rocket";
    useItem(game.racers[3], game.world, game.racers, ev);
    say("ITEM LANTERNS AHEAD!", 99);
  } else if (name === "finish") {
    game.state = "finished"; game.raceTime = 168.4;
    stageAt(0.012, 12);
    game.racers.forEach((k, i) => {
      k.finished = i < 5; k.finishTime = 164.2 + i * 2.7; k.lap = 3;
      k.progress = track.samples.length * 3 - i * 12;
    });
    game.standings = rankRacers(game.racers);
    renderer.burst(game.racers[0].x, game.racers[0].y, "#ffd93f", 50, 320, 9, 6);
  } else { // cover: mid-race action, player boosting through the pack
    game.state = "racing"; game.raceTime = 96.5;
    stageAt(0.075, 9);
    const p = game.racers[0];
    p.boost = 1.2; p.item = "rocket"; p.drifting = false;
    game.racers[1].boost = 0.8;
    game.racers[2].item = "shield"; game.racers[2].shield = 6;
    say("BOOST THROUGH THE PACK!", 99);
  }
}

resetRace();
if (shot) stageShot(shot);
else {
  // Attract mode starts already racing so the title sits over action.
  game.state = "attract";
  stageAt(0.16, 12);
  game.racers.forEach((k) => { k.lap = 1; k.progress -= track.samples.length; });
  game.state = "attract"; game.snapCamera = false;
}

let last = performance.now();
let beepedAt = 99;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.time += dt;
  if (game.messageT > 0 && !shot) game.messageT -= dt;
  const player = game.racers[0];

  if (input.pressed.has("KeyM")) { sound.muted = !sound.muted; say(sound.muted ? "SOUND OFF" : "SOUND ON", 1.2); }
  if (input.anyPress) sound.ensure();

  if (game.state === "attract") {
    game.attractT += dt;
    if (game.attractT > 6) { game.attractT = 0; game.attractFocus = (game.attractFocus + 1) % 8; }
    stepRace(dt, false);
    if (input.pressed.has("Enter") || input.pressed.has("Space")) startCountdown();
    else if (input.anyPress && !shot) startCountdown();
  } else if (game.state === "countdown") {
    game.countdown -= dt;
    const whole = Math.ceil(game.countdown);
    if (whole !== beepedAt && whole >= 0 && whole <= 3) { beepedAt = whole; sound.beep(whole === 0); }
    // Held on the grid (no brake: brake at a standstill is reverse);
    // a press of throttle right at GO boosts.
    for (const k of game.racers) { k.vx = 0; k.vy = 0; k.speed = 0; }
    if (game.countdown <= 0) {
      game.state = "racing"; game.raceTime = 0;
      const inp = input.read();
      if (inp.throttle) { player.boost = 0.9; say("ROCKET START!", 1.8); }
      else say("GO!", 1.2);
      beepedAt = 99;
    }
  } else if (game.state === "racing") {
    // Screenshot staging lets the AI drive the player kart too, so the
    // arranged pack stays on the racing line for the capture.
    stepRace(dt, !shot);
    if (input.pressed.has("KeyR")) startCountdown();
  } else if (game.state === "finished") {
    stepRace(dt, false);
    if (input.pressed.has("Enter") || input.pressed.has("Space")) startCountdown();
  }

  renderer.stepParticles(dt);
  sound.setEngine(Math.min(1, player.speed / 620), player.drifting, game.state === "racing" || game.state === "countdown");
  sound.music(dt, game.state === "racing");
  renderer.draw(game);
  game.snapCamera = false;
  input.endFrame();
}
requestAnimationFrame(frame);

// Exposed for playtest drivers and curious consoles.
window.__lanternGP = { game, track, startCountdown };
