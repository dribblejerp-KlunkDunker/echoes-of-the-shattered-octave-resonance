// ============================================================
//  net.js — the together-link for Resonance, on top of the
//  repository's own NET19 transport (WebRTC peer / BroadcastChannel).
//
//  Host keeps the world: hour, zone, enemies and quests. Guest sends
//  intent, sees the host's actors, and keeps their own chronicle. The
//  transport is the existing six-letter NET19 link; nothing here opens
//  a socket until Host/Join is pressed.
// ============================================================
'use strict';

RES.NET = (function () {
  const G = RES.GAME.G, C = RES.CONTENT, E = RES.ENGINE;
  let net = null, code = null, status = 'idle', peerName = '', guestProfile = null, lastErr = '';
  let snapT = 0, intentT = 0, hostBattle = null;

  function connected() { return !!(net && net.connected && net.connected()); }
  function role() { return net && net.role ? net.role() : null; }
  function knownSongs() {
    try {
      const songs = (RES.GAME && RES.GAME.SONGS) || {};
      return Object.keys(songs).filter(id => { const s = songs[id]; return s && (!s.skill || (G.skills && G.skills[s.skill])); });
    } catch (e) { return []; }
  }
  function helloPacket() {
    const p = G.player;
    return {
      name: G.name, level: p ? p.level : 1, calling: G.callingId, weapon: p ? p.weapon : 'sword',
      look: p ? p.look : null, hp: p ? Math.round(p.hp) : 100, maxHp: p ? p.maxHp : 100,
      voice: p ? p.voice : 40, maxVoice: p ? p.maxVoice : 40,
      songs: knownSongs(),
    };
  }

  function make() {
    if (typeof NET19 === 'undefined') throw new Error('The together-link did not load.');
    if (!net) {
      net = NET19.create();
      define();
      bindCommon();
    }
    return net;
  }

  function define() {
    net.define('res.hello', { max: 3000, rate: 2, from: 'guest', validate: v => v && typeof v === 'object' && typeof v.name === 'string' });
    net.define('res.welcome', { max: 24000, rate: 2, from: 'host', validate: v => v && typeof v === 'object' && typeof v.zone === 'string' });
    net.define('res.snap', { max: 30000, rate: 20, from: 'host', validate: v => v && typeof v === 'object' && typeof v.zone === 'string' });
    net.define('res.intent', { max: 1200, rate: 40, from: 'guest', validate: v => v && typeof v === 'object' && typeof v.zone === 'string' });
    net.define('res.evt', { max: 1400, rate: 20, from: 'host', validate: v => v && typeof v === 'object' });
    net.define('res.cmd', { max: 600, rate: 8, from: 'guest', validate: v => v && typeof v === 'object' });
  }

  function bindCommon() {
    net.on('net:peer', p => {
      peerName = (p && p.name) || 'Traveller';
      G.net.connected = true;
      G.net.status = 'together';
      status = 'open';
      if (RES.UI) RES.UI.toast(peerName + ' is through the gate.', 'good');
      if (role() === 'guest' && G.player) {
        net.send('res.hello', helloPacket(), { reliable: true });
      } else if (role() === 'host' && G.player && G.mode !== 'play' && G.mode !== 'battle') {
        RES.UI.startPlay();
        RES.UI.toast('A friend stepped into your Reach.', 'good');
      }
    });
    net.on('net:state', s => { status = s.state; G.net.status = s.state; if (RES.UI && s.state === 'closed') RES.UI.toast('The together-link closed.', 'voice'); });
    net.on('net:lost', () => { G.net.connected = false; if (RES.GAME.guestBattleGone) RES.GAME.guestBattleGone(); if (RES.UI) RES.UI.toast(peerName + ' has gone quiet. Keep going; they may return.', 'bad'); });
    net.on('net:back', p => { G.net.connected = true; peerName = (p && p.name) || peerName; if (RES.UI) RES.UI.toast(peerName + ' is back.', 'good'); });
    net.on('net:closed', () => {
      const wasGuest = G.net.role === 'guest', wasHost = G.net.role === 'host';
      if (wasHost && RES.GAME.guestBattleGone) RES.GAME.guestBattleGone();
      G.net.connected = false; G.net.role = null; G.net.code = null; G.net.status = 'closed';
      if (G.net.hostActor) G.net.hostActor = null;
      if (wasGuest && G.mode === 'battle') { G.battle = null; G.mode = 'play'; if (RES.UI) RES.UI.battleEnd(); }
      if (RES.UI) RES.UI.refreshHUD();
    });
  }

  async function host(opts) {
    const o = opts || {};
    const n = make();
    if (n.role()) n.leave();
    bindHostForGuest();
    const transport = o.transport === 'bc' ? 'bc' : 'peer';
    lastErr = '';
    const r = await n.host({ transport, name: (G.player && G.name) || 'Host' });
    code = r.code;
    G.net.role = 'host'; G.net.code = code; G.net.transport = transport; G.net.connected = false; G.net.status = 'hosting';
    status = 'hosting';
    hostBattle = null;
    return { code };
  }

  async function join(joinCode, opts) {
    const o = opts || {};
    const n = make();
    if (n.role()) n.leave();
    const transport = o.transport === 'bc' ? 'bc' : 'peer';
    lastErr = '';
    bindGuest();
    await n.join(joinCode, { transport, name: (G.player && G.name) || 'Guest' });
    code = n.code ? n.code() : String(joinCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    G.net.role = 'guest'; G.net.code = code; G.net.transport = transport; G.net.connected = true; G.net.status = 'open';
    status = 'open';
    if (G.player) {
      n.send('res.hello', helloPacket(), { reliable: true });
    }
    if (RES.UI) {
      RES.UI.toast('Through the gate. Your friend keeps the hour; you keep your pack.', 'good');
      if (G.player) RES.UI.startPlay();
    }
    return true;
  }

  function bindGuest() {
    if (!net) return;
    net.off('res.welcome'); net.off('res.snap'); net.off('res.evt');
    net.on('res.welcome', data => { applyWorld(data); });
    net.on('res.snap', data => { applySnap(data, false); });
    net.on('res.evt', e => {
      if (!e) return;
      if (e.kind === 'toast' && RES.UI) RES.UI.toast(e.text || '', e.cls || 'voice');
      else if (e.kind === 'hit' && E) { E.spark(e.x, e.y, '#8ee6d2', 8, 140); E.floatText(e.x, e.y - 40, e.text || '', '#8ee6d2', 'small'); }
      else if (e.kind === 'death' && E) { E.burst(e.x, e.y, 18, { col: '#ffd9a0', speed: 90, life: .8, glow: true }); }
    });
  }

  function bindHostForGuest() {
    if (!net) return;
    net.off('res.hello'); net.off('res.intent'); net.off('res.cmd');
    net.on('res.hello', p => {
      if (!p || !p.name) return;
      guestProfile = {
        name: String(p.name).slice(0, 24), look: p.look, weapon: p.weapon, level: p.level || 1,
        calling: p.calling || 'blade',
        songs: Array.isArray(p.songs) ? p.songs.filter(id => RES.GAME.SONGS && RES.GAME.SONGS[id]) : [],
        hp: Number(p.hp) > 0 ? Number(p.hp) : 100, maxHp: Number(p.maxHp) > 0 ? Number(p.maxHp) : 100,
        voice: Number(p.voice) >= 0 ? Number(p.voice) : 40, maxVoice: Number(p.maxVoice) > 0 ? Number(p.maxVoice) : 40,
      };
      peerName = guestProfile.name;
      // materialise the guest in the host's world
      RES.GAME.setGuestIntent({ zone: G.zoneKey, mx: 0, my: 0, aimX: G.player.x, aimY: G.player.y });
      sendWelcome(RES.GAME.snapshotState());
      if (RES.UI) RES.UI.toast(guestProfile.name + ' has joined the Reach.', 'good');
    });
    net.on('res.intent', p => {
      if (!p) return;
      RES.GAME.setGuestIntent(p);
    });
    net.on('res.cmd', p => {
      if (!p || p.kind !== 'battle') return;
      if (RES.GAME.guestBattleCommand) RES.GAME.guestBattleCommand(p);
    });
  }

  function sendWelcome(state) {
    if (!net || role() !== 'host' || !connected()) return;
    net.send('res.welcome', state, { reliable: true });
  }

  function hostSnapshot(state) {
    if (!net || role() !== 'host' || !connected()) return;
    // snapshotState carries the battle view the guest seat renders.
    net.send('res.snap', state, { reliable: false });
  }

  function sendEvent(e) {
    if (!net || role() !== 'host' || !connected()) return;
    net.send('res.evt', e, { reliable: false });
  }

  function guestTick(dt) {
    if (!net || role() !== 'guest' || !connected() || !G.player) return;
    intentT += dt;
    if (intentT < .05) return;
    intentT = 0;
    const a = G.player;
    net.send('res.intent', {
      zone: G.zoneKey,
      mx: (G.input.right ? 1 : 0) - (G.input.left ? 1 : 0),
      my: (G.input.down ? 1 : 0) - (G.input.up ? 1 : 0),
      aimX: Math.round(G.input.aimX), aimY: Math.round(G.input.aimY),
      action: '', hp: Math.round(a.hp), level: a.level,
    }, { reliable: false });
  }

  function applyWorld(data) {
    if (!data || !G.player) return;
    hostBattle = data.battle || null;
    applySnap(data, true);
    if (RES.UI) {
      RES.UI.startPlay();
      RES.UI.toast('You are in your friend\'s Reach. The host keeps the hour and the roads.', 'voice');
    }
  }

  function applySnap(data, full) {
    if (!data || !G.player) return;
    G.net.snap = data;
    hostBattle = data.battle || null;
    if (full || (data.zone && data.zone !== G.zoneKey)) {
      const mine = data.players && data.players.find(p => p.id === 'guest');
      const spawn = mine || (data.players && data.players[0]);
      const zx = spawn ? spawn.x : G.player.x, zy = spawn ? spawn.y : G.player.y;
      try { RES.GAME.loadZone(data.zone || G.zoneKey, zx, zy, { snap: true }); } catch (e) { /* keep the old room */ }
    }
    if (typeof data.tod === 'number') { G.world.tod = data.tod; G.world.day = data.day || G.world.day; }
    const hostP = data.players && data.players.find(p => p.id === 'host');
    if (hostP) {
      G.net.hostActor = {
        kind: 'player', name: hostP.name || 'Host', x: hostP.x, y: hostP.y, fx: hostP.fx, fy: hostP.fy,
        speed: 0, phase: E.time * 5, look: hostP.look || G.player.look, weapon: hostP.weapon || 'sword',
        weaponOff: null, seed: 2, state: { action: hostP.action || '', actionT: 0 }, height: 96, radius: 13, dead: false,
      };
    }
    const mine = data.players && data.players.find(p => p.id === 'guest');
    if (mine && !full) {
      // gentle reconciliation; the local player keeps responsiveness
      G.player.x += (mine.x - G.player.x) * .22;
      G.player.y += (mine.y - G.player.y) * .22;
      if (typeof mine.hp === 'number') G.player.hp = Math.min(G.player.maxHp, mine.hp);
    }
    if (data.enemies) {
      G.enemies = data.enemies.map((e, i) => {
        const d = C.ENEMIES[e.type] || C.ENEMIES.hound;
        return {
          kind: 'enemy', type: e.type, x: e.x, y: e.y, fx: e.fx, fy: e.fy, speed: 0, phase: e.phase || 0,
          seed: e.id == null ? i : e.id, scale: e.scale || 1, state: 'idle', dead: false, fade: 0,
          hp: e.hp, maxHp: e.maxHp, boss: !!e.boss, radius: d.radius, height: d.height, home: [e.x, e.y],
        };
      });
    }
    if (data.companion) {
      G.net.hostCompanion = {
        kind: 'companion', id: data.companion.id, name: data.companion.name, x: data.companion.x, y: data.companion.y,
        fx: -1, fy: 0, speed: 0, phase: E.time * 4, look: (C.NPCS[data.companion.id] || {}).look || G.player.look,
        weapon: data.companion.id === 'kaelen' ? 'longsword' : 'knife', seed: 4, state: {}, height: 96, radius: 12,
      };
    } else G.net.hostCompanion = null;
    if (RES.GAME.applyHostBattle) RES.GAME.applyHostBattle(data.battle || null);
    if (RES.UI) RES.UI.refreshHUD();
  }

  function leave(reason) {
    if (net && net.role && net.role()) net.leave(reason || 'left');
    G.net.role = null; G.net.connected = false; G.net.code = null; G.net.status = 'idle'; G.net.guestActor = null; G.net.hostActor = null; G.net.hostCompanion = null;
    code = null; guestProfile = null; peerName = '';
    if (RES.UI) RES.UI.toast('You are travelling alone again.', 'voice');
  }

  function guestName() { return guestProfile ? guestProfile.name : 'Traveller'; }
  function guestLook() { return guestProfile ? guestProfile.look : null; }
  function guestWeapon() { return guestProfile ? guestProfile.weapon : null; }
  function guestCalling() { return guestProfile ? guestProfile.calling : null; }
  function guestSongs() { return guestProfile ? guestProfile.songs : []; }
  function guestLevel() { return guestProfile ? guestProfile.level : 1; }
  function guestVitals() { return guestProfile ? { hp: guestProfile.hp, maxHp: guestProfile.maxHp, voice: guestProfile.voice, maxVoice: guestProfile.maxVoice } : { hp: 100, maxHp: 100, voice: 40, maxVoice: 40 }; }
  function sendCmd(p) {
    if (!net || role() !== 'guest' || !connected()) return;
    net.send('res.cmd', p, { reliable: true });
  }

  return {
    host, join, leave, guestTick, hostSnapshot, sendWelcome, sendEvent, sendCmd,
    hostEvent: sendEvent, role, connected, guestName, guestLook, guestWeapon, guestCalling, guestSongs, guestLevel, guestVitals,
    code: () => code, status: () => status, peer: () => peerName, hostBattle: () => hostBattle,
    get lastError() { return lastErr; },
  };
})();
