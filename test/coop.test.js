// Automated browser test for Resonance co-op:
//   * host and guest join a real PeerJS/WebRTC session through the actual Together lobby and a local signalling stub
//   * the guest sees the host's battle banner, with no battle UI of its own
//   * a guest joining after the host is already mid-battle gets the banner, can move, and reconnects
//   * a forced data-channel drop reconnects automatically and restores the banner
//
// Run from this repository's root (the test starts its own static server on a free port):
//   xvfb-run -a -s "-screen 0 1280x800x24" npm test
//   DISPLAY=:99 node test/coop.test.js
//   PREVIEW_URL=http://127.0.0.1:8080 xvfb-run -a npm test
//   PLAYWRIGHT_MODULE=/path/to/playwright xvfb-run -a npm test
//
// The join-code field is filled with real keyboard input, so the test needs a headed browser.
//
// The test starts only its own local PeerJS signalling stub on a free loopback port; it never
// touches the public broker, public STUN/TURN, or any other host. It is intentionally focused:
// the full NET19 suite in the classic game is not duplicated here.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
let fails = 0;

function ok(condition, label) {
  console.log((condition ? 'PASS ' : 'FAIL ') + label);
  if (!condition) fails++;
}
function until(page, fn, arg, timeout) {
  return page.waitForFunction(fn, arg, { timeout: timeout || 15000 });
}
async function untilStable(page, fn, timeout, stableMs) {
  const deadline = Date.now() + (timeout || 15000);
  const needed = stableMs || 500;
  let stableSince = 0;
  while (Date.now() < deadline) {
    if (await page.evaluate(fn)) {
      if (!stableSince) stableSince = Date.now();
      if (Date.now() - stableSince >= needed) return;
    } else {
      stableSince = 0;
    }
    await page.waitForTimeout(50);
  }
  throw new Error('timed out waiting for a stable browser condition');
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name) });
}

// ------------------------------------------------------------------ static server
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};
function startStaticServer() {
  const server = http.createServer((req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch (e) { res.writeHead(400); res.end('bad path'); return; }
    if (pathname === '/' || pathname === '') pathname = '/index.html';
    const file = path.join(ROOT, pathname.replace(/^\/+/, ''));
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: 'http://127.0.0.1:' + server.address().port,
        stop: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

// ------------------------------------------------------------------ local PeerJS signalling stub
// The small part of the PeerJS server protocol the client uses when it supplies its own id:
// one WebSocket at /peerjs?key=&id=&token=, OPEN / ID-TAKEN, and forwarding
// OFFER / ANSWER / CANDIDATE / LEAVE to the destination id with src set. This mirrors the
// stub used by the classic game's NET19 test, kept here so this repository has no dependency
// on a running public broker.
function wsSend(sock, str) {
  const payload = Buffer.from(str);
  let header;
  if (payload.length < 126) header = Buffer.from([0x81, payload.length]);
  else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  try { sock.write(Buffer.concat([header, payload])); } catch (e) { /* closed */ }
}
function wsRead(client) {
  const buffer = client.buf;
  if (buffer.length < 2) return null;
  const opcode = buffer[0] & 0x0f;
  let length = buffer[1] & 0x7f;
  let offset = 2;
  if (length === 126) {
    if (buffer.length < 4) return null;
    length = buffer.readUInt16BE(2); offset = 4;
  } else if (length === 127) {
    if (buffer.length < 10) return null;
    length = Number(buffer.readBigUInt64BE(2)); offset = 10;
  }
  const masked = buffer[1] & 0x80;
  const mask = masked ? buffer.slice(offset, offset + 4) : null;
  if (masked) offset += 4;
  if (buffer.length < offset + length) return null;
  const data = Buffer.from(buffer.slice(offset, offset + length));
  if (mask) for (let i = 0; i < length; i++) data[i] ^= mask[i & 3];
  client.buf = buffer.slice(offset + length);
  return { opcode, data };
}
function startBroker() {
  const peers = new Map();
  const sockets = new Set();
  const log = { conns: 0, ids: [] };
  const server = http.createServer((req, res) => {
    res.writeHead(404, { 'access-control-allow-origin': '*' });
    res.end();
  });
  server.on('upgrade', (req, sock) => {
    sockets.add(sock);
    sock.on('close', () => sockets.delete(sock));
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/peerjs' || url.searchParams.get('key') !== 'peerjs') {
      sock.destroy(); return;
    }
    const accept = crypto.createHash('sha1')
      .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    const id = url.searchParams.get('id');
    log.conns++; log.ids.push(id);
    const client = { sock, id, buf: Buffer.alloc(0), send: (obj) => wsSend(sock, JSON.stringify(obj)) };
    if (!id || peers.has(id)) {
      client.send({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } });
      setTimeout(() => sock.destroy(), 50);
      return;
    }
    peers.set(id, client);
    client.send({ type: 'OPEN' });
    sock.on('data', (chunk) => {
      client.buf = Buffer.concat([client.buf, chunk]);
      let message;
      while ((message = wsRead(client))) {
        if (message.opcode === 8) { sock.destroy(); return; }
        if (message.opcode !== 1) continue;
        let frame;
        try { frame = JSON.parse(message.data.toString()); } catch (e) { continue; }
        if (frame.type === 'HEARTBEAT') continue;
        const destination = peers.get(frame.dst);
        if (destination) destination.send({ type: frame.type, src: id, dst: frame.dst, payload: frame.payload });
        else if (frame.type === 'OFFER') client.send({ type: 'EXPIRE', src: frame.dst, dst: id });
      }
    });
    const remove = () => { if (peers.get(id) === client) peers.delete(id); };
    sock.on('close', remove);
    sock.on('error', remove);
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({
        port: server.address().port,
        log,
        stop: () => new Promise((done) => {
          for (const socket of sockets) socket.destroy();
          server.close(done);
        }),
      });
    });
  });
}

