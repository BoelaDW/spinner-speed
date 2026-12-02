// node test.mjs: synthetic spinner sounds through the detector.
import { track, sustainedMax, fromFrequency, detectFundamental, spectrumDb } from "./dsp.js";

const sr = 48000;
let fails = 0;
function check(name, got, want, tol = 0.01) {
  const ok = Math.abs(got - want) / want <= tol;
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: got ${got.toFixed(2)}, want ${want.toFixed(2)}`);
}

// Whoosh train: tooth-pass harmonics + optional once-per-rev + motor whine + noise.
function synth({ seconds = 3, f, rev = f / 2, imbalance = 0, whine = 0, noise = 0.05, ramp = null }) {
  const n = sr * seconds, x = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const fi = ramp ? ramp(t) : f;
    ph += (2 * Math.PI * fi) / sr;
    x[i] = Math.sin(ph) + 0.5 * Math.sin(2 * ph + 0.3) + 0.25 * Math.sin(3 * ph + 1)
      + imbalance * Math.sin(ph / 2)
      + whine * Math.sin(ph * 3.5 * 2)  // 7 pole pairs on a 2-tip bar: 7*rev = 3.5*f
      + noise * (Math.random() * 2 - 1);
  }
  return x;
}

for (const f of [80, 191, 283, 520]) {
  const x = synth({ f });
  const r = detectFundamental(spectrumDb(x, 0, 16384), sr / 16384, 15, 1200);
  check(`steady ${f} Hz`, r.f, f, 0.005);
}

check("imbalance subharmonic ignored", detectFundamental(spectrumDb(synth({ f: 283, imbalance: 0.15 }), 0, 16384), sr / 16384, 15, 1200).f, 283, 0.005);
check("motor whine ignored", detectFundamental(spectrumDb(synth({ f: 283, whine: 0.8 }), 0, 16384), sr / 16384, 15, 1200).f, 283, 0.005);

// spin up 50 -> 300 Hz over 2 s then hold 1 s
const ramp = synth({ seconds: 3, f: 0, ramp: (t) => (t < 2 ? 50 + 125 * t : 300) });
const frames = track(ramp, sr, { fmin: 15, fmax: 1200 });
const top = sustainedMax(frames);
check("ramp sustained max", top.f, 300, 0.01);

const v = fromFrequency(300, 2, 300);
check("tip speed 300 Hz, 2 tips, 300 mm", v.tipSpeed, Math.PI * 0.3 * 150, 1e-9);

process.exit(fails ? 1 : 0);
