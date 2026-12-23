// input.js — keyboard (arrows/WASD, Shift drift, Space item) and
// on-screen touch pedals drawn by the renderer; mouse clicks start
// and restart. One input object the physics reads each frame.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false, item: false };
    this.pressed = new Set();       // edge-triggered, cleared each frame
    this.anyPress = false;
    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
      if (!e.repeat) { this.pressed.add(e.code); this.anyPress = true; }
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    window.addEventListener("blur", () => this.keys.clear());
    this.canvas = canvas;
    this.pointers = new Map();
    canvas.addEventListener("pointerdown", (e) => {
      this.anyPress = true;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.updateTouch();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (this.pointers.has(e.pointerId)) {
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.updateTouch();
      }
    });
    const release = (e) => { this.pointers.delete(e.pointerId); this.updateTouch(); };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
  }
  // Touch zones are screen fractions, matching the drawn pedals.
  updateTouch() {
    const w = window.innerWidth, h = window.innerHeight;
    const t = { left: false, right: false, gas: false, brake: false, drift: false, item: false };
    for (const p of this.pointers.values()) {
      const x = p.x / w, y = p.y / h;
      if (y > 0.62 && x < 0.16) t.left = true;
      else if (y > 0.62 && x < 0.32) t.right = true;
      else if (y > 0.62 && x > 0.86) t.gas = true;
      else if (y > 0.62 && x > 0.72) t.brake = true;
      else if (y > 0.40 && y <= 0.62 && x > 0.86) t.item = true;
      else if (y > 0.40 && y <= 0.62 && x > 0.72) t.drift = true;
    }
    this.touch = t;
  }
  read() {
    const k = this.keys, t = this.touch;
    const steer = ((k.has("ArrowRight") || k.has("KeyD") || t.right) ? 1 : 0)
                - ((k.has("ArrowLeft") || k.has("KeyA") || t.left) ? 1 : 0);
    return {
      steer,
      throttle: (k.has("ArrowUp") || k.has("KeyW") || t.gas) ? 1 : 0,
      brake: (k.has("ArrowDown") || k.has("KeyS") || t.brake) ? 1 : 0,
      drift: k.has("ShiftLeft") || k.has("ShiftRight") || k.has("KeyK") || t.drift,
      useItem: this.pressed.has("Space") || this.pressed.has("KeyJ") || t.item,
    };
  }
  endFrame() { this.pressed.clear(); this.anyPress = false; }
}
