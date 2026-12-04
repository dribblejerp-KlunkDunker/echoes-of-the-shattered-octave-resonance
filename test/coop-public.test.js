// Public PeerJS co-op gate:
//   * two independent mobile-sized Chromium contexts
//   * host/join through the real public 0.peerjs.com broker (no broker/ICE override)
//   * guest guard, attack, calling ability and song on successive guest turns
//   * forced mid-battle data-channel drop and automatic reconnect
//
// Run from the repository root against the app origin (a public HTTPS host or
// a local preview); the broker stays public either way:
//   PREVIEW_URL=https://your-public-app.example npm run test:public
// For a signed-in preview host, save a Playwright storage state and set
//   PREVIEW_STORAGE_STATE=/path/to/state.json
// Playwright must be installed; local Chromium also needs its system libraries.
//
// The host log visibility checks are expected to expose a known bug:
// battleAction trims a full log from the end, so the line just added can be lost.
'use strict';

const fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const BASE = (process.env.PREVIEW_URL || '').replace(/\/+$/, '');
const STORAGE = process.env.PREVIEW_STORAGE_STATE
  ? JSON.parse(fs.readFileSync(process.env.PREVIEW_STORAGE_STATE, 'utf8'))
  : undefined;
let fails = 0;

function ok(condition, label) {
  console.log((condition ? 'PASS ' : 'FAIL ') + label);
  if (!condition) fails++;
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (!BASE) {
  console.error('PREVIEW_URL is required (a public HTTPS app origin).');
  process.exit(2);
}

async function makePage(browser, name, calling) {
  const context = await browser.newContext({
    ...(STORAGE ? { storageState: STORAGE } : {}),
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(() => {
    let real;
    Object.defineProperty(window, 'NET19', {
      configurable: true,
      get() { return real; },
      set(value) {
        real = value;
        if (!value || value.__coopCapture) return;
        value.__coopCapture = true;
        const create = value.create;
        value.create = function (...args) {
          const instance = create.apply(this, args);
          window.__coopNet = instance;
          return instance;
        };
      },
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (/Failed to load resource|ERR_FAILED|net::/.test(message.text())) return;
    errors.push('console: ' + message.text());
  });
  await page.goto(BASE + '/?nosw=1', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => typeof RES !== 'undefined' && RES.GAME && RES.GAME.G && !!document.getElementById('btn-new'), null, { timeout: 20000 });
  await page.evaluate(({ name, calling }) => {
    RES.GAME.newGame(name, calling, {}, '#2f5a4a');
    const player = RES.GAME.G.player;
    player.hp = player.maxHp = 500;
    player.voice = player.maxVoice = 80;
    RES.UI.startPlay();
  }, { name, calling });
  return { context, page, errors };
}

async function stateOf(page) {
  return page.evaluate(() => {
    const battle = RES.GAME.G.battle;
    const guest = battle ? battle.all.find((unit) => unit.id === 'p_guest') : null;
    return {
      mode: RES.GAME.G.mode,
      connected: RES.NET.connected(),
      role: RES.NET.role(),
      round: battle ? battle.round : null,
      phase: battle ? battle.phase : null,
      active: battle && battle.active ? battle.active.id : null,
      activeGuest: !!(battle && battle.active && battle.active.isGuest),
      viewOnly: battle ? !!battle.viewOnly : false,
      notice: battle ? battle.notice : null,
      party: battle ? battle.party.map((unit) => ({
        id: unit.id, hp: Math.round(unit.hp), maxHp: unit.maxHp, voice: Math.round(unit.voice),
      })) : [],
      foe: battle && battle.foes[0]
        ? { id: battle.foes[0].id, hp: Math.round(battle.foes[0].hp), alive: !!battle.foes[0].alive }
        : null,
      guest: guest ? {
        ability: guest.ability, abilityName: guest.abilityName,
        songs: (guest.songs || []).slice(), voice: Math.round(guest.voice),
      } : null,
      log: battle ? battle.log.slice() : [],
    };
  });
}

async function waitGuestTurn(host, timeout = 25000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const state = await stateOf(host.page);
    if (state.phase === 'command' && state.activeGuest) return state;
    if (state.phase === 'command' && state.active && !state.activeGuest) {
      await host.page.evaluate(() => {
        const battle = RES.GAME.G.battle;
        if (battle && battle.phase === 'command' && battle.active && !battle.active.isGuest) {
          RES.GAME.battleCommand('guard');
        }
      });
    }
    await sleep(250);
  }
  throw new Error('timed out waiting for the guest turn');
}

async function guestReady(guest) {
  await guest.page.waitForFunction(() => {
    const battle = RES.GAME.G.battle;
    return !!battle && battle.viewOnly && battle.phase === 'command' &&
      battle.active && battle.active.isGuest;
  }, null, { timeout: 20000 });
}

async function act(host, guest, label, command, opts = {}) {
  await waitGuestTurn(host);
  await guestReady(guest);
  if (opts.lowerParty) {
    await host.page.evaluate(() => {
      const battle = RES.GAME.G.battle;
      battle.party.forEach((unit) => { unit.hp = Math.max(1, unit.maxHp - 40); });
    });
  }
  const before = await stateOf(host.page);
  const guestBefore = await stateOf(guest.page);
  await guest.page.evaluate(command);
  let target = null;
  if (opts.target) {
    await sleep(200);
    target = await guest.page.evaluate(() => {
      const battle = RES.GAME.G.battle;
      const foe = battle && battle.foes && battle.foes.find((unit) => unit.alive);
      if (foe) RES.GAME.battleTarget(foe.id);
      return foe ? foe.id : null;
    });
  }
  const deadline = Date.now() + 15000;
  let after = await stateOf(host.page);
  while (Date.now() < deadline) {
    after = await stateOf(host.page);
    const resolved =
      label === 'guard' ? after.log.some((line) => line.includes('PublicGuest sets their guard.')) :
      label === 'attack' ? !!(after.foe && before.foe && after.foe.hp < before.foe.hp) :
      after.party.some((unit) => {
        const old = before.party.find((item) => item.id === unit.id);
        return old && unit.hp > old.hp;
      });
    if (resolved) break;
    await sleep(150);
  }
  await sleep(300);
  after = await stateOf(host.page);
  const guestAfter = await stateOf(guest.page);
  const result = { label, target, before, after, guestBefore, guestAfter };
  console.log('EVIDENCE ' + label + ' ' + JSON.stringify({
    target,
    before: { round: before.round, party: before.party, foe: before.foe, guest: before.guest },
    after: { round: after.round, party: after.party, foe: after.foe, guest: after.guest, log: after.log },
    guestNotice: guestAfter.notice,
  }));
  return result;
}

(async () => {
  let browser = null;
  const ws = [];
  const errors = [];
  const results = {};
  try {
    browser = await chromium.launch({
      headless: process.env.HEADED !== '1',
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        // Keep the broker public, but let two local contexts exchange host ICE
        // candidates instead of failing on mDNS/loopback filtering.
        '--allow-loopback-in-peer-connection',
        '--disable-features=WebRtcHideLocalIpsWithMdns',
      ],
    });
    const host = await makePage(browser, 'PublicHost', 'blade');
    const guest = await makePage(browser, 'PublicGuest', 'cantor');
    errors.push(...host.errors, ...guest.errors);
    host.page.on('websocket', (socket) => ws.push('host:' + socket.url()));
    guest.page.on('websocket', (socket) => ws.push('guest:' + socket.url()));

    const hosted = await host.page.evaluate(() => RES.NET.host());
    const code = hosted && hosted.code;
    ok(!!code, 'host created a public room code');
    console.log('ROOM ' + code);
    // The public broker can return a code before the host peer is registered.
    // Retry the join a few times instead of turning that registration race into
    // a false failure.
    await sleep(1500);
    let joinError = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await guest.page.evaluate((room) => RES.NET.join(room), code);
        joinError = null;
        break;
      } catch (error) {
        joinError = error;
        if (attempt < 2) await sleep(2000);
      }
    }
    if (joinError) throw joinError;
    await host.page.waitForFunction(() => RES.NET.role() === 'host' && RES.NET.connected(), null, { timeout: 25000 });
    await guest.page.waitForFunction(() => RES.NET.role() === 'guest' && RES.NET.connected(), null, { timeout: 25000 });
    ok(true, 'host and guest connected over the public broker');
    ok(ws.length === 2 && ws.every((url) => url.includes('wss://0.peerjs.com/peerjs?key=peerjs')),
      'both pages used only the public PeerJS broker');

    // The host creates p_guest from G.net.guestActor, which the res.hello
    // profile only creates after the guest sends its first intent. Starting
    // immediately after connected() can therefore create a solo battle.
    await host.page.waitForFunction(() => {
      const net = RES.GAME.G.net;
      return !!net && !!net.guestActor && net.guestActor.name === 'PublicGuest';
    }, null, { timeout: 20000 });
    ok(true, 'host had the guest profile before battle');

    await host.page.evaluate(() => {
      const player = RES.GAME.G.player;
      player.hp = player.maxHp = 500;
      if (!RES.GAME.startBattle([{
        type: 'hound', name: 'Cacophony Hound',
        x: player.x + 100, y: player.y, dead: false,
        hp: 500, maxHp: 500, seed: 41, scale: 1, boss: false,
      }])) throw new Error('host battle did not start');
    });
    await guest.page.waitForFunction(() => {
      const battle = RES.GAME.G.battle;
      return RES.GAME.G.mode === 'battle' && battle && battle.viewOnly;
    }, null, { timeout: 15000 });
    ok(true, 'guest received the view-only shared battle');
    ok((await stateOf(guest.page)).viewOnly, 'guest battle is view-only');

    results.guard = await act(host, guest, 'guard', () => RES.GAME.battleCommand('guard'));
    ok(results.guard.after.log.includes('PublicGuest sets their guard.'),
      'guard: host log recorded the guest guard');

    results.attack = await act(host, guest, 'attack', () => RES.GAME.battleCommand('attack'), { target: true });
    ok(!!(results.attack.after.foe && results.attack.before.foe &&
      results.attack.after.foe.hp < results.attack.before.foe.hp),
      'attack: host foe HP fell (' + (results.attack.before.foe && results.attack.before.foe.hp) +
      ' -> ' + (results.attack.after.foe && results.attack.after.foe.hp) + ')');
    ok(results.attack.after.log.includes('PublicGuest strikes Cacophony Hound.'),
      'attack: host log recorded the guest strike');

    results.ability = await act(host, guest, 'ability', () => RES.GAME.battleCommand('ability'), { lowerParty: true });
    ok(results.ability.after.party.some((unit) => {
      const before = results.ability.before.party.find((item) => item.id === unit.id);
      return before && unit.hp > before.hp;
    }), 'ability: host party HP rose after Tending Chorus');
    ok(results.ability.before.guest && results.ability.after.guest &&
      results.ability.after.guest.voice < results.ability.before.guest.voice,
      'ability: guest voice fell (' + (results.ability.before.guest && results.ability.before.guest.voice) +
      ' -> ' + (results.ability.after.guest && results.ability.after.guest.voice) + ')');
    ok(results.ability.after.log.includes('PublicGuest uses Tending Chorus.'),
      'ability: host log recorded the guest ability');

    results.song = await act(host, guest, 'song', () => RES.GAME.battleSong('tending'), { lowerParty: true });
    ok(results.song.after.party.some((unit) => {
      const before = results.song.before.party.find((item) => item.id === unit.id);
      return before && unit.hp > before.hp;
    }), 'song: host party HP rose after Tending Note');
    ok(results.song.before.guest && results.song.after.guest &&
      results.song.after.guest.voice < results.song.before.guest.voice,
      'song: guest voice fell (' + (results.song.before.guest && results.song.before.guest.voice) +
      ' -> ' + (results.song.after.guest && results.song.after.guest.voice) + ')');
    ok(results.song.after.log.includes('PublicGuest sings Tending Note.'),
      'song: host log recorded the guest song');

    const reconnectBefore = await guest.page.evaluate(() => {
      const net = window.__coopNet;
      if (!net || !net._state || !net._state.link) return null;
      const count = net.stats().reconnects;
      net._state.link.close();
      return count;
    });
    ok(reconnectBefore !== null, 'reconnect: forced the guest data channel down');
    await guest.page.waitForFunction((before) =>
      window.__coopNet && window.__coopNet.stats().reconnects > before,
    reconnectBefore, { timeout: 20000 });
    await host.page.waitForFunction(() => RES.NET.connected(), null, { timeout: 15000 });
    await guest.page.waitForFunction(() => RES.NET.connected(), null, { timeout: 15000 });
    await sleep(700);
    const hostAfter = await stateOf(host.page);
    const guestAfter = await stateOf(guest.page);
    ok(hostAfter.connected && guestAfter.connected, 'reconnect: both sides reconnected');
    ok(hostAfter.mode === 'battle' && guestAfter.mode === 'battle' && guestAfter.viewOnly,
      'reconnect: both remained in the same shared battle');
    ok(hostAfter.round === guestAfter.round, 'reconnect: host and guest rounds match (' + hostAfter.round + ')');
    errors.push(...host.errors, ...guest.errors);
    ok(!errors.length, 'no page or console errors: ' + (errors.join('; ') || 'none'));
  } catch (error) {
    console.log('FAIL exception: ' + (error && error.stack || error));
    fails++;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  console.log(fails ? 'FAILED ' + fails : 'OK public co-op');
  process.exitCode = fails ? 1 : 0;
})();
