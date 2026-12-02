# Spinner Tip Speed

Measure a combat robot spinner's tip speed from its sound. Open the page, press **Listen**, spin up, press **Stop**.

**Live:** https://boeladw.github.io/spinner-speed/ · **Demo:** https://boeladw.github.io/spinner-speed/#demo

- Enter weapon diameter, number of teeth/tips (a bar = 2), and the tip-speed limit (default 90 m/s).
- The app finds the tooth-pass tone (revs/s × tips) with a harmonic-product-spectrum detector and reports the highest speed held for ~0.1 s.
- Optional motor KV + cell count + drive ratio bounds the search, so a harmonic can't give a reading 2× too high.
- Phone videos and audio files can be analysed too. Everything runs in the browser.

Maths: rev/s = tone ÷ tips; tip speed = π × diameter × rev/s.

`node test.mjs` runs the detector against synthetic spinner sounds.
