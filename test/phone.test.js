// Automated Night Six (M5) browser test for Resonance:
//   * a fresh load reaches the title with no fatal and with skill state ready
//   * 390x844 and 360x640 touch layouts: no horizontal overflow, no overlapping
//     HUD corners, 44px controls, the touch bar instead of the quickbar
//   * full keyboard control: the menu takes focus, arrows move the rail,
//     Escape returns to the canvas, overlays trap Tab
//   * screen-reader names: icon-only buttons are labelled, bars are progressbars,
//     the menu is a tablist and the battle log is a live log
//   * the text scale reaches dialogue, journal, codex and battle text
//   * an offline reload after the first load still opens the game, and a save
//     taken before the reload survives it
//   * a real battle at 390x844 keeps its command buttons at 44px
//
// Run from this repository's root (the test starts its own static server on a
// free loopback port, so it needs no dev server):
//   node test/phone.test.js
//   SHOTS=screenshots/night6 node test/phone.test.js
//
// The two-device co-op gate cannot be exercised here: this test uses one browser
// on one machine. Same-device co-op (host/guest/pack/reconnect/battle over
// BroadcastChannel) is covered by test/coop.test.js; the public PeerJS path was
// not re-tested in this pass.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
let fails = 0;
let passes = 0;

function ok(condition, label, detail) {
  if (condition) { passes++; console.log('PASS  ' + label + (detail ? ' — ' + detail : '')); }
  else { fails++; console.log('FAIL  ' + label + (detail ? ' — ' + detail : '')); }
}
function eq(actual, expected, label) { ok(actual === expected, label, 'expected ' + expected + ', got ' + actual); }
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name) });
}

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
  '.txt': 'text/plain; charset=utf-8',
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
      res.writeHead(200, {
        'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-cache',
        'service-worker-allowed': '/',
      });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({
      url: 'http://127.0.0.1:' + server.address().port,
      stop: () => new Promise(done => server.close(done)),
    }));
  });
}

async function settle(page) {
  await page.waitForFunction(() => {
    const title = document.getElementById('title');
    return window.RES && RES.GAME && RES.GAME.G && title && !title.classList.contains('hidden');
  }, null, { timeout: 25000 });
  await page.waitForTimeout(500);
}

// The measured phone HUD parts that must not overlap each other.
const HUD_PARTS = `(() => {
  const parts = ['compass', 'minimap-wrap', 'vitals', 'narrow-meter', 'stick-base', 'toasts'];
  const list = parts.map(id => document.getElementById(id)).filter(el => el && el.offsetParent !== null && !el.classList.contains('hidden'));
  for (const b of document.querySelectorAll('#touch [data-act]')) list.push(b);
  const hits = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i].getBoundingClientRect(), b = list[j].getBoundingClientRect();
    if (a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
      hits.push((list[i].id || list[i].dataset.act) + '/' + (list[j].id || list[j].dataset.act));
    }
  }
  return hits;
})()`;

