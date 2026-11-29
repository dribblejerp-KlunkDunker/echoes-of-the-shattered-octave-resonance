// ============================================================
//  game2d.js — the chronicle itself.
//
//  Real-time combat (light combo, heavy, guard/parry, dodge, songs),
//  companion AI, enemy wind-ups and telegraphs, the Narrow, quests,
//  branching dialogue, crafting, skill paths, saves and co-op hooks.
// ============================================================
'use strict';

RES.GAME = (function () {
  const C = RES.CONTENT, W = RES.WORLD, E = RES.ENGINE, S = RES.SPRITES, P = RES.PAINT;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rand = (a, b) => a + Math.random() * (b - a);
  const SAVE_KEY = 'octave.resonance.save.v1';
  const DAY = 720;                       // seconds for a whole day
  let idc = 0;

  const G = {
    mode: 'title', prevMode: 'title', zoneKey: 'oakhaven', zone: null,
    player: null, name: 'Wren', callingId: 'blade', look: {},
    world: { tod: .70, day: 1, night: .30, weather: 'clear', taken: {}, cleared: {} },
    npcs: [], crowd: [], enemies: [], companion: null, companionMode: 'follow',
    projectiles: [], telegraphs: [], decals: [], activeLights: [], floaters: [],
    flags: {}, quests: {}, affinity: {}, unlocked: [], inv: {}, equip: {},
    meta: { playtime: 0, kills: 0, deaths: 0 }, lastLamp: { zone: 'oakhaven', x: 1500, y: 1140 },
    dialogue: null, hitstop: 0, castLock: 0, fade: 0, boss: null, bossActive: false, bossBar: false,
    input: { up: false, down: false, left: false, right: false, aimX: 1500, aimY: 1200, attack: false, heavy: false, guard: false, dodge: false, lock: false },
    inputPrev: {}, aim: { x: 1, y: 0 }, mouseWorld: { x: 1500, y: 1200 },
    cameraFocus: null, titleTimer: 0, net: { role: null, connected: false, code: null, status: '', transport: null, guest: null, host: null, snap: null },
    tutorial: 0, shopOpen: false, pendingFinale: 0, paused: false, version: 1,
    battle: null, encounterCd: 2, battleVictoryT: 0, battleIntro: 0,
  };

  // ---------------------------------------------------------------- helpers
  function toast(t, cls) { if (RES.UI && RES.UI.toast) RES.UI.toast(t, cls); }
  function sfx(name, a, b) { try { if (E.audio[name]) E.audio[name](a, b); } catch (e) { /* audio is optional */ } }
  function xpNeed(lvl) { return 60 + (lvl - 1) * 42; }
  function item(id) { return C.ITEMS[id] || { name: id, kind: 'mat', icon: 'gear', desc: '' }; }
  function hasItem(id, n) { return (G.inv[id] || 0) >= (n || 1); }
  function giveItem(id, n) {
    n = n || 1;
    if (id === 'sovereigns') { G.player.gold += n; return; }
    G.inv[id] = (G.inv[id] || 0) + n;
    toast(item(id).name + (n > 1 ? ' ×' + n : ''), 'gold');
    sfx('pickup');
  }
  function takeItem(id, n) {
    n = n || 1; G.inv[id] = Math.max(0, (G.inv[id] || 0) - n);
    if (!G.inv[id]) delete G.inv[id];
  }
  function weaponDef() { return C.ITEMS[G.equip.weapon] || C.ITEMS.sword; }
  function armorDef() { return C.ITEMS[G.equip.armor] || C.ITEMS.jerkin; }

  // ---------------------------------------------------------------- creation
  function makePlayer(name, callingId, look, cloak) {
    const call = C.CALLINGS[callingId] || C.CALLINGS.blade;
    const baseLook = Object.assign({
      skin: '#c79a74', hair: '#3a2c22', hairStyle: 'short', coat: '#4a3a2c',
      trim: '#8a6a48', cloak: cloak || call.cloak, accent: '#d9a441',
      female: false, tall: 1,
    }, look || {});
    const p = {
      kind: 'player', x: 1500, y: 1980, fx: 0, fy: 1, speed: 0, vel: 0, phase: 0,
      faceA: Math.PI / 2, moveA: Math.PI / 2,
      action: '', actionT: 0, actionDur: 0, combo: 0, comboT: 0, run: false,
      hp: call.hp, maxHp: call.hp, voice: call.voice, maxVoice: call.voice,
      stamina: call.stamina, maxStamina: call.stamina, staminaDelay: 0,
      level: 1, xp: 0, points: 1, gold: 24, skillPointsUsed: 0,
      weapon: call.weapon, weaponOff: null, look: baseLook, callingId,
      hitDone: false, guarding: false, parryT: 0, riposteT: 0, dodging: 0,
      ward: 0, hurtT: 0, dead: false, radius: 13, height: 96,
      castSong: null, cooldowns: {}, tonic: 3, lureT: 0,
    };
    p.inv = {};
    for (const k in call.start) p.inv[k] = call.start[k];
    return p;
  }

  function applyCalling(callingId) {
    const call = C.CALLINGS[callingId];
    const look = Object.assign({}, G.player.look, { cloak: G.player.look.cloak || call.cloak });
    const old = G.player;
    const p = makePlayer(G.name, callingId, look, look.cloak);
    p.x = old ? old.x : 1500; p.y = old ? old.y : 1980;
    if (old) { p.gold = old.gold; p.inv = old.inv; p.level = old.level; p.xp = old.xp; p.points = old.points; }
    G.player = p;
    G.callingId = callingId;
    G.equip = { weapon: call.weapon, armor: call.armor, off: null };
    G.skills = {}; (call.skills || []).forEach(s => G.skills[s] = 1);
    G.look = p.look;
  }

  function newGame(name, callingId, look, cloak) {
    G.name = (name || 'Wren').slice(0, 18);
    G.world = { tod: .70, day: 1, night: .30, weather: 'clear', taken: {}, cleared: {} };
    G.flags = {}; G.quests = {}; G.affinity = {}; G.unlocked = ['oakhaven', 'hedge', 'narrow'];
    G.enemies = []; G.projectiles = []; G.telegraphs = []; G.decals = []; G.activeLights = [];
    G.hitstop = 0; G.boss = null; G.bossActive = false; G.companion = null; G.companionMode = 'follow';
    G.meta = { playtime: 0, kills: 0, deaths: 0 };
    G.lastLamp = { zone: 'oakhaven', x: 1500, y: 1140 };
    G.skills = {};
    G.player = makePlayer(G.name, callingId, look, cloak);
    G.inv = G.player.inv;
    G.callingId = callingId;
    const call = C.CALLINGS[callingId];
    G.equip = { weapon: call.weapon, armor: call.armor, off: null };
    (call.skills || []).forEach(s => G.skills[s] = 1);
    G.look = G.player.look;
    G.mode = 'play';
    loadZone('oakhaven', 1500, 1940);
    G.player.x = 1500; G.player.y = 1940;
    E.cameraTo(1500, 1800, 1.05, true);
    E.setCinematic(null);
    startQuest('mq', 0);
    setTimeout(() => { if (RES.UI) { RES.UI.area('Oakhaven', 'inside the Hedge', 'The Resonant Reach'); toast('The Cantor has sent for you. Her house is south of the square.', 'voice'); } }, 600);
    save();
  }

  // ---------------------------------------------------------------- zone
  function spawnNPCs() {
    G.npcs = [];
    for (const id in C.NPCS) {
      const n = C.NPCS[id];
      if (n.zone !== G.zoneKey) continue;
      const look = Object.assign({}, n.look);
      const a = {
        kind: 'npc', npcId: id, x: n.pos[0], y: n.pos[1], home: n.pos.slice(),
        fx: 0, fy: 1, speed: 0, phase: Math.random() * 6.3, look, name: n.name, role: n.role,
        tree: n.tree, wander: n.wander || 0, yaw: n.yaw || 0, radius: 11, height: 96,
        showName: false, questMark: null, state: {}, timer: 0, dir: [0, 0],
      };
      G.npcs.push(a);
    }
    G.crowd = [];
    for (const c of C.CROWD) {
      if (c.zone !== G.zoneKey) continue;
      G.crowd.push({
        kind: 'crowd', x: c.pos[0], y: c.pos[1], home: c.pos.slice(), fx: 0, fy: 1,
        speed: 0, phase: Math.random() * 6.3, look: c.look, name: c.name, lines: c.lines,
        wander: c.wander || 0, radius: 11, height: 92, timer: Math.random() * 3, dir: [0, 0],
        state: {},
      });
    }
  }

  function spawnEnemies() {
    G.enemies = [];
    let i = 0;
    for (const sp of C.SPAWNS) {
      if (sp.zone !== G.zoneKey) continue;
      if (sp.boss) continue;
      const pack = sp.pack || 1;
      for (let n = 0; n < pack; n++) {
        const x = sp.pos[0] + (n ? rand(-46, 46) : 0), y = sp.pos[1] + (n ? rand(-34, 34) : 0);
        G.enemies.push(makeEnemy(sp.type, x, y, { patrol: sp.patrol, elite: sp.elite, name: sp.name, seed: i++ }));
      }
    }
  }

  function makeEnemy(type, x, y, opts) {
    const d = C.ENEMIES[type] || C.ENEMIES.hound;
    const scale = opts && opts.elite ? 1.18 : 1;
    return {
      kind: 'enemy', type, x, y, home: [x, y], fx: 0, fy: 1, speed: 0, phase: Math.random() * 6.3,
      hp: d.hp * scale * (1 + Math.max(0, G.player ? (G.player.level - 1) * .06 : 0)),
      maxHp: d.hp * scale * (1 + Math.max(0, G.player ? (G.player.level - 1) * .06 : 0)),
      poise: d.poise, maxPoise: d.poise, state: 'idle', t: 0, cd: rand(.3, 1.2),
      staggerT: 0, atk: null, dead: false, fade: 0, radius: d.radius, height: d.height,
      scale, elite: !!(opts && opts.elite), name: (opts && opts.name) || null, seed: (opts && opts.seed) || 0,
      patrol: (opts && opts.patrol) || 0, hitFlash: 0, boss: type === 'wearer', phase2: false,
      summonCd: 6, alive: true,
    };
  }

  function loadZone(key, x, y, opts) {
    const o = opts || {};
    G.zoneKey = key;
    G.zone = W.build(key);
    // pickups remember the day they were taken
    for (const it of G.zone.interact) {
      if (it.kind !== 'pickup') continue;
      const k = key + ':' + it.data.pos.join(',');
      it.taken = !!(G.world.taken[k] && G.world.day < G.world.taken[k]);
    }
    // icons for anything lying in the grass
    for (const id in C.ITEMS) if (!E_icons[id]) E_icons[id] = P.itemIcon(C.ITEMS[id].icon, 34);
    // the roots part for a traveller carrying the coil
    if (key === 'deepgrove' && G.zone.roots && (G.flags.coil_done || G.flags.boss_down)) {
      G.zone.roots.alpha = 0; G.zone.roots.disabled = true;
      G.zone.colliders = G.zone.colliders.filter(c => c.kind !== 'roots');
    }
    G.battle = null;
    E.setZone(G.zone);
    E.audio.setZone(key);
    spawnNPCs();
    spawnEnemies();
    if (G.companion) {
      G.companion.x = x - 40; G.companion.y = y + 10;
    }
    const p = G.player;
    if (p) { p.x = x; p.y = y; p.action = ''; p.dead = false; }
    G.projectiles = []; G.telegraphs = []; G.activeLights = []; G.decals = [];
    E.cameraTo(x, y - 40, o.zoom || 1, !!o.snap);
    if (RES.UI) { RES.UI.area(G.zone.def.name, G.zone.def.sub, G.zone.def.kicker); RES.UI.refreshHUD(); }
    G.world.weather = G.zone.def.weather;
    if (key === 'grove') G.flags.grove_open = 1;
    if (key === 'deepgrove') G.flags.deepgrove_open = 1;
  }

  function travel(zoneKey, tx, ty) {
    if (G.mode === 'dead' || G.mode === 'ending') return;
    G.travelTarget = { zoneKey, tx, ty };
    G.fade = 1;
    if (RES.UI) RES.UI.fade(true);
    setTimeout(() => {
      loadZone(zoneKey, tx, ty, { snap: true });
      G.fade = 0;
      if (RES.UI) RES.UI.fade(false);
      save();
      if (G.net.role === 'host') { /* sync zone to guest */ }
    }, 420);
  }

  // ---------------------------------------------------------------- quests
  function startQuest(id, stage) {
    if (!C.QUESTS[id]) return;
    if (G.quests[id] && !G.quests[id].done) {
      if (stage != null && stage > G.quests[id].stage) {
        G.quests[id].stage = stage;
        if (id === 'mq') G.flags.mq_stage = Math.max(G.flags.mq_stage || 0, stage);
        if (RES.UI) RES.UI.refreshHUD();
      }
      return;
    }
    G.quests[id] = { stage: stage || 0, done: false };
    if (id === 'mq') G.flags.mq_stage = Math.max(G.flags.mq_stage || 0, stage || 0);
    const q = C.QUESTS[id];
    toast('New ' + (q.kind === 'Chronicle' ? 'chronicle' : 'task') + ': ' + q.title, 'gold');
    sfx('banner');
    if (RES.UI) RES.UI.refreshHUD();
  }
  function stageQuest(id, n) {
    if (!G.quests[id]) startQuest(id, n);
    else G.quests[id].stage = n;
    if (id === 'mq') G.flags.mq_stage = n;
    const q = C.QUESTS[id];
    if (q && q.stages[n]) toast(q.stages[n].obj, 'voice');
    if (RES.UI) RES.UI.refreshHUD();
    save();
  }
  function finishQuest(id) {
    if (!C.QUESTS[id]) return;
    if (G.quests[id]) G.quests[id].done = true;
    const q = C.QUESTS[id];
    toast(q.title + ' — complete', 'good'); sfx('banner');
    if (RES.UI) RES.UI.refreshHUD();
    save();
  }
  function questTitle() {
    const q = G.quests.mq;
    if (!q || q.done) return { title: 'The Reach is quiet', kind: 'Chronicle', obj: [] };
    const def = C.QUESTS.mq;
    return { title: def.title, kind: def.kind, obj: [def.stages[Math.min(q.stage, def.stages.length - 1)].obj] };
  }

  function addXp(n) {
    if (!G.player) return;
    n = Math.round(n * (G.skills.h_trophy ? 1.25 : 1));
    G.player.xp += n;
    let need = xpNeed(G.player.level);
    while (G.player.xp >= need && G.player.level < 30) {
      G.player.xp -= need; G.player.level++; G.player.points++;
      G.player.maxHp += 7; G.player.maxVoice += 4; G.player.maxStamina += 4;
      G.player.hp = G.player.maxHp; G.player.voice = G.player.maxVoice; G.player.stamina = G.player.maxStamina;
      toast('Level ' + G.player.level + '. The Narrow widens.', 'gold');
      sfx('heal'); E.screenFlash(255, 210, 140, .25, .5);
      E.shockwave(G.player.x, G.player.y, 10, 120, '#e0a84e', .8, 3);
      need = xpNeed(G.player.level);
    }
    if (RES.UI) RES.UI.refreshHUD();
  }

  // ---------------------------------------------------------------- dialogue facade
  const g = {
    flag(n, v) { if (v === undefined) return G.flags[n]; G.flags[n] = v; return v; },
    has(id) { return hasItem(id); }, count(id) { return G.inv[id] || 0; },
    give(id, n) { giveItem(id, n || 1); }, take(id, n) { takeItem(id, n || 1); },
    item(id, n) { giveItem(id, n || 1); },
    gold(n) { G.player.gold += n; toast('+' + n + ' sovereigns', 'gold'); },
    xp(n) { addXp(n); },
    startQuest, stage(id, n) { if (C.QUESTS[id]) stageQuest(id, n || 0); },
    finishQuest(id) { if (C.QUESTS[id]) finishQuest(id); },
    quest(id) { return G.quests[id] ? G.quests[id].stage : 0; },
    companion(id) { setCompanion(id); },
    affinity(id, n) { G.affinity[id] = (G.affinity[id] || 0) + n; },
    unlock(id) { if (id && !G.unlocked.includes(id)) { G.unlocked.push(id); toast('Codex: ' + (C.CODEX[id] ? C.CODEX[id].title : id), 'voice'); } },
    heal(n) { if (!G.player) return; G.player.hp = Math.min(G.player.maxHp, G.player.hp + n); E.floatText(G.player.x, G.player.y - 60, '+' + n, '#b6e59a', 'heal'); E.burst(G.player.x, G.player.y - 40, 10, { col: '#b6e59a', glow: true, life: .8, speed: 40 }); },
    buy(id, price, n) {
      n = n || 1;
      if (G.player.gold < price * n) { toast('Not enough sovereigns.', 'bad'); return false; }
      G.player.gold -= price * n; giveItem(id, n); return true;
    },
    teleportHint(z) { toast('The way is open. Look to your map (M).', 'voice'); },
    say(t) { toast(t, 'voice'); },
    setFlag(n, v) { G.flags[n] = v; },
    set(name, v) { G[name] = v; },
  };

  // ---------------------------------------------------------------- companion
  function setCompanion(id) {
    if (!id) { G.companion = null; return; }
    if (id === 'lyra') {
      const n = C.NPCS.lyra;
      G.companion = {
        kind: 'companion', id: 'lyra', name: 'Lyra Ashgrove', x: G.player.x - 40, y: G.player.y + 12,
        fx: 0, fy: 1, speed: 0, phase: 0, look: Object.assign({}, n.look), hp: 140, maxHp: 140,
        voice: 80, maxVoice: 80, state: {}, cooldown: 2, radius: 11, height: 96, weapon: 'knife',
        mode: 'follow', down: 0, cds: {}, ability: 'tending', portrait: 'lyra',
      };
      toast('Lyra Ashgrove walks with you, as far as the gate.', 'voice');
    } else if (id === 'kaelen') {
      const n = C.NPCS.kaelen;
      G.companion = {
        kind: 'companion', id: 'kaelen', name: 'Kaelen Vance', x: G.player.x - 40, y: G.player.y + 12,
        fx: 0, fy: 1, speed: 0, phase: 0, look: Object.assign({}, n.look), hp: 210, maxHp: 210,
        voice: 40, maxVoice: 40, state: {}, cooldown: 1, radius: 12, height: 100, weapon: 'longsword',
        mode: 'follow', down: 0, cds: {}, ability: 'dissonant', portrait: 'kaelen',
      };
      toast('Kaelen Vance walks with you.', 'voice');
    }
    if (RES.UI) RES.UI.refreshHUD();
  }

  // ---------------------------------------------------------------- combat
  function playerAttack(heavy) {
    const p = G.player;
    if (!p || p.dead || G.mode !== 'play' || p.action || p.dodging) return;
    const cost = heavy ? 26 : 11;
    if (p.stamina < cost) { toast('You are winded.', 'bad'); return; }
    p.stamina -= cost; p.staminaDelay = .7;
    faceAimNow();
    p.action = heavy ? 'heavy' : (p.combo % 3 === 2 ? 'light3' : p.combo % 3 === 1 ? 'light2' : 'light1');
    p.actionDur = heavy ? .82 : .42;
    p.actionT = 0; p.hitDone = false; p.combo = heavy ? 0 : (p.combo + 1) % 3; p.comboT = 1.2;
    p.guarding = false;
    sfx('swing');
    E.dust(p.x, p.y, 3);
    if (heavy) { p.stamina -= 8; E.shake(.15, .2); }
  }

  function playerHeavy() { playerAttack(true); }

  function stepToward(v, target, step) {
    return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
  }
  function turnToward(a, b, rate, dt) {
    const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a + d * Math.min(1, rate * dt);
  }

  function aimAngle() {
    const p = G.player;
    if (G.lockTarget && !G.lockTarget.dead) return Math.atan2(G.lockTarget.y - p.y, G.lockTarget.x - p.x);
    return Math.atan2(G.input.aimY - p.y + 40, G.input.aimX - p.x);
  }

  // Walking turns the body; an action still has to point where the aim does from
  // its first frame, or the windup and the hit arc disagree.
  function faceAimNow() {
    const p = G.player; if (!p) return;
    const a = aimAngle();
    p.faceA = a;
    p.fx = Math.cos(a); p.fy = Math.sin(a);
    G.aim.x = p.fx; G.aim.y = p.fy;
  }

  function doHit(heavy) {
    const p = G.player;
    const w = weaponDef();
    const ang = aimAngle();
    const arc = heavy ? (G.skills.b_whirl ? TAU : 2.1) : 1.65;
    const reach = (w.reach || 60) + 18;
    const comboMul = heavy ? 2.2 : [1, 1.12, 1.42][p.combo === 0 ? 2 : p.combo - 1] || 1;
    const base = (w.dmg || 14) * comboMul * (1 + (p.level - 1) * .035);
    const sx = p.x + Math.cos(ang) * (reach * .55), sy = p.y - 40 + Math.sin(ang) * (reach * .4);
    E.slash(sx, sy, ang, reach * .8, arc, heavy ? '#ffd2a0' : '#fff0cc', heavy ? .32 : .2, heavy ? 15 : 10);
    if (heavy) { E.shockwave(p.x, p.y, 30, reach * 1.1, '#e0a84e', .4, 3); E.shake(.22, .22); }
    sfx('swing');
    let hits = 0;
    for (const en of G.enemies) {
      if (en.dead) continue;
      const d = dist(p, en);
      if (d > reach + en.radius) continue;
      const a = Math.atan2(en.y - p.y, en.x - p.x);
      let da = Math.abs(((a - ang + Math.PI) % TAU + TAU) % TAU - Math.PI);
      if (da > arc / 2 + .25) continue;
      hits++;
      let dmg = base * rand(.92, 1.08);
      let crit = Math.random() < .12 + (p.look.luck || 0) * .002;
      if (G.skills.b_edge && !heavy) dmg *= 1.15;
      if (G.skills.b_riposte && p.riposteT > 0) dmg *= 2.2;
      if (G.skills.b_execute && en.staggerT > 0) dmg *= 1.45;
      if (crit) dmg *= 1.7;
      dmg = Math.round(dmg);
      damageEnemy(en, dmg, { crit, heavy, angle: a, combo: p.combo });
      if (G.skills.b_momentum && p.combo === 2 && !heavy) en.poise -= 12;
      if (G.skills.b_glass) {
        for (let i = 0; i < 3; i++) E.addParticle({ x: en.x, y: en.y - 40, vx: rand(-60, 60), vy: rand(-90, -20), life: .7, max: .7, size: 2.5, col: '#8ee6d2', type: 'streak', grav: 300, glow: true });
        if (!en.shardT || en.shardT <= 0) { en.shardT = 2; en.shardDmg = (en.shardDmg || 0) + 4; }
      }
      if (G.skills.b_blooded && en.hp <= 0) g.heal(Math.round(p.maxHp * .1));
      p.riposteT = 0;
      E.hitstop = Math.max(E.hitstop || 0, 0);
      G.hitstop = Math.max(G.hitstop, heavy ? .085 : .055);
      E.shake(heavy ? .3 : .16, .22);
      E.hurtFlash ? null : null;
    }
    if (hits) { E.screenFlash(255, 220, 160, .05, .12); }
    if (heavy) G.hitstop = Math.max(G.hitstop, .1);
  }

  function damageEnemy(en, dmg, opts) {
    opts = opts || {};
    en.hp -= dmg;
    en.hitFlash = .12;
    en.poise -= dmg * (opts.heavy ? .9 : .42);
    E.floatText(en.x + rand(-8, 8), en.y - (en.height || 60), dmg, opts.crit ? '#fff3cf' : '#ffe9c0', opts.crit ? 'crit' : '');
    E.spark(en.x, en.y - (en.height || 60) * .6, en.type === 'quiet' ? '#c0a6ff' : '#ffd9a0', opts.crit ? 14 : 8, 220);
    if (en.poise <= 0) { en.poise = en.maxPoise; en.staggerT = en.boss ? 1.1 : 1.9; en.state = 'stagger'; en.atk = null; }
    if (G.lockTarget !== en && !G.lockTarget) { /* no automatic lock */ }
    if (G.net.role === 'guest') sendGuestEvent({ kind: 'damage', x: en.x, y: en.y, dmg, crit: !!opts.crit });
    if (en.hp <= 0) killEnemy(en);
  }

  function killEnemy(en) {
    if (en.dead) return;
    en.dead = true; en.fade = 0; en.state = 'dead';
    G.meta.kills++;
    const d = C.ENEMIES[en.type];
    addXp(d.xp || 20);
    sfx('death');
    E.burst(en.x, en.y - (en.height || 60) * .5, 26, { col: en.type === 'quiet' ? '#c0a6ff' : en.type === 'golem' ? '#ffb060' : '#ffd9a0', speed: 90, life: 1.1, glow: true, grav: 80 });
    E.shockwave(en.x, en.y, 8, 70, en.type === 'quiet' ? '#c0a6ff' : '#e0a84e', .5, 2);
    if (en.boss) {
      G.bossActive = false; G.bossBar = false; G.flags.boss_down = 1; stageQuest('mq', 6);
      E.screenFlash(180, 255, 230, .5, 1.2); E.shake(.6, 1.2); sfx('boss');
      if (RES.UI) RES.UI.boss(null);
      G.pendingFinale = 2.2;
      toast('The Wearer is silent. The bore is quiet.', 'good');
      save();
      return;
    }
    // loot
    const drops = ['herb', 'tallow', 'flint', 'thread', 'hide', 'brass', 'reed', 'hushwool'];
    if (Math.random() < .7) giveItem(drops[(Math.random() * drops.length) | 0], 1);
    if (Math.random() < .5) G.player.gold += 2 + Math.floor(Math.random() * 5);
    if (en.elite) { giveItem('glass', 1); addXp(80); }
    if (G.net.role === 'host' && G.net.connected) coSendEvent({ kind: 'death', x: en.x, y: en.y, xp: d.xp || 20 });
    if (RES.UI) RES.UI.refreshHUD();
  }

  function damagePlayer(amount, opts) {
    const p = G.player;
    if (!p || p.dead) return;
    opts = opts || {};
    if (p.dodging > 0) return;
    if (p.guarding && p.parryT > 0) {
      // perfect parry
      p.parryT = 0; p.guarding = false; p.riposteT = 2.2;
      p.stamina = Math.min(p.maxStamina, p.stamina + 20);
      const en = opts.source;
      if (en) { en.staggerT = en.boss ? 1.2 : 2.2; en.state = 'stagger'; en.atk = null; en.poise = en.maxPoise; }
      E.spark(p.x + Math.cos(opts.angle || 0) * 24, p.y - 42, '#bfe8ff', 22, 260);
      E.shockwave(p.x, p.y, 10, 80, '#bfe8ff', .5, 3);
      E.floatText(p.x, p.y - 70, 'PARRY', '#bfe8ff', 'crit');
      sfx('parry'); E.shake(.28, .25); G.hitstop = .12;
      toast('Perfect parry — riposte (heavy) while they are open.', 'good');
      return;
    }
    if (p.guarding) {
      if (G.skills.b_guard || p.stamina > 0) {
        p.stamina -= amount * 1.6;
        amount *= G.skills.b_guard ? .18 : .28;
        E.spark(p.x + Math.cos(opts.angle || 0) * 20, p.y - 42, '#ffd9a0', 8, 140);
      }
      if (p.stamina <= 0) { p.stamina = 0; p.guarding = false; toast('Guard broken.', 'bad'); }
    }
    if (p.ward > 0) amount *= .6;
    amount = Math.max(1, Math.round(amount * (1 - (armorDef().def || 0) * .012)));
    p.hp -= amount; p.hurtT = .25; G.hitstop = Math.max(G.hitstop, .06);
    E.floatText(p.x + rand(-6, 6), p.y - 74, '-' + amount, '#ff9a86');
    E.hurtFlash(.45); E.shake(.2, .2); sfx('hurt');
    if (p.hp <= 0) playerDeath();
    if (RES.UI) RES.UI.refreshHUD();
  }

  function playerDeath() {
    const p = G.player;
    if (p.dead) return;
    if (G.skills.b_unbroken && !p.usedUnbroken) {
      p.usedUnbroken = 1; p.hp = Math.round(p.maxHp * .35);
      toast('Unbroken. You stay on your feet.', 'gold');
      E.screenFlash(255, 220, 160, .35, .7); return;
    }
    p.dead = true; p.hp = 0; G.mode = 'dead'; G.meta.deaths++;
    sfx('death'); E.screenFlash(90, 8, 6, .55, 1.2);
    if (RES.UI) RES.UI.death();
    save();
  }

  function wake() {
    const p = G.player;
    p.dead = false; p.hp = p.maxHp; p.voice = p.maxVoice; p.stamina = p.maxStamina;
    p.action = ''; p.guarding = false; p.dodging = 0;
    const lamp = G.lastLamp || { zone: 'oakhaven', x: 1500, y: 1140 };
    const loss = Math.floor(p.gold * .1); p.gold -= loss;
    G.mode = 'play';
    loadZone(lamp.zone, lamp.x, lamp.y + 40, { snap: true });
    G.enemies.forEach(e => { if (!e.boss) { e.dead = false; e.hp = e.maxHp; e.state = 'idle'; e.fade = 0; e.poise = e.maxPoise; } });
    if (RES.UI) RES.UI.startPlay();
    toast(loss ? 'You wake at a lamp. ' + loss + ' sovereigns lighter.' : 'You wake at the last lamp.', 'voice');
    save();
  }

  // ---------------------------------------------------------------- songs
  const SONGS = {
    tending: { name: 'Tending Note', cost: 14, cd: 2.4, skill: 's_tending', desc: 'Mend 34 health.' },
    fifth: { name: 'Falling Fifth', cost: 22, cd: 5, skill: 's_fifth', desc: 'Stun every Cacophony near.' },
    root: { name: 'Root Note', cost: 26, cd: 8, skill: 's_root', desc: 'A ward for 12 seconds.' },
    name: { name: 'Read the Name', cost: 18, cd: 6, skill: 's_name', desc: 'Rend one enemy and stop it.' },
  };
  function songUnlocked(id) { return !SONGS[id].skill || !!G.skills[SONGS[id].skill]; }
  function castSong(id) {
    const p = G.player;
    if (!p || p.dead || G.mode !== 'play') return;
    const s = SONGS[id];
    if (!songUnlocked(id)) { toast('You have not learned that song.', 'bad'); return; }
    if ((p.cooldowns[id] || 0) > 0) { toast('The note is still sounding.', 'bad'); return; }
    const cost = Math.round(s.cost * (G.skills.s_breath ? .8 : 1) * (G.equip.charm === 'fork_charm' ? .9 : 1));
    if (p.voice < cost) { toast('Your voice is spent.', 'bad'); return; }
    const quiet = G.enemies.find(e => e.type === 'quiet' && !e.dead && dist(e, p) < 170);
    if (quiet) { toast('The Quiet has taken your voice. Fight it with iron.', 'bad'); return; }
    p.voice -= cost; p.cooldowns[id] = s.cd;
    faceAimNow();
    p.action = 'cast'; p.actionT = 0; p.actionDur = 1.1; p.castSong = id; p.hitDone = false;
    sfx('song', id);
    E.shockwave(p.x, p.y, 10, 60, id === 'fifth' ? '#ffd9a0' : '#8ee6d2', .5, 2);
    for (let i = 0; i < 12; i++) E.noteFx(p.x + rand(-16, 16), p.y - rand(20, 70), id === 'fifth' ? '#ffd9a0' : '#8ee6d2');
    if (G.skills.s_grace) { p.shield = (p.shield || 0) + 40; E.floatText(p.x, p.y - 80, '+40 ward', '#8ee6d2', 'heal'); }
    if (RES.UI) RES.UI.closeSongs();
  }

  function resolveSong(id) {
    const p = G.player;
    const healing = 34 + (p.level * 2) + (G.skills.s_breath ? 10 : 0);
    const power = (G.equip.charm === 'fork_charm' ? 1.25 : 1) * (1 + (p.level - 1) * .04);
    if (id === 'tending') {
      g.heal(Math.round(healing * power));
      if (G.companion && G.skills.s_unison) { G.companion.hp = Math.min(G.companion.maxHp, G.companion.hp + healing); }
      sfx('heal');
      E.shockwave(p.x, p.y, 10, 160, '#8ee6d2', .8, 2);
      for (let i = 0; i < 26; i++) E.addParticle({ x: p.x + rand(-40, 40), y: p.y - rand(0, 50), vx: 0, vy: -rand(20, 60), life: 1.2, max: 1.2, size: rand(1.5, 3), col: '#b6e59a', type: 'dot', glow: true });
    } else if (id === 'fifth') {
      let hit = 0;
      for (const en of G.enemies) {
        if (en.dead) continue;
        if (dist(en, p) < 190) {
          hit++; en.staggerT = 2.6; en.state = 'stagger'; en.atk = null; en.poise = en.maxPoise;
          E.floatText(en.x, en.y - (en.height || 60), 'STOPPED', '#ffd9a0', 'crit');
          E.burst(en.x, en.y - 40, 12, { col: '#ffd9a0', speed: 60, glow: true });
        }
      }
      E.shockwave(p.x, p.y, 20, 220, '#ffd9a0', .9, 5);
      E.shake(.22, .3); sfx('song', 'fifth');
      if (!hit) toast('The fifth falls on nothing.', 'voice');
    } else if (id === 'root') {
      p.ward = 12; E.shockwave(p.x, p.y, 10, 170, '#8ee6d2', 1, 3);
      for (let i = 0; i < 18; i++) E.addParticle({ x: p.x + rand(-34, 34), y: p.y - rand(0, 40), vx: 0, vy: -rand(10, 40), life: 1.4, max: 1.4, size: rand(1.5, 3), col: '#8ee6d2', type: 'dot', glow: true });
    } else if (id === 'name') {
      const t = G.lockTarget && !G.lockTarget.dead ? G.lockTarget : G.enemies.filter(e => !e.dead).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (t && dist(t, p) < 280) {
        const dmg = Math.round(46 * power);
        damageEnemy(t, dmg, { crit: true });
        t.staggerT = 3.4; t.state = 'stagger'; t.atk = null;
        E.shockwave(t.x, t.y, 8, 100, '#c0a6ff', .8, 3);
        E.floatText(t.x, t.y - 90, 'NAMED', '#c0a6ff', 'crit');
      } else toast('There is no name within hearing.', 'bad');
    }
  }

  // ---------------------------------------------------------------- enemies
  function enemyTarget(en) {
    const candidates = [G.player];
    if (G.companion && G.companion.hp > 0) candidates.push(G.companion);
    let best = G.player, bd = 1e9;
    for (const c of candidates) { const d = dist(en, c); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  // Enemies in the field are roamers: they hunt, but contact opens the
  // command battle rather than trading blows in the open world.
  function updateRoamer(en, dt) {
    if (en.dead) { en.fade += dt; return; }
    en.t += dt; en.hitFlash = Math.max(0, en.hitFlash - dt);
    if (G.encounterCd > 0 || G.mode !== 'play') return;
    const p = G.player; if (!p || p.dead) return;
    const dd = dist(en, p);
    const d = C.ENEMIES[en.type] || C.ENEMIES.hound;
    if (en.state === 'idle') {
      en.speed = 0;
      if (dd < (d.aggro || 240) * 1.4) { en.state = 'chase'; sfx('tell'); }
      else {
        en.wanderT = (en.wanderT || 0) - dt;
        if (en.wanderT <= 0) { en.dir = [rand(-1, 1), rand(-1, 1)]; en.wanderT = rand(1.6, 4); }
        if (en.dir) { en.x += en.dir[0] * 10 * dt; en.y += en.dir[1] * 8 * dt; en.phase += dt * 4; en.fx = en.dir[0]; en.fy = en.dir[1]; }
      }
      return;
    }
    const ang = Math.atan2(p.y - en.y, p.x - en.x);
    en.fx = Math.cos(ang); en.fy = Math.sin(ang);
    const sp = (d.speed || 100) * .62;
    if (dd > 54) {
      const nx = en.x + Math.cos(ang) * sp * dt, ny = en.y + Math.sin(ang) * sp * dt;
      const c = W.collide(G.zone, nx, ny, en.radius);
      en.x = c.x; en.y = c.y; en.phase += dt * 7; en.speed = sp;
    } else en.speed = 0;
    if (dd < 62) {
      const group = G.enemies.filter(e => !e.dead && !e.boss && (e === en || (dist(e, en) < 230 && dist(e, p) < 320))).slice(0, 4);
      if (group.length) startBattle(group);
    }
  }

  function updateEnemy(en, dt) {
    if (en.dead) { en.fade += dt; return; }
    en.t += dt; en.cd = (en.cd || 0) - dt; en.hitFlash = Math.max(0, en.hitFlash - dt);
    if (en.shardT > 0) { en.shardT -= dt; if (en.shardT <= 0) { en.hp -= en.shardDmg || 4; E.floatText(en.x, en.y - 50, en.shardDmg || 4, '#8ee6d2'); en.shardDmg = 0; if (en.hp <= 0) killEnemy(en); } }
    const d = C.ENEMIES[en.type];
    if (en.staggerT > 0) { en.staggerT -= dt; en.speed = 0; en.state = 'stagger'; if (en.staggerT <= 0) { en.state = 'chase'; en.cd = .4; } return; }
    const target = enemyTarget(en);
    const dd = dist(en, target);
    const aggro = d.aggro * (G.skills.h_step ? .8 : 1);
    if (en.state === 'idle') {
      en.speed = 0;
      if (dd < aggro) { en.state = 'chase'; en.alertT = .3; sfx('tell'); }
      else {
        en.wanderT = (en.wanderT || 0) - dt;
        if (en.wanderT <= 0) { en.dir = [rand(-1, 1), rand(-1, 1)]; en.wanderT = rand(1.5, 4); }
        if (en.dir) {
          const dx = en.dir[0], dy = en.dir[1];
          en.x += dx * 12 * dt; en.y += dy * 12 * dt; en.phase += dt * 4;
          en.fx = dx; en.fy = dy;
        }
      }
      return;
    }
    if (en.state === 'chase') {
      const ang = Math.atan2(target.y - en.y, target.x - en.x);
      en.fx = Math.cos(ang); en.fy = Math.sin(ang);
      if (dd > (d.reach || 60) * .85) {
        const sp = d.speed * (en.elite ? 1.12 : 1);
        const nx = en.x + Math.cos(ang) * sp * dt, ny = en.y + Math.sin(ang) * sp * dt;
        const c = W.collide(G.zone, nx, ny, en.radius);
        en.x = c.x; en.y = c.y; en.phase += dt * 7; en.speed = sp;
      } else en.speed = 0;
      if (en.cd <= 0 && dd < (d.reach || 60) + 26) beginWindup(en, d, target);
      return;
    }
    if (en.state === 'windup') {
      en.speed = 0; en.wind += dt;
      const t = en.wind / en.windDur;
      if (t >= 1) { enemyStrike(en, d, target); }
      return;
    }
    if (en.state === 'recover') {
      en.speed = 0; en.rec -= dt;
      if (en.rec <= 0) { en.state = 'chase'; en.cd = d.kind === 'boss' ? rand(.8, 1.6) : rand(.7, 1.6); }
      return;
    }
  }

  function beginWindup(en, d, target) {
    const kind = d.kind;
    en.state = 'windup'; en.wind = 0;
    en.windDur = kind === 'hound' ? .5 : kind === 'golem' ? 1.1 : kind === 'boss' ? .9 : .72;
    if (G.skills.h_ear) en.windDur = Math.max(.3, en.windDur - .25);
    en.atk = { type: kind === 'caster' ? 'bolt' : kind === 'hound' ? 'lunge' : kind === 'golem' ? 'slam' : kind === 'boss' ? 'slam' : 'sweep', angle: Math.atan2(target.y - en.y, target.x - en.x) };
    en.fx = Math.cos(en.atk.angle); en.fy = Math.sin(en.atk.angle);
    sfx('tell');
    const reach = kind === 'boss' ? 180 : kind === 'golem' ? 130 : kind === 'caster' ? 320 : 110;
    const t = { type: kind === 'caster' ? 'line' : 'cone', x: en.x, y: en.y, angle: en.atk.angle, arc: kind === 'hound' ? .7 : 1.5, r: reach, len: reach, w: kind === 'caster' ? 26 : 80, t: 0, life: en.windDur, src: en, col: kind === 'quiet' ? '#c0a6ff' : '#e0a84e' };
    G.telegraphs.push(t); en.tel = t;
  }

  function enemyStrike(en, d, target) {
    en.state = 'recover'; en.rec = d.kind === 'boss' ? .8 : .55;
    if (en.tel) { en.tel.life = 0; en.tel = null; }
    const atk = en.atk || {};
    const ang = atk.angle || 0;
    if (atk.type === 'bolt') {
      G.projectiles.push({ x: en.x + Math.cos(ang) * 20, y: en.y - 36, vx: Math.cos(ang) * 300, vy: Math.sin(ang) * 300, life: 2, dmg: d.dmg, col: '#a6e6ff', kind: 'bolt', angle: ang, friendly: false });
      sfx('swing');
    } else if (atk.type === 'lunge') {
      const nx = en.x + Math.cos(ang) * 90, ny = en.y + Math.sin(ang) * 90;
      const c = W.collide(G.zone, nx, ny, en.radius); en.x = c.x; en.y = c.y;
      E.slash(en.x, en.y - 20, ang, 52, 1.1, '#ff9a5a', .22, 8);
      if (dist(en, target) < 60) damagePlayer(d.dmg, { source: en, angle: ang });
      E.dust(en.x, en.y, 6, 'rgba(160,140,110,.4)');
    } else if (atk.type === 'slam') {
      const reach = en.boss ? 190 : 130;
      E.shockwave(en.x, en.y, 20, reach, '#ffb060', .7, 6);
      E.shake(.35, .35); E.dust(en.x, en.y, 16, 'rgba(180,160,120,.5)');
      G.decals.push({ type: 'crack', x: en.x, y: en.y, r: 26, rot: Math.random() * 3, alpha: .5 });
      if (dist(en, target) < reach * .8) damagePlayer(d.dmg, { source: en, angle: ang });
      if (en.boss) { bossVoices(en); }
    } else if (atk.type === 'sweep') {
      E.slash(en.x + Math.cos(ang) * 32, en.y - 40 + Math.sin(ang) * 24, ang, 56, 1.8, '#ffd9a0', .3, 12);
      if (dist(en, target) < (d.reach || 70) + 20) {
        const da = Math.abs(((Math.atan2(target.y - en.y, target.x - en.x) - ang + Math.PI) % TAU + TAU) % TAU - Math.PI);
        if (da < 1.2) damagePlayer(d.dmg, { source: en, angle: ang });
      }
      sfx('swing');
    }
    if (en.boss) {
      en.summonCd -= 1;
      const hpFrac = en.hp / en.maxHp;
      if (!en.phase2 && hpFrac < .55) {
        en.phase2 = true; E.screenFlash(160, 120, 220, .35, .9); E.shake(.5, .8);
        toast('The Wearer has found its chorus.', 'bad'); sfx('boss');
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * TAU;
          const h = makeEnemy('hound', en.x + Math.cos(a) * 120, en.y + Math.sin(a) * 120);
          h.hp = h.maxHp = 90; G.enemies.push(h);
        }
      }
      if (en.summonCd <= 0) { en.summonCd = 8; bossVoices(en); }
    }
  }

  function bossVoices(en) {
    E.shockwave(en.x, en.y, 20, 300, '#c0a6ff', 1.1, 6);
    for (let i = 0; i < 30; i++) E.noteFx(en.x + rand(-60, 60), en.y - rand(20, 100), '#c0a6ff');
    if (dist(en, G.player) < 190) damagePlayer(12, { source: en, angle: 0 });
    E.shake(.4, .5); sfx('boss');
  }

  function updateCompanion(dt) {
    const c = G.companion;
    if (!c) return;
    if (c.hp <= 0) {
      c.down -= dt;
      if (c.down <= 0) { c.hp = Math.ceil(c.maxHp * .4); toast(c.name + ' is on their feet.', 'good'); }
      return;
    }
    c.cds = c.cds || {};
    for (const k in c.cds) c.cds[k] = Math.max(0, c.cds[k] - dt);
    const target = G.enemies.filter(e => !e.dead).sort((a, b) => dist(a, c) - dist(b, c))[0];
    const wantDist = c.mode === 'wait' ? 0 : 86;
    if (c.mode === 'wait') {
      if (target && dist(target, c) < 120) { /* will not leave its post */ }
    } else {
      const dToPlayer = dist(c, G.player);
      if (dToPlayer > wantDist + 20) {
        const a = Math.atan2(G.player.y - c.y + 8, G.player.x - c.x);
        const sp = 130;
        const nx = c.x + Math.cos(a) * sp * dt, ny = c.y + Math.sin(a) * sp * dt;
        const cc = W.collide(G.zone, nx, ny, c.radius); c.x = cc.x; c.y = cc.y;
        c.fx = Math.cos(a); c.fy = Math.sin(a); c.phase += (sp / 18) * dt; c.speed = sp;
      } else c.speed = 0;
    }
    // The companion fights only in the turn-based line, not on the road.
    if (c.action === 'cast') { c.actionT = (c.actionT || 0) + dt; if (c.actionT > 1) { c.action = ''; c.actionT = 0; } }
  }

  // ---------------------------------------------------------------- projectiles
  function updateProjectiles(dt) {
    for (let i = G.projectiles.length - 1; i >= 0; i--) {
      const p = G.projectiles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (!p.friendly && dist(p, G.player) < 22) {
        damagePlayer(p.dmg, { angle: Math.atan2(p.vy, p.vx) });
        E.burst(p.x, p.y, 10, { col: '#a6e6ff', speed: 80, glow: true }); G.projectiles.splice(i, 1); continue;
      }
      if (p.friendly) {
        for (const en of G.enemies) if (!en.dead && dist(p, en) < en.radius + 10) { damageEnemy(en, p.dmg, {}); G.projectiles.splice(i, 1); break; }
      }
      if (p.life <= 0) G.projectiles.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- npc ambient
  function updateNPCs(dt) {
    for (const n of G.npcs.concat(G.crowd)) {
      n.timer -= dt;
      if (n.wander && n.timer <= 0 && !n.talking) {
        n.timer = rand(2.4, 6);
        const a = Math.random() * TAU, r = Math.random() * n.wander * 26;
        n.target = [n.home[0] + Math.cos(a) * r, n.home[1] + Math.sin(a) * r];
      }
      const p = G.player;
      if (n.target) {
        const dx = n.target[0] - n.x, dy = n.target[1] - n.y, d = Math.hypot(dx, dy);
        if (d < 4) { n.target = null; n.targetA = null; }
        else n.targetA = Math.atan2(dy, dx);
      }
      // Wanderers ease in and out and turn along their own path.
      const want = n.targetA == null ? 0 : 42;
      n.vel = stepToward(n.vel || 0, want, (want > (n.vel || 0) ? 120 : 190) * dt);
      if (n.vel > .5 && n.targetA != null) {
        const step = n.vel * dt;
        n.x += Math.cos(n.targetA) * step; n.y += Math.sin(n.targetA) * step;
        n.phase += step / 18;
        n.faceA = turnToward(n.faceA == null ? n.targetA : n.faceA, n.targetA, 9, dt);
      } else if (!n.wander && p && dist(n, p) < 130) {
        // People turn to look at you when you come close.
        const a = Math.atan2(p.y - n.y, p.x - n.x);
        n.faceA = turnToward(n.faceA == null ? a : n.faceA, a, 4.5, dt);
      }
      n.speed = n.vel || 0;
      n.fx = Math.cos(n.faceA == null ? Math.PI / 2 : n.faceA);
      n.fy = Math.sin(n.faceA == null ? Math.PI / 2 : n.faceA);
      if (p && dist(n, p) < 110) { n.showName = true; } else n.showName = false;
      n.interactGlow = p && dist(n, p) < 78 && G.mode === 'play';
    }
    // quest markers
    for (const n of G.npcs) {
      n.questMark = null;
      if (n.npcId === 'lyra' && (!G.quests.mq || G.quests.mq.stage <= 1 || (G.quests.mq && G.quests.mq.stage === 4))) n.questMark = 'main';
      if (n.npcId === 'harrow' && G.flags.need_gate && !G.flags.gate_open) n.questMark = 'main';
      if (n.npcId === 'kaelen' && G.flags.mq_stage >= 2 && G.flags.mq_stage < 5) n.questMark = 'main';
      if (n.npcId === 'rooke' && (!G.flags.rooke_boots || (G.flags.boots_delivered && !G.flags.boots_returned))) n.questMark = 'side';
      if (n.npcId === 'hetty' && (!G.flags.hetty_crates || G.flags.crates_heard && !G.flags.hetty_paid)) n.questMark = 'side';
      if (n.npcId === 'sable' && (!G.flags.studio_met || G.flags.stones_done && !G.flags.stones_rewarded)) n.questMark = 'side';
      if (n.npcId === 'orla' && G.inv.boots) n.questMark = 'side';
      if (n.npcId === 'vane' && G.flags.crates_heard && !G.flags.vane_told) n.questMark = 'main';
    }
  }

  // ---------------------------------------------------------------- interaction
  function npcNear() {
    let best = null, bd = 78;
    for (const n of G.npcs.concat(G.crowd)) {
      const d = dist(n, G.player);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function interactTarget() {
    if (!G.zone) return null;
    const npc = npcNear();
    const it = W.nearest(G.zone, G.player.x, G.player.y, 84);
    if (npc && (!it || dist(npc, G.player) < 78)) return { kind: 'npc', npc };
    return it;
  }

  function interact() {
    if (G.mode !== 'play') return;
    if (G.net.role === 'guest' && G.net.connected) { toast('Your friend speaks for this Reach. Stay close; you share the road and the fight.', 'voice'); return; }
    const t = interactTarget();
    if (!t) { toast('Nothing within reach.', 'voice'); return; }
    if (t.kind === 'npc') { openNPC(t.npc); return; }
    if (G.net.role === 'guest') { toast('In your friend\'s world, only they can speak for the Reach.', 'voice'); }
    switch (t.kind) {
      case 'pickup': takePickup(t); break;
      case 'lamp': restAt(t); break;
      case 'gate': useGate(t); break;
      case 'bench': if (RES.UI) RES.UI.open('craft'); break;
      case 'notice': if (RES.UI) RES.UI.open('codex'); break;
      case 'sign': toast(t.data.text || 'A weathered sign.', 'voice'); break;
      case 'stone': knockStone(t); break;
      case 'crates': listenCrates(t); break;
      case 'coil': takeCoil(t); break;
      case 'bossgate': tryBoss(t); break;
      case 'shade': toast('A cold spot in the grass. The Hush is thin here.', 'voice'); E.screenFlash(140, 160, 190, .18, .5); break;
      default: toast('Nothing happens.', 'voice');
    }
  }

  function openNPC(npc) {
    if (!npc) return;
    if (!Number.isFinite(npc.x) && Array.isArray(npc.pos)) { npc.x = npc.pos[0]; npc.y = npc.pos[1]; }
    if (npc.kind === 'crowd') {
      toast(npc.lines[(Math.random() * npc.lines.length) | 0], 'voice');
      delete npc.target;
      return;
    }
    const tree = C.DIALOGUES[npc.tree];
    if (!tree) { toast(npc.name + ' has nothing to say.', 'voice'); return; }
    if (npc.tree === 'rooke' && G.flags.boots_delivered) G.flags.boots_returned = 1;
    const start = typeof tree.start === 'function' ? tree.start(g) : 'first';
    G.dialogue = { tree: npc.tree, node: start, npc, typed: 0, history: [] };
    G.prevMode = G.mode; G.mode = 'dialogue';
    npc.talking = true;
    const node = tree.nodes[start];
    enterNode(node, start);
    E.cameraTo((npc.x + G.player.x) / 2, (npc.y + G.player.y) / 2 - 30, 1.32);
    if (RES.UI) RES.UI.openDialogue(npc, node);
    save();
  }

  function enterNode(node, id) {
    if (!node) return;
    // small authored rewards attached to nodes
    if (G.dialogue && G.dialogue.tree === 'rooke' && id === 'boots_done' && !G.flags.rooke_thanks) {
      G.flags.rooke_thanks = 1; giveItem('tonic', 2);
    }
    if (G.dialogue && G.dialogue.tree === 'finale' && id === 'save') G.flags.finale_choice = 'save';
    if (node.effect) node.effect(g);
  }

  function nodeText(node) { return typeof node.text === 'function' ? node.text(g) : node.text; }

  function availableChoices(node) {
    if (!node || !node.choices) return [];
    return node.choices.filter(c => !c.if || c.if(g));
  }

  function choose(i) {
    if (!G.dialogue) return;
    const tree = C.DIALOGUES[G.dialogue.tree], node = tree.nodes[G.dialogue.node];
    const choices = availableChoices(node);
    const c = choices[i];
    if (!c) return;
    if (c.do) c.do(g);
    sfx('ui');
    if (c.to === null || c.to === undefined) { endDialogue(); return; }
    const next = tree.nodes[c.to];
    if (!next) { endDialogue(); return; }
    G.dialogue.node = c.to;
    enterNode(next, c.to);
    if (RES.UI) RES.UI.openDialogue(G.dialogue.npc, next);
    save();
  }

  function advance() {
    if (!G.dialogue) return;
    const tree = C.DIALOGUES[G.dialogue.tree], node = tree.nodes[G.dialogue.node];
    if (node.choices && availableChoices(node).length) return;
    if (node.next === null) { endDialogue(); return; }
    let nid = typeof node.next === 'function' ? node.next(g) : node.next;
    if (!nid) { endDialogue(); return; }
    const next = tree.nodes[nid];
    if (!next) { endDialogue(); return; }
    G.dialogue.node = nid;
    enterNode(next, nid);
    if (RES.UI) RES.UI.openDialogue(G.dialogue.npc, next);
  }

  function endDialogue() {
    const wasFinale = G.dialogue && G.dialogue.tree === 'finale';
    G.mode = 'play';
    if (G.dialogue && G.dialogue.npc) G.dialogue.npc.talking = false;
    G.dialogue = null;
    E.cameraTo(G.player.x, G.player.y - 30, 1.05);
    if (RES.UI) RES.UI.closeDialogue();
    if (wasFinale) {
      let key = 'save';
      if (G.flags.ending_consortium) key = 'consortium';
      else if (G.flags.ending_rite) key = 'rite';
      else if (G.flags.finale_choice === 'save') key = 'save';
      endGame(key);
    }
    save();
  }

  // ---------------------------------------------------------------- world actions
  function restAt(t) {
    const p = G.player;
    p.hp = p.maxHp; p.voice = p.maxVoice; p.stamina = p.maxStamina;
    p.usedUnbroken = 0;
    if (G.skills.h_watch) { p.inv.tonic = (p.inv.tonic || 0) + 1; }
    G.lastLamp = { zone: G.zoneKey, x: t.x, y: t.y + 26 };
    G.world.tod = .3; G.world.day++;
    for (const en of G.enemies) { if (!en.boss && !en.dead) { en.hp = en.maxHp; en.state = 'idle'; en.poise = en.maxPoise; } }
    for (const it of G.zone.interact) { if (it.kind === 'pickup') { it.taken = false; delete G.world.taken[G.zoneKey + ':' + it.data.pos.join(',')]; } }
    E.screenFlash(255, 240, 200, .3, .9); E.shake(.1, .3);
    sfx('heal');
    toast('You rest until dawn. The lamp is warm.', 'good');
    if (RES.UI) RES.UI.fade(false);
    save();
  }

  function useGate(t) {
    const gd = t.data;
    if (gd.to === 'grove' && !G.flags.grove_open && G.flags.stones_done && G.flags.stones_rewarded) {
      G.flags.grove_open = 1;
      if (!G.unlocked.includes('grove')) G.unlocked.push('grove');
    }
    if (gd.need && !G.flags[gd.need]) { toast(gd.lockedText || 'Locked.', 'bad'); sfx('ui'); return; }
    if (gd.to === 'deepgrove' && !G.flags.deepgrove_open) { G.flags.deepgrove_open = 1; }
    travel(gd.to, gd.tx, gd.ty);
  }

  function takePickup(t) {
    if (t.taken) return;
    t.taken = true;
    const id = t.data.item, n = (t.data.n || 1) * (G.skills.h_forager ? 2 : 1);
    const key = G.zoneKey + ':' + t.data.pos.join(',');
    G.world.taken[key] = G.world.day + (t.data.respawn || 3);
    giveItem(id, n);
    E.burst(t.x, t.y - 20, 12, { col: '#ffd98a', speed: 70, glow: true, up: 30 });
    sfx('pickup');
    save();
  }

  function knockStone(t) {
    if (!G.quests.stones || G.quests.stones.done) { toast('The stone gives a low note and is silent.', 'voice'); return; }
    const order = C.STONES.order;
    G.stoneProgress = G.stoneProgress || [];
    const n = t.data.n;
    const expected = order[G.stoneProgress.length];
    sfx('song', 'root');
    E.shockwave(t.x, t.y, 6, 80, '#c0a6ff', .7, 3);
    E.noteFx(t.x, t.y - 30, '#c0a6ff');
    if (n === expected) {
      G.stoneProgress.push(n);
      toast('The stone answers: ' + n + '.', 'good');
      if (G.stoneProgress.length === order.length) {
        G.flags.stones_done = 1;
        stageQuest('stones', 1);
        toast('The whole flock sounds at once, and the grass lies flat.', 'gold');
        E.shake(.35, .8); E.screenFlash(200, 180, 255, .3, 1);
        for (const st of C.STONES.list) E.shockwave(st.pos[0], st.pos[1], 8, 150, '#c0a6ff', 1.2, 3);
        addXp(100); save();
      }
    } else {
      G.stoneProgress = [];
      toast('The flock goes quiet. Start again: three, one, five, two, four.', 'bad');
      E.shake(.15, .2);
    }
  }

  function listenCrates(t) {
    if (!G.quests.crates || G.flags.crates_heard) { toast('The crates are silent. Whatever was in them is somewhere else now.', 'voice'); return; }
    G.flags.crates_heard = 1;
    stageQuest('crates', 1);
    toast('Through the wood, very small: "...Annet Sowerby. Six years old."', 'voice');
    E.screenFlash(150, 180, 200, .2, .8);
    sfx('tell');
    save();
  }

  function takeCoil(t) {
    if (G.flags.coil_taken) { toast('The bench is empty.', 'voice'); return; }
    G.flags.coil_taken = 1;
    giveItem('coil', 1);
    stageQuest('mq', 4);
    t.disabled = true;
    toast('The reverse-phase coil. It sings against the lamp.', 'gold');
    E.burst(t.x, t.y - 30, 30, { col: '#8ee6d2', speed: 100, glow: true, life: 1.2 });
    E.shockwave(t.x, t.y, 10, 140, '#8ee6d2', .8, 3);
    save();
  }

  function tryBoss(t) {
    if (G.flags.boss_down) { toast('The Casing is quiet. Only the wind through the brass.', 'voice'); return; }
    if (!G.flags.coil_done) { toast(t.data.lockedText || 'The roots hold the way shut.', 'bad'); return; }
    startBoss();
  }

  function startBoss() {
    if (G.bossActive || G.battle) return;
    G.bossActive = true; G.bossBar = true;
    const z = G.zone;
    if (z.roots) { z.roots.disabled = true; z.roots.alpha = 0; }
    z.colliders = z.colliders.filter(c => c.kind !== 'roots');
    const en = makeEnemy('wearer', 1100, 700);
    en.boss = true; en.hp = en.maxHp = 620 + (G.player.level - 1) * 48;
    en.name = 'The Wearer';
    G.enemies.push(en); G.boss = en;
    E.shake(.6, 1); E.screenFlash(160, 220, 200, .35, 1); sfx('boss');
    if (RES.UI) { RES.UI.cinema(true); }
    toast('The Wearer is here. It has been practising your voice.', 'bad');
    startBattle([en], { boss: true });
  }

  function endGame(key) {
    const end = C.ENDINGS[key] || C.ENDINGS.save;
    G.mode = 'ending'; G.flags.ended = key;
    if (G.quests.mq) G.quests.mq.done = true;
    save();
    if (RES.UI) RES.UI.ending(end, key);
  }

  // ---------------------------------------------------------------- crafting & skills
  function craft(recipeId) {
    const r = C.RECIPES.find(x => x.id === recipeId);
    if (!r) return false;
    if (G.net.role === 'guest') { toast('Only the host can work the bench.', 'voice'); return false; }
    const nearBench = G.zoneKey === C.BENCH.zone && Math.hypot(G.player.x - C.BENCH.pos[0], G.player.y - C.BENCH.pos[1]) < 200;
    const field = !!G.skills.h_field && r.kind === 'use';
    if (!nearBench && !field) { toast('You need the tannery bench — or the Fieldcraft skill for salves.', 'bad'); return false; }
    for (const [id, n] of r.mats) if (!hasItem(id, n)) { toast('You lack ' + item(id).name + '.', 'bad'); return false; }
    for (const [id, n] of r.mats) takeItem(id, n);
    giveItem(r.out[0], r.out[1]);
    sfx('banner'); E.screenFlash(255, 220, 160, .12, .4);
    toast('Made: ' + item(r.out[0]).name + ' ×' + r.out[1], 'gold');
    save(); return true;
  }

  function learnSkill(id) {
    const s = C.SKILLS[id];
    if (!s || G.skills[id]) return false;
    if (G.player.points <= 0) { toast('No skill points. Level up, or find a teacher.', 'bad'); return false; }
    for (const req of s.req) if (!G.skills[req]) { toast('That path is not open yet.', 'bad'); return false; }
    const branchTaken = Object.keys(C.SKILLS).filter(k => C.SKILLS[k].branch === s.branch && G.skills[k]);
    if (branchTaken.length && s.tier > Math.max(...branchTaken.map(k => C.SKILLS[k].tier)) + 1 && !s.req.every(r => G.skills[r])) { toast('Take the path in order.', 'bad'); return false; }
    G.skills[id] = 1; G.player.points--;
    toast('Learned: ' + s.name, 'gold'); sfx('banner');
    E.screenFlash(255, 220, 160, .15, .5);
    if (id === 's_breath') { G.player.maxVoice += 30; G.player.voice += 30; }
    if (id === 'h_lamp') G.player.lamp = true;
    if (RES.UI) RES.UI.refreshHUD();
    save(); return true;
  }

  function equipItem(id) {
    const it = item(id);
    if (it.kind === 'weapon') { G.equip.weapon = id; G.player.weapon = id; toast('Equipped ' + it.name, 'good'); }
    else if (it.kind === 'armor') {
      if (it.slot === 'off') G.equip.off = id; else G.equip.armor = id;
      G.player.weaponOff = G.equip.off ? 'buckler' : null;
      toast('Wearing ' + it.name, 'good');
    } else if (it.kind === 'ward') { G.equip.charm = id; toast('Wearing ' + it.name, 'good'); }
    sfx('ui'); save();
  }

  function useItem(id) {
    const it = item(id);
    if (!it || !hasItem(id)) return;
    if (it.heal) { G.player.hp = Math.min(G.player.maxHp, G.player.hp + it.heal); E.floatText(G.player.x, G.player.y - 80, '+' + it.heal, '#b6e59a', 'heal'); takeItem(id, 1); sfx('heal'); }
    else if (it.voice) { G.player.voice = Math.min(G.player.maxVoice, G.player.voice + it.voice); E.floatText(G.player.x, G.player.y - 80, '+' + it.voice + ' voice', '#8ee6d2', 'heal'); takeItem(id, 1); sfx('heal'); }
    else if (id === 'lure') {
      G.lure = { x: G.player.x, y: G.player.y, t: 14 };
      takeItem(id, 1); toast('The reed lies where it lands and begins to sing.', 'voice');
      for (const en of G.enemies) if (!en.dead && dist(en, G.player) < 500) { en.state = 'idle'; en.x = lerp(en.x, G.lure.x, .25); en.y = lerp(en.y, G.lure.y, .25); }
      sfx('song', 'root');
    } else if (id === 'whistle') {
      G.ward = 30; takeItem(id, 1); toast('The whistle keeps the Hush off for a while.', 'good'); sfx('song', 'root');
    } else if (id === 'sap_list') {
      if (RES.UI) RES.UI.sapChoice();
    } else toast(it.desc || 'Nothing happens.', 'voice');
    if (RES.UI) RES.UI.refreshHUD();
    save();
  }

  function resolveSap(choice) {
    if (!hasItem('sap_list')) return;
    takeItem('sap_list', 1);
    G.flags.sap_done = 1; finishQuest('sap');
    if (choice === 'burn') {
      G.flags.sap_burned = 1; G.player.points += 1;
      toast('You burn the list in the tannery fire. One more choice of your own.', 'good');
      E.screenFlash(255, 170, 90, .2, .8); sfx('heal');
    } else {
      G.player.gold += 80; G.affinity.vosk = (G.affinity.vosk || 0) + 2;
      G.flags.sap_given = 1;
      toast('The Inquisitor pays you 80 sovereigns and does not write your name down.', 'bad');
      sfx('ui');
    }
    if (RES.UI) { RES.UI.closeSap(); RES.UI.refreshHUD(); }
    save();
  }

  // ---------------------------------------------------------------- camera & actors
  function cameraUpdate(dt) {
    if (G.mode === 'battle' && G.battle) {
      const b = G.battle;
      let cx = 0, cy = 0, n = 0;
      for (const c of b.all) { cx += c.pos.x; cy += c.pos.y; n++; }
      const narrow = E.view && E.view.cssW < 720;
      E.cameraTo(cx / Math.max(1, n), cy / Math.max(1, n) - 54, narrow ? .92 : 1.26);
      return;
    }
    if (G.mode === 'title') {
      G.titleTimer += dt;
      const t = G.titleTimer * .06;
      const cx = 1500 + Math.sin(t) * 260, cy = 980 + Math.cos(t * .7) * 120;
      E.cameraTo(cx, cy, 1.12 + Math.sin(t * .4) * .04);
      return;
    }
    if (!G.player) return;
    if (G.mode === 'dialogue' || G.mode === 'menu') return;
    const p = G.player;
    const aimLead = 0;
    let tx = p.x + G.aim.x * 18, ty = p.y - 30 + G.aim.y * 12;
    if (G.lockTarget && !G.lockTarget.dead) { tx = lerp(p.x, G.lockTarget.x, .35); ty = lerp(p.y, G.lockTarget.y, .35) - 40; }
    if (G.boss && !G.boss.dead) { tx = lerp(p.x, G.boss.x, .22); ty = lerp(p.y, G.boss.y, .2) - 30; }
    E.cameraTo(tx, ty, G.lockTarget ? 1.08 : 1.02);
  }

  function updatePlayer(dt) {
    const p = G.player;
    if (!p || p.dead) return;
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.parryT = Math.max(0, p.parryT - dt);
    p.riposteT = Math.max(0, p.riposteT - dt);
    p.ward = Math.max(0, p.ward - dt);
    p.comboT = Math.max(0, p.comboT - dt); if (p.comboT <= 0) p.combo = 0;
    for (const k in p.cooldowns) p.cooldowns[k] = Math.max(0, p.cooldowns[k] - dt);
    // stamina
    if (!p.guarding) p.staminaDelay = Math.max(0, p.staminaDelay - dt);
    if (p.staminaDelay <= 0) p.stamina = Math.min(p.maxStamina, p.stamina + (G.skills.h_second ? 34 : 20) * dt);
    p.voice = Math.min(p.maxVoice, p.voice + 1.1 * dt);
    if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
    // action
    if (p.action) {
      p.actionT += dt / p.actionDur;
      if (p.action === 'cast' && !p.hitDone && p.actionT > .46) { p.hitDone = true; resolveSong(p.castSong); }
      if ((p.action.startsWith('light') || p.action === 'heavy') && !p.hitDone && p.actionT > (p.action === 'heavy' ? .5 : .4)) { p.hitDone = true; doHit(p.action === 'heavy'); }
      if (p.actionT >= 1) { p.action = ''; p.actionT = 0; p.castSong = null; }
    }
    if (p.hitstun > 0) { p.hitstun -= dt; return; }
    // dodge
    if (p.dodging > 0) {
      p.dodging -= dt;
      const sp = 430 * (G.skills.h_nine ? 1.1 : 1);
      const nx = p.x + p.dodgeDir[0] * sp * dt, ny = p.y + p.dodgeDir[1] * sp * dt;
      const c = W.collide(G.zone, nx, ny, p.radius); p.x = c.x; p.y = c.y;
      if (Math.random() < .4) E.dust(p.x, p.y, 1);
      return;
    }
    // input movement
    const inp = G.input;
    let mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    let my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    const len = Math.hypot(mx, my);
    const moving = len > 0;
    let sp = 172 * (C.CALLINGS[p.callingId] ? C.CALLINGS[p.callingId].speed : 1) * (G.skills.h_step ? 1.15 : 1);
    if (p.guarding) sp *= .45;
    if (p.action) sp *= p.action === 'cast' ? .18 : .5;
    const water = W.waterAt(G.zone, p.x, p.y);
    sp *= water;
    if (moving) { mx /= len; my /= len; p.moveA = Math.atan2(my, mx); }
    // Weight: ease into a walk and back out of one, so starts, stops and turns carry.
    const target = moving ? sp : 0;
    p.vel = stepToward(p.vel || 0, target, (target > (p.vel || 0) ? 980 : 1320) * dt);
    const step = p.vel * dt;
    if (step > .2) {
      const vx = Math.cos(p.moveA) * step, vy = Math.sin(p.moveA) * step;
      const c = W.collide(G.zone, p.x + vx, p.y + vy, p.radius);
      const moved = Math.hypot(c.x - p.x, c.y - p.y);
      p.x = c.x; p.y = c.y;
      if (moved < Math.hypot(vx, vy) * .4) p.vel *= .45; // a shoulder against a wall
      p.phase += step / 18;
      if (water < 1 && Math.random() < dt * 8) E.addParticle({ x: p.x + rand(-8, 8), y: p.y - 2, vx: rand(-30, 30), vy: rand(-30, -5), life: .5, max: .5, size: 2, col: 'rgba(180,230,220,.6)', type: 'dot', grav: 60 });
    }
    p.speed = p.vel;
    // The aim still calls attacks, songs and lock-on; the body faces where it walks.
    const ang = aimAngle();
    G.aim.x = Math.cos(ang); G.aim.y = Math.sin(ang);
    const faceAim = !moving || !!p.action || p.guarding;
    p.faceA = turnToward(p.faceA == null ? ang : p.faceA, faceAim ? ang : p.moveA, 14, dt);
    p.fx = Math.cos(p.faceA); p.fy = Math.sin(p.faceA);
    // guard held
    const guardIn = !!inp.guard && p.stamina > 0 && !p.action;
    if (guardIn && !p.guarding) faceAimNow();
    p.guarding = guardIn;
    if (p.guarding) { p.stamina -= 6 * dt; p.staminaDelay = .4; }
    // footsteps
    if (p.speed > 20) {
      p.stepT = (p.stepT || 0) + dt;
      const interval = p.speed > 240 ? .24 : .36;
      if (p.stepT > interval) { p.stepT = 0; sfx('step', water < 1 ? 'water' : G.zoneKey === 'oakhaven' ? 'stone' : 'grass'); E.dust(p.x, p.y, 1, water < 1 ? 'rgba(170,220,210,.4)' : 'rgba(180,165,130,.3)'); }
    }
    // interact
    if (inp.interact) { interact(); inp.interact = false; }
  }

  function startDodge() {
    const p = G.player;
    if (!p || p.dead || p.action || p.dodging > 0) return;
    const cost = G.skills.h_nine ? 16 : 23;
    if (p.stamina < cost) { toast('Not enough breath to roll.', 'bad'); return; }
    p.stamina -= cost; p.staminaDelay = .7;
    let mx = (G.input.right ? 1 : 0) - (G.input.left ? 1 : 0);
    let my = (G.input.down ? 1 : 0) - (G.input.up ? 1 : 0);
    if (!mx && !my) { const a = aimAngle(); mx = Math.cos(a); my = Math.sin(a); }
    const l = Math.hypot(mx, my) || 1;
    p.dodgeDir = [mx / l, my / l]; p.dodging = .30; p.parryT = 0;
    p.fx = p.dodgeDir[0]; p.fy = p.dodgeDir[1];
    p.faceA = Math.atan2(p.dodgeDir[1], p.dodgeDir[0]);
    sfx('swing'); E.dust(p.x, p.y, 6);
  }

  function setGuard(v) {
    const p = G.player;
    if (!p || p.dead) return;
    if (v && !p.guarding) { faceAimNow(); p.parryT = .2; p.guarding = true; sfx('ui'); }
    if (!v) p.guarding = false;
  }

  function toggleLock() {
    const p = G.player;
    const targets = G.enemies.filter(e => !e.dead && dist(e, p) < 340);
    if (!targets.length) { G.lockTarget = null; toast('Nothing to lock onto.', 'voice'); return; }
    targets.sort((a, b) => dist(a, p) - dist(b, p));
    if (!G.lockTarget) { G.lockTarget = targets[0]; }
    else { const i = targets.indexOf(G.lockTarget); G.lockTarget = targets[(i + 1) % targets.length]; }
    sfx('ui');
    if (RES.UI) RES.UI.refreshHUD();
  }

  function companionCommand(which) {
    if (!G.companion) { toast('You travel alone.', 'voice'); return; }
    if (G.companion.hp <= 0) { toast(G.companion.name + ' is down.', 'bad'); return; }
    if (which === 'ability') {
      if (G.companion.id === 'lyra') {
        if (G.companion.cds.ability > 0) { toast('She is still holding the note.', 'voice'); return; }
        G.companion.cds.ability = 12;
        G.player.hp = Math.min(G.player.maxHp, G.player.hp + 45);
        G.companion.action = 'cast'; G.companion.actionT = 0;
        E.shockwave(G.player.x, G.player.y, 10, 120, '#8ee6d2', .8, 3);
        E.floatText(G.player.x, G.player.y - 80, '+45', '#b6e59a', 'heal');
        sfx('heal'); toast('Lyra holds the tending note.', 'voice');
      } else {
        const t = G.lockTarget && !G.lockTarget.dead ? G.lockTarget : G.enemies.filter(e => !e.dead).sort((a, b) => dist(a, G.player) - dist(b, G.player))[0];
        if (!t) { toast('Nothing within reach.', 'voice'); return; }
        if (G.companion.cds.ability > 0) { toast('Kaelen is still drawing.', 'voice'); return; }
        G.companion.cds.ability = 9;
        const a = Math.atan2(t.y - G.companion.y, t.x - G.companion.x);
        G.companion.x = t.x - Math.cos(a) * 36; G.companion.y = t.y - Math.sin(a) * 36;
        damageEnemy(t, 46 + G.player.level * 3, { heavy: true });
        t.staggerT = 2.4; t.state = 'stagger'; t.atk = null;
        E.slash(t.x, t.y - 40, a, 60, 1.6, '#9ff5e4', .3, 12);
        E.shockwave(t.x, t.y, 10, 110, '#9ff5e4', .6, 3);
        sfx('parry'); toast('Kaelen uses the Dissonant Blade.', 'voice');
      }
    } else {
      G.companion.mode = G.companion.mode === 'follow' ? 'wait' : 'follow';
      toast(G.companion.name + (G.companion.mode === 'wait' ? ' will wait here.' : ' follows.'), 'voice');
    }
    if (RES.UI) RES.UI.refreshHUD();
  }

  // ================================================================
  //  TURN-BASED BATTLE — Final Fantasy bones, painted in the Reach.
  //  Exploration stays live; contact opens a command battle on a
  //  close, y-sorted stage. Party, songs, items, guard, flee, boss.
  // ================================================================
  const BATTLE_LAYOUT = {
    party: [[94, 22], [148, -42]],
    enemy: [[-96, 14], [-152, -50], [-62, -82], [-158, 74]],
  };
  // Battles are staged on open ground, not wherever a doorway happens to be.
  const BATTLE_STAGE = {
    oakhaven: [1500, 1870], reach: [1900, 1510], depot: [800, 600], grove: [1600, 1320], deepgrove: [1200, 1100],
  };
  const ABILITY = {
    blade: ['glass_cut', 'Glass Cut'], cantor: ['tending_chorus', 'Tending Chorus'], corsair: ['dissonant_slash', 'Riposte'],
    archivist: ['dissonant_slash', 'Read the Name'], penitent: ['dissonant_slash', 'Glass-Fire'], quarry: ['dissonant_slash', 'Quarry Blow'],
  };

  function makePartyMember() {
    const p = G.player;
    const call = C.CALLINGS[p.callingId] || C.CALLINGS.blade;
    const ab = ABILITY[p.callingId] || ABILITY.blade;
    return {
      side: 'party', id: 'p_player', role: 'player', isPlayer: true, name: G.name,
      look: p.look, weapon: p.weapon, level: p.level,
      hp: Math.max(0, p.hp), maxHp: p.maxHp, voice: p.voice, maxVoice: p.maxVoice,
      atk: Math.round(weaponDef().dmg * 1.35 + p.level * 2.4),
      def: armorDef().def || 0, spd: Math.round(86 + (call.speed || 1) * 24),
      alive: p.hp > 0, guard: 0, ward: 0, hurtT: 0,
      songs: Object.keys(SONGS).filter(songUnlocked), ability: ab[0], abilityName: ab[1],
      pos: { x: p.x + BATTLE_LAYOUT.party[0][0], y: p.y + BATTLE_LAYOUT.party[0][1], bx: p.x + BATTLE_LAYOUT.party[0][0], by: p.y + BATTLE_LAYOUT.party[0][1] },
      height: 96, seed: 1,
    };
  }

  function startBattle(worldEnemies, opts) {
    if (!G.player || G.player.dead || G.battle) return false;
    const o = opts || {};
    const group = (worldEnemies || []).filter(e => e && !e.dead).slice(0, 4);
    if (!group.length) return false;
    const p = G.player;
    const boss = !!group.find(e => e.boss);
    const party = [makePartyMember()];
    if (G.companion && G.companion.hp > 0) {
      const c = G.companion;
      const pl = BATTLE_LAYOUT.party[1];
      party.push({
        side: 'party', id: 'p_comp', role: 'companion', name: c.name, look: c.look, weapon: c.weapon,
        level: p.level, hp: c.hp, maxHp: c.maxHp, voice: c.voice || 40, maxVoice: c.maxVoice || 40,
        atk: Math.round((c.id === 'kaelen' ? 24 : 13) + p.level * 2.2), def: c.id === 'kaelen' ? 10 : 5,
        spd: Math.round(c.id === 'kaelen' ? 104 : 96), alive: c.hp > 0, guard: 0, ward: 0, hurtT: 0,
        songs: [], ability: c.id === 'lyra' ? 'tending_chorus' : 'dissonant_slash', abilityName: c.id === 'lyra' ? 'Tending Chorus' : 'Dissonant Blade',
        pos: { x: p.x + pl[0], y: p.y + pl[1], bx: p.x + pl[0], by: p.y + pl[1] }, height: 96, seed: 3,
      });
    }
    const foes = group.map((en, i) => {
      const d = C.ENEMIES[en.type] || C.ENEMIES.hound;
      const lay = BATTLE_LAYOUT.enemy[i % BATTLE_LAYOUT.enemy.length];
      const hp = en.boss ? Math.min(en.maxHp, 500 + p.level * 42) : en.hp;
      return {
        side: 'enemy', id: 'f' + i, name: en.name || d.name, type: en.type, look: d.look, scale: en.scale || 1,
        hp, maxHp: hp, atk: Math.round(d.dmg * (en.boss ? 1.25 : 1)), def: Math.round(d.poise * .16),
        spd: Math.round(46 + d.speed * .4), alive: true, guard: 0, ward: 0, hurtT: 0, seed: en.seed + 17,
        boss: !!en.boss, worldRef: en, pos: { x: p.x + lay[0], y: p.y + lay[1], bx: p.x + lay[0], by: p.y + lay[1] }, height: d.height,
        phase2: false, intent: null,
      };
    });
    const stage = BATTLE_STAGE[G.zoneKey] || [p.x, p.y];
    party.forEach((c, i) => {
      const lay = BATTLE_LAYOUT.party[Math.min(i, BATTLE_LAYOUT.party.length - 1)];
      c.pos = { x: stage[0] + lay[0], y: stage[1] + lay[1], bx: stage[0] + lay[0], by: stage[1] + lay[1] };
    });
    foes.forEach((c, i) => {
      const lay = BATTLE_LAYOUT.enemy[i % BATTLE_LAYOUT.enemy.length];
      c.pos = { x: stage[0] + lay[0], y: stage[1] + lay[1], bx: stage[0] + lay[0], by: stage[1] + lay[1] };
    });
    G.battle = {
      party, foes, all: party.concat(foes), round: 1, queue: [], turn: 0, phase: 'intro', t: 0,
      active: null, anim: null, log: [], pending: null, boss, encounter: group, result: null,
      saved: { x: p.x, y: p.y, zone: G.zoneKey }, stage, started: Date.now(), notice: '',
    };
    G.mode = 'battle'; G.lockTarget = null; G.encounterCd = 2;
    p.action = ''; p.guarding = false; p.speed = 0; p.vel = 0;
    if (G.companion) { G.companion.action = ''; G.companion.speed = 0; }
    rollBattleQueue(G.battle);
    E.audio.init();
    E.screenFlash(255, 236, 196, .18, .7);
    E.shake(boss ? .45 : .18, boss ? .8 : .35);
    E.cameraTo(stage[0] + 8, stage[1] - 42, (E.view && E.view.cssW < 720) ? .92 : 1.26, true);
    sfx(boss ? 'boss' : 'tell');
    G.battle.log.push(boss ? 'The Wearer turns toward you. It has been practising.' : 'Cacophony. The air goes tight and bright.');
    G.battle.log.push('Round 1 — choose your opening.');
    if (RES.UI) { RES.UI.battleStart(G.battle); RES.UI.refreshHUD(); }
    return true;
  }

  function rollBattleQueue(b) {
    const alive = b.all.filter(c => c.alive);
    alive.sort((a, c) => (c.spd + Math.random() * 12) - (a.spd + Math.random() * 12));
    b.queue = alive; b.turn = 0;
  }

  function beginBattleTurn(b) {
    if (!b || b.phase === 'victory' || b.phase === 'defeat' || b.phase === 'fled') return;
    if (!b.all.some(c => c.alive)) return;
    let guard = 0;
    while (guard++ < 12) {
      if (b.turn >= b.queue.length) { b.round++; b.queue = b.queue.filter(c => c.alive); if (!b.queue.length) rollBattleQueue(b); else { b.queue = b.all.filter(c => c.alive); b.queue.sort((a, c) => c.spd - a.spd); b.turn = 0; } b.log.push('Round ' + b.round + '.'); }
      if (b.turn >= b.queue.length) { b.turn = 0; continue; }
      const a = b.queue[b.turn];
      if (a && a.alive) { b.active = a; a.guard = Math.max(0, a.guard || 0); a.ward = Math.max(0, (a.ward || 0) - 1); break; }
      b.turn++;
    }
    if (!b.active || !b.active.alive) return;
    b.active.guard = 0;
    b.active.hurtT = 0;
    if (b.active.side === 'party') {
      b.phase = 'command'; b.t = 0; b.pending = null;
      b.notice = b.active.isPlayer ? 'Your turn.' : b.active.name + '\'s turn.';
      if (RES.UI) RES.UI.battleCommand(b.active);
    } else {
      b.phase = 'think'; b.t = 0; b.active.action = enemyActionFor(b.active, b);
      b.notice = b.active.name + ' is ' + b.active.action.foretell + '.';
      if (RES.UI) RES.UI.battleRefresh();
    }
  }

  function enemyActionFor(c, b) {
    const alive = b.party.filter(p => p.alive);
    const target = alive[(Math.random() * alive.length) | 0] || b.party[0];
    const act = { kind: 'enemy', target, aoe: false, mult: 1, drain: 0, label: 'strikes', foretell: 'gathering itself' };
    if (c.type === 'golem') { act.label = 'vents a wall of steam'; act.foretell = 'building pressure'; act.aoe = true; act.mult = .78; }
    else if (c.type === 'proctor') { act.label = 'reads a name aloud'; act.foretell = 'reading from the mask'; act.mult = 1.15; }
    else if (c.type === 'quiet') { act.label = 'takes the air out of the room'; act.foretell = 'swallowing sound'; act.mult = .7; act.drain = 12; }
    else if (c.type === 'swarm') { act.label = 'strips the sound away'; act.foretell = 'gathering in a cloud'; act.aoe = true; act.mult = .5; }
    else if (c.type === 'legionnaire') { act.label = 'brings the bell down'; act.foretell = 'raising the bell'; act.mult = 1.25; }
    else if (c.type === 'hound') { act.label = 'lunges low'; act.foretell = 'gathering to leap'; act.mult = 1.2; }
    else if (c.type === 'wearer') {
      act.label = 'speaks in your voice'; act.foretell = 'listening for an answer';
      if (!c.phase2 && c.hp / c.maxHp < .55) { c.phase2 = true; act.aoe = true; act.mult = 1.1; act.label = 'sheds its borrowed chorus'; }
      else if (b.round % 3 === 0) { act.aoe = true; act.mult = .95; act.label = 'sings the whole octave at once'; }
      else act.mult = 1.15;
    }
    return act;
  }

  function battleAction(actor, action) {
    const b = G.battle; if (!b) return;
    b.anim = { actor, action, t: 0, dur: action.kind === 'guard' ? .6 : action.kind === 'flee' ? .65 : 1.0, hit: .38, hitDone: false };
    b.phase = 'anim'; b.t = 0; b.pending = null;
    const target = action.target ? action.target.name : (action.aoe ? 'the party' : '');
    if (action.kind === 'guard') b.log.push(actor.name + ' sets their guard.');
    else if (action.kind === 'flee') b.log.push(actor.name + ' breaks for the open ground.');
    else if (action.kind === 'song') b.log.push(actor.name + ' sings ' + (SONGS[action.id] ? SONGS[action.id].name : action.id) + '.');
    else if (action.kind === 'item') b.log.push(actor.name + ' uses ' + item(action.id).name + '.');
    else if (action.kind === 'ability') b.log.push(actor.name + ' uses ' + (actor.abilityName || 'their art') + '.');
    else if (action.kind === 'enemy') b.log.push(actor.name + ' ' + action.label + (action.aoe ? '.' : ' at ' + target + '.'));
    else b.log.push(actor.name + ' strikes' + (target ? ' ' + target : '') + '.');
    if (b.log.length > 7) b.log.length = 7;
    if (RES.UI) RES.UI.battleRefresh();
  }

  function battleTargetsFor(kind) {
    const b = G.battle; if (!b) return [];
    if (kind === 'attack' || kind === 'ability' || kind === 'song_name') return b.foes.filter(c => c.alive);
    return b.party;
  }

  function battleCommand(kind) {
    const b = G.battle; if (!b || b.phase !== 'command' || !b.active) return;
    const a = b.active;
    if (kind === 'attack') { b.pending = { kind: 'attack' }; b.notice = 'Choose a target.'; if (RES.UI) RES.UI.battleTargeting(); return; }
    if (kind === 'guard') { battleAction(a, { kind: 'guard' }); return; }
    if (kind === 'flee') { battleAction(a, { kind: 'flee' }); return; }
    if (kind === 'song') { b.pending = { kind: 'songMenu' }; if (RES.UI) RES.UI.battleSongMenu(); return; }
    if (kind === 'item') { b.pending = { kind: 'itemMenu' }; if (RES.UI) RES.UI.battleItemMenu(); return; }
    if (kind === 'ability') {
      if (!a.ability) return;
      if (a.ability === 'dissonant_slash') { b.pending = { kind: 'ability' }; b.notice = 'Choose a target.'; if (RES.UI) RES.UI.battleTargeting(); }
      else battleAction(a, { kind: 'ability' });
      return;
    }
  }

  function battleSong(id) {
    const b = G.battle; if (!b || b.phase !== 'command' || !b.active) return;
    const a = b.active, s = SONGS[id];
    if (!s || !a.songs.includes(id)) return;
    const cost = Math.round(s.cost * (G.skills.s_breath ? .8 : 1) * (G.equip.charm === 'fork_charm' ? .9 : 1));
    if (a.voice < cost) { b.notice = 'Not enough voice.'; if (RES.UI) RES.UI.battleRefresh(); return; }
    a.voice -= cost;
    if (id === 'name') { b.pending = { kind: 'song', id }; b.notice = 'Choose a name to read.'; if (RES.UI) RES.UI.battleTargeting(); return; }
    battleAction(a, { kind: 'song', id });
  }

  function battleItem(id) {
    const b = G.battle; if (!b || b.phase !== 'command' || !b.active) return;
    if (!hasItem(id)) return;
    const it = item(id);
    if (!it.heal && !it.voice) { b.notice = 'That has no use here.'; if (RES.UI) RES.UI.battleRefresh(); return; }
    b.pending = { kind: 'item', id };
    b.notice = 'Choose who receives it.';
    if (RES.UI) RES.UI.battleTargeting();
  }

  function battleTarget(id) {
    const b = G.battle; if (!b || !b.pending || b.phase !== 'command') return;
    const target = b.all.find(c => c.id === id);
    if (!target) return;
    const pend = b.pending;
    if (pend.kind === 'item') {
      if (target.side !== 'party' && !item(pend.id).heal) return;
      if (target.side !== 'party') return;
    } else if (target.side !== 'enemy') return;
    b.pending = null;
    battleAction(b.active, Object.assign({}, pend, { target }));
  }

  function battleBack() {
    const b = G.battle; if (!b) return;
    b.pending = null; b.notice = 'Choose an action.';
    if (RES.UI) { RES.UI.battleCommand(b.active); RES.UI.battleRefresh(); }
  }

  function resolveBattleAction(b) {
    const anim = b.anim; if (!anim) return;
    const a = anim.actor, act = anim.action;
    const p = G.player;
    if (act.kind === 'attack') {
      const t = act.target; if (!t || !t.alive) return;
      const crit = Math.random() < .1;
      let dmg = (a.atk * rand(.9, 1.1) - t.def * .5) * (crit ? 1.65 : 1);
      if (G.skills.b_edge && a.isPlayer) dmg *= 1.12;
      if (G.skills.b_execute && t.hp / t.maxHp < .35) dmg *= 1.3;
      battleDamage(t, dmg, crit);
      E.slash(t.pos.x, t.pos.y - 40, 0, 64, 1.7, '#fff0cc', .26, 10);
      if (t.side === 'enemy' && G.skills.b_glass && a.isPlayer) { t.hp -= 4; E.floatText(t.pos.x, t.pos.y - 88, '4', '#8ee6d2', 'small'); }
      E.shake(crit ? .3 : .16, .2); sfx('hit', !!crit);
    } else if (act.kind === 'ability') {
      if (a.ability === 'tending_chorus') {
        b.party.filter(c => c.alive).forEach(c => battleHeal(c, 26 + p.level * 2, '#b6e59a'));
        b.log.push('The Tending Chorus closes the worst of it.');
        E.shockwave(a.pos.x, a.pos.y, 10, 180, '#8ee6d2', .8, 3); sfx('heal');
      } else {
        const t = act.target; if (!t || !t.alive) return;
        battleDamage(t, a.atk * 2.2, true);
        t.stagger = 1;
        b.log.push(t.name + ' is staggered by ' + (a.abilityName || 'the blow') + '.');
        E.slash(t.pos.x, t.pos.y - 40, 0, 78, 1.9, '#9ff5e4', .3, 14);
        E.shake(.25, .3); sfx('parry');
      }
    } else if (act.kind === 'song') {
      const s = SONGS[act.id]; if (!s) return;
      const power = (G.equip.charm === 'fork_charm' ? 1.25 : 1) * (1 + (p.level - 1) * .035);
      if (act.id === 'tending') {
        b.party.filter(c => c.alive).forEach(c => battleHeal(c, Math.round(32 * power), '#b6e59a'));
        E.shockwave(a.pos.x, a.pos.y, 10, 200, '#8ee6d2', .9, 3);
        for (let i = 0; i < 20; i++) E.addParticle({ x: a.pos.x + rand(-30, 30), y: a.pos.y - rand(0, 50), vx: 0, vy: -rand(20, 60), life: 1.2, max: 1.2, size: rand(1.5, 3), col: '#b6e59a', type: 'dot', glow: true });
        sfx('heal');
      } else if (act.id === 'fifth') {
        b.foes.filter(c => c.alive).forEach(t => { battleDamage(t, Math.round(21 * power), false); t.stagger = 1; });
        E.shockwave(a.pos.x, a.pos.y, 20, 300, '#ffd9a0', 1, 5); E.shake(.25, .35); sfx('song', 'fifth');
        b.log.push('The fifth falls across the whole line.');
      } else if (act.id === 'root') {
        b.party.filter(c => c.alive).forEach(c => { c.ward = 3; c.guard = 1; });
        E.shockwave(a.pos.x, a.pos.y, 10, 200, '#8ee6d2', 1, 3); sfx('song', 'root');
        b.log.push('The Root Note closes over the party.');
      } else if (act.id === 'name') {
        const t = act.target; if (!t || !t.alive) return;
        battleDamage(t, Math.round(52 * power), true);
        t.stagger = 1;
        E.floatText(t.pos.x, t.pos.y - 92, 'NAMED', '#c0a6ff', 'crit');
        E.shockwave(t.pos.x, t.pos.y, 8, 110, '#c0a6ff', .8, 3); sfx('song', 'name');
        b.log.push(t.name + ' hears its own name and stops.');
      }
    } else if (act.kind === 'item') {
      const t = act.target || a; const it = item(act.id);
      takeItem(act.id, 1);
      if (it.heal) { battleHeal(t, it.heal, '#b6e59a'); if (!t.alive && t.hp > 0) { t.alive = true; b.log.push(t.name + ' comes back to their feet.'); } }
      if (it.voice) battleVoice(t, it.voice);
      sfx('heal');
    } else if (act.kind === 'guard') {
      a.guard = 1; battleVoice(a, 9); b.log.push(a.name + ' will take less from the next blow.');
      E.shockwave(a.pos.x, a.pos.y, 8, 70, '#ffd9a0', .5, 2);
    } else if (act.kind === 'flee') {
      if (b.boss) { b.log.push('There is nowhere to run from this.'); }
      else {
        const partySpd = b.party.filter(c => c.alive).reduce((s, c) => s + c.spd, 0) / Math.max(1, b.party.filter(c => c.alive).length);
        const foeSpd = b.foes.filter(c => c.alive).reduce((s, c) => s + c.spd, 0) / Math.max(1, b.foes.filter(c => c.alive).length);
        if (Math.random() < .55 + (partySpd - foeSpd) * .004) { b.phase = 'fled'; b.t = 0; b.notice = 'You break away.'; b.log.push('You get clear of the line.'); }
        else b.log.push('The way is closed. You stand your ground.');
      }
      sfx('swing');
    } else if (act.kind === 'enemy') {
      const targets = act.aoe ? b.party.filter(c => c.alive) : [act.target].filter(c => c && c.alive);
      for (const t of targets) {
        let dmg = a.atk * (act.mult || 1) * rand(.9, 1.1) - t.def * .55;
        if (t.ward > 0) dmg *= .75;
        battleDamage(t, dmg, false);
        if (act.drain) battleVoice(t, -act.drain);
        E.spark(t.pos.x, t.pos.y - 46, a.type === 'quiet' ? '#c0a6ff' : '#ff9a86', 10, 160);
      }
      E.shake(act.aoe ? .38 : .22, act.aoe ? .5 : .25);
      E.screenFlash(act.aoe ? 180 : 120, 60, 40, .12, .3);
      sfx('hit', act.aoe);
      if (act.aoe) { E.shockwave(a.pos.x, a.pos.y, 20, 260, a.type === 'quiet' ? '#c0a6ff' : '#ff9a86', .8, 4); }
    }
  }

  function battleDamage(target, amount, crit) {
    if (!target || !target.alive) return;
    let dmg = Math.max(1, Math.round(amount * (target.guard ? .42 : 1) * (target.ward ? .8 : 1)));
    target.hp = Math.max(0, target.hp - dmg); target.hurtT = .4; target.guard = 0;
    E.floatText(target.pos.x + rand(-6, 6), target.pos.y - 66, dmg, crit ? '#fff3cf' : '#ffe9c0', crit ? 'crit' : '');
    if (target.hp <= 0) {
      target.alive = false; target.deadT = 0;
      G.battle.log.unshift(target.name + (target.side === 'enemy' ? ' breaks apart.' : ' goes down.'));
      if (G.battle.log.length > 8) G.battle.log.length = 8;
      if (target.side === 'enemy') E.burst(target.pos.x, target.pos.y - 30, 26, { col: target.type === 'quiet' ? '#c0a6ff' : '#ffd9a0', speed: 110, life: 1, glow: true });
    }
    battleSync();
  }

  function battleHeal(target, amount, col) {
    if (!target) return;
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + Math.round(amount));
    if (target.hp > 0) target.alive = true;
    const gained = target.hp - before;
    if (gained > 0) { E.floatText(target.pos.x, target.pos.y - 74, '+' + gained, col || '#b6e59a', 'heal'); E.burst(target.pos.x, target.pos.y - 40, 10, { col: col || '#b6e59a', glow: true, speed: 50, life: .8 }); }
    battleSync();
  }

  function battleVoice(target, n) {
    if (!target) return;
    target.voice = clamp(target.voice + n, 0, target.maxVoice);
    if (n < 0) E.floatText(target.pos.x, target.pos.y - 80, n, '#c0a6ff', 'small');
    battleSync();
  }

  function battleSync() {
    const b = G.battle; if (!b || !G.player) return;
    const pl = b.party.find(c => c.isPlayer);
    if (pl) { G.player.hp = pl.hp; G.player.voice = pl.voice; }
    const co = b.party.find(c => c.role === 'companion');
    if (co && G.companion) { G.companion.hp = co.hp; G.companion.voice = co.voice; }
    if (RES.UI) RES.UI.refreshHUD();
  }

  function battleVictory(b) {
    if (!b || b.phase === 'victory') return;
    b.phase = 'victory'; b.t = 0;
    let xp = 0, gold = 0; const loot = {};
    G.meta.kills = (G.meta.kills || 0) + b.foes.length;
    for (const f of b.foes) {
      const d = C.ENEMIES[f.type] || { xp: 20 };
      xp += d.xp || 20;
      gold += 2 + Math.floor(Math.random() * 5);
      if (Math.random() < .72) { const ds = ['herb', 'tallow', 'flint', 'thread', 'hide', 'brass', 'reed', 'hushwool']; const id = ds[(Math.random() * ds.length) | 0]; loot[id] = (loot[id] || 0) + 1; }
      if (f.type === 'wearer') { loot.glass = (loot.glass || 0) + 2; loot.silver = (loot.silver || 0) + 2; }
      if (f.worldRef) { f.worldRef.dead = true; f.worldRef.fade = 1; f.worldRef.state = 'dead'; }
    }
    for (const id in loot) { G.inv[id] = (G.inv[id] || 0) + loot[id]; }
    G.player.gold += gold;
    addXp(xp);
    // no one stays dead after a victory
    b.party.forEach(c => { if (c.hp <= 0) { c.hp = 1; c.alive = true; } });
    battleSync();
    b.result = { xp, gold, loot, kill: b.foes.length };
    b.log.unshift('Victory. ' + xp + ' experience; ' + gold + ' sovereigns.');
    if (b.boss) {
      G.bossActive = false; G.bossBar = false; G.flags.boss_down = 1;
      stageQuest('mq', 6); G.pendingFinale = 2.6;
      E.screenFlash(180, 255, 230, .55, 1.3); E.shake(.6, 1.1); sfx('boss');
      if (RES.UI) RES.UI.cinema(false);
    }
    sfx('banner');
    if (RES.UI) { RES.UI.battleVictory(b.result); RES.UI.refreshHUD(); }
  }

  function battleDefeat(b) {
    if (!b || b.phase === 'defeat') return;
    b.phase = 'defeat'; b.t = 0;
    b.log.unshift('The line breaks.');
    sfx('death'); E.screenFlash(90, 8, 6, .5, 1.2);
    if (RES.UI) RES.UI.battleDefeat();
  }

  function finishBattleAnim(b) {
    const foesDown = !b.foes.some(c => c.alive);
    const partyDown = !b.party.some(c => c.alive);
    if (foesDown) { battleVictory(b); return; }
    if (partyDown) { battleDefeat(b); return; }
    b.turn++;
    b.phase = 'between'; b.t = 0;
  }

  function endBattle() {
    if (!G.battle) return;
    const b = G.battle;
    G.battle = null;
    G.mode = 'play';
    G.encounterCd = 3.2;
    G.player.action = ''; G.player.speed = 0; G.player.vel = 0; G.player.guarding = false; G.player.dodging = 0;
    if (G.companion) { G.companion.action = ''; G.companion.speed = 0; }
    G.enemies = G.enemies.filter(e => !e.dead);
    if (RES.UI) { RES.UI.battleEnd(); RES.UI.refreshHUD(); }
    E.cameraTo(G.player.x, G.player.y - 30, 1.04);
    save();
  }

  function updateBattle(dt) {
    const b = G.battle; if (!b) return;
    b.t += dt;
    if (b.phase === 'intro') {
      if (b.t > 1.0) { b.phase = 'start'; b.t = 0; beginBattleTurn(b); }
      return;
    }
    if (b.phase === 'think') {
      if (b.t > .72) battleAction(b.active, b.active.action || enemyActionFor(b.active, b));
      return;
    }
    if (b.phase === 'anim') {
      if (!b.anim) { b.phase = 'between'; b.t = 0; return; }
      b.anim.t += dt;
      if (!b.anim.hitDone && b.anim.t >= b.anim.hit) { b.anim.hitDone = true; resolveBattleAction(b); }
      if (b.anim.t >= b.anim.dur) { b.anim = null; finishBattleAnim(b); }
      return;
    }
    if (b.phase === 'between') {
      if (b.t > .4) beginBattleTurn(b);
      return;
    }
    if (b.phase === 'victory') {
      if (b.t > 2.8) endBattle();
      return;
    }
    if (b.phase === 'defeat') {
      if (b.t > 1.7) { b.t = 0; G.battle = null; G.mode = 'play'; if (RES.UI) RES.UI.battleEnd(); playerDeath(); }
      return;
    }
    if (b.phase === 'fled') {
      if (b.t > .9) {
        const s = b.saved;
        G.player.x = clamp(G.player.x - 70, 40, G.zone.w - 40);
        G.player.y = clamp(G.player.y + 50, 40, G.zone.h - 40);
        endBattle();
        toast('You get clear of them.', 'good');
      }
    }
  }

  function battleLog() { return G.battle ? G.battle.log : []; }

  // ---------------------------------------------------------------- update
  function update(dtRaw) {
    const dt = Math.min(dtRaw, 1 / 20);
    if (G.mode === 'title') {
      if (!G.zone) { loadZone('oakhaven', 1500, 1200); E.setCinematic({ x: 1500, y: 1000, zoom: 1.1 }); }
      G.world.tod = .70;
      updateNPCs(dt);
      updateAmbient(dt);
      cameraUpdate(dt);
      E.update(dt, G);
      return;
    }
    if (G.mode === 'battle') { updateBattle(dt); if (G.net.role === 'host') netHostTick(dt); cameraUpdate(dt); E.update(dt, G); return; }
    if (G.mode === 'creation' || G.mode === 'coop' || G.mode === 'dead' || G.mode === 'ending') { E.update(dt, G); return; }
    if (G.mode === 'menu') { E.update(dt, G); return; }
    if (G.mode === 'dialogue') {
      updateNPCs(dt);
      updateAmbient(dt);
      G.player.speed = 0; G.player.vel = 0;
      E.update(dt, G);
      return;
    }
    // play
    G.meta.playtime += dt;
    G.encounterCd = Math.max(0, G.encounterCd - dt);
    if (G.net.role === 'guest' && G.net.connected) {
      G.world.tod = (G.world.tod + dt / DAY) % 1;
      G.world.night = 1 - E.sunAmount(G.world.tod);
      if (G.player) updatePlayer(dt);
      updateNPCs(dt); updateAmbient(dt);
      netGuestTick(dt);
      cameraUpdate(dt); E.update(dt, G);
      return;
    }
    G.world.tod = (G.world.tod + dt / DAY) % 1;
    G.world.night = 1 - E.sunAmount(G.world.tod);
    if (G.hitstop > 0) { G.hitstop -= dt; dt = dt * .08; }
    G.input.attack = false; G.input.heavy = false; G.input.dodge = false; G.input.lock = false;
    if (G.player) updatePlayer(dt);
    for (const en of G.enemies) updateRoamer(en, dt);
    for (let i = G.enemies.length - 1; i >= 0; i--) if (G.enemies[i].dead && G.enemies[i].fade > 1.4) G.enemies.splice(i, 1);
    updateCompanion(dt);
    updateProjectiles(dt);
    updateNPCs(dt);
    updateAmbient(dt);
    // telegraphs expire
    for (let i = G.telegraphs.length - 1; i >= 0; i--) { const t = G.telegraphs[i]; t.t += dt; if (t.t > t.life || !t.src || t.src.dead) G.telegraphs.splice(i, 1); }
    if (G.decals.length > 40) G.decals.splice(0, G.decals.length - 40);
    if (G.lure) { G.lure.t -= dt; if (G.lure.t <= 0) G.lure = null; }
    if (G.lockTarget && (G.lockTarget.dead || dist(G.lockTarget, G.player) > 480)) G.lockTarget = null;
    if (G.pendingFinale > 0) { G.pendingFinale -= dt; if (G.pendingFinale <= 0) { G.pendingFinale = 0; G.dialogue = { tree: 'finale', node: 'wake', npc: null }; G.prevMode = 'play'; G.mode = 'dialogue'; if (RES.UI) RES.UI.openDialogue(null, C.DIALOGUES.finale.nodes.wake); } }
    if (G.boss && G.bossBar && RES.UI) RES.UI.boss(G.boss);
    // autosave
    G.saveT = (G.saveT || 0) + dt;
    if (G.saveT > 20) { G.saveT = 0; save(); }
    // coop
    if (G.net.role === 'host') netHostTick(dt);
    if (G.net.role === 'guest') netGuestTick(dt);
    cameraUpdate(dt);
    E.update(dt, G);
  }

  function updateAmbient(dt) {
    G.ambientT = (G.ambientT || 18) - dt;
    if (G.ambientT <= 0) {
      G.ambientT = rand(26, 44);
      if (G.zone && C.AMBIENT[G.zoneKey] && G.mode === 'play') {
        const line = C.AMBIENT[G.zoneKey][(Math.random() * C.AMBIENT[G.zoneKey].length) | 0];
        if (RES.UI && RES.UI.ambient) RES.UI.ambient(line);
      }
    }
    // idle companion chatter
    if (G.companion && G.mode === 'play' && Math.random() < dt * .02) {
      const lines = G.companion.id === 'lyra' ? ['The lamp is still lit.', 'Keep to the road stones.', 'Do not answer it if it sounds like me.'] : ['The glass is loud tonight.', 'Do not look at the roots too long.', 'I know how it breaks. That is all I know.'];
      if (RES.UI && RES.UI.ambient) RES.UI.ambient(G.companion.id === 'lyra' ? 'Lyra: ' + lines[(Math.random() * lines.length) | 0] : 'Kaelen: ' + lines[(Math.random() * lines.length) | 0]);
    }
  }

  // ---------------------------------------------------------------- render contract
  function drawActors() {
    if (G.mode === 'battle' && G.battle) {
      const b = G.battle;
      const anim = b.anim;
      const out = [];
      for (const c of b.all) {
        if (!c.alive && (!c.deadT || c.deadT > .0) && c.side === 'enemy' && c.fadeDone) continue;
        if (!c.alive && c.side === 'party') continue;
        const prog = anim && anim.actor === c ? clamp(anim.t / anim.dur, 0, 1) : 0;
        const lunge = anim && anim.actor === c && anim.action && anim.action.kind !== 'guard' ? Math.sin(prog * Math.PI) * (c.side === 'party' ? 34 : -34) : 0;
        const recoil = c.hurtT > 0 ? Math.sin((c.hurtT / .4) * Math.PI) * (c.side === 'party' ? -8 : 8) : 0;
        const isAct = anim && anim.actor === c;
        let act = '';
        if (isAct && anim.action) act = anim.action.kind === 'attack' ? 'light1' : anim.action.kind === 'enemy' ? 'windup' : anim.action.kind === 'guard' ? '' : 'cast';
        out.push({
          y: c.pos.y, sortY: 9000 + out.length, kind: c.side === 'party' ? (c.isPlayer ? 'player' : 'companion') : 'enemy',
          type: c.type, x: c.pos.x + lunge + recoil, fx: c.side === 'party' ? -1 : 1, fy: 0,
          speed: 0, phase: c.seed + (c.hurtT > 0 ? 2 : 0), seed: c.seed, scale: c.scale || 1,
          look: c.look, weapon: c.weapon, weaponOff: null, height: c.height || 96, radius: 14,
          state: { action: act, actionT: act ? clamp(prog * 1.15, 0, 1) : 0, hurt: c.hurtT > 0, dead: !c.alive },
          dead: !c.alive, locked: false,
        });
      }
      return out;
    }
    const out = [];
    const people = G.mode === 'title' ? G.npcs : G.npcs.concat(G.crowd);
    for (const n of people) {
      out.push({ y: n.y, kind: n.kind === 'crowd' ? 'npc' : 'npc', x: n.x, fx: n.fx, fy: n.fy, speed: n.speed, phase: n.phase, look: n.look, seed: (n.home[0] || 0) % 7, state: n.state, showName: n.showName && G.mode === 'play' ? n.name : null, height: n.height, radius: 11, questMark: n.questMark, interactGlow: n.interactGlow });
    }
    if (G.companion) out.push({ y: G.companion.y, kind: 'companion', x: G.companion.x, fx: G.companion.fx, fy: G.companion.fy, speed: G.companion.speed, phase: G.companion.phase, look: G.companion.look, weapon: G.companion.weapon, seed: 3, state: { action: G.companion.action, actionT: G.companion.actionT }, height: 96, radius: 12, questMark: null });
    if (G.net.guestActor && G.net.guestActor !== G.player) out.push({ y: G.net.guestActor.y, kind: 'player', x: G.net.guestActor.x, fx: G.net.guestActor.fx, fy: G.net.guestActor.fy, speed: G.net.guestActor.speed, phase: G.net.guestActor.phase, look: G.net.guestActor.look, weapon: G.net.guestActor.weapon, seed: 5, state: {}, height: 96, radius: 13, showName: G.net.guestActor.name });
    if (G.net.hostActor) out.push({ y: G.net.hostActor.y, kind: 'player', x: G.net.hostActor.x, fx: G.net.hostActor.fx, fy: G.net.hostActor.fy, speed: 0, phase: G.net.hostActor.phase, look: G.net.hostActor.look, weapon: G.net.hostActor.weapon, seed: 6, state: {}, height: 96, radius: 13, showName: G.net.hostActor.name });
    if (G.net.hostCompanion) out.push({ y: G.net.hostCompanion.y, kind: 'companion', x: G.net.hostCompanion.x, fx: G.net.hostCompanion.fx, fy: G.net.hostCompanion.fy, speed: 0, phase: G.net.hostCompanion.phase, look: G.net.hostCompanion.look, weapon: G.net.hostCompanion.weapon, seed: 7, state: {}, height: 96, radius: 12 });
    for (const en of G.enemies) {
      if (en.fade > 1.4) continue;
      out.push({ y: en.y, kind: 'enemy', type: en.type, x: en.x, fx: en.fx, fy: en.fy, speed: en.speed, phase: en.phase, seed: en.seed, scale: en.scale, state: { action: en.state === 'windup' ? 'windup' : en.state === 'recover' ? '' : '', actionT: en.state === 'windup' ? (en.wind / en.windDur) : 0, hurt: en.hitFlash > 0, attackT: en.state === 'windup' ? en.wind / en.windDur : 0, dead: en.dead, hitFlash: en.hitFlash > 0 }, height: en.height, radius: en.radius, dead: en.dead, locked: G.lockTarget === en });
    }
    if (G.player && G.mode !== 'title') {
      const p = G.player;
      out.push({
        y: p.y, kind: 'player', x: p.x, fx: p.fx, fy: p.fy, speed: p.speed, phase: p.phase,
        look: p.look, weapon: p.weapon, weaponOff: p.weaponOff, seed: 1,
        state: { action: p.action, actionT: p.actionT, dodging: p.dodging, dodgeT: p.dodging ? 1 - p.dodging / .3 : 0, hurt: p.hurtT > 0, angry: !!G.lockTarget, dead: p.dead },
        height: 96, radius: 13, dead: p.dead, locked: false,
      });
    }
    return out;
  }

  function pickupDraws() {
    if (!G.zone) return [];
    const list = [];
    for (const it of G.zone.interact) {
      if (it.kind !== 'pickup' || it.taken) continue;
      const icon = E_icons[it.data.item] || E_icons.herb;
      list.push({ x: it.x, y: it.y, icon, seed: it.x });
    }
    return list;
  }
  const E_icons = {};

  // ---------------------------------------------------------------- save
  function serialize() {
    if (!G.player) return null;
    return {
      v: 1, name: G.name, calling: G.callingId, look: G.look,
      level: G.player.level, xp: G.player.xp, points: G.player.points, gold: G.player.gold,
      hp: G.player.hp, voice: G.player.voice, stamina: G.player.stamina,
      inv: G.inv, equip: G.equip, skills: G.skills || {}, quests: G.quests, flags: G.flags,
      affinity: G.affinity, unlocked: G.unlocked, world: G.world, meta: G.meta,
      zone: G.zoneKey, x: G.player.x, y: G.player.y, lastLamp: G.lastLamp,
      companion: G.companion ? G.companion.id : null, companionMode: G.companionMode,
      played: G.meta.playtime, time: Date.now(),
    };
  }
  function save() {
    if (!G.player || G.mode === 'title' || G.mode === 'battle') return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(serialize())); } catch (e) { /* storage blocked */ }
  }
  function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  function load() {
    let data;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { data = null; }
    if (!data || !data.calling) return false;
    restore(data); return true;
  }
  function restore(data) {
    G.name = data.name || 'Wren'; G.callingId = data.calling || 'blade';
    G.look = data.look || {};
    G.player = makePlayer(G.name, G.callingId, G.look, G.look.cloak);
    G.player.level = data.level || 1; G.player.xp = data.xp || 0; G.player.points = data.points || 0;
    G.player.gold = data.gold || 0; G.player.maxHp = C.CALLINGS[G.callingId].hp + (G.player.level - 1) * 7;
    G.player.maxVoice = C.CALLINGS[G.callingId].voice + (G.player.level - 1) * 4;
    G.player.maxStamina = C.CALLINGS[G.callingId].stamina + (G.player.level - 1) * 4;
    G.player.hp = clamp(data.hp || G.player.maxHp, 1, G.player.maxHp);
    G.player.voice = clamp(data.voice || G.player.maxVoice, 0, G.player.maxVoice);
    G.player.stamina = data.stamina || G.player.maxStamina;
    G.inv = data.inv || {}; G.equip = data.equip || { weapon: C.CALLINGS[G.callingId].weapon, armor: C.CALLINGS[G.callingId].armor };
    G.player.weapon = G.equip.weapon; G.player.weaponOff = G.equip.off ? 'buckler' : null;
    G.skills = data.skills || {}; (C.CALLINGS[G.callingId].skills || []).forEach(s => G.skills[s] = 1);
    G.quests = data.quests || {}; G.flags = data.flags || {}; G.affinity = data.affinity || {};
    G.unlocked = data.unlocked || []; G.world = data.world || { tod: .7, day: 1, taken: {}, cleared: {} };
    G.meta = data.meta || { playtime: 0, kills: 0, deaths: 0 };
    G.lastLamp = data.lastLamp || { zone: 'oakhaven', x: 1500, y: 1140 };
    G.mode = 'play';
    loadZone(data.zone || 'oakhaven', data.x || 1500, data.y || 1900, { snap: true });
    if (data.companion) setCompanion(data.companion);
    E.setCinematic(null);
    return true;
  }
  function deleteSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } }

  function exportCode() {
    const data = serialize();
    if (!data) return '';
    try {
      const txt = JSON.stringify(data);
      const enc = btoa(unescape(encodeURIComponent(txt)));
      return enc;
    } catch (e) { return ''; }
  }
  function importCode(code) {
    try {
      const txt = decodeURIComponent(escape(atob(code.trim())));
      const data = JSON.parse(txt);
      if (!data || !data.calling) return false;
      restore(data); save(); return true;
    } catch (e) { return false; }
  }

  // ---------------------------------------------------------------- net hooks
  // kept compact: the transport lives in net.js; these are the world's promises
  function netHostTick(dt) {
    if (!RES.NET) return;
    G.net.snapT = (G.net.snapT || 0) + dt;
    if (G.net.snapT > .1) { G.net.snapT = 0; RES.NET.hostSnapshot(snapshotState()); }
  }
  function netGuestTick(dt) { if (RES.NET) RES.NET.guestTick(dt); }
  function snapshotState() {
    const p = G.player;
    return {
      zone: G.zoneKey, tod: G.world.tod, day: G.world.day, mq: G.quests.mq ? G.quests.mq.stage : 0,
      players: [
        { id: 'host', x: p.x, y: p.y, fx: p.fx, fy: p.fy, hp: p.hp, maxHp: p.maxHp, voice: p.voice, maxVoice: p.maxVoice, action: p.action, look: p.look, weapon: p.weapon, level: p.level, name: G.name, calling: G.callingId },
        G.net.guestActor ? { id: 'guest', x: G.net.guestActor.x, y: G.net.guestActor.y, fx: G.net.guestActor.fx, fy: G.net.guestActor.fy, hp: G.net.guestActor.hp, maxHp: G.net.guestActor.maxHp, voice: 40, maxVoice: 40, action: G.net.guestActor.action, look: G.net.guestActor.look, weapon: G.net.guestActor.weapon, level: G.net.guestActor.level, name: G.net.guestActor.name, calling: G.net.guestActor.calling } : null,
      ].filter(Boolean),
      enemies: G.enemies.filter(e => !e.dead && e.fade < 1).map(e => ({ id: e.seed, type: e.type, x: Math.round(e.x), y: Math.round(e.y), fx: +e.fx.toFixed(2), fy: +e.fy.toFixed(2), hp: Math.round(e.hp), maxHp: Math.round(e.maxHp), state: e.state, phase: e.phase, scale: e.scale, boss: !!e.boss, phase2: !!e.phase2 })),
      companion: G.companion ? { id: G.companion.id, x: Math.round(G.companion.x), y: Math.round(G.companion.y), hp: G.companion.hp, maxHp: G.companion.maxHp, name: G.companion.name } : null,
      flags: { gate_open: G.flags.gate_open || 0, boss_down: G.flags.boss_down || 0, bossActive: G.bossActive ? 1 : 0 },
    };
  }
  function applyGuestIntent(intent) {
    if (!RES.NET) return;
    if (!G.net.guestActor) {
      G.net.guestActor = { kind: 'guest', name: (RES.NET.guestName && RES.NET.guestName()) || 'Guest', x: G.player.x + 40, y: G.player.y + 20, fx: 0, fy: 1, speed: 0, phase: 0, look: RES.NET.guestLook() || G.player.look, weapon: RES.NET.guestWeapon() || 'sword', level: 1, hp: 100, maxHp: 100, action: '', phase2: 0 };
    }
    const a = G.net.guestActor;
    if (!a.last) a.last = performance.now();
    const dt = clamp((performance.now() - a.last) / 1000, .016, .12);
    a.last = performance.now();
    a.lastIntent = intent;
    if (intent.zone && intent.zone !== G.zoneKey) { RES.NET.sendWelcome(snapshotState()); return; }
    const sp = 168 * .95;
    const l = Math.hypot(intent.mx || 0, intent.my || 0);
    const aimA = Number.isFinite(intent.aimX) && Number.isFinite(intent.aimY)
      ? Math.atan2(intent.aimY - a.y, intent.aimX - a.x)
      : (a.faceA == null ? Math.PI / 2 : a.faceA);
    if (l > 0 && !intent.action) {
      const c = W.collide(G.zone, a.x + (intent.mx / l) * sp * dt, a.y + (intent.my / l) * sp * dt, 12);
      a.x = c.x; a.y = c.y; a.phase += dt * 10; a.speed = sp;
      const moveA = Math.atan2(intent.my, intent.mx);
      a.faceA = turnToward(a.faceA == null ? moveA : a.faceA, moveA, 14, dt);
    } else {
      // Standing visitors face their aim, just like the host's own body.
      a.speed = 0;
      a.faceA = turnToward(a.faceA == null ? aimA : a.faceA, aimA, 14, dt);
    }
    if (intent.action === 'attack' && !a.actionT) {
      a.action = 'light1'; a.actionT = 0.01;
      // guest damage is host-authoritative; the swing faces the aim, not the walk
      const ang = aimA;
      a.faceA = ang;
      for (const en of G.enemies) {
        if (en.dead) continue;
        if (dist(en, a) < 80 + en.radius && Math.abs(((Math.atan2(en.y - a.y, en.x - a.x) - ang + Math.PI) % TAU + TAU) % TAU - Math.PI) < 1) {
          damageEnemy(en, Math.round(15 * (1 + a.level * .03)), { heavy: false });
        }
      }
      RES.NET.sendEvent({ kind: 'guestAtk', x: a.x, y: a.y, angle: ang });
    }
    a.fx = Math.cos(a.faceA == null ? Math.PI / 2 : a.faceA);
    a.fy = Math.sin(a.faceA == null ? Math.PI / 2 : a.faceA);
    if (intent.action === 'dodge') a.dodgeT = .3;
    if (a.actionT != null) { a.actionT += .05; if (a.actionT > 1) { a.actionT = 0; a.action = ''; } }
  }

  // ---------------------------------------------------------------- codex lookup
  function codexList() {
    return Object.keys(C.CODEX).map(id => ({ id, title: C.CODEX[id].title, body: C.CODEX[id].body, unlocked: G.unlocked.includes(id) }));
  }

  // The renderer receives the live state object, not this API, so the two
  // per-frame painters must hang off the state as well.
  G.drawActors = drawActors;
  G.pickupDraws = pickupDraws;

  // ---------------------------------------------------------------- public
  const API = {
    G, C, W, E, S, g, newGame, load, save, hasSave, deleteSave, exportCode, importCode, serialize, restore,
    makePlayer, applyCalling, loadZone, travel, startQuest, stageQuest, finishQuest, questTitle,
    playerAttack, playerHeavy, startDodge, setGuard, castSong, toggleLock, companionCommand,
    interact, interactTarget, openNPC, choose, advance, endDialogue, availableChoices, nodeText,
    restAt, useGate, wake, damagePlayer, damageEnemy, killEnemy, addXp, giveItem, takeItem, hasItem,
    craft, learnSkill, equipItem, useItem, resolveSap, endGame,
    drawActors, pickupDraws, codexList, update, setQuestIconCache(icons) { Object.assign(E_icons, icons || {}); },
    startBattle, battleCommand, battleSong, battleItem, battleTarget, battleBack, battleLog,
    get battle() { return G.battle; },
    get zoneKey() { return G.zoneKey; }, setMode(m) { G.mode = m; },
    setGuestIntent: applyGuestIntent, snapshotState, resolveSongs: SONGS, setCompanion,
    item, weaponDef, armorDef, SONGS, xpNeed,
  };
  return API;
})();
