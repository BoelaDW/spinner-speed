// A tiny terminal renderer: a character grid drawn on a canvas.
// Like kitty, box-drawing, block, braille and a few symbol glyphs are drawn as
// shapes that fill the cell, so lines always join no matter the font.

// arms: u d l r (uppercase = heavy), * = rounded corner, - = dashed
const BOX = {
  "─": "lr", "│": "ud", "┌": "rd", "┐": "ld", "└": "ru", "┘": "lu", "├": "udr", "┤": "udl", "┬": "lrd", "┴": "lru", "┼": "udlr",
  "╭": "dr*", "╮": "dl*", "╯": "ul*", "╰": "ur*", "╴": "l", "╵": "u", "╶": "r", "╷": "d",
  "━": "LR", "┃": "UD", "┄": "lr-", "┆": "ud-", "╌": "lr-", "╎": "ud-",
};
const LOWER = "▁▂▃▄▅▆▇█", LEFT = "▏▎▍▌▋▊▉█", SHADE = { "░": 0.28, "▒": 0.52, "▓": 0.78 };
const SHAPES = new Set(["▪", "■", "●", "◖", "◗", "❯", "▸", "▾", "▼", "▲", "▐", "▀"]);
export const isCustom = (ch) => BOX[ch] || LOWER.includes(ch) || LEFT.includes(ch) || SHADE[ch] || SHAPES.has(ch) ||
  (ch >= "⠀" && ch <= "⣿");

