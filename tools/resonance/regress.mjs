#!/usr/bin/env node
// Repeatable eight-zone route + old-save migration regression harness.
//
// Usage: node tools/resonance/regress.mjs
//
// Runs the real content/world/game code in a Node VM with a small Canvas2D and
// DOM shim. No npm dependencies, browser, dev server or network are needed.
// The route is API-driven and forces boss victories: it proves the spine,
// quest gates and save migration, not combat balance or rendering.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function makeCanvas() {
  let ctx;
  const canvas = {
    width: 1,
    height: 1,
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    getContext() { return ctx; },
    getBoundingClientRect() { return { width: 1280, height: 720, left: 0, top: 0 }; },
    toDataURL() { return ''; },
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    appendChild() {},
    focus() {},
    querySelector() { return null; },
  };
  const gradient = () => ({ addColorStop() {} });
  ctx = new Proxy({ canvas }, {
    get(target, prop) {
      if (prop === 'canvas') return canvas;
      if (prop === 'measureText') return () => ({ width: 8 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient' || prop === 'createConicGradient') return gradient;
      if (prop === 'createPattern') return () => ({});
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      if (prop === 'isPointInPath') return () => false;
      if (prop === 'getLineDash') return () => [];
      if (prop in target) return target[prop];
      return () => {};
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  return canvas;
}

function makeElement() {
  return {
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    value: '',
    textContent: '',
    innerHTML: '',
    appendChild() {},
    removeChild() {},
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { width: 1280, height: 720, left: 0, top: 0 }; },
    focus() {},
  };
}

function makeStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    clear() { values.clear(); },
    key(index) { return [...values.keys()][index] || null; },
    get length() { return values.size; },
  };
}

function noopUi() {
  return new Proxy({}, { get: () => () => {} });
}

async function main() {
  const pageScript = read('tools/resonance/regress-page.js');
  const document = {
    hidden: false,
    createElement(tag) { return tag === 'canvas' ? makeCanvas() : makeElement(); },
    getElementById(id) { return id === 'gl' ? makeCanvas() : makeElement(); },
    querySelector() { return makeElement(); },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
    body: makeElement(),
    documentElement: makeElement(),
  };
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    performance,
    btoa: value => Buffer.from(value, 'binary').toString('base64'),
    atob: value => Buffer.from(value, 'base64').toString('binary'),
    document,
    localStorage: makeStorage(),
    navigator: { userAgent: 'node-regression' },
    location: { href: 'http://localhost/' },
    devicePixelRatio: 1,
    innerWidth: 1280,
    innerHeight: 720,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    addEventListener() {},
    removeEventListener() {},
    ResizeObserver: class { observe() {} disconnect() {} },
    Image: class { addEventListener() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.RES = sandbox.window.RES = {};
  vm.createContext(sandbox);

  const load = rel => vm.runInContext(read(rel), sandbox, { filename: rel });
  load('js/resonance/content.js');
  load('js/resonance/paint.js');
  load('js/resonance/sprites.js');
  load('js/resonance/world2d.js');
  load('js/resonance/engine2d.js');
  sandbox.RES.UI = noopUi();
  load('js/resonance/game2d.js');

  if (!sandbox.RES.GAME || !sandbox.RES.GAME.G) throw new Error('game2d.js did not expose RES.GAME');
  const report = await vm.runInContext(pageScript, sandbox, { filename: 'tools/resonance/regress-page.js' });

  if (!report || !Array.isArray(report.checks) || report.checks.length === 0) {
    throw new Error('Regression suite returned no checks');
  }
  const passed = report.checks.filter(check => check.ok).length;
  console.log('Resonance regression harness');
  console.log('  route:   eight-zone spine + Book One');
  console.log('  saves:   v1 split-zone + codex migration, v2 roundtrip');
  console.log('  progression: level cap, points, forks and fork effects, starting nodes, prerequisites, node costs, all six calling auras');
  console.log('  combat:  boss HP pools + deterministic battle moves + song contracts\n');
  for (const check of report.checks) {
    console.log((check.ok ? 'PASS  ' : 'FAIL  ') + check.name + (check.detail ? ' — ' + check.detail : ''));
  }
  console.log('\n' + passed + '/' + report.checks.length + ' checks passed');
  if (!report.ok) process.exitCode = 1;
}

main().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
