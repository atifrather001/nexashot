// NexaShot scrolling capture: works out how far the content moved between two
// frames of the same screen area and which rows of each frame to keep.
// It only does the maths; the caller copies rows (scrollCapture.html draws them
// onto a canvas, scripts/stitch-test.cjs checks them against known images).
//
// Each row of a frame is reduced to a "signature": the average brightness of
// BANDS vertical strips. Two frames are compared row by row on signatures,
// which is fast and ignores tiny colour noise.
(function (root) {
  "use strict";

  const BANDS = 48;
  const ALL = Array.from({ length: BANDS }, (_, k) => k);
  const MATCH_LIMIT = 5; // average band difference that always counts as a match

  function signature(frame) {
    const { data, width, height } = frame;
    const sig = new Float32Array(height * BANDS);
    const bandW = width / BANDS;
    for (let y = 0; y < height; y++) {
      const row = y * width * 4;
      for (let b = 0; b < BANDS; b++) {
        const x0 = Math.floor(b * bandW);
        const x1 = Math.max(x0 + 1, Math.floor((b + 1) * bandW));
        let s = 0, n = 0;
        for (let x = x0; x < x1; x += 2) {
          const i = row + x * 4;
          s += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
          n++;
        }
        sig[y * BANDS + b] = s / n;
      }
    }
    return sig;
  }

  // bands: which column strips to compare (default all of them).
  function rowDiff(a, ai, b, bi, bands = ALL) {
    let s = 0;
    const oa = ai * BANDS, ob = bi * BANDS;
    for (const k of bands) s += Math.abs(a[oa + k] - b[ob + k]);
    return s / bands.length;
  }

  // Detail in a row: how much its bands differ from each other. Blank rows
  // match anything, so they carry little weight when scoring an offset.
  function rowDetail(a, ai, bands = ALL) {
    const o = ai * BANDS;
    let mn = 255, mx = 0;
    for (const k of bands) { const v = a[o + k]; if (v < mn) mn = v; if (v > mx) mx = v; }
    return mx - mn;
  }

  class Stitcher {
    constructor(width, height, opts = {}) {
      this.width = width;
      this.height = height;
      this.maxHeight = opts.maxHeight || 30000;
      this.prev = null;      // signature of the last accepted frame
      this.base = 0;         // output row of the last accepted frame's row 0
      this.outEnd = 0;       // output rows written so far
      this.top = 0;          // rows at the top that never move (sticky header)
      this.footer = 0;       // rows at the bottom that never move (sticky footer)
      this.lastDy = 0;
      this.frames = 0;
    }

    /**
     * frame: { data, width, height } RGBA. cursor: { top, bottom } rows the
     * mouse pointer covers in the frame, or null when it is outside the area.
     * Returns { status, dy, writes: [{ from, to, outY }] } where each write
     * copies frame rows [from, to) to output row outY, in order. status is
     * "first", "added", "same" (nothing moved), "lost" (no overlap: scrolled
     * too fast, or up) or "full" (hit the height limit).
     */
    add(frame, cursor = null) {
      const H = this.height;
      const sig = signature(frame);
      if (!this.prev) {
        this.prev = sig;
        this.outEnd = H;
        this.frames = 1;
        return { status: "first", dy: 0, writes: [{ from: 0, to: H, outY: 0 }] };
      }
      const P = this.prev;

      // Nothing moved?
      let same = 0;
      for (let y = 0; y < H; y++) same += rowDiff(P, y, sig, y);
      if (same / H < 0.35) return { status: "same", dy: 0, writes: [] };

      // Columns that stayed put (a sidebar, the window next door) would pull
      // the match towards "no movement", so compare only the ones that moved.
      // A column counts as still when nearly all of its rows are unchanged,
      // so a small flicker in it (a clock, a badge) doesn't make it "moving".
      const moving = [];
      for (let k = 0; k < BANDS; k++) {
        let changed = 0;
        for (let y = 0; y < H; y++) if (Math.abs(P[y * BANDS + k] - sig[y * BANDS + k]) > 1) changed++;
        if (changed / H > 0.12) moving.push(k);
      }
      const bands = moving.length >= 2 ? moving : ALL;

      // Sticky header / footer: rows that stay the same at the same place. A
      // row counts as still when nearly all of the moving columns are
      // unchanged, so a flicker at the edge of the area doesn't hide the
      // header. A header seen before is kept unless it really changed.
      const cap = Math.floor(H * 0.3);
      const still = (y, frac) => {
        let n = 0;
        const o = y * BANDS;
        for (const k of bands) if (Math.abs(P[o + k] - sig[o + k]) < 1) n++;
        return n >= bands.length * frac;
      };
      let top = 0;
      while (top < cap && still(top, 0.95)) top++;
      if (this.top > top) {
        let keep = true;
        for (let y = 0; y < this.top && keep; y++) keep = still(y, 0.85);
        if (keep) top = this.top;
      }
      let bottom = 0;
      while (bottom < cap && still(H - 1 - bottom, 0.95)) bottom++;
      if (this.footer > bottom) {
        let keep = true;
        for (let y = 0; y < this.footer && keep; y++) keep = still(H - 1 - y, 0.85);
        if (keep) bottom = this.footer;
      }

      const end = H - bottom;          // content rows are [top, end)
      const content = end - top;
      const minOverlap = Math.max(16, Math.floor(content * 0.1));
      const maxDy = content - minOverlap;
      if (maxDy < 1) return { status: "lost", dy: 0, writes: [] };

      // Score each offset on a sample of rows, weighting rows by their detail.
      const cost = (dy, step) => {
        let s = 0, w = 0;
        for (let r = top; r < end - dy; r += step) {
          const wt = 1 + rowDetail(sig, r, bands) / 16;
          s += rowDiff(sig, r, P, r + dy, bands) * wt;
          w += wt;
        }
        return w ? s / w : Infinity;
      };
      const scored = [];
      for (let dy = 1; dy <= maxDy; dy++) {
        const step = Math.max(1, Math.floor((end - dy - top) / 120));
        scored.push({ dy, c: cost(dy, step) });
      }
      scored.sort((a, b) => a.c - b.c);
      // Check the best few on every row.
      const finalists = scored.slice(0, 6).map(({ dy }) => ({ dy, c: cost(dy, 1) }));
      finalists.sort((a, b) => a.c - b.c);
      let best = finalists[0];
      // Repeating content (tables, blank space) can match at several offsets:
      // among near-equal ones, keep the one closest to the last scroll step.
      if (best && this.lastDy) {
        const near = finalists.filter((f) => f.c <= best.c + 0.25);
        near.sort((a, b) => Math.abs(a.dy - this.lastDy) - Math.abs(b.dy - this.lastDy));
        best = near[0];
      }
      // A match is good when it's close, or clearly better than any other
      // offset: something sitting over the content (the Dock, the pointer, a
      // translucent bar) adds about the same cost to every offset.
      const rival = best && scored.find((f) => Math.abs(f.dy - best.dy) > 3);
      const clear = rival && best.c * 2 < rival.c;
      if (!best || !(best.c <= MATCH_LIMIT || (clear && best.c <= MATCH_LIMIT * 3))) {
        return { status: "lost", dy: 0, writes: [] };
      }

      const dy = best.dy;
      const prevEnd = Math.min(this.outEnd, this.base + end); // drop the old footer
      const base = this.base + dy;
      const newFrom = Math.max(top, prevEnd - base); // first row not seen before
      // Write every content row, not just the new ones: a row is best taken
      // from the latest frame, where it sits higher up and clear of anything
      // covering the bottom of the area (the Dock, a translucent bar). Rows
      // under the pointer are skipped unless they're new; a later frame,
      // with those rows moved up past the pointer, fills them in.
      const cTop = cursor ? Math.max(top, Math.min(end, Math.floor(cursor.top))) : end;
      const cBot = cursor ? Math.max(cTop, Math.min(end, Math.ceil(cursor.bottom))) : end;
      // Rows just under a sticky header are only written when new: the
      // header's soft bottom edge can shimmer and be mistaken for content.
      const guard = top > 0 ? Math.min(minOverlap - 1, Math.max(6, Math.round(H * 0.012))) : 0;
      const writes = [];
      const push = (from, to) => {
        from = Math.max(from, Math.min(top + guard, newFrom));
        if (to > from) writes.push({ from, to, outY: base + from });
      };
      push(top, cTop);
      push(Math.max(cTop, newFrom), cBot);
      push(cBot, end);

      this.prev = sig;
      this.base = base;
      this.outEnd = base + end;
      this.top = top;
      this.footer = bottom;
      this.lastDy = dy;
      this.frames++;
      return { status: this.outEnd + bottom >= this.maxHeight ? "full" : "added", dy, writes };
    }

    /** Final height, and the footer rows to copy from the last accepted frame. */
    finish() {
      if (!this.prev) return { height: 0, footer: null };
      const height = this.outEnd + this.footer;
      return { height, footer: this.footer ? { from: this.height - this.footer, to: this.height, outY: this.outEnd } : null };
    }
  }

  Stitcher.signature = signature;
  if (typeof module !== "undefined" && module.exports) module.exports = Stitcher;
  else root.SnapshotStitcher = Stitcher;
})(typeof self !== "undefined" ? self : this);
