// ============================================================
//  main2d.js — bring the painted Reach up, then keep the page turning.
// ============================================================
'use strict';

(function () {
  const E = RES.ENGINE, G = RES.GAME, UI = RES.UI, G_ = G.G;
  let lastFrame = 0, nextFrame = 0, started = false, fails = 0;
  const FRAME_MS = 1000 / 60;

  function boot() {
    if (started) return; started = true;
    try {
      UI.progress(12, 'Stretching the canvas…');
      E.init(document.getElementById('gl'));
      UI.progress(30, 'Mixing the Reach…');
      UI.init();
      G_.mode = 'title';
      UI.progress(54, 'Painting Oakhaven…');
      G.loadZone('oakhaven', 1500, 1240, { snap: true });
      E.setCinematic({ x: 1500, y: 1010, zoom: 1.10 });
      UI.progress(82, 'Lighting the lamps…');
      UI.bootTitle();
      UI.progress(100, 'Tuning the Reach…');
      setTimeout(() => UI.ready(), 520);
      requestAnimationFrame(loop);
    } catch (err) {
      showFatal(err);
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) { lastFrame = now; nextFrame = now; return; }
    // A painted 60 Hz chronicle does not need 120/144 redraws a second.
    // An accumulator avoids the trap of skipping every second 144 Hz frame
    // (which would silently deliver 48 FPS instead of 60).
    if (!nextFrame) nextFrame = now;
    if (now < nextFrame - 1) return;
    const dt = Math.min(.05, Math.max(0, (now - (lastFrame || now)) / 1000));
    lastFrame = now;
    nextFrame += FRAME_MS;
    if (nextFrame < now - FRAME_MS * 2) nextFrame = now + FRAME_MS;
    try {
      G.update(dt);
      E.render(G_);
      E.tickPerformance(dt);
      UI.tick(dt);
      fails = 0;
    } catch (err) {
      fails++;
      if (fails > 3) { showFatal(err); return; }
      try { console.error('Resonance frame:', err); } catch (e) { /* no console */ }
    }
  }

  function showFatal(err) {
    try { console.error(err); } catch (e) { /* no console */ }
    const f = document.getElementById('fatal');
    const t = document.getElementById('fatal-text');
    if (t) t.textContent = 'The page could not start: ' + (err && err.message ? err.message : String(err));
    if (f) f.hidden = false;
    const l = document.getElementById('loading');
    if (l) l.classList.add('hidden');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