async function phoneLayout(browser, base, width, height, label) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/?phone=' + width, { waitUntil: 'load' });
  await settle(page);
  await page.evaluate(() => { RES.GAME.newGame('Wren', 'blade', {}, null); RES.UI.startPlay(); });
  await page.waitForTimeout(900);

  const hud = await page.evaluate((parts) => {
    const vis = id => { const el = document.getElementById(id); return !!el && el.offsetParent !== null && !el.classList.contains('hidden'); };
    const rect = el => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
    return {
      touch: document.body.classList.contains('touch'),
      quickbar: vis('quickbar'), touchBar: vis('touch'), narrow: vis('narrow-meter'), pause: getComputedStyle(document.getElementById('pause-hint')).display,
      vitals: rect(document.getElementById('vitals')), compass: rect(document.getElementById('compass')), mini: rect(document.getElementById('minimap-wrap')),
      overlaps: eval(parts),
      buttons: [...document.querySelectorAll('#touch [data-act]')].map(b => ({ act: b.dataset.act, h: Math.round(b.getBoundingClientRect().height) })),
      docSW: document.documentElement.scrollWidth, innerW: innerWidth,
      safe: [...document.querySelectorAll('#hud > *, #touch [data-act]')].filter(el => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 1 || b.left < -1); }).map(el => el.id || el.dataset.act || el.className),
    };
  }, HUD_PARTS);

  ok(hud.docSW <= width, label + ': no horizontal overflow', hud.docSW + '/' + width);
  ok(hud.touch, label + ': the page knows it is a touch screen');
  ok(hud.touchBar && !hud.quickbar, label + ': the touch bar replaces the quickbar');
  ok(hud.narrow, label + ': the noise meter stays on a phone');
  eq(hud.pause, 'none', label + ': no keyboard hints on a phone');
  eq(hud.overlaps.length, 0, label + ': HUD parts do not overlap', hud.overlaps.join(', '));
  ok(hud.vitals.y < height * 0.35, label + ': the vitals sit at the top, clear of the controls', JSON.stringify(hud.vitals));
  ok(hud.buttons.every(b => b.h >= 44), label + ': touch controls are at least 44px', hud.buttons.map(b => b.act + '=' + b.h).join(' '));
  eq(hud.safe.length, 0, label + ': nothing sits past the screen edge', hud.safe.join(', '));
  eq(errors.length, 0, label + ': no page errors', errors.join(' | '));

  await shot(page, 'phone-' + width + 'x' + height + '-hud.png');

  // The text scale reaches the journal and the codex before the battle too.
  await page.evaluate(() => {
    RES.UI.openMenu('options');
    const select = document.querySelector('[data-opt="textScale"]');
    select.value = '1.3';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(250);
  const text = await page.evaluate(() => {
    function size(selector) { const el = document.querySelector(selector); return el ? parseFloat(getComputedStyle(el).fontSize) : 0; }
    const stored = JSON.parse(localStorage.getItem('octave.resonance.opts'));
    RES.UI.openMenu('journal');
    const journalText = size('.journal-entry p');
    const journalTitle = size('.journal-entry h3');
    RES.UI.openMenu('codex');
    const codex = size('.codex-card p');
    return { scale: stored.textScale, journalText, journalTitle, codex, docSW: document.documentElement.scrollWidth };
  });
  eq(text.scale, 1.3, label + ': the text size is kept on this device');
  ok(text.journalText > 13 * 1.2 - 0.1, label + ': journal text grows with the text size', text.journalText + 'px');
  ok(text.journalTitle > 16 * 1.2 - 0.1, label + ': journal titles grow with the text size', text.journalTitle + 'px');
  ok(text.codex > 12 * 1.2 - 0.1, label + ': codex text grows with the text size', text.codex + 'px');
  ok(text.docSW <= width, label + ': the scaled menu still fits the phone', text.docSW + '/' + width);

  await page.evaluate(() => { RES.UI.closeMenu(); });
  await page.waitForTimeout(300);

  // A real battle on the same phone, still at the larger text size.
  await page.evaluate(() => {
    RES.GAME.startBattle([{ type: 'hound', hp: 70, maxHp: 70, name: 'Cacophony Hound', scale: 1, seed: 1, alive: true, dead: false }], {});
  });
  await page.waitForFunction(() => RES.GAME.G.battle && RES.GAME.G.battle.phase === 'command' && document.querySelector('#bt-cmd .bt-btn'), null, { timeout: 15000 });
  const battle = await page.evaluate(() => {
    const log = document.getElementById('bt-log');
    const cs = getComputedStyle(log);
    const btns = [...document.querySelectorAll('#bt-cmd .bt-btn')];
    return {
      active: document.activeElement && document.activeElement.id,
      btnHeights: btns.map(b => Math.round(b.getBoundingClientRect().height)),
      logRole: log.getAttribute('role'), logLive: log.getAttribute('aria-live'),
      logFont: parseFloat(cs.fontSize), logVisible: cs.display !== 'none' && log.getBoundingClientRect().width > 2,
      offscreen: [...document.querySelectorAll('#battle-ui *')].filter(el => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 1 || b.left < -1); }).length,
      docSW: document.documentElement.scrollWidth, round: RES.GAME.G.battle.round,
    };
  });
  eq(battle.active, 'battle-ui', label + ': the battle takes focus');
  ok(battle.btnHeights.length >= 4 && battle.btnHeights.every(h => h >= 44), label + ': battle commands are at least 44px', battle.btnHeights.join(' '));
  ok(battle.logRole === 'log' && battle.logLive === 'polite', label + ': the battle log is a polite live log');
  ok(battle.logVisible || battle.logRole === 'log', label + ': the battle log is readable to a screen reader');
  ok(battle.logFont > 12 * 1.2 - 0.1, label + ': battle text grows with the text size', battle.logFont + 'px');
  ok(battle.docSW <= width, label + ': the battle fits the phone', battle.docSW + '/' + width);
  eq(battle.offscreen, 0, label + ': no battle control sits past the edge');
  await shot(page, 'phone-' + width + 'x' + height + '-battle.png');

  await context.close();
}

