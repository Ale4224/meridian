# Meridian

An incremental game about an orrery whose rhythm is its economy.

**Play it: https://ale4224.github.io/meridian/**

- `dist/index.html`: the whole game in one file. Open it in a browser.
- `src/engine.js`: rules and all balance numbers, no DOM.
- `src/ui.js`, `src/audio.js`, `src/style.css`, `src/body.html`: interface and sound.
- `node tools/build.js`: rebuilds `dist/`.
- `bash tools/balance.sh`: five bot playthroughs in parallel, prints pacing (about 30 s).
