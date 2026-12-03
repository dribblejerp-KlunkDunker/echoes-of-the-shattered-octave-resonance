#!/usr/bin/env node
// Content-graph validator for Resonance.
// Loads js/resonance/content.js in a sandbox and checks every authored reference
// that can be checked without a browser. Exits 1 on a broken reference.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const contentPath = process.env.RESONANCE_CONTENT || 'js/resonance/content.js';
const read = rel => fs.readFileSync(path.isAbsolute(rel) ? rel : path.join(root, rel), 'utf8');

const sandbox = { window: {}, console };
sandbox.RES = sandbox.window.RES = {};
vm.createContext(sandbox);

const errors = [];
const warnings = [];
const fail = msg => errors.push(msg);
const warn = msg => warnings.push(msg);

function check(condition, message) {
  if (!condition) fail(message);
  return condition;
}

let C;
try {
  vm.runInContext(read(contentPath), sandbox, { filename: contentPath });
  C = sandbox.RES.CONTENT;
} catch (err) {
  console.error('content.js did not evaluate:', err && err.stack ? err.stack : err);
  process.exit(1);
}

if (!C || typeof C !== 'object') {
  console.error('content.js did not export RES.CONTENT');
  process.exit(1);
}

const zones = new Set(Object.keys(C.ZONES || {}));
const items = new Set(Object.keys(C.ITEMS || {}));
const enemies = new Set(Object.keys(C.ENEMIES || {}));
const endings = new Set(Object.keys(C.ENDINGS || {}));
const trees = C.DIALOGUES || {};
const treeNames = new Set(Object.keys(trees));
const quests = C.QUESTS || {};

// ---------------------------------------------------------------- dialogue graph
const stub = {
  flag: () => false, has: () => false, hasItem: () => false,
  quest: () => 0, questActive: () => false, questDone: () => false,
  pay: () => false, buy: () => false,
};
for (const [treeName, tree] of Object.entries(trees)) {
  check(tree && typeof tree === 'object', `dialogue ${treeName}: not an object`);
  if (!tree || typeof tree !== 'object') continue;
  check(tree.nodes && typeof tree.nodes === 'object', `dialogue ${treeName}: no nodes object`);
  if (!tree.nodes) continue;

  if (typeof tree.start === 'function') {
    try {
      const start = tree.start(stub);
      if (start != null) check(!!tree.nodes[start], `dialogue ${treeName}: start returns missing node "${start}"`);
    } catch (err) {
      fail(`dialogue ${treeName}: start() throws: ${err.message}`);
    }
  } else {
    warn(`dialogue ${treeName}: no start() function`);
  }

  for (const [nodeId, node] of Object.entries(tree.nodes)) {
    check(node && typeof node === 'object', `dialogue ${treeName}.${nodeId}: not an object`);
    if (!node || typeof node !== 'object') continue;
    const choices = Array.isArray(node.choices) ? node.choices : [];
    for (const [i, choice] of choices.entries()) {
      if (choice.to == null) continue;
      check(typeof choice.to === 'string', `dialogue ${treeName}.${nodeId}: choice ${i} "to" is not a string`);
      if (typeof choice.to === 'string') {
        check(!!tree.nodes[choice.to], `dialogue ${treeName}.${nodeId}: choice ${i} points to missing node "${choice.to}"`);
      }
    }
    if (node.next != null) {
      check(typeof node.next === 'string', `dialogue ${treeName}.${nodeId}: "next" is not a string`);
      if (typeof node.next === 'string') {
        check(!!tree.nodes[node.next], `dialogue ${treeName}.${nodeId}: "next" points to missing node "${node.next}"`);
      }
    }
    check(typeof node.text === 'string' || typeof node.text === 'function' || node.next != null || choices.length > 0,
      `dialogue ${treeName}.${nodeId}: has no text, next or choices`);
  }
}

// ---------------------------------------------------------------- people
for (const [id, npc] of Object.entries(C.NPCS || {})) {
  check(npc && typeof npc === 'object', `NPC ${id}: not an object`);
  if (!npc) continue;
  check(zones.has(npc.zone), `NPC ${id}: missing zone "${npc.zone}"`);
  check(Array.isArray(npc.pos) && npc.pos.length === 2, `NPC ${id}: pos must be [x,y]`);
  if (npc.tree) check(treeNames.has(npc.tree), `NPC ${id}: missing dialogue tree "${npc.tree}"`);
}

// ---------------------------------------------------------------- quests
for (const [id, quest] of Object.entries(quests)) {
  check(quest && typeof quest === 'object', `quest ${id}: not an object`);
  if (!quest) continue;
  check(Array.isArray(quest.stages) && quest.stages.length > 0, `quest ${id}: has no stages`);
  if (Array.isArray(quest.stages)) {
    for (const [i, stage] of quest.stages.entries()) {
      check(stage && typeof stage.obj === 'string' && stage.obj.trim(), `quest ${id}: stage ${i} has no objective`);
    }
  }
}

