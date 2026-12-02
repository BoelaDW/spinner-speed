# Spinner Tip Speed

Measure a combat robot spinner's tip speed from its sound. Open the page, press **Listen**, spin up, press **Stop**.

**Live:** https://boeladw.github.io/spinner-speed/ · **Demo:** https://boeladw.github.io/spinner-speed/#demo

- Enter weapon diameter, number of teeth/tips (a bar = 2), and the tip-speed limit (default 90 m/s).
- The app finds the tooth-pass tone (revs/s × tips) with a harmonic-product-spectrum detector and reports the highest speed held for ~0.1 s.
- Optional motor KV + cell count + drive ratio bounds the search, so a harmonic can't give a reading 2× too high.
- Phone videos and audio files can be analysed too. Everything runs in the browser.

Maths: rev/s = tone ÷ tips; tip speed = π × diameter × rev/s.

`node test.mjs` runs the detector against synthetic spinner sounds.

## Look

A terminal UI in the browser: `term.js` is a small curses-style renderer that draws a character grid on a canvas. Like kitty, it draws box-drawing, block and braille glyphs itself, so lines always join. On top of that: a round-font banner with glitch reveal and idle tear, a row-flash boot, a typewriter header, braille spectrum and speed-trace graphs (btop style), a braille rotor that spins with the reading, a block meter with the limit marked, a blinking block cursor in the fields, and `label key ·` hints (space listen, f file, r reset band, t theme, tab/e edit fields).

Touch screens get an on-screen keypad, − + steppers and a big LISTEN button (no phone keyboard); on a computer it's point-and-click with the mouse wheel stepping values, and the keys still work. **copy / share result** gives the reading plus a `#r=` link that reopens it on any device.

`palettes.js` carries 17 desktop theme presets (default `phaeton`); pick one at the bottom or link `?theme=<name>`.
