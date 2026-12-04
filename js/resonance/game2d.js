// ============================================================
//  game2d.js — the chronicle itself.
//
//  Movement and the field's roaming Cacophony, companion AI, the
//  painted command battle, the Narrow, quests, branching dialogue,
//  crafting, skill paths, saves and co-op hooks.
// ============================================================
'use strict';

RES.GAME = (function () {
  const C = RES.CONTENT, W = RES.WORLD, E = RES.ENGINE, S = RES.SPRITES, P = RES.PAINT;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rand = (a, b) => a + Math.random() * (b - a);
  const approach = (v, t, step) => v < t ? Math.min(t, v + step) : Math.max(t, v - step);
  const SAVE_KEY = 'octave.resonance.save.v1';
  const GUEST_SAVE_KEY = 'octave.resonance.guest.v1';
  const SAVE_VERSION = 2;
  const LEVEL_CAP = 60;
  // Authored difficulty numbers. Damage is applied when contact resolves, so
  // changing the setting never rewrites a fight already in progress.
  const DIFFICULTY = {
    story: { id: 'story', name: 'Story', enemyHp: .8, enemyDmg: .75, bossHp: .85, bossDmg: .8 },
    standard: { id: 'standard', name: 'Standard', enemyHp: 1, enemyDmg: 1, bossHp: 1, bossDmg: 1 },
    hard: { id: 'hard', name: 'Hard', enemyHp: 1.25, enemyDmg: 1.2, bossHp: 1.2, bossDmg: 1.25 },
  };
  const DAY = 720;                       // seconds for a whole day
  const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
  const HEX_COLOR = /^#[0-9a-f]{3,8}$/i;
  let idc = 0;
  let travelTimer = 0;
  let introTimer = 0;
  let storyTimer = 0;

  const G = {
    mode: 'title', prevMode: 'title', zoneKey: 'oakhaven', zone: null,
    player: null, name: 'Wren', callingId: 'blade', look: {},
    world: { tod: .70, day: 1, night: .30, weather: 'clear', taken: {}, cleared: {} },
    npcs: [], crowd: [], enemies: [], companion: null,
    projectiles: [], telegraphs: [], decals: [], activeLights: [], floaters: [],
    flags: {}, quests: {}, affinity: {}, unlocked: [], codex: [], inv: {}, equip: {},
    // The title screen paints its pickups before any chronicle exists; skills
    // must be an object from the first frame, not only after newGame/load.
    skills: {}, cooldowns: {},
    meta: { playtime: 0, kills: 0, deaths: 0 }, lastLamp: { zone: 'oakhaven', x: 1500, y: 1140 },
    dialogue: null, hitstop: 0, castLock: 0, fade: 0, boss: null, bossActive: false, bossBar: false,
    input: { up: false, down: false, left: false, right: false, aimX: 1500, aimY: 1200, attack: false, heavy: false, guard: false, dodge: false, lock: false },
    inputPrev: {}, aim: { x: 1, y: 0 }, mouseWorld: { x: 1500, y: 1200 },
    cameraFocus: null, titleTimer: 0, net: { role: null, connected: false, code: null, status: '', transport: null, guest: null, host: null, snap: null },
    tutorial: 0, shopOpen: false, pendingFinale: 0, pendingStory: 0, paused: false, version: SAVE_VERSION,
    difficulty: 'standard', bossRetry: null,
    battle: null, encounterCd: 2, battleVictoryT: 0, battleIntro: 0,
  };

  // ---------------------------------------------------------------- helpers
  function own(obj, key) { return !!obj && Object.prototype.hasOwnProperty.call(obj, key); }
  function difficultyDef() { return DIFFICULTY[G.difficulty] || DIFFICULTY.standard; }
  function difficultyName(id) { return (id && DIFFICULTY[id] ? DIFFICULTY[id] : difficultyDef()).name; }
  function difficultyIds() { return Object.keys(DIFFICULTY); }
  function scaledEnemyHp(baseHp, boss) {
    const diff = difficultyDef();
    return Math.round(baseHp * (boss ? diff.bossHp : diff.enemyHp));
  }
  function setDifficulty(id) {
    G.difficulty = typeof id === 'string' && own(DIFFICULTY, id) ? id : 'standard';
    return G.difficulty;
  }
  function finiteNumber(v, fallback) {
    const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
    return Number.isFinite(n) ? n : fallback;
  }
  function intNumber(v, fallback, min, max) { return clamp(Math.floor(finiteNumber(v, fallback)), min, max); }
  function cleanName(v) {
    return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 18) || 'Wren';
  }
  function sanitizeLook(raw, callingId) {
    const call = C.CALLINGS[callingId] || C.CALLINGS.blade;
    const out = {
      skin: '#c79a74', hair: '#3a2c22', hairStyle: 'short', coat: '#4a3a2c',
      trim: '#8a6a48', cloak: call.cloak, accent: '#d9a441', female: false, tall: 1,
    };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [key, value] of Object.entries(raw)) {
      if (DANGEROUS_KEYS.has(key) || key.length > 40) continue;
      if (typeof value === 'string') out[key] = value.slice(0, 80);
      else if (typeof value === 'boolean') out[key] = value;
      else if (typeof value === 'number' && Number.isFinite(value)) out[key] = clamp(value, -1000, 1000);
    }
    for (const key of ['skin', 'hair', 'coat', 'trim', 'accent']) {
      if (typeof out[key] !== 'string' || !HEX_COLOR.test(out[key])) out[key] = { skin: '#c79a74', hair: '#3a2c22', coat: '#4a3a2c', trim: '#8a6a48', accent: '#d9a441' }[key];
    }
    if (typeof out.cloak !== 'string' || !HEX_COLOR.test(out.cloak)) out.cloak = call.cloak;
    out.female = !!out.female;
    out.tall = clamp(finiteNumber(out.tall, 1), .6, 1.6);
    return out;
  }
  function sanitizeInventory(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [id, value] of Object.entries(raw)) {
      if (DANGEROUS_KEYS.has(id) || id.length > 64 || !own(C.ITEMS, id)) continue;
      const n = Math.floor(finiteNumber(value, 0));
      if (n > 0) out[id] = Math.min(n, 999);
    }
    return out;
  }
  function sanitizeEquip(raw, callingId) {
    const call = C.CALLINGS[callingId] || C.CALLINGS.blade;
    const out = { weapon: call.weapon, armor: call.armor, off: null };
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const weapon = src.weapon;
    if (typeof weapon === 'string' && own(C.ITEMS, weapon) && C.ITEMS[weapon].kind === 'weapon') out.weapon = weapon;
    const armor = src.armor;
    if (typeof armor === 'string' && own(C.ITEMS, armor) && C.ITEMS[armor].kind === 'armor' && C.ITEMS[armor].slot === 'body') out.armor = armor;
    const off = src.off;
    if (typeof off === 'string' && own(C.ITEMS, off) && C.ITEMS[off].kind === 'armor' && C.ITEMS[off].slot === 'off') out.off = off;
    const charm = src.charm;
    if (typeof charm === 'string' && own(C.ITEMS, charm) && C.ITEMS[charm].kind === 'ward') out.charm = charm;
    return out;
  }
  function sanitizeSkills(raw, callingId) {
    const out = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [id, value] of Object.entries(raw)) {
        if (DANGEROUS_KEYS.has(id) || !own(C.SKILLS, id) || !value) continue;
        out[id] = 1;
      }
    }
    for (const id of (C.CALLINGS[callingId] || C.CALLINGS.blade).skills || []) out[id] = 1;
    return out;
  }
  function sanitizeAffinity(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [id, value] of Object.entries(raw)) {
      if (DANGEROUS_KEYS.has(id) || id.length > 64) continue;
      const n = finiteNumber(value, NaN);
      if (Number.isFinite(n)) out[id] = clamp(n, -1000, 1000);
    }
    return out;
  }
  function sanitizeTaken(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [key, value] of Object.entries(raw)) {
      if (DANGEROUS_KEYS.has(key) || key.length > 160) continue;
      const n = finiteNumber(value, NaN);
      if (Number.isFinite(n)) out[key] = clamp(n, -1e9, 1e9);
    }
    return out;
  }
  function sanitizeCleared(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [key, value] of Object.entries(raw)) {
      if (DANGEROUS_KEYS.has(key) || key.length > 160) continue;
      if (typeof value === 'boolean') out[key] = value;
      else { const n = finiteNumber(value, NaN); if (Number.isFinite(n)) out[key] = clamp(n, -1e9, 1e9); }
    }
    return out;
  }
  function sanitizeWorld(raw) {
    const out = { tod: .70, day: 1, night: .30, weather: 'clear', taken: {}, cleared: {} };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    out.tod = clamp(finiteNumber(raw.tod, .70), 0, .999999);
    out.day = intNumber(raw.day, 1, 1, 1000000);
    out.night = clamp(1 - E.sunAmount(out.tod), 0, 1);
    if (typeof raw.weather === 'string' && raw.weather.length <= 24) out.weather = raw.weather;
    out.taken = sanitizeTaken(raw.taken);
    out.cleared = sanitizeCleared(raw.cleared);
    return out;
  }
  function sanitizeMeta(raw) {
    const out = { playtime: 0, kills: 0, deaths: 0 };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    out.playtime = clamp(finiteNumber(raw.playtime, 0), 0, 1e9);
    out.kills = intNumber(raw.kills, 0, 0, 1e9);
    out.deaths = intNumber(raw.deaths, 0, 0, 1e9);
    return out;
  }
  function sanitizeLastLamp(raw) {
    const fallback = { zone: 'oakhaven', x: 1500, y: 1140 };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.zone !== 'string' || !own(C.ZONES, raw.zone)) return fallback;
    const def = C.ZONES[raw.zone];
    const lamp = def.lamp || def.entry || [def.w / 2, def.h / 2];
    return {
      zone: raw.zone,
      x: clamp(finiteNumber(raw.x, lamp[0]), 40, Math.max(40, def.w - 40)),
      y: clamp(finiteNumber(raw.y, lamp[1]), 40, Math.max(40, def.h - 40)),
    };
  }
  function sanitizeLocation(data) {
    const zone = typeof data.zone === 'string' && own(C.ZONES, data.zone) ? data.zone : 'oakhaven';
    const def = C.ZONES[zone];
    const entry = def.entry || def.lamp || [def.w / 2, def.h / 2];
    return {
      zone,
      x: clamp(finiteNumber(data.x, entry[0]), 40, Math.max(40, def.w - 40)),
      y: clamp(finiteNumber(data.y, entry[1]), 40, Math.max(40, def.h - 40)),
    };
  }
  function clearTransientState() {
    clearTimeout(travelTimer); travelTimer = 0;
    clearTimeout(introTimer); introTimer = 0;
    clearTimeout(storyTimer); storyTimer = 0;
    G.dialogue = null; G.pendingStory = 0; G.pendingFinale = 0;
    G.houndWatch = null; G.lockTarget = null; G.travelTarget = null;
    G.fade = 0; G.hitstop = 0; G.castLock = 0; G.battle = null;
    G.battleVictoryT = 0; G.battleIntro = 0; G.boss = null; G.bossActive = false; G.bossBar = false; G.bossRetry = null;
    G.encounterCd = 2; G.saveT = 0; G.titleTimer = 0; G.ambientT = 0;
    G.gustOn = false; G.gustT = 0; G.stoneProgress = []; G.lure = null;
    G.companion = null; G.campLineIndex = 0;
    G.prevMode = 'play'; G.paused = false; G.shopOpen = false; G.cameraFocus = null;
    G.input.up = G.input.down = G.input.left = G.input.right = false;
    G.input.attack = G.input.heavy = G.input.guard = G.input.dodge = G.input.lock = false;
    G.net.guestActor = null; G.net.hostActor = null; G.net.hostCompanion = null; G.net.snap = null;
    G.net.status = '';
  }
  function toast(t, cls) { if (RES.UI && RES.UI.toast) RES.UI.toast(t, cls); }
  function sfx(name, a, b) { try { if (E.audio[name]) E.audio[name](a, b); } catch (e) { /* audio is optional */ } }
  function xpNeed(lvl) { return 60 + (lvl - 1) * 42; }
  function skillReqMet(id) { return C.skillReqMet(id, G.skills); }
  function skillClosedBy(id) { return C.skillClosedBy(id, G.skills); }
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
  function offhandDef() { const it = G.equip.off && C.ITEMS[G.equip.off]; return it && it.def ? it.def : 0; }

  // ---------------------------------------------------------------- creation
  function makePlayer(name, callingId, look, cloak) {
    const call = C.CALLINGS[callingId] || C.CALLINGS.blade;
    const baseLook = Object.assign({
      skin: '#c79a74', hair: '#3a2c22', hairStyle: 'short', coat: '#4a3a2c',
      trim: '#8a6a48', cloak: cloak || call.cloak, accent: '#d9a441',
      female: false, tall: 1,
    }, look || {});
    const p = {
      kind: 'player', x: 1500, y: 1980, fx: 0, fy: 1, vfx: 0, vfy: 1, speed: 0, phase: 0,
      mvx: 0, mvy: 0, lungeT: 0, lungeSp: 0, lungeX: 0, lungeY: 0,
      action: '', actionT: 0, actionDur: 0, combo: 0, comboT: 0, run: false,
      hp: call.hp, maxHp: call.hp, voice: call.voice, maxVoice: call.voice,
      stamina: call.stamina, maxStamina: call.stamina, staminaDelay: 0,
      level: 1, xp: 0, points: 1, gold: 24, skillPointsUsed: 0,
      weapon: call.weapon, weaponOff: null, look: baseLook, callingId,
      hitDone: false, guarding: false, parryT: 0, riposteT: 0, dodging: 0,
      ward: 0, hurtT: 0, dead: false, radius: 13, height: 96,
      castSong: null, cooldowns: {}, tonic: 3, lureT: 0,
      shield: 0, narrowT: 0, echoT: 0, echoSong: null, echoTarget: null,
      pistolLoaded: 0, guardHeavyUsed: 0, loadBearingUsed: 0,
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
    clearTransientState();
    G.name = cleanName(name);
    G.world = { tod: .70, day: 1, night: .30, weather: 'clear', taken: {}, cleared: {} };
    G.flags = {}; G.quests = {}; G.affinity = {}; G.unlocked = ['oakhaven']; G.codex = [];
    G.enemies = []; G.projectiles = []; G.telegraphs = []; G.decals = []; G.activeLights = [];
    G.bossRetry = null;
    G.meta = { playtime: 0, kills: 0, deaths: 0 };
    G.lastLamp = { zone: 'oakhaven', x: 1500, y: 1140 };
    G.skills = {};
    G.player = makePlayer(G.name, callingId, sanitizeLook(look, callingId), cloak);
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
    clearTimeout(introTimer);
    introTimer = setTimeout(() => {
      introTimer = 0;
      if (G.zoneKey !== 'oakhaven' || G.mode !== 'play') return;
      if (RES.UI) { RES.UI.area('Oakhaven', 'inside the Hedge', 'The Resonant Reach'); toast('The Cantor has sent for you. Her house is south of the square.', 'voice'); }
    }, 600);
    save();
  }

  // ---------------------------------------------------------------- zone
  function spawnNPCs() {
    G.npcs = [];
    for (const id in C.NPCS) {
      const n = C.NPCS[id];
      if (n.zone !== G.zoneKey) continue;
      if (id === 'sablewg' && !G.flags.part3) continue;
      if (id === 'vanedw' && !G.flags.part4) continue;
      if (id === 'tomas' && G.flags.sideq_closed) continue;
      if (id === 'bettany' && G.flags.sideq_closed) continue;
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
        routes: C.CROWD_ROUTES[c.name] || null, routeKey: null, routeIdx: 0, routeWait: 0, lineIdx: 0,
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
    for (const pack of C.PACKS || []) {
      if (pack.zone !== G.zoneKey) continue;
      for (const m of pack.members || []) {
        const en = makeEnemy(m.type, m.pos[0], m.pos[1], { seed: i++, packId: pack.id, packRole: m.role || '' });
        G.enemies.push(en);
      }
    }
  }

  function makeEnemy(type, x, y, opts) {
    const d = C.ENEMIES[type] || C.ENEMIES.hound;
    const scale = opts && opts.elite ? 1.18 : 1;
    const boss = type === 'wearer';
    const hp = scaledEnemyHp(d.hp * scale * (1 + Math.max(0, G.player ? (G.player.level - 1) * .06 : 0)), boss);
    return {
      kind: 'enemy', type, x, y, home: [x, y], fx: 0, fy: 1, speed: 0, phase: Math.random() * 6.3,
      hp, maxHp: hp, difficulty: G.difficulty,
      poise: d.poise, maxPoise: d.poise, state: 'idle', t: 0, cd: rand(.3, 1.2),
      staggerT: 0, atk: null, dead: false, fade: 0, radius: d.radius, height: d.height,
      scale, elite: !!(opts && opts.elite), name: (opts && opts.name) || null, seed: (opts && opts.seed) || 0,
      patrol: (opts && opts.patrol) || 0, hitFlash: 0, boss: type === 'wearer', phase2: false,
      packId: (opts && opts.packId) || null, packRole: (opts && opts.packRole) || '',
      summonCd: 6, alive: true,
    };
  }

  function loadZone(key, x, y, opts) {
    const o = opts || {};
    clearTimeout(introTimer); introTimer = 0;
    // A gate, a death or a load replaces the field. Locks, hound watches,
    // bosses and pending story beats belong to the old field.
    G.lockTarget = null; G.houndWatch = null; G.lure = null;
    G.boss = null; G.bossActive = false; G.bossBar = false; G.bossRetry = null;
    G.pendingStory = 0; G.pendingFinale = 0; G.flags.next_story = null;
    G.gustOn = false; G.gustT = 0;
    if (RES.UI && RES.UI.boss) RES.UI.boss(null);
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
    if (key === 'rootvault' && G.zone.roots && (G.flags.coil_done || G.flags.boss_down)) {
      G.zone.roots.alpha = 0; G.zone.roots.disabled = true;
      G.zone.colliders = G.zone.colliders.filter(c => c.kind !== 'roots');
    }
    G.battle = null;
    E.setZone(G.zone);
    E.audio.setZone(key);
    E.audio.setBattle(false);
    spawnNPCs();
    spawnEnemies();
    if (G.companion) {
      G.companion.x = x - 40; G.companion.y = y + 10;
    }
    const p = G.player;
    if (p) {
      p.x = x; p.y = y; p.action = ''; p.actionT = 0; p.castSong = null; p.dead = false;
      p.guarding = false; p.dodging = 0; p.parryT = 0; p.riposteT = 0;
      p.echoT = 0; p.echoSong = null; p.echoTarget = null; p.narrowT = 0;
    }
    G.projectiles = []; G.telegraphs = []; G.activeLights = []; G.decals = [];
    E.cameraTo(x, y - 40, o.zoom || 1, !!o.snap);
    if (RES.UI) { RES.UI.area(G.zone.def.name, G.zone.def.sub, G.zone.def.kicker); RES.UI.refreshHUD(); }
    G.world.weather = G.zone.def.weather;
    if (key === 'grove') G.flags.grove_open = 1;
    if (key === 'deepgrove') G.flags.deepgrove_open = 1;
  }

  function travel(zoneKey, tx, ty) {
    if (G.mode === 'dead' || G.mode === 'ending') return;
    clearTimeout(travelTimer);
    clearTimeout(storyTimer); storyTimer = 0;
    G.pendingStory = 0; G.pendingFinale = 0; G.flags.next_story = null;
    const target = { zoneKey, tx, ty };
    G.travelTarget = target;
    G.fade = 1;
    if (RES.UI) RES.UI.fade(true);
    travelTimer = setTimeout(() => {
      // A new chronicle, a load or a second gate can cancel this trip while the
      // 420 ms fade is running. Only the trip that still owns travelTarget may
      // land, and it must not overwrite current state.
      if (G.travelTarget !== target) return;
      travelTimer = 0; G.travelTarget = null;
      loadZone(zoneKey, tx, ty, { snap: true });
      G.fade = 0;
      if (RES.UI) RES.UI.fade(false);
      save();
      if (G.net.role === 'host') { /* sync zone to guest */ }
    }, 420);
  }

  function queueStory(node, ms) {
    clearTimeout(storyTimer);
    storyTimer = setTimeout(() => { storyTimer = 0; openStory(node); }, ms);
  }

  // ---------------------------------------------------------------- quests
  function startQuest(id, stage) {
    if (!C.QUESTS[id]) return;
    if (G.quests[id] && G.quests[id].closed) return;
    if (G.quests[id] && !G.quests[id].done) {
      if (stage != null && stage > G.quests[id].stage) {
        G.quests[id].stage = stage;
        if (id === 'mq') G.flags.mq_stage = Math.max(G.flags.mq_stage || 0, stage);
        if (RES.UI) RES.UI.refreshHUD();
      }
      return;
    }
    G.quests[id] = { stage: stage || 0, done: false };
    if (id === 'mq') { G.flags.mq_stage = Math.max(G.flags.mq_stage || 0, stage || 0); syncCodex(stage || 0, false); }
    const q = C.QUESTS[id];
    toast('New ' + (q.kind === 'Chronicle' ? 'chronicle' : 'task') + ': ' + q.title, 'gold');
    sfx('banner');
    if (RES.UI) RES.UI.refreshHUD();
  }
  function stageQuest(id, n) {
    if (G.quests[id] && (G.quests[id].closed || G.quests[id].done)) return;
    if (!G.quests[id]) startQuest(id, n);
    else G.quests[id].stage = n;
    if (id === 'mq') { G.flags.mq_stage = n; syncCodex(n, false); }
    const q = C.QUESTS[id];
    if (q && q.stages[n]) toast(q.stages[n].obj, 'voice');
    if (RES.UI) RES.UI.refreshHUD();
    save();
  }
  // Codex entries live apart from zone discovery, so a save no longer drops
  // them when it filters unlocked ids down to real zones.
  function unlockCodex(id, quiet) {
    if (!C.CODEX[id] || G.codex.includes(id)) return false;
    G.codex.push(id);
    if (!quiet) toast('Codex: ' + C.CODEX[id].title, 'voice');
    return true;
  }
  function syncCodex(stage, quiet) {
    const beats = C.CODEX_BEATS || {};
    let added = 0, last = '';
    for (const id of C.CODEX_ORDER) {
      if (beats[id] == null || stage < beats[id]) continue;
      if (unlockCodex(id, true)) { added++; last = C.CODEX[id].title; }
    }
    if (added && !quiet) {
      toast(added === 1 ? 'Codex: ' + last : 'Codex: ' + added + ' entries added.', 'voice');
    }
  }
  function finishQuest(id) {
    if (!C.QUESTS[id]) return;
    if (G.quests[id] && G.quests[id].closed) return;
    if (G.quests[id]) { G.quests[id].done = true; G.quests[id].closed = false; }
    const q = C.QUESTS[id];
    toast(q.title + ' — complete', 'good'); sfx('banner');
    if (RES.UI) RES.UI.refreshHUD();
    save();
  }
  // A task the Greening has taken does not get completed by the player later;
  // it is kept in the same journal so a save can still show what was lost.
  function closeSideQuests(ids, quiet) {
    let n = 0;
    for (const id of ids) {
      const q = G.quests[id];
      if (!q || q.done || q.closed) continue;
      q.closed = true; n++;
    }
    if (n) {
      if (ids.includes('lamp')) G.flags.lamp_closed = 1;
      if (ids.some(id => id === 'reed' || id === 'tomas' || id === 'bees' || id === 'lamp')) G.flags.sideq_closed = 1;
      if (!quiet) toast(n === 1 ? 'A task is lost under the Greening.' : n + ' tasks are lost under the Greening.', 'bad');
      if (RES.UI) RES.UI.refreshHUD();
    }
    return n;
  }
  function journalList() {
    const rows = [];
    for (const id of Object.keys(G.quests)) {
      const def = C.QUESTS[id], q = G.quests[id];
      if (!def || !q) continue;
      rows.push({
        id, def, stage: Math.min(q.stage, def.stages.length - 1),
        done: !!q.done, closed: !!q.closed, kind: def.kind || 'Side',
      });
    }
    rows.sort((a, b) => (a.kind === 'Chronicle' ? 0 : 1) - (b.kind === 'Chronicle' ? 0 : 1));
    return rows;
  }
  function questTitle() {
    const q = G.quests.mq;
    if (!q || q.done) return { title: 'The Reach is quiet', kind: 'Chronicle', obj: [] };
    const def = C.QUESTS.mq;
    return { title: def.title, kind: def.kind, obj: [def.stages[Math.min(q.stage, def.stages.length - 1)].obj] };
  }

  function addXp(n) {
    if (!G.player) return;
    n = Math.round(n * (G.skills.h_trophy ? 1.25 : 1) * (G.flags.synod_warrant ? 1.05 : 1));
    G.player.xp += n;
    let need = xpNeed(G.player.level);
    while (G.player.xp >= need && G.player.level < LEVEL_CAP) {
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
    get calling() { return G.callingId; },
    flag(n, v) { if (v === undefined) return G.flags[n]; G.flags[n] = v; return v; },
    has(id) { return hasItem(id); }, count(id) { return G.inv[id] || 0; },
    questActive(id) { const q = G.quests[id]; return !!q && !q.done && !q.closed; },
    pay(n) {
      if (G.player.gold < n) { toast('Not enough sovereigns.', 'bad'); return false; }
      G.player.gold -= n; toast('-' + n + ' sovereigns', 'gold'); return true;
    },
    give(id, n) { giveItem(id, n || 1); }, take(id, n) { takeItem(id, n || 1); },
    item(id, n) { giveItem(id, n || 1); },
    gold(n) { G.player.gold += n; toast('+' + n + ' sovereigns', 'gold'); },
    xp(n) { addXp(n); },
    startQuest, stage(id, n) { if (C.QUESTS[id]) stageQuest(id, n || 0); },
    finishQuest(id) { if (C.QUESTS[id]) finishQuest(id); },
    quest(id) { return G.quests[id] ? G.quests[id].stage : 0; },
    companion(id) { setCompanion(id); },
    affinity(id, n) { G.affinity[id] = (G.affinity[id] || 0) + n; },
    unlock(id) { unlockCodex(id, false); },
    heal(n) { if (!G.player) return; G.player.hp = Math.min(G.player.maxHp, G.player.hp + n); E.floatText(G.player.x, G.player.y - 60, '+' + n, '#b6e59a', 'heal'); E.burst(G.player.x, G.player.y - 40, 10, { col: '#b6e59a', glow: true, life: .8, speed: 40 }); },
    buy(id, price, n) {
      n = n || 1;
      const cost = Math.round(price * n);
      if (G.player.gold < cost) { toast('Not enough sovereigns.', 'bad'); return false; }
      G.player.gold -= cost; giveItem(id, n); return true;
    },
    teleportHint(z) { toast('The way is open. Look to your map (M).', 'voice'); },
    say(t) { toast(t, 'voice'); },
    setFlag(n, v) { G.flags[n] = v; },
    set(name, v) { G[name] = v; },
    startGolems() { startGolems(); },
    startAegis() { startAegis(); },
    startWeaver() { startWeaver(); },
    startPart3() { startPart3(); },
    startPart4() { startPart4(); },
    startWearer() { startWearer(); },
    ending(key) { endGame(key || 'bookone'); },
  };

  // ---------------------------------------------------------------- companion
  function setCompanion(id) {
    if (id !== 'lyra' && id !== 'kaelen') { G.companion = null; return; }
    if (id === 'lyra') {
      const n = C.NPCS.lyra;
      G.companion = {
        kind: 'companion', id: 'lyra', name: 'Lyra Ashgrove', x: G.player.x - 40, y: G.player.y + 12,
        fx: 0, fy: 1, speed: 0, phase: 0, look: Object.assign({}, n.look), hp: 140, maxHp: 140,
        voice: 80, maxVoice: 80, state: {}, cooldown: 2, radius: 11, height: 96, weapon: 'knife',
        shield: 0, mode: 'follow', down: 0, cds: {}, ability: 'tending', portrait: 'lyra',
      };
      toast('Lyra Ashgrove walks with you, as far as the gate.', 'voice');
    } else if (id === 'kaelen') {
      const n = C.NPCS.kaelen;
      G.companion = {
        kind: 'companion', id: 'kaelen', name: 'Kaelen Vance', x: G.player.x - 40, y: G.player.y + 12,
        fx: 0, fy: 1, speed: 0, phase: 0, look: Object.assign({}, n.look), hp: 210, maxHp: 210,
        voice: 40, maxVoice: 40, state: {}, cooldown: 1, radius: 12, height: 100, weapon: 'longsword',
        shield: 0, mode: 'follow', down: 0, cds: {}, ability: 'dissonant', portrait: 'kaelen',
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
    p.action = heavy ? 'heavy' : (p.combo % 3 === 2 ? 'light3' : p.combo % 3 === 1 ? 'light2' : 'light1');
    // Weapon speed changes the field swing, never the damage.
    p.actionDur = (heavy ? .82 : .42) / (weaponDef().speed || 1);
    p.actionT = 0; p.hitDone = false; p.combo = heavy ? 0 : (p.combo + 1) % 3; p.comboT = 1.2;
    p.guarding = false;
    sfx('swing');
    E.dust(p.x, p.y, 3);
    const ang = aimAngle();
    p.lungeT = heavy ? .16 : .11;
    p.lungeSp = heavy ? 300 : 210;
    p.lungeX = Math.cos(ang); p.lungeY = Math.sin(ang);
    p.vfx = p.lungeX; p.vfy = p.lungeY;
    if (heavy) { p.stamina -= 8; E.shake(.15, .2); }
  }

  function playerHeavy() { playerAttack(true); }

  function aimAngle() {
    const p = G.player;
    if (G.lockTarget && !G.lockTarget.dead) return Math.atan2(G.lockTarget.y - p.y, G.lockTarget.x - p.x);
    return Math.atan2(G.input.aimY - p.y + 40, G.input.aimX - p.x);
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
      if (heavy && G.skills.b_reaver) dmg *= 1.18;
      if (G.skills.b_edge && !heavy) dmg *= 1.15;
      if (G.skills.b_riposte && p.riposteT > 0) dmg *= 2.2;
      if (G.skills.b_execute && en.staggerT > 0) dmg *= 1.45;
      if (crit) dmg *= 1.7;
      dmg = Math.round(dmg);
      damageEnemy(en, dmg, { crit, heavy, angle: a, combo: p.combo });
      if (!en.dead && G.equip.weapon === 'pistol' && p.pistolLoaded) {
        p.pistolLoaded = 0;
        damageEnemy(en, 4, {});
        E.spark(en.x, en.y - 52, '#8ee6d2', 12, 200);
        E.floatText(en.x, en.y - (en.height || 60) - 8, 'shot', '#8ee6d2', 'small');
      }
      if (!en.dead && p.callingId === 'penitent' && heavy) {
        en.burnT = 3; en.burnDps = 3;
        E.spark(en.x, en.y - 44, '#ff9a5a', 10, 170);
      }
      if (G.skills.b_momentum && p.combo === 2 && !heavy) en.poise -= 12;
      if (G.skills.b_glass || (G.skills.b_tideless && !heavy)) {
        for (let i = 0; i < 3; i++) E.addParticle({ x: en.x, y: en.y - 40, vx: rand(-60, 60), vy: rand(-90, -20), life: .7, max: .7, size: 2.5, col: '#8ee6d2', type: 'streak', grav: 300, glow: true });
        if (G.skills.b_tideless && !heavy) { en.shardT = Math.max(en.shardT || 0, 2); en.shardDmg = (en.shardDmg || 0) + 4; }
        else if (!en.shardT || en.shardT <= 0) { en.shardT = 2; en.shardDmg = (en.shardDmg || 0) + 4; }
      }
      if (G.skills.b_blooded && en.hp <= 0) g.heal(Math.round(p.maxHp * .1));
      p.riposteT = 0;
      E.hitstop = Math.max(E.hitstop || 0, 0);
      G.hitstop = Math.max(G.hitstop, heavy ? .085 : .055);
      E.shake(heavy ? .3 : .16, .22);
      E.hurtFlash ? null : null;
    }
    if (hits) { E.screenFlash(255, 220, 160, .05, .12); }
    if (hits && heavy && G.skills.b_reaver) {
      p.stamina = Math.min(p.maxStamina, p.stamina + 5);
      E.floatText(p.x, p.y - 84, '+5 stamina', '#d9c483', 'small');
    }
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
      G.bossActive = false; G.bossBar = false; G.flags.boss_down = 1;
      E.screenFlash(180, 255, 230, .5, 1.2); E.shake(.6, 1.2); sfx('boss');
      if (RES.UI) RES.UI.boss(null);
      save();
      return;
    }
    // loot
    const drops = ['herb', 'tallow', 'flint', 'thread', 'hide', 'brass', 'reed', 'hushwool'];
    if (Math.random() < .7) giveItem(drops[(Math.random() * drops.length) | 0], 1);
    if (Math.random() < .5) G.player.gold += Math.round((2 + Math.floor(Math.random() * 5)) * (G.skills.h_scavenge ? 1.5 : 1));
    if (en.elite) { giveItem('glass', 1); addXp(80); }
    if (G.net.role === 'host' && G.net.connected) coSendEvent({ kind: 'death', x: en.x, y: en.y, xp: d.xp || 20 });
    if (RES.UI) RES.UI.refreshHUD();
  }

  function damagePlayer(amount, opts) {
    const p = G.player;
    if (!p || p.dead) return;
    opts = opts || {};
    if (opts.source && opts.source.kind === 'enemy') {
      const diff = difficultyDef();
      amount *= opts.source.boss ? diff.bossDmg : diff.enemyDmg;
    }
    // The Penitent's Glass-fire passive turns part of the Hush aside.
    if (G.callingId === 'penitent' && opts.source && (opts.source.type === 'quiet' || opts.source.type === 'swarm')) amount *= .8;
    if (p.dodging > 0) return;
    if (p.guarding && p.parryT > 0) {
      // perfect parry
      p.parryT = 0; p.guarding = false; p.riposteT = G.skills.b_duelist ? 3.2 : 2.2;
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
      const heavyBlow = !!opts.heavy || amount >= 18;
      if (G.skills.b_guard && heavyBlow && !p.guardHeavyUsed) {
        p.guardHeavyUsed = 1;
        amount = 0;
        E.floatText(p.x, p.y - 70, 'BLOCKED', '#ffd9a0', 'crit');
        E.shockwave(p.x, p.y, 10, 80, '#ffd9a0', .5, 3);
        sfx('parry');
      } else if (G.skills.b_guard || p.stamina > 0) {
        // Iron Guard also cuts the printed 35% off the guard's stamina cost.
        p.stamina -= amount * (G.skills.b_guard ? 1.04 : 1.6);
        amount *= G.skills.b_guard ? .18 : .28;
        E.spark(p.x + Math.cos(opts.angle || 0) * 20, p.y - 42, '#ffd9a0', 8, 140);
      }
      if (p.guarding && G.skills.b_steadfast) amount *= .9;
      if (amount <= 0) { if (RES.UI) RES.UI.refreshHUD(); return; }
      if (p.stamina <= 0) {
        if (p.callingId === 'quarry' && !p.loadBearingUsed) {
          p.loadBearingUsed = 1; p.stamina = 1;
          E.floatText(p.x, p.y - 70, 'LOAD-BEARING', '#ffd9a0', 'crit');
          toast('Load-Bearing holds the guard.', 'good');
        } else {
          p.stamina = 0; p.guarding = false; toast('Guard broken.', 'bad');
        }
      }
    }
    if (p.shield > 0) {
      const soak = Math.min(p.shield, amount);
      p.shield -= soak; amount -= soak;
      if (soak > 0) E.floatText(p.x, p.y - 64, 'warded ' + Math.round(soak), '#8ee6d2', 'small');
      if (amount <= 0) { if (RES.UI) RES.UI.refreshHUD(); return; }
    }
    if (p.ward > 0) amount *= .6;
    amount = Math.max(1, Math.round(amount * (1 - ((armorDef().def || 0) + offhandDef()) * .012)));
    p.hp -= amount; p.hurtT = .25; G.hitstop = Math.max(G.hitstop, .06);
    E.floatText(p.x + rand(-6, 6), p.y - 74, '-' + amount, '#ff9a86');
    E.hurtFlash(.45); E.shake(.2, .2); sfx('hurt');
    if (p.hp <= 0) playerDeath();
    if (RES.UI) RES.UI.refreshHUD();
  }

  function playerDeath() {
    const p = G.player;
    if (p.dead) return;
    // A boss party wipe ends the line before the passive can be a field revive;
    // leave the death/retry path intact instead of clearing its offer.
    if (!G.bossRetry && G.skills.b_unbroken && !p.usedUnbroken) {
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
    G.bossRetry = null;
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

  function canRetryBoss() {
    return !!(G.bossRetry && (G.bossRetry.group || []).some(e => e && e.boss));
  }

  // Restore the room, not the page. The same world enemies are reset to their
  // authored pools and the same boss encounter is rebuilt with the player at
  // full strength. Story flags and the save are untouched until the retry wins.
  function retryBoss() {
    if (!canRetryBoss() || !G.player) return false;
    const retry = G.bossRetry;
    if (retry.zone && retry.zone !== G.zoneKey) return false;
    const p = G.player;
    G.battle = null;
    G.mode = 'play';
    p.dead = false; p.hp = p.maxHp; p.voice = p.maxVoice; p.stamina = p.maxStamina;
    p.action = ''; p.actionT = 0; p.guarding = false; p.dodging = 0; p.parryT = 0; p.riposteT = 0;
    p.usedUnbroken = 0; p.guardHeavyUsed = 0; p.loadBearingUsed = 0;
    p.pistolLoaded = p.callingId === 'corsair' ? 1 : 0; p.lightHits = 0;
    if (G.companion) {
      G.companion.hp = G.companion.maxHp; G.companion.voice = G.companion.maxVoice || 40;
      G.companion.down = 0; G.companion.shield = 0; G.companion.cds = {};
    }
    for (const en of retry.group) {
      if (!en) continue;
      en.dead = false; en.alive = true; en.fade = 0; en.hp = en.maxHp; en.poise = en.maxPoise;
      en.state = 'idle'; en.staggerT = 0; en.phase2 = false; en.burnTurns = 0; en.burnDmg = 0;
      en.shardT = 0; en.shardDmg = 0; en.atk = null; en.t = 0; en.wind = 0; en.rec = 0; en.tel = null; en.summonCd = 6;
      if (!G.enemies.includes(en)) G.enemies.push(en);
    }
    G.boss = retry.group.find(e => e.boss) || null;
    G.bossActive = !!G.boss; G.bossBar = !!G.boss;
    G.flags.boss_kind = retry.bossKind || G.flags.boss_kind;
    G.bossRetry = null;
    const started = startBattle(retry.group, { boss: true, ally: retry.ally || null });
    if (!started) { G.bossRetry = retry; return false; }
    applyBossOpening(G.battle, retry.bossKind || G.flags.boss_kind);
    return true;
  }

  // ---------------------------------------------------------------- songs
  const SONGS = {
    tending: { name: 'Tending Note', cost: 14, cd: 2.4, skill: 's_tending', desc: 'Mend 34 health.' },
    fifth: { name: 'Falling Fifth', cost: 22, cd: 5, skill: 's_fifth', desc: 'Stun every Cacophony near.' },
    root: { name: 'Root Note', cost: 26, cd: 8, skill: 's_root', desc: 'A ward for 12 seconds.' },
    name: { name: 'Read the Name', cost: 18, cd: 6, skill: 's_name', desc: 'Rend one enemy and stop it.' },
  };
  function songPower() {
    const p = G.player;
    return (G.equip.charm === 'fork_charm' ? 1.25 : 1) * (G.skills.s_bright ? 1.2 : 1) * (1 + ((p ? p.level : 1) - 1) * .04);
  }
  function songHealing() {
    const p = G.player;
    return (34 + ((p ? p.level : 1) * 2) + (G.skills.s_breath ? 10 : 0)) * (G.skills.s_hum ? 1.1 : 1);
  }
  function wardCompanion(amount) {
    if (!G.companion || G.companion.hp <= 0) return;
    G.companion.shield = Math.min(40, (G.companion.shield || 0) + amount);
    E.floatText(G.companion.x, G.companion.y - 80, '+' + amount + ' companion ward', '#8ee6d2', 'heal');
  }
  function songUnlocked(id) { return !SONGS[id].skill || !!G.skills[SONGS[id].skill]; }
  function castSong(id) {
    const p = G.player;
    if (!p || p.dead || G.mode !== 'play') return;
    const s = SONGS[id];
    if (!songUnlocked(id)) { toast('You have not learned that song.', 'bad'); return; }
    if ((p.cooldowns[id] || 0) > 0) { toast('The note is still sounding.', 'bad'); return; }
    const cost = Math.round(s.cost * (G.skills.s_breath ? .8 : 1) * (G.skills.s_hum ? .9 : 1) * (G.equip.charm === 'fork_charm' ? .9 : 1) * (p.callingId === 'cantor' ? .8 : 1));
    if (p.voice < cost) { toast('Your voice is spent.', 'bad'); return; }
    const quiet = G.enemies.find(e => e.type === 'quiet' && !e.dead && dist(e, p) < 170);
    if (quiet) { toast('The Quiet has taken your voice. Fight it with iron.', 'bad'); return; }
    p.voice -= cost; p.cooldowns[id] = s.cd;
    p.action = 'cast'; p.actionT = 0; p.actionDur = 1.1; p.castSong = id; p.hitDone = false;
    sfx('song', id);
    E.shockwave(p.x, p.y, 10, 60, id === 'fifth' ? '#ffd9a0' : '#8ee6d2', .5, 2);
    for (let i = 0; i < 12; i++) E.noteFx(p.x + rand(-16, 16), p.y - rand(20, 70), id === 'fifth' ? '#ffd9a0' : '#8ee6d2');
    if (G.skills.s_grace) { p.shield = (p.shield || 0) + 40; E.floatText(p.x, p.y - 80, '+40 ward', '#8ee6d2', 'heal'); }
    if (G.skills.s_narrow) p.narrowT = 6;
    if (RES.UI) RES.UI.closeSongs();
  }

  function resolveSong(id) {
    const p = G.player;
    const healing = songHealing();
    const power = songPower();
    let echoTarget = null;
    if (id === 'tending') {
      g.heal(Math.round(healing * power));
      if (G.companion && G.skills.s_unison) { G.companion.hp = Math.min(G.companion.maxHp, G.companion.hp + Math.round(healing * power)); }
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
      p.ward = G.skills.s_bright ? 15 : 12; E.shockwave(p.x, p.y, 10, 170, '#8ee6d2', 1, 3);
      for (let i = 0; i < 18; i++) E.addParticle({ x: p.x + rand(-34, 34), y: p.y - rand(0, 40), vx: 0, vy: -rand(10, 40), life: 1.4, max: 1.4, size: rand(1.5, 3), col: '#8ee6d2', type: 'dot', glow: true });
    } else if (id === 'name') {
      const t = G.lockTarget && !G.lockTarget.dead ? G.lockTarget : G.enemies.filter(e => !e.dead).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (t && dist(t, p) < 280) {
        const dmg = Math.round(46 * power);
        damageEnemy(t, dmg, { crit: true });
        echoTarget = t;
        t.staggerT = 3.4; t.state = 'stagger'; t.atk = null;
        E.shockwave(t.x, t.y, 8, 100, '#c0a6ff', .8, 3);
        E.floatText(t.x, t.y - 90, 'NAMED', '#c0a6ff', 'crit');
      } else toast('There is no name within hearing.', 'bad');
    }
    if (G.companion && G.skills.s_unison && id !== 'tending') wardCompanion(20);
    if (G.skills.s_hold) {
      p.shield = (p.shield || 0) + 12;
      wardCompanion(12);
      E.floatText(p.x, p.y - 88, '+12 ward', '#8ee6d2', 'heal');
    }
    if (G.skills.s_chord) { p.echoT = .8; p.echoSong = id; p.echoTarget = echoTarget; }
  }

  // A Resonant Chord repeats the song once at half strength. The field timer
  // keeps the echo on the game clock, so a save, zone change or battle entry
  // cannot leave a stale effect behind.
  function resolveSongEcho(id, target) {
    const p = G.player;
    if (!p || p.dead || !id) return;
    const power = songPower();
    const healing = songHealing();
    const echo = G.skills.s_choir ? .75 : .5;
    if (id === 'tending') {
      const amount = Math.max(1, Math.round(healing * power * echo));
      g.heal(amount);
      if (G.companion && G.skills.s_unison) { G.companion.hp = Math.min(G.companion.maxHp, G.companion.hp + amount); }
      E.floatText(p.x, p.y - 84, 'ECHO +' + amount, '#8ee6d2', 'heal');
    } else if (id === 'fifth') {
      let hit = 0;
      for (const en of G.enemies) {
        if (en.dead || dist(en, p) >= 190) continue;
        en.staggerT = Math.min(4.2, (en.staggerT || 0) + 1.3);
        en.state = 'stagger'; en.atk = null;
        E.floatText(en.x, en.y - (en.height || 60), 'ECHO', '#ffd9a0', 'small');
        hit++;
      }
      if (hit) E.shockwave(p.x, p.y, 14, 160, '#ffd9a0', .6, 3);
    } else if (id === 'root') {
      p.ward = Math.min(24, (p.ward || 0) + Math.round(12 * echo));
      E.shockwave(p.x, p.y, 10, 150, '#8ee6d2', .7, 2);
      E.floatText(p.x, p.y - 84, 'ECHO WARD', '#8ee6d2', 'heal');
    } else if (id === 'name') {
      if (target && !target.dead && dist(target, p) < 280) {
        damageEnemy(target, Math.max(1, Math.round(46 * power * echo)), { crit: false });
        target.staggerT = Math.max(target.staggerT || 0, 1.7);
        E.floatText(target.x, target.y - 84, 'ECHO', '#c0a6ff', 'crit');
      }
    }
    if (G.companion && G.skills.s_unison && id !== 'tending') wardCompanion(10);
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
    // Field burn runs even while contact is suppressed, so a Glass-fire heavy
    // attack keeps working before the hounds close to a command battle.
    if (en.burnT > 0) {
      en.burnT = Math.max(0, en.burnT - dt);
      en.burnTick = (en.burnTick || 0) + dt;
      if (en.burnTick >= 1) {
        en.burnTick -= 1;
        en.hp -= en.burnDps || 3;
        E.floatText(en.x, en.y - (en.height || 60), en.burnDps || 3, '#ff9a5a', 'small');
        E.spark(en.x, en.y - 38, '#ff9a5a', 8, 130);
        if (en.hp <= 0) { killEnemy(en); return; }
      }
    }
    if (G.encounterCd > 0 || G.mode !== 'play') return;
    const p = G.player; if (!p || p.dead) return;
    const dd = dist(en, p);
    const d = C.ENEMIES[en.type] || C.ENEMIES.hound;
    const hush = G.skills.s_narrow && (p.narrowT || 0) > 0 ? .55 : 1;
    if (en.state === 'idle') {
      en.speed = 0;
      if (dd < (d.aggro || 240) * 1.4 * hush) { en.state = 'chase'; sfx('tell'); }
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

  function windupTime(kind) {
    let d = kind === 'hound' ? .5 : kind === 'golem' ? 1.1 : kind === 'boss' ? .9 : .72;
    if (G.skills.h_ear) d = Math.max(.3, d - .25);
    if (kind === 'hound' && G.flags.hound_calm) d *= 1.25;
    return d;
  }

  function beginWindup(en, d, target) {
    const kind = d.kind;
    en.state = 'windup'; en.wind = 0;
    en.windDur = windupTime(kind);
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
      G.projectiles.push({ x: en.x + Math.cos(ang) * 20, y: en.y - 36, vx: Math.cos(ang) * 300, vy: Math.sin(ang) * 300, life: 2, dmg: d.dmg * difficultyDef().enemyDmg, col: '#a6e6ff', kind: 'bolt', angle: ang, friendly: false });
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
        c.fx = Math.cos(a); c.fy = Math.sin(a); c.phase += dt * 8; c.speed = sp;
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
      if (n.routes) {
        const bucket = hourBucket();
        if (n.routeKey !== bucket) { n.routeKey = bucket; n.routeIdx = 0; n.routeWait = 0; n.target = null; }
        const route = n.routes[bucket];
        if (n.routeWait > 0) { n.routeWait -= dt; n.speed = 0; }
        else if (route && route.length) {
          if (!n.target) { const wp = route[n.routeIdx % route.length]; n.target = [wp[0], wp[1]]; }
          const dx = n.target[0] - n.x, dy = n.target[1] - n.y, d = Math.hypot(dx, dy);
          if (d < 4) { n.routeIdx = (n.routeIdx + 1) % route.length; n.routeWait = rand(3, 7); n.target = null; n.speed = 0; }
          else { const sp = 52; n.x += dx / d * sp * dt; n.y += dy / d * sp * dt; n.fx = dx / d; n.fy = dy / d; n.phase += dt * 8; n.speed = sp; }
        } else n.speed = 0;
      } else {
        if (n.wander && n.timer <= 0 && !n.talking) {
          n.timer = rand(2.4, 6);
          const a = Math.random() * TAU, r = Math.random() * n.wander * 26;
          n.target = [n.home[0] + Math.cos(a) * r, n.home[1] + Math.sin(a) * r];
        }
        if (n.target) {
          const dx = n.target[0] - n.x, dy = n.target[1] - n.y, d = Math.hypot(dx, dy);
          if (d < 4) { n.target = null; n.speed = 0; }
          else { const sp = 42; n.x += dx / d * sp * dt; n.y += dy / d * sp * dt; n.fx = dx / d; n.fy = dy / d; n.phase += dt * 7; n.speed = sp; }
        } else n.speed = 0;
      }
      const p = G.player;
      if (p && dist(n, p) < 110) { n.showName = true; } else n.showName = false;
      n.interactGlow = p && dist(n, p) < 78 && G.mode === 'play';
    }
    // quest markers
    for (const n of G.npcs) {
      n.questMark = null;
      if (n.npcId === 'lyra' && (!G.quests.mq || G.quests.mq.stage <= 1 || (G.quests.mq && G.quests.mq.stage === 4))) n.questMark = 'main';
      if (n.npcId === 'harrow' && G.flags.need_gate && !G.flags.gate_open) n.questMark = 'main';
      if (n.npcId === 'kaelen' && G.flags.reed_taken && !G.flags.reed_note) n.questMark = 'side';
      if (n.npcId === 'kaelen' && G.flags.mq_stage >= 2 && G.flags.mq_stage < 5) n.questMark = 'main';
      if (n.npcId === 'rooke' && (!G.flags.rooke_boots || (G.flags.boots_delivered && !G.flags.boots_returned))) n.questMark = 'side';
      if (n.npcId === 'hetty' && (!G.flags.hetty_crates || G.flags.crates_heard && !G.flags.hetty_paid)) n.questMark = 'side';
      if (n.npcId === 'sable' && (!G.flags.studio_met || G.flags.stones_done && !G.flags.stones_rewarded)) n.questMark = 'side';
      if (n.npcId === 'orla' && G.inv.boots) n.questMark = 'side';
      if (n.npcId === 'ada' && !G.flags.reed_done) n.questMark = 'side';
      if (n.npcId === 'tam' && G.flags.reed_taken && !G.flags.reed_note) n.questMark = 'side';
      if (n.npcId === 'tomas' && (!G.quests.tomas || (!G.quests.tomas.done && G.quests.tomas.stage < 2))) n.questMark = 'side';
      if (n.npcId === 'bettany' && (!G.quests.bees || (!G.quests.bees.done && G.quests.bees.stage < 2))) n.questMark = 'side';
      if (n.npcId === 'sablewg' && G.flags.part3 && G.flags.mq_stage < 13) n.questMark = 'main';
      if (n.npcId === 'vanedw' && G.flags.part4 && G.flags.mq_stage < 17) n.questMark = 'main';
      if (n.npcId === 'vane' && G.flags.crates_heard && !G.flags.vane_told) n.questMark = 'main';
      // Lamp, Quota and Hound are findable before they are accepted. Harrow's
      // lamp is offered before the Rite; the other two stay available after
      // the Greening, because they are not Oakhaven tasks.
      if (n.npcId === 'harrow' && !G.flags.lamp_done && !G.flags.lamp_closed) n.questMark = n.questMark || 'side';
      if ((n.npcId === 'bettany' || n.npcId === 'vosk') && G.quests.lamp && !G.quests.lamp.done && !G.quests.lamp.closed && !G.flags.lamp_light) n.questMark = n.questMark || 'side';
      if (n.npcId === 'tobiah' && !G.flags.ledger_done && (G.flags.mq_stage || 0) >= 2) n.questMark = n.questMark || 'side';
      if (n.npcId === 'tam' && !G.flags.hound_done && (G.flags.mq_stage || 0) >= 2) n.questMark = n.questMark || 'side';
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
    // Hidden caches only exist for a Lantern-Keeper; without the skill the
    // nearest search must ignore them entirely, not merely skip the prompt.
    const it = W.nearest(G.zone, G.player.x, G.player.y, 84, null,
      o => !o.hidden || !!(G.skills.h_lamp || G.flags.lamp_ward));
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
      case 'houndbed': tryHoundBed(t); break;
      case 'skep': murmurSkep(t); break;
      case 'fleece': takeFleece(t); break;
      case 'bough': strikeBough(t); break;
      case 'scree': throwStone(t); break;
      case 'wagon': deliverBough(t); break;
      case 'coil': takeCoil(t); break;
      case 'bossgate': tryBoss(t); break;
      case 'aegis': tryAegis(t); break;
      case 'press': takePress(t); break;
      case 'weaver': tryWeaver(t); break;
      case 'tombs': ringTombs(t); break;
      case 'silk': takeSilk(t); break;
      case 'valve': takeValve(t); break;
      case 'lifttank': patchTank(t); break;
      case 'shade': toast('A cold spot in the grass. The Hush is thin here.', 'voice'); E.screenFlash(140, 160, 190, .18, .5); break;
      default: toast('Nothing happens.', 'voice');
    }
  }

  function openNPC(npc) {
    if (!npc) return;
    if (!Number.isFinite(npc.x) && Array.isArray(npc.pos)) { npc.x = npc.pos[0]; npc.y = npc.pos[1]; }
    if (npc.kind === 'crowd') {
      const lines = npc.lines || ['...'];
      npc.lineIdx = (npc.lineIdx || 0) % lines.length;
      toast(lines[npc.lineIdx], 'voice');
      npc.lineIdx = (npc.lineIdx + 1) % lines.length;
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
    if (G.dialogue && G.dialogue.tree === 'story' && id === 'greening' && G.flags.mq_stage === 7) stageQuest('mq', 8);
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

  // Story scenes have no NPC to reopen. If a scene still has a continuation
  // or a choice, closing it would strand the chronicle in the middle of a beat.
  // The choice itself may still end the scene with an explicit "Not yet".
  function canCloseDialogue() {
    if (!G.dialogue) return true;
    if (G.dialogue.npc || (G.dialogue.tree !== 'story' && G.dialogue.tree !== 'finale')) return true;
    const tree = C.DIALOGUES[G.dialogue.tree];
    const node = tree && typeof G.dialogue.node === 'string' && own(tree.nodes, G.dialogue.node) ? tree.nodes[G.dialogue.node] : null;
    if (!node) return true;
    if (node.next !== null && node.next !== undefined) return false;
    return !(node.choices && availableChoices(node).length);
  }

  function endDialogue() {
    const wasFinale = G.dialogue && G.dialogue.tree === 'finale';
    G.mode = G.battle ? 'battle' : (G.mode === 'ending' ? 'ending' : 'play');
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
    G.bossRetry = null; G.boss = null; G.bossActive = false; G.bossBar = false;
    if (RES.UI && RES.UI.boss) RES.UI.boss(null);
    if (G.skills.h_watch) { p.inv.tonic = (p.inv.tonic || 0) + 1; }
    if (G.skills.h_longroad) {
      p.inv.tonic = (p.inv.tonic || 0) + 1;
      if (G.companion && G.companion.hp > 0) G.companion.hp = Math.min(G.companion.maxHp, G.companion.hp + Math.round(G.companion.maxHp * .2));
    }
    G.lastLamp = { zone: G.zoneKey, x: t.x, y: t.y + 26 };
    G.flags.tomas_called_off = 0;
    G.houndWatch = null;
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
    if (t.hidden && !(G.skills.h_lamp || G.flags.lamp_ward)) return;
    t.taken = true;
    const id = t.data.item, n = (t.data.n || 1) * (G.skills.h_forager ? 2 : 1) + (G.skills.h_scavenge ? 1 : 0);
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

  // The hound-bed is a place, not a fight: Tam sends the player here, and the
  // choice is made in the story card before the hound is ever a battle enemy.
  function tryHoundBed(t) {
    if (!G.quests.hound || G.quests.hound.done || G.quests.hound.closed) {
      toast('The hollow smells of old dogs and rain. Nothing is in it now.', 'voice');
      return;
    }
    if (G.flags.hound_done) { toast('Only the pressed grass and a few old bones.', 'voice'); return; }
    openStory('houndWait');
  }

  function hourBucket() {
    const h = ((G.world && G.world.tod != null ? G.world.tod : .7) * 24) % 24;
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 17) return 'afternoon';
    if (h >= 17 && h < 21) return 'evening';
    return 'night';
  }

  function crowdLine() {
    if (G.mode !== 'play' || !G.player || G.zoneKey !== 'oakhaven') return null;
    const near = G.crowd.filter(c => Math.hypot(c.x - G.player.x, c.y - G.player.y) < 560);
    if (!near.length) return null;
    const c = near[(Math.random() * near.length) | 0];
    const lines = c.lines || [];
    if (!lines.length) return null;
    c.lineIdx = (c.lineIdx || 0) % lines.length;
    const line = lines[c.lineIdx];
    c.lineIdx = (c.lineIdx + 1) % lines.length;
    return c.name + ': ' + line;
  }

  function murmurSkep(t) {
    const s = t.data;
    const told = G.flags.bees_told || 0;
    if (!G.quests.bees || G.quests.bees.done) { toast('The skep is quiet. Whatever the bees were keeping, they have it now.', 'voice'); return; }
    if (told & s.bit) { toast('The straw hums low, like a kettle thinking about it.', 'voice'); return; }
    if (Math.hypot(t.x - G.player.x, t.y - G.player.y) > 2.4 * 46) { toast('That is too far from the straw. Get close, and keep your voice in your chest.', 'bad'); return; }
    if (noiseLevel() >= 5.2) {
      toast('Your boots and your breath are too loud. The straw goes still. Stand a moment, then murmur again.', 'bad');
      E.shockwave(t.x, t.y, 4, 46, '#8a7a50', .35, 2);
      sfx('tell');
      return;
    }
    G.flags.bees_told = told | s.bit;
    toast(s.news + ' ' + s.told, 'voice');
    E.shockwave(t.x, t.y, 6, 70, '#e0c070', .6, 2);
    sfx('tell');
    if (G.flags.bees_told === 7) {
      stageQuest('bees', 1);
      toast('All three skeps have had their news. Bettany will want to hear it.', 'good');
      addXp(60);
    }
    save();
  }

  function murmurNear() {
    if (G.mode !== 'play' || !G.zone || !G.player) return;
    if (G.net.role === 'guest' && G.net.connected) { toast('In your friend\'s world, only they can speak for the Reach.', 'voice'); return; }
    let best = null, bd = 2.4 * 46;
    for (const it of G.zone.interact) {
      if (it.kind !== 'skep') continue;
      const d = Math.hypot(it.x - G.player.x, it.y - G.player.y);
      if (d < bd) { bd = d; best = it; }
    }
    if (!best) { toast('There is no straw close enough to murmur to.', 'voice'); return; }
    murmurSkep(best);
  }

  function takeFleece(t) {
    if (!G.quests.tomas || G.quests.tomas.done) { toast('The sacking is empty. The mill has not carded fleece since the engine stopped.', 'voice'); return; }
    if (G.flags.tomas_wool) { toast('You have all the wool the work will want.', 'voice'); return; }
    G.flags.tomas_wool = 1;
    giveItem('fleece', 1);
    toast('You take a bundle of grey fleece from the open sacking. Nobody has carded it since the engine stopped.', 'voice');
    save();
  }

  function gustUp() { return G.zoneKey === 'reach' && !!G.gustOn; }

  function boughState() {
    if (!G.quests.tomas || G.quests.tomas.done || G.flags.tomas_felled) return 'done';
    if (G.flags.tomas_called_off) return 'off';
    return gustUp() ? 'gust' : 'quiet';
  }

  function updateGusts(dt) {
    if (G.zoneKey !== 'reach') {
      if (G.gustOn) { G.gustOn = false; G.gustT = 0; }
      return;
    }
    if (G.gustT == null) G.gustT = 8;
    G.gustT -= dt;
    if (G.gustT > 0) return;
    if (G.gustOn) {
      G.gustOn = false;
      G.gustT = 26 + Math.random() * 12;
    } else {
      G.gustOn = true;
      G.gustT = 9;
      toast('A gust comes up the clearing. The oaks lean, and the wood is loud with leaves.', 'voice');
    }
  }

  // A ringing stroke puts a hound on you. If it reaches the tree in chase within
  // fourteen seconds, Tomas calls the felling off for the rest of the day.
  function updateHoundWatch(dt) {
    const w = G.houndWatch;
    if (!w) return;
    w.t += dt;
    if (w.t > 14) { G.houndWatch = null; return; }
    const bx = C.BOUGH.pos[0], by = C.BOUGH.pos[1];
    for (let i = 0; i < G.enemies.length; i++) {
      const en = G.enemies[i];
      if (en.dead || en.type !== 'hound') continue;
      if (en.state !== 'chase' && en.state !== 'windup') continue;
      if (Math.hypot(en.x - bx, en.y - by) > 16 * 46) continue;
      G.enemies.splice(i, 1);
      G.houndWatch = null;
      G.flags.tomas_called_off = 1;
      G.flags.tomas_strikes = 0;
      G.flags.tomas_wraps = 0;
      G.flags.tomas_distracted = 0;
      toast('The iron-bough rang and a hound came up. Tomas called it off with two falling notes. He says to leave the wood a day to forget the hour.', 'bad');
      E.noteFx(bx, by - 46, '#ffd98a');
      E.noteFx(bx + 26, by - 68, '#ffd98a');
      sfx('tell');
      save();
      return;
    }
  }

  function ringBough(t) {
    toast('The bough rings like a bell, struck in a cupboard. A hound answers somewhere in the wood.', 'bad');
    const p = G.player;
    let hound = null;
    for (const en of G.enemies) {
      if (!en.dead && en.type === 'hound' && Math.hypot(en.x - p.x, en.y - p.y) < 900) { hound = en; break; }
    }
    if (!hound) { hound = makeEnemy('hound', p.x + rand(-90, 90), p.y - 120, {}); G.enemies.push(hound); }
    hound.state = 'chase'; hound.target = p;
    G.houndWatch = { t: 0 };
    sfx('tell'); E.shake(.2, .4);
  }

  function strikeBough(t) {
    if (!G.quests.tomas || G.quests.tomas.done) { toast('The stump of the iron-bough, sawn clean and chalked.', 'voice'); return; }
    if (G.flags.tomas_felled) { toast('It is down. The log lies at the foot of the stump. Carry it, do not run it.', 'voice'); return; }
    if (G.flags.tomas_called_off) { toast('Tomas has called the felling off. Leave the wood a day to forget the hour.', 'bad'); return; }
    const wraps = G.flags.tomas_wraps || 0;
    const stones = G.flags.tomas_distracted || 0;
    const quiet = wraps > 0 || stones > 0 || gustUp();
    if (!quiet) {
      if (!hasItem('fleece')) { ringBough(t); return; }
      takeItem('fleece', 1);
      G.flags.tomas_wraps = 3;
      toast('You wind the wool round the blade and bind it with a cord. It will deaden a ringing strike a few times.', 'voice');
      save();
      return;
    }
    let how;
    if (wraps > 0) { G.flags.tomas_wraps = wraps - 1; how = 'wool'; }
    else if (stones > 0) { G.flags.tomas_distracted = stones - 1; how = 'stone'; }
    else how = 'gust';
    G.flags.tomas_strikes = (G.flags.tomas_strikes || 0) + 1;
    const n = G.flags.tomas_strikes;
    sfx('swing'); E.dust(t.x, t.y, 5);
    if (n < 3) {
      const kerf = n === 1 ? 'a hand deep' : 'half through';
      const line = how === 'gust' ? 'A gust takes the note and carries it off. The kerf is ' + kerf + '.'
        : how === 'stone' ? 'Out past the hound-bed something four-legged is worrying a stone. The bough only knocks. The kerf is ' + kerf + '.'
          : ['The wool takes the note. The bough only knocks. The kerf is a hand deep.', 'The kerf is half through. The bough has begun to lean.'][n - 1];
      toast(line, 'voice');
      save();
      return;
    }
    G.flags.tomas_felled = 1;
    G.flags.tomas_wraps = 0; G.flags.tomas_distracted = 0;
    giveItem('bough_log', 1);
    stageQuest('tomas', 1);
    toast('The iron-bough lets go. It comes down across the ferns with one long flat note, and then your ears are the loudest thing in the clearing. The log lies at the foot of the stump.', 'gold');
    E.shake(.4, .8); E.screenFlash(220, 200, 160, .25, .8);
    addXp(60);
    save();
  }

  function throwStone(t) {
    if (!G.quests.tomas || G.quests.tomas.done || G.flags.tomas_felled) { toast('A scree of loose stones. Nothing left in the wood to draw off.', 'voice'); return; }
    if (G.flags.tomas_called_off) { toast('Tomas has called the felling off. Leave the wood a day to forget the hour.', 'bad'); return; }
    if ((G.flags.tomas_distracted || 0) > 0) { toast('The last stone is still working. Let the dogs get tired of it.', 'voice'); return; }
    G.flags.tomas_distracted = 3;
    toast('You throw a stone out past the hound-bed. It goes a long way through the ferns, and something four-legged breaks after it.', 'voice');
    sfx('swing'); E.dust(t.x, t.y, 4, 'rgba(200,190,160,.4)'); E.shake(.12, .2);
    save();
  }

  // Murmuring wants a still body: walking is quiet enough, a swing, a dodge or
  // a hound at your shoulder is not.
  function noiseLevel() {
    const p = G.player;
    if (!p) return 0;
    let n = 0;
    if (p.dodging > 0) n += 5.4;
    else if (p.speed > 30) n += p.speed > 240 ? 4.4 : 3.1;
    if (p.action) n += G.skills.s_narrow && (p.narrowT || 0) > 0 ? 1.2 : 5.4;
    if (p.hurtT > 0) n += 2.6;
    for (const en of G.enemies || []) {
      if (en.dead) continue;
      if ((en.state === 'chase' || en.state === 'windup') && Math.hypot(en.x - p.x, en.y - p.y) < 220) { n += 3.2; break; }
    }
    return n;
  }

  function deliverBough(t) {
    if (G.flags.tomas_done) { toast('The wagon is loaded. The boards hum under your hand.', 'voice'); return; }
    if (!G.flags.tomas_felled || !hasItem('bough_log')) { toast('Tomas\'s timber wagon. The boards hum under your hand.', 'voice'); return; }
    takeItem('bough_log', 1);
    G.flags.tomas_done = 1;
    G.player.gold += 18;
    stageQuest('tomas', 1);
    finishQuest('tomas');
    g.unlock('tomas');
    toast('You set the iron-bough on the wagon without a sound. Tomas counts eighteen sovereigns out of a sock, and the sock hums too.', 'gold');
    addXp(90);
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

  function openStory(node) {
    const tree = C.DIALOGUES.story;
    if (!tree || !tree.nodes[node]) return;
    G.dialogue = { tree: 'story', node, npc: null, typed: 0, history: [] };
    G.prevMode = G.mode; G.mode = 'dialogue';
    enterNode(tree.nodes[node], node);
    if (RES.UI) RES.UI.openDialogue(null, tree.nodes[node]);
  }

  function tryBoss(t) {
    if (G.flags.mq_stage < 5) { toast(t.data.lockedText || 'The roots hold the way shut.', 'bad'); return; }
    if (G.flags.golems_down) { toast('The Casing is quiet. Only the wind through the brass.', 'voice'); return; }
    openStory('riteDoor');
  }

  // Boss-specific story openings are applied after the shared battle builder
  // so a retry replays the same advantages the player earned.
  function applyBossOpening(battle, kind) {
    if (!battle) return;
    if (kind === 'golems' && G.flags.casing_braced) {
      const late = battle.foes.find(f => !f.boss);
      if (late) {
        late.stagger = 1;
        battle.log.push('The braced landing holds one golem back; it loses its first turn.');
      }
    }
    if (kind === 'wearer') {
      if (G.flags.coda_score) {
        battle.party.forEach(c => { c.shield = (c.shield || 0) + 20; });
        battle.log.push('The marked score holds the coda above the second voice; the line opens with a 20-point ward.');
      }
      if (G.flags.lamps_ward) {
        const wearer = battle.foes.find(f => f.boss);
        if (wearer) { wearer.burnTurns = 3; wearer.burnDmg = 6; }
        battle.log.push('The glass-fire in the lamps takes the Wearer; it will burn for three rounds.');
      }
    }
    if (RES.UI) RES.UI.battleRefresh();
  }

  function startGolems() {
    if (G.bossActive || G.battle) return;
    if (G.zoneKey !== C.BOSS_GATE.zone) { toast('The casing is below the quarry. The Rite is not here.', 'bad'); return; }
    G.flags.boss_kind = 'golems';
    G.bossActive = true; G.bossBar = true;
    const z = G.zone;
    if (z.roots) { z.roots.disabled = true; z.roots.alpha = 0; }
    if (z.colliders) z.colliders = z.colliders.filter(c => c.kind !== 'roots');
    const a = makeEnemy('golem', 900, 700);
    a.boss = true; a.hp = a.maxHp = scaledEnemyHp(620 + (G.player.level - 1) * 48, true); a.name = 'Steam Golem';
    const b = makeEnemy('golem', 1020, 760);
    b.hp = b.maxHp = scaledEnemyHp(240 + (G.player.level - 1) * 20, false); b.name = 'Steam Golem';
    G.enemies.push(a, b); G.boss = a;
    E.shake(.6, 1); E.screenFlash(160, 220, 200, .35, 1); sfx('boss');
    if (RES.UI) RES.UI.cinema(true);
    stageQuest('mq', 6);
    toast('The Steam Golems come down the casing stairs. Hold the room.', 'bad');
    startBattle([a, b], { boss: true });
    applyBossOpening(G.battle, 'golems');
  }

  function tryAegis(t) {
    if (G.flags.aegis_down) { toast('The alcove is empty. The hymn board still reads HYMN 9.', 'voice'); return; }
    if (G.flags.mq_stage < 10) { toast('Something iron stands in the alcove. It has not decided about you yet.', 'voice'); return; }
    startAegis();
  }

  function startAegis() {
    if (G.bossActive || G.battle) return;
    G.flags.boss_kind = 'aegis';
    G.bossActive = true; G.bossBar = true;
    const en = makeEnemy('golem', C.AEGIS.pos[0], C.AEGIS.pos[1] + 40);
    en.boss = true; en.hp = en.maxHp = scaledEnemyHp(560 + (G.player.level - 1) * 40, true); en.name = 'The Aegis Sentinel';
    G.enemies.push(en); G.boss = en;
    stageQuest('mq', 10);
    E.shake(.5, .8); E.screenFlash(200, 210, 255, .3, .9); sfx('boss');
    if (RES.UI) RES.UI.cinema(true);
    toast('DEFEND THE SINGERS. The Aegis stands up out of its alcove.', 'bad');
    startBattle([en], { boss: true });
  }

  function takePress(t) {
    if (G.flags.press_taken) { toast('The Tuning Room shelf is empty.', 'voice'); return; }
    if (G.flags.mq_stage < 11) { toast('The Malting is not open to you yet.', 'bad'); return; }
    G.flags.press_taken = 1;
    giveItem('press741', 1);
    t.disabled = true;
    stageQuest('mq', 12);
    openStory('malting');
    save();
  }

  function tryWeaver(t) {
    if (G.flags.weaver_down) { toast('The loom chamber is still. The shroud is cut.', 'voice'); return; }
    if (G.flags.mq_stage < 12 || !G.flags.press_taken) { toast('The stair is choked with thread. The press may have something to say to it.', 'bad'); return; }
    if (!G.flags.catacombs_seen) {
      G.flags.catacombs_seen = 1;
      openStory('catacombs');
      return;
    }
    startWeaver();
  }

  function startWeaver() {
    if (G.bossActive || G.battle) return;
    G.flags.boss_kind = 'weaver';
    G.bossActive = true; G.bossBar = true;
    const en = makeEnemy('wearer', C.WEAVER.pos[0], C.WEAVER.pos[1] + 40);
    en.boss = true; en.hp = en.maxHp = scaledEnemyHp(700 + (G.player.level - 1) * 45, true); en.name = 'The Phantom Weaver';
    G.enemies.push(en); G.boss = en;
    stageQuest('mq', 12);
    E.shake(.55, .9); E.screenFlash(170, 150, 220, .35, 1); sfx('boss');
    if (RES.UI) RES.UI.cinema(true);
    toast('The Weaver speaks in a voice you know. Do not answer it.', 'bad');
    startBattle([en], { boss: true });
  }

  function takeSilk(t) {
    const n = G.inv.liftsilk || 0;
    if (n >= 3) { toast('You have all the lift-silk the tank will want.', 'voice'); return; }
    if (G.flags.mq_stage < 14) { toast('The nest is cold. The weaverlings have not come back.', 'voice'); return; }
    giveItem('liftsilk', 1);
    toast('You cut a bolt of lift-silk from the nest. It is warm and very strong.', 'gold');
    save();
  }

  function takeValve(t) {
    if (G.flags.valve_taken) { toast('The cutter\'s tank is stripped.', 'voice'); return; }
    if (G.flags.mq_stage < 14) { toast('The wreck is still burning. Come back when the smoke has thinned.', 'voice'); return; }
    G.flags.valve_taken = 1;
    giveItem('valve', 1);
    t.disabled = true;
    toast('You get the relief valve off the cutter\'s tank with your knife and some swearing. OK-CATALOGUE, stamped on the brass.', 'gold');
    save();
  }

  function patchTank(t) {
    if (G.flags.tank_patched) { toast('The number-three tank is patched. It holds.', 'voice'); return; }
    if (!hasItem('liftsilk', 3) || !hasItem('valve')) { toast('The tank is holed. Tobiah needs three bolts of lift-silk and a brass relief valve.', 'bad'); return; }
    takeItem('liftsilk', 3); takeItem('valve', 1);
    G.flags.tank_patched = 1;
    stageQuest('mq', 15);
    toast('Tobiah closes the tank with weaverling silk and fits the Office relief valve. She will lift, in forty-mile hops.', 'gold');
    sfx('banner'); E.screenFlash(180, 255, 230, .3, 1);
    save();
  }

  function ringTombs(t) {
    if (G.flags.mq_stage < 15) { toast('The tombs are silent. The Mausoleum is not ready for you.', 'voice'); return; }
    if (G.flags.choir_open) { toast('The bronze choir door stands open.', 'voice'); return; }
    G.flags.tombs_rung = (G.flags.tombs_rung || 0) + 1;
    const n = G.flags.tombs_rung;
    const notes = ['The highest tomb answers: one clear note.', 'The second answers a third below it.', 'The third answers a fifth below that.', 'The lowest tomb answers, and the bronze choir door opens.'];
    toast(notes[Math.min(n - 1, 3)], n === 4 ? 'gold' : 'voice');
    sfx('song', 'root'); E.shockwave(t.x, t.y, 10, 120, '#c0a6ff', .8, 3);
    if (n >= 4) {
      G.flags.choir_open = 1;
      stageQuest('mq', 16);
      queueStory('mausoleum', 700);
    }
    save();
  }

  function startWearer() {
    if (G.bossActive || G.battle) return;
    if (G.zoneKey !== C.WEARER.zone) { toast('The Wearer is at the ring of lamps, north of the tombs.', 'bad'); return; }
    G.flags.boss_kind = 'wearer';
    G.bossActive = true; G.bossBar = true;
    const en = makeEnemy('wearer', C.WEARER.pos[0], C.WEARER.pos[1]);
    en.boss = true; en.hp = en.maxHp = scaledEnemyHp(880 + (G.player.level - 1) * 55, true); en.name = 'The Wearer';
    G.enemies.push(en); G.boss = en;
    E.shake(.6, 1); E.screenFlash(160, 220, 200, .35, 1); sfx('boss');
    if (RES.UI) RES.UI.cinema(true);
    toast('The Wearer is here. It has been practising your voice.', 'bad');
    startBattle([en], { boss: true, ally: 'lyra' });
    applyBossOpening(G.battle, 'wearer');
  }

  function startPart3() {
    if (G.flags.part3) return;
    G.flags.part3 = 1; G.flags.greening = 1; G.flags.escaped = 1;
    G.campLineIndex = 0;
    G.flags.grove_open = 1; G.flags.sideq_closed = 1;
    G.flags.tomas_closed = 1; G.flags.bees_closed = 1; G.flags.reed_closed = 1; G.flags.lamp_closed = 1;
    closeSideQuests(['reed', 'tomas', 'bees', 'lamp']);
    save();
    if (!G.unlocked.includes('grove')) G.unlocked.push('grove');
    stageQuest('mq', 9);
    travel('grove', 260, 2240);
    queueStory('part3Arrival', 900);
  }

  function startPart4() {
    if (G.flags.part4) return;
    G.flags.part4 = 1;
    G.campLineIndex = 0;
    stageQuest('mq', 13);
    G.companion = null;
    travel('deepwoods', 1300, 2020);
    queueStory('part4Arrival', 900);
  }

  function endGame(key) {
    const base = C.ENDINGS[key] || C.ENDINGS.save;
    const end = Object.assign({}, base, { paras: (base.paras || []).slice() });
    const remembered = [];
    if (G.flags.sang_fifth) remembered.push('You sang the falling fifth with Lyra in the casing.');
    if (G.flags.casing_braced) remembered.push('You braced the casing and held one golem on the stair.');
    if (G.flags.casing_cut) remembered.push('You cut the steam feed and opened the golems to the fifth.');
    if (G.flags.pump_choir) remembered.push('You sang the pump-men up the shaft; all twelve came home.');
    if (G.flags.pump_winch) remembered.push('You rigged the cage for a second trip; all twelve came home.');
    if (G.flags.aldric_names && !G.flags.pump_choir && !G.flags.pump_winch) remembered.push('You spent Aldric\'s sixty seconds on the names of the men below.');
    if (G.flags.coda_score) remembered.push('You read the office score and kept the coda above the second voice.');
    if (G.flags.lamps_ward) remembered.push('You set the lamps in glass-fire and made the Wearer walk into it.');
    if (G.flags.press_taken) remembered.push('You carried the Office hand-press out of the Malting.');
    if (G.flags.choir_open) remembered.push('You rang all four Cantors\' tombs yourself.');
    const sideDone = ['reed', 'tomas', 'bees'].filter(id => G.quests[id] && G.quests[id].done);
    if (sideDone.length) remembered.push('Before the Greening you kept ' + sideDone.map(id => C.QUESTS[id].title).join(', ') + '.');
    if (remembered.length) end.paras.push('What the Reach will remember: ' + remembered.join(' '));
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
    if (!skillReqMet(id)) { toast('That path is not open yet.', 'bad'); return false; }
    const closed = skillClosedBy(id);
    if (closed) { toast('That choice is closed by ' + C.SKILLS[closed].name + '.', 'bad'); return false; }
    const cost = C.skillCost(id);
    if (G.player.points < cost) { toast('Need ' + cost + ' skill point' + (cost === 1 ? '' : 's') + '. Level up, or find a teacher.', 'bad'); return false; }
    G.skills[id] = 1; G.player.points -= cost;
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
    if (it.heal) {
      const heal = it.heal + (G.skills.h_trail ? 15 : 0);
      G.player.hp = Math.min(G.player.maxHp, G.player.hp + heal); E.floatText(G.player.x, G.player.y - 80, '+' + heal, '#b6e59a', 'heal'); takeItem(id, 1); sfx('heal');
    } else if (it.voice) {
      const voice = it.voice + (G.skills.h_trail ? 10 : 0);
      G.player.voice = Math.min(G.player.maxVoice, G.player.voice + voice); E.floatText(G.player.x, G.player.y - 80, '+' + voice + ' voice', '#8ee6d2', 'heal'); takeItem(id, 1); sfx('heal');
    }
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
    G.flags.sap_resolved = 1;
    stageQuest('sap', 1);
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
    if (G.mode === 'battle' && G.battle && !G.battle.viewOnly) {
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
    // A little forward lead gives the camera somewhere to go, and
    // lets the player see into the direction they are travelling.
    let tx = p.x + G.aim.x * 30 + (p.mvx || 0) * .10;
    let ty = p.y - 30 + G.aim.y * 14 + (p.mvy || 0) * .06;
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
    if ((p.narrowT || 0) > 0) p.narrowT = Math.max(0, p.narrowT - dt);
    if ((p.echoT || 0) > 0) {
      p.echoT = Math.max(0, p.echoT - dt);
      if (p.echoT === 0) {
        const echoSong = p.echoSong, echoTarget = p.echoTarget;
        p.echoSong = null; p.echoTarget = null;
        resolveSongEcho(echoSong, echoTarget);
      }
    }
    p.comboT = Math.max(0, p.comboT - dt); if (p.comboT <= 0) p.combo = 0;
    for (const k in p.cooldowns) p.cooldowns[k] = Math.max(0, p.cooldowns[k] - dt);
    // stamina
    if (!p.guarding) p.staminaDelay = Math.max(0, p.staminaDelay - dt);
    if (p.staminaDelay <= 0) p.stamina = Math.min(p.maxStamina, p.stamina + (G.skills.h_second ? 34 : 20) * dt);
    p.voice = Math.min(p.maxVoice, p.voice + 1.1 * (G.skills.s_breath ? 1.5 : 1) * dt);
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
      p.dodging = Math.max(0, p.dodging - dt);
      const sp = 430 * (G.skills.h_nine ? 1.1 : 1);
      const nx = p.x + p.dodgeDir[0] * sp * dt, ny = p.y + p.dodgeDir[1] * sp * dt;
      const c = W.collide(G.zone, nx, ny, p.radius); p.x = c.x; p.y = c.y;
      p.mvx = 0; p.mvy = 0;
      if (Math.random() < .45) E.dust(p.x, p.y, 1);
      if (Math.random() < .35) E.addParticle({ x: p.x - p.dodgeDir[0] * 9, y: p.y - 28 + rand(-8, 8), vx: -p.dodgeDir[0] * 80, vy: rand(-10, 10), life: .22, max: .22, size: 1.8, col: 'rgba(220,230,235,.45)', type: 'streak', glow: true, drag: .03 });
      return;
    }
    // the opening step of a swing: short, committed, and collisions still hold
    if (p.lungeT > 0) {
      p.lungeT = Math.max(0, p.lungeT - dt);
      const nx = p.x + p.lungeX * p.lungeSp * dt, ny = p.y + p.lungeY * p.lungeSp * dt;
      const c = W.collide(G.zone, nx, ny, p.radius); p.x = c.x; p.y = c.y;
      if (Math.random() < .35) E.dust(p.x, p.y, 1, 'rgba(190,170,130,.35)');
    }
    // input movement: a little weight on the start and stop
    const inp = G.input;
    let mx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    let my = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    const len = Math.hypot(mx, my);
    const moving = len > 0;
    let sp = 172 * (C.CALLINGS[p.callingId] ? C.CALLINGS[p.callingId].speed : 1) * (G.skills.h_step ? 1.15 : 1) * (G.skills.h_fleet ? 1.1 : 1);
    if (p.guarding) sp *= .45;
    if (p.action) sp *= p.action === 'cast' ? .18 : .28;
    const water = W.waterAt(G.zone, p.x, p.y);
    sp *= water;
    p.mvx = p.mvx || 0; p.mvy = p.mvy || 0;
    if (moving) {
      mx /= len; my /= len;
      p.mvx = approach(p.mvx, mx * sp, 1500 * dt);
      p.mvy = approach(p.mvy, my * sp, 1500 * dt);
    } else {
      p.mvx = approach(p.mvx, 0, 2100 * dt);
      p.mvy = approach(p.mvy, 0, 2100 * dt);
    }
    const vlen = Math.hypot(p.mvx, p.mvy);
    if (vlen > 1) {
      const nx = p.x + p.mvx * dt, ny = p.y + p.mvy * dt;
      const c = W.collide(G.zone, nx, ny, p.radius);
      p.x = c.x; p.y = c.y;
      p.phase += dt * (vlen / 18);
      p.speed = vlen;
      if (water < 1 && Math.random() < dt * 8) E.addParticle({ x: p.x + rand(-8, 8), y: p.y - 2, vx: rand(-30, 30), vy: rand(-30, -5), life: .5, max: .5, size: 2, col: 'rgba(180,230,220,.6)', type: 'dot', grav: 60 });
    } else { p.speed = 0; p.mvx = 0; p.mvy = 0; }
    // aim + facing: collision and aim stay exact, the paper turn eases
    const ang = aimAngle();
    const tfx = Math.cos(ang), tfy = Math.sin(ang);
    G.aim.x = tfx; G.aim.y = tfy;
    const turn = Math.min(1, dt * 18);
    const oldfx = p.vfx == null ? tfx : p.vfx, oldfy = p.vfy == null ? tfy : p.vfy;
    p.vfx = oldfx + (tfx - oldfx) * turn;
    p.vfy = oldfy + (tfy - oldfy) * turn;
    const fl = Math.hypot(p.vfx, p.vfy);
    if (fl < .01) { p.vfx = tfx; p.vfy = tfy; }
    else { p.vfx /= fl; p.vfy /= fl; }
    p.fx = tfx; p.fy = tfy;
    // guard held
    const wasGuarding = p.guarding;
    p.guarding = !!inp.guard && p.stamina > 0 && !p.action;
    if (p.guarding && !wasGuarding) { p.guardHeavyUsed = 0; p.loadBearingUsed = 0; }
    if (p.guarding) { p.stamina -= (G.skills.b_guard ? 3.9 : 6) * (G.skills.b_steadfast ? .8 : 1) * dt; p.staminaDelay = .4; }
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
    let cost = G.skills.h_nine ? 16 : 23;
    if (G.skills.b_duelist) cost *= .8;
    if (G.skills.h_fleet) cost *= .85;
    if (p.callingId === 'corsair') cost *= .75;
    if (p.stamina < cost) { toast('Not enough breath to roll.', 'bad'); return; }
    p.stamina -= cost; p.staminaDelay = .7;
    if (p.callingId === 'corsair') {
      if (!p.pistolLoaded) toast('Quick Hands — the pistol is loaded.', 'voice');
      p.pistolLoaded = 1;
    }
    let mx = (G.input.right ? 1 : 0) - (G.input.left ? 1 : 0);
    let my = (G.input.down ? 1 : 0) - (G.input.up ? 1 : 0);
    if (!mx && !my) { mx = G.aim.x; my = G.aim.y; }
    const l = Math.hypot(mx, my) || 1;
    p.dodgeDir = [mx / l, my / l]; p.dodging = .30; p.parryT = 0;
    p.fx = p.dodgeDir[0]; p.fy = p.dodgeDir[1];
    p.vfx = p.dodgeDir[0]; p.vfy = p.dodgeDir[1];
    p.mvx = 0; p.mvy = 0;
    sfx('swing'); E.dust(p.x, p.y, 6);
  }

  function setGuard(v) {
    const p = G.player;
    if (!p || p.dead) return;
    if (v && !p.guarding) { p.parryT = .2; p.guarding = true; p.guardHeavyUsed = 0; p.loadBearingUsed = 0; sfx('ui'); }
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
    party: [[94, 22], [148, -42], [198, 8]],
    enemy: [[-96, 14], [-152, -50], [-62, -82], [-158, 74]],
  };
  // Battles are staged on open ground, not wherever a doorway happens to be.
  const BATTLE_STAGE = {
    oakhaven: [1500, 1870], reach: [1900, 1510], depot: [800, 600], grove: [1600, 1320], deepgrove: [1200, 1100],
    rootvault: [900, 800], deepwoods: [1300, 1500], mausoleum: [900, 700],
  };
  const ABILITY = {
    blade: ['glass_cut', 'Glass Cut'], cantor: ['tending_chorus', 'Tending Chorus'], corsair: ['riposte', 'Riposte'],
    archivist: ['read_name', 'Read the Name'], penitent: ['glass_fire', 'Glass-Fire'], quarry: ['quarry_blow', 'Quarry Blow'],
  };
  // Provisional M3.1 costs: a voice price out of the battle pool plus turns of
  // rest. These are contract values, not a damage-tuning pass.
  const ABILITY_COST = {
    glass_cut: { voice: 9, cd: 2 }, tending_chorus: { voice: 14, cd: 3 }, riposte: { voice: 8, cd: 2 },
    read_name: { voice: 10, cd: 3 }, glass_fire: { voice: 12, cd: 3 }, quarry_blow: { voice: 8, cd: 3 },
    dissonant_slash: { voice: 6, cd: 2 },
  };
  function abilityState(a) {
    const cost = ABILITY_COST[a && a.ability] || { voice: 0, cd: 0 };
    const cd = (a && a.abilityCd) || 0;
    return { voice: cost.voice, cd, ready: cd <= 0 && (a.voice || 0) >= cost.voice };
  }

  function makePartyMember() {
    const p = G.player;
    const call = C.CALLINGS[p.callingId] || C.CALLINGS.blade;
    const ab = ABILITY[p.callingId] || ABILITY.blade;
    return {
      side: 'party', id: 'p_player', role: 'player', isPlayer: true, name: G.name,
      look: p.look, weapon: p.weapon, level: p.level,
      hp: Math.max(0, p.hp), maxHp: p.maxHp, voice: p.voice, maxVoice: p.maxVoice,
      atk: Math.round(weaponDef().dmg * 1.35 + p.level * 2.4),
      def: (armorDef().def || 0) + offhandDef(), spd: Math.round(86 + (call.speed || 1) * 24),
      alive: p.hp > 0, guard: 0, ward: 0, shield: 0, narrow: 0, hurtT: 0,
      songs: Object.keys(SONGS).filter(songUnlocked), ability: ab[0], abilityName: ab[1],
      calling: p.callingId, abilityCd: 0, lightHits: 0, pistolLoaded: p.callingId === 'corsair' ? 1 : 0,
      pos: { x: p.x + BATTLE_LAYOUT.party[0][0], y: p.y + BATTLE_LAYOUT.party[0][1], bx: p.x + BATTLE_LAYOUT.party[0][0], by: p.y + BATTLE_LAYOUT.party[0][1] },
      height: 96, seed: 1,
    };
  }

  function startBattle(worldEnemies, opts) {
    if (!G.player || G.player.dead || G.battle) return false;
    G.bossRetry = null;
    const o = opts || {};
    const group = (worldEnemies || []).filter(e => e && !e.dead).slice(0, 4);
    if (!group.length) return false;
    const p = G.player;
    const boss = !!group.find(e => e.boss);
    const packId = group[0] && group[0].packId;
    const pack = packId && group.every(e => e.packId === packId) ? (C.PACKS || []).find(p => p.id === packId) : null;
    const party = [makePartyMember()];
    if (G.companion && G.companion.hp > 0) {
      const c = G.companion;
      const pl = BATTLE_LAYOUT.party[1];
      party.push({
        side: 'party', id: 'p_comp', role: 'companion', name: c.name, look: c.look, weapon: c.weapon,
        level: p.level, hp: c.hp, maxHp: c.maxHp, voice: c.voice || 40, maxVoice: c.maxVoice || 40,
        atk: Math.round((c.id === 'kaelen' ? 24 : 13) + p.level * 2.2), def: c.id === 'kaelen' ? 10 : 5,
        spd: Math.round(c.id === 'kaelen' ? 104 : 96), alive: c.hp > 0, guard: 0, ward: 0, shield: c.shield || 0, hurtT: 0,
        songs: [], ability: c.id === 'lyra' ? 'tending_chorus' : 'dissonant_slash', abilityName: c.id === 'lyra' ? 'Tending Chorus' : 'Dissonant Blade',
        pos: { x: p.x + pl[0], y: p.y + pl[1], bx: p.x + pl[0], by: p.y + pl[1] }, height: 96, seed: 3,
      });
    }
    if (o.ally === 'lyra') {
      const lyra = C.NPCS.lyra;
      const pl = BATTLE_LAYOUT.party[Math.min(party.length, BATTLE_LAYOUT.party.length - 1)];
      party.push({
        side: 'party', id: 'p_lyra', role: 'ally', isLyra: true, name: 'Lyra Ashgrove', look: lyra.look, weapon: 'knife',
        level: p.level, hp: 130, maxHp: 130, voice: 90, maxVoice: 90,
        atk: Math.round(15 + p.level * 2), def: 6, spd: 102, alive: true, guard: 0, ward: 0, shield: 0, hurtT: 0,
        songs: [], ability: 'tending_chorus', abilityName: 'Coda',
        pos: { x: p.x + pl[0], y: p.y + pl[1], bx: p.x + pl[0], by: p.y + pl[1] }, height: 96, seed: 4,
      });
    }
    // The guest's traveller is a real party member while linked. The host
    // resolves the line; the guest chooses their own commands over res.cmd.
    if (G.net.role === 'host' && RES.NET && RES.NET.connected && RES.NET.connected() && G.net.guestActor) {
      const ga = G.net.guestActor;
      const gCall = (RES.NET.guestCalling && RES.NET.guestCalling()) || ga.calling || 'blade';
      const gab = ABILITY[gCall] || ABILITY.blade;
      const vit = (RES.NET.guestVitals && RES.NET.guestVitals()) || { hp: ga.hp, maxHp: ga.maxHp, voice: ga.voice, maxVoice: ga.maxVoice };
      const gLvl = (RES.NET.guestLevel && RES.NET.guestLevel()) || ga.level || 1;
      if (vit.hp > 0) {
        party.push({
          side: 'party', id: 'p_guest', role: 'guest', isGuest: true, name: ga.name || 'Traveller',
          look: ga.look, weapon: ga.weapon, level: gLvl,
          hp: Math.max(1, Math.round(vit.hp)), maxHp: Math.max(1, Math.round(vit.maxHp || 100)),
          voice: Math.round(vit.voice == null ? 40 : vit.voice), maxVoice: Math.max(1, Math.round(vit.maxVoice || 40)),
          atk: Math.round(15 + gLvl * 2.3), def: 4, spd: Math.round(96 + gLvl),
          alive: true, guard: 0, ward: 0, hurtT: 0,
          songs: (RES.NET.guestSongs && RES.NET.guestSongs()) || [], ability: gab[0], abilityName: gab[1],
          calling: gCall, abilityCd: 0, lightHits: 0, pistolLoaded: gCall === 'corsair' ? 1 : 0,
          pos: { x: p.x, y: p.y, bx: p.x, by: p.y }, height: 96, seed: 6,
        });
      }
    }
    // Calling auras reach the whole line, not just the traveller.
    if (p.callingId === 'corsair') party.forEach(c => { c.spd += 8; });
    const foes = group.map((en, i) => {
      const d = C.ENEMIES[en.type] || C.ENEMIES.hound;
      const lay = BATTLE_LAYOUT.enemy[i % BATTLE_LAYOUT.enemy.length];
      // Bosses keep their own authored, level-scaled pool. The old
      // min(maxHp, 500 + level * 42) cap flattened every boss to 542 HP at
      // level 1, so the authored 560-880 differences never reached battle.
      const diff = difficultyDef();
      // If the road changed after this room spawned, carry the same enemy into
      // the new numbers rather than leaving one fight at the old setting.
      if (en.difficulty && en.difficulty !== G.difficulty && DIFFICULTY[en.difficulty]) {
        const old = DIFFICULTY[en.difficulty];
        const ratio = en.boss ? diff.bossHp / old.bossHp : diff.enemyHp / old.enemyHp;
        en.maxHp = Math.max(1, Math.round(en.maxHp * ratio));
        en.hp = Math.max(1, Math.round(en.hp * ratio));
        en.difficulty = G.difficulty;
      }
      const hp = en.boss ? en.maxHp : en.hp;
      return {
        side: 'enemy', id: 'f' + i, name: en.name || d.name, type: en.type, look: d.look, scale: en.scale || 1,
        hp, maxHp: hp, atk: Math.round(d.dmg * (en.boss ? 1.25 : 1) * (en.boss ? diff.bossDmg : diff.enemyDmg)), def: Math.round(d.poise * .16),
        spd: Math.round(46 + d.speed * .4), alive: true, guard: 0, ward: 0, hurtT: 0, seed: en.seed + 17,
        boss: !!en.boss, worldRef: en, pos: { x: p.x + lay[0], y: p.y + lay[1], bx: p.x + lay[0], by: p.y + lay[1] }, height: d.height,
        phase2: false, intent: null, packId: en.packId || null, packRole: en.packRole || '',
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
      active: null, anim: null, log: [], pending: null, boss, pack, bossZone: G.zoneKey, bossKind: G.flags.boss_kind || '', bossPhase: '', encounter: group, result: null,
      saved: { x: p.x, y: p.y, zone: G.zoneKey }, stage, started: Date.now(), notice: '',
    };
    G.mode = 'battle'; G.lockTarget = null; G.encounterCd = 2;
    p.action = ''; p.guarding = false; p.speed = 0;
    p.echoT = 0; p.echoSong = null; p.echoTarget = null; p.narrowT = 0;
    if (G.companion) { G.companion.action = ''; G.companion.speed = 0; }
    rollBattleQueue(G.battle);
    E.audio.init();
    E.audio.setBattle(true);
    E.screenFlash(255, 236, 196, .18, .7);
    E.shake(boss ? .45 : .18, boss ? .8 : .35);
    E.cameraTo(stage[0] + 8, stage[1] - 42, (E.view && E.view.cssW < 720) ? .92 : 1.26, true);
    if (!boss) sfx('tell');
    const bossName = boss ? (group.find(e => e.boss) || {}).name || 'The Wearer' : '';
    G.battle.log.push(boss ? bossName + ' turns toward you. The room is holding its breath.' : 'Cacophony. The air goes tight and bright.');
    if (pack) G.battle.log.push(pack.name + ' — ' + pack.hint);
    G.battle.log.push('Round 1 — choose your opening.');
    if (p.callingId === 'archivist') ledgerLore(G.battle);
    if (RES.UI) { RES.UI.battleStart(G.battle); RES.UI.refreshHUD(); }
    return true;
  }

  function rollBattleQueue(b) {
    const alive = b.all.filter(c => c.alive);
    alive.sort((a, c) => (c.spd + Math.random() * 12) - (a.spd + Math.random() * 12));
    b.queue = alive; b.turn = 0;
  }

  // A Clerk reads the line before it moves. The foretell is preview-only, so it
  // must not advance a boss phase or spend the enemy's target roll.
  function ledgerLore(b) {
    if (!G.flags) return;
    for (const f of b.foes) {
      const key = 'ledger_' + f.type;
      if (G.flags[key]) continue;
      G.flags[key] = 1;
      const d = C.ENEMIES[f.type];
      if (d && d.desc) b.log.push('The Ledger: ' + f.name + ' — ' + d.desc);
    }
    if (b.log.length > 8) b.log.length = 8;
  }

  function ledgerPreview(b) {
    if (b.ledgerRound === b.round) return;
    b.ledgerRound = b.round;
    const foes = b.foes.filter(f => f.alive);
    for (const f of foes) f.intentForetell = enemyActionFor(f, b, true).foretell;
    const first = foes[0];
    if (first) b.log.unshift('The Ledger: ' + first.name + ' will ' + first.intentForetell + '.');
    if (b.log.length > 8) b.log.length = 8;
  }

  // Glass-fire burns at the top of the round, once per round, on both bosses
  // and ordinary foes. It is damage over time, not a damage-number change.
  function tickBurns(b) {
    if (b.burnRound === b.round) return false;
    b.burnRound = b.round;
    for (const f of b.foes) {
      if (!f.alive || !(f.burnTurns > 0)) continue;
      f.burnTurns--;
      battleDamage(f, f.burnDmg || 3, false);
      b.log.unshift('Glass-fire burns ' + f.name + '.');
    }
    if (!b.foes.some(f => f.alive)) { battleVictory(b); return true; }
    return false;
  }

  function beginBattleTurn(b) {
    if (!b || b.phase === 'victory' || b.phase === 'defeat' || b.phase === 'fled') return;
    if (!b.all.some(c => c.alive)) return;
    let guard = 0;
    while (guard++ < 12) {
      if (b.turn >= b.queue.length) {
        b.round++;
        b.party.forEach(c => { if (c.narrow > 0) c.narrow--; if (c.marked > 0) c.marked--; });
        if (tickBurns(b)) return;
        b.queue = b.queue.filter(c => c.alive);
        if (!b.queue.length) rollBattleQueue(b);
        else { b.queue = b.all.filter(c => c.alive); b.queue.sort((a, c) => c.spd - a.spd); b.turn = 0; }
        b.log.push('Round ' + b.round + '.');
      }
      if (b.turn >= b.queue.length) { b.turn = 0; continue; }
      const a = b.queue[b.turn];
      if (a && a.alive) { b.active = a; a.guard = Math.max(0, a.guard || 0); a.ward = Math.max(0, (a.ward || 0) - 1); break; }
      b.turn++;
    }
    if (!b.active || !b.active.alive) return;
    b.active.guard = 0;
    b.active.hurtT = 0;
    if (b.active.stagger > 0) {
      b.active.stagger = Math.max(0, b.active.stagger - 1);
      b.phase = 'stagger'; b.t = 0;
      b.notice = b.active.name + ' is staggered and loses the turn.';
      b.log.unshift(b.notice);
      if (b.log.length > 8) b.log.length = 8;
      if (RES.UI) RES.UI.battleRefresh();
      return;
    }
    if (b.active.side === 'party') {
      b.active.abilityCd = Math.max(0, (b.active.abilityCd || 0) - 1);
      b.phase = 'command'; b.t = 0; b.pending = null; b.guestWaitT = 0;
      b.notice = b.active.isPlayer ? 'Your turn.' : b.active.isGuest ? 'Waiting for ' + b.active.name + '.' : b.active.name + '\'s turn.';
      if (b.active.isPlayer && b.active.calling === 'archivist') ledgerPreview(b);
      if (RES.UI) RES.UI.battleCommand(b.active);
    } else {
      b.phase = 'think'; b.t = 0; b.active.action = enemyActionFor(b.active, b);
      b.notice = b.active.name + ' is ' + b.active.action.foretell + '.';
      if (RES.UI) RES.UI.battleRefresh();
    }
  }

  function spawnWeaverThreads(b) {
    const source = b.foes.find(f => f.boss);
    if (!source) return;
    for (let i = 0; i < 2; i++) {
      const id = 'thread' + i;
      if (b.all.some(c => c.id === id)) continue;
      const thread = {
        side: 'enemy', id, name: 'Hollow Thread', type: 'quiet', look: C.ENEMIES.quiet.look, scale: .72,
        hp: 90, maxHp: 90, atk: 12, def: 4, spd: 92, alive: true, guard: 0, ward: 0, hurtT: 0,
        seed: 80 + i, boss: false, thread: true, phase2: false, intent: null,
        pos: { x: source.pos.x + (i ? 74 : -74), y: source.pos.y + 18, bx: source.pos.x + (i ? 74 : -74), by: source.pos.y + 18 },
        height: C.ENEMIES.quiet.height,
      };
      b.foes.push(thread); b.all.push(thread); b.queue.push(thread);
    }
    source.bossShield = 1;
    b.log.unshift('The loom casts two Hollow threads and wraps the Weaver in them. Cut both before the voices answer.');
    if (RES.UI) RES.UI.battleRefresh();
  }

  function enemyActionFor(c, b, preview) {
    const alive = b.party.filter(p => p.alive);
    // Voice of the Narrow: while the singer is hushed, enemies look for any
    // other target first. If the singer stands alone, the line has nowhere
    // else to look.
    const clearTargets = alive.filter(p => !(p.narrow > 0));
    const pool = clearTargets.length ? clearTargets : alive;
    const target = preview ? (pool.find(p => p.isPlayer) || pool[0] || b.party[0]) : (pool[(Math.random() * pool.length) | 0] || b.party[0]);
    const act = { kind: 'enemy', target, aoe: false, mult: 1, drain: 0, label: 'strikes', foretell: 'gathering itself' };
    if (c.boss && !preview) {
      const kind = b.bossKind;
      const hpFrac = c.hp / c.maxHp;
      if (kind === 'golems' && !b.bossPhase && hpFrac <= .65) {
        if (G.flags.casing_cut) {
          b.bossPhase = 'steam-vented'; c.bossShield = 0;
          b.log.unshift('The cut feed line whips loose. The golems cannot lock shoulders; the vent is already open.');
        } else {
          b.bossPhase = 'steam'; c.bossShield = 1;
          b.log.unshift('The casing vents. The golems lock shoulders in the steam — guard through it, or sing the fifth into the vent.');
        }
      } else if (kind === 'aegis' && !b.bossPhase && hpFrac <= .6) {
        b.bossPhase = 'hymn'; c.bossShield = 1;
        b.log.unshift('The Aegis opens its chest. Hymn 9 fills the cloister — answer it with the Root Note, or break yourself on the guard.');
      } else if (kind === 'weaver' && !b.bossPhase && hpFrac <= .65) {
        b.bossPhase = 'threads';
        spawnWeaverThreads(b);
      } else if (kind === 'wearer' && !b.bossPhase && hpFrac <= .55) {
        b.bossPhase = 'second-voice'; c.phase2 = true;
        b.log.unshift('The Wearer finds Lyra\'s line. The second voice begins — keep the coda alive.');
      }
    }
    if (b.bossKind === 'golems' && c.type === 'golem') {
      act.label = b.bossPhase === 'steam' ? 'vents the casing through the guard' : b.bossPhase === 'steam-vented' ? 'claws through its open vent' : 'vents a wall of steam';
      act.foretell = 'building pressure'; act.aoe = true; act.mult = b.bossPhase === 'steam' ? .9 : b.bossPhase === 'steam-vented' ? 1.05 : .78;
    } else if (b.bossKind === 'aegis' && c.boss) {
      act.label = b.bossPhase === 'hymn' ? 'holds Hymn 9 against the room' : 'brings the bell down';
      act.foretell = b.bossPhase === 'hymn' ? 'holding the hymn' : 'raising the bell';
      act.aoe = b.bossPhase === 'hymn'; act.mult = b.bossPhase === 'hymn' ? .85 : 1.15;
    } else if (b.bossKind === 'weaver' && c.boss) {
      act.label = b.bossPhase === 'threads' ? 'pulls the threads tight' : 'speaks in a voice you know';
      act.foretell = b.bossPhase === 'threads' ? 'drawing the threads' : 'listening for an answer';
      act.aoe = b.bossPhase === 'threads'; act.mult = b.bossPhase === 'threads' ? .8 : 1.05;
    } else if (b.bossKind === 'wearer' && c.boss) {
      const lyra = b.party.find(p => p.isLyra && p.alive);
      if (b.bossPhase === 'second-voice' && lyra && b.round % 2 === 0) {
        act.target = lyra; act.label = 'sings the second voice through Lyra'; act.foretell = 'turning toward the coda'; act.mult = 1.05; act.drain = 16;
      } else if (b.round % 3 === 0) { act.aoe = true; act.mult = .95; act.label = 'sings the whole octave at once'; }
      else act.mult = 1.15;
    } else if (c.packRole === 'marker' && b.round % 2 === 0) {
      act.label = 'writes a name against the line';
      act.foretell = 'reading a name from the mask';
      act.mark = 2; act.mult = .65;
    } else if (c.packRole === 'bell' && b.round % 2 === 0) {
      act.label = 'brings the bell down twice';
      act.foretell = 'raising both arms';
      act.double = true; act.mult = 1;
    } else if (c.type === 'golem') { act.label = 'vents a wall of steam'; act.foretell = 'building pressure'; act.aoe = true; act.mult = .78; }
    else if (c.type === 'proctor') { act.label = 'reads a name aloud'; act.foretell = 'reading from the mask'; act.mult = 1.15; }
    else if (c.type === 'quiet') { act.label = 'takes the air out of the room'; act.foretell = 'swallowing sound'; act.mult = .7; act.drain = 12; }
    else if (c.type === 'swarm') { act.label = 'strips the sound away'; act.foretell = 'gathering in a cloud'; act.aoe = true; act.mult = .5; }
    else if (c.type === 'legionnaire') { act.label = 'brings the bell down'; act.foretell = 'raising the bell'; act.mult = 1.25; }
    else if (c.type === 'hound') { act.label = 'lunges low'; act.foretell = 'gathering to leap'; act.mult = 1.2; }
    else if (c.type === 'wearer') {
      act.label = 'speaks in your voice'; act.foretell = 'listening for an answer';
      if (!preview && !c.phase2 && c.hp / c.maxHp < .55) { c.phase2 = true; act.aoe = true; act.mult = 1.1; act.label = 'sheds its borrowed chorus'; }
      else if (b.round % 3 === 0) { act.aoe = true; act.mult = .95; act.label = 'sings the whole octave at once'; }
      else act.mult = 1.15;
    }
    return act;
  }

  function battleAction(actor, action) {
    const b = G.battle; if (!b) return;
    const drive = action.kind === 'attack' || action.kind === 'ability' || action.kind === 'enemy';
    b.anim = { actor, action, t: 0, dur: action.kind === 'guard' ? .6 : action.kind === 'flee' ? .65 : 1.0, hit: action.kind === 'attack' ? .34 : .38, hitDone: false, freeze: 0 };
    b.phase = 'anim'; b.t = 0; b.pending = null;
    if (drive) E.dust(actor.pos.x, actor.pos.y - 4, 4, 'rgba(190,170,130,.4)');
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
    if (G.net.role === 'guest' && G.battle && G.battle.viewOnly) { guestBattleCommand(kind); return; }
    const b = G.battle; if (!b || b.phase !== 'command' || !b.active) return;
    if (b.active.isGuest) return;
    const a = b.active;
    if (kind === 'attack') { b.pending = { kind: 'attack' }; b.notice = 'Choose a target.'; if (RES.UI) RES.UI.battleTargeting(); return; }
    if (kind === 'guard') { battleAction(a, { kind: 'guard' }); return; }
    if (kind === 'flee') { battleAction(a, { kind: 'flee' }); return; }
    if (kind === 'song') { b.pending = { kind: 'songMenu' }; if (RES.UI) RES.UI.battleSongMenu(); return; }
    if (kind === 'item') { b.pending = { kind: 'itemMenu' }; if (RES.UI) RES.UI.battleItemMenu(); return; }
    if (kind === 'ability') {
      if (!a.ability) return;
      const st = abilityState(a);
      if (!st.ready) {
        b.notice = st.cd > 0 ? (a.abilityName || 'That art') + ' is still sounding (' + st.cd + ').' : 'Not enough voice.';
        if (RES.UI) { RES.UI.battleCommand(a); RES.UI.battleRefresh(); }
        return;
      }
      if (a.ability === 'tending_chorus') battleAction(a, { kind: 'ability' });
      else { b.pending = { kind: 'ability' }; b.notice = 'Choose a target.'; if (RES.UI) RES.UI.battleTargeting(); }
      return;
    }
  }

  function battleSong(id) {
    if (G.net.role === 'guest' && G.battle && G.battle.viewOnly) { guestBattleSong(id); return; }
    const b = G.battle; if (!b || b.phase !== 'command' || !b.active || b.active.isGuest) return;
    const a = b.active, s = SONGS[id];
    if (!s || !a.songs.includes(id)) return;
    const cost = Math.round(s.cost * (G.skills.s_breath ? .8 : 1) * (G.skills.s_hum ? .9 : 1) * (G.equip.charm === 'fork_charm' ? .9 : 1) * (a.calling === 'cantor' ? .8 : 1));
    if (a.voice < cost) { b.notice = 'Not enough voice.'; if (RES.UI) RES.UI.battleRefresh(); return; }
    a.voice -= cost;
    if (id === 'name') { b.pending = { kind: 'song', id }; b.notice = 'Choose a name to read.'; if (RES.UI) RES.UI.battleTargeting(); return; }
    battleAction(a, { kind: 'song', id });
  }

  function battleItem(id) {
    if (G.net.role === 'guest' && G.battle && G.battle.viewOnly) { guestBattleItem(id); return; }
    const b = G.battle; if (!b || b.phase !== 'command' || !b.active || b.active.isGuest) return;
    if (!hasItem(id)) return;
    const it = item(id);
    if (!it.heal && !it.voice) { b.notice = 'That has no use here.'; if (RES.UI) RES.UI.battleRefresh(); return; }
    b.pending = { kind: 'item', id };
    b.notice = 'Choose who receives it.';
    if (RES.UI) RES.UI.battleTargeting();
  }

  function battleTarget(id) {
    if (G.net.role === 'guest' && G.battle && G.battle.viewOnly) { guestBattleTarget(id); return; }
    const b = G.battle; if (!b || !b.pending || b.phase !== 'command' || (b.active && b.active.isGuest)) return;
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
    if (G.net.role === 'guest' && G.battle && G.battle.viewOnly) { guestBattleBack(); return; }
    const b = G.battle; if (!b) return;
    b.pending = null; b.notice = 'Choose an action.';
    if (RES.UI) { RES.UI.battleCommand(b.active); RES.UI.battleRefresh(); }
  }

  function battleSongEcho(b, a, act, power) {
    if (!a || !a.isPlayer || !G.skills.s_chord) return;
    const id = act.id;
    const echo = G.skills.s_choir ? .75 : .5;
    if (id === 'tending') {
      const amount = Math.max(1, Math.round(32 * power * echo));
      b.party.filter(c => c.alive).forEach(c => battleHeal(c, amount, '#b6e59a'));
      b.log.push('The Resonant Chord echoes the tending note at ' + Math.round(echo * 100) + '% strength.');
    } else if (id === 'fifth') {
      const amount = Math.max(1, Math.round(21 * power * echo));
      b.foes.filter(c => c.alive).forEach(t => battleDamage(t, amount, false));
      b.log.push('The Resonant Chord echoes the fifth at ' + Math.round(echo * 100) + '% strength.');
    } else if (id === 'root') {
      const extra = G.skills.s_choir ? 2 : 1;
      b.party.filter(c => c.alive).forEach(c => { c.ward = Math.min(5, (c.ward || 0) + extra); });
      b.log.push('The Resonant Chord echoes the Root; the ward holds ' + extra + ' turn' + (extra === 1 ? '' : 's') + ' longer.');
    } else if (id === 'name') {
      const t = act.target;
      if (t && t.alive) battleDamage(t, Math.max(1, Math.round(52 * power * echo)), false);
      b.log.push('The Resonant Chord echoes the name at ' + Math.round(echo * 100) + '% strength.');
    }
    E.shockwave(a.pos.x, a.pos.y, 12, 160, '#8ee6d2', .7, 2);
  }

  function battleUnison(b, a) {
    if (!a || !a.isPlayer || !G.skills.s_unison) return;
    const co = b.party.find(c => c.alive && (c.role === 'companion' || c.isLyra));
    if (!co) return;
    co.shield = Math.min(40, (co.shield || 0) + 20);
    b.log.push('Unison carries the song to ' + co.name + ' — a 20-point ward.');
    E.floatText(co.pos.x, co.pos.y - 82, '+20 ward', '#8ee6d2', 'heal');
  }

  function resolveBattleAction(b) {
    const anim = b.anim; if (!anim) return;
    const a = anim.actor, act = anim.action;
    const p = G.player;
    if (act.kind === 'attack') {
      const t = act.target; if (!t || !t.alive) return;
      const crit = Math.random() < .1 + (a.side === 'party' && G.callingId === 'archivist' ? .08 : 0);
      let dmg = (a.atk * rand(.9, 1.1) - t.def * .5) * (crit ? 1.65 : 1);
      if (G.skills.b_edge && a.isPlayer) dmg *= 1.12;
      if (G.skills.b_execute && t.hp / t.maxHp < .35) dmg *= 1.3;
      battleDamage(t, dmg, crit);
      if (t.alive && a.calling === 'corsair' && a.pistolLoaded) {
        a.pistolLoaded = 0;
        battleDamage(t, 4, false);
        b.log.push('Quick Hands — the loaded shot breaks against ' + t.name + '.');
        E.spark(t.pos.x, t.pos.y - 52, '#8ee6d2', 12, 200);
      }
      if (a.isPlayer && a.calling === 'blade' && !G.skills.b_tideless) {
        a.lightHits = (a.lightHits || 0) + 1;
        if (a.lightHits % 3 === 0) {
          battleDamage(t, 4, false);
          b.log.push('The tideline answers — glass opens a second cut.');
          E.spark(t.pos.x, t.pos.y - 52, '#8ee6d2', 12, 190);
        }
      }
      const ang = Math.atan2(t.pos.y - a.pos.y, t.pos.x - a.pos.x);
      E.slash(t.pos.x, t.pos.y - 40, ang, 72, 1.8, '#fff0cc', .3, 13);
      E.slash(t.pos.x, t.pos.y - 40, ang, 54, 1.2, '#ffd2a0', .2, 6);
      E.spark(t.pos.x, t.pos.y - 50, '#fff0cc', crit ? 16 : 10, 240);
      E.shockwave(t.pos.x, t.pos.y - 6, 8, crit ? 96 : 72, '#ffd9a0', .35, 3);
      if (t.side === 'enemy' && a.isPlayer && G.skills.b_tideless) { t.hp -= 6; E.floatText(t.pos.x, t.pos.y - 88, '6', '#8ee6d2', 'small'); }
      else if (t.side === 'enemy' && a.isPlayer && G.skills.b_glass) { t.hp -= 4; E.floatText(t.pos.x, t.pos.y - 88, '4', '#8ee6d2', 'small'); }
      E.screenFlash(255, 220, 160, .04, .12);
      E.shake(crit ? .34 : .2, .24); sfx('hit', !!crit);
    } else if (act.kind === 'ability') {
      const support = a.ability === 'tending_chorus';
      const t = act.target;
      if (!support && (!t || !t.alive)) return;
      const cost = ABILITY_COST[a.ability] || { voice: 0, cd: 0 };
      a.voice = Math.max(0, (a.voice || 0) - cost.voice);
      a.abilityCd = cost.cd;
      if (support) {
        b.party.filter(c => c.alive).forEach(c => battleHeal(c, 26 + (a.level || p.level) * 2, '#b6e59a'));
        b.log.push('The Tending Chorus closes the worst of it.');
        E.shockwave(a.pos.x, a.pos.y, 10, 180, '#8ee6d2', .8, 3); sfx('heal');
      } else {
        battleDamage(t, a.atk * 2.2, true);
        t.stagger = 1;
        if (t.alive && (a.calling === 'penitent' || a.ability === 'glass_fire')) {
          t.burnTurns = 3; t.burnDmg = 3;
          b.log.push('Glass-fire clings to ' + t.name + '.');
        }
        b.log.push(t.name + ' is staggered by ' + (a.abilityName || 'the blow') + '.');
        const ang = Math.atan2(t.pos.y - a.pos.y, t.pos.x - a.pos.x);
        E.slash(t.pos.x, t.pos.y - 40, ang, 82, 1.9, '#9ff5e4', .32, 15);
        E.spark(t.pos.x, t.pos.y - 48, '#9ff5e4', 14, 220);
        E.shockwave(t.pos.x, t.pos.y - 8, 10, 90, '#9ff5e4', .4, 4);
        E.screenFlash(180, 255, 230, .06, .18);
        E.shake(.3, .34); sfx('parry');
      }
    } else if (act.kind === 'song') {
      const s = SONGS[act.id]; if (!s) return;
      const power = (a.isGuest ? 1 : (G.equip.charm === 'fork_charm' ? 1.25 : 1)) * (a.isPlayer && G.skills.s_bright ? 1.2 : 1) * (1 + ((a.level || p.level) - 1) * .035);
      if (a.isPlayer && G.skills.s_grace) {
        a.shield = (a.shield || 0) + 40;
        b.log.push("Cantor's Grace closes a 40-point shield around " + a.name + '.');
        E.floatText(a.pos.x, a.pos.y - 84, '+40 ward', '#8ee6d2', 'heal');
      }
      if (a.isPlayer && G.skills.s_narrow) {
        a.narrow = 3;
        b.log.push('The Narrow takes the song; the line looks elsewhere.');
      }
      if (act.id === 'tending') {
        b.party.filter(c => c.alive).forEach(c => battleHeal(c, Math.round(32 * power * (a.isPlayer && G.skills.s_hum ? 1.1 : 1)), '#b6e59a'));
        E.shockwave(a.pos.x, a.pos.y, 10, 200, '#8ee6d2', .9, 3);
        for (let i = 0; i < 20; i++) E.addParticle({ x: a.pos.x + rand(-30, 30), y: a.pos.y - rand(0, 50), vx: 0, vy: -rand(20, 60), life: 1.2, max: 1.2, size: rand(1.5, 3), col: '#b6e59a', type: 'dot', glow: true });
        sfx('heal');
      } else if (act.id === 'fifth') {
        b.foes.filter(c => c.alive).forEach(t => { battleDamage(t, Math.round(21 * power), false); t.stagger = 1; });
        E.shockwave(a.pos.x, a.pos.y, 20, 300, '#ffd9a0', 1, 5); E.shake(.25, .35); sfx('song', 'fifth');
        b.log.push('The fifth falls across the whole line.');
        const golemBoss = b.foes.find(f => f.boss);
        if (b.bossKind === 'golems' && b.bossPhase === 'steam' && golemBoss) {
          b.bossPhase = 'steam-cleared'; golemBoss.bossShield = 0; golemBoss.stagger = 2;
          b.log.unshift('The fifth cracks the vent. The steam thins; the golems are exposed.');
        }
      } else if (act.id === 'root') {
        b.party.filter(c => c.alive).forEach(c => { c.ward = a.isPlayer && G.skills.s_bright ? 4 : 3; c.guard = 1; });
        E.shockwave(a.pos.x, a.pos.y, 10, 200, '#8ee6d2', 1, 3); sfx('song', 'root');
        b.log.push('The Root Note closes over the party.');
        const aegis = b.foes.find(f => f.boss);
        if (b.bossKind === 'aegis' && b.bossPhase === 'hymn' && aegis) {
          b.bossPhase = 'kneel'; aegis.bossShield = 0; aegis.stagger = 2;
          b.log.unshift('Hymn 9 answers Hymn 9. The Aegis kneels, and the alcove is only an alcove.');
        }
      } else if (act.id === 'name') {
        const t = act.target; if (!t || !t.alive) return;
        battleDamage(t, Math.round(52 * power), true);
        t.stagger = 1;
        E.floatText(t.pos.x, t.pos.y - 92, 'NAMED', '#c0a6ff', 'crit');
        E.shockwave(t.pos.x, t.pos.y, 8, 110, '#c0a6ff', .8, 3); sfx('song', 'name');
        b.log.push(t.name + ' hears its own name and stops.');
      }
      if (a.isPlayer && G.skills.s_hold) {
        b.party.filter(c => c.alive).forEach(c => { c.shield = Math.min(60, (c.shield || 0) + 12); });
        b.log.push('Held Breath closes a 12-point ward over the whole line.');
      }
      battleSongEcho(b, a, act, power);
      battleUnison(b, a);
    } else if (act.kind === 'item') {
      const t = act.target || a; const it = item(act.id);
      takeItem(act.id, 1);
      if (it.heal) { battleHeal(t, it.heal + (a.isPlayer && G.skills.h_trail ? 15 : 0), '#b6e59a'); if (!t.alive && t.hp > 0) { t.alive = true; b.log.push(t.name + ' comes back to their feet.'); } }
      if (it.voice) battleVoice(t, it.voice + (a.isPlayer && G.skills.h_trail ? 10 : 0));
      sfx('heal');
    } else if (act.kind === 'guard') {
      const iron = a.isPlayer && G.skills.b_guard;
      const load = a.calling === 'quarry';
      const steadfast = a.isPlayer && G.skills.b_steadfast;
      a.guard = (iron || load ? 2 : 1) + (steadfast ? 1 : 0); battleVoice(a, 9);
      if (a.calling === 'corsair' && !a.pistolLoaded) {
        a.pistolLoaded = 1;
        b.log.push('Quick Hands reloads the pistol behind the guard.');
      }
      b.log.push(a.name + (iron ? ' braces behind the Iron Guard; the next two blows will tell less.' : load ? ' sets their feet behind the Load-Bearing guard; the first heavy blow will not break it.' : ' will take less from the next blow.'));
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
        if (t.calling === 'penitent' && (a.type === 'quiet' || a.type === 'swarm')) dmg *= .8;
        if (t.side === 'party' && G.callingId === 'penitent' && (a.type === 'quiet' || a.type === 'swarm')) dmg *= .9;
        if (t.ward > 0) dmg *= .75;
        battleDamage(t, dmg, false);
        if (act.mark && t.alive) {
          t.marked = act.mark;
          b.log.push('The Proctor marks ' + t.name + '; blows against them will tell more.');
        }
        if (act.double && t.alive) {
          b.log.push('The bell comes back around before the guard can reset.');
          battleDamage(t, a.atk * .55 * rand(.9, 1.1) - t.def * .55, false);
        }
        if (act.drain) battleVoice(t, -act.drain);
        E.spark(t.pos.x, t.pos.y - 46, a.type === 'quiet' ? '#c0a6ff' : '#ff9a86', 10, 160);
        const ang = Math.atan2(t.pos.y - a.pos.y, t.pos.x - a.pos.x);
        E.slash(t.pos.x, t.pos.y - 40, ang, 54, 1.5, a.type === 'quiet' ? '#c0a6ff' : '#ff9a86', .26, 9);
      }
      E.shake(act.aoe ? .38 : .22, act.aoe ? .5 : .25);
      E.screenFlash(act.aoe ? 180 : 120, 60, 40, .12, .3);
      sfx('hit', act.aoe);
      if (act.aoe) { E.shockwave(a.pos.x, a.pos.y, 20, 260, a.type === 'quiet' ? '#c0a6ff' : '#ff9a86', .8, 4); }
    }
  }

  function battleDamage(target, amount, crit) {
    if (!target || !target.alive) return;
    let dmg = Math.max(1, Math.round(amount * (target.guard ? .42 : 1) * (target.ward ? .8 : 1) * (target.bossShield ? .55 : 1)));
    // Calling auras: the Glass-Hand screens the companion; the Quarry-Hand
    // underpins the whole line. A guest does not bring their own aura into
    // the host's battle.
    if (target.side === 'party') {
      if (G.callingId === 'quarry') dmg = Math.max(1, Math.round(dmg * .92));
      else if (G.callingId === 'blade' && target.role === 'companion') dmg = Math.max(1, Math.round(dmg * .88));
      if ((target.marked || 0) > 0) dmg = Math.max(1, Math.round(dmg * 1.25));
    }
    if ((target.shield || 0) > 0) {
      const soaked = Math.min(target.shield, dmg);
      target.shield -= soaked; dmg -= soaked;
      if (soaked > 0) E.floatText(target.pos.x, target.pos.y - 80, 'warded ' + soaked, '#8ee6d2', 'small');
    }
    target.hurtT = .4; target.guard = Math.max(0, (target.guard || 0) - 1);
    if (dmg <= 0) { battleSync(); return; }
    target.hp = Math.max(0, target.hp - dmg);
    E.floatText(target.pos.x + rand(-6, 6), target.pos.y - 66, dmg, crit ? '#fff3cf' : '#ffe9c0', crit ? 'crit' : '');
    if (target.hp <= 0) {
      target.alive = false; target.deadT = 0;
      G.battle.log.unshift(target.name + (target.side === 'enemy' ? ' breaks apart.' : ' goes down.'));
      if (G.battle.log.length > 8) G.battle.log.length = 8;
      if (target.side === 'enemy') E.burst(target.pos.x, target.pos.y - 30, 26, { col: target.type === 'quiet' ? '#c0a6ff' : '#ffd9a0', speed: 110, life: 1, glow: true });
      if (target.thread && !G.battle.foes.some(f => f.thread && f.alive)) {
        G.battle.bossPhase = 'threads-cut';
        G.battle.foes.forEach(f => { if (f.boss) f.bossShield = 0; });
        G.battle.log.unshift('The loom is bare. The Weaver has no voices left to pull.');
      }
    }
    battleSync();
  }

  function battleHeal(target, amount, col) {
    if (!target) return;
    if (G.callingId === 'cantor') amount *= 1.15;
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
    const gu = b.party.find(c => c.isGuest);
    if (gu && G.net.guestActor) {
      G.net.guestActor.hp = gu.hp; G.net.guestActor.maxHp = gu.maxHp;
      G.net.guestActor.voice = gu.voice; G.net.guestActor.maxVoice = gu.maxVoice;
      G.net.guestActor.alive = gu.alive;
    }
    if (RES.UI) RES.UI.refreshHUD();
  }

  function battleVictory(b) {
    if (!b || b.phase === 'victory') return;
    b.phase = 'victory'; b.t = 0;
    E.audio.setBattle(false);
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
    if (G.skills.h_scavenge) gold = Math.round(gold * 1.5);
    G.player.gold += gold;
    addXp(xp);
    // no one stays dead after a victory
    b.party.forEach(c => { if (c.hp <= 0) { c.hp = 1; c.alive = true; } });
    battleSync();
    b.result = { xp, gold, loot, kill: b.foes.length };
    b.log.unshift('Victory. ' + xp + ' experience; ' + gold + ' sovereigns.');
    if (b.boss) {
      G.bossRetry = null;
      G.bossActive = false; G.bossBar = false; G.flags.boss_down = 1;
      const kind = G.flags.boss_kind;
      if (kind === 'golems') {
        G.flags.golems_down = 1; stageQuest('mq', 7); G.pendingStory = 2.6; G.flags.next_story = 'pumps';
        toast('The last golem goes down. The bit is turning.', 'good');
      } else if (kind === 'aegis') {
        G.flags.aegis_down = 1; stageQuest('mq', 11); G.pendingStory = 2.4; G.flags.next_story = 'aegisAfter';
        toast('The Aegis kneels, or it stops. Either way the risers are clear.', 'good');
      } else if (kind === 'weaver') {
        G.flags.weaver_down = 1; stageQuest('mq', 13); G.pendingStory = 2.4; G.flags.next_story = 'afterWeaver';
        toast('The shroud comes off the loom. The voices go up the stair.', 'good');
      } else if (kind === 'wearer') {
        G.flags.wearer_down = 1; stageQuest('mq', 17); G.pendingStory = 2.6; G.flags.next_story = 'heraldFinal';
        toast('The Wearer is silent. The Deep Woods are only woods again.', 'good');
      } else {
        G.pendingFinale = 2.6;
      }
      E.screenFlash(180, 255, 230, .55, 1.3); E.shake(.6, 1.1); sfx('boss');
      if (RES.UI) RES.UI.cinema(false);
    }
    sfx('banner');
    if (RES.UI) { RES.UI.battleVictory(b.result); RES.UI.refreshHUD(); }
  }

  function battleDefeat(b) {
    if (!b || b.phase === 'defeat') return;
    b.phase = 'defeat'; b.t = 0;
    if (b.boss) {
      G.bossRetry = {
        group: (b.encounter || []).slice(0, 4),
        bossKind: b.bossKind || G.flags.boss_kind || '',
        ally: (b.party || []).some(c => c.isLyra) ? 'lyra' : null,
        zone: G.zoneKey,
      };
    } else {
      G.bossRetry = null;
    }
    E.audio.setBattle(false);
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
    E.audio.setBattle(false);
    G.battle = null;
    G.mode = 'play';
    G.encounterCd = 3.2;
    G.player.action = ''; G.player.speed = 0; G.player.guarding = false; G.player.dodging = 0;
    if (G.companion) { G.companion.action = ''; G.companion.speed = 0; }
    G.enemies = G.enemies.filter(e => !e.dead);
    if (RES.UI) { RES.UI.battleEnd(); RES.UI.refreshHUD(); }
    E.cameraTo(G.player.x, G.player.y - 30, 1.04);
    save();
  }

  function updateBattle(dt) {
    const b = G.battle; if (!b) return;
    if (G.net.role === 'guest' && b.viewOnly) return;
    b.t += dt;
    if (b.phase === 'command' && b.active && b.active.isGuest) {
      b.guestWaitT = (b.guestWaitT || 0) + dt;
      if (b.guestWaitT > 20) {
        b.guestWaitT = 0;
        b.log.unshift(b.active.name + ' holds the line alone.');
        battleAction(b.active, { kind: 'guard' });
      }
      return;
    }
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
      if (b.anim.freeze > 0) { b.anim.freeze = Math.max(0, b.anim.freeze - dt); return; }
      b.anim.t += dt;
      if (!b.anim.hitDone && b.anim.t >= b.anim.hit) {
        b.anim.hitDone = true;
        resolveBattleAction(b);
        const k = b.anim.action.kind;
        b.anim.freeze = k === 'attack' ? .055 : k === 'ability' ? .07 : k === 'enemy' ? .045 : 0;
      }
      if (b.anim && b.anim.t >= b.anim.dur) { b.anim = null; finishBattleAnim(b); }
      return;
    }
    if (b.phase === 'stagger') {
      if (b.t > .55) { b.turn++; b.phase = 'between'; b.t = 0; beginBattleTurn(b); }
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
      const hold = b.boss && canRetryBoss() ? 4.2 : 1.7;
      if (b.t > hold) { b.t = 0; G.battle = null; G.mode = 'play'; if (RES.UI) RES.UI.battleEnd(); playerDeath(); }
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

  // ---------------------------------------------------------------- co-op battle
  // The host owns the battle. The guest gets a view-only copy shaped like
  // G.battle, chooses on their own turn, and sends one resolved command
  // through res.cmd. The host validates it before touching the line.
  function guestBattleView() { return !!(G.battle && G.battle.viewOnly && G.net.role === 'guest'); }
  function guestBattleTurn() {
    const b = G.battle;
    return !!(guestBattleView() && b.phase === 'command' && b.active && b.active.isGuest);
  }
  function guestBattleSend(payload) {
    if (RES.NET && RES.NET.sendCmd) RES.NET.sendCmd(payload);
  }
  function guestBattleDone(notice) {
    const b = G.battle; if (!b) return;
    b.pending = null; b.phase = 'waiting'; b._sentAt = Date.now();
    b.notice = notice || 'Command sent. Waiting for the host.';
    if (RES.UI) RES.UI.battleRefresh();
  }
  function guestBattleCommand(kind) {
    const b = G.battle;
    if (!guestBattleTurn()) return;
    const a = b.active;
    if (kind === 'attack') { b.pending = { kind: 'attack' }; b.notice = 'Choose a target.'; if (RES.UI) RES.UI.battleTargeting(); return; }
    if (kind === 'guard') { guestBattleSend({ kind: 'battle', action: 'guard' }); guestBattleDone('You set your guard.'); return; }
    if (kind === 'ability') {
      if (!a.ability) return;
      if (a.ability !== 'tending_chorus') { b.pending = { kind: 'ability' }; b.notice = 'Choose a target.'; if (RES.UI) RES.UI.battleTargeting(); }
      else { guestBattleSend({ kind: 'battle', action: 'ability' }); guestBattleDone('You call on ' + (a.abilityName || 'your art') + '.'); }
      return;
    }
    if (kind === 'song') { b.pending = { kind: 'songMenu' }; if (RES.UI) RES.UI.battleSongMenu(); return; }
    if (kind === 'item') { b.notice = 'Your pack stays with you; the host keeps the line\'s supplies.'; if (RES.UI) RES.UI.battleRefresh(); return; }
    if (kind === 'flee') { b.notice = 'Only the host can call the retreat.'; if (RES.UI) RES.UI.battleRefresh(); return; }
  }
  function guestBattleSong(id) {
    const b = G.battle;
    if (!guestBattleTurn()) return;
    const a = b.active, s = SONGS[id];
    if (!s || !(a.songs || []).includes(id)) return;
    const cost = Math.round(s.cost * (a.calling === 'cantor' ? .8 : 1));
    if (a.voice < cost) { b.notice = 'Not enough voice.'; if (RES.UI) RES.UI.battleRefresh(); return; }
    if (id === 'name') { b.pending = { kind: 'song', id }; b.notice = 'Choose a name to read.'; if (RES.UI) RES.UI.battleTargeting(); return; }
    guestBattleSend({ kind: 'battle', action: 'song', id });
    guestBattleDone('You sing ' + s.name + '.');
  }
  function guestBattleItem() {
    const b = G.battle; if (!b) return;
    b.notice = 'Your pack stays with you; the host keeps the line\'s supplies.';
    if (RES.UI) RES.UI.battleRefresh();
  }
  function guestBattleTarget(id) {
    const b = G.battle;
    if (!guestBattleTurn() || !b.pending) return;
    const pend = b.pending;
    const target = b.all.find(c => c.id === id);
    if (!target || target.side !== 'enemy') return;
    guestBattleSend({ kind: 'battle', action: pend.kind, id: pend.id, target: id });
    guestBattleDone();
  }
  function guestBattleBack() {
    const b = G.battle; if (!b) return;
    b.pending = null; b.notice = 'Choose an action.';
    if (RES.UI) RES.UI.battleRefresh();
  }
  function endGuestBattle() {
    if (G.net.role !== 'guest') return;
    E.audio.setBattle(false);
    if (!G.battle || !G.battle.viewOnly) return;
    G.battle = null;
    if (G.mode === 'battle') { G.mode = 'play'; if (RES.UI) RES.UI.battleEnd(); }
  }
  function applyHostBattle(data) {
    if (G.net.role !== 'guest') return;
    if (!data || !(data.party || []).some(c => c.isGuest)) { endGuestBattle(); return; }
    if (G.mode === 'dead' || G.mode === 'ending') return;
    let b = G.battle;
    const first = !b || !b.viewOnly;
    if (first) { b = { viewOnly: true, pending: null }; G.battle = b; }
    const pending = b.pending, sent = b._sentAt;
    Object.assign(b, data);
    b.all = (data.party || []).concat(data.foes || []);
    b.active = b.all.find(c => c.id === data.activeId) || null;
    b.queue = (data.queue || []).map(id => b.all.find(c => c.id === id)).filter(Boolean);
    b.pending = pending || null; b._sentAt = sent;
    if (sent && Date.now() - sent < 900 && data.phase === 'command' && data.activeId === 'p_guest') {
      b.phase = 'waiting'; b.notice = 'Command sent. Waiting for the host.';
    }
    const sig = [data.phase, data.round, data.activeId, b.notice, (data.party || []).length, (data.foes || []).length].join('|');
    const changed = b._sig !== sig;
    b._sig = sig;
    if (first) { G.mode = 'battle'; E.audio.init(); E.audio.setBattle(true); if (RES.UI) RES.UI.battleStart(b); }
    else if (changed && RES.UI) RES.UI.battleRefresh();
    if (data.phase === 'victory' && b._lastPhase !== 'victory') { if (RES.UI) RES.UI.battleVictory(data.result || {}); }
    else if (data.phase === 'defeat' && b._lastPhase !== 'defeat') { if (RES.UI) RES.UI.battleDefeat(); }
    b._lastPhase = data.phase;
  }
  function battleView() {
    const b = G.battle; if (!b) return null;
    return {
      viewOnly: true, round: b.round, phase: b.phase, activeId: b.active ? b.active.id : null,
      notice: b.active && b.active.isGuest ? 'Your turn.' : (b.notice || ''), boss: !!b.boss, bossKind: b.bossKind || '', bossPhase: b.bossPhase || '',
      party: b.party.map(battleUnit), foes: b.foes.map(battleUnit),
      log: b.log.slice(0, 5), result: b.result || null, queue: (b.queue || []).map(c => c.id),
    };
  }
  function battleUnit(c) {
    return {
      id: c.id, name: c.name, hp: Math.round(c.hp), maxHp: c.maxHp, voice: Math.round(c.voice || 0), maxVoice: c.maxVoice || 0,
      alive: !!c.alive, isGuest: !!c.isGuest, isPlayer: !!c.isPlayer, isLyra: !!c.isLyra, role: c.role || '',
      side: c.side, ability: c.ability || null, abilityName: c.abilityName || '', songs: (c.songs || []).slice(),
      calling: c.calling || '', abilityCd: c.abilityCd || 0, marked: c.marked || 0,
      level: c.level || 1, boss: !!c.boss, type: c.type || '', scale: c.scale || 1, seed: c.seed || 0,
    };
  }
  function guestBattleGone() {
    const b = G.battle;
    if (!b || G.net.role !== 'host') return;
    if (b.phase === 'command' && b.active && b.active.isGuest) {
      b.log.unshift(b.active.name + ' has gone quiet; the line holds without them.');
      battleAction(b.active, { kind: 'guard' });
    }
  }
  function hostGuestCommand(cmd) {
    const b = G.battle;
    if (!b || G.net.role !== 'host' || b.phase !== 'command' || !b.active || !b.active.isGuest || !cmd) return;
    const a = b.active;
    const target = cmd.target ? b.foes.find(c => c.id === cmd.target && c.alive) : null;
    if (cmd.action === 'guard') { battleAction(a, { kind: 'guard' }); return; }
    if (cmd.action === 'attack') { if (target) battleAction(a, { kind: 'attack', target }); return; }
    if (cmd.action === 'ability') {
      if (!a.ability) return;
      if (!abilityState(a).ready) return;
      if (a.ability === 'tending_chorus') battleAction(a, { kind: 'ability' });
      else if (target) battleAction(a, { kind: 'ability', target });
      return;
    }
    if (cmd.action === 'song') {
      const s = SONGS[cmd.id];
      if (!s || !(a.songs || []).includes(cmd.id)) return;
      if (cmd.id === 'name' && !target) return;
      const cost = Math.round(s.cost * (a.calling === 'cantor' ? .8 : 1));
      if (a.voice < cost) return;
      a.voice -= cost;
      battleAction(a, { kind: 'song', id: cmd.id, target });
    }
  }

  // ---------------------------------------------------------------- update
  function update(dtRaw) {
    // The hitstop path scales dt below; it must remain assignable.
    let dt = Math.min(dtRaw, 1 / 20);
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
      G.player.speed = 0;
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
    updateGusts(dt);
    if (G.hitstop > 0) { G.hitstop -= dt; dt = dt * .08; }
    G.input.attack = false; G.input.heavy = false; G.input.dodge = false; G.input.lock = false;
    if (G.player) updatePlayer(dt);
    for (const en of G.enemies) updateRoamer(en, dt);
    updateHoundWatch(dt);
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
    if (G.pendingStory > 0) {
      G.pendingStory -= dt;
      if (G.pendingStory <= 0) {
        G.pendingStory = 0;
        const node = G.flags.next_story || 'pumps';
        G.flags.next_story = null;
        openStory(node);
      }
    }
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

  // Camp life: one line at a time from the five people around the fire. The
  // table changes at the same story beats as the part, so the camp does not
  // keep saying the same thing after the tank, the press or the tombs.
  function campLine() {
    if (G.mode !== 'play' || !G.flags) return null;
    const part = G.flags.part4 ? 'part4' : G.flags.part3 ? 'part3' : null;
    if (!part) return null;
    const table = C.CAMP_LINES && C.CAMP_LINES[part];
    if (!table || !table.site || !G.player) return null;
    const site = table.site;
    if (G.zoneKey !== site.zone) return null;
    if (Math.hypot(G.player.x - site.x, G.player.y - site.y) > site.r) return null;
    const stage = G.flags.mq_stage != null ? G.flags.mq_stage : (G.quests.mq ? G.quests.mq.stage : 0);
    const phase = part === 'part3'
      ? (G.flags.weaver_down || stage >= 12 ? 'late' : stage >= 10 ? 'mid' : 'early')
      : (G.flags.choir_open || G.flags.tombs_rung || stage >= 16 ? 'late' : G.flags.tank_patched || stage >= 15 ? 'mid' : 'early');
    const lines = table[phase] || table.early;
    if (!lines || !lines.length) return null;
    const i = (G.campLineIndex || 0) % lines.length;
    G.campLineIndex = (i + 1) % lines.length;
    return lines[i].who + ': ' + lines[i].text;
  }

  function updateAmbient(dt) {
    G.ambientT = (G.ambientT || 18) - dt;
    if (G.ambientT <= 0) {
      const camp = campLine();
      if (camp) {
        G.ambientT = rand(12, 20);
        if (RES.UI && RES.UI.ambient) RES.UI.ambient(camp);
        return;
      }
      const crowd = crowdLine();
      if (crowd) {
        G.ambientT = rand(20, 32);
        if (RES.UI && RES.UI.ambient) RES.UI.ambient(crowd);
        return;
      }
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
    if (G.mode === 'battle' && G.battle && !G.battle.viewOnly) {
      const b = G.battle;
      const anim = b.anim;
      const out = [];
      for (const c of b.all) {
        if (!c.alive && (!c.deadT || c.deadT > .0) && c.side === 'enemy' && c.fadeDone) continue;
        if (!c.alive && c.side === 'party') continue;
        const prog = anim && anim.actor === c ? clamp(anim.t / anim.dur, 0, 1) : 0;
        const drive = anim && anim.actor === c && anim.action && (anim.action.kind === 'attack' || anim.action.kind === 'ability' || anim.action.kind === 'enemy');
        const wind = clamp(prog / .24, 0, 1);
        const back = c.side === 'party' ? 8 : -8;
        const lunge = drive ? (prog < .24 ? back * wind : Math.sin(clamp((prog - .24) / .76, 0, 1) * Math.PI) * (c.side === 'party' ? -46 : 46)) : 0;
        const recoil = c.hurtT > 0 ? Math.sin((c.hurtT / .4) * Math.PI) * (c.side === 'party' ? 8 : -8) : 0;
        const isAct = anim && anim.actor === c;
        let act = '';
        if (isAct && anim.action) {
          if (anim.action.kind === 'attack') act = 'light1';
          else if (anim.action.kind === 'enemy') act = 'windup';
          else if (anim.action.kind === 'ability') act = c.ability === 'dissonant_slash' ? 'heavy' : 'cast';
          else if (anim.action.kind === 'guard' || anim.action.kind === 'flee') act = '';
          else act = 'cast';
        }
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
        y: p.y, kind: 'player', x: p.x, fx: p.vfx == null ? p.fx : p.vfx, fy: p.vfy == null ? p.fy : p.vfy, speed: p.speed, phase: p.phase,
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
      if (it.hidden && !((G.skills && G.skills.h_lamp) || G.flags.lamp_ward)) continue;
      const icon = E_icons[it.data.item] || E_icons.herb;
      list.push({ x: it.x, y: it.y, icon, seed: it.x });
    }
    return list;
  }
  const E_icons = {};

  // ---------------------------------------------------------------- save
  function normalizeQuests(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [id, q] of Object.entries(raw)) {
      const def = own(C.QUESTS, id) ? C.QUESTS[id] : null;
      if (!def || !q || typeof q !== 'object') continue;
      const last = Math.max(0, def.stages.length - 1);
      const n = Number.isInteger(q.stage) ? Math.max(0, Math.min(q.stage, last)) : 0;
      out[id] = { stage: n, done: !!q.done, closed: !!q.closed && !q.done };
    }
    return out;
  }
  function normalizeFlags(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [key, value] of Object.entries(raw)) {
      if (DANGEROUS_KEYS.has(key) || key.length > 80) continue;
      if (typeof value === 'number' && !Number.isFinite(value)) continue;
      if (typeof value === 'string' && value.length > 200) continue;
      if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) out[key] = value;
    }
    return out;
  }
  // Night One saves used deepgrove for the Rite and Part Four. Those are now
  // three places; keep old chronicles on the correct side of the split.
  function migrateLegacyLocation(zone, x, y) {
    if (zone !== 'deepgrove') return { zone, x, y };
    const stage = G.quests.mq ? G.quests.mq.stage : 0;
    if (G.flags.part4) {
      if (G.flags.choir_open || stage >= 16) return { zone: 'mausoleum', x: 900, y: 1400 };
      return { zone: 'deepwoods', x: 1300, y: 1900 };
    }
    if (stage >= 5) return { zone: 'rootvault', x: 900, y: 1300 };
    return { zone, x, y };
  }
  function serialize() {
    if (!G.player) return null;
    return {
      v: SAVE_VERSION, name: G.name, calling: G.callingId, look: G.look, difficulty: G.difficulty,
      level: G.player.level, xp: G.player.xp, points: G.player.points, gold: G.player.gold,
      hp: G.player.hp, voice: G.player.voice, stamina: G.player.stamina,
      inv: G.inv, equip: G.equip, skills: G.skills || {}, quests: G.quests, flags: G.flags,
      affinity: G.affinity, unlocked: G.unlocked, codex: G.codex, world: G.world, meta: G.meta,
      zone: G.zoneKey, x: G.player.x, y: G.player.y, lastLamp: G.lastLamp,
      storyBeat: G.pendingStory > 0 ? G.pendingStory : 0,
      storyNode: typeof G.flags.next_story === 'string' && own(C.DIALOGUES.story.nodes, G.flags.next_story) ? G.flags.next_story : null,
      storyOpen: G.dialogue && G.dialogue.tree === 'story' && own(C.DIALOGUES.story.nodes, G.dialogue.node) ? G.dialogue.node : null,
      companion: G.companion ? G.companion.id : null,
      companionMode: G.companion ? G.companion.mode : 'follow',
      companionState: G.companion ? {
        hp: G.companion.hp, voice: G.companion.voice, shield: G.companion.shield,
        down: G.companion.down, cds: Object.assign({}, G.companion.cds),
      } : null,
      played: G.meta.playtime, time: Date.now(),
    };
  }
  function save() {
    if (!G.player || G.mode === 'title' || G.mode === 'battle') return;
    const key = G.net.role === 'guest' ? GUEST_SAVE_KEY : SAVE_KEY;
    try { localStorage.setItem(key, JSON.stringify(serialize())); } catch (e) { /* storage blocked */ }
  }
  function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
  function load() {
    let data;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { data = null; }
    if (!data || !data.calling) return false;
    return restore(data);
  }
  function restore(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data) || !data.calling || !own(C.CALLINGS, data.calling)) return false;
    // v1 and v2 share the same keys; v2 only adds the explicit version and
    // clamps quest stages that a later/older build may not understand. Every
    // field below is also treated as untrusted: a Chronicle Code is just text
    // and must not be able to write a NaN, an unknown item id or a prototype.
    const callingId = data.calling;
    G.difficulty = typeof data.difficulty === 'string' && own(DIFFICULTY, data.difficulty) ? data.difficulty : 'standard';
    const name = cleanName(data.name);
    const look = sanitizeLook(data.look, callingId);
    const level = intNumber(data.level, 1, 1, LEVEL_CAP);
    clearTransientState();
    G.name = name; G.callingId = callingId; G.look = look;
    G.player = makePlayer(name, callingId, look, look.cloak);
    G.player.level = level;
    G.player.xp = Math.max(0, finiteNumber(data.xp, 0));
    G.player.points = intNumber(data.points, 0, 0, LEVEL_CAP);
    G.player.gold = intNumber(data.gold, 0, 0, 1e9);
    const call = C.CALLINGS[callingId];
    G.player.maxHp = call.hp + (level - 1) * 7;
    G.player.maxVoice = call.voice + (level - 1) * 4;
    G.player.maxStamina = call.stamina + (level - 1) * 4;
    G.skills = sanitizeSkills(data.skills, callingId);
    // These two skills change the derived pool and were previously lost on
    // load, so a singer would come back from a Chronicle Code with less voice.
    if (G.skills.s_breath) G.player.maxVoice += 30;
    if (G.skills.h_lamp) G.player.lamp = true;
    G.player.hp = clamp(finiteNumber(data.hp, G.player.maxHp), 1, G.player.maxHp);
    G.player.voice = clamp(finiteNumber(data.voice, G.player.maxVoice), 0, G.player.maxVoice);
    G.player.stamina = clamp(finiteNumber(data.stamina, G.player.maxStamina), 0, G.player.maxStamina);
    G.inv = sanitizeInventory(data.inv);
    G.player.inv = G.inv;
    G.equip = sanitizeEquip(data.equip, callingId);
    G.player.weapon = G.equip.weapon; G.player.weaponOff = G.equip.off ? 'buckler' : null;
    G.quests = normalizeQuests(data.quests);
    G.flags = normalizeFlags(data.flags);
    if (G.flags.part3) {
      G.flags.sideq_closed = 1; G.flags.tomas_closed = 1; G.flags.bees_closed = 1;
      G.flags.reed_closed = 1; G.flags.lamp_closed = 1;
      closeSideQuests(['reed', 'tomas', 'bees', 'lamp'], true);
    }
    G.affinity = sanitizeAffinity(data.affinity);
    const savedUnlocked = Array.isArray(data.unlocked) ? data.unlocked : [];
    G.unlocked = savedUnlocked.filter(z => typeof z === 'string' && own(C.ZONES, z));
    // Older saves kept codex ids in unlocked; use them only when the codex
    // track is absent, then replay the main beats for the save's stage.
    const savedCodex = Array.isArray(data.codex) ? data.codex : savedUnlocked;
    G.codex = Array.from(new Set(savedCodex.filter(id => typeof id === 'string' && own(C.CODEX, id))));
    syncCodex(G.quests.mq ? G.quests.mq.stage : (G.flags.mq_stage || 0), true);
    G.world = sanitizeWorld(data.world);
    G.meta = sanitizeMeta(data.meta);
    G.lastLamp = sanitizeLastLamp(data.lastLamp);
    if (G.lastLamp.zone === 'deepgrove') {
      const lamp = migrateLegacyLocation(G.lastLamp.zone, G.lastLamp.x, G.lastLamp.y);
      G.lastLamp = { zone: lamp.zone, x: lamp.x, y: lamp.y };
    }
    const companionMode = data.companionMode === 'wait' || data.companionMode === 'stay' ? 'wait' : 'follow';
    G.mode = 'play';
    let loc = sanitizeLocation(data);
    loc = migrateLegacyLocation(loc.zone, loc.x, loc.y);
    if (!own(C.ZONES, loc.zone)) loc = { zone: 'oakhaven', x: 1500, y: 1900 };
    const zdef = C.ZONES[loc.zone];
    const zentry = zdef.entry || zdef.lamp || [zdef.w / 2, zdef.h / 2];
    loc.x = clamp(finiteNumber(loc.x, zentry[0]), 40, Math.max(40, zdef.w - 40));
    loc.y = clamp(finiteNumber(loc.y, zentry[1]), 40, Math.max(40, zdef.h - 40));
    if (!G.unlocked.includes(loc.zone)) G.unlocked.push(loc.zone);
    loadZone(loc.zone, loc.x, loc.y, { snap: true });
    // loadZone begins a fresh field and clears pending beats, so a Chronicle
    // Code saved after a boss victory or inside a story card resumes there.
    const beatNode = typeof data.storyNode === 'string' && own(C.DIALOGUES.story.nodes, data.storyNode) ? data.storyNode : null;
    const openNode = typeof data.storyOpen === 'string' && own(C.DIALOGUES.story.nodes, data.storyOpen) ? data.storyOpen : null;
    if (openNode) { G.pendingStory = .05; G.flags.next_story = openNode; }
    else if (beatNode && finiteNumber(data.storyBeat, 0) > 0) {
      G.pendingStory = clamp(finiteNumber(data.storyBeat, 2.6), .1, 10);
      G.flags.next_story = beatNode;
    }
    G.input.aimX = G.player.x; G.input.aimY = G.player.y - 40;
    G.aim.x = 1; G.aim.y = 0;
    G.mouseWorld.x = G.player.x; G.mouseWorld.y = G.player.y;
    if (data.companion) {
      setCompanion(data.companion);
      if (G.companion) {
        if (companionMode === 'wait') G.companion.mode = 'wait';
        const cs = data.companionState;
        if (cs && typeof cs === 'object' && !Array.isArray(cs)) {
          G.companion.hp = clamp(finiteNumber(cs.hp, G.companion.hp), 0, G.companion.maxHp);
          G.companion.voice = clamp(finiteNumber(cs.voice, G.companion.voice), 0, G.companion.maxVoice);
          G.companion.shield = clamp(finiteNumber(cs.shield, 0), 0, 999);
          G.companion.down = clamp(finiteNumber(cs.down, 0), 0, 99);
          const cds = cs.cds && typeof cs.cds === 'object' && !Array.isArray(cs.cds) ? cs.cds : {};
          G.companion.cds = {};
          for (const k of ['ability', 'sing']) G.companion.cds[k] = clamp(finiteNumber(cds[k], 0), 0, 99);
        }
      }
    }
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
      if (typeof code !== 'string' || code.trim().length > 2000000) return false;
      const txt = decodeURIComponent(escape(atob(code.trim())));
      const data = JSON.parse(txt);
      if (!data || typeof data !== 'object' || Array.isArray(data) || !data.calling) return false;
      if (!restore(data)) return false;
      save(); return true;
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
        G.net.guestActor ? { id: 'guest', x: G.net.guestActor.x, y: G.net.guestActor.y, fx: G.net.guestActor.fx, fy: G.net.guestActor.fy, hp: G.net.guestActor.hp, maxHp: G.net.guestActor.maxHp,       voice: G.net.guestActor.voice == null ? 40 : G.net.guestActor.voice, maxVoice: G.net.guestActor.maxVoice || 40, action: G.net.guestActor.action, look: G.net.guestActor.look, weapon: G.net.guestActor.weapon, level: G.net.guestActor.level, name: G.net.guestActor.name, calling: G.net.guestActor.calling } : null,
      ].filter(Boolean),
      enemies: G.enemies.filter(e => !e.dead && e.fade < 1).map(e => ({ id: e.seed, type: e.type, x: Math.round(e.x), y: Math.round(e.y), fx: +e.fx.toFixed(2), fy: +e.fy.toFixed(2), hp: Math.round(e.hp), maxHp: Math.round(e.maxHp), state: e.state, phase: e.phase, scale: e.scale, boss: !!e.boss, phase2: !!e.phase2 })),
      companion: G.companion ? { id: G.companion.id, x: Math.round(G.companion.x), y: Math.round(G.companion.y), hp: G.companion.hp, maxHp: G.companion.maxHp, name: G.companion.name } : null,
      battle: battleView(),
      flags: { gate_open: G.flags.gate_open || 0, boss_down: G.flags.boss_down || 0, bossActive: G.bossActive ? 1 : 0 },
    };
  }
  function applyGuestIntent(intent) {
    if (!RES.NET) return;
    if (!G.net.guestActor) {
      const vit = (RES.NET.guestVitals && RES.NET.guestVitals()) || { hp: 100, maxHp: 100, voice: 40, maxVoice: 40 };
      G.net.guestActor = {
        kind: 'guest', name: (RES.NET.guestName && RES.NET.guestName()) || 'Guest', x: G.player.x + 40, y: G.player.y + 20,
        fx: 0, fy: 1, speed: 0, phase: 0, look: RES.NET.guestLook() || G.player.look, weapon: RES.NET.guestWeapon() || 'sword',
        level: (RES.NET.guestLevel && RES.NET.guestLevel()) || 1, calling: (RES.NET.guestCalling && RES.NET.guestCalling()) || 'blade',
        hp: vit.hp || 100, maxHp: vit.maxHp || 100, voice: vit.voice == null ? 40 : vit.voice, maxVoice: vit.maxVoice || 40, action: '', phase2: 0,
      };
    }
    const a = G.net.guestActor;
    if (!a.last) a.last = performance.now();
    const dt = clamp((performance.now() - a.last) / 1000, .016, .12);
    a.last = performance.now();
    a.lastIntent = intent;
    if (intent.zone && intent.zone !== G.zoneKey) { RES.NET.sendWelcome(snapshotState()); return; }
    const sp = 168 * .95;
    const l = Math.hypot(intent.mx || 0, intent.my || 0);
    if (l > 0 && !intent.action) {
      const c = W.collide(G.zone, a.x + (intent.mx / l) * sp * dt, a.y + (intent.my / l) * sp * dt, 12);
      a.x = c.x; a.y = c.y; a.phase += dt * 10; a.fx = intent.mx / l; a.fy = intent.my / l;
    }
    if (intent.action === 'attack' && !a.actionT) {
      a.action = 'light1'; a.actionT = 0.01;
      // guest damage is host-authoritative
      const ang = Math.atan2(intent.aimY - a.y, intent.aimX - a.x);
      for (const en of G.enemies) {
        if (en.dead) continue;
        if (dist(en, a) < 80 + en.radius && Math.abs(((Math.atan2(en.y - a.y, en.x - a.x) - ang + Math.PI) % TAU + TAU) % TAU - Math.PI) < 1) {
          damageEnemy(en, Math.round(15 * (1 + a.level * .03)), { heavy: false });
        }
      }
      RES.NET.sendEvent({ kind: 'guestAtk', x: a.x, y: a.y, angle: ang });
    }
    if (intent.action === 'dodge') a.dodgeT = .3;
    if (a.actionT != null) { a.actionT += .05; if (a.actionT > 1) { a.actionT = 0; a.action = ''; } }
  }

  // ---------------------------------------------------------------- codex lookup
  function codexList() {
    return C.CODEX_ORDER.map(id => ({ id, title: C.CODEX[id].title, body: C.CODEX[id].body, unlocked: G.codex.includes(id) }));
  }
  function journalRecap() {
    if (!G.player) return null;
    const stage = G.quests.mq ? G.quests.mq.stage : (G.flags.mq_stage || 0);
    let part = 'part1';
    if (G.flags.part4 || stage >= 13) part = 'part4';
    else if (G.flags.part3 || stage >= 9) part = 'part3';
    else if (stage >= 7) part = 'part2';
    const recap = C.JOURNAL_RECAPS && C.JOURNAL_RECAPS[part];
    return recap ? { part, title: recap.title, text: recap.text } : null;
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
    boughState, gustUp, noise: noiseLevel, murmur: murmurNear, campLine, canCloseDialogue,
    restAt, useGate, wake, canRetryBoss, retryBoss, setDifficulty, difficulty: () => G.difficulty, difficultyDef, difficultyName, difficultyIds,
    damagePlayer, damageEnemy, killEnemy, addXp, giveItem, takeItem, hasItem,
    craft, learnSkill, equipItem, useItem, resolveSap, endGame,
    drawActors, pickupDraws, codexList, journalRecap, journalList, hourBucket, crowdLine,
    closeSideQuests, update, setQuestIconCache(icons) { Object.assign(E_icons, icons || {}); },
    startBattle, battleCommand, battleSong, battleItem, battleTarget, battleBack, battleLog, battleDamage, battleHeal, battleDefeat, windupTime,
    get battle() { return G.battle; },
    get zoneKey() { return G.zoneKey; }, setMode(m) { G.mode = m; },
    setGuestIntent: applyGuestIntent, snapshotState, resolveSongs: SONGS, setCompanion,
    guestBattleCommand: hostGuestCommand, guestBattleGone, applyHostBattle,
    item, weaponDef, armorDef, abilityState, SONGS, xpNeed,
  };
  return API;
})();