export class Term {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext("2d");
    this.cols = 80; this.grid = []; this.fs = 14; this.cw = 8.4; this.ch = 20;
  }
  async init(fs, lh = 1.5) {
    this.fs = fs;
    const fam = '"JetBrains Mono"';
    try {
      await Promise.race([
        Promise.all([document.fonts.load(`400 ${fs}px ${fam}`), document.fonts.load(`700 ${fs}px ${fam}`)]),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    } catch {}
    this.font = (b) => `${b ? 700 : 400} ${fs}px ${fam}, ui-monospace, monospace`;
    this.g.font = this.font(false);
    this.cw = this.g.measureText("M".repeat(20)).width / 20;
    this.ch = Math.round(fs * lh);
  }
  begin(cols) { this.cols = cols; this.grid = []; }
  row(y) {
    while (this.grid.length <= y) this.grid.push(new Array(this.cols).fill(null));
    return this.grid[y];
  }
  // o: { bg, bold, glow, heavy }
  put(y, x, text, fg = "fg", o = {}) {
    if (y < 0) return;
    const r = this.row(y);
    let i = 0;
    for (const ch of text) {
      const cx = x + i++;
      if (cx < 0 || cx >= this.cols) continue;
      r[cx] = { c: ch, fg, bg: o.bg, b: o.bold, gl: o.glow, hv: o.heavy };
    }
  }
  bg(y, x, w, color) {
    const r = this.row(y);
    for (let cx = Math.max(0, x); cx < Math.min(this.cols, x + w); cx++) r[cx] = r[cx] ? { ...r[cx], bg: color } : { c: " ", fg: "fg", bg: color };
  }
  get rows() { return this.grid.length; }

  render(pal, rowFx) {
    const { g, cw, ch } = this, dpr = window.devicePixelRatio || 1;
    const W = Math.ceil(this.cols * cw), H = this.rows * ch;
    if (this.c.width !== Math.round(W * dpr) || this.c.height !== Math.round(H * dpr)) {
      this.c.width = Math.round(W * dpr); this.c.height = Math.round(H * dpr);
      this.c.style.width = `${W}px`; this.c.style.height = `${H}px`;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = pal.bg; g.fillRect(0, 0, W, H);
    g.textBaseline = "middle";
    const col = (c) => pal[c] || c;
    for (let y = 0; y < this.rows; y++) {
      const fx = rowFx ? rowFx(y) : null;
      if (fx === "hidden") continue;
      const flash = fx === "flash", r = this.grid[y], py = y * ch;
      if (flash) { g.fillStyle = pal.fg; g.fillRect(0, py, W, ch); }
      // backgrounds
      if (!flash) for (let x = 0; x < this.cols; x++) {
        const cell = r[x]; if (!cell || !cell.bg) continue;
        let x2 = x; while (x2 + 1 < this.cols && r[x2 + 1] && r[x2 + 1].bg === cell.bg) x2++;
        g.fillStyle = col(cell.bg); g.fillRect(x * cw - 0.3, py, (x2 - x + 1) * cw + 0.6, ch); x = x2;
      }
      // glyphs: runs of plain text share one fillText
      for (let x = 0; x < this.cols; x++) {
        const cell = r[x]; if (!cell || cell.c === " ") continue;
        const color = flash ? pal.bg : col(cell.fg);
        if (cell.gl && !flash) { g.shadowColor = color; g.shadowBlur = 7; }
        if (isCustom(cell.c)) {
          this.glyph(cell.c, x * cw, py, color, cell.hv);
        } else {
          let s = cell.c, x2 = x;
          while (x2 + 1 < this.cols) {
            const n = r[x2 + 1];
            if (!n || n.c === " " || isCustom(n.c) || n.fg !== cell.fg || n.b !== cell.b || n.gl !== cell.gl) break;
            s += n.c; x2++;
          }
          g.font = this.font(cell.b); g.fillStyle = color;
          g.fillText(s, x * cw, py + ch / 2 + 1);
          x = x2;
        }
        g.shadowBlur = 0;
      }
    }
  }

  glyph(c, x, y, color, heavy) {
    const { g, cw, ch } = this, lw = Math.max(1, this.fs * 0.09) * (heavy ? 2.1 : 1);
    g.fillStyle = color; g.strokeStyle = color;
    const arms = BOX[c];
    if (arms) {
      const cx = x + cw / 2, cy = y + ch / 2, e = 0.5;   // overlap edges so cells join
      const hv = arms !== arms.toLowerCase();
      g.lineWidth = hv ? lw * 2 : lw; g.lineCap = "butt";
      g.setLineDash(arms.includes("-") ? [cw / 4, cw / 4] : []);
      const end = { u: [cx, y - e], d: [cx, y + ch + e], l: [x - e, cy], r: [x + cw + e, cy] };
      g.beginPath();
      if (arms.includes("*")) {
        const v = arms[0], h = arms[1], rad = Math.min(cw, ch) / 2;
        g.moveTo(...end[v]);
        g.lineTo(cx, v === "u" ? cy - rad : cy + rad);
        g.arcTo(cx, cy, h === "l" ? cx - rad : cx + rad, cy, rad);
        g.lineTo(...end[h]);
      } else {
        for (const k of arms.toLowerCase().replace(/[-*]/g, "")) { g.moveTo(cx, cy); g.lineTo(...end[k]); }
      }
      g.stroke(); g.setLineDash([]);
      return;
    }
    let i;
    if ((i = LOWER.indexOf(c)) >= 0) { const h = ((i + 1) / 8) * ch; g.fillRect(x - 0.2, y + ch - h, cw + 0.4, h); return; }
    if ((i = LEFT.indexOf(c)) >= 0) { g.fillRect(x, y - 0.2, ((i + 1) / 8) * cw, ch + 0.4); return; }
    if (SHADE[c]) { g.globalAlpha = SHADE[c]; g.fillRect(x, y, cw, ch); g.globalAlpha = 1; return; }
    if (c >= "⠀" && c <= "⣿") {
      const bits = c.charCodeAt(0) - 0x2800, d = Math.max(1.5, cw * 0.26);
      const pos = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [0, 3], [1, 3]];
      for (let b = 0; b < 8; b++) if (bits & (1 << b)) {
        const [px, py] = pos[b];
        g.fillRect(x + (px + 0.5) * (cw / 2) - d / 2, y + (py + 0.5) * (ch / 4) - d / 2, d, d);
      }
      return;
    }
    const cx = x + cw / 2, cy = y + ch / 2;
    g.lineWidth = lw * 1.4; g.lineJoin = "round"; g.lineCap = "round";
    switch (c) {
      case "▪": { const s = cw * 0.55; g.fillRect(cx - s / 2, cy - s / 2 + ch * 0.18, s, s); break; }
      case "■": { const s = cw * 0.75; g.fillRect(cx - s / 2, cy - s / 2, s, s); break; }
      case "●": g.beginPath(); g.arc(cx, cy, cw * 0.38, 0, 7); g.fill(); break;
      case "◖": g.beginPath(); g.arc(x + cw, cy, ch / 2, Math.PI / 2, Math.PI * 1.5); g.fill(); break;
      case "◗": g.beginPath(); g.arc(x, cy, ch / 2, -Math.PI / 2, Math.PI / 2); g.fill(); break;
      case "❯": g.beginPath(); g.moveTo(x + cw * 0.3, cy - ch * 0.22); g.lineTo(x + cw * 0.72, cy); g.lineTo(x + cw * 0.3, cy + ch * 0.22); g.stroke(); break;
      case "▸": g.beginPath(); g.moveTo(x + cw * 0.3, cy - ch * 0.16); g.lineTo(x + cw * 0.75, cy); g.lineTo(x + cw * 0.3, cy + ch * 0.16); g.fill(); break;
      case "▾": g.beginPath(); g.moveTo(x + cw * 0.18, cy - ch * 0.1); g.lineTo(x + cw * 0.82, cy - ch * 0.1); g.lineTo(cx, cy + ch * 0.15); g.fill(); break;
      case "▼": g.beginPath(); g.moveTo(x + cw * 0.08, cy - ch * 0.16); g.lineTo(x + cw * 0.92, cy - ch * 0.16); g.lineTo(cx, cy + ch * 0.22); g.fill(); break;
      case "▲": g.beginPath(); g.moveTo(x + cw * 0.08, cy + ch * 0.16); g.lineTo(x + cw * 0.92, cy + ch * 0.16); g.lineTo(cx, cy - ch * 0.22); g.fill(); break;
      case "▐": g.fillRect(cx, y, cw / 2, ch); break;
      case "▀": g.fillRect(x, y, cw, ch / 2); break;
    }
  }
}

// Braille canvas: 2x4 dots per cell, like btop's graphs.
export class Dots {
  constructor(w, h) { this.w = w; this.h = h; this.bits = new Uint8Array(w * h); }
  set(x, y) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w * 2 || y >= this.h * 4) return;
    const map = [[0, 1, 2, 6], [3, 4, 5, 7]];
    this.bits[(y >> 2) * this.w + (x >> 1)] |= 1 << map[x & 1][y & 3];
  }
  vline(x, y0, y1) { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.set(x, y); }
  line(x0, y0, x1, y1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
  }
  cell(cx, cy) { return this.bits[cy * this.w + cx]; }
  char(cx, cy) { const b = this.cell(cx, cy); return b ? String.fromCharCode(0x2800 + b) : " "; }
}
