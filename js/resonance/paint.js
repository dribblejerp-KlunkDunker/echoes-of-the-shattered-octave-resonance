// ============================================================
//  paint.js — the painterly 2D art of Resonance.
//
//  No image files: every wall, stone, leaf and roof in this mode is
//  painted into an offscreen canvas at load, from the same palette the
//  classic game uses (css/style.css) and the books' own descriptions:
//  Oakhaven is timber and thatch; Whisper-Grove is lilac marble; the
//  Hedge is near-black thorn; the Reach is burnt-gold at dusk.
//
//  Everything returns a canvas with a base anchor. The engine y-sorts
//  those anchors, so a traveller can walk behind a roof or in front of
//  a well and be occluded correctly.
// ============================================================
'use strict';

RES.PAINT = (function () {
  // ---------------------------------------------------------------- basics
  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true;
    return c;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = (r, arr) => arr[(r() * arr.length) | 0];
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (amt > 0) { r = lerp(r, 255, amt); g = lerp(g, 255, amt); b = lerp(b, 255, amt); }
    else { r *= 1 + amt; g *= 1 + amt; b *= 1 + amt; }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function path(g, pts, close) {
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    if (close !== false) g.closePath();
  }
  function grain(g, w, h, alpha, size, r) {
    for (let i = 0; i < (w * h) / (size * 14); i++) {
      const x = r() * w, y = r() * h, s = .4 + r() * size;
      g.fillStyle = r() > .5 ? 'rgba(255,244,220,' + (alpha * r()) + ')' : 'rgba(0,0,0,' + (alpha * r()) + ')';
      g.fillRect(x, y, s, s);
    }
  }
  // a painterly stroke: a tapered, slightly bowed line
  function stroke(g, x, y, len, ang, wid, col, alpha, bow) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(0, (bow || 0) * len, len / 2, 0);
    g.strokeStyle = col; g.globalAlpha = alpha == null ? 1 : alpha;
    g.lineWidth = wid; g.lineCap = 'round';
    g.stroke(); g.restore();
  }
  function blob(g, x, y, rx, ry, col, a, rot) {
    g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(rx, ry);
    const grd = g.createRadialGradient(0, 0, .1, 0, 0, 1);
    grd.addColorStop(0, rgba(col, a)); grd.addColorStop(1, rgba(col, 0));
    g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 1, 0, 6.2832); g.fill(); g.restore();
  }

  // ---------------------------------------------------------------- tiles
  const TILE = 512;
  const texCache = {};
  function tex(name) {
    if (texCache[name]) return texCache[name];
    let c;
    const r = rng(name.length * 9173 + 41);
    switch (name) {
      case 'grass': c = grassTile(r, '#586640', '#74834b', '#9aa45c', '#40502f', false); break;
      case 'grass_dry': c = grassTile(r, '#74683d', '#96864c', '#b8a361', '#514a2b', true); break;
      case 'grass_dark': c = grassTile(r, '#2b3527', '#3a4730', '#4c5a39', '#1d261c', false); break;
      case 'cobble': c = cobbleTile(r, '#5a554a', '#8a8274', '#3b3832', '#6f695d'); break;
      case 'cobble_warm': c = cobbleTile(r, '#665b49', '#9a886d', '#40382c', '#7c6c55'); break;
      case 'dirt': c = dirtTile(r, '#4f4130', '#66533d', '#3a2f24'); break;
      case 'stone': c = stoneTile(r, '#575349', '#8c8577', '#3a3730', 60); break;
      case 'stone_cold': c = stoneTile(r, '#454b50', '#727b80', '#2b3034', 40); break;
      case 'marble': c = marbleTile(r, '#8e829a', '#b7a9bd', '#6b6079', '#d9ccd6'); break;
      case 'tomb': c = tombTile(r, '#4a4050', '#64566c', '#332c3b'); break;
      case 'brick': c = brickTile(r, '#4a3430', '#6d4b42', '#2f211f', '#8a6250'); break;
      case 'wood': c = plankTile(r, '#4a3424', '#6f4e33', '#312217'); break;
      case 'thatch': c = thatchTile(r, '#6d5a34', '#92804a', '#4d3f26'); break;
      case 'slate': c = slateTile(r, '#3e4248', '#5c626b', '#2b2e33'); break;
      case 'wool': c = woolTile(r, '#4b5142', '#646a55', '#34392d'); break;
      case 'water': c = waterTile(r); break;
      default: c = grassTile(r, '#4d5934', '#68743e', '#88904c', '#35422a', false);
    }
    texCache[name] = c;
    return c;
  }
  function grassTile(r, base, mid, hi, dark, dry) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 620; i++) {
      const x = r() * TILE, y = r() * TILE, l = 1.5 + r() * 4.5, a = -1.54 + r() * .26;
      stroke(g, x, y, l, a, .5 + r() * 1, pick(r, [mid, shade(hi, -.06), dark, mid]), .06 + r() * .12, .08);
    }
    for (let i = 0; i < 140; i++) blob(g, r() * TILE, r() * TILE, 10 + r() * 40, 6 + r() * 22, r() > .5 ? hi : dark, .04 + r() * .06, r() * 6);
    if (!dry) for (let i = 0; i < 26; i++) {
      g.fillStyle = pick(r, ['#c6b06a', '#a9b06a', '#d0c590']);
      g.beginPath(); g.arc(r() * TILE, r() * TILE, .9 + r() * 1.4, 0, 6.3); g.fill();
    }
    grain(g, TILE, TILE, .08, 2, r);
    return c;
  }
  function cobbleTile(r, base, hi, dark, mid) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = dark; g.fillRect(0, 0, TILE, TILE);
    const s = 26;
    for (let gy = -1; gy < TILE / s + 1; gy++) for (let gx = -1; gx < TILE / s + 1; gx++) {
      const x = gx * s + (gy % 2 ? s / 2 : 0) + r() * 4, y = gy * s + r() * 4;
      const w = s * (.7 + r() * .35), h = s * (.55 + r() * .3);
      g.beginPath();
      g.moveTo(x + r() * 4, y);
      g.lineTo(x + w, y + r() * 3);
      g.lineTo(x + w - r() * 4, y + h);
      g.lineTo(x + r() * 3, y + h - r() * 2);
      g.closePath();
      g.fillStyle = pick(r, [base, mid, shade(base, .06), shade(mid, -.08)]);
      g.fill();
      g.strokeStyle = 'rgba(20,16,12,.5)'; g.lineWidth = 1.6; g.stroke();
      g.strokeStyle = rgba(hi, .3); g.lineWidth = 1; g.beginPath(); g.moveTo(x + 2, y + h - 1); g.lineTo(x + 3, y + 1); g.stroke();
    }
    g.fillStyle = 'rgba(40,34,26,.18)';
    for (let i = 0; i < 900; i++) g.fillRect(r() * TILE, r() * TILE, 1 + r() * 2, 1 + r() * 2);
    grain(g, TILE, TILE, .1, 2.4, r);
    return c;
  }
  function dirtTile(r, base, mid, dark) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 60; i++) blob(g, r() * TILE, r() * TILE, 20 + r() * 70, 12 + r() * 40, r() > .5 ? mid : dark, .06 + r() * .08, r() * 6);
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = pick(r, [mid, dark, shade(base, .1), '#5c4b35']);
      g.globalAlpha = .2 + r() * .5; g.fillRect(r() * TILE, r() * TILE, 1 + r() * 3, 1 + r() * 2);
    }
    for (let i = 0; i < 40; i++) { g.globalAlpha = .3; g.fillStyle = '#6b6252'; g.beginPath(); g.arc(r() * TILE, r() * TILE, 1 + r() * 3, 0, 6.3); g.fill(); }
    g.globalAlpha = 1; return c;
  }
  function stoneTile(r, base, hi, dark, cell) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = dark; g.fillRect(0, 0, TILE, TILE);
    for (let y = -cell; y < TILE + cell; y += cell * .72) {
      let x = -cell * (r() * .6);
      while (x < TILE + cell) {
        const w = cell * (.8 + r() * 1.2), h = cell * (.5 + r() * .3);
        g.beginPath(); g.moveTo(x, y + r() * 5); g.lineTo(x + w, y + r() * 4); g.lineTo(x + w - r() * 6, y + h); g.lineTo(x + r() * 5, y + h - r() * 4); g.closePath();
        g.fillStyle = pick(r, [base, shade(base, .07), shade(base, -.08), hi]);
        g.globalAlpha = .95; g.fill();
        g.strokeStyle = 'rgba(16,14,12,.5)'; g.lineWidth = 2; g.stroke();
        g.strokeStyle = rgba(hi, .25); g.lineWidth = 1; g.beginPath(); g.moveTo(x + 3, y + 2); g.lineTo(x + w - 4, y + 2); g.stroke();
        x += w + 2;
      }
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = r() > .5 ? 'rgba(255,250,235,.05)' : 'rgba(0,0,0,.08)'; g.fillRect(r() * TILE, r() * TILE, 1 + r() * 2, 1 + r() * 2); }
    g.globalAlpha = 1; return c;
  }
  // Mausoleum flagstones: broad, quiet violet slabs rather than the
  // tighter running bond used by the Reach's shared stone flooring.
  function tombTile(r, base, hi, dark) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    const cell = 128;
    g.fillStyle = dark; g.fillRect(0, 0, TILE, TILE);
    for (let gy = 0; gy < TILE / cell; gy++) {
      for (let gx = 0; gx < TILE / cell; gx++) {
        const x = gx * cell, y = gy * cell;
        const x0 = x + 3 + r() * 4, x1 = x + cell - 3 - r() * 4;
        const y0 = y + 3 + r() * 4, y1 = y + cell - 3 - r() * 4;
        g.beginPath();
        g.moveTo(x0 + r() * 3, y0);
        g.lineTo(x1, y0 + r() * 3);
        g.lineTo(x1 - r() * 4, y1);
        g.lineTo(x0, y1 - r() * 3);
        g.closePath();
        g.fillStyle = pick(r, [base, shade(base, .05), shade(base, -.05), shade(hi, -.12), hi]);
        g.fill();
        g.strokeStyle = 'rgba(22,17,27,.55)'; g.lineWidth = 3; g.stroke();
        g.strokeStyle = rgba(hi, .16); g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(x0 + 5, y0 + 4); g.lineTo(x1 - 5, y0 + 4); g.stroke();
        for (let i = 0; i < 3; i++) {
          g.fillStyle = rgba(pick(r, [hi, dark, base]), .05 + r() * .06);
          g.beginPath();
          g.ellipse(x + 22 + r() * (cell - 44), y + 20 + r() * (cell - 40), 8 + r() * 28, 5 + r() * 18, r() * 6, 0, 6.3);
          g.fill();
        }
      }
    }
    for (let i = 0; i < 7; i++) {
      const x = r() * TILE, y = r() * TILE;
      g.strokeStyle = 'rgba(34,27,42,.22)'; g.lineWidth = .8 + r() * 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 14, y + 8 + r() * 18); g.stroke();
    }
    grain(g, TILE, TILE, .045, 2, r);
    return c;
  }
  function marbleTile(r, base, hi, dark, vein) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 30; i++) blob(g, r() * TILE, r() * TILE, 30 + r() * 120, 20 + r() * 80, r() > .5 ? hi : dark, .05 + r() * .07, r() * 6);
    for (let i = 0; i < 20; i++) {
      g.beginPath(); let x = r() * TILE, y = r() * TILE;
      g.moveTo(x, y);
      for (let j = 0; j < 5; j++) { x += (r() - .3) * 90; y += (r() - .5) * 50; g.lineTo(x, y); }
      g.strokeStyle = rgba(vein, .12 + r() * .18); g.lineWidth = .7 + r() * 1.6; g.stroke();
    }
    for (let i = 0; i < 12; i++) { const x = (r() * 4 | 0) * 128, y = (r() * 4 | 0) * 128; g.strokeStyle = 'rgba(30,24,34,.28)'; g.lineWidth = 2; g.strokeRect(x, y, 128, 128); }
    grain(g, TILE, TILE, .05, 2, r);
    return c;
  }
  function brickTile(r, base, mid, dark, hi) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = dark; g.fillRect(0, 0, TILE, TILE);
    const bw = 72, bh = 26;
    for (let y = 0; y < TILE; y += bh) {
      const off = (y / bh) % 2 ? bw / 2 : 0;
      for (let x = -bw; x < TILE; x += bw) {
        g.fillStyle = pick(r, [base, mid, shade(base, .06), shade(mid, -.1)]);
        g.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
        g.fillStyle = rgba(hi, .12); g.fillRect(x + off + 2, y + 2, bw - 4, 2);
      }
    }
    grain(g, TILE, TILE, .1, 2, r); return c;
  }
  function plankTile(r, base, mid, dark) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = dark; g.fillRect(0, 0, TILE, TILE);
    let y = 0;
    while (y < TILE) {
      const h = 34 + r() * 18;
      g.fillStyle = pick(r, [base, mid, shade(base, .05)]);
      g.fillRect(0, y + 2, TILE, h - 4);
      for (let i = 0; i < 26; i++) stroke(g, r() * TILE, y + 3 + r() * (h - 6), 20 + r() * 90, 0, .6 + r(), 'rgba(30,18,10,.22)', .5, .01);
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.moveTo(0, y + 1); g.lineTo(TILE, y + 1); g.stroke();
      y += h;
    }
    for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(20,14,8,.5)'; g.beginPath(); g.ellipse(r() * TILE, r() * TILE, 3 + r() * 3, 1.5 + r() * 2, 0, 0, 6.3); g.fill(); }
    grain(g, TILE, TILE, .06, 2, r); return c;
  }
  function thatchTile(r, base, mid, dark) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = dark; g.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 3800; i++) {
      stroke(g, r() * TILE, r() * TILE, 8 + r() * 26, 1.48 + (r() - .5) * .2, 1 + r() * 2, pick(r, [base, mid, shade(base, .12), dark]), .15 + r() * .35, .04);
    }
    for (let i = 0; i < 40; i++) stroke(g, 0, r() * TILE, TILE, 0, 1, rgba(mid, .1), .3, .02);
    return c;
  }
  function slateTile(r, base, mid, dark) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = dark; g.fillRect(0, 0, TILE, TILE);
    for (let y = 0; y < TILE; y += 30) {
      const off = (y / 30) % 2 ? 20 : 0;
      for (let x = -40; x < TILE; x += 40) {
        g.fillStyle = pick(r, [base, mid, shade(base, -.1), shade(mid, .05)]);
        g.beginPath(); g.moveTo(x + off, y); g.lineTo(x + off + 38, y); g.lineTo(x + off + 36, y + 28); g.lineTo(x + off + 2, y + 28); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; g.stroke();
      }
    }
    grain(g, TILE, TILE, .06, 2, r); return c;
  }
  function woolTile(r, base, mid, dark) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 900; i++) stroke(g, r() * TILE, r() * TILE, 4 + r() * 14, r() * 6.3, 1 + r() * 1.6, pick(r, [mid, dark, shade(base, .08)]), .12 + r() * .3, .3);
    return c;
  }
  function waterTile(r) {
    const c = mk(TILE, TILE), g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, TILE);
    grd.addColorStop(0, '#1d3b3a'); grd.addColorStop(.5, '#244a44'); grd.addColorStop(1, '#1a3534');
    g.fillStyle = grd; g.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 130; i++) stroke(g, r() * TILE, r() * TILE, 20 + r() * 120, .02 + r() * .07, .7 + r() * 1.8, r() > .5 ? 'rgba(150,220,200,.16)' : 'rgba(20,40,40,.2)', .3, .02);
    return c;
  }

  // ---------------------------------------------------------------- ground
  // One table for a zone's ground: base flood, wet-in-wet tones, surface wash.
  const DEFAULT_TONES = ['#6a6536', '#464c2c', '#7c7444', '#555a30'];
  const BIOMES = {
    town: { base: '#59613c', wash: 'grass' },
    meadow: { base: '#686a3a', wash: 'grass_dry' },
    grove: { base: '#46554f', wash: 'marble', tones: ['#6b6470', '#33443f', '#4a5a52', '#7c6f80'] },
    deep: { base: '#2c362b', wash: 'grass_dark', tones: ['#1b241c', '#3a4430', '#2b3627', '#4a523a'] },
    depot: { base: '#423e37', wash: 'stone_cold' },
    quarry: { base: '#5f5946', wash: 'stone' },
    vault: { base: '#2b241c', wash: 'cobble_warm', tones: ['#1b1813', '#3a2d20', '#4c3b27', '#1d2b24'] },
    silver: { base: '#3c4a42', wash: 'grass_dark', tones: ['#1b2420', '#33423a', '#56665b', '#8b9a8d'] },
    tomb: { base: '#3d3544', wash: 'tomb', tones: ['#2a2730', '#4a4050', '#64566c', '#8b7a90'] },
  };
  // spec: { zone, w, h, scale, biome, roads:[{pts,width,kind}], plazas:[...],
  //         water:[{x,y,w,h,rx,ry}], patches:[...], scatter, seed }
  function paintGround(spec) {
    const S = spec.scale || .5;
    const W = Math.round(spec.w * S), H = Math.round(spec.h * S);
    const c = mk(W, H), g = c.getContext('2d');
    const r = rng(spec.seed || 7);
    const biome = spec.biome || 'meadow';
    const B = BIOMES[biome] || BIOMES.meadow;
    g.fillStyle = B.base; g.fillRect(0, 0, W, H);

    // broad tonal fields, painted wet-in-wet
    const tones = B.tones || DEFAULT_TONES;
    for (let i = 0; i < 150; i++) {
      const col = pick(r, tones);
      blob(g, r() * W, r() * H, 40 + r() * 260, 30 + r() * 170, col, .05 + r() * .1, r() * 6);
    }

    // biome ground accents
    if (biome === 'grove') {
      // shallow water sheets first
      g.fillStyle = '#203c3b';
      for (const wt of spec.water || []) {
        g.save(); g.translate(wt.x * S, wt.y * S); g.scale(S, S);
        g.beginPath(); g.ellipse(0, 0, wt.rx || wt.w / 2, wt.ry || wt.h / 2, 0, 0, 6.3); g.fill(); g.restore();
      }
      const wtr = tex('water');
      g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = .5;
      for (const wt of spec.water || []) {
        g.save(); g.translate(wt.x * S, wt.y * S); g.beginPath(); g.ellipse(0, 0, (wt.rx || wt.w / 2) * S, (wt.ry || wt.h / 2) * S, 0, 0, 6.3); g.clip();
        g.fillStyle = g.createPattern(wtr, 'repeat'); g.fillRect(-2000, -2000, 4000, 4000); g.restore();
      }
      g.restore();
    } else if (biome === 'deep') {
      // a ring path and pale mushrooms
      g.strokeStyle = 'rgba(120,116,84,.2)'; g.lineWidth = 26 * S;
      g.beginPath(); g.arc(W * .5, H * .55, Math.min(W, H) * .26, 0, 6.3); g.stroke();
    } else if (biome === 'vault') {
      // roots pushed through the floor, and the pale glass running with them
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const x0 = r() * W, y0 = r() * H;
        g.strokeStyle = i % 3 ? 'rgba(92,68,40,.16)' : 'rgba(180,140,86,.11)';
        g.lineWidth = (2 + r() * 9) * S;
        g.beginPath(); g.moveTo(x0, y0);
        g.bezierCurveTo(x0 + (r() - .5) * 260 * S, y0 + (r() - .5) * 140 * S, x0 + (r() - .5) * 420 * S, y0 + (r() - .5) * 180 * S, x0 + (r() - .5) * 620 * S, y0 + (r() - .5) * 240 * S);
        g.stroke();
      }
      for (let i = 0; i < 24; i++) blob(g, r() * W, r() * H, (4 + r() * 16) * S, (2 + r() * 8) * S, '#8ee6d2', .05 + r() * .06, r() * 6);
    } else if (biome === 'silver') {
      // long pale trunks and a low silver haze over the water
      g.save(); g.globalCompositeOperation = 'screen';
      for (let i = 0; i < 10; i++) {
        g.fillStyle = 'rgba(206,224,214,' + (.008 + r() * .016) + ')';
        g.fillRect(r() * W, 0, (3 + r() * 14) * S, H);
      }
      g.restore();
      for (let i = 0; i < 10; i++) blob(g, r() * W, r() * H, (20 + r() * 90) * S, (8 + r() * 30) * S, '#b9d0c8', .025 + r() * .04, r() * 6);
    } else if (biome === 'tomb') {
      // concentric marble soundings under the choir floor
      g.strokeStyle = 'rgba(224,214,238,.07)'; g.lineWidth = 2 * S;
      for (let i = 1; i <= 5; i++) { g.beginPath(); g.ellipse(W * .5, H * .54, i * 95 * S, i * 62 * S, 0, 0, 6.3); g.stroke(); }
    }

    // the ground wash goes down first; the walking line stays on top
    const wash = B.wash || 'grass_dry';
    g.globalAlpha = .34; g.fillStyle = g.createPattern(tex(wash), 'repeat');
    g.fillRect(0, 0, W, H); g.globalAlpha = 1;

    // plazas first, then the path over them
    for (const pz of spec.plazas || []) {
      g.save();
      const x = pz.x * S, y = pz.y * S, rx = pz.rx * S, ry = (pz.ry || pz.rx) * S;
      g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.3); g.clip();
      g.fillStyle = g.createPattern(tex(pz.kind || 'cobble'), 'repeat'); g.fillRect(x - rx, y - ry, rx * 2, ry * 2);
      g.globalAlpha = .2; g.fillStyle = '#2a231a'; for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(x + (r() - .5) * rx * 2, y + (r() - .5) * ry * 2, 8 + r() * 50, 4 + r() * 20, r() * 3, 0, 6.3); g.fill(); }
      g.restore();
      g.strokeStyle = 'rgba(210,190,150,.12)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.3); g.stroke();
    }
    for (const rd of spec.roads || []) {
      g.save();
      const pts = rd.pts.map(p => [p[0] * S, p[1] * S]);
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length - 1; i++) {
        const xc = (pts[i][0] + pts[i + 1][0]) / 2, yc = (pts[i][1] + pts[i + 1][1]) / 2;
        g.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc);
      }
      g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = rd.kind === 'cobble' ? 'rgba(70,64,52,.9)' : 'rgba(96,79,52,.6)';
      g.lineWidth = (rd.width || 70) * S * 1.16; g.stroke();
      const t = tex(rd.kind || 'dirt');
      g.strokeStyle = g.createPattern(t, 'repeat');
      g.globalAlpha = rd.kind === 'cobble' ? .82 : .58;
      g.lineWidth = (rd.width || 70) * S;
      g.stroke(); // paint the path with its own surface
      g.globalAlpha = 1;
      g.restore();
    }

    // dappled light and damp
    for (let i = 0; i < 500; i++) {
      const a = .015 + r() * .035;
      blob(g, r() * W, r() * H, 6 + r() * 30, 3 + r() * 12, r() > .45 ? '#e8c37a' : '#1b241c', a, r() * 6);
    }

    // scatter: tufts, stones, flowers, cracks
    const n = spec.scatter == null ? 9000 : spec.scatter;
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = r() * H;
      const kind = r();
      if (biome === 'grove') {
        if (kind < .55) stroke(g, x, y, 2 + r() * 7, -.9 + r() * .5, .6 + r(), pick(r, ['#7e8d78', '#5b6d63', '#9a9a86']), .2 + r() * .3, .1);
        else if (kind < .8) { g.fillStyle = 'rgba(225,214,230,' + (.15 + r() * .25) + ')'; g.fillRect(x, y, 1 + r() * 2, 1); }
        else { g.fillStyle = 'rgba(30,40,38,.3)'; g.beginPath(); g.arc(x, y, 1 + r() * 3, 0, 6.3); g.fill(); }
      } else if (biome === 'town') {
        if (kind < .5) stroke(g, x, y, 1 + r() * 2.5, -1.56 + r() * .22, .5 + r() * .8, pick(r, ['#6d743c', '#4c552c', '#83854a']), .04 + r() * .08, .1);
        else if (kind < .72) { g.fillStyle = 'rgba(160,150,125,.16)'; g.fillRect(x, y, 1 + r() * 3, 1 + r() * 2); }
        else if (kind < .8) { g.fillStyle = 'rgba(225,200,150,.18)'; g.beginPath(); g.arc(x, y, .7 + r(), 0, 6.3); g.fill(); }
      } else if (biome === 'depot') {
        if (kind < .6) { g.fillStyle = 'rgba(20,24,22,.25)'; g.fillRect(x, y, 1 + r() * 4, 1 + r() * 2); }
        else { g.fillStyle = 'rgba(100,200,170,.05)'; g.beginPath(); g.arc(x, y, 1 + r() * 5, 0, 6.3); g.fill(); }
      } else if (biome === 'deep') {
        if (kind < .5) stroke(g, x, y, 2 + r() * 8, -1.3 + r() * .5, .6 + r(), pick(r, ['#41503a', '#2e3a2c', '#5b6544']), .2 + r() * .35, .1);
        else if (kind < .6) { g.fillStyle = 'rgba(190,200,150,.18)'; g.beginPath(); g.arc(x, y, .8 + r() * 1.6, 0, 6.3); g.fill(); }
      } else if (biome === 'vault') {
        if (kind < .45) stroke(g, x, y, 2 + r() * 9, -1.5 + r() * .8, .5 + r(), pick(r, ['#4a3622', '#6a4c2c', '#2e2a20']), .18 + r() * .3, .16);
        else if (kind < .7) { g.fillStyle = 'rgba(142,230,210,.16)'; g.beginPath(); g.arc(x, y, .8 + r() * 2.2, 0, 6.3); g.fill(); }
        else { g.fillStyle = 'rgba(10,10,8,.24)'; g.fillRect(x, y, 1 + r() * 4, 1 + r() * 2); }
      } else if (biome === 'silver') {
        if (kind < .5) { g.fillStyle = pick(r, ['rgba(107,127,117,.12)', 'rgba(82,104,95,.12)', 'rgba(139,157,145,.1)']); g.beginPath(); g.ellipse(x, y, .8 + r() * 2.2, .4 + r() * 1.2, r() * 3, 0, 6.3); g.fill(); }
        else if (kind < .62) { g.fillStyle = 'rgba(226,238,228,.09)'; g.beginPath(); g.arc(x, y, .6 + r() * 1.1, 0, 6.3); g.fill(); }
        else { g.fillStyle = 'rgba(20,30,26,.2)'; g.beginPath(); g.ellipse(x, y, 1 + r() * 3, .6 + r() * 1.6, r() * 3, 0, 6.3); g.fill(); }
      } else if (biome === 'tomb') {
        if (kind < .48) { g.fillStyle = 'rgba(226,218,238,.17)'; g.fillRect(x, y, 1 + r() * 2.5, 1); }
        else if (kind < .72) { g.fillStyle = 'rgba(30,26,36,.22)'; g.beginPath(); g.ellipse(x, y, 1 + r() * 3, .6 + r() * 1.8, r() * 3, 0, 6.3); g.fill(); }
        else { g.fillStyle = 'rgba(180,166,202,.12)'; g.beginPath(); g.arc(x, y, .8 + r() * 2.4, 0, 6.3); g.fill(); }
      } else {
        if (kind < .62) stroke(g, x, y, 2 + r() * 9, -1.15 + r() * .5, .7 + r(), pick(r, ['#8b8248', '#6a6a36', '#a59a58', '#4f542e']), .18 + r() * .34, .12);
        else if (kind < .72) { g.fillStyle = 'rgba(220,200,150,.2)'; g.beginPath(); g.arc(x, y, .8 + r() * 1.1, 0, 6.3); g.fill(); }
        else if (kind < .78) { g.fillStyle = 'rgba(90,84,70,.25)'; g.beginPath(); g.ellipse(x, y, 1 + r() * 3, .6 + r() * 2, r() * 3, 0, 6.3); g.fill(); }
      }
    }

    // soft painted shadow bands at the world edge
    const vg = g.createLinearGradient(0, 0, W, H);
    vg.addColorStop(0, 'rgba(10,12,10,.3)'); vg.addColorStop(.2, 'rgba(0,0,0,0)'); vg.addColorStop(.8, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,10,8,.32)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    grain(g, W, H, .035, 2, r);
    return c;
  }

  // ---------------------------------------------------------------- shadows
  function shadow(w, h, a) {
    const c = mk(w, h), g = c.getContext('2d');
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(6,6,5,' + (a == null ? .45 : a) + ')');
    grd.addColorStop(.55, 'rgba(6,6,5,' + (a == null ? .28 : a * .6) + ')');
    grd.addColorStop(1, 'rgba(6,6,5,0)');
    g.fillStyle = grd; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 6.3); g.fill();
    return c;
  }

  // ---------------------------------------------------------------- buildings
  // A billboard building: facade + roof, anchored at its base (bottom centre).
  // spec: { x, y, w, wallH, roofH, style, roof, seed, door, windows, sign, storeys, jetty }
  function building(spec) {
    const r = rng(spec.seed || 13);
    const w = spec.w, wallH = spec.wallH || 150, roofH = spec.roofH || 90;
    const pad = 46;
    const cw = w + pad * 2, ch = wallH + roofH + 90;
    const c = mk(cw, ch), g = c.getContext('2d');
    const baseY = ch - 12;
    const x0 = pad, x1 = pad + w;
    const eaveY = baseY - wallH;
    const style = spec.style || 'timber';
    const roofCol = spec.roof || '#6d5a34';

    g.save();
    // soft contact shadow
    g.globalAlpha = .5; g.fillStyle = 'rgba(6,6,4,.5)';
    g.beginPath(); g.ellipse(cw / 2, baseY + 4, w * .58, 15, 0, 0, 6.3); g.fill(); g.globalAlpha = 1;

    // ---- wall body
    const wallTex = style === 'stone' ? tex('stone') : style === 'lime' ? tex('stone') : tex('wood');
    const plaster = mk(w, wallH), pg = plaster.getContext('2d');
    pg.fillStyle = style === 'stone' ? '#7b7466' : style === 'lime' ? '#b7a98c' : '#b3a077';
    pg.fillRect(0, 0, w, wallH);
    for (let i = 0; i < 600; i++) {
      pg.globalAlpha = .04 + r() * .08;
      pg.fillStyle = r() > .5 ? '#fff2d8' : '#2b2419';
      pg.fillRect(r() * w, r() * wallH, 1 + r() * 5, 1 + r() * 3);
    }
    pg.globalAlpha = .16; pg.fillStyle = pg.createPattern(wallTex, 'repeat'); pg.fillRect(0, 0, w, wallH);
    pg.globalAlpha = 1;
    // damp foot and sunlit head
    let grd = pg.createLinearGradient(0, wallH * .55, 0, wallH);
    grd.addColorStop(0, 'rgba(20,25,20,0)'); grd.addColorStop(1, 'rgba(20,30,22,.38)');
    pg.fillStyle = grd; pg.fillRect(0, 0, w, wallH);
    grd = pg.createLinearGradient(0, 0, 0, wallH * .35);
    grd.addColorStop(0, 'rgba(255,226,170,.15)'); grd.addColorStop(1, 'rgba(255,226,170,0)');
    pg.fillStyle = grd; pg.fillRect(0, 0, w, wallH);
    g.drawImage(plaster, x0, eaveY);

    // ---- timber frame
    if (style === 'timber') {
      g.strokeStyle = 'rgba(38,26,17,.92)'; g.lineWidth = 9; g.lineCap = 'square';
      g.strokeRect(x0 + 4, eaveY + 4, w - 8, wallH - 8);
      const bays = Math.max(2, Math.round(w / 92));
      for (let i = 1; i < bays; i++) {
        const bx = x0 + (w / bays) * i;
        g.lineWidth = 7; g.beginPath(); g.moveTo(bx, eaveY + 4); g.lineTo(bx, baseY - 4); g.stroke();
      }
      g.lineWidth = 7;
      const midY = eaveY + wallH * .62;
      g.beginPath(); g.moveTo(x0 + 4, midY); g.lineTo(x1 - 4, midY); g.stroke();
      // braces
      g.lineWidth = 5; g.strokeStyle = 'rgba(44,30,20,.8)';
      for (let i = 0; i < bays; i++) {
        const bx = x0 + (w / bays) * i;
        g.beginPath(); g.moveTo(bx + 6, midY - 4); g.lineTo(bx + w / bays * .62, eaveY + 8); g.stroke();
      }
      // a little grain along the beams, never across the plaster
      for (let i = 0; i < 34; i++) stroke(g, x0 + 8 + r() * (w - 16), eaveY + 8 + r() * (wallH - 16), 5 + r() * 18, 0, .5 + r() * .7, '#e8d0a4', .06 + r() * .06, .01);
    } else if (style === 'stone' || style === 'lime') {
      g.strokeStyle = 'rgba(60,56,46,.28)'; g.lineWidth = 1.4;
      for (let y = eaveY + 22; y < baseY; y += 24) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
      for (let i = 0; i < 30; i++) { const bx = x0 + r() * w; g.beginPath(); g.moveTo(bx, eaveY + 10 + r() * wallH * .5); g.lineTo(bx, eaveY + 30 + r() * wallH * .5); g.stroke(); }
    }

    // ---- door
    if (spec.door !== false) {
      const dw = Math.min(56, w * .18), dh = Math.min(92, wallH * .62);
      const dx = x0 + w * (spec.doorX == null ? .5 : spec.doorX) - dw / 2, dy = baseY - dh;
      g.fillStyle = '#2a1c12'; g.fillRect(dx - 4, dy - 4, dw + 8, dh + 4);
      g.fillStyle = '#3d2a1b'; g.fillRect(dx, dy, dw, dh);
      for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(20,12,8,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(dx + 4 + i * (dw - 8) / 5, dy + 2); g.lineTo(dx + 4 + i * (dw - 8) / 5, dy + dh - 2); g.stroke(); }
      g.fillStyle = '#c7a55a'; g.beginPath(); g.arc(dx + dw - 9, dy + dh * .52, 2.4, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(230,200,140,.35)'; g.lineWidth = 1.4; g.strokeRect(dx - 2, dy - 2, dw + 4, dh + 2);
      // step
      g.fillStyle = '#5c5344'; g.fillRect(dx - 10, baseY - 4, dw + 20, 8);
    }

    // ---- windows
    const wins = spec.windows == null ? Math.max(1, Math.round(w / 130)) : spec.windows;
    const wy = eaveY + wallH * .28;
    for (let i = 0; i < wins; i++) {
      const wx = x0 + w * ((i + .5) / wins) - 19;
      if (spec.door !== false && Math.abs((wx + 19) - (x0 + w * (spec.doorX == null ? .5 : spec.doorX))) < 40 && wallH < 200) continue;
      g.fillStyle = 'rgba(18,22,24,.9)'; g.fillRect(wx, wy, 38, 32);
      g.fillStyle = 'rgba(60,78,82,.5)'; g.fillRect(wx + 2, wy + 2, 34, 28);
      g.strokeStyle = 'rgba(30,22,14,.9)'; g.lineWidth = 3; g.strokeRect(wx, wy, 38, 32);
      g.beginPath(); g.moveTo(wx + 19, wy); g.lineTo(wx + 19, wy + 32); g.moveTo(wx, wy + 16); g.lineTo(wx + 38, wy + 16); g.stroke();
      g.fillStyle = 'rgba(255,214,150,.14)'; g.fillRect(wx + 2, wy + 2, 34, 12);
      // shutter
      if (r() > .5) { g.fillStyle = 'rgba(70,55,38,.85)'; g.fillRect(wx - 7, wy - 2, 7, 36); g.fillRect(wx + 38, wy - 2, 7, 36); }
    }

    // ---- roof
    const roofPad = 16;
    const ridgeX = x0 + w / 2, ridgeY = eaveY - roofH;
    const roofPts = [
      [x0 - roofPad, eaveY + 4], [ridgeX, ridgeY], [x1 + roofPad, eaveY + 4],
      [x1 + roofPad, eaveY + 4 + (spec.depth || 30)], [ridgeX, ridgeY + (spec.depth || 30) * .55], [x0 - roofPad, eaveY + 4 + (spec.depth || 30)]
    ];
    g.save();
    path(g, roofPts); g.clip();
    g.fillStyle = roofCol; g.fillRect(x0 - 60, ridgeY - 10, w + 120, roofH + 60);
    g.globalAlpha = .5; g.fillStyle = g.createPattern(tex(style === 'lime' ? 'slate' : style === 'stone' ? 'slate' : 'thatch'), 'repeat');
    const rp = g.createPattern(tex(style === 'stone' || style === 'lime' ? 'slate' : 'thatch'), 'repeat');
    g.fillStyle = rp; g.fillRect(x0 - 60, ridgeY - 10, w + 120, roofH + 70);
    g.globalAlpha = 1;
    // roof shading: sun from upper left, deep eave
    let rg = g.createLinearGradient(0, ridgeY, 0, eaveY + 40);
    rg.addColorStop(0, 'rgba(255,222,160,.16)'); rg.addColorStop(.4, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(15,12,8,.55)');
    g.fillStyle = rg; g.fillRect(x0 - 60, ridgeY - 10, w + 120, roofH + 70);
    rg = g.createLinearGradient(x0, 0, x1, 0);
    rg.addColorStop(0, 'rgba(255,220,150,.12)'); rg.addColorStop(.55, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(10,10,8,.4)');
    g.fillStyle = rg; g.fillRect(x0 - 60, ridgeY - 10, w + 120, roofH + 70);
    // thatch strokes / slate lines
    if (style !== 'stone' && style !== 'lime') {
      for (let i = 0; i < 500; i++) {
        const yy = ridgeY + r() * (roofH + 30), xx = x0 - 30 + r() * (w + 60);
        stroke(g, xx, yy, 8 + r() * 26, .05 + (r() - .5) * .3, .8 + r() * 1.6, pick(r, ['rgba(170,145,86,.35)', 'rgba(60,48,28,.4)', 'rgba(205,180,120,.2)']), .4, .03);
      }
    } else {
      for (let yy = ridgeY + 6; yy < eaveY + 30; yy += 13) { g.strokeStyle = 'rgba(20,24,28,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 - 20, yy); g.lineTo(x1 + 20, yy); g.stroke(); }
    }
    g.restore();
    // ridge beam and eaves
    g.strokeStyle = 'rgba(30,22,14,.8)'; g.lineWidth = 7; g.beginPath(); g.moveTo(x0 - roofPad, eaveY + 4); g.lineTo(ridgeX, ridgeY); g.lineTo(x1 + roofPad, eaveY + 4); g.stroke();
    g.strokeStyle = 'rgba(214,184,122,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 - roofPad, eaveY + 2); g.lineTo(ridgeX, ridgeY - 2); g.lineTo(x1 + roofPad, eaveY + 2); g.stroke();
    // hanging sign
    if (spec.sign) {
      const sx = x0 + w * .78, sy = eaveY + wallH * .45;
      g.strokeStyle = '#2a1d13'; g.lineWidth = 3; g.beginPath(); g.moveTo(sx, eaveY + 10); g.lineTo(sx, sy - 14); g.stroke();
      g.fillStyle = '#4a3524'; g.fillRect(sx - 34, sy - 14, 68, 26);
      g.strokeStyle = '#c7a55a'; g.lineWidth = 1.4; g.strokeRect(sx - 32, sy - 12, 64, 22);
      g.fillStyle = '#e0c48c'; g.font = 'italic 10px Alegreya, serif'; g.textAlign = 'center';
      g.fillText(spec.sign, sx, sy + 5);
    }
    // upper storey jetty for the inn
    if (spec.jetty) {
      const jy = eaveY - 42;
      g.fillStyle = 'rgba(40,30,20,.85)'; g.fillRect(x0 - 12, jy + 44, w + 24, 8);
      g.fillStyle = 'rgba(30,22,16,.5)'; for (let i = 0; i < 7; i++) g.fillRect(x0 - 10 + i * (w + 20) / 6, jy + 52, 5, 22);
    }
    g.restore();
    return { canvas: c, ax: cw / 2, ay: baseY - (spec.baseOffset || 0), w: cw, h: ch, baseY };
  }

  // ---------------------------------------------------------------- trees
  function tree(spec) {
    const r = rng(spec.seed || 3);
    const type = spec.type || 'oak';
    const s = spec.size || 1;
    const w = Math.round((type === 'pine' ? 300 : 380) * s), h = Math.round((type === 'pine' ? 520 : 440) * s);
    const c = mk(w, h), g = c.getContext('2d');
    const baseX = w / 2, baseY = h - 8;
    const trunkH = h * (type === 'pine' ? .5 : .55);
    const pal = spec.pal || (type === 'pine' ? { leaf: '#2f3f2d', hi: '#43593c', dark: '#1c271d', bark: '#3d3128' } : { leaf: '#3f4a2c', hi: '#68703a', dark: '#252f1e', bark: '#4a3728' });

    // trunk
    g.strokeStyle = pal.bark; g.lineCap = 'round';
    g.lineWidth = 22 * s;
    g.beginPath(); g.moveTo(baseX, baseY); g.bezierCurveTo(baseX - 10 * s, baseY - trunkH * .4, baseX + 8 * s, baseY - trunkH * .7, baseX - 4 * s, baseY - trunkH); g.stroke();
    g.strokeStyle = shade(pal.bark, .18); g.lineWidth = 8 * s;
    g.beginPath(); g.moveTo(baseX - 4, baseY - 6); g.bezierCurveTo(baseX - 16 * s, baseY - trunkH * .4, baseX + 2 * s, baseY - trunkH * .7, baseX - 6 * s, baseY - trunkH); g.stroke();
    g.strokeStyle = 'rgba(20,14,10,.55)'; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { const yy = baseY - 10 - r() * trunkH; g.beginPath(); g.moveTo(baseX - 8 * s, yy); g.quadraticCurveTo(baseX, yy - 6, baseX + 8 * s, yy - 2); g.stroke(); }

    // branches
    const branches = [];
    for (let i = 0; i < (type === 'pine' ? 7 : 5); i++) {
      const bx = baseX + (r() - .5) * 40 * s, by = baseY - trunkH * (.45 + r() * .5);
      const ang = -Math.PI / 2 + (r() - .5) * 1.9, len = (60 + r() * 70) * s;
      branches.push([bx, by, Math.cos(ang) * len, Math.sin(ang) * len]);
      g.strokeStyle = shade(pal.bark, .08); g.lineWidth = (6 + r() * 7) * s;
      g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.cos(ang) * len * .5, by + Math.sin(ang) * len * .6, bx + Math.cos(ang) * len, by + Math.sin(ang) * len); g.stroke();
    }

    // canopy
    const cx = baseX, cy = baseY - trunkH - (type === 'pine' ? 20 : 26) * s;
    if (type === 'pine') {
      for (let layer = 0; layer < 5; layer++) {
        const ly = baseY - trunkH * .35 - layer * h * .11;
        const lw = (150 - layer * 20) * s, lh = 95 * s;
        g.beginPath(); g.moveTo(cx - lw, ly); g.quadraticCurveTo(cx, ly - lh * 1.3, cx + lw, ly); g.quadraticCurveTo(cx, ly + lh * .25, cx - lw, ly); g.closePath();
        const grd = g.createLinearGradient(cx - lw, ly - lh, cx + lw, ly);
        grd.addColorStop(0, pal.hi); grd.addColorStop(.5, pal.leaf); grd.addColorStop(1, pal.dark);
        g.fillStyle = grd; g.fill();
        g.strokeStyle = 'rgba(20,28,18,.4)'; g.lineWidth = 1.5; g.stroke();
        for (let i = 0; i < 90; i++) stroke(g, cx + (r() - .5) * lw * 1.8, ly + (r() - .6) * lh * .8, 3 + r() * 10, -.9 + r() * .4, .7 + r(), r() > .5 ? 'rgba(90,120,70,.25)' : 'rgba(20,30,18,.3)', .4, .05);
      }
    } else if (type === 'willow') {
      for (let i = 0; i < 7; i++) {
        const ox = (r() - .5) * 180 * s, oy = (r() - .5) * 60 * s;
        g.strokeStyle = rgba(pal.leaf, .7); g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(cx + ox * .4, cy + oy * .2);
        for (let j = 0; j < 4; j++) g.lineTo(cx + ox + (r() - .5) * 18, cy + oy + j * 26 * s);
        g.stroke();
      }
      for (let i = 0; i < 9; i++) blob(g, cx + (r() - .5) * 220 * s, cy + (r() - .5) * 80 * s, (30 + r() * 50) * s, (26 + r() * 34) * s, r() > .5 ? pal.leaf : pal.hi, .55, r() * 6);
    } else {
      // oak: many overlapping painterly lobes with a rim of light
      for (let i = 0; i < 12; i++) {
        const ox = (r() - .5) * 230 * s, oy = (r() - .5) * 120 * s;
        blob(g, cx + ox, cy + oy, (44 + r() * 58) * s, (36 + r() * 42) * s, pick(r, [pal.leaf, pal.leaf, pal.hi, pal.dark]), .5, r() * 6);
      }
      // leaf clusters
      for (let i = 0; i < 260; i++) {
        const a = r() * 6.283, rad = Math.pow(r(), .6) * 150 * s;
        const lx = cx + Math.cos(a) * rad, ly = cy + Math.sin(a) * rad * .66;
        const lit = ly < cy - 20 * s && lx < cx + 40 * s;
        stroke(g, lx, ly, 2 + r() * 8, r() * 6.3, .8 + r() * 1.6, lit ? shade(pal.hi, .1) : pick(r, [pal.leaf, pal.dark]), .2 + r() * .35, .2);
      }
    }
    // fringe highlights
    for (let i = 0; i < 50; i++) {
      const a = -2.8 + r() * 1.4, rad = (90 + r() * 90) * s;
      blob(g, cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * .7, 8 + r() * 16, 5 + r() * 10, shade(pal.hi, .12), .12, r() * 6);
    }
    return { canvas: c, ax: baseX, ay: baseY, w, h, radius: 16 * s };
  }

  // ---------------------------------------------------------------- props
  function prop(kind, opts) {
    const o = opts || {};
    const r = rng(o.seed || 11);
    // Root props are painted past their own edges; fade the four sides instead
    // of letting the canvas cut them off.
    const feather = (g, w, h, xIn, yIn) => {
      g.globalCompositeOperation = 'destination-in';
      const hf = g.createLinearGradient(0, 0, w, 0);
      hf.addColorStop(0, 'rgba(0,0,0,0)'); hf.addColorStop(xIn, 'rgba(0,0,0,1)'); hf.addColorStop(1 - xIn, 'rgba(0,0,0,1)'); hf.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = hf; g.fillRect(0, 0, w, h);
      const vf = g.createLinearGradient(0, 0, 0, h);
      vf.addColorStop(0, 'rgba(0,0,0,0)'); vf.addColorStop(yIn, 'rgba(0,0,0,1)'); vf.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = vf; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    };
    switch (kind) {
      case 'well': {
        const c = mk(150, 170), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(75, 158, 54, 14, 0, 0, 6.3); g.fill();
        for (let i = 0; i < 10; i++) { g.fillStyle = pick(r, ['#6f6a5c', '#8b8475', '#555145']); g.beginPath(); const a = i / 10 * 6.283; g.ellipse(75 + Math.cos(a) * 46, 132 + Math.sin(a) * 15, 11, 8, 0, 0, 6.3); g.fill(); }
        g.fillStyle = '#2a2a26'; g.beginPath(); g.ellipse(75, 128, 40, 13, 0, 0, 6.3); g.fill();
        g.fillStyle = '#1c2b2a'; g.beginPath(); g.ellipse(75, 126, 33, 9, 0, 0, 6.3); g.fill();
        g.fillStyle = 'rgba(120,200,180,.2)'; g.beginPath(); g.ellipse(70, 125, 20, 5, 0, 0, 6.3); g.fill();
        g.strokeStyle = '#4a3424'; g.lineWidth = 7; g.beginPath(); g.moveTo(38, 112); g.lineTo(38, 42); g.moveTo(112, 112); g.lineTo(112, 42); g.stroke();
        g.fillStyle = '#3a2a1c'; g.beginPath(); g.moveTo(24, 48); g.lineTo(75, 18); g.lineTo(126, 48); g.closePath(); g.fill();
        g.strokeStyle = '#6b5136'; g.lineWidth = 4; g.beginPath(); g.moveTo(75, 44); g.lineTo(75, 70); g.stroke();
        g.fillStyle = '#7d6a49'; g.beginPath(); g.arc(75, 76, 8, 0, 6.3); g.fill();
        return { canvas: c, ax: 75, ay: 160, shadow: [90, 26] };
      }
      case 'lamp': {
        const c = mk(64, 190), g = c.getContext('2d');
        g.fillStyle = '#2a2220'; g.fillRect(29, 70, 6, 110);
        g.fillStyle = '#3a302a'; g.fillRect(22, 178, 20, 8);
        g.strokeStyle = '#3a302a'; g.lineWidth = 4; g.beginPath(); g.moveTo(32, 72); g.quadraticCurveTo(32, 44, 46, 44); g.stroke();
        g.fillStyle = '#1d1b17'; g.fillRect(37, 34, 18, 24);
        g.strokeStyle = '#7d6a49'; g.lineWidth = 2; g.strokeRect(37, 34, 18, 24);
        g.fillStyle = 'rgba(255,196,110,.9)'; g.fillRect(40, 38, 12, 16);
        g.fillStyle = 'rgba(255,238,190,.95)'; g.fillRect(43, 41, 6, 10);
        return { canvas: c, ax: 32, ay: 186, light: [46, 46, 190, '#ffc06a'], shadow: [40, 12] };
      }
      case 'barrel': {
        const c = mk(64, 78), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(32, 72, 22, 6, 0, 0, 6.3); g.fill();
        g.fillStyle = '#4a3424'; g.beginPath(); g.moveTo(14, 18); g.quadraticCurveTo(8, 44, 14, 68); g.lineTo(50, 68); g.quadraticCurveTo(56, 44, 50, 18); g.closePath(); g.fill();
        g.strokeStyle = '#2b1d13'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(12 + i * 2, 22 + i * 12); g.lineTo(52 - i * 2, 22 + i * 12); g.stroke(); }
        g.fillStyle = '#6b4c30'; g.beginPath(); g.ellipse(32, 18, 18, 6, 0, 0, 6.3); g.fill();
        g.strokeStyle = '#3a2a1c'; g.lineWidth = 2; g.stroke();
        return { canvas: c, ax: 32, ay: 74, shadow: [46, 12] };
      }
      case 'crate': {
        const c = mk(72, 66), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(36, 60, 28, 7, 0, 0, 6.3); g.fill();
        g.fillStyle = '#5a4029'; g.fillRect(8, 14, 56, 46);
        g.strokeStyle = '#332415'; g.lineWidth = 4; g.strokeRect(8, 14, 56, 46);
        g.beginPath(); g.moveTo(8, 14); g.lineTo(64, 60); g.moveTo(64, 14); g.lineTo(8, 60); g.stroke();
        g.fillStyle = 'rgba(255,230,180,.08)'; g.fillRect(10, 16, 52, 6);
        return { canvas: c, ax: 36, ay: 62, shadow: [48, 12] };
      }
      case 'cart': {
        const c = mk(210, 150), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.32)'; g.beginPath(); g.ellipse(105, 138, 88, 14, 0, 0, 6.3); g.fill();
        g.strokeStyle = '#3a2a1c'; g.lineWidth = 6; g.beginPath(); g.moveTo(30, 120); g.lineTo(180, 120); g.stroke();
        g.fillStyle = '#5a4029'; g.fillRect(40, 52, 120, 52);
        g.strokeStyle = '#332415'; g.lineWidth = 4; g.strokeRect(40, 52, 120, 52);
        for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(46 + i * 24, 52); g.lineTo(46 + i * 24, 104); g.stroke(); }
        for (const wx of [70, 168]) {
          g.fillStyle = '#4a3424'; g.beginPath(); g.arc(wx, 124, 24, 0, 6.3); g.fill();
          g.strokeStyle = '#7d6a49'; g.lineWidth = 3; g.stroke();
          for (let i = 0; i < 8; i++) { const a = i / 8 * 6.3; g.beginPath(); g.moveTo(wx, 124); g.lineTo(wx + Math.cos(a) * 20, 124 + Math.sin(a) * 20); g.stroke(); }
          g.fillStyle = '#2a1d13'; g.beginPath(); g.arc(wx, 124, 5, 0, 6.3); g.fill();
        }
        return { canvas: c, ax: 105, ay: 144, shadow: [150, 22] };
      }
      case 'stall': {
        const c = mk(230, 210), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(115, 200, 100, 14, 0, 0, 6.3); g.fill();
        g.strokeStyle = '#3a2a1c'; g.lineWidth = 6;
        g.beginPath(); g.moveTo(34, 196); g.lineTo(34, 96); g.moveTo(120, 196); g.lineTo(120, 96); g.moveTo(198, 196); g.lineTo(198, 96); g.stroke();
        g.fillStyle = '#5a4029'; g.fillRect(26, 128, 180, 18);
        g.fillStyle = '#4a3424'; g.fillRect(26, 146, 180, 46);
        g.strokeStyle = '#332415'; g.lineWidth = 3; g.strokeRect(26, 146, 180, 46);
        // awning
        g.save(); g.beginPath(); g.moveTo(12, 100); g.lineTo(218, 100); g.lineTo(200, 146); g.lineTo(30, 146); g.closePath();
        g.fillStyle = o.cloth || '#6b3a2a'; g.fill();
        g.clip();
        for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? 'rgba(220,190,140,.22)' : 'rgba(30,20,14,.18)'; g.fillRect(12 + i * 26, 96, 13, 54); }
        g.restore();
        g.strokeStyle = 'rgba(20,14,10,.5)'; g.lineWidth = 2; g.stroke();
        // goods
        for (let i = 0; i < 7; i++) { g.fillStyle = pick(r, ['#7a6a3a', '#8a4a32', '#9a8a5a']); g.beginPath(); g.ellipse(44 + i * 24, 140, 9, 6, 0, 0, 6.3); g.fill(); }
        return { canvas: c, ax: 115, ay: 202, shadow: [170, 16] };
      }
      case 'bench': {
        const c = mk(120, 72), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(60, 66, 46, 7, 0, 0, 6.3); g.fill();
        g.fillStyle = '#4a3424'; g.fillRect(10, 34, 100, 12);
        g.fillStyle = '#3a2a1c'; g.fillRect(14, 46, 7, 20); g.fillRect(99, 46, 7, 20);
        g.fillStyle = '#5a4029'; g.fillRect(10, 20, 100, 8);
        g.strokeStyle = '#332415'; g.lineWidth = 2; g.strokeRect(10, 20, 100, 26);
        return { canvas: c, ax: 60, ay: 68, shadow: [90, 10] };
      }
      case 'fence': {
        const c = mk(180, 90), g = c.getContext('2d');
        g.strokeStyle = '#3a2a1c'; g.lineWidth = 5;
        for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(16 + i * 30, 26 + (i % 2) * 4); g.lineTo(14 + i * 30, 84); g.stroke(); }
        g.lineWidth = 3; g.beginPath(); g.moveTo(12, 44); g.lineTo(170, 40); g.moveTo(12, 68); g.lineTo(170, 64); g.stroke();
        return { canvas: c, ax: 90, ay: 86, shadow: [150, 8] };
      }
      case 'signpost': {
        const c = mk(150, 160), g = c.getContext('2d');
        g.fillStyle = '#3a2a1c'; g.fillRect(70, 40, 8, 112);
        g.save(); g.translate(74, 64); g.rotate(-.08); g.fillStyle = '#5a4029'; g.fillRect(-56, 0, 96, 24); g.strokeStyle = '#c7a55a'; g.lineWidth = 1; g.strokeRect(-54, 2, 92, 20);
        g.fillStyle = '#e3cf9e'; g.font = 'italic 10px Alegreya, serif'; g.fillText(o.text || 'THE REACH', -50, 15); g.restore();
        g.save(); g.translate(74, 100); g.rotate(.1); g.fillStyle = '#5a4029'; g.fillRect(-20, 0, 92, 22); g.strokeStyle = '#c7a55a'; g.strokeRect(-18, 2, 88, 18); g.restore();
        return { canvas: c, ax: 74, ay: 154, shadow: [50, 10] };
      }
      case 'statue': {
        const c = mk(160, 260), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(80, 246, 52, 10, 0, 0, 6.3); g.fill();
        g.fillStyle = '#6b6470'; g.fillRect(34, 220, 92, 28);
        g.fillStyle = '#7c7382'; g.fillRect(28, 214, 104, 10);
        const stoneCol = o.marble ? '#a99bb0' : '#7a7468';
        g.fillStyle = stoneCol;
        g.beginPath(); g.moveTo(64, 216); g.quadraticCurveTo(52, 160, 64, 110); g.quadraticCurveTo(70, 84, 80, 80); g.quadraticCurveTo(92, 84, 98, 110); g.quadraticCurveTo(110, 160, 98, 216); g.closePath(); g.fill();
        g.beginPath(); g.arc(80, 66, 18, 0, 6.3); g.fill();
        g.save(); g.translate(80, 66); g.rotate(-.1); g.beginPath(); g.ellipse(0, -14, 20, 12, 0, 0, 6.3); g.fill(); g.restore();
        g.strokeStyle = stoneCol; g.lineWidth = 13; g.lineCap = 'round';
        g.beginPath(); g.moveTo(60, 118); g.quadraticCurveTo(38, 140, 44, 168); g.stroke();
        g.beginPath(); g.moveTo(100, 118); g.quadraticCurveTo(118, 132, 124, 108); g.stroke();
        g.strokeStyle = 'rgba(255,244,220,.18)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(66, 200); g.quadraticCurveTo(58, 150, 70, 100); g.stroke();
        // moss
        g.fillStyle = 'rgba(90,110,70,.25)';
        for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(52 + r() * 60, 120 + r() * 100, 3 + r() * 9, 2 + r() * 5, r() * 3, 0, 6.3); g.fill(); }
        return { canvas: c, ax: 80, ay: 250, shadow: [80, 14] };
      }
      case 'fountain': {
        const c = mk(340, 220), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(170, 200, 150, 22, 0, 0, 6.3); g.fill();
        g.fillStyle = '#8e829a'; g.beginPath(); g.ellipse(170, 172, 146, 36, 0, 0, 6.3); g.fill();
        g.fillStyle = '#b7a9bd'; g.beginPath(); g.ellipse(170, 166, 140, 32, 0, 0, 6.3); g.fill();
        g.fillStyle = '#2f5a58'; g.beginPath(); g.ellipse(170, 166, 124, 26, 0, 0, 6.3); g.fill();
        g.strokeStyle = 'rgba(160,230,210,.25)'; g.lineWidth = 2;
        for (let i = 0; i < 10; i++) { g.beginPath(); g.ellipse(120 + r() * 100, 160 + r() * 12, 10 + r() * 26, 2 + r() * 4, 0, 0, 6.3); g.stroke(); }
        g.fillStyle = '#8e829a'; g.fillRect(158, 80, 24, 86);
        g.fillStyle = '#a99bb0'; g.beginPath(); g.ellipse(170, 80, 34, 12, 0, 0, 6.3); g.fill();
        g.fillStyle = '#9a8fa6'; g.beginPath(); g.ellipse(170, 74, 14, 6, 0, 0, 6.3); g.fill();
        g.strokeStyle = 'rgba(200,244,230,.5)'; g.lineWidth = 1.5;
        for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(170, 72); g.quadraticCurveTo(150 + r() * 40, 100 + r() * 30, 160 + r() * 20, 150 + r() * 16); g.stroke(); }
        return { canvas: c, ax: 170, ay: 206, light: [170, 120, 180, '#9fe8da'], shadow: [220, 26] };
      }
      case 'column': {
        const c = mk(90, 220), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(45, 208, 34, 8, 0, 0, 6.3); g.fill();
        g.fillStyle = '#8e829a'; g.fillRect(22, 190, 46, 18);
        g.fillStyle = '#a99bb0'; g.fillRect(28, 40, 34, 154);
        for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(70,62,78,.25)'; g.fillRect(32 + i * 6, 42, 2, 150); }
        g.fillStyle = '#b7a9bd'; g.fillRect(22, 30, 46, 12);
        g.fillStyle = '#9a8fa6'; g.beginPath(); g.moveTo(18, 30); g.lineTo(45, 12); g.lineTo(72, 30); g.closePath(); g.fill();
        g.fillStyle = 'rgba(90,110,70,.22)'; for (let i = 0; i < 10; i++) g.fillRect(30 + r() * 30, 60 + r() * 110, 2 + r() * 5, 2 + r() * 8);
        if (o.broken) { g.clearRect(28, 12, 34, 30); g.fillStyle = '#8e829a'; g.beginPath(); g.moveTo(28, 42); g.lineTo(38, 28); g.lineTo(50, 44); g.lineTo(60, 26); g.lineTo(62, 44); g.closePath(); g.fill(); }
        return { canvas: c, ax: 45, ay: 208, shadow: [60, 10] };
      }
      case 'gravestone': {
        const c = mk(70, 92), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(35, 84, 24, 6, 0, 0, 6.3); g.fill();
        g.fillStyle = '#6f6a5c'; g.beginPath(); g.moveTo(16, 80); g.lineTo(16, 34); g.quadraticCurveTo(35, 4, 54, 34); g.lineTo(54, 80); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(30,28,24,.5)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(35, 26); g.lineTo(35, 62); g.moveTo(26, 40); g.lineTo(44, 40); g.stroke();
        g.fillStyle = 'rgba(90,110,70,.3)'; g.fillRect(18, 64, 30, 4);
        return { canvas: c, ax: 35, ay: 86, shadow: [40, 8] };
      }
      case 'brazier': {
        const c = mk(96, 140), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(48, 130, 30, 7, 0, 0, 6.3); g.fill();
        g.strokeStyle = '#3a302a'; g.lineWidth = 5; g.beginPath(); g.moveTo(30, 126); g.lineTo(44, 96); g.moveTo(66, 126); g.lineTo(52, 96); g.stroke();
        g.fillStyle = '#5a4a3a'; g.beginPath(); g.ellipse(48, 92, 26, 10, 0, 0, 6.3); g.fill();
        g.fillStyle = '#2a1d13'; g.beginPath(); g.ellipse(48, 88, 22, 8, 0, 0, 6.3); g.fill();
        g.fillStyle = '#ff9a4a'; g.beginPath(); g.moveTo(30, 88); g.quadraticCurveTo(40, 50, 48, 76); g.quadraticCurveTo(58, 44, 66, 88); g.closePath(); g.fill();
        g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(38, 88); g.quadraticCurveTo(46, 64, 53, 86); g.closePath(); g.fill();
        return { canvas: c, ax: 48, ay: 134, light: [48, 66, 240, '#ff9a4a'], shadow: [50, 10] };
      }
      case 'root_cluster': {
        const c = mk(300, 180), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.ellipse(150, 168, 132, 18, 0, 0, 6.3); g.fill();
        // broken floor slabs
        g.fillStyle = '#3b352e'; g.beginPath(); g.moveTo(38, 160); g.lineTo(58, 128); g.lineTo(108, 136); g.lineTo(126, 162); g.closePath(); g.fill();
        g.fillStyle = '#4b4438'; g.beginPath(); g.moveTo(190, 160); g.lineTo(204, 120); g.lineTo(258, 126); g.lineTo(274, 160); g.closePath(); g.fill();
        // roots crossing the slabs
        g.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
          const y = 136 + (i % 3) * 9;
          g.strokeStyle = i % 4 ? '#3a2a1c' : '#5d452c'; g.lineWidth = 8 + (i % 3) * 4;
          g.beginPath(); g.moveTo(10 + r() * 24, y);
          g.bezierCurveTo(80, y - 34 - r() * 16, 206, y + 18 + r() * 16, 290 - r() * 20, y - 8 - r() * 16);
          g.stroke();
        }
        // glass in the root seams
        for (let i = 0; i < 7; i++) {
          g.strokeStyle = 'rgba(142,230,210,.42)'; g.lineWidth = 1.3;
          g.beginPath(); g.moveTo(50 + r() * 200, 132 + r() * 24); g.lineTo(58 + r() * 190, 118 + r() * 28); g.stroke();
        }
        g.fillStyle = 'rgba(142,230,210,.13)'; g.beginPath(); g.ellipse(150, 140, 58, 14, 0, 0, 6.3); g.fill();
        feather(g, 300, 180, .1, .14);
        return { canvas: c, ax: 150, ay: 170, light: [150, 138, 170, '#8ee6d2'], shadow: [164, 18] };
      }
      case 'hush_lamp': {
        const c = mk(96, 190), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(48, 180, 26, 7, 0, 0, 6.3); g.fill();
        g.fillStyle = '#3a302a'; g.fillRect(43, 88, 10, 90);
        g.fillStyle = '#5a4a3a'; g.fillRect(32, 174, 32, 8);
        g.strokeStyle = '#a8863f'; g.lineWidth = 3; g.beginPath(); g.arc(48, 96, 21, .2, 2.94); g.stroke();
        g.fillStyle = '#1d1b20'; g.fillRect(30, 50, 36, 46);
        g.strokeStyle = '#a8863f'; g.lineWidth = 2; g.strokeRect(30, 50, 36, 46);
        g.fillStyle = 'rgba(192,166,255,.8)'; g.fillRect(35, 56, 26, 34);
        g.fillStyle = 'rgba(236,226,255,.95)'; g.fillRect(41, 62, 14, 22);
        g.fillStyle = '#5a4a3a'; g.beginPath(); g.moveTo(26, 50); g.lineTo(48, 30); g.lineTo(70, 50); g.closePath(); g.fill();
        g.strokeStyle = '#a8863f'; g.lineWidth = 2; g.beginPath(); g.arc(48, 30, 4, 0, 6.3); g.stroke();
        return { canvas: c, ax: 48, ay: 184, light: [48, 72, 230, '#c0a6ff'], shadow: [42, 10] };
      }
      case 'crate_stack': {
        const a = prop('crate', { seed: 3 }), b = prop('barrel', { seed: 4 });
        const c = mk(170, 130), g = c.getContext('2d');
        g.drawImage(b.canvas, 84, 52); g.drawImage(a.canvas, 18, 66); g.drawImage(a.canvas, 84, 10);
        return { canvas: c, ax: 85, ay: 126, shadow: [130, 16] };
      }
      case 'notice': {
        const c = mk(150, 120), g = c.getContext('2d');
        g.fillStyle = '#3a2a1c'; g.fillRect(70, 40, 8, 74);
        g.fillStyle = '#6b5136'; g.fillRect(26, 22, 98, 54);
        g.strokeStyle = '#c7a55a'; g.lineWidth = 2; g.strokeRect(26, 22, 98, 54);
        g.fillStyle = '#d9c8a2'; g.fillRect(32, 28, 86, 42);
        g.fillStyle = 'rgba(40,30,20,.55)'; for (let i = 0; i < 5; i++) g.fillRect(38, 34 + i * 7, 48 + (i % 2) * 20, 2);
        return { canvas: c, ax: 75, ay: 116, shadow: [34, 8] };
      }
      case 'market_goods': {
        const c = mk(120, 60), g = c.getContext('2d');
        for (let i = 0; i < 9; i++) { g.fillStyle = pick(r, ['#8a4a32', '#a88a4a', '#6a7a3a', '#c9a55a']); g.beginPath(); g.ellipse(14 + r() * 92, 30 + r() * 18, 7 + r() * 6, 5 + r() * 4, 0, 0, 6.3); g.fill(); }
        return { canvas: c, ax: 60, ay: 54, shadow: [70, 8] };
      }
      case 'mushroom_ring': {
        const c = mk(220, 90), g = c.getContext('2d');
        for (let i = 0; i < 16; i++) {
          const a = i / 16 * 6.283, x = 110 + Math.cos(a) * 76, y = 54 + Math.sin(a) * 22;
          g.fillStyle = '#c9c39a'; g.fillRect(x - 1.5, y, 3, 8);
          g.fillStyle = '#e3dcc0'; g.beginPath(); g.ellipse(x, y, 7, 4, 0, 0, 6.3); g.fill();
          g.fillStyle = 'rgba(120,200,170,.5)'; g.beginPath(); g.ellipse(x - 2, y - 1, 3, 2, 0, 0, 6.3); g.fill();
        }
        return { canvas: c, ax: 110, ay: 84 };
      }
      case 'bone_pile': {
        const c = mk(110, 56), g = c.getContext('2d');
        g.strokeStyle = '#c9c0a8'; g.lineWidth = 4; g.lineCap = 'round';
        for (let i = 0; i < 9; i++) { const x = 12 + r() * 84, y = 30 + r() * 16; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14 + r() * 20, y + (r() - .5) * 8); g.stroke(); g.beginPath(); g.arc(x, y, 3, 0, 6.3); g.stroke(); }
        return { canvas: c, ax: 55, ay: 50 };
      }
      case 'flowerbed': {
        const c = mk(140, 48), g = c.getContext('2d');
        for (let i = 0; i < 40; i++) { g.fillStyle = pick(r, ['#c9b06a', '#a97f9a', '#d9c9a2']); g.beginPath(); g.arc(8 + r() * 124, 16 + r() * 26, 1 + r() * 2, 0, 6.3); g.fill(); }
        return { canvas: c, ax: 70, ay: 42 };
      }
      case 'tent': {
        const c = mk(260, 200), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(130, 190, 96, 14, 0, 0, 6.3); g.fill();
        g.fillStyle = '#6b5a42'; g.beginPath(); g.moveTo(24, 188); g.lineTo(130, 34); g.lineTo(236, 188); g.closePath(); g.fill();
        g.fillStyle = 'rgba(220,190,140,.15)'; g.beginPath(); g.moveTo(130, 34); g.lineTo(236, 188); g.lineTo(150, 188); g.closePath(); g.fill();
        g.fillStyle = '#2a2118'; g.beginPath(); g.moveTo(110, 188); g.lineTo(130, 96); g.lineTo(150, 188); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(30,24,16,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(130, 34); g.lineTo(130, 12); g.stroke();
        return { canvas: c, ax: 130, ay: 194, shadow: [170, 16] };
      }
      case 'skep': {
        const c = mk(84, 92), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(42, 84, 28, 7, 0, 0, 6.3); g.fill();
        g.fillStyle = '#4a3a24'; g.fillRect(34, 68, 16, 18);
        g.fillStyle = '#b99a58'; g.beginPath(); g.moveTo(10, 70); g.quadraticCurveTo(8, 34, 42, 20); g.quadraticCurveTo(76, 34, 74, 70); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(90,68,32,.55)'; g.lineWidth = 1.4;
        for (let y = 34; y < 70; y += 7) { g.beginPath(); g.moveTo(12, y); g.quadraticCurveTo(42, y + 4, 72, y); g.stroke(); }
        g.fillStyle = '#2a2016'; g.beginPath(); g.ellipse(42, 64, 7, 4, 0, 0, 6.3); g.fill();
        g.fillStyle = 'rgba(255,230,170,.35)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(30 + r() * 24, 38 + r() * 18, 1.4, 0, 6.3); g.fill(); }
        return { canvas: c, ax: 42, ay: 88, shadow: [44, 10] };
      }
      case 'houndbed': {
        const c = mk(128, 72), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(64, 60, 48, 10, 0, 0, 6.3); g.fill();
        g.fillStyle = 'rgba(54,48,36,.42)'; g.beginPath(); g.ellipse(64, 54, 46, 13, 0, 0, 6.3); g.fill();
        g.strokeStyle = 'rgba(122,112,78,.55)'; g.lineWidth = 1.2;
        for (let i = 0; i < 14; i++) {
          const x = 20 + r() * 88, y = 44 + r() * 16;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3 + r() * 6, y - 5 - r() * 6); g.stroke();
        }
        g.strokeStyle = 'rgba(216,201,162,.75)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(46, 50); g.lineTo(64, 46); g.stroke();
        g.beginPath(); g.arc(68, 45, 3, 0, 6.3); g.stroke();
        g.beginPath(); g.moveTo(84, 55); g.lineTo(98, 51); g.stroke();
        return { canvas: c, ax: 64, ay: 64, shadow: [42, 8] };
      }
      case 'scree': {
        const c = mk(132, 78), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(66, 66, 46, 10, 0, 0, 6.3); g.fill();
        g.fillStyle = 'rgba(54,48,36,.2)'; g.beginPath(); g.ellipse(66, 62, 48, 13, 0, 0, 6.3); g.fill();
        const pal = ['#716d62', '#898477', '#5d5b52', '#9a9385', '#7c7668'];
        const stones = [
          { x: 50, y: 55, s: 15, sides: 6 },
          { x: 78, y: 52, s: 13, sides: 5 },
        ];
        for (let i = 0; i < 15; i++) {
          stones.push({ x: 16 + r() * 100, y: 38 + r() * 26, s: 4.5 + r() * 9, sides: 5 + ((r() * 3) | 0) });
        }
        stones.sort((a, b) => a.y - b.y);
        for (const st of stones) {
          const rot = r() * 6.28, pts = [];
          for (let k = 0; k < st.sides; k++) {
            const a = rot + k / st.sides * 6.283, rad = st.s * (.72 + r() * .38);
            pts.push([st.x + Math.cos(a) * rad, st.y + Math.sin(a) * rad * .62]);
          }
          g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
          for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
          g.closePath();
          g.fillStyle = pick(r, pal); g.fill();
          g.strokeStyle = 'rgba(34,31,26,.62)'; g.lineWidth = 1.3; g.stroke();
          g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); g.lineTo(pts[2][0], pts[2][1]);
          g.strokeStyle = 'rgba(216,210,196,.2)'; g.lineWidth = 1; g.stroke();
        }
        for (let i = 0; i < 12; i++) {
          const x = 14 + r() * 104, y = 48 + r() * 20, s = 1.5 + r() * 3;
          g.fillStyle = pick(r, pal); g.beginPath();
          g.moveTo(x, y - s); g.lineTo(x + s * .9, y); g.lineTo(x - s * .2, y + s * .7); g.closePath(); g.fill();
        }
        g.fillStyle = 'rgba(82,100,58,.22)';
        for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(24 + r() * 84, 60 + r() * 8, 2 + r() * 4, 1 + r() * 2, r() * 3, 0, 6.3); g.fill(); }
        return { canvas: c, ax: 66, ay: 70 };
      }
      case 'stump': {
        const c = mk(96, 62), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(48, 56, 34, 7, 0, 0, 6.3); g.fill();
        g.fillStyle = '#4a3520'; g.fillRect(26, 20, 44, 36);
        g.fillStyle = '#8a6a42'; g.beginPath(); g.ellipse(48, 20, 24, 9, 0, 0, 6.3); g.fill();
        g.strokeStyle = 'rgba(60,40,20,.6)'; g.lineWidth = 1.2; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(48, 20, 6 + i * 4, 2.5 + i * 1.6, 0, 0, 6.3); g.stroke(); }
        return { canvas: c, ax: 48, ay: 58, shadow: [50, 8] };
      }
      case 'root_barrier': {
        const w = o.w || 440, h = o.h || 220;
        const c = mk(w, h), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.46)'; g.beginPath(); g.ellipse(w / 2, h - 14, w * .44, 16, 0, 0, 6.3); g.fill();
        // broken paving under the tangle
        g.fillStyle = '#3b342b';
        g.beginPath(); g.moveTo(w * .08, h - 12); g.lineTo(w * .18, h - 42); g.lineTo(w * .36, h - 32); g.lineTo(w * .43, h - 8); g.closePath(); g.fill();
        g.fillStyle = '#4b4234';
        g.beginPath(); g.moveTo(w * .58, h - 8); g.lineTo(w * .67, h - 38); g.lineTo(w * .9, h - 30); g.lineTo(w * .94, h - 10); g.closePath(); g.fill();
        // roots crossing the way
        g.lineCap = 'round';
        for (let i = 0; i < 14; i++) {
          const y = h * .46 + i * 5 + r() * 10;
          g.strokeStyle = i % 4 ? pick(r, ['#3a2a1c', '#4b3622', '#2e2419']) : '#6a4e31';
          g.lineWidth = 6 + r() * 11;
          g.beginPath(); g.moveTo(-16, y + (r() - .5) * 20);
          g.bezierCurveTo(w * .25, y - 42 - r() * 24, w * .7, y + 28 + r() * 24, w + 16, y - 4 - r() * 18);
          g.stroke();
        }
        // hanging tendrils
        for (let i = 0; i < 11; i++) {
          const x = w * .08 + r() * w * .84, y = h * .5 + r() * 22;
          g.strokeStyle = 'rgba(52,38,24,' + (.5 + r() * .35) + ')'; g.lineWidth = 2 + r() * 4;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8 + r() * 18, y + 30, x + (r() - .5) * 24, y + 64 + r() * 34); g.stroke();
        }
        // glass caught in the seams
        for (let i = 0; i < 9; i++) {
          g.strokeStyle = 'rgba(142,230,210,.42)'; g.lineWidth = 1.2 + r() * 1.4;
          g.beginPath(); g.moveTo(w * .05 + r() * w * .8, h * .5 + r() * 36); g.lineTo(w * .1 + r() * w * .78, h * .48 + r() * 34); g.stroke();
        }
        g.fillStyle = 'rgba(142,230,210,.1)'; g.beginPath(); g.ellipse(w / 2, h * .6, w * .25, 16, 0, 0, 6.3); g.fill();
        // feather the cut edges
        feather(g, w, h, .12, .16);
        return { canvas: c, ax: w / 2, ay: h - 10, light: [w / 2, h * .58, 260, '#8ee6d2'], shadow: [w * .6, 16] };
      }
      case 'hedge_segment': {
        const w = o.w || 500, h = o.h || 300;
        const c = mk(w, h), g = c.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, h - 30, w, 30);
        // a dense, near-black wall of thorn
        g.fillStyle = '#171a14'; g.fillRect(0, 80, w, h - 80);
        for (let i = 0; i < 240; i++) {
          const x = r() * w, y = 70 + r() * (h - 80), len = 30 + r() * 120, a = -1.8 + r() * 2.4;
          stroke(g, x, y, len, a, 2 + r() * 7, pick(r, ['#1f241c', '#2c3326', '#141711', '#3a4231']), .55 + r() * .4, .35);
        }
        for (let i = 0; i < 90; i++) {
          // thorns
          const x = r() * w, y = 90 + r() * (h - 100);
          g.strokeStyle = 'rgba(180,170,140,.25)'; g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 22, y - 8 - r() * 14); g.stroke();
        }
        // spray of dead leaves
        for (let i = 0; i < 300; i++) { g.fillStyle = pick(r, ['rgba(120,60,30,.35)', 'rgba(160,90,40,.25)', 'rgba(80,40,24,.4)']); g.beginPath(); g.ellipse(r() * w, 100 + r() * (h - 110), 2 + r() * 4, 1 + r() * 2, r() * 3, 0, 6.3); g.fill(); }
        // top rim catches the last light
        g.strokeStyle = 'rgba(200,145,80,.18)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 74);
        for (let x = 0; x < w; x += 40) g.lineTo(x, 66 + Math.sin(x * .05) * 10);
        g.stroke();
        return { canvas: c, ax: w / 2, ay: h - 8, solid: true, radius: 10 };
      }
      default: {
        const c = mk(40, 40), g = c.getContext('2d'); g.fillStyle = '#ff00ff'; g.fillRect(0, 0, 40, 40);
        return { canvas: c, ax: 20, ay: 20 };
      }
    }
  }

  // ---------------------------------------------------------------- landmarks
  function spire() {
    const w = 620, h = 1700, c = mk(w, h), g = c.getContext('2d');
    const cx = w / 2;
    // base terraces
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(cx, h - 24, 220, 34, 0, 0, 6.3); g.fill();
    for (let i = 0; i < 4; i++) {
      const bw = 240 - i * 42, by = h - 30 - i * 30;
      g.fillStyle = ['#6b6079', '#7c7382', '#8e829a', '#a99bb0'][i];
      g.fillRect(cx - bw / 2, by, bw, 26);
      g.fillStyle = 'rgba(255,240,210,.06)'; g.fillRect(cx - bw / 2, by, bw, 4);
    }
    // tower body, tapering
    const top = 140, bot = h - 130;
    const grd = g.createLinearGradient(cx - 120, 0, cx + 120, 0);
    grd.addColorStop(0, '#c2b4c6'); grd.addColorStop(.4, '#a99bb0'); grd.addColorStop(.75, '#8e829a'); grd.addColorStop(1, '#6b6079');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(cx - 118, bot); g.lineTo(cx - 62, top); g.lineTo(cx + 62, top); g.lineTo(cx + 118, bot); g.closePath(); g.fill();
    // stone courses and buttresses
    g.strokeStyle = 'rgba(50,42,58,.3)'; g.lineWidth = 1.4;
    for (let y = top + 40; y < bot; y += 34) { const t = (y - top) / (bot - top); const hw = lerp(62, 118, t); g.beginPath(); g.moveTo(cx - hw, y); g.lineTo(cx + hw, y); g.stroke(); }
    for (const side of [-1, 1]) {
      g.fillStyle = 'rgba(120,110,132,.9)';
      g.beginPath(); g.moveTo(cx + side * 100, bot); g.lineTo(cx + side * 120, bot - 90); g.lineTo(cx + side * 128, bot - 90); g.lineTo(cx + side * 124, bot); g.closePath(); g.fill();
      for (let i = 0; i < 5; i++) {
        const y = bot - 160 - i * 130, ww = lerp(118, 70, (y - top) / (bot - top));
        g.fillStyle = 'rgba(140,130,152,.8)';
        g.beginPath(); g.moveTo(cx + side * ww, y); g.lineTo(cx + side * (ww + 26), y - 12); g.lineTo(cx + side * (ww + 26), y - 52); g.lineTo(cx + side * ww, y - 40); g.closePath(); g.fill();
      }
    }
    // long lancet windows, unlit at dusk
    for (let i = 0; i < 7; i++) {
      const y = bot - 180 - i * 110, ww = lerp(112, 64, (y - top) / (bot - top));
      g.fillStyle = 'rgba(26,24,34,.7)';
      g.beginPath(); g.moveTo(cx - 10, y); g.lineTo(cx - 10, y - 44); g.quadraticCurveTo(cx, y - 62, cx + 10, y - 44); g.lineTo(cx + 10, y); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(224,168,120,.16)'; g.lineWidth = 1; g.stroke();
    }
    // crown: broken, open ribs, one lit ring
    g.fillStyle = '#8e829a';
    g.beginPath(); g.moveTo(cx - 70, top + 30); g.lineTo(cx - 52, 40); g.lineTo(cx - 30, 74); g.lineTo(cx - 12, 10); g.lineTo(cx + 8, 66); g.lineTo(cx + 30, 30); g.lineTo(cx + 52, 84); g.lineTo(cx + 70, top + 30); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,220,160,.35)'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, top + 70, 76, 12, 0, 0, 6.3); g.stroke();
    // floating ring of light around the shoulder
    g.strokeStyle = 'rgba(142,230,210,.14)'; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, h * .42, 190, 26, 0, 0, 6.3); g.stroke();
    return { canvas: c, ax: cx, ay: h - 10, w, h };
  }

  function ship() {
    const w = 900, h = 640, c = mk(w, h), g = c.getContext('2d');
    // balloon envelope
    const bx = 450, by = 190;
    g.save(); g.translate(bx, by); g.rotate(-.04);
    const grd = g.createLinearGradient(-320, -140, 320, 140);
    grd.addColorStop(0, '#7d6a5a'); grd.addColorStop(.45, '#5a4a3e'); grd.addColorStop(1, '#3a302a');
    g.fillStyle = grd; g.beginPath(); g.ellipse(0, 0, 330, 132, 0, 0, 6.3); g.fill();
    g.strokeStyle = 'rgba(30,24,18,.55)'; g.lineWidth = 3;
    for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(i * 58, -120 + Math.abs(i) * 8); g.quadraticCurveTo(i * 76, 0, i * 58, 118); g.stroke(); }
    g.fillStyle = 'rgba(220,190,140,.1)'; g.beginPath(); g.ellipse(-70, -40, 150, 54, -.2, 0, 6.3); g.fill();
    // green glass tanks
    for (const tx of [-150, 0, 150]) { g.fillStyle = 'rgba(80,180,160,.5)'; g.beginPath(); g.ellipse(tx, 112, 34, 18, 0, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(200,240,220,.25)'; g.lineWidth = 1; g.stroke(); }
    g.restore();
    // rigging
    g.strokeStyle = 'rgba(200,190,160,.3)'; g.lineWidth = 1.4;
    for (const sx of [260, 330, 570, 640]) { g.beginPath(); g.moveTo(sx, 300); g.lineTo(450 + (sx - 450) * .2, 470); g.stroke(); }
    // gondola
    const gy = 430;
    g.fillStyle = '#3f3a34'; g.beginPath(); g.moveTo(150, gy); g.quadraticCurveTo(450, gy + 60, 750, gy); g.lineTo(720, gy + 92); g.quadraticCurveTo(450, gy + 140, 180, gy + 92); g.closePath(); g.fill();
    g.fillStyle = '#5a4a3e'; g.beginPath(); g.moveTo(150, gy); g.quadraticCurveTo(450, gy + 34, 750, gy); g.lineTo(740, gy + 18); g.quadraticCurveTo(450, gy + 50, 160, gy + 18); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,200,120,.55)'; for (let i = 0; i < 6; i++) g.fillRect(230 + i * 90, gy + 44, 16, 12);
    // mast and pennant
    g.strokeStyle = '#4a3424'; g.lineWidth = 5; g.beginPath(); g.moveTo(450, 300); g.lineTo(450, 60); g.stroke();
    g.fillStyle = '#8f3f27'; g.beginPath(); g.moveTo(450, 60); g.lineTo(560, 80); g.lineTo(450, 104); g.closePath(); g.fill();
    return { canvas: c, ax: 450, ay: 600, w, h, light: [450, 470, 420, '#ffc06a'] };
  }

  function mast() {
    const w = 260, h = 760, c = mk(w, h), g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(130, 742, 90, 16, 0, 0, 6.3); g.fill();
    g.fillStyle = '#3a2a1c'; g.fillRect(112, 80, 34, 660);
    g.fillStyle = '#4a3424'; g.fillRect(90, 720, 80, 22);
    for (let i = 0; i < 5; i++) { g.fillStyle = '#5a4029'; g.fillRect(70, 140 + i * 120, 120, 12); g.fillStyle = '#2f2118'; g.fillRect(78, 152 + i * 120, 8, 26); g.fillRect(174, 152 + i * 120, 8, 26); }
    g.strokeStyle = '#6b5136'; g.lineWidth = 4; g.beginPath(); g.moveTo(40, 60); g.lineTo(220, 60); g.stroke();
    g.strokeStyle = 'rgba(200,190,160,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 60); g.lineTo(130, 720); g.moveTo(200, 60); g.lineTo(130, 720); g.stroke();
    return { canvas: c, ax: 130, ay: 750, w, h };
  }

  function headframe() {
    const w = 520, h = 620, c = mk(w, h), g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(260, 600, 190, 26, 0, 0, 6.3); g.fill();
    // timber lattice A-frame
    g.strokeStyle = '#3a2a1c'; g.lineWidth = 14; g.lineCap = 'square';
    g.beginPath(); g.moveTo(70, 590); g.lineTo(220, 120); g.lineTo(300, 120); g.lineTo(450, 590); g.stroke();
    g.lineWidth = 7;
    for (let i = 0; i < 5; i++) { const yy = 540 - i * 92, hw = 170 - i * 34; g.beginPath(); g.moveTo(260 - hw, yy); g.lineTo(260 + hw, yy); g.stroke(); g.beginPath(); g.moveTo(260 - hw, yy); g.lineTo(260 + hw, yy - 92); g.stroke(); }
    g.fillStyle = '#2f2118'; g.fillRect(190, 88, 140, 34);
    // wheel
    g.fillStyle = '#6b5136'; g.beginPath(); g.arc(260, 160, 66, 0, 6.3); g.fill();
    g.fillStyle = '#1d1a16'; g.beginPath(); g.arc(260, 160, 52, 0, 6.3); g.fill();
    g.strokeStyle = '#8a6a42'; g.lineWidth = 6;
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; g.beginPath(); g.moveTo(260, 160); g.lineTo(260 + Math.cos(a) * 56, 160 + Math.sin(a) * 56); g.stroke(); }
    // cable and cage, green-lit shaft
    g.strokeStyle = 'rgba(200,200,180,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(300, 168); g.lineTo(360, 420); g.stroke();
    const grd = g.createLinearGradient(0, 420, 0, 600); grd.addColorStop(0, '#5d8a4a'); grd.addColorStop(1, '#1d3a32');
    g.fillStyle = grd; g.fillRect(300, 470, 120, 120);
    g.fillStyle = '#1a2420'; g.fillRect(316, 486, 88, 104);
    g.strokeStyle = 'rgba(140,230,180,.65)'; g.lineWidth = 3; g.strokeRect(316, 486, 88, 104);
    g.fillStyle = 'rgba(120,220,170,.35)'; g.fillRect(336, 520, 48, 70);
    g.strokeStyle = 'rgba(120,220,170,.25)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(310, 500 + i * 24); g.lineTo(440, 494 + i * 24); g.stroke(); }
    return { canvas: c, ax: 260, ay: 604, w, h, light: [360, 560, 320, '#79d58a'] };
  }

  function casing() {
    const w = 520, h = 420, c = mk(w, h), g = c.getContext('2d');
    // ring of brass and glass
    g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(260, 390, 210, 28, 0, 0, 6.3); g.fill();
    g.fillStyle = '#3a342c'; g.fillRect(70, 330, 380, 54);
    g.fillStyle = '#4a4030'; g.fillRect(60, 320, 400, 18);
    g.strokeStyle = '#a8863f'; g.lineWidth = 16; g.beginPath(); g.arc(260, 230, 150, 0, 6.283); g.stroke();
    g.strokeStyle = '#d9a441'; g.lineWidth = 3; g.beginPath(); g.arc(260, 230, 158, 0, 6.283); g.stroke();
    const grd = g.createRadialGradient(260, 230, 10, 260, 230, 140);
    grd.addColorStop(0, '#9ff5d8'); grd.addColorStop(.35, '#3f9d80'); grd.addColorStop(.75, '#1c3b34'); grd.addColorStop(1, '#101a18');
    g.fillStyle = grd; g.beginPath(); g.arc(260, 230, 142, 0, 6.283); g.fill();
    for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; g.strokeStyle = 'rgba(200,255,235,.18)'; g.lineWidth = 1 + rng(i + 2)() * 2; g.beginPath(); g.moveTo(260 + Math.cos(a) * 30, 230 + Math.sin(a) * 30); g.lineTo(260 + Math.cos(a + .3) * 130, 230 + Math.sin(a + .3) * 130); g.stroke(); }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283;
      g.fillStyle = '#5a4a3a'; g.beginPath(); g.arc(260 + Math.cos(a) * 176, 230 + Math.sin(a) * 176, 14, 0, 6.3); g.fill();
      g.fillStyle = '#a8863f'; g.beginPath(); g.arc(260 + Math.cos(a) * 176, 230 + Math.sin(a) * 176, 7, 0, 6.3); g.fill();
    }
    g.strokeStyle = 'rgba(120,230,200,.4)'; g.lineWidth = 2;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(260 + (rng(i)() - .5) * 80, 240); g.bezierCurveTo(200, 180 + i * 10, 320, 160 - i * 8, 260 + (rng(i + 9)() - .5) * 100, 180); g.stroke(); }
    return { canvas: c, ax: 260, ay: 400, w, h, light: [260, 230, 420, '#7ce8c8'] };
  }

  function gatehouse() {
    const w = 460, h = 420, c = mk(w, h), g = c.getContext('2d');
    // stone towers either side of an iron gate
    for (const tx of [70, 390]) {
      g.fillStyle = '#5f5a4f'; g.fillRect(tx - 58, 120, 116, 280);
      g.fillStyle = '#7b7466'; g.fillRect(tx - 54, 120, 108, 18);
      g.strokeStyle = 'rgba(30,28,24,.4)'; g.lineWidth = 1.4;
      for (let y = 150; y < 400; y += 22) { g.beginPath(); g.moveTo(tx - 54, y); g.lineTo(tx + 54, y); g.stroke(); }
      g.fillStyle = '#3a352e'; g.fillRect(tx - 34, 176, 24, 34); g.fillRect(tx + 10, 176, 24, 34);
      g.fillStyle = 'rgba(255,200,120,.7)'; g.fillRect(tx - 31, 180, 18, 10); g.fillRect(tx + 13, 180, 18, 10);
      // roof
      g.fillStyle = '#4a3a2a'; g.beginPath(); g.moveTo(tx - 70, 122); g.lineTo(tx, 44); g.lineTo(tx + 70, 122); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(220,190,140,.18)'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#a8863f'; g.beginPath(); g.moveTo(tx, 30); g.lineTo(tx + 4, 6); g.lineTo(tx - 4, 6); g.closePath(); g.fill();
    }
    // arch and portcullis
    g.fillStyle = '#2a2722'; g.fillRect(128, 200, 204, 200);
    g.fillStyle = '#3c3a34'; g.beginPath(); g.moveTo(128, 400); g.lineTo(128, 220); g.quadraticCurveTo(230, 130, 332, 220); g.lineTo(332, 400); g.closePath(); g.fill();
    g.fillStyle = '#15130f'; g.beginPath(); g.moveTo(148, 400); g.lineTo(148, 232); g.quadraticCurveTo(230, 160, 312, 232); g.lineTo(312, 400); g.closePath(); g.fill();
    g.strokeStyle = '#6b6252'; g.lineWidth = 4;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(156 + i * 19, 400); g.lineTo(156 + i * 19, 210); g.stroke(); }
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(150, 400 - i * 40); g.lineTo(310, 400 - i * 40); g.stroke(); }
    // lanterns
    for (const lx of [142, 318]) { g.fillStyle = 'rgba(255,190,100,.9)'; g.beginPath(); g.arc(lx, 244, 8, 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,220,160,.3)'; g.beginPath(); g.arc(lx, 244, 22, 0, 6.3); g.fill(); }
    return { canvas: c, ax: 230, ay: 402, w, h, light: [230, 300, 360, '#ffbe72'] };
  }

  // ---------------------------------------------------------------- icons (item glyphs, painted)
  function itemIcon(kind, size) {
    const s = size || 40, c = mk(s, s), g = c.getContext('2d');
    const k = s / 40;
    g.save(); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#e0c48c'; g.fillStyle = '#e0c48c'; g.lineWidth = 1.8;
    switch (kind) {
      case 'sword': g.beginPath(); g.moveTo(8, 32); g.lineTo(28, 8); g.lineTo(33, 5); g.lineTo(30, 12); g.lineTo(12, 34); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(8, 26); g.lineTo(16, 34); g.stroke(); break;
      case 'knife': g.beginPath(); g.moveTo(10, 30); g.lineTo(30, 12); g.lineTo(31, 18); g.lineTo(16, 33); g.closePath(); g.stroke(); break;
      case 'maul': g.beginPath(); g.moveTo(12, 12); g.lineTo(24, 10); g.lineTo(28, 22); g.lineTo(16, 24); g.closePath(); g.fill(); g.beginPath(); g.moveTo(18, 24); g.lineTo(10, 34); g.stroke(); break;
      case 'mace': g.beginPath(); g.arc(24, 14, 7, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(20, 20); g.lineTo(10, 34); g.stroke(); break;
      case 'spear': g.beginPath(); g.moveTo(8, 34); g.lineTo(32, 6); g.stroke(); g.beginPath(); g.moveTo(26, 6); g.lineTo(34, 4); g.lineTo(30, 12); g.stroke(); break;
      case 'shield': g.beginPath(); g.moveTo(20, 6); g.lineTo(32, 11); g.lineTo(30, 24); g.lineTo(20, 34); g.lineTo(10, 24); g.lineTo(8, 11); g.closePath(); g.stroke(); break;
      case 'armor': g.beginPath(); g.moveTo(13, 9); g.lineTo(20, 12); g.lineTo(27, 9); g.lineTo(33, 14); g.lineTo(29, 32); g.lineTo(11, 32); g.lineTo(7, 14); g.closePath(); g.stroke(); break;
      case 'coat': g.beginPath(); g.moveTo(13, 8); g.lineTo(20, 12); g.lineTo(27, 8); g.lineTo(33, 13); g.lineTo(30, 34); g.lineTo(10, 34); g.lineTo(7, 13); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(20, 12); g.lineTo(20, 34); g.stroke(); break;
      case 'hood': g.beginPath(); g.moveTo(20, 5); g.quadraticCurveTo(33, 12, 30, 34); g.lineTo(10, 34); g.quadraticCurveTo(7, 12, 20, 5); g.stroke(); g.beginPath(); g.arc(20, 20, 6, 0, 6.3); g.stroke(); break;
      case 'boot': g.beginPath(); g.moveTo(14, 6); g.lineTo(24, 6); g.lineTo(24, 24); g.lineTo(33, 28); g.lineTo(33, 34); g.lineTo(12, 34); g.closePath(); g.stroke(); break;
      case 'flask': g.beginPath(); g.moveTo(16, 6); g.lineTo(24, 6); g.lineTo(24, 14); g.lineTo(31, 30); g.quadraticCurveTo(20, 37, 9, 30); g.lineTo(16, 14); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(13, 26); g.quadraticCurveTo(20, 31, 27, 26); g.stroke(); break;
      case 'jar': g.beginPath(); g.moveTo(13, 10); g.lineTo(27, 10); g.lineTo(30, 18); g.lineTo(28, 32); g.lineTo(12, 32); g.lineTo(10, 18); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(12, 15); g.lineTo(28, 15); g.stroke(); break;
      case 'herb': g.beginPath(); g.moveTo(20, 34); g.quadraticCurveTo(18, 20, 20, 8); g.stroke(); for (const a of [-1, 1]) { g.beginPath(); g.moveTo(20, 16); g.quadraticCurveTo(20 - a * 10, 12, 20 - a * 12, 18); g.stroke(); g.beginPath(); g.moveTo(20, 24); g.quadraticCurveTo(20 + a * 10, 19, 20 + a * 12, 26); g.stroke(); } break;
      case 'hide': g.beginPath(); g.moveTo(12, 9); g.quadraticCurveTo(20, 4, 28, 9); g.lineTo(32, 18); g.lineTo(26, 22); g.lineTo(28, 33); g.lineTo(12, 33); g.lineTo(14, 22); g.lineTo(8, 18); g.closePath(); g.stroke(); break;
      case 'wool': g.beginPath(); g.arc(20, 20, 11, 0, 6.3); g.stroke(); for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(16 + i * 4, 18 + i * 2, 6, 0, 3.4); g.stroke(); } break;
      case 'thread': g.beginPath(); g.arc(20, 20, 11, 0, 6.3); g.stroke(); g.beginPath(); g.arc(20, 20, 5, 0, 6.3); g.stroke(); g.beginPath(); g.moveTo(29, 20); g.lineTo(34, 14); g.stroke(); break;
      case 'reed': g.beginPath(); g.moveTo(20, 34); g.quadraticCurveTo(24, 20, 19, 5); g.stroke(); g.beginPath(); g.moveTo(19, 12); g.lineTo(28, 8); g.stroke(); g.beginPath(); g.moveTo(21, 18); g.lineTo(12, 14); g.stroke(); break;
      case 'stone': g.beginPath(); g.moveTo(11, 24); g.lineTo(15, 11); g.lineTo(28, 9); g.lineTo(32, 22); g.lineTo(24, 32); g.lineTo(13, 31); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(15, 11); g.lineTo(20, 20); g.lineTo(28, 9); g.stroke(); break;
      case 'gear': g.beginPath(); g.arc(20, 20, 8, 0, 6.3); g.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; g.beginPath(); g.moveTo(20 + Math.cos(a) * 9, 20 + Math.sin(a) * 9); g.lineTo(20 + Math.cos(a) * 13, 20 + Math.sin(a) * 13); g.stroke(); } g.beginPath(); g.arc(20, 20, 3, 0, 6.3); g.stroke(); break;
      case 'mesh': for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(6 + i * 8, 8); g.lineTo(6 + i * 8, 32); g.stroke(); g.beginPath(); g.moveTo(6, 8 + i * 8); g.lineTo(34, 8 + i * 8); g.stroke(); } break;
      case 'crystal': g.beginPath(); g.moveTo(20, 4); g.lineTo(30, 16); g.lineTo(24, 34); g.lineTo(16, 34); g.lineTo(10, 16); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(20, 4); g.lineTo(20, 34); g.moveTo(10, 16); g.lineTo(30, 16); g.stroke(); break;
      case 'fork': g.beginPath(); g.moveTo(20, 34); g.lineTo(20, 14); g.stroke(); g.beginPath(); g.moveTo(14, 6); g.lineTo(14, 16); g.moveTo(26, 6); g.lineTo(26, 16); g.stroke(); g.beginPath(); g.moveTo(14, 16); g.lineTo(26, 16); g.stroke(); break;
      case 'coil': g.beginPath(); g.arc(20, 20, 11, .6, 5.2); g.stroke(); g.beginPath(); g.arc(20, 20, 6, 2.4, 6.9); g.stroke(); g.beginPath(); g.moveTo(31, 12); g.lineTo(35, 8); g.stroke(); break;
      case 'scroll': g.beginPath(); g.moveTo(12, 8); g.lineTo(30, 8); g.lineTo(30, 32); g.lineTo(12, 32); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(12, 8); g.quadraticCurveTo(7, 8, 8, 13); g.lineTo(8, 34); g.stroke(); for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(16, 14 + i * 5); g.lineTo(26, 14 + i * 5); g.stroke(); } break;
      case 'key': g.beginPath(); g.arc(14, 14, 6, 0, 6.3); g.stroke(); g.beginPath(); g.moveTo(18, 18); g.lineTo(32, 32); g.moveTo(26, 32); g.lineTo(31, 27); g.stroke(); break;
      case 'coin': g.beginPath(); g.arc(20, 20, 11, 0, 6.3); g.stroke(); g.beginPath(); g.arc(20, 20, 6, 0, 6.3); g.stroke(); break;
      case 'shot': for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(13 + i * 7, 22 + (i % 2) * 5, 3.4, 0, 6.3); g.fill(); } break;
      case 'whistle': g.beginPath(); g.moveTo(8, 22); g.lineTo(26, 16); g.lineTo(30, 22); g.lineTo(24, 30); g.lineTo(10, 28); g.closePath(); g.stroke(); g.beginPath(); g.arc(28, 20, 3, 0, 6.3); g.stroke(); break;
      default: g.beginPath(); g.arc(20, 20, 10, 0, 6.3); g.stroke();
    }
    g.restore(); return c;
  }

  return { mk, rng, clamp, lerp, shade, rgba, path, stroke, blob, tex, paintGround, building, tree, prop, shadow, spire, ship, mast, headframe, casing, gatehouse, itemIcon };
})();