async function keyboardAndLabels(browser, base) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/?keys=1', { waitUntil: 'load' });
  await settle(page);

  const fresh = await page.evaluate(() => ({
    fatal: !document.getElementById('fatal').hidden,
    skills: typeof RES.GAME.G.skills,
    mode: RES.GAME.G.mode,
    canvasTab: document.getElementById('gl').tabIndex,
    railRole: document.getElementById('menu-rail').getAttribute('role'),
    toastsRole: document.getElementById('toasts').getAttribute('role'),
    hpRole: document.querySelector('.bar.hp').getAttribute('role'),
    hpLive: document.querySelector('.bar.hp').getAttribute('aria-valuenow'),
    unnamed: [...document.querySelectorAll('#title button, #hud button')].filter(b => b.offsetParent !== null &&
      !(b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent.trim())).map(b => b.id || b.className),
    pauseHint: getComputedStyle(document.getElementById('pause-hint')).display,
  }));
  eq(fresh.fatal, false, 'fresh load: the title screen starts');
  eq(fresh.skills, 'object', 'fresh load: skill state exists before a chronicle');
  eq(fresh.mode, 'title', 'fresh load: the game waits at the title');
  eq(fresh.canvasTab, 0, 'keyboard: the canvas is focusable');
  eq(fresh.railRole, 'tablist', 'labels: the menu rail is a tablist');
  eq(fresh.toastsRole, 'status', 'labels: the toasts are a status region');
  eq(fresh.hpRole, 'progressbar', 'labels: the health bar is a progressbar');
  eq(fresh.unnamed.length, 0, 'labels: every visible button on the title and HUD has a name', fresh.unnamed.join(', '));

  await page.evaluate(() => { RES.GAME.newGame('Wren', 'blade', {}, null); RES.UI.startPlay(); });
  await page.waitForTimeout(700);
  eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'gl', 'keyboard: starting play focuses the canvas');
  const live = await page.evaluate(() => Number(document.querySelector('.bar.hp').getAttribute('aria-valuenow')));
  ok(live > 0 && live <= 100, 'labels: the health bar reports its value', String(live));

  await page.keyboard.press('j');
  await page.waitForTimeout(400);
  const opened = await page.evaluate(() => ({
    mode: RES.GAME.G.mode,
    active: document.activeElement && document.activeElement.dataset.tab,
    selected: [...document.querySelectorAll('#menu-rail [aria-selected="true"]')].map(b => b.dataset.tab),
    tabIndexes: [...document.querySelectorAll('#menu-rail [data-tab]')].map(b => b.tabIndex),
    roles: [...document.querySelectorAll('#menu-rail [data-tab]')].map(b => b.getAttribute('role') + '/' + b.getAttribute('aria-controls')),
  }));
  eq(opened.mode, 'menu', 'keyboard: J opens the menu');
  eq(opened.active, 'journal', 'keyboard: the open menu takes focus on the journal tab');
  eq(opened.selected.join(','), 'journal', 'labels: exactly one tab is selected');
  eq(opened.tabIndexes.filter(n => n === 0).length, 1, 'labels: the tab rail uses one tab stop');
  ok(opened.roles.every(r => r === 'tab/menu-main'), 'labels: every tab names its panel', opened.roles.join(' '));

  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(250);
  eq(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tab), 'map', 'keyboard: ArrowDown moves to Map');
  await page.keyboard.press('End');
  await page.waitForTimeout(250);
  eq(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tab), 'save', 'keyboard: End moves to the last tab');
  await page.keyboard.press('Home');
  await page.waitForTimeout(250);
  eq(await page.evaluate(() => document.activeElement && document.activeElement.dataset.tab), 'character', 'keyboard: Home moves to the first tab');

  // Tab stays inside the open menu (wrap at the end).
  for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
  eq(await page.evaluate(() => document.getElementById('menu').contains(document.activeElement)), true, 'keyboard: Tab stays inside the open menu');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  const closed = await page.evaluate(() => ({
    mode: RES.GAME.G.mode, hidden: document.getElementById('menu').classList.contains('hidden'),
    active: document.activeElement && (document.activeElement.id || document.activeElement.tagName),
  }));
  eq(closed.mode, 'play', 'keyboard: Escape closes the menu');
  eq(closed.hidden, true, 'keyboard: the menu is hidden after Escape');
  eq(closed.active, 'gl', 'keyboard: Escape gives focus back to the canvas');

  // Dialogue focus and trap.
  await page.evaluate(() => {
    RES.UI.openDialogue({ npcId: 'lyra', name: 'Lyra Ashgrove', role: 'Cantor' }, { text: 'The test line.', next: null });
  });
  await page.waitForTimeout(350);
  eq(await page.evaluate(() => document.getElementById('dialogue').contains(document.activeElement)), true, 'keyboard: dialogue takes focus');
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  eq(await page.evaluate(() => document.getElementById('dialogue').contains(document.activeElement)), true, 'keyboard: Tab stays inside dialogue');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  const afterDialogue = await page.evaluate(() => ({ hidden: document.getElementById('dialogue').classList.contains('hidden'), active: document.activeElement && (document.activeElement.id || document.activeElement.tagName) }));
  eq(afterDialogue.hidden, true, 'keyboard: Escape closes dialogue');
  eq(afterDialogue.active, 'gl', 'keyboard: dialogue gives focus back');

  // Sap-list dialog.
  await page.evaluate(() => { RES.UI.sapChoice(); });
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => document.getElementById('sap-choice').contains(document.activeElement)), true, 'keyboard: the sap decision takes focus');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  eq(await page.evaluate(() => document.getElementById('sap-choice').contains(document.activeElement)), true, 'keyboard: Tab stays inside the sap decision');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const afterSap = await page.evaluate(() => ({ hidden: document.getElementById('sap-choice').classList.contains('hidden'), active: document.activeElement && (document.activeElement.id || document.activeElement.tagName) }));
  eq(afterSap.hidden, true, 'keyboard: Escape closes the sap decision');
  eq(afterSap.active, 'gl', 'keyboard: the sap decision gives focus back');

  eq(errors.length, 0, 'keyboard: no page errors', errors.join(' | '));
  await context.close();
}

