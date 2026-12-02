// Signal processing for spinner tip-speed estimation.
// Pure functions, no DOM: shared by the page and the node tests.

// In-place iterative radix-2 FFT. re/im length must be a power of two.
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const hannCache = new Map();
function hann(n) {
  if (!hannCache.has(n)) {
    const w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    hannCache.set(n, w);
  }
  return hannCache.get(n);
}

// Spectrum of samples[start .. start+N) in dB (N/2 bins).
export function spectrumDb(samples, start, N) {
  const w = hann(N);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = (samples[start + i] || 0) * w[i];
  fft(re, im);
  const out = new Float32Array(N / 2);
  for (let i = 0; i < N / 2; i++) out[i] = 10 * Math.log10(re[i] * re[i] + im[i] * im[i] + 1e-20);
  return out;
}

function median(arr) {
  const s = Float32Array.from(arr).sort();
  return s[s.length >> 1];
}

// Peak position (in bins) near `bin`, refined with parabolic interpolation.
function refinePeak(db, bin, halfWidth) {
  let best = Math.max(1, Math.round(bin - halfWidth));
  const hi = Math.min(db.length - 2, Math.round(bin + halfWidth));
  for (let i = best; i <= hi; i++) if (db[i] > db[best]) best = i;
  const a = db[best - 1], b = db[best], c = db[best + 1];
  const d = a - 2 * b + c;
  const off = d < 0 ? (0.5 * (a - c)) / d : 0;
  return { bin: best + Math.max(-0.5, Math.min(0.5, off)), db: b };
}

// Find the fundamental of the strongest harmonic series in [fmin, fmax].
// db: spectrum in dB, binHz: Hz per bin. Uses a log harmonic product
// spectrum (sum of dB at f, 2f, 3f ...) so a series beats a lone loud tone,
// then refines the frequency from the harmonic peaks themselves.
export function detectFundamental(db, binHz, fmin, fmax, harmonics = 3) {
  const lo = Math.max(2, Math.ceil(fmin / binHz));
  const hi = Math.min(Math.floor(fmax / binHz), Math.floor((db.length - 2) / harmonics));
  if (hi <= lo) return null;
  const floor = median(db.subarray(lo, Math.min(db.length, hi * harmonics)));

  let bestBin = -1, bestScore = -Infinity;
  for (let b = lo; b <= hi; b++) {
    let score = 0;
    for (let k = 1; k <= harmonics; k++) {
      // tolerate one bin of drift per harmonic
      const c = b * k;
      score += Math.max(db[c - 1], db[c], db[c + 1]) - floor;
    }
    // the fundamental itself must stand out, or HPS chases noise
    if (db[b] - floor < 6) score -= 1000;
    if (score > bestScore) { bestScore = score; bestBin = b; }
  }
  if (bestBin < 0) return null;

  // Octave check: an unbalanced bar adds a weak once-per-rev tone below the
  // tooth-pass tone, and HPS may lock onto it. If 2x is >10 dB louder, the
  // lower one is that subharmonic, so step up to the tooth-pass series.
  while (bestBin * 2 <= hi && db[bestBin * 2] - db[bestBin] > 10) bestBin *= 2;

  let sumW = 0, sumF = 0;
  for (let k = 1; k <= harmonics; k++) {
    const p = refinePeak(db, bestBin * k, Math.max(1, k));
    const w = Math.pow(10, (p.db - floor) / 20);
    if (p.db - floor > 3) { sumF += w * (p.bin * binHz) / k; sumW += w; }
  }
  const f = sumW > 0 ? sumF / sumW : bestBin * binHz;
  return { f, prominence: db[bestBin] - floor, score: bestScore / harmonics };
}

// Track the fundamental through a recording.
export function track(samples, sampleRate, { N = 8192, hop = 2048, fmin, fmax, minProminence = 10 }) {
  const binHz = sampleRate / N;
  const frames = [];
  let maxRms = 0;
  for (let start = 0; start + N <= samples.length; start += hop) {
    let s = 0;
    for (let i = start; i < start + N; i += 4) s += samples[i] * samples[i];
    const rms = Math.sqrt(s / (N / 4));
    maxRms = Math.max(maxRms, rms);
    const res = detectFundamental(spectrumDb(samples, start, N), binHz, fmin, fmax);
    frames.push({ t: (start + N / 2) / sampleRate, start, rms, f: res ? res.f : NaN, prominence: res ? res.prominence : 0 });
  }
  for (const fr of frames) {
    fr.valid = fr.prominence >= minProminence && fr.rms > 0.05 * maxRms && isFinite(fr.f);
  }
  return frames;
}

// Highest frequency held for `hold` consecutive valid frames (median of the
// window), so a single glitched frame can't set the result.
export function sustainedMax(frames, hold = 5) {
  let best = null;
  for (let i = 0; i + hold <= frames.length; i++) {
    const win = frames.slice(i, i + hold);
    if (!win.every((f) => f.valid)) continue;
    const fs = win.map((f) => f.f).sort((a, b) => a - b);
    const m = fs[hold >> 1];
    // reject windows that jump around (harmonic flips)
    if (fs[fs.length - 1] / fs[0] > 1.08) continue;
    if (!best || m > best.f) best = { f: m, t: win[hold >> 1].t, frame: i + (hold >> 1) };
  }
  return best;
}

// Physics. f = tooth-pass frequency (Hz), teeth = impacts per rev.
export function fromFrequency(f, teeth, diameterMm) {
  const revPerSec = f / teeth;
  return {
    revPerSec,
    rpm: revPerSec * 60,
    tipSpeed: Math.PI * (diameterMm / 1000) * revPerSec,
  };
}

export function maxRpmFor(limit, diameterMm) {
  return (limit / (Math.PI * (diameterMm / 1000))) * 60;
}