// Stage numbers used by code must exist. Content is 0-based; stage 0 is the
// first objective, so the highest valid index is stages.length - 1.
const codeFiles = ['js/resonance/content.js', 'js/resonance/game2d.js'];
const stageCalls = [];
for (const file of codeFiles) {
  const text = read(file);
  for (const re of [
    /\b(?:stageQuest|startQuest|stage)\(\s*['"]([a-z0-9_]+)['"]\s*,\s*(\d+)\s*\)/gi,
    /\bg\.stage\(\s*['"]([a-z0-9_]+)['"]\s*,\s*(\d+)\s*\)/gi,
  ]) {
    let m;
    while ((m = re.exec(text))) stageCalls.push({ file, id: m[1], stage: Number(m[2]) });
  }
}
for (const call of stageCalls) {
  const quest = quests[call.id];
  check(!!quest, `${call.file}: stage call for unknown quest "${call.id}"`);
  if (!quest) continue;
  check(Number.isInteger(call.stage) && call.stage >= 0 && call.stage < quest.stages.length,
    `${call.file}: quest "${call.id}" stage ${call.stage} is outside 0..${quest.stages.length - 1}`);
}

// ---------------------------------------------------------------- world links
for (const [i, gate] of (C.GATES || []).entries()) {
  check(zones.has(gate.zone), `GATES[${i}]: source zone "${gate.zone}" is not a zone`);
  check(zones.has(gate.to), `GATES[${i}]: destination "${gate.to}" is not a zone`);
  check(Array.isArray(gate.pos) && gate.pos.length === 2, `GATES[${i}]: pos must be [x,y]`);
}
for (const [i, spawn] of (C.SPAWNS || []).entries()) {
  check(zones.has(spawn.zone), `SPAWNS[${i}]: zone "${spawn.zone}" is not a zone`);
  check(enemies.has(spawn.type), `SPAWNS[${i}]: enemy "${spawn.type}" is not an enemy`);
  check(Array.isArray(spawn.pos) && spawn.pos.length === 2, `SPAWNS[${i}]: pos must be [x,y]`);
}

// Named packs are authored encounters, not just spawn counts. Every member
// must land in the pack's zone, and the four tactical questions must all have
// at least one pack that asks them.
const packAsks = new Set(['guarding', 'positioning', 'song timing', 'target priority']);
const seenPackAsks = new Set();
const packIds = new Set();
for (const [i, pack] of (C.PACKS || []).entries()) {
  check(pack && typeof pack.id === 'string' && pack.id.trim(), `PACKS[${i}]: missing id`);
  check(!packIds.has(pack.id), `PACKS[${i}]: duplicate id "${pack.id}"`);
  packIds.add(pack.id);
  check(zones.has(pack.zone), `PACKS[${i}].zone: zone "${pack.zone}" is not a zone`);
  check(packAsks.has(pack.ask), `PACKS[${i}].ask: unknown tactic "${pack.ask}"`);
  seenPackAsks.add(pack.ask);
  check(typeof pack.name === 'string' && pack.name.trim(), `PACKS[${i}]: missing name`);
  check(typeof pack.hint === 'string' && pack.hint.trim(), `PACKS[${i}]: missing hint`);
  check(Array.isArray(pack.members) && pack.members.length >= 2, `PACKS[${i}]: needs at least two members`);
  for (const [n, member] of (pack.members || []).entries()) {
    check(enemies.has(member.type), `PACKS[${i}].members[${n}]: enemy "${member.type}" is not an enemy`);
    check(Array.isArray(member.pos) && member.pos.length === 2, `PACKS[${i}].members[${n}]: pos must be [x,y]`);
    const zone = C.ZONES[pack.zone];
    if (zone && Array.isArray(member.pos)) {
      check(member.pos[0] >= 0 && member.pos[1] >= 0 && member.pos[0] <= zone.w && member.pos[1] <= zone.h,
        `PACKS[${i}].members[${n}]: out of bounds in ${pack.zone}`);
    }
  }
}
for (const ask of packAsks) check(seenPackAsks.has(ask), `PACKS: no encounter asks for ${ask}`);
for (const [i, lamp] of (C.LAMPS || []).entries()) {
  check(zones.has(lamp.zone), `LAMPS[${i}]: zone "${lamp.zone}" is not a zone`);
  check(Array.isArray(lamp.pos) && lamp.pos.length === 2, `LAMPS[${i}]: pos must be [x,y]`);
}
for (const [name, anchor] of Object.entries({
  BENCH: C.BENCH, BOSS_GATE: C.BOSS_GATE, AEGIS: C.AEGIS, PRESS: C.PRESS,
  WEAVER: C.WEAVER, TOMBS: C.TOMBS, SILK: C.SILK, VALVE: C.VALVE, LIFTTANK: C.LIFTTANK,
  WEARER: C.WEARER,
})) {
  if (!anchor) continue;
  check(zones.has(anchor.zone), `${name}: zone "${anchor.zone}" is not a zone`);
  check(Array.isArray(anchor.pos) && anchor.pos.length === 2, `${name}: pos must be [x,y]`);
}
// The Book One spine has three distinct places. Keep the Rite, the Part Four
// props and the Wearer from drifting back into the optional Greenroot map.
for (const [name, zone] of Object.entries({
  BOSS_GATE: 'rootvault', TOMBS: 'mausoleum', WEARER: 'mausoleum',
  SILK: 'deepwoods', VALVE: 'deepwoods', LIFTTANK: 'deepwoods',
})) {
  const anchor = C[name];
  check(!!anchor, `${name}: missing anchor`);
  if (anchor) check(anchor.zone === zone, `${name}: expected zone "${zone}", got "${anchor.zone}"`);
}
for (const [from, to] of [
  ['reach', 'rootvault'], ['rootvault', 'reach'],
  ['grove', 'deepwoods'], ['deepwoods', 'grove'],
  ['deepwoods', 'mausoleum'], ['mausoleum', 'deepwoods'],
]) {
  check((C.GATES || []).some(g => g.zone === from && g.to === to), `GATES: missing ${from} -> ${to} link`);
}
for (const [i, skep] of (C.SKEPS || []).entries()) {
  check(zones.has(skep.zone), `SKEPS[${i}]: zone "${skep.zone}" is not a zone`);
  check(Array.isArray(skep.pos) && skep.pos.length === 2, `SKEPS[${i}]: pos must be [x,y]`);
}

// ---------------------------------------------------------------- rewards and endings
const allText = codeFiles.map(read).join('\n');
for (const m of allText.matchAll(/\b(?:give|giveItem|take|takeItem|has|hasItem)\(\s*['"]([a-z0-9_]+)['"]/g)) {
  const id = m[1];
  // giveItem/hasItem are the unambiguous item APIs. A missing id here is a
  // real reward bug; the shorter give/has calls are only checked when they
  // match an item-shaped name and are reported as warnings.
  if (items.has(id)) continue;
  const line = allText.slice(0, m.index).split('\n').length;
  if (/^(giveItem|hasItem|takeItem)$/.test(m[0].split('(')[0])) {
    fail(`item API at line ${line}: unknown item "${id}"`);
  } else {
    warn(`item-like call at line ${line}: "${id}" is not in ITEMS (may be a flag/other API)`);
  }
}
for (const m of allText.matchAll(/\bending\(\s*['"]([a-z0-9_]+)['"]/gi)) {
  check(endings.has(m[1]), `ending call: unknown ending "${m[1]}"`);
}

// ---------------------------------------------------------------- codex and recaps
const codex = C.CODEX || {};
const codexOrder = C.CODEX_ORDER || [];
const codexBeats = C.CODEX_BEATS || {};
const recaps = C.JOURNAL_RECAPS || {};
check(Array.isArray(C.CODEX_ORDER) && codexOrder.length > 0, 'CODEX_ORDER: missing or empty');
check(new Set(codexOrder).size === codexOrder.length, 'CODEX_ORDER: duplicate entry');
for (const id of codexOrder) check(!!codex[id], `CODEX_ORDER: unknown codex id "${id}"`);
for (const id of Object.keys(codex)) check(codexOrder.includes(id), `CODEX: "${id}" is missing from CODEX_ORDER`);
for (const [id, entry] of Object.entries(codex)) {
  check(entry && typeof entry.title === 'string' && entry.title.trim(), `CODEX.${id}: missing title`);
  check(entry && typeof entry.body === 'string' && entry.body.trim(), `CODEX.${id}: missing body`);
}
for (const [id, stage] of Object.entries(codexBeats)) {
  check(!!codex[id], `CODEX_BEATS: unknown codex id "${id}"`);
  check(quests.mq && Number.isInteger(stage) && stage >= 0 && stage < quests.mq.stages.length,
    `CODEX_BEATS.${id}: stage ${stage} is outside the main chronicle`);
}
for (const m of allText.matchAll(/\.unlock\(\s*['"]([a-z0-9_]+)['"]/g)) {
  check(!!codex[m[1]], `unlock call: "${m[1]}" has no CODEX entry`);
}
for (const part of ['part1', 'part2', 'part3', 'part4']) {
  const recap = recaps[part];
  check(recap && typeof recap.title === 'string' && recap.title.trim(), `JOURNAL_RECAPS.${part}: missing title`);
  check(recap && typeof recap.text === 'string' && recap.text.trim(), `JOURNAL_RECAPS.${part}: missing text`);
}

// ---------------------------------------------------------------- report
const counts = {
  dialogueTrees: treeNames.size,
  dialogueNodes: Object.values(trees).reduce((n, t) => n + Object.keys((t && t.nodes) || {}).length, 0),
  npcs: Object.keys(C.NPCS || {}).length,
  quests: Object.keys(quests).length,
  zones: zones.size,
  enemies: enemies.size,
  endings: endings.size,
  codex: Object.keys(codex).length,
};
console.log('Resonance content graph:', JSON.stringify(counts));
if (warnings.length) {
  console.log(`Warnings (${warnings.length}):`);
  for (const w of warnings) console.log('  ! ' + w);
}
if (errors.length) {
  console.error(`Errors (${errors.length}):`);
  for (const e of errors) console.error('  x ' + e);
  process.exit(1);
}
console.log('OK — all authored references resolve.');
