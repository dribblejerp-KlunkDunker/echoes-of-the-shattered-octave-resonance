// ============================================================
//  world2d.js — the Reach, composed in two dimensions.
//
//  Eight zones, each painted once at load and then inhabited: Oakhaven
//  inside its thorn wall, the Long Common and its quarry, Depot Three,
//  the Root-vault under the works, the drowned marble of Whisper-Grove,
//  the Deep Woods and the Mausoleum of Chords, and Greenroot's optional
//  Deep Grove. Objects are y-sorted by their base so a traveller can pass
//  behind a roof, through a doorway, or under a willow.
// ============================================================
'use strict';

RES.WORLD = (function () {
  const C = RES.CONTENT, P = RES.PAINT;
  const { clamp, lerp, shade, rgba } = P;
  const TAU = Math.PI * 2;
  const zones = {};
  const built = {};

  function add(zone, kind, draw, x, y, opts) {
    const o = Object.assign({
      kind, x, y, sx: x - draw.ax, sy: y - draw.ay, canvas: draw.canvas,
      sortY: y, alpha: 1, light: draw.light || null, solid: false, radius: 0, fade: false,
    }, opts || {});
    if (draw.shadow) o.shadow = draw.shadow;
    if (draw.canopy) o.canopy = draw.canopy;
    zone.objects.push(o);
    return o;
  }
  function addLight(zone, x, y, r, col, intensity, flicker) {
    zone.lights.push({ x, y, r, col, i: intensity == null ? 1 : intensity, flicker: flicker == null ? .08 : flicker, seed: Math.random() * 9 });
  }
  function addCollider(zone, x, y, w, h, kind) {
    zone.colliders.push({ type: 'rect', x: x - w / 2, y: y - h / 2, w, h, kind });
  }
  function addCircle(zone, x, y, r, kind) {
    zone.colliders.push({ type: 'circle', x, y, r, kind });
  }
  function stoneBox(zone, x, y, w, h, opts) {
    const o = opts || {};
    const c = P.mk(w, h), g = c.getContext('2d');
    g.fillStyle = o.base || '#35322c'; g.fillRect(0, 0, w, h);
    g.globalAlpha = .55; g.fillStyle = g.createPattern(P.tex(o.tex || 'stone_cold'), 'repeat'); g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    g.fillStyle = 'rgba(8,10,8,.42)'; g.fillRect(0, h - 18, w, 18);
    g.strokeStyle = 'rgba(150,140,118,.18)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    add(zone, 'wall', { canvas: c, ax: w / 2, ay: h }, x, y, { name: o.name || 'a wall' });
    addCollider(zone, x, y - h / 2, w, h, 'wall');
  }

  // ---------------------------------------------------------------- elements
  function house(zone, x, baseY, w, opts) {
    const o = opts || {};
    const spec = {
      w, wallH: o.wallH || 150, roofH: o.roofH || 90, style: o.style || 'timber',
      roof: o.roof, seed: o.seed || (x * 13 + baseY), door: o.door !== false,
      windows: o.windows, sign: o.sign, jetty: o.jetty, depth: o.depth,
    };
    const d = P.building(spec);
    const b = add(zone, 'building', d, x, baseY, { solid: true, name: o.name || 'House' });
    addCollider(zone, x, baseY - (o.wallH || 150) * .22, w * .9, (o.wallH || 150) * .55 + 16, 'building');
    // warm windows at night and a lamp by the door
    const winCount = o.windows == null ? Math.max(1, Math.round(w / 130)) : o.windows;
    for (let i = 0; i < winCount; i++) addLight(zone, x - w * .36 + (w * .72) * (winCount === 1 ? .5 : i / (winCount - 1)), baseY - (o.wallH || 150) * .68, 70, '#ffbe6a', .35, .05);
    addLight(zone, x + w * .12, baseY - 12, 110, '#ffc06a', .4, .1);
    if (o.smoke !== false) zone.smoke.push({ x: x + w * .22, y: baseY - (o.wallH || 150) - (o.roofH || 90) * .7, rate: .5, seed: Math.random() * 9 });
    return b;
  }
  function tree(zone, x, y, type, size, seed, pal) {
    const d = P.tree({ type, size, seed, pal });
    const o = add(zone, 'tree', d, x, y, { solid: true, radius: 13 * (size || 1), canopy: { x: 0, y: -d.h * .42, rx: d.w * .4, ry: d.h * .34 }, fade: true });
    addCircle(zone, x, y - 3, Math.max(9, 13 * (size || 1)), 'tree');
    return o;
  }
  function prop(zone, kind, x, y, opts) {
    const o = opts || {};
    const d = P.prop(kind, o);
    const obj = add(zone, 'prop', d, x, y, { solid: !!o.solid, radius: o.radius || 0, name: o.name });
    if (o.solid) addCircle(zone, x, y - 8, o.radius || 16, 'prop');
    if (d.light) addLight(zone, x + d.light[0] - d.ax, y + d.light[1] - d.ay, d.light[2], d.light[3], .9, .12);
    return obj;
  }
  function standingStone(zone, x, y, note, n) {
    const c = P.mk(110, 170), g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(55, 160, 36, 8, 0, 0, 6.3); g.fill();
    g.fillStyle = '#6e6b5e'; g.beginPath(); g.moveTo(30, 158); g.lineTo(34, 54); g.quadraticCurveTo(44, 18, 62, 40); g.lineTo(80, 156); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,242,212,.12)'; g.beginPath(); g.moveTo(36, 60); g.lineTo(40, 152); g.lineTo(48, 152); g.lineTo(46, 50); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(40,36,28,.55)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(45, 80); g.lineTo(45, 130); g.moveTo(38, 100); g.lineTo(52, 100); g.stroke();
    g.fillStyle = '#9c7430'; g.font = 'italic 13px Alegreya, serif'; g.textAlign = 'center'; g.fillText(note || '', 55, 148);
    g.fillStyle = 'rgba(90,110,70,.25)'; for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(38 + Math.sin(i) * 12, 68 + i * 9, 4, 2, 0, 0, 6.3); g.fill(); }
    const o = add(zone, 'stone', { canvas: c, ax: 55, ay: 164 }, x, y, { solid: true, radius: 20, name: 'A raddled stone' });
    addCircle(zone, x, y - 6, 19, 'stone');
    return o;
  }

  // ---------------------------------------------------------------- oakhaven
  function buildOakhaven() {
    const z = { key: 'oakhaven', def: C.ZONES.oakhaven, w: 3000, h: 2200, objects: [], colliders: [], lights: [], smoke: [], water: [], interact: [], npcs: [], decals: [], birds: [] };
    const r = P.rng(411);
    // painted ground
    z.ground = P.paintGround({
      w: z.w, h: z.h, scale: .55, seed: 22, biome: 'town', scatter: 12000,
      roads: [
        { pts: [[1500, 260], [1500, 820], [1500, 1120]], width: 118, kind: 'cobble' },
        { pts: [[1500, 1120], [2080, 1140]], width: 88, kind: 'cobble' },
        { pts: [[1500, 1120], [860, 1260], [760, 1340]], width: 82, kind: 'cobble' },
        { pts: [[1500, 1120], [1250, 1440], [1190, 1580]], width: 70, kind: 'cobble' },
        { pts: [[1500, 260], [2100, 300], [2360, 680]], width: 54, kind: 'dirt' },
        { pts: [[1500, 1120], [1520, 1500], [1500, 1900]], width: 64, kind: 'dirt' },
      ],
      plazas: [{ x: 1500, y: 1150, rx: 310, ry: 200, kind: 'cobble' }],
      water: [],
    });
    // hedge wall across the north, and down both flanks
    for (let x = 40; x < z.w; x += 420) {
      if (x > 1280 && x < 1740) continue;
      prop(z, 'hedge_segment', x + 210, 250, { w: 440, h: 280, solid: true, radius: 40 });
      addCollider(z, x + 210, 210, 440, 120, 'hedge');
    }
    for (let y = 420; y < z.h - 60; y += 320) {
      prop(z, 'hedge_segment', 90, y + 170, { w: 300, h: 300, solid: true, radius: 40 });
      prop(z, 'hedge_segment', z.w - 60, y + 170, { w: 300, h: 300, solid: true, radius: 40 });
      addCollider(z, 60, y + 150, 120, 320, 'hedge');
      addCollider(z, z.w - 20, y + 150, 120, 320, 'hedge');
    }
    const gate = P.gatehouse();
    add(z, 'gatehouse', gate, 1500, 340, { name: 'The North Gate' });
    addCollider(z, 1500, 300, 420, 80, 'gatehouse');
    addLight(z, 1390, 300, 290, '#ffbe72', 1, .14);
    addLight(z, 1610, 300, 290, '#ffbe72', 1, .14);
    // buildings
    house(z, 1020, 1060, 360, { name: 'The Boar & Dulcimer', sign: 'The Boar & Dulcimer', wallH: 192, roofH: 125, jetty: true, windows: 3, seed: 3, style: 'timber' });
    house(z, 1180, 1600, 225, { name: "Lyra's house", wallH: 140, roofH: 86, doorX: .5, windows: 1, style: 'timber', roof: '#5c4b2e' });
    house(z, 1130, 800, 260, { name: "Rooke's surgery", wallH: 160, roofH: 90, style: 'lime', roof: '#4a4f55', sign: 'Surgery' });
    house(z, 1900, 890, 320, { name: 'The Chapel of the Carillon', wallH: 230, roofH: 130, style: 'stone', roof: '#43484e', windows: 3, doorX: .5 });
    house(z, 1780, 1520, 360, { name: 'The Greenhall', wallH: 210, roofH: 120, style: 'stone', roof: '#45494e', windows: 3 });
    house(z, 760, 1400, 320, { name: 'Tannery Row', wallH: 150, roofH: 80, style: 'timber', sign: 'Barker', smoke: true });
    house(z, 2220, 1200, 300, { name: "The Carders' mill", wallH: 180, roofH: 100, style: 'timber', roof: '#4f4a38' });
    house(z, 700, 1210, 200, { name: "Orla Hale's house", wallH: 120, roofH: 76, windows: 1, roof: '#4b3f2c' });
    const extras = [
      [1710, 1030, 240, 'timber'], [1370, 760, 210, 'timber'], [2020, 1650, 260, 'timber'],
      [900, 1690, 230, 'timber'], [2470, 940, 240, 'lime'], [600, 1540, 200, 'timber'], [1620, 1830, 260, 'timber'],
      [2600, 1280, 220, 'timber'], [400, 960, 220, 'timber'],
    ];
    for (const [x, y, w, st] of extras) house(z, x, y, w, { wallH: 130 + r() * 40, roofH: 80 + r() * 30, style: st, windows: 2, seed: x + y });
    // Cooper's Row, and Ada Pellow's door
    house(z, 1130, 1900, 220, { name: "Ada Pellow's door", wallH: 120, roofH: 76, windows: 1, roof: '#4b3f2c', seed: 1130 + 1900 });
    prop(z, 'signpost', 1005, 1930, { solid: true, radius: 9, text: "COOPER'S ROW" });
    // square furniture
    prop(z, 'well', 1500, 1180, { solid: true, radius: 40, name: 'The square well' });
    prop(z, 'stall', 1320, 1080, { solid: true, radius: 42, cloth: '#6b3a2a', name: "Bettany's stall" });
    prop(z, 'stall', 1640, 1010, { solid: true, radius: 42, cloth: '#3a5a4a', name: 'A market stall' });
    prop(z, 'stall', 1660, 1240, { solid: true, radius: 42, cloth: '#5a4a6a', name: 'A market stall' });
    prop(z, 'crate_stack', 1180, 980, { solid: true, radius: 26 });
    prop(z, 'barrel', 1090, 1090, { solid: true, radius: 13 });
    prop(z, 'barrel', 2380, 760, { solid: true, radius: 13 });
    prop(z, 'cart', 1410, 1380, { solid: true, radius: 55 });
    prop(z, 'bench', 1600, 1100, { solid: false });
    prop(z, 'bench', 1380, 1140, { solid: false });
    prop(z, 'bench', 1440, 1490, { solid: false });
    prop(z, 'notice', 1660, 1180, { solid: true, radius: 10, name: 'The town notices' });
    prop(z, 'signpost', 1560, 1750, { solid: true, radius: 9, text: 'OAKHAVEN' });
    prop(z, 'flowerbed', 1520, 1450, {});
    prop(z, 'flowerbed', 1300, 1250, {});
    prop(z, 'flowerbed', 1760, 1300, {});
    prop(z, 'brazier', 1510, 980, { solid: true, radius: 12, name: 'A brazier' });
    // the three skeps of Telling the Bees, and the mill's sacking of fleece
    for (const s of C.SKEPS) {
      prop(z, 'skep', s.pos[0], s.pos[1], { solid: true, radius: 12, name: s.name });
      z.interact.push({ kind: 'skep', x: s.pos[0], y: s.pos[1], r: 66, data: s });
    }
    prop(z, 'crate', C.FLEECE.pos[0], C.FLEECE.pos[1], { solid: true, radius: 18, name: C.FLEECE.name, seed: 902 });
    z.interact.push({ kind: 'fleece', x: C.FLEECE.pos[0], y: C.FLEECE.pos[1], r: 66, data: C.FLEECE });
    // lamps
    for (const [x, y] of [[1500, 1150], [1190, 1540], [1465, 300], [1690, 1080], [1290, 1080], [1860, 1440], [2350, 780], [1080, 920], [1600, 1620]]) {
      prop(z, 'lamp', x, y - 4, { solid: true, radius: 8 });
    }
    // mooring mast and the Drift-Kestrel
    const mast = P.mast();
    add(z, 'mast', mast, 2380, 820, { name: 'The mooring mast' });
    addCollider(z, 2380, 800, 60, 40, 'mast');
    const ship = P.ship();
    add(z, 'ship', ship, 2380, 610, { name: 'The Drift-Kestrel' });
    prop(z, 'crate_stack', 2410, 780, { solid: true, radius: 30, name: "The Kestrel's crates" });
    addLight(z, 2380, 820, 340, '#ffc06a', .85, .1);
    // the Flume runs overhead to the north; its channel is painted into the streets
    // trees
    const treeSpots = [[400, 500, 'oak', 1.1], [700, 420, 'oak', .9], [1080, 480, 'oak', 1], [1980, 500, 'willow', .9], [2250, 420, 'oak', 1.1], [2620, 520, 'oak', .95], [280, 1200, 'oak', 1.2], [300, 1800, 'willow', 1], [2700, 1700, 'oak', 1.1], [2500, 1900, 'oak', .9], [1900, 1980, 'willow', 1], [800, 1980, 'oak', 1], [1300, 1950, 'oak', .8], [2250, 1580, 'willow', .85], [600, 800, 'oak', .9], [2760, 1100, 'oak', .9]];
    for (const [x, y, t, s] of treeSpots) tree(z, x, y, t, s, x * 7 + y);
    // strays and clutter
    for (let i = 0; i < 26; i++) {
      const x = 260 + r() * (z.w - 520), y = 420 + r() * (z.h - 520);
      if (Math.hypot(x - 1500, y - 1200) < 420) continue;
      if (r() > .55) prop(z, 'barrel', x, y, { solid: true, radius: 12 }); else prop(z, 'crate', x, y, { solid: true, radius: 13 });
    }
    for (let i = 0; i < 12; i++) prop(z, 'fence', 240 + i * 210, 2080, {});
    // birds and cats (ambient actors are made by the game)
    z.birds = [{ x: 700, y: 500, n: 6 }, { x: 2100, y: 600, n: 4 }, { x: 1400, y: 1700, n: 5 }];
    // gates & points
    z.interact.push({ kind: 'gate', x: 1500, y: 280, r: 90, data: C.GATES[0] });
    z.interact.push({ kind: 'bench', x: 740, y: 1300, r: 60, data: C.BENCH });
    z.interact.push({ kind: 'crates', x: 2410, y: 792, r: 70, data: C.CRATES });
    z.interact.push({ kind: 'lamp', x: 1500, y: 1140, r: 64 });
    z.interact.push({ kind: 'lamp', x: 1190, y: 1540, r: 64 });
    z.interact.push({ kind: 'notice', x: 1660, y: 1180, r: 60 });
    z.interact.push({ kind: 'sign', x: 1560, y: 1750, r: 52, data: C.SIGNS[0] });
    return z;
  }

  // ---------------------------------------------------------------- reach
  function buildReach() {
    const z = { key: 'reach', def: C.ZONES.reach, w: 3800, h: 2900, objects: [], colliders: [], lights: [], smoke: [], water: [], interact: [], npcs: [], decals: [], birds: [] };
    const r = P.rng(977);
    z.ground = P.paintGround({
      w: z.w, h: z.h, scale: .5, seed: 71, biome: 'meadow', scatter: 16000,
      roads: [
        { pts: [[1900, 2900], [1900, 2600], [1880, 2100], [1900, 1600], [1900, 1200], [1900, 700], [1900, 160]], width: 86, kind: 'dirt' },
        { pts: [[1900, 1400], [2320, 1220], [2620, 1080]], width: 60, kind: 'dirt' },
        { pts: [[1860, 1780], [1400, 1860], [1000, 1950], [640, 2020]], width: 66, kind: 'dirt' },
        { pts: [[1930, 2280], [2600, 2320], [3200, 2360], [3560, 2380]], width: 58, kind: 'dirt' },
        { pts: [[900, 1120], [940, 980], [900, 890]], width: 44, kind: 'dirt' },
      ],
      plazas: [{ x: 900, y: 900, rx: 200, ry: 150, kind: 'grass_dry' }, { x: 640, y: 2000, rx: 260, ry: 170, kind: 'stone' }],
      water: [{ x: 2480, y: 2110, rx: 210, ry: 120 }, { x: 3230, y: 780, rx: 160, ry: 90 }],
    });
    // hedge wall along the south (the town side), gate opening
    for (let x = 40; x < z.w; x += 420) {
      if (x > 1690 && x < 2130) continue;
      prop(z, 'hedge_segment', x + 210, 2860, { w: 440, h: 300, solid: true, radius: 40 });
      addCollider(z, x + 210, 2790, 440, 150, 'hedge');
    }
    const gate = P.gatehouse();
    add(z, 'gatehouse', gate, 1900, 2830, { name: 'The Hedge gate' });
    addCollider(z, 1900, 2790, 420, 80, 'gatehouse');
    // Kaelen's hut
    house(z, 2620, 1080, 240, { name: "Kaelen's hut", wallH: 140, roofH: 100, style: 'timber', roof: '#4e412c', windows: 1, sign: null, smoke: true });
    prop(z, 'crate', 2480, 1120, { solid: true, radius: 14 });
    prop(z, 'barrel', 2740, 1110, { solid: true, radius: 12 });
    prop(z, 'brazier', 2470, 1190, { solid: true, radius: 12 });
    add(z, 'hut', { canvas: P.prop('tent').canvas, ax: 130, ay: 194 }, 2820, 1010, { name: 'The charcoal mound' });
    addLight(z, 2620, 1080, 260, '#ffb060', .8, .12);
    // the quarry: terraces, headframe, adit
    const hf = P.headframe();
    add(z, 'headframe', hf, 640, 2050, { name: 'The headframe' });
    addCollider(z, 640, 2020, 200, 60, 'headframe');
    addLight(z, 740, 2100, 360, '#79d58a', .9, .16);
    prop(z, 'crate_stack', 480, 1920, { solid: true, radius: 30 });
    prop(z, 'cart', 820, 1920, { solid: true, radius: 50 });
    prop(z, 'barrel', 900, 2040, { solid: true, radius: 12 });
    prop(z, 'barrel', 920, 2080, { solid: true, radius: 12 });
    // adit mouth
    const adit = P.prop('hedge_segment', { w: 220, h: 170 });
    add(z, 'adit', adit, 520, 2120, { name: 'The adit' });
    addCollider(z, 520, 2100, 180, 60, 'adit');
    // Grey Wethers
    for (const st of C.STONES.list) { const s = standingStone(z, st.pos[0], st.pos[1], st.note, st.n); s.stone = st; z.interact.push({ kind: 'stone', x: st.pos[0], y: st.pos[1], r: 62, data: st, obj: s }); }
    addLight(z, 900, 900, 320, '#c0a6ff', .35, .05);
    prop(z, 'brazier', 780, 940, { solid: true, radius: 12 });
    // pond reeds and the raft-hands' camp
    prop(z, 'tent', 1820, 2010, { solid: true, radius: 40, name: "The raft-hands' camp" });
    prop(z, 'brazier', 1980, 2000, { solid: true, radius: 12 });
    addLight(z, 1980, 2000, 300, '#ff9a4a', .9, .16);
    // survey camp
    prop(z, 'tent', 1240, 980, { solid: true, radius: 36, name: 'An Office survey camp' });
    prop(z, 'crate_stack', 1340, 1020, { solid: true, radius: 28 });
    // Tomas's timber wagon and the chalked iron-bough
    prop(z, 'cart', C.WAGON.pos[0], C.WAGON.pos[1], { solid: true, radius: 52, name: C.WAGON.name });
    z.interact.push({ kind: 'wagon', x: C.WAGON.pos[0], y: C.WAGON.pos[1], r: 84, data: C.WAGON });
    // the old hound-bed, north of the Flume crossing; Old Tam sends you here
    z.interact.push({ kind: 'houndbed', x: 2380, y: 1720, r: 70 });
    prop(z, 'houndbed', 2380, 1720, { name: 'The old hound-bed', seed: 918 });
    tree(z, C.BOUGH.pos[0], C.BOUGH.pos[1], 'oak', 1.18, 3050);
    z.interact.push({ kind: 'bough', x: C.BOUGH.pos[0], y: C.BOUGH.pos[1], r: 82, data: C.BOUGH });
    prop(z, 'scree', C.SCREE.pos[0], C.SCREE.pos[1], { name: C.SCREE.name, seed: 417 });
    z.interact.push({ kind: 'scree', x: C.SCREE.pos[0], y: C.SCREE.pos[1], r: 60, data: C.SCREE });
    // the marble arch to Whisper-Grove
    const arch = (() => {
      const c = P.mk(420, 360), g = c.getContext('2d');
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(210, 344, 150, 18, 0, 0, 6.3); g.fill();
      for (const ax of [90, 330]) {
        g.fillStyle = '#a99bb0'; g.fillRect(ax - 34, 90, 68, 240);
        g.fillStyle = '#8e829a'; g.fillRect(ax - 28, 90, 10, 240);
        g.fillStyle = '#b7a9bd'; g.fillRect(ax - 46, 74, 92, 22);
        g.strokeStyle = 'rgba(70,60,78,.35)'; g.lineWidth = 1.2; for (let y = 110; y < 320; y += 26) { g.beginPath(); g.moveTo(ax - 30, y); g.lineTo(ax + 30, y); g.stroke(); }
        g.strokeStyle = 'rgba(140,230,210,.2)'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax - 10, 90); g.lineTo(ax - 2, 300); g.stroke();
      }
      g.strokeStyle = '#a99bb0'; g.lineWidth = 26; g.beginPath(); g.arc(210, 90, 124, Math.PI, TAU); g.stroke();
      g.strokeStyle = '#c2b4c6'; g.lineWidth = 3; g.beginPath(); g.arc(210, 90, 124, Math.PI, TAU); g.stroke();
      g.strokeStyle = 'rgba(142,230,210,.14)'; g.lineWidth = 1.4; g.beginPath(); g.arc(210, 90, 96, Math.PI, TAU); g.stroke();
      return { canvas: c, ax: 210, ay: 348, light: [210, 120, 300, '#9fe8da'] };
    })();
    add(z, 'arch', arch, 3580, 2380, { name: 'The marble arch' });
    addLight(z, 3580, 2300, 280, '#9fe8da', .7, .08);
    addCollider(z, 3580, 2320, 300, 60, 'arch');
    z.interact.push({ kind: 'gate', x: 3540, y: 2360, r: 70, data: C.GATES[4] });
    z.interact.push({ kind: 'gate', x: 1900, y: 2780, r: 80, data: C.GATES[1] });
    z.interact.push({ kind: 'gate', x: 560, y: 2110, r: 80, data: C.GATES[2] });
    prop(z, 'signpost', 760, 1980, { solid: true, radius: 9, text: 'ROOT-VAULT LIFT' });
    z.interact.push({ kind: 'gate', x: 760, y: 2030, r: 80, data: C.GATES[8] });
    z.interact.push({ kind: 'gate', x: 1900, y: 380, r: 90, data: C.GATES[6] });
    z.interact.push({ kind: 'lamp', x: 1900, y: 2620, r: 64 });
    z.interact.push({ kind: 'lamp', x: 2610, y: 1120, r: 64 });
    z.interact.push({ kind: 'lamp', x: 640, y: 2010, r: 64 });
    z.interact.push({ kind: 'sign', x: 1860, y: 2480, r: 52, data: C.SIGNS[1] });
    // deep grove gap
    const gap = P.prop('hedge_segment', { w: 300, h: 330 });
    add(z, 'gap', gap, 1900, 320, { name: 'The gap in Greenroot' });
    addCollider(z, 1750, 230, 320, 110, 'hedge');
    addCollider(z, 2050, 230, 320, 110, 'hedge');
    // lamps
    for (const [x, y] of [[1900, 2620], [2610, 1120], [640, 2010], [1180, 1640], [2420, 2240], [1500, 2060]]) prop(z, 'lamp', x, y - 4, { solid: true, radius: 8 });
    // the Flume: grown ribs carrying the green channel overhead, painted into a landmark strip
    const flume = (() => {
      const c = P.mk(1900, 520), g = c.getContext('2d');
      for (let i = 0; i < 7; i++) {
        const x = 140 + i * 270;
        g.strokeStyle = '#3f4a2c'; g.lineWidth = 26; g.beginPath(); g.moveTo(x - 120, 470); g.quadraticCurveTo(x - 100, 120, x, 60); g.quadraticCurveTo(x + 100, 120, x + 120, 470); g.stroke();
        g.strokeStyle = '#5a6a38'; g.lineWidth = 8; g.beginPath(); g.moveTo(x - 116, 460); g.quadraticCurveTo(x - 96, 130, x, 66); g.stroke();
        g.fillStyle = 'rgba(120,220,150,.55)'; g.beginPath(); g.arc(x, 58, 6, 0, 6.3); g.fill();
      }
      g.strokeStyle = '#4a5a34'; g.lineWidth = 30; g.beginPath(); g.moveTo(0, 120); g.quadraticCurveTo(950, 80, 1900, 120); g.stroke();
      g.strokeStyle = 'rgba(120,230,160,.28)'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 114); g.quadraticCurveTo(950, 74, 1900, 114); g.stroke();
      return { canvas: c, ax: 950, ay: 500, light: [950, 120, 900, '#79d58a'] };
    })();
    add(z, 'flume', flume, 2560, 1900, { name: 'The Chlorophyll Flume' });
    prop(z, 'signpost', 2440, 1980, { solid: true, radius: 9, text: 'THE FLUME CROSSING' });
    // many trees, in belts
    const treeSpots = [
      [300, 600, 'oak', 1.2], [520, 480, 'oak', 1], [760, 640, 'oak', .9], [1100, 520, 'oak', 1.1], [1420, 440, 'pine', 1],
      [1720, 520, 'oak', 1], [2140, 420, 'pine', .9], [2380, 560, 'oak', 1.1], [2660, 400, 'oak', 1], [2980, 520, 'pine', 1.1],
      [3260, 640, 'oak', .9], [3520, 900, 'willow', .9], [3440, 1260, 'oak', 1.1], [3300, 1640, 'pine', 1],
      [3500, 2000, 'willow', .9], [3260, 2220, 'oak', 1], [2100, 1400, 'oak', .9], [2380, 1560, 'willow', .9],
      [2700, 1420, 'oak', 1], [2960, 1740, 'oak', .9], [1500, 1440, 'oak', .9], [1200, 1300, 'oak', 1.1],
      [900, 1300, 'pine', .9], [700, 1500, 'oak', 1], [360, 1800, 'oak', 1.2], [300, 2350, 'willow', 1],
      [900, 2450, 'oak', 1], [1400, 2500, 'oak', .9], [2500, 2500, 'oak', 1], [3000, 2600, 'willow', .9],
      [3300, 1900, 'oak', .9], [2280, 700, 'oak', .9], [2840, 760, 'oak', .9], [3120, 1000, 'oak', 1.1],
    ];
    for (const [x, y, t, s] of treeSpots) tree(z, x, y, t, s, x * 3 + y);
    // reeds at the pond
    for (let i = 0; i < 10; i++) prop(z, 'flowerbed', 2320 + r() * 300, 2050 + r() * 130, {});
    // bones at the hound bed
    prop(z, 'bone_pile', 1770, 2200, {});
    prop(z, 'bone_pile', 980, 1280, {});
    // ravens / birds
    z.birds = [{ x: 900, y: 800, n: 5 }, { x: 2600, y: 1200, n: 4 }, { x: 1800, y: 2300, n: 6 }];
    // pickups are added by the game
    return z;
  }

  // ---------------------------------------------------------------- depot
  function buildDepot() {
    const z = { key: 'depot', def: C.ZONES.depot, w: 1600, h: 1200, objects: [], colliders: [], lights: [], smoke: [], water: [], interact: [], npcs: [], decals: [], birds: [] };
    const r = P.rng(313);
    z.ground = P.paintGround({ w: z.w, h: z.h, scale: .7, seed: 5, biome: 'depot', scatter: 6000, roads: [], plazas: [{ x: 800, y: 600, rx: 700, ry: 500, kind: 'stone_cold' }], water: [] });
    // walls: brick, all around
    const wall = (x, y, w, h) => {
      const c = P.mk(w, h), g = c.getContext('2d');
      g.fillStyle = '#3a3430'; g.fillRect(0, 0, w, h);
      g.globalAlpha = .5; g.fillStyle = g.createPattern(P.tex('brick'), 'repeat'); g.fillRect(0, 0, w, h); g.globalAlpha = 1;
      g.fillStyle = 'rgba(10,10,8,.35)'; g.fillRect(0, h - 26, w, 26);
      g.strokeStyle = 'rgba(120,200,170,.18)'; g.lineWidth = 2;
      for (let i = 0; i < 5; i++) { const x0 = r() * w; g.beginPath(); g.moveTo(x0, h); g.quadraticCurveTo(x0 + 20, h * .5, x0 + (r() - .5) * 60, 0); g.stroke(); }
      const o = { canvas: c, ax: w / 2, ay: h };
      add(z, 'wall', o, x, y, { name: 'a wall' });
      addCollider(z, x, y - h / 2, w, h, 'wall');
    };
    wall(800, 120, 1500, 120);
    wall(800, 1100, 1500, 120);
    wall(120, 1100, 120, 1000);
    wall(1480, 1100, 120, 1000);
    // pipes, beams and the pump
    const pipe = (x, y, len, vertical) => {
      const c = P.mk(vertical ? 48 : len, vertical ? len : 48), g = c.getContext('2d');
      g.fillStyle = '#4a4a44'; g.fillRect(vertical ? 16 : 0, vertical ? 0 : 16, vertical ? 16 : len, vertical ? len : 16);
      g.fillStyle = 'rgba(180,180,160,.18)'; g.fillRect(vertical ? 16 : 0, vertical ? 0 : 16, vertical ? 4 : len, vertical ? len : 4);
      for (let i = 0; i < len; i += 72) { g.fillStyle = '#6a6458'; g.fillRect(vertical ? 10 : i, vertical ? i : 10, vertical ? 28 : 12, vertical ? 12 : 28); }
      const o = { canvas: c, ax: vertical ? 24 : len / 2, ay: vertical ? len : 24 };
      add(z, 'pipe', o, x, y, {});
    };
    pipe(300, 300, 800, false); pipe(300, 700, 700, false); pipe(1250, 420, 700, true); pipe(950, 300, 400, true);
    // crates and stores
    for (let i = 0; i < 9; i++) prop(z, 'crate', 400 + r() * 700, 400 + r() * 520, { solid: true, radius: 14 });
    prop(z, 'crate_stack', 1120, 820, { solid: true, radius: 32 });
    prop(z, 'barrel', 380, 900, { solid: true, radius: 13 });
    prop(z, 'barrel', 430, 900, { solid: true, radius: 13 });
    // the coil on the engineers' bench
    const coil = (() => {
      const c = P.mk(160, 130), g = c.getContext('2d');
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(80, 120, 52, 10, 0, 0, 6.3); g.fill();
      g.fillStyle = '#4a3424'; g.fillRect(24, 68, 112, 44); g.fillStyle = '#5a4029'; g.fillRect(20, 62, 120, 10);
      g.strokeStyle = '#b8873a'; g.lineWidth = 6; g.beginPath(); g.arc(80, 46, 22, .3, 5.9); g.stroke();
      g.strokeStyle = '#6fd8c0'; g.lineWidth = 3; g.beginPath(); g.arc(80, 46, 18, 1.2, 4.6); g.stroke();
      g.fillStyle = 'rgba(142,230,210,.5)'; g.beginPath(); g.arc(80, 46, 9, 0, 6.3); g.fill();
      g.fillStyle = '#d9a441'; g.fillRect(70, 20, 20, 5);
      return { canvas: c, ax: 80, ay: 118, light: [80, 46, 190, '#8ee6d2'] };
    })();
    add(z, 'coil', coil, 980, 470, { name: 'The reverse-phase coil' });
    addLight(z, 980, 420, 280, '#8ee6d2', 1, .2);
    z.interact.push({ kind: 'coil', x: 980, y: 480, r: 70 });
    // green veins in the rock
    for (let i = 0; i < 8; i++) addLight(z, 200 + r() * 1200, 200 + r() * 800, 110, '#4fd8a0', .32, .2);
    // the stair lamp
    prop(z, 'lamp', 240, 1020, { solid: true, radius: 8 });
    addLight(z, 240, 1000, 300, '#ffb060', .9, .12);
    z.interact.push({ kind: 'lamp', x: 240, y: 1020, r: 64 });
    z.interact.push({ kind: 'gate', x: 240, y: 960, r: 80, data: C.GATES[3] });
    // the pump-hall plant
    const pump = (() => {
      const c = P.mk(280, 220), g = c.getContext('2d');
      g.fillStyle = '#3a3a34'; g.fillRect(50, 120, 180, 80);
      g.fillStyle = '#5a5a50'; g.fillRect(40, 110, 200, 16);
      g.strokeStyle = '#8a8a78'; g.lineWidth = 5; g.beginPath(); g.arc(140, 80, 52, 0, 6.3); g.stroke();
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.3; g.beginPath(); g.moveTo(140, 80); g.lineTo(140 + Math.cos(a) * 48, 80 + Math.sin(a) * 48); g.stroke(); }
      g.fillStyle = 'rgba(120,220,170,.2)'; g.beginPath(); g.ellipse(140, 80, 60, 60, 0, 0, 6.3); g.fill();
      return { canvas: c, ax: 140, ay: 200 };
    })();
    add(z, 'pump', pump, 1230, 620, { name: 'The pump engine' });
    addLight(z, 1230, 600, 260, '#4fd8a0', .5, .2);
    return z;
  }

  // ---------------------------------------------------------------- grove
  function buildGrove() {
    const z = { key: 'grove', def: C.ZONES.grove, w: 3200, h: 2600, objects: [], colliders: [], lights: [], smoke: [], water: [], interact: [], npcs: [], decals: [], birds: [] };
    const r = P.rng(1212);
    const water = [
      { x: 900, y: 1900, rx: 420, ry: 250 }, { x: 2300, y: 1760, rx: 430, ry: 280 },
      { x: 1600, y: 1040, rx: 520, ry: 220 }, { x: 640, y: 1180, rx: 260, ry: 150 },
    ];
    z.water = water;
    z.ground = P.paintGround({
      w: z.w, h: z.h, scale: .5, seed: 90, biome: 'grove', scatter: 15000,
      roads: [
        { pts: [[120, 2320], [700, 2150], [1200, 1900], [1600, 1580]], width: 110, kind: 'marble' },
        { pts: [[1600, 1580], [1900, 1200], [1960, 800]], width: 90, kind: 'marble' },
        { pts: [[1600, 1580], [2100, 1750], [2600, 1800], [2900, 2000]], width: 74, kind: 'marble' },
        { pts: [[1600, 1580], [1000, 1450], [600, 1400]], width: 66, kind: 'marble' },
      ],
      plazas: [{ x: 1600, y: 1580, rx: 460, ry: 300, kind: 'marble' }, { x: 1960, y: 900, rx: 250, ry: 170, kind: 'marble' }],
      water,
    });
    // the Dawning Spire, huge and pale, behind the court
    const spire = P.spire();
    add(z, 'spire', spire, 1980, 760, { name: 'The Dawning Spire' });
    addLight(z, 1980, 900, 900, '#cfc0d8', .35, .03);
    // entry arch
    const archD = (() => {
      const c = P.mk(400, 340), g = c.getContext('2d');
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(200, 326, 140, 18, 0, 0, 6.3); g.fill();
      for (const ax of [86, 314]) {
        g.fillStyle = '#a99bb0'; g.fillRect(ax - 30, 90, 60, 220);
        g.fillStyle = '#8e829a'; g.fillRect(ax - 24, 90, 10, 220);
        g.fillStyle = '#b7a9bd'; g.fillRect(ax - 40, 76, 80, 20);
      }
      g.strokeStyle = '#a99bb0'; g.lineWidth = 24; g.beginPath(); g.arc(200, 90, 114, Math.PI, TAU); g.stroke();
      g.strokeStyle = 'rgba(142,230,210,.18)'; g.lineWidth = 2; g.beginPath(); g.arc(200, 90, 92, Math.PI, TAU); g.stroke();
      return { canvas: c, ax: 200, ay: 330, light: [200, 120, 280, '#9fe8da'] };
    })();
    add(z, 'arch', archD, 220, 2340, { name: 'The marble arch' });
    addLight(z, 220, 2260, 260, '#9fe8da', .7, .07);
    // the Sunken Court fountain
    prop(z, 'fountain', 1600, 1640, { solid: true, radius: 140, name: 'The fountain of the Sunken Court' });
    addLight(z, 1600, 1580, 420, '#9fe8da', .9, .06);
    // colonnades and statues
    for (let i = 0; i < 8; i++) {
      prop(z, 'column', 1160 + i * 128, 1350, { solid: true, radius: 22, broken: i % 3 === 0 });
      prop(z, 'column', 1180 + i * 128, 1810, { solid: true, radius: 22, broken: i % 4 === 1 });
    }
    const statues = [[1300, 1470], [1820, 1440], [2110, 1600], [1050, 1690], [2260, 1420], [1480, 1870]];
    for (const [x, y] of statues) prop(z, 'statue', x, y, { solid: true, radius: 24, marble: true });
    for (let i = 0; i < 7; i++) prop(z, 'column', 1750 + r() * 900, 1050 + r() * 700, { solid: true, radius: 20, broken: true });
    // drowned houses / walls
    for (let i = 0; i < 10; i++) {
      const x = 300 + r() * 2600, y = 500 + r() * 1700;
      if (Math.hypot(x - 1600, y - 1580) < 400) continue;
      const d = P.building({ w: 200 + r() * 100, wallH: 100 + r() * 80, roofH: 60 + r() * 40, style: 'lime', roof: '#5a5560', seed: x + y, windows: 1, door: false });
      add(z, 'ruin', d, x, y, { name: 'a drowned house' });
      addCollider(z, x, y - 50, 180, 90, 'ruin');
    }
    // reeds and cypress
    const trees = [[420, 900, 'willow', 1.1], [620, 700, 'willow', .9], [980, 560, 'willow', 1.2], [1460, 500, 'willow', 1], [2520, 600, 'willow', 1.1], [2860, 900, 'willow', .9], [2980, 1500, 'willow', 1.1], [2760, 2200, 'willow', .9], [1900, 2300, 'willow', 1], [1000, 2360, 'willow', .9], [520, 1640, 'willow', 1], [3200 - 260, 1900, 'willow', .9], [2300, 2400, 'willow', 1.1]];
    for (const [x, y, t, s] of trees) tree(z, x, y, t, s, x + y);
    // petals drift; light spots
    for (let i = 0; i < 8; i++) addLight(z, 400 + r() * 2400, 500 + r() * 1800, 180, '#c0a6ff', .2, .05);
    // lamps
    for (const [x, y] of [[400, 2220], [1600, 1620], [1960, 940], [900, 1380], [2620, 1820]]) prop(z, 'lamp', x, y - 4, { solid: true, radius: 8 });
    z.interact.push({ kind: 'gate', x: 220, y: 2300, r: 80, data: C.GATES[5] });
    add(z, 'gatehouse', P.gatehouse(), 2920, 2080, { name: 'The south landing' });
    z.interact.push({ kind: 'gate', x: 2920, y: 2100, r: 80, data: C.GATES[10] });
    z.interact.push({ kind: 'lamp', x: 400, y: 2220, r: 64 });
    z.interact.push({ kind: 'lamp', x: 1600, y: 1640, r: 90 });
    z.interact.push({ kind: 'sign', x: 360, y: 2180, r: 52, data: C.SIGNS[2] });
    // the Aegis in its alcove, the Malting press, and the stair to the catacombs
    prop(z, 'statue', C.AEGIS.pos[0], C.AEGIS.pos[1], { solid: true, radius: 26, marble: true, name: C.AEGIS.name });
    z.interact.push({ kind: 'aegis', x: C.AEGIS.pos[0], y: C.AEGIS.pos[1], r: 92, data: C.AEGIS });
    prop(z, 'crate_stack', C.PRESS.pos[0], C.PRESS.pos[1], { solid: true, radius: 32, name: C.PRESS.name });
    z.interact.push({ kind: 'press', x: C.PRESS.pos[0], y: C.PRESS.pos[1], r: 82, data: C.PRESS });
    prop(z, 'gravestone', C.WEAVER.pos[0], C.WEAVER.pos[1], { solid: true, radius: 18, name: C.WEAVER.name });
    z.interact.push({ kind: 'weaver', x: C.WEAVER.pos[0], y: C.WEAVER.pos[1], r: 84, data: C.WEAVER });
    z.birds = [{ x: 1600, y: 1300, n: 3 }, { x: 2200, y: 900, n: 4 }];
    return z;
  }

  // ---------------------------------------------------------------- deep grove
  function buildDeep() {
    const z = { key: 'deepgrove', def: C.ZONES.deepgrove, w: 2400, h: 2200, objects: [], colliders: [], lights: [], smoke: [], water: [], interact: [], npcs: [], decals: [], birds: [] };
    const r = P.rng(606);
    z.ground = P.paintGround({
      w: z.w, h: z.h, scale: .6, seed: 33, biome: 'deep', scatter: 12000,
      roads: [{ pts: [[1200, 2200], [1200, 1900], [1150, 1300], [1100, 800], [1100, 560]], width: 80, kind: 'dirt' }],
      plazas: [{ x: 1100, y: 900, rx: 260, ry: 200, kind: 'grass_dark' }, { x: 1100, y: 560, rx: 200, ry: 130, kind: 'stone_cold' }],
      water: [
        { x: 500, y: 1500, rx: 120, ry: 70 }, { x: 1800, y: 1200, rx: 90, ry: 60 },
        { x: 1700, y: 1700, rx: 140, ry: 70 },
      ],
    });
    z.water = [{ x: 500, y: 1500, rx: 120, ry: 70 }, { x: 1800, y: 1200, rx: 90, ry: 60 }, { x: 1700, y: 1700, rx: 140, ry: 70 }];
    // ring of old oaks
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * TAU, rad = 600 + Math.sin(i * 2) * 60;
      tree(z, 1100 + Math.cos(a) * rad, 1050 + Math.sin(a) * rad * .8, i % 4 ? 'oak' : 'pine', 1.15 + (i % 3) * .12, i * 37, { leaf: '#2a3828', hi: '#44543a', dark: '#16201a', bark: '#2f2a24' });
    }
    // the Stool: a ring of ancient trunks around a hollow
    const stool = (() => {
      const c = P.mk(520, 420), g = c.getContext('2d');
      g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(260, 400, 220, 30, 0, 0, 6.3); g.fill();
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * TAU, x = 260 + Math.cos(a) * 150, y = 300 + Math.sin(a) * 80;
        g.fillStyle = '#2f2a24'; g.fillRect(x - 16, y - 120, 32, 120);
        g.strokeStyle = 'rgba(150,130,90,.16)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 8, y - 110); g.lineTo(x - 10, y - 10); g.stroke();
        g.fillStyle = 'rgba(90,70,50,.35)'; for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(x + (j % 2 ? 12 : -12), y - 100 + j * 22, 8, 4, 0, 0, 6.3); g.fill(); }
      }
      g.fillStyle = '#0f1410'; g.beginPath(); g.ellipse(260, 330, 90, 44, 0, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(120,220,170,.18)'; g.lineWidth = 2; g.beginPath(); g.arc(260, 320, 60, 0, 6.3); g.stroke();
      return { canvas: c, ax: 260, ay: 404 };
    })();
    add(z, 'stool', stool, 1100, 1000, { name: 'The Stool' });
    addCircle(z, 1100, 950, 140, 'stool');
    prop(z, 'mushroom_ring', 1100, 1080, {});
    // Greenroot's Deep Grove is optional country: the Stool, and what is under it.
    // There is no Rite and no Part Four here.
    prop(z, 'lamp', 1160, 1900, { solid: true, radius: 8 });
    prop(z, 'lamp', 1100, 1000, { solid: true, radius: 8 });
    addLight(z, 1160, 1860, 340, '#ffb060', .8, .1);
    addLight(z, 1100, 960, 300, '#9fe8da', .45, .06);
    z.interact.push({ kind: 'lamp', x: 1160, y: 1900, r: 64 });
    z.interact.push({ kind: 'lamp', x: 1100, y: 1000, r: 64 });
    z.interact.push({ kind: 'gate', x: 1180, y: 2060, r: 80, data: C.GATES[7] });
    // bones and old camps
    prop(z, 'bone_pile', 1420, 1320, {});
    prop(z, 'bone_pile', 760, 1500, {});
    for (let i = 0; i < 6; i++) prop(z, 'mushroom_ring', 300 + r() * 1800, 300 + r() * 1600, {});
    z.interact.push({ kind: 'shade', x: 1400, y: 1600, r: 60 });
    return z;
  }

  // ---------------------------------------------------------------- root-vault
  function buildRootvault() {
    const z = { key: 'rootvault', def: C.ZONES.rootvault, w: 1800, h: 1600, objects: [], colliders: [], lights: [], smoke: [], water: [], interact: [], npcs: [], decals: [], birds: [] };
    z.ground = P.paintGround({
      w: z.w, h: z.h, scale: .7, seed: 405, biome: 'vault', scatter: 7600,
      roads: [{ pts: [[900, 1500], [900, 1000], [900, 520]], width: 160, kind: 'dirt' }],
      plazas: [{ x: 900, y: 800, rx: 760, ry: 620, kind: 'cobble_warm' }], water: [],
    });
    stoneBox(z, 900, 60, 1680, 120, { tex: 'stone', base: '#2b231b' });
    stoneBox(z, 900, 1540, 1680, 120, { tex: 'stone', base: '#2b231b' });
    stoneBox(z, 70, 800, 120, 1460, { tex: 'stone', base: '#2b231b' });
    stoneBox(z, 1730, 800, 120, 1460, { tex: 'stone', base: '#2b231b' });
    // the casing at the bottom of the shaft, and the roots across the approach
    add(z, 'casing', P.casing(), 900, 330, { name: 'The Casing' });
    addLight(z, 900, 360, 620, '#7ce8c8', 1, .1);
    z.interact.push({ kind: 'bossgate', x: C.BOSS_GATE.pos[0], y: C.BOSS_GATE.pos[1], r: 100, data: C.BOSS_GATE });
    const roots = P.prop('root_barrier', { w: 440, h: 220 });
    z.roots = add(z, 'roots', roots, 900, 620, { name: 'The roots across the way' });
    addCollider(z, 900, 600, 400, 80, 'roots');
    // roots breaking through the vault floor, brass and glass caught in them
    for (const [rx, ry] of [[260, 1120], [1540, 1120], [260, 500], [1540, 500], [560, 1050], [1240, 1050]]) {
      prop(z, 'root_cluster', rx, ry, { solid: true, radius: 28, name: 'Roots through the stone' });
    }
    addLight(z, 900, 760, 360, '#c9a45a', .45, .08);
    // the pump benches, the cage landing, and the shaft lamps
    for (let i = 0; i < 4; i++) {
      prop(z, 'barrel', 360 + i * 42, 930, { solid: true, radius: 13, name: 'a pump' });
      prop(z, 'barrel', 1440 - i * 42, 930, { solid: true, radius: 13, name: 'a pump' });
    }
    prop(z, 'crate_stack', 430, 1040, { solid: true, radius: 28, name: 'The pump stores' });
    prop(z, 'crate_stack', 1370, 1040, { solid: true, radius: 28, name: 'The pump stores' });
    prop(z, 'lamp', 720, 1040, { solid: true, radius: 8 });
    prop(z, 'lamp', 1080, 760, { solid: true, radius: 8 });
    add(z, 'gatehouse', P.gatehouse(), 900, 1370, { name: 'The cage landing' });
    prop(z, 'lamp', 900, 1320, { solid: true, radius: 8 });
    prop(z, 'lamp', 900, 520, { solid: true, radius: 8 });
    prop(z, 'lamp', 1360, 800, { solid: true, radius: 8 });
    prop(z, 'lamp', 440, 800, { solid: true, radius: 8 });
    addLight(z, 900, 1280, 360, '#ffb060', .8, .1);
    addLight(z, 900, 1040, 300, '#ffb060', .72, .12);
    addLight(z, 900, 760, 300, '#ffb060', .62, .1);
    addLight(z, 900, 480, 320, '#9fe8da', .65, .06);
    z.interact.push({ kind: 'lamp', x: 900, y: 1320, r: 64 });
    z.interact.push({ kind: 'lamp', x: 900, y: 520, r: 64 });
    z.interact.push({ kind: 'gate', x: 900, y: 1460, r: 80, data: C.GATES[9] });
    z.birds = [];
    return z;
  }

  // ---------------------------------------------------------------- deep woods
  function buildDeepwoods() {
    const z = { key: 'deepwoods', def: C.ZONES.deepwoods, w: 2600, h: 2200, objects: [], colliders: [], lights: [], smoke: [], water: [], interact: [], npcs: [], decals: [], birds: [] };
    const r = P.rng(852);
    const water = [{ x: 2020, y: 1680, rx: 150, ry: 80 }, { x: 620, y: 980, rx: 120, ry: 65 }];
    z.ground = P.paintGround({
      w: z.w, h: z.h, scale: .6, seed: 52, biome: 'silver', scatter: 4500,
      roads: [{ pts: [[1300, 2200], [1300, 1950], [1300, 1550], [1300, 800], [1300, 340]], width: 100, kind: 'dirt' }],
      plazas: [{ x: 1300, y: 1750, rx: 360, ry: 260, kind: 'grass_dark' }, { x: 1300, y: 430, rx: 300, ry: 180, kind: 'cobble' }],
      water,
    });
    z.water = water;
    // the Kestrel on her side in the willows, west of the walking line
    add(z, 'ship', P.ship(), 560, 1540, { name: 'The Drift-Kestrel' });
    addCollider(z, 560, 1450, 560, 100, 'ship');
    addLight(z, 560, 1560, 380, '#ffc06a', .8, .1);
    prop(z, 'tent', 1050, 1870, { solid: true, radius: 40, name: 'The camp tents' });
    prop(z, 'tent', 1480, 1870, { solid: true, radius: 40, name: 'The camp tents' });
    prop(z, 'brazier', 1180, 1800, { solid: true, radius: 14, name: 'The camp fire' });
    addLight(z, 1180, 1780, 300, '#ff9a4a', .9, .16);
    prop(z, 'crate_stack', 1430, 1740, { solid: true, radius: 30, name: 'What came out of the hold' });
    // number-three lift-tank
    prop(z, 'crate_stack', C.LIFTTANK.pos[0], C.LIFTTANK.pos[1], { solid: true, radius: 34, name: C.LIFTTANK.name });
    z.interact.push({ kind: 'lifttank', x: C.LIFTTANK.pos[0], y: C.LIFTTANK.pos[1], r: 90, data: C.LIFTTANK });
    // weaverling nests, south-west
    prop(z, 'bone_pile', C.SILK.pos[0], C.SILK.pos[1], { name: C.SILK.name });
    z.interact.push({ kind: 'silk', x: C.SILK.pos[0], y: C.SILK.pos[1], r: 80, data: C.SILK });
    // the Office cutter, east
    prop(z, 'crate_stack', C.VALVE.pos[0], C.VALVE.pos[1], { solid: true, radius: 34, name: C.VALVE.name });
    z.interact.push({ kind: 'valve', x: C.VALVE.pos[0], y: C.VALVE.pos[1], r: 86, data: C.VALVE });
    // the Mausoleum path, north; the south landing, back
    add(z, 'gatehouse', P.gatehouse(), 1300, 360, { name: 'The Mausoleum of Chords' });
    z.interact.push({ kind: 'gate', x: 1300, y: 330, r: 80, data: C.GATES[12] });
    add(z, 'gatehouse', P.gatehouse(), 1300, 2100, { name: 'The south landing' });
    z.interact.push({ kind: 'gate', x: 1300, y: 2110, r: 80, data: C.GATES[11] });
    // sexton's yard west of the Mausoleum: nine old stones, and one new
    for (let i = 0; i < 9; i++) prop(z, 'gravestone', 560 + (i % 3) * 90, 700 + Math.floor(i / 3) * 64, { solid: true, radius: 14, name: 'A headstone with a bell on it' });
    // lamps, trees, bones
    for (const [x, y] of [[1260, 1950], [1420, 1840], [1080, 1680], [1900, 1300], [2140, 1000], [1600, 900]]) prop(z, 'lamp', x, y - 4, { solid: true, radius: 8 });
    const silver = { leaf: '#7d9187', hi: '#cfded3', dark: '#3f524b', bark: '#5c5548' };
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * TAU, rad = 930 + Math.sin(i * 2) * 90;
      tree(z, 1300 + Math.cos(a) * rad, 1050 + Math.sin(a) * rad * .8, i % 4 ? 'willow' : 'oak', 1.0 + (i % 3) * .12, i * 31, silver);
    }
    addLight(z, 700, 900, 430, '#c9d8cc', .16, .04);
    addLight(z, 1840, 1080, 360, '#b9d0c8', .14, .05);
    for (let i = 0; i < 8; i++) prop(z, 'mushroom_ring', 300 + r() * 2000, 300 + r() * 1700, {});
    prop(z, 'bone_pile', 1700, 1500, {});
    z.birds = [{ x: 1100, y: 1200, n: 4 }, { x: 1900, y: 700, n: 3 }];
    return z;
  }

  // ---------------------------------------------------------------- mausoleum
  function buildMausoleum() {
    const z = { key: 'mausoleum', def: C.ZONES.mausoleum, w: 1800, h: 1700, objects: [], colliders: [], lights: [], smoke: [], water: [], interact: [], npcs: [], decals: [], birds: [] };
    z.ground = P.paintGround({
      w: z.w, h: z.h, scale: .7, seed: 1109, biome: 'tomb', scatter: 6400,
      roads: [{ pts: [[900, 1600], [900, 1200], [900, 800], [900, 340]], width: 150, kind: 'cobble' }],
      plazas: [{ x: 900, y: 900, rx: 720, ry: 560, kind: 'tomb' }], water: [],
    });
    stoneBox(z, 900, 60, 1680, 120, { tex: 'marble', base: '#5b5062' });
    stoneBox(z, 900, 1640, 1680, 120, { tex: 'marble', base: '#5b5062' });
    stoneBox(z, 70, 850, 120, 1560, { tex: 'marble', base: '#5b5062' });
    stoneBox(z, 1730, 850, 120, 1560, { tex: 'marble', base: '#5b5062' });
    // the four Cantors' tombs
    for (let i = 0; i < 4; i++) {
      const x = 690 + i * 140, y = 900 + (i % 2) * 36;
      prop(z, 'gravestone', x, y, { solid: true, radius: 18, name: "A Cantor's tomb" });
    }
    z.interact.push({ kind: 'tombs', x: C.TOMBS.pos[0], y: C.TOMBS.pos[1], r: 130, data: C.TOMBS });
    // the choir and the ring of lamps
    add(z, 'gatehouse', P.gatehouse(), 900, 300, { name: 'The bronze choir door' });
    addLight(z, 900, 380, 520, '#c0a6ff', .85, .08);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU;
      prop(z, 'hush_lamp', 900 + Math.cos(a) * 160, 380 + Math.sin(a) * 110, { solid: false, name: 'A hush-lamp' });
    }
    addLight(z, 900, 900, 440, '#d8c8ff', .18, .04);
    // columns down the nave
    for (let i = 0; i < 5; i++) {
      prop(z, 'column', 620, 720 + i * 130, { solid: true, radius: 20, broken: i === 2 });
      prop(z, 'column', 1180, 720 + i * 130, { solid: true, radius: 20, broken: i === 3 });
    }
    prop(z, 'statue', 420, 900, { solid: true, radius: 24, marble: true });
    prop(z, 'statue', 1380, 900, { solid: true, radius: 24, marble: true });
    // lamps and the way out
    prop(z, 'lamp', 900, 1436, { solid: true, radius: 8 });
    for (const [x, y] of [[520, 760], [1280, 760], [520, 1180], [1280, 1180]]) prop(z, 'hush_lamp', x, y - 4, { solid: true, radius: 8 });
    z.interact.push({ kind: 'lamp', x: 900, y: 1440, r: 64 });
    z.interact.push({ kind: 'gate', x: 900, y: 1600, r: 80, data: C.GATES[13] });
    z.birds = [];
    return z;
  }

  // ---------------------------------------------------------------- ravens, cats, smoke
  function birdFlock(zone) {
    return (zone.birds || []).map((b, i) => {
      const birds = [];
      for (let n = 0; n < b.n; n++) birds.push({ x: b.x + (Math.random() - .5) * 80, y: b.y + (Math.random() - .5) * 50, ph: Math.random() * 6.3, sp: 18 + Math.random() * 14 });
      return birds;
    }).flat();
  }

  // ---------------------------------------------------------------- build / query
  function build(key) {
    if (built[key]) return built[key];
    const builders = { oakhaven: buildOakhaven, reach: buildReach, depot: buildDepot, grove: buildGrove, deepgrove: buildDeep, rootvault: buildRootvault, deepwoods: buildDeepwoods, mausoleum: buildMausoleum };
    const z = (builders[key] || buildOakhaven)();
    // pickups from content
    for (const p of C.PICKUPS) if (p.zone === key) {
      z.interact.push({ kind: 'pickup', x: p.pos[0], y: p.pos[1], r: 46, data: p, hidden: !!p.hidden, taken: false, respawnAt: 0 });
    }
    // signs
    for (const s of C.SIGNS) if (s.zone === key) z.interact.push({ kind: 'sign', x: s.pos[0], y: s.pos[1], r: 48, data: s });
    z.birds = birdFlock(z);
    z.smoke = z.smoke || [];
    built[key] = z;
    return z;
  }

  function collide(zone, x, y, rad) {
    let nx = clamp(x, 20, zone.w - 20), ny = clamp(y, 20, zone.h - 20);
    for (const c of zone.colliders) {
      if (c.type === 'rect') {
        const cx = clamp(nx, c.x, c.x + c.w), cy = clamp(ny, c.y, c.y + c.h);
        const dx = nx - cx, dy = ny - cy, d = Math.hypot(dx, dy);
        if (d < rad) {
          if (d < .001) {
            // push out of the nearest edge
            const l = nx - c.x, r = c.x + c.w - nx, t = ny - c.y, b = c.y + c.h - ny;
            const m = Math.min(l, r, t, b);
            if (m === l) nx = c.x - rad; else if (m === r) nx = c.x + c.w + rad;
            else if (m === t) ny = c.y - rad; else ny = c.y + c.h + rad;
          } else { nx = cx + dx / d * rad; ny = cy + dy / d * rad; }
        }
      } else {
        const dx = nx - c.x, dy = ny - c.y, d = Math.hypot(dx, dy), min = rad + c.r;
        if (d < min && d > .001) { nx = c.x + dx / d * min; ny = c.y + dy / d * min; }
      }
    }
    return { x: nx, y: ny };
  }

  function waterAt(zone, x, y) {
    for (const w of zone.water) {
      if (w.rx) { if (((x - w.x) / w.rx) ** 2 + ((y - w.y) / w.ry) ** 2 < 1) return .52; }
      else if (x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h) return .55;
    }
    return 1;
  }

  function nearest(zone, x, y, maxDist, kinds, allow) {
    let best = null, bd = maxDist;
    for (const it of zone.interact) {
      if (it.disabled) continue;
      if (kinds && !kinds.includes(it.kind)) continue;
      if (allow && !allow(it)) continue;
      const d = Math.hypot(it.x - x, it.y - y);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  // where the painted ground should sit
  function groundTransform(zone) {
    const S = zone.ground.width / zone.w;
    return { scale: 1 / S };
  }

  return { zones: built, build, collide, waterAt, nearest, groundTransform, add, addLight, tree, prop, house };
})();