// ------------------------------------------------------------------ page setup
async function makeContext(browser, base, brokerPort, external) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const allowed = new URL(base).origin;
  const broker = 'http://127.0.0.1:' + brokerPort;
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(allowed + '/') || url === allowed || url.startsWith(broker) ||
        /^(data|blob):/.test(url)) route.continue();
    else { external.push(url); route.abort(); }
  });
  // RES.NET calls NET19.create() to make its private instance. Wrapping create here gives
  // the test a handle to the real data-channel link without adding a production test hook.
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
  return context;
}
async function openPage(context, base, errors) {
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (/Failed to load resource|ERR_FAILED|net::/.test(message.text())) return;
    errors.push('console: ' + message.text());
  });
  await page.goto(base + '/?nosw=1');
  await page.waitForFunction(() =>
    typeof RES !== 'undefined' && RES.GAME && RES.GAME.G &&
    RES.GAME.G.mode === 'title' && !!document.getElementById('btn-new'));
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
  return page;
}
async function createPlayer(page, name) {
  // Stage a playable chronicle without walking the creation screen; the test is about the
  // Together lobby and co-op session, not character creation.
  await page.evaluate((heroName) => {
    RES.GAME.newGame(heroName, 'blade', {}, '#2f5a4a');
    RES.UI.startPlay();
  }, name);
  await until(page, () => RES.GAME.G.mode === 'play', null, 10000);
}

async function openTogetherLobby(page, name) {
  await createPlayer(page, name);
  await page.evaluate(() => RES.UI.bootTitle());
  await until(page, () => RES.GAME.G.mode === 'title' && !!RES.GAME.G.player, null, 5000);
  await page.locator('#btn-coop').click();
  await page.locator('#coop').waitFor({ state: 'visible' });
  await until(page, () => RES.GAME.G.mode === 'coop', null, 5000);
}

async function hostFromLobby(page) {
  await page.locator('#coop-host').click();
  await page.locator('#host-code-box').waitFor({ state: 'visible', timeout: 15000 });
  await until(page, () => RES.NET.role() === 'host' && !!RES.NET.code(), null, 15000);
  return {
    code: await page.evaluate(() => RES.NET.code()),
    shown: await page.locator('#host-code').textContent(),
  };
}

async function joinFromLobby(page, shown) {
  await page.bringToFront();
  const input = page.locator('#join-code');
  await input.click();
  await input.pressSequentially(shown);
  if (await input.inputValue() !== shown) throw new Error('The join code was not typed into the lobby');
  await page.locator('#coop-join').click();
}

