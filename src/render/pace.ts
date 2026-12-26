// Decides which screen refreshes get a new picture, so fast screens (120 or 144 a second) don't heat up a laptop for nothing.
// It draws every 2nd, 3rd ... refresh, always evenly spaced, because an uneven rhythm looks worse than a lower number.
export class Pacer {
  private last = 0; private drawn = -1e9; private count = 0; private gaps = new Float32Array(15).fill(16.7); private i = 0; private sorted = new Float32Array(15); private every = 1;
  // t = time given by requestAnimationFrame, cap = most pictures a second (0 = no limit)
  due(t: number, cap: number): boolean {
    const gap = t - this.last; this.last = t; if (!cap) return true;
    if (gap > 1 && gap < 100) {
      this.gaps[this.i] = gap; this.i = (this.i + 1) % this.gaps.length;
      if (this.i === 0) { this.sorted.set(this.gaps); this.sorted.sort(); this.every = Math.max(1, Math.floor(1000 / cap / this.sorted[7] + 0.25)); }
    }
    this.count++; if (this.count < this.every && t - this.drawn < (1000 / cap) * 0.92) return false;
    this.count = 0; this.drawn = t; return true;
  }
}