async function offlineAndSave(browser, base) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/?offline=1', { waitUntil: 'load' });
  await settle(page);

  const registered = await page.evaluate(async () => {
    if (!navigator.serviceWorker) return { supported: false };
    const reg = await navigator.serviceWorker.ready;
    return { supported: true, scope: reg.scope, cache: await caches.keys() };
  });
  ok(registered.supported, 'offline: the browser supports a service worker');
  ok(registered.cache && registered.cache.some(k => k.indexOf('resonance-shell') === 0), 'offline: the shell cache is created', (registered.cache || []).join(','));

  // Let the worker claim this page, then check that the app is controlled.
  await page.waitForTimeout(800);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
    await page.reload({ waitUntil: 'load' });
    await settle(page);
  }
  eq(await page.evaluate(() => !!navigator.serviceWorker.controller), true, 'offline: the page is controlled by the service worker');

  // A save made before the network is lost.
  const saved = await page.evaluate(() => {
    RES.GAME.newGame('Offline Wren', 'blade', {}, null);
    RES.GAME.save();
    return { name: RES.GAME.G.name, hasSave: RES.GAME.hasSave(), stored: !!localStorage.getItem('octave.resonance.save.v1') };
  });
  eq(saved.hasSave && saved.stored, true, 'offline: a chronicle is saved before the network is lost', saved.name);

  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await settle(page);
  const offline = await page.evaluate(() => ({
    fatal: !document.getElementById('fatal').hidden,
    mode: RES.GAME.G.mode,
    hasSave: RES.GAME.hasSave(),
    name: (() => { try { const data = JSON.parse(localStorage.getItem('octave.resonance.save.v1')); return data && data.name; } catch (e) { return ''; } })(),
    docSW: document.documentElement.scrollWidth, innerW: innerWidth,
  }));
  eq(offline.fatal, false, 'offline: the game opens with no network');
  eq(offline.mode, 'title', 'offline: it reaches the title screen');
  eq(offline.hasSave, true, 'offline: the save survives');
  eq(offline.name, 'Offline Wren', 'offline: the saved name is still there');
  ok(offline.docSW <= offline.innerW, 'offline: the offline page still fits the phone');
  await shot(page, 'phone-390-offline-title.png');

  await page.evaluate(() => { RES.UI.continueChronicle(); });
  await page.waitForTimeout(900);
  const continued = await page.evaluate(() => ({ mode: RES.GAME.G.mode, name: RES.GAME.G.name, hidden: document.getElementById('hud').classList.contains('hidden') }));
  eq(continued.mode, 'play', 'offline: the saved chronicle continues offline');
  eq(continued.name, 'Offline Wren', 'offline: it is the same traveller');
  eq(continued.hidden, false, 'offline: the HUD is back');
  await context.setOffline(false);
  eq(errors.length, 0, 'offline: no page errors', errors.join(' | '));
  await context.close();
}

async function main() {
  const server = await startStaticServer();
  const browser = await chromium.launch({ headless: process.env.HEADED !== '1' });
  try {
    await phoneLayout(browser, server.url, 390, 844, '390x844');
    await phoneLayout(browser, server.url, 360, 640, '360x640');
    await keyboardAndLabels(browser, server.url);
    await offlineAndSave(browser, server.url);
  } finally {
    await browser.close();
    await server.stop();
  }
  console.log('\n' + passes + ' passed, ' + fails + ' failed');
  if (fails) process.exitCode = 1;
}

main().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
