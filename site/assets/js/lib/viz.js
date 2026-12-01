// A stand-in for the R1 Bluetooth fork's visualizer (%vz) in the preview:
// mirrored bars across the album art in the accent colour, over a dashed
// centre line, at the fork's default 15 frames a second. The music is made
// up: a falling spectrum, a kick drum at 120 bpm and some wobble.

export const FPS = 15;
const PITCH = 15;   // px from one bar to the next
const BAR = 10;     // bar width

export class Visualizer {
  constructor(rect) {
    this.rect = rect;
    this.n = Math.floor(rect.w / PITCH);
    this.h = new Float32Array(this.n);
    this.seed = Array.from({ length: this.n }, (_, i) => [1.3 + ((i * 7919) % 97) / 40, ((i * 104729) % 360) / 57.3]);
  }

  /** Move the bars on to time t (seconds). */
  step(t) {
    const beat = t % 0.5;
    const kick = Math.exp(-beat / 0.09);
    const snare = Math.exp(-Math.abs(beat - 0.25) / 0.05) * (Math.floor(t * 2) % 2);
    for (let i = 0; i < this.n; i++) {
      const f = i / this.n;
      const [speed, phase] = this.seed[i];
      const env = 0.85 * (1 - f) ** 1.6 + 0.04;
      const wobble = 0.5 + 0.5 * Math.sin(t * speed * 3 + phase) * Math.sin(t * speed * 1.1 + phase * 2);
      const target = env * (0.35 + 0.65 * wobble) + kick * 0.5 * (1 - f) ** 3 + snare * 0.25 * Math.exp(-((f - 0.45) ** 2) / 0.02);
      // bars jump up and fall back slowly, as a meter does
      this.h[i] = Math.max(Math.min(target, 1), this.h[i] * 0.72);
    }
  }

  /** Draw the bars on a 2D canvas context, over what is already there. */
  draw(ctx, hex) {
    const { x, y, w, h } = this.rect;
    const mid = y + Math.floor(h / 2);
    const max = h * 0.27;
    const x0 = x + Math.floor((w - (this.n - 1) * PITCH - BAR) / 2);
    ctx.save();
    ctx.fillStyle = `#${hex}`;
    for (let i = 0; i < this.n; i++) {
      const half = Math.round(this.h[i] * max);
      const bx = x0 + i * PITCH;
      if (half < 2) {
        ctx.globalAlpha = 0.7;
        ctx.fillRect(bx, mid, BAR, 1);
      } else {
        ctx.globalAlpha = 0.55;
        ctx.fillRect(bx, mid - half, BAR, 2 * half);
      }
    }
    ctx.restore();
  }
}