async function checkLobbyLayout(page, label, width) {
  // Let the resize settle; the assertions below are the layout check itself.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const layout = await page.evaluate(() => {
    // Scope to the title-screen lobby: the in-game Together tab renders its own
    // copy of these classes and sits earlier in the document.
    const grid = document.querySelector('#coop .coop-grid');
    const wrap = document.querySelector('#coop .coop-wrap').getBoundingClientRect();
    const cards = [...document.querySelectorAll('#coop .coop-card')].map((el) => {
      const box = el.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
    });
    return {
      display: getComputedStyle(grid).display,
      wrap: { left: wrap.left, width: wrap.width },
      cards,
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  ok(layout.display === 'flex', label + ': the lobby cards use flex layout');
  ok(layout.cards.length === 2, label + ': both lobby cards are rendered');
  ok(Math.abs(layout.wrap.left - (layout.viewport - layout.wrap.width) / 2) < 2,
    label + ': the lobby shell is centered');
  if (width > 900) {
    ok(Math.abs(layout.cards[0].top - layout.cards[1].top) < 2 &&
      layout.cards[0].right <= layout.cards[1].left + 1,
    label + ': the two lobby cards sit side by side');
  } else {
    ok(layout.cards[1].top >= layout.cards[0].bottom - 1,
      label + ': the lobby cards stack in one column');
  }
  ok(layout.cards[0].left >= 0 && layout.cards[1].right <= layout.viewport + 1,
    label + ': the lobby cards stay inside the viewport');
  ok(layout.scrollWidth <= layout.viewport + 1,
    label + ': the lobby does not overflow horizontally');
}

async function openInGameTogether(page) {
  await page.bringToFront();
  await page.keyboard.press('Escape');
  await page.locator('#menu').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('#menu-rail [data-tab="coop"]').click();
  await page.locator('#menu-main .coop-grid').waitFor({ state: 'visible', timeout: 5000 });
  await until(page, () => RES.GAME.G.mode === 'menu', null, 5000);
}

async function checkMenuLobbyLayout(page, label, width) {
  // The in-game tab has no .coop-wrap; only the cards and the menu pane it lives in.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const layout = await page.evaluate(() => {
    const main = document.querySelector('#menu-main');
    const pane = main.getBoundingClientRect();
    const grid = main.querySelector('.coop-grid');
    const cards = [...main.querySelectorAll('.coop-card')].map((el) => {
      const box = el.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
    });
    return {
      display: getComputedStyle(grid).display,
      pane: { left: pane.left, right: pane.right, scrollWidth: main.scrollWidth, clientWidth: main.clientWidth },
      cards,
      viewport: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  ok(layout.display === 'flex', label + ': the in-game cards use flex layout');
  ok(layout.cards.length === 2, label + ': both in-game cards are rendered');
  if (width > 900) {
    ok(Math.abs(layout.cards[0].top - layout.cards[1].top) < 2 &&
      layout.cards[0].right <= layout.cards[1].left + 1,
    label + ': the two in-game cards sit side by side');
  } else {
    ok(layout.cards[1].top >= layout.cards[0].bottom - 1,
      label + ': the in-game cards stack in one column');
  }
  ok(layout.cards[0].left >= layout.pane.left - 1 && layout.cards[1].right <= layout.pane.right + 1,
    label + ': the in-game cards stay inside the menu pane');
  ok(layout.pane.scrollWidth <= layout.pane.clientWidth + 1,
    label + ': the menu pane does not scroll sideways');
  ok(layout.scrollWidth <= layout.viewport + 1,
    label + ': the in-game lobby does not overflow horizontally');
}

async function checkMenuRail(page, label) {
  const rail = await page.evaluate(() => {
    const el = document.querySelector('#menu-rail');
    const close = document.querySelector('#menu-close').getBoundingClientRect();
    const tabs = [...el.querySelectorAll('[data-tab]')].map((button) => {
      const box = button.getBoundingClientRect();
      return {
        name: (button.textContent || '').trim(),
        width: box.width,
        overlapsClose: !(box.right <= close.left + 0.5 || box.left >= close.right - 0.5 ||
          box.bottom <= close.top + 0.5 || box.top >= close.bottom - 0.5),
      };
    });
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, tabs };
  });
  ok(rail.scrollWidth <= rail.clientWidth + 1,
    label + ': the rail does not scroll sideways');
  ok(rail.tabs.length === 10 && rail.tabs.every((tab) => tab.width > 0),
    label + ': every menu tab is visible (' + rail.tabs.length + ')');
  ok(rail.tabs.every((tab) => !tab.overlapsClose),
    label + ': no menu tab sits under the close button (' +
      (rail.tabs.filter((tab) => tab.overlapsClose).map((tab) => tab.name).join(', ') || 'none') + ')');
}

// ------------------------------------------------------------------ the test
(async () => {
  let staticServer = null;
  let broker = null;
  let browser = null;
  const external = [];
  const errors = [];
  const wsUrls = [];
  try {
    const base = process.env.PREVIEW_URL || (await (staticServer = await startStaticServer()).url);
    broker = await startBroker();
    const config = {
      broker: { host: '127.0.0.1', port: broker.port, path: '/', secure: false, key: 'peerjs' },
      iceServers: [],
      heartbeatMs: 250,
      lostMs: 1200,
      reconnectMs: 400,
      reconnectTimeoutMs: 2500,
      joinTimeoutMs: 15000,
      giveUpMs: 30000,
    };

    if (!process.env.DISPLAY) {
      throw new Error('This test types into the lobby and needs a headed browser; run it under xvfb-run or set DISPLAY to a headed X server.');
    }
    browser = await chromium.launch({ headless: false, args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      // Chromium hides local ICE addresses behind mDNS and can refuse loopback
      // candidates; these two keep the two local contexts able to reach each other.
      '--disable-features=WebRtcHideLocalIpsWithMdns',
      '--allow-loopback-in-peer-connection',
    ] });
    const hostContext = await makeContext(browser, base, broker.port, external);
    const guestContext = await makeContext(browser, base, broker.port, external);
    const host = await openPage(hostContext, base, errors);
    const guest = await openPage(guestContext, base, errors);
    host.on('websocket', (socket) => wsUrls.push(socket.url()));
    guest.on('websocket', (socket) => wsUrls.push(socket.url()));
    for (const page of [host, guest]) {
      await page.evaluate((cfg) => NET19.configure(cfg), config);
    }
    await shot(host, 'coop-host-title.png');

    // --- the in-game Together tab renders its own cards; check it where players open it.
    await createPlayer(host, 'Sleeves');
    await openInGameTogether(host);
    await checkMenuLobbyLayout(host, 'desktop in-game lobby', 1280);
    await shot(host, 'coop-menu-desktop.png');
    await host.setViewportSize({ width: 390, height: 844 });
    await checkMenuLobbyLayout(host, 'mobile in-game lobby', 390);
    await checkMenuRail(host, 'mobile in-game rail');
    await shot(host, 'coop-menu-mobile.png');
    await host.setViewportSize({ width: 1280, height: 800 });
    await host.keyboard.press('Escape');
    await host.locator('#menu').waitFor({ state: 'hidden', timeout: 5000 });

    // --- host and join through the actual Together lobby, over PeerJS/WebRTC.
    await openTogetherLobby(host, 'Sleeves');
    await checkLobbyLayout(host, 'desktop lobby', 1280);
    await shot(host, 'coop-lobby-desktop.png');
    await host.setViewportSize({ width: 390, height: 844 });
    await checkLobbyLayout(host, 'mobile lobby', 390);
    await shot(host, 'coop-lobby-mobile.png');
    await host.setViewportSize({ width: 1280, height: 800 });
    await openTogetherLobby(guest, 'Brother');
    const hosted = await hostFromLobby(host);
    const code = hosted.code;
    const shown = hosted.shown;
    ok(/^[2-9A-HJKMNP-TV-Z]{6}$/.test(code) && shown === code.slice(0, 3) + '-' + code.slice(3),
      'host: the actual Together lobby shows a six-letter room code (' + shown + ')');
    ok(broker.log.ids.includes('octave19-' + code.toLowerCase()),
      'host: registered with the local PeerJS stub only');

    await joinFromLobby(guest, shown);
    await until(guest, () => RES.NET.role() === 'guest' && RES.NET.connected(), null, 20000);
    await until(host, () => RES.NET.role() === 'host' && RES.NET.connected(), null, 20000);
    await until(guest, () => RES.GAME.G.mode === 'play', null, 10000);
    await until(host, () => RES.GAME.G.mode === 'play', null, 10000);

    const joined = await Promise.all([
      host.evaluate(() => [RES.NET.role(), RES.NET.connected(), RES.NET.peer(), RES.NET.code()]),
      guest.evaluate(() => [RES.NET.role(), RES.NET.connected(), RES.NET.peer(), RES.NET.code()]),
    ]);
    ok(joined[0][0] === 'host' && joined[0][1] && joined[1][0] === 'guest' && joined[1][1] &&
      joined[0][3] === joined[1][3] && joined[0][2] === 'Brother' && joined[1][2] === 'Sleeves',
      'host/join: both sides connected over WebRTC, codes match, names crossed (' +
      JSON.stringify(joined) + ')');
    ok(wsUrls.length > 0 && wsUrls.every((url) => url.startsWith('ws://127.0.0.1:' + broker.port + '/')),
      'host/join used only the local signalling stub; no public broker was contacted (' +
      wsUrls.length + ' WebSocket)');

    // --- the guest sees the host's battle banner, but keeps walking its own Reach.
    const battleStarted = await host.evaluate(() => {
      const G = RES.GAME.G, p = G.player;
      return RES.GAME.startBattle([{
        type: 'hound', name: 'Cacophony Hound',
        x: p.x + 100, y: p.y, dead: false, hp: 32, maxHp: 32,
        seed: 19, scale: 1, boss: false,
      }]);
    });
    ok(battleStarted && await host.evaluate(() => !!RES.GAME.battle),
      'host entered a real turn-based battle');
    await until(guest, () => {
      const banner = document.getElementById('coop-battle');
      return !!banner && !banner.classList.contains('hidden') &&
        /^Sleeves is in battle$/.test(document.getElementById('coop-battle-title').textContent || '');
    }, null, 12000);
    const banner = await guest.evaluate(() => ({
      title: document.getElementById('coop-battle-title').textContent,
      sub: document.getElementById('coop-battle-sub').textContent,
      mode: RES.GAME.G.mode,
      hostBattle: RES.NET.hostBattle(),
    }));
    ok(banner.title === 'Sleeves is in battle' && /^Round 1 · /.test(banner.sub) &&
      banner.mode === 'play' && banner.hostBattle && banner.hostBattle.round === 1,
      'guest battle banner: visible, names the host and round, and the guest remains in play (' +
      JSON.stringify(banner) + ')');
    await shot(guest, 'coop-guest-battle-banner.png');

    // --- force the WebRTC data channel down; NET19 must come back on its own and re-sync the banner.
    const guestReconnectsBefore = await guest.evaluate(() => {
      const net = window.__coopNet;
      if (!net || !net._state || !net._state.link) return null;
      const before = net.stats().reconnects;
      net._state.link.close();
      return before;
    });
    ok(guestReconnectsBefore !== null, 'forced a real data-channel drop from the guest');
    await until(guest, (before) => window.__coopNet &&
      window.__coopNet.stats().reconnects > before, guestReconnectsBefore, 15000);
    await untilStable(host, () => RES.NET.connected());
    await untilStable(guest, () => RES.NET.connected());
    const reconnected = await Promise.all([
      host.evaluate(() => [RES.NET.role(), RES.NET.connected(), RES.NET.peer()]),
      guest.evaluate(() => [RES.NET.role(), RES.NET.connected(), window.__coopNet.stats().reconnects]),
    ]);
    ok(reconnected[0][0] === 'host' && reconnected[0][1] && reconnected[1][0] === 'guest' &&
      reconnected[1][1] && reconnected[1][2] > guestReconnectsBefore,
      'auto-reconnect: the same guest returned through the broker without a new join (' +
      JSON.stringify(reconnected) + ')');
    await until(guest, () => {
      const banner = document.getElementById('coop-battle');
      return !!banner && !banner.classList.contains('hidden') &&
        /^Sleeves is in battle$/.test(document.getElementById('coop-battle-title').textContent || '');
    }, null, 12000);
    ok(true, 'after reconnect: the guest battle banner is restored from the host snapshot');
    await shot(guest, 'coop-guest-reconnected-banner.png');

    // --- a fresh guest joins while the host is already mid-battle, not from the lobby.
    // A clean host page keeps the scenario independent of the first guest and its actor.
    // Close the first pair first: four live game canvases at once can starve Chromium.
    await hostContext.close();
    await guestContext.close();
    const lateHostContext = await makeContext(browser, base, broker.port, external);
    const lateGuestContext = await makeContext(browser, base, broker.port, external);
    const lateHost = await openPage(lateHostContext, base, errors);
    const lateGuest = await openPage(lateGuestContext, base, errors);
    lateHost.on('websocket', (socket) => wsUrls.push(socket.url()));
    lateGuest.on('websocket', (socket) => wsUrls.push(socket.url()));
    for (const page of [lateHost, lateGuest]) {
      await page.evaluate((cfg) => NET19.configure(cfg), config);
    }
    await openTogetherLobby(lateHost, 'Sleeves');
    const lateHosted = await hostFromLobby(lateHost);
    const lateCode = lateHosted.code;
    const lateShown = lateHosted.shown;
    await lateHost.evaluate(() => RES.UI.startPlay());
    await until(lateHost, () => RES.GAME.G.mode === 'play', null, 5000);
    await lateHost.evaluate(() => {
      const G = RES.GAME.G, p = G.player;
      return RES.GAME.startBattle([{
        type: 'hound', name: 'Cacophony Hound',
        x: p.x + 100, y: p.y, dead: false, hp: 32, maxHp: 32,
        seed: 23, scale: 1, boss: false,
      }]);
    });
    await until(lateHost, () => RES.GAME.G.mode === 'battle' && !!RES.GAME.G.battle, null, 5000);
    const hostBattleBeforeLateJoin = await lateHost.evaluate(() => ({
      mode: RES.GAME.G.mode,
      round: RES.GAME.G.battle.round,
      phase: RES.GAME.G.battle.phase,
    }));
    ok(hostBattleBeforeLateJoin.mode === 'battle' && hostBattleBeforeLateJoin.round >= 1,
      'mid-battle join: host is already fighting before the late guest exists (' +
      JSON.stringify(hostBattleBeforeLateJoin) + ')');

    await openTogetherLobby(lateGuest, 'Latecomer');
    await joinFromLobby(lateGuest, lateShown);
    await until(lateGuest, () => RES.NET.role() === 'guest' && RES.NET.connected(), null, 20000);
    await until(lateHost, () => RES.NET.connected(), null, 15000);
    await until(lateHost, () => !!(RES.GAME.G.net && RES.GAME.G.net.guestActor), null, 5000);
    const lateJoinState = await Promise.all([
      lateHost.evaluate(() => [RES.NET.role(), RES.NET.connected(), RES.NET.peer(), RES.NET.code(), RES.GAME.G.mode]),
      lateGuest.evaluate(() => [RES.NET.role(), RES.NET.connected(), RES.NET.peer(), RES.NET.code(), RES.GAME.G.mode]),
    ]);
    ok(lateJoinState[0][0] === 'host' && lateJoinState[0][1] && lateJoinState[0][2] === 'Latecomer' &&
      lateJoinState[1][0] === 'guest' && lateJoinState[1][1] && lateJoinState[1][2] === 'Sleeves' &&
      lateJoinState[0][3] === lateCode && lateJoinState[1][3] === lateCode &&
      lateJoinState[0][4] === 'battle' && lateJoinState[1][4] === 'play',
      'mid-battle join: guest connected to the fighting host and both kept their modes (' +
      JSON.stringify(lateJoinState) + ')');

    await until(lateGuest, () => {
      const banner = document.getElementById('coop-battle');
      return !!banner && !banner.classList.contains('hidden') &&
        /^Sleeves is in battle$/.test(document.getElementById('coop-battle-title').textContent || '');
    }, null, 12000);
    const lateBanner = await lateGuest.evaluate(() => ({
      title: document.getElementById('coop-battle-title').textContent,
      sub: document.getElementById('coop-battle-sub').textContent,
      mode: RES.GAME.G.mode,
      hostBattle: RES.NET.hostBattle(),
    }));
    ok(lateBanner.title === 'Sleeves is in battle' && /^Round \d+ · /.test(lateBanner.sub) &&
      lateBanner.mode === 'play' && lateBanner.hostBattle &&
      lateBanner.hostBattle.round === hostBattleBeforeLateJoin.round,
      'mid-battle join banner: visible on the late guest, with the host\'s live round (' +
      JSON.stringify(lateBanner) + ')');
    await shot(lateGuest, 'coop-late-join-banner.png');

    const moveBefore = await Promise.all([
      lateGuest.evaluate(() => { const p = RES.GAME.G.player; return [p.x, p.y]; }),
      lateHost.evaluate(() => { const a = RES.GAME.G.net.guestActor; return a ? [a.x, a.y] : null; }),
    ]);
    await lateGuest.bringToFront();
    await lateGuest.keyboard.down('d');
    await lateGuest.waitForTimeout(700);
    await lateGuest.keyboard.up('d');
    await until(lateGuest, (from) => {
      const p = RES.GAME.G.player;
      return Math.hypot(p.x - from[0], p.y - from[1]) > 2;
    }, moveBefore[0], 5000);
    await until(lateHost, (from) => {
      const a = RES.GAME.G.net.guestActor;
      return !!a && Math.hypot(a.x - from[0], a.y - from[1]) > 2;
    }, moveBefore[1], 5000);
    const moveAfter = await Promise.all([
      lateGuest.evaluate(() => { const p = RES.GAME.G.player; return [p.x, p.y]; }),
      lateHost.evaluate(() => { const a = RES.GAME.G.net.guestActor; return a ? [a.x, a.y] : null; }),
    ]);
    const guestTravel = Math.hypot(moveAfter[0][0] - moveBefore[0][0], moveAfter[0][1] - moveBefore[0][1]);
    const mirrorTravel = Math.hypot(moveAfter[1][0] - moveBefore[1][0], moveAfter[1][1] - moveBefore[1][1]);
    ok(guestTravel > 2 && mirrorTravel > 2,
      'mid-battle movement: the late guest walks its own Reach and the host sees the guest actor move (' +
      guestTravel.toFixed(1) + 'px, ' + mirrorTravel.toFixed(1) + 'px)');

    const lateGuestReconnectsBefore = await lateGuest.evaluate(() => {
      const net = window.__coopNet;
      if (!net || !net._state || !net._state.link) return null;
      const before = net.stats().reconnects;
      net._state.link.close();
      return before;
    });
    ok(lateGuestReconnectsBefore !== null, 'mid-battle reconnect: forced the late guest\'s data channel down');
    await until(lateGuest, (before) => window.__coopNet &&
      window.__coopNet.stats().reconnects > before, lateGuestReconnectsBefore, 15000);
    await untilStable(lateHost, () => RES.NET.connected());
    await untilStable(lateGuest, () => RES.NET.connected());
    const lateReconnected = await Promise.all([
      lateHost.evaluate(() => [RES.NET.role(), RES.NET.connected(), RES.NET.peer(), RES.GAME.G.mode]),
      lateGuest.evaluate(() => [RES.NET.role(), RES.NET.connected(), window.__coopNet.stats().reconnects]),
    ]);
    ok(lateReconnected[0][0] === 'host' && lateReconnected[0][1] && lateReconnected[0][2] === 'Latecomer' &&
      lateReconnected[0][3] === 'battle' && lateReconnected[1][0] === 'guest' &&
      lateReconnected[1][1] && lateReconnected[1][2] > lateGuestReconnectsBefore,
      'mid-battle reconnect: the late guest returned automatically and the host stayed in battle (' +
      JSON.stringify(lateReconnected) + ')');
    await until(lateGuest, () => {
      const banner = document.getElementById('coop-battle');
      return !!banner && !banner.classList.contains('hidden') &&
        /^Sleeves is in battle$/.test(document.getElementById('coop-battle-title').textContent || '');
    }, null, 12000);
    ok(true, 'mid-battle reconnect: the late guest banner was restored from the next host snapshot');
    await shot(lateGuest, 'coop-late-reconnected-banner.png');

    const leaked = external.filter((url) => !/favicon/.test(url));
    ok(!leaked.length, 'no external HTTP requests: ' + (leaked.join(', ') || 'none'));
    ok(!errors.length, 'no page errors: ' + (errors.join('; ') || 'none'));
  } catch (error) {
    console.log('FAIL exception: ' + (error && error.stack || error));
    fails++;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (broker) await broker.stop().catch(() => {});
    if (staticServer) await staticServer.stop().catch(() => {});
  }
  console.log(fails ? 'FAILED ' + fails : 'OK coop');
  process.exitCode = fails ? 1 : 0;
})();
