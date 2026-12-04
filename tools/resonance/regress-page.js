// Runs inside the live Resonance page. regress.mjs injects this file with
// Runtime.evaluate and reads the returned { ok, checks } object.
//
// The route is API-driven and the boss victories are forced. It proves the
// spine and quest gates, not combat balance. Combat checks cover the four boss
// HP pools, ability targeting/costs, guard, stagger and phases. Story nodes are opened through
// the same G.dialogue shape the game's internal openStory() uses, because the
// public API does not expose that helper and the route needs to start each
// post-boss scene after forcing the victory.
(async () => {
  const R = window.RES.GAME, C = R.C, G = R.G, UI = window.RES.UI;
  const checks = [];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const detail = value => value == null ? '' : String(value);
  const assert = (ok, message) => { if (!ok) throw new Error(message); };
  const eq = (a, b, message) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      throw new Error(message + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
    }
  };
  const check = (name, fn) => {
    try { checks.push({ name, ok: true, detail: detail(fn()) }); }
    catch (err) { checks.push({ name, ok: false, detail: err && err.message ? err.message : String(err) }); }
  };
  const checkAsync = async (name, fn) => {
    try { checks.push({ name, ok: true, detail: detail(await fn()) }); }
    catch (err) { checks.push({ name, ok: false, detail: err && err.message ? err.message : String(err) }); }
  };
  const waitFor = async (fn, ms) => {
    const end = Date.now() + (ms || 3000);
    while (Date.now() < end) {
      if (fn()) return true;
      await wait(40);
    }
    return false;
  };
  const inBounds = (zone, pos) => !!zone && Array.isArray(pos) && pos.length === 2 &&
    Number.isFinite(pos[0]) && Number.isFinite(pos[1]) &&
    pos[0] >= 0 && pos[1] >= 0 && pos[0] <= zone.w && pos[1] <= zone.h;

  R.newGame('Regression', 'blade', {}, null);
  UI.startPlay();

  // ---------------------------------------------------------------- zones
  const expectedZones = ['oakhaven', 'reach', 'depot', 'grove', 'deepgrove', 'rootvault', 'deepwoods', 'mausoleum'];
  check('zones: eight-zone set', () => {
    eq(Object.keys(C.ZONES).sort(), expectedZones.slice().sort(), 'zone keys');
    return expectedZones.length + ' zones';
  });

  check('zones: all build at their entry', () => {
    const problems = [];
    for (const key of expectedZones) {
      const def = C.ZONES[key];
      if (!def) { problems.push(key + ' missing'); continue; }
      try {
        R.loadZone(key, def.entry[0], def.entry[1]);
      } catch (err) {
        problems.push(key + ' threw: ' + err.message);
        continue;
      }
      if (G.zoneKey !== key) problems.push(key + ' loaded as ' + G.zoneKey);
      if (!G.zone || !G.zone.def) problems.push(key + ' has no def');
      else if (G.zone.def.name !== def.name) problems.push(key + ' name is ' + G.zone.def.name);
      if (!inBounds(def, def.entry)) problems.push(key + ' entry out of bounds');
      if (!inBounds(def, def.lamp)) problems.push(key + ' lamp out of bounds');
    }
    assert(problems.length === 0, problems.join('; '));
    return expectedZones.length + ' built';
  });

  check('anchors: bosses and props stay in their split zones', () => {
    const expected = {
      BOSS_GATE: 'rootvault', AEGIS: 'grove', PRESS: 'grove', WEAVER: 'grove',
      TOMBS: 'mausoleum', WEARER: 'mausoleum', SILK: 'deepwoods',
      VALVE: 'deepwoods', LIFTTANK: 'deepwoods',
    };
    const problems = [];
    for (const [name, zone] of Object.entries(expected)) {
      const anchor = C[name];
      if (!anchor) { problems.push(name + ' missing'); continue; }
      if (anchor.zone !== zone) problems.push(name + ' in ' + anchor.zone + ', expected ' + zone);
      if (!C.ZONES[anchor.zone] || !inBounds(C.ZONES[anchor.zone], anchor.pos)) problems.push(name + ' out of bounds');
    }
    const wearers = C.SPAWNS.filter(s => s.type === 'wearer');
    if (wearers.length !== 1) problems.push('expected one wearer spawn, found ' + wearers.length);
    if (wearers.length && wearers[0].zone !== 'mausoleum') problems.push('wearer spawn in ' + wearers[0].zone);
    for (const spawn of C.SPAWNS) {
      if (!C.ZONES[spawn.zone] || !inBounds(C.ZONES[spawn.zone], spawn.pos)) problems.push('spawn ' + spawn.type + ' out of bounds in ' + spawn.zone);
    }
    assert(problems.length === 0, problems.join('; '));
    return Object.keys(expected).length + ' anchors, ' + C.SPAWNS.length + ' spawns';
  });

  check('anchors: lamps stay in their zones and the casing lamp moved', () => {
    const problems = [];
    for (const lamp of C.LAMPS) {
      if (!C.ZONES[lamp.zone] || !inBounds(C.ZONES[lamp.zone], lamp.pos)) problems.push(lamp.name + ' out of bounds');
    }
    const casing = C.LAMPS.find(l => l.name === 'The Casing');
    if (!casing || casing.zone !== 'rootvault') problems.push('The Casing lamp is not in rootvault');
    assert(problems.length === 0, problems.join('; '));
    return C.LAMPS.length + ' lamps';
  });

  // ---------------------------------------------------------------- gates
  check('gates: endpoints, arrivals and returns', () => {
    const problems = [];
    for (const gate of C.GATES) {
      const from = C.ZONES[gate.zone], to = C.ZONES[gate.to];
      if (!from) problems.push(gate.zone + ' is not a zone');
      if (!to) problems.push(gate.to + ' is not a zone');
      if (from && !inBounds(from, gate.pos)) problems.push(gate.zone + ' gate out of bounds');
      if (to && !inBounds(to, [gate.tx, gate.ty])) problems.push(gate.zone + ' -> ' + gate.to + ' arrival out of bounds');
      if (!C.GATES.some(r => r.zone === gate.to && r.to === gate.zone)) {
        problems.push(gate.zone + ' -> ' + gate.to + ' has no return gate');
      }
    }
    assert(problems.length === 0, problems.join('; '));
    return C.GATES.length + ' gates';
  });

  check('gates: every zone is reachable from Oakhaven', () => {
    const seen = new Set(['oakhaven']);
    const queue = ['oakhaven'];
    while (queue.length) {
      const zone = queue.shift();
      for (const gate of C.GATES) {
        if (gate.zone !== zone || seen.has(gate.to)) continue;
        seen.add(gate.to);
        queue.push(gate.to);
      }
    }
    eq([...seen].sort(), expectedZones.slice().sort(), 'gate graph reach');
    return seen.size + ' zones reachable';
  });

  await checkAsync('gates: runtime walk covers all eight zones', async () => {
    R.newGame('Gatewalk', 'blade', {}, null);
    UI.startPlay();
    Object.assign(G.flags, { gate_open: 1, depot_open: 1, grove_open: 1, coil_done: 1, part4: 1 });
    const hops = [
      ['oakhaven', 'reach'], ['reach', 'depot'], ['depot', 'reach'],
      ['reach', 'rootvault'], ['rootvault', 'reach'],
      ['reach', 'deepgrove'], ['deepgrove', 'reach'],
      ['reach', 'grove'], ['grove', 'deepwoods'], ['deepwoods', 'mausoleum'],
    ];
    for (const [from, to] of hops) {
      const gate = C.GATES.find(g => g.zone === from && g.to === to);
      assert(gate, 'missing gate ' + from + ' -> ' + to);
      assert(G.zoneKey === from, 'expected to start in ' + from + ', at ' + G.zoneKey);
      R.useGate({ kind: 'gate', x: gate.pos[0], y: gate.pos[1], r: 80, data: gate });
      assert(await waitFor(() => G.zoneKey === to, 2500), from + ' -> ' + to + ' did not travel; at ' + G.zoneKey);
      assert(Math.hypot(G.player.x - gate.tx, G.player.y - gate.ty) < 2, from + ' -> ' + to + ' arrival moved');
    }
    return hops.length + ' hops';
  });

  // ---------------------------------------------------------------- route
  const openStory = id => {
    G.dialogue = { tree: 'story', node: id, npc: null, typed: 0, history: [] };
    G.prevMode = G.mode;
    G.mode = 'dialogue';
    UI.openDialogue(null, C.DIALOGUES.story.nodes[id]);
  };
  const choose = (to, tag) => {
    assert(G.dialogue, 'no open dialogue');
    const tree = C.DIALOGUES[G.dialogue.tree];
    const node = tree && tree.nodes[G.dialogue.node];
    assert(node, 'missing dialogue node ' + G.dialogue.node);
    const choices = R.availableChoices(node);
    let index = choices.findIndex(c => c.to === to);
    if (index < 0 && tag) index = choices.findIndex(c => c.tag === tag);
    assert(index >= 0, 'missing choice ' + to + ' at ' + G.dialogue.node + ' [' + choices.map(c => c.t).join(' | ') + ']');
    R.choose(index);
  };
  const chooseText = prefix => {
    assert(G.dialogue, 'no open dialogue');
    const tree = C.DIALOGUES[G.dialogue.tree];
    const node = tree && tree.nodes[G.dialogue.node];
    assert(node, 'missing dialogue node ' + G.dialogue.node);
    const choices = R.availableChoices(node);
    const index = choices.findIndex(c => c.t.indexOf(prefix) >= 0);
    assert(index >= 0, 'missing choice "' + prefix + '" at ' + G.dialogue.node + ' [' + choices.map(c => c.t).join(' | ') + ']');
    R.choose(index);
  };
  const closeDialogue = () => {
    for (let i = 0; i < 8 && G.mode === 'dialogue'; i++) R.advance();
    if (G.mode === 'dialogue') R.endDialogue();
  };
  const win = kind => {
    G.flags.boss_kind = kind;
    G.flags.boss_down = 1;
    if (kind === 'golems') { G.flags.golems_down = 1; R.stageQuest('mq', 7); }
    if (kind === 'aegis') { G.flags.aegis_down = 1; R.stageQuest('mq', 11); }
    if (kind === 'weaver') { G.flags.weaver_down = 1; R.stageQuest('mq', 13); }
    if (kind === 'wearer') { G.flags.wearer_down = 1; R.stageQuest('mq', 17); }
    G.enemies.length = 0;
    G.battle = null; G.boss = null; G.bossActive = false; G.bossBar = false;
    G.pendingStory = 0; G.mode = 'play';
    try { UI.battleEnd(); UI.cinema(false); } catch (err) { /* renderer cleanup is optional */ }
  };

  await checkAsync('route: Book One from new game to the ending', async () => {
    R.newGame('Routeproof', 'blade', {}, null);
    R.loadZone('oakhaven', 1180, 1650);
    UI.startPlay();

    // Lyra: first → ask → setout
    R.openNPC(G.npcs.find(n => n.npcId === 'lyra'));
    choose('ask', 'quest');
    choose('setout', 'quest');
    assert(G.flags.need_gate === 1, 'Lyra did not set need_gate');
    assert(G.quests.mq && G.quests.mq.stage >= 1, 'Lyra did not start mq');
    closeDialogue();

    // Harrow's gate
    R.loadZone('oakhaven', 1410, 450);
    UI.startPlay();
    R.openNPC(G.npcs.find(n => n.npcId === 'harrow'));
    assert(G.dialogue && G.dialogue.node === 'ask', 'Harrow did not start at ask');
    choose('opened', 'quest');
    assert(G.flags.gate_open === 1, 'Harrow did not open the gate');
    assert(G.quests.mq.stage >= 2, 'Harrow did not advance mq to 2');
    closeDialogue();

    // Kaelen, then the Depot bench
    R.loadZone('reach', 2620, 1150);
    UI.startPlay();
    R.openNPC(G.npcs.find(n => n.npcId === 'kaelen'));
    choose('ask');
    choose('go');
    assert(G.quests.mq.stage >= 3, 'Kaelen did not advance mq to 3');
    closeDialogue();

    R.loadZone('depot', 980, 540);
    UI.startPlay();
    G.player.x = 980; G.player.y = 525;
    assert(R.interactTarget() && R.interactTarget().kind === 'coil', 'Depot coil is not interactable');
    R.interact();
    assert(R.hasItem('coil'), 'Depot coil was not taken');
    assert(G.quests.mq.stage >= 4, 'coil did not advance mq to 4');

    // Kaelen's plan gives the pass
    R.loadZone('reach', 2620, 1150);
    UI.startPlay();
    R.openNPC(G.npcs.find(n => n.npcId === 'kaelen'));
    assert(G.dialogue && G.dialogue.node === 'coil', 'Kaelen did not see the coil');
    choose('plan');
    choose('done');
    assert(G.quests.mq.stage >= 5, 'Kaelen did not advance mq to 5');
    assert(R.hasItem('pass'), 'Kaelen did not give the pass');
    closeDialogue();

    // Root-vault golems → pumps → Part Three
    R.loadZone('rootvault', 900, 1200);
    UI.startPlay();
    R.g.startGolems();
    assert(G.battle, 'golems did not start');
    win('golems');
    assert(G.quests.mq.stage === 7, 'golems did not set stage 7');
    openStory('pumps');
    R.choose(0);
    assert(G.flags.mq_stage === 8, 'pumps did not set stage 8');
    R.advance();
    R.choose(0);
    assert(G.flags.part3 === 1, 'grabline did not set part3');
    assert(G.flags.mq_stage === 9, 'grabline did not set stage 9');
    await wait(1000);
    closeDialogue();
    assert(G.zoneKey === 'grove', 'Part Three did not arrive in grove');

    // Aegis
    R.loadZone('grove', 1960, 1050);
    UI.startPlay();
    R.stageQuest('mq', 10);
    G.player.x = C.AEGIS.pos[0]; G.player.y = C.AEGIS.pos[1] + 50;
    R.interact();
    assert(G.battle, 'Aegis did not start');
    win('aegis');
    assert(G.quests.mq.stage === 11, 'Aegis did not set stage 11');
    openStory('aegisAfter');
    closeDialogue();

    // Malting press
    R.loadZone('grove', 2600, 1850);
    UI.startPlay();
    G.player.x = C.PRESS.pos[0]; G.player.y = C.PRESS.pos[1] + 50;
    R.interact();
    assert(G.flags.press_taken === 1, 'press was not taken');
    R.choose(0);
    assert(G.flags.mq_stage === 12, 'malting did not set stage 12');

    // Weaver → Part Four
    R.loadZone('grove', 950, 760);
    UI.startPlay();
    G.player.x = C.WEAVER.pos[0]; G.player.y = C.WEAVER.pos[1] + 50;
    R.interact();
    assert(G.dialogue && G.dialogue.node === 'catacombs', 'Weaver story did not open');
    R.choose(0);
    assert(G.battle, 'Weaver did not start');
    win('weaver');
    assert(G.quests.mq.stage === 13, 'Weaver did not set stage 13');
    openStory('afterWeaver');
    R.choose(0);
    assert(G.flags.part4 === 1, 'afterWeaver did not set part4');
    await wait(1000);
    closeDialogue();
    assert(G.zoneKey === 'deepwoods', 'Part Four did not arrive in deepwoods');

    // Lift-tank
    R.loadZone('deepwoods', 1140, 1720);
    UI.startPlay();
    R.stageQuest('mq', 14);
    if (!R.hasItem('liftsilk', 3)) R.giveItem('liftsilk', 3 - (G.inv.liftsilk || 0));
    if (!R.hasItem('valve')) R.giveItem('valve', 1);
    G.player.x = C.LIFTTANK.pos[0]; G.player.y = C.LIFTTANK.pos[1] + 50;
    R.interact();
    assert(G.flags.tank_patched === 1, 'lift-tank was not patched');
    assert(G.flags.mq_stage === 15, 'tank did not set stage 15');

    // Tombs → Wearer → ending
    R.loadZone('mausoleum', 900, 1500);
    UI.startPlay();
    G.player.x = C.TOMBS.pos[0]; G.player.y = C.TOMBS.pos[1] + 60;
    for (let i = 0; i < 4; i++) R.interact();
    assert(G.flags.choir_open === 1, 'choir did not open');
    assert(G.flags.mq_stage === 16, 'tombs did not set stage 16');
    await wait(900);
    if (!(G.dialogue && G.dialogue.tree === 'story')) openStory('mausoleum');
    R.choose(0);
    assert(G.battle, 'Wearer did not start');
    win('wearer');
    assert(G.quests.mq.stage === 17, 'Wearer did not set stage 17');
    openStory('heraldFinal');
    R.choose(0);
    assert(G.flags.ended === 'bookone', 'ending was not bookone');
    assert(G.mode === 'ending', 'mode is ' + G.mode + ', not ending');
    assert(G.quests.mq && G.quests.mq.done === true, 'mq was not completed');
    return 'stage 17, ended bookone';
  });

  // ---------------------------------------------------------------- side content
  check('quests: the earlier tasks keep every stage', () => {
    R.newGame('Bootsproof', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('oakhaven', 1120, 780);
    UI.startPlay();
    R.startQuest('boots', 0);
    R.giveItem('boots', 1);
    R.openNPC(G.npcs.find(n => n.npcId === 'orla'));
    assert(G.dialogue && G.dialogue.node === 'boots', 'Orla did not open the hand-over');
    chooseText('I will tell Rooke.');
    assert(G.flags.boots_delivered === 1, 'the boots were not delivered');
    eq(G.quests.boots.stage, 1, 'boots stage after Orla');
    assert(!G.quests.boots.done, 'boots finished before Rooke heard');
    closeDialogue();
    R.openNPC(G.npcs.find(n => n.npcId === 'rooke'));
    assert(G.dialogue && G.dialogue.node === 'boots_done', 'Rooke did not hear about Orla');
    chooseText('She has them, Rooke.');
    assert(G.quests.boots.done, 'the boots did not finish at Rooke');
    closeDialogue();

    R.startQuest('sap', 0);
    R.giveItem('sap_list', 1);
    R.resolveSap('burn');
    eq(G.quests.sap.stage, 1, 'sap stage after the list');
    assert(!G.quests.sap.done, 'sap finished before Rooke heard');
    R.openNPC(G.npcs.find(n => n.npcId === 'rooke'));
    assert(G.dialogue && G.dialogue.node === 'sap_done', 'Rooke did not open the list close');
    chooseText('Thank you, Rooke.');
    assert(G.quests.sap.done, 'sap did not finish at Rooke');
    return 'boots 0→1→done; sap 0→1→done';
  });

  check('quests: the North Lamp offers both roads and opens caches', () => {
    R.newGame('Lampproof', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('oakhaven', 1410, 450);
    UI.startPlay();
    G.flags.gate_open = 1;
    R.openNPC(G.npcs.find(n => n.npcId === 'harrow'));
    assert(G.dialogue && G.dialogue.node === 'open', 'Harrow did not open the gate node');
    choose('lamp');
    choose(null, 'quest');
    assert(G.quests.lamp && !G.quests.lamp.done && !G.quests.lamp.closed, 'the lamp task did not start');
    eq(G.quests.lamp.stage, 0, 'lamp first stage');
    closeDialogue();
    G.player.gold = 100;
    R.loadZone('oakhaven', 1330, 1080);
    UI.startPlay();
    R.openNPC(G.npcs.find(n => n.npcId === 'bettany'));
    assert(G.dialogue && G.dialogue.node === 'first', 'Bettany did not open');
    choose('lampWax');
    choose(null, 'quest');
    assert(G.flags.lamp_light === 1, 'the wax did not light the gate');
    eq(G.quests.lamp.stage, 1, 'lamp stage after the wax');
    eq(G.player.gold, 60, 'wax price');
    closeDialogue();
    R.openNPC(G.npcs.find(n => n.npcId === 'harrow'));
    assert(G.dialogue && G.dialogue.node === 'lampTurnin', 'Harrow did not take the light');
    choose(null, 'quest');
    assert(G.quests.lamp.done, 'the lamp task did not finish');
    assert(G.flags.lamp_ward === 1, 'the warden charm is missing');
    eq(G.player.gold, 135, 'Harrow pays 75 for the light');
    closeDialogue();

    const caches = [
      ['oakhaven', 1250, 620], ['depot', 1320, 1120], ['reach', 2590, 1920],
      ['rootvault', 1310, 1160], ['deepwoods', 2000, 1600], ['mausoleum', 470, 920],
    ];
    for (const [zone, x, y] of caches) {
      R.loadZone(zone, x, y);
      UI.startPlay();
      G.player.x = x; G.player.y = y;
      const target = R.interactTarget();
      assert(target && target.kind === 'pickup' && target.data.hidden, 'the ward did not reveal the ' + zone + ' cache');
    }
    G.flags.lamp_ward = 0;
    for (const [zone, x, y] of caches) {
      R.loadZone(zone, x, y);
      UI.startPlay();
      G.player.x = x; G.player.y = y;
      const target = R.interactTarget();
      assert(!target || !target.data.hidden, 'the ' + zone + ' cache was visible without the ward');
    }

    R.newGame('Oilproof', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('oakhaven', 1810, 1460);
    UI.startPlay();
    R.startQuest('lamp', 0);
    R.openNPC(G.npcs.find(n => n.npcId === 'vosk'));
    assert(G.dialogue && G.dialogue.node === 'first', 'Vosk did not open');
    choose('lampOil');
    chooseText('Take a flask.');
    assert(G.flags.lamp_light === 1, 'the stolen oil did not light the gate');
    assert((G.affinity.vosk || 0) === -2, 'stealing the oil did not cost Vosk trust');
    eq(G.quests.lamp.stage, 1, 'lamp stage after the oil');

    R.newGame('Oilprice', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('oakhaven', 1810, 1460);
    UI.startPlay();
    R.startQuest('lamp', 0);
    G.player.gold = 100;
    R.openNPC(G.npcs.find(n => n.npcId === 'vosk'));
    choose('lampOil');
    chooseText('Pay the Factor.');
    assert(G.flags.lamp_light === 1, 'the bought oil did not light the gate');
    eq(G.player.gold, 40, 'oil price');
    eq(G.quests.lamp.stage, 1, 'lamp stage after the bought oil');
    return 'wax 40 + 75 reward, stage 0→1→done, hidden cache; oil 60 or Vosk 2';
  });

  check('quests: Harrow asks for the lamp before the Rite', () => {
    R.newGame('Lampbefore', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('oakhaven', 1410, 450);
    UI.startPlay();
    R.openNPC(G.npcs.find(n => n.npcId === 'harrow'));
    assert(G.dialogue && G.dialogue.node === 'first', 'Harrow did not open before the gate');
    choose('lamp');
    choose(null, 'quest');
    assert(G.quests.lamp && !G.quests.lamp.done, 'the lamp did not start before the Rite');
    eq(G.quests.lamp.stage, 0, 'the lamp starts at stage 0');
    closeDialogue();
    R.openNPC(G.npcs.find(n => n.npcId === 'harrow'));
    assert(G.dialogue && G.dialogue.node === 'lampWaiting', 'Harrow did not wait for the light');
    closeDialogue();
    R.g.startPart3();
    R.openNPC(G.npcs.find(n => n.npcId === 'harrow'));
    assert(G.dialogue && G.dialogue.node === 'lampClosed', 'Harrow did not close the lamp under the Greening');
    assert(G.quests.lamp.closed && !G.quests.lamp.done, 'the lamp was not lost under the Greening');
    return 'before the gate, waiting, then closed';
  });

  check('quests: the quarry ledger keeps one Synod reward', () => {
    R.newGame('Ledgerproof', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('depot', 460, 720);
    UI.startPlay();
    G.flags.mq_stage = 3; G.flags.tobiah_met = 1;
    G.player.gold = 0; G.player.level = 60; G.player.xp = 0;
    R.openNPC(G.npcs.find(n => n.npcId === 'tobiah'));
    assert(G.dialogue && G.dialogue.node === 'again', 'Tobiah did not open after the charts');
    choose('ledger');
    assert(!/bonus/i.test(C.DIALOGUES.tobiah.nodes.ledger.text), 'the ledger still promises a bonus');
    assert(/full price/i.test(C.DIALOGUES.tobiah.nodes.ledger.text), 'the ledger does not state the no-boon shop cost');
    chooseText('Send it up the shaft.');
    const synodClosing = C.DIALOGUES.tobiah.nodes.ledgerDone.text({ flag: id => G.flags[id] });
    assert(/Synod/.test(synodClosing), 'the Synod close lost the Synod ledger');
    assert(!/bonus/i.test(synodClosing), 'the Synod close promises a bonus');
    assert(G.flags.ledger_done === 1 && G.flags.synod_warrant === 1, 'the Synod ledger was not taken');
    assert(!G.flags.worker_share, 'the removed workers share returned');
    assert(G.quests.ledger && G.quests.ledger.done, 'the ledger task did not finish');
    eq(G.player.gold, 90, 'the Synod payment');
    eq(G.player.xp, 95, 'the Synod package XP');
    const before = G.player.xp;
    R.addXp(10);
    eq(G.player.xp - before, 11, 'the warrant raises XP by 5%');
    closeDialogue();

    R.newGame('Shareproof', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('depot', 460, 720);
    UI.startPlay();
    G.flags.mq_stage = 3; G.flags.tobiah_met = 1;
    G.player.gold = 100;
    R.openNPC(G.npcs.find(n => n.npcId === 'tobiah'));
    choose('ledger');
    const xpBefore = G.player.xp;
    chooseText('Write it off for the men.');
    const closing = C.DIALOGUES.tobiah.nodes.ledgerDone.text({ flag: id => G.flags[id] });
    assert(!/bonus/i.test(closing), 'the no-boon close still promises a bonus');
    assert(/full price/i.test(closing), 'the no-boon close does not state the full shop price');
    assert(G.flags.ledger_done === 1 && !G.flags.synod_warrant, 'the write-off did not close cleanly');
    assert(!G.flags.worker_share, 'the removed workers share returned');
    eq(G.affinity.vosk, -1, 'writing it off costs a Vosk regard');
    assert(G.quests.ledger && G.quests.ledger.done, 'the ledger task did not finish');
    eq(G.player.gold, 100, 'writing it off paid gold');
    eq(G.player.xp, xpBefore, 'writing it off paid XP');
    assert(R.g.buy('tonic', 10, 1), 'the full-price tonic was not bought');
    eq(G.player.gold, 90, 'the shop still charged the removed workers discount');
    return 'Synod +90/5% XP; writing it off pays no boon and full shop price';
  });

  check('quests: the hound at the Flume keeps one calm reward', () => {
    R.newGame('Houndproof', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('reach', 2520, 1960);
    UI.startPlay();
    G.flags.mq_stage = 2;
    R.openNPC(G.npcs.find(n => n.npcId === 'tam'));
    assert(G.dialogue && G.dialogue.node === 'first', 'Tam did not open');
    choose('hound');
    choose(null, 'quest');
    assert(G.quests.hound && !G.quests.hound.done, 'the hound task did not start');
    const houndSave = JSON.parse(JSON.stringify(R.serialize()));
    assert(R.restore(houndSave), 'the hound save did not restore');
    assert(G.quests.hound && !G.quests.hound.done && !G.quests.hound.closed, 'the hound did not survive load');
    R.openNPC(G.npcs.find(n => n.npcId === 'tam'));
    assert(G.dialogue && G.dialogue.node === 'waiting', 'Tam did not wait for the hound');
    closeDialogue();

    R.loadZone('reach', 2380, 1720);
    UI.startPlay();
    G.player.x = 2380; G.player.y = 1720;
    const bed = R.interactTarget();
    assert(bed && bed.kind === 'houndbed', 'the hound-bed is not interactable');
    R.interact();
    assert(G.dialogue && G.dialogue.node === 'houndWait', 'the hound-bed did not open the choice');
    const xpBefore = G.player.xp;
    assert(!/ward|reward/i.test(C.DIALOGUES.story.nodes.houndWait.choices[0].t), 'the drive-off choice still promises the ward');
    R.choose(0);
    assert(G.flags.hound_done === 1, 'the hound was not driven off');
    assert(!G.flags.hound_ward, 'the removed hound ward returned');
    assert(!G.flags.hound_calm, 'driving it off taught the calm');
    assert(G.quests.hound && G.quests.hound.done, 'the hound task did not finish');
    eq(G.player.xp, xpBefore, 'driving it off paid XP');
    closeDialogue();

    const hound = G.enemies.find(e => e.type === 'hound' && !e.dead);
    assert(hound, 'no field hound to test');
    for (const en of G.enemies) if (en !== hound) { en.dead = true; en.fade = 2; }
    G.encounterCd = 0; G.mode = 'play';
    hound.state = 'idle'; hound.x = G.player.x + 280; hound.y = G.player.y;
    R.update(0.016);
    assert(hound.state === 'chase', 'the removed ward still shortened the hound notice');

    R.newGame('Houndcalm', 'blade', {}, null);
    UI.startPlay();
    R.loadZone('reach', 2520, 1960);
    UI.startPlay();
    G.flags.mq_stage = 2;
    R.openNPC(G.npcs.find(n => n.npcId === 'tam'));
    choose('hound');
    choose(null, 'quest');
    closeDialogue();
    R.loadZone('reach', 2380, 1720);
    UI.startPlay();
    G.player.x = 2380; G.player.y = 1720;
    R.interact();
    assert(G.dialogue && G.dialogue.node === 'houndWait', 'the calm choice did not open');
    G.player.level = 60;
    G.player.xp = 0;
    const calmXp = G.player.xp;
    R.choose(1);
    assert(G.flags.hound_calm === 1, 'the calm was not learned');
    assert(!G.flags.hound_ward, 'driving it off still granted the removed ward');
    assert(G.quests.hound && G.quests.hound.done, 'the calm path did not finish the task');
    eq(G.player.xp - calmXp, 90, 'the calm reward XP');
    eq(R.windupTime('hound'), .625, 'the calm makes the hound wind-up 25% longer');
    return 'drive-off is a no-boon memory; calm pays 90 XP and a 25% longer wind-up';
  });

  check('quests: the lamp, ledger and hound are marked before they are accepted', () => {
    R.newGame('Marksproof', 'blade', {}, null);
    UI.startPlay();
    G.flags.mq_stage = 2;
    R.update(0.016);
    const find = id => G.npcs.find(n => n.npcId === id);
    eq(find('harrow').questMark, 'side', 'Harrow did not mark the lamp');
    R.startQuest('lamp', 0);
    G.flags.lamp_done = 1;
    R.update(0.016);
    assert(!find('harrow').questMark, 'Harrow still marks a finished lamp');
    R.loadZone('reach', 2520, 1960);
    UI.startPlay();
    R.update(0.016);
    eq(find('tam').questMark, 'side', 'Tam did not mark the hound');
    R.loadZone('depot', 460, 720);
    UI.startPlay();
    R.update(0.016);
    eq(find('tobiah').questMark, 'side', 'Tobiah did not mark the ledger');
    return 'three pre-start marks, and the lamp mark clears';
  });

  check('quests: the ledger and hound survive the Greening', () => {
    R.newGame('Ledgerlate', 'blade', {}, null);
    UI.startPlay();
    G.flags.mq_stage = 3; G.flags.tobiah_met = 1;
    R.g.startPart3();
    R.loadZone('depot', 460, 720);
    UI.startPlay();
    R.openNPC(G.npcs.find(n => n.npcId === 'tobiah'));
    assert(G.dialogue && G.dialogue.node === 'again', 'Tobiah did not open after the Greening');
    choose('ledger');
    chooseText('Send it up the shaft.');
    assert(G.quests.ledger && !G.quests.ledger.closed, 'the ledger did not survive the Greening');
    closeDialogue();

    R.newGame('Houndlate', 'blade', {}, null);
    UI.startPlay();
    G.flags.mq_stage = 2;
    R.g.startPart3();
    R.loadZone('reach', 2520, 1960);
    UI.startPlay();
    R.openNPC(G.npcs.find(n => n.npcId === 'tam'));
    assert(G.dialogue && G.dialogue.node === 'closed', 'Tam did not open the lost-reed node');
    choose('hound');
    choose(null, 'quest');
    assert(G.quests.hound && !G.quests.hound.closed, 'the hound did not survive the Greening');
    closeDialogue();
    return 'ledger and hound survive Part Three';
  });

  check('quests: the Greening closes the Oakhaven tasks, not completes them', () => {
    R.newGame('Greeningproof', 'blade', {}, null);
    UI.startPlay();
    R.startQuest('reed', 0);
    R.startQuest('tomas', 0);
    R.startQuest('bees', 0);
    R.startQuest('lamp', 0);
    R.g.startPart3();
    for (const id of ['reed', 'tomas', 'bees', 'lamp']) {
      assert(G.quests[id] && G.quests[id].closed, id + ' was not closed by the Greening');
      assert(!G.quests[id].done, id + ' was marked complete by the Greening');
    }
    assert(G.flags.sideq_closed === 1 && G.flags.lamp_closed === 1, 'the Greening did not set the closure flags');
    const rows = R.journalList();
    eq(rows.filter(r => r.closed).length, 4, 'closed tasks in the journal');
    return 'reed/tomas/bees/lamp closed, not completed';
  });

  check('journal: the chronicle is first and tasks follow in story order', () => {
    R.newGame('Journalproof', 'blade', {}, null);
    UI.startPlay();
    R.startQuest('reed', 0);
    R.startQuest('boots', 0);
    R.startQuest('lamp', 0);
    const rows = R.journalList();
    assert(rows.length >= 4, 'journal rows missing');
    eq(rows[0].id, 'mq', 'the chronicle is not first');
    assert(rows[0].kind === 'Chronicle', 'the first row is not the chronicle');
    assert(rows.slice(1).every(r => r.kind === 'Side'), 'a task was ordered into the chronicle');
    const lamp = rows.find(r => r.id === 'lamp');
    assert(lamp && lamp.stage === 0, 'the lamp row lost its stage');
    return rows.length + ' rows, chronicle first';
  });

  check('crowd: Oakhaven keeps morning, market, dusk and night routes', () => {
    R.newGame('Crowdproof', 'blade', {}, null);
    UI.startPlay();
    G.world.tod = .55;
    R.update(0.016);
    const hob = G.crowd.find(c => c.name === 'Hob the carter');
    assert(hob && hob.routeKey === 'afternoon', 'Hob did not take the afternoon route at 13:12');
    assert(hob.routes && hob.routes.morning && hob.routes.night, 'Hob has no four-bucket route');
    G.world.tod = .88;
    R.update(0.016);
    assert(hob.routeKey === 'night', 'Hob did not take the night route');
    eq(R.hourBucket(), 'night', 'hour bucket at 21:07');
    const c = G.crowd[1];
    G.player.x = c.x; G.player.y = c.y;
    const before = c.lineIdx;
    R.openNPC(c);
    assert(c.lineIdx === (before + 1) % c.lines.length, 'the crowd line did not advance in order');
    closeDialogue();
    assert(R.crowdLine() != null, 'the crowd did not speak an ambient line');
    return 'four buckets, hour line, ordered repeats';
  });

  // ---------------------------------------------------------------- saves
  const baseSave = over => Object.assign({
    v: 1, name: 'Old Wren', calling: 'blade', look: {}, level: 4, xp: 10, points: 1, gold: 9,
    hp: 70, voice: 12, stamina: 60, inv: { tonic: 1 },
    equip: { weapon: 'sword', armor: 'jerkin' }, skills: {},
    quests: { mq: { stage: 5, done: false } }, flags: {}, affinity: {},
    unlocked: ['oakhaven', 'reach', 'depot'],
    world: { tod: .5, day: 3, taken: {}, cleared: {} },
    meta: { playtime: 42, kills: 1, deaths: 0 },
    zone: 'deepgrove', x: 1100, y: 560,
    lastLamp: { zone: 'oakhaven', x: 1500, y: 1140 },
    companion: null, companionMode: 'follow', played: 42,
  }, over);
  const loadSave = save => {
    localStorage.setItem('octave.resonance.save.v1', JSON.stringify(save));
    return R.load();
  };
  const expectLocation = (zone, x, y) => {
    eq(G.zoneKey, zone, 'zone');
    assert(Math.abs(G.player.x - x) < 1 && Math.abs(G.player.y - y) < 1,
      'player at [' + G.player.x + ',' + G.player.y + '], expected [' + x + ',' + y + ']');
    eq(G.mode, 'play', 'mode');
  };

  check('saves: restoring a Part Three save does not overwrite the stored save', () => {
    const key = 'octave.resonance.save.v1';
    const codex = ['oakhaven', 'hedge', 'narrow', 'flume', 'cacophony', 'glass', 'rite', 'lyra', 'kaelen', 'tobiah', 'root', 'kestrel', 'sable', 'grove'];
    const unlocked = ['oakhaven', 'grove'];
    const save = baseSave({
      v: 2, flags: { part3: 1 }, quests: { mq: { stage: 9 }, reed: { stage: 0 }, lamp: { stage: 1 } },
      zone: 'grove', x: 260, y: 2240, world: { tod: .99, day: 9, taken: {}, cleared: {} },
      codex, unlocked,
    });
    localStorage.setItem(key, 'sentinel');
    assert(R.restore(save), 'restore returned false');
    eq(localStorage.getItem(key), 'sentinel', 'restore wrote a partial save');
    eq(G.zoneKey, 'grove', 'restored zone');
    eq(G.world.day, 9, 'restored day');
    assert(Math.abs(G.world.tod - .99) < 1e-6, 'restored time of day');
    assert(JSON.stringify(G.codex) === JSON.stringify(codex), 'restored codex');
    assert(JSON.stringify(G.unlocked) === JSON.stringify(unlocked), 'restored unlocks');
    assert(G.flags.part3 === 1, 'restored part3');
    assert(G.quests.reed.closed && !G.quests.reed.done, 'closed task');
    return 'restore leaves the stored save alone and restores Grove, day, codex and unlocks';
  });

  check('quests: a Part Three save closes unfinished side tasks on load', () => {
    const save = baseSave({ v: 2, flags: { part3: 1 }, quests: { reed: { stage: 0 }, lamp: { stage: 1 } } });
    assert(loadSave(save), 'load() returned false');
    assert(G.quests.reed.closed && G.quests.lamp.closed, 'the restore did not close the tasks');
    assert(!G.quests.reed.done && !G.quests.lamp.done, 'the restore completed the tasks');
    return 'restore closes, never completes';
  });

  check('quests: closed tasks survive a save roundtrip and refuse new stages', () => {
    R.newGame('Closedproof', 'blade', {}, null);
    UI.startPlay();
    R.startQuest('reed', 0);
    R.g.startPart3();
    const data = JSON.parse(JSON.stringify(R.serialize()));
    assert(data.quests && data.quests.reed && data.quests.reed.closed, 'serialize dropped the closed task');
    assert(R.restore(data), 'restore() returned false');
    assert(G.quests.reed.closed && !G.quests.reed.done, 'the closed task did not survive the roundtrip');
    R.stageQuest('reed', 1);
    eq(G.quests.reed.stage, 0, 'a closed task took a later stage');
    R.startQuest('reed', 0);
    assert(!G.quests.reed.done, 'a closed task was reopened');
    return 'closed persisted; stage and restart refused';
  });

  check('save: v1 early deepgrove stays in deepgrove', () => {
    assert(loadSave(baseSave({ quests: { mq: { stage: 0 } }, flags: {} })), 'load() returned false');
    expectLocation('deepgrove', 1100, 560);
    return 'deepgrove unchanged';
  });

  check('save: v1 deepgrove before Part Four → rootvault', () => {
    assert(loadSave(baseSave()), 'load() returned false');
    expectLocation('rootvault', 900, 1300);
    eq(G.quests.mq.stage, 5, 'mq stage');
    return 'deepgrove -> rootvault';
  });

  check('save: v1 deepgrove in Part Four → deepwoods', () => {
    assert(loadSave(baseSave({ v: undefined, flags: { part4: 1 }, quests: { mq: { stage: 13 } } })), 'load() returned false');
    expectLocation('deepwoods', 1300, 1900);
    return 'deepgrove -> deepwoods';
  });

  check('save: v1 deepgrove after the choir → mausoleum', () => {
    assert(loadSave(baseSave({ flags: { part4: 1, choir_open: 1 }, quests: { mq: { stage: 16 } } })), 'load() returned false');
    expectLocation('mausoleum', 900, 1400);
    return 'deepgrove -> mausoleum';
  });

  check('save: legacy deepgrove lamp moves with the chronicle', () => {
    assert(loadSave(baseSave({
      zone: 'reach', x: 1900, y: 2200,
      lastLamp: { zone: 'deepgrove', x: 1100, y: 560 },
      quests: { mq: { stage: 5 } },
    })), 'load() returned false');
    eq(G.zoneKey, 'reach', 'zone');
    eq([G.lastLamp.zone, G.lastLamp.x, G.lastLamp.y], ['rootvault', 900, 1300], 'lastLamp');
    return 'lastLamp -> rootvault';
  });

  check('save: v1 quest stage clamps and bad flags drop', () => {
    const last = C.QUESTS.mq.stages.length - 1;
    assert(loadSave(baseSave({
      quests: { mq: { stage: 999 }, bogus: { stage: 2 } },
      flags: { ok: 1, bad: {}, arr: [] },
    })), 'load() returned false');
    eq(G.quests.mq.stage, last, 'clamped mq stage');
    assert(!G.quests.bogus, 'unknown quest survived');
    eq(G.flags.ok, 1, 'scalar flag');
    assert(!('bad' in G.flags), 'object flag survived');
    assert(!('arr' in G.flags), 'array flag survived');
    return 'stage ' + last + ', bad data dropped';
  });

  check('save: unknown zone falls back to Oakhaven', () => {
    assert(loadSave(baseSave({ zone: 'not_a_zone' })), 'load() returned false');
    eq(G.zoneKey, 'oakhaven', 'fallback zone');
    return 'unknown -> oakhaven';
  });

  check('save: v2 roundtrip keeps calling, zone, quest and inventory', () => {
    R.newGame('Roundtrip', 'cantor', {}, null);
    R.stageQuest('mq', 9);
    G.flags.gate_open = 1;
    R.giveItem('coil', 1);
    const data = R.serialize();
    eq(data.v, 2, 'save version');
    assert(R.restore(data), 'restore() returned false');
    eq(G.callingId, 'cantor', 'calling');
    eq(G.zoneKey, 'oakhaven', 'zone');
    eq(G.quests.mq.stage, 9, 'mq stage');
    eq(G.flags.gate_open, 1, 'gate flag');
    assert(R.hasItem('coil'), 'coil missing');
    return 'v2 roundtrip';
  });

  check('save: codex roundtrip keeps main and side entries', () => {
    R.newGame('CodexRoundtrip', 'blade', {}, null);
    R.stageQuest('mq', 9);
    R.g.unlock('ada');
    assert(!G.unlocked.includes('ada'), 'codex id leaked into zone unlocks');
    const data = R.serialize();
    assert(Array.isArray(data.codex), 'serialize() did not write codex');
    assert(data.codex.includes('grove'), 'serialized codex missing main entry');
    assert(data.codex.includes('ada'), 'serialized codex missing side entry');
    G.codex = [];
    assert(R.restore(data), 'restore() returned false');
    eq(G.codex, data.codex, 'codex after restore');
    return data.codex.length + ' entries';
  });

  check('save: legacy unlocked codex ids migrate', () => {
    const legacy = baseSave({
      v: undefined,
      unlocked: ['oakhaven', 'reach', 'narrow', 'kaelen', 'ada'],
      quests: { mq: { stage: 3 } },
      flags: {},
      zone: 'reach', x: 1900, y: 2200,
    });
    assert(!('codex' in legacy), 'fixture unexpectedly has a codex key');
    assert(loadSave(legacy), 'load() returned false');
    assert(G.codex.includes('ada'), 'legacy side codex id missing after migration');
    assert(G.codex.includes('kaelen'), 'legacy main codex id missing after migration');
    assert(!G.codex.includes('root'), 'legacy save unlocked a later beat');
    eq(G.unlocked.slice().sort(), ['oakhaven', 'reach'], 'zone unlocks');
    return G.codex.length + ' entries, ' + G.unlocked.length + ' zones';
  });

  check('save: corrupt numbers, ids and prototypes are made safe', () => {
    const bad = baseSave({
      name: '<Wren>\u0000Bad', level: '99.7', xp: 'oops', points: '3.5', gold: -50,
      hp: 'NaN', voice: 'x', stamina: 1e9,
      inv: { tonic: '4', bogus: 2, sword: -3, constructor: 1 },
      equip: { weapon: 'bogus', armor: 'tonic', off: 'sword', charm: 'sword' },
      skills: { bogus: 1, s_breath: 1, constructor: 1 },
      affinity: { lyra: '5' },
      world: { tod: 'x', day: -4, taken: { a: 'x', b: 2 }, cleared: null },
      meta: { playtime: 'x', kills: -1, deaths: 2 },
      lastLamp: { zone: 'reach', x: Infinity, y: -20 },
      zone: 'reach', x: Infinity, y: 'oops', companion: 'bogus', companionMode: 'sideways',
    });
    assert(loadSave(bad), 'load() returned false');
    eq(G.player.level, 60, 'level clamps to cap');
    eq(G.player.xp, 0, 'non-numeric xp');
    eq(G.player.points, 3, 'points floor and clamp');
    eq(G.player.gold, 0, 'negative gold');
    assert(Number.isFinite(G.player.hp) && G.player.hp === G.player.maxHp, 'NaN hp did not fall back to max');
    assert(Number.isFinite(G.player.voice) && G.player.voice === G.player.maxVoice, 'bad voice did not fall back to max');
    assert(G.player.stamina === G.player.maxStamina, 'absurd stamina was not clamped');
    eq(G.player.maxHp, C.CALLINGS.blade.hp + 59 * 7, 'level-60 hp pool');
    eq(G.inv.tonic, 4, 'numeric inventory string');
    assert(!('bogus' in G.inv) && !('sword' in G.inv), 'unknown or negative inventory survived');
    eq(G.equip.weapon, C.CALLINGS.blade.weapon, 'invalid weapon fell back');
    eq(G.equip.armor, C.CALLINGS.blade.armor, 'invalid armor fell back');
    assert(!G.equip.off && !G.equip.charm, 'invalid off-hand or charm survived');
    assert(G.skills.s_breath === 1 && !G.skills.bogus, 'skills were not filtered');
    eq(G.affinity.lyra, 5, 'numeric affinity string');
    eq(G.world.tod, .70, 'bad time of day');
    eq(G.world.day, 1, 'bad day');
    eq(G.world.taken.b, 2, 'numeric taken record');
    assert(!('a' in G.world.taken), 'bad taken record survived');
    eq([G.meta.playtime, G.meta.kills, G.meta.deaths], [0, 0, 2], 'meta sanitized');
    eq(G.lastLamp.zone, 'reach', 'last lamp zone');
    assert(Number.isFinite(G.lastLamp.x) && Number.isFinite(G.lastLamp.y), 'last lamp coordinates are not finite');
    eq(G.zoneKey, 'reach', 'current zone');
    assert(Number.isFinite(G.player.x) && Number.isFinite(G.player.y), 'current coordinates are not finite');
    assert(!G.companion, 'bogus companion survived');
    assert(!/[\u0000-\u001f]/.test(G.name), 'control character survived in the name');
    assert(/^#[0-9a-f]{3,8}$/i.test(G.look.skin), 'look color is not a hex color');
    return 'level ' + G.player.level + ', ' + G.inv.tonic + ' tonics, all ids finite';
  });

  check('save: Breath and Lamp skills survive a roundtrip', () => {
    R.newGame('BreathRoundtrip', 'cantor', {}, null);
    G.skills.s_breath = 1; G.skills.h_lamp = 1;
    G.player.maxVoice = C.CALLINGS.cantor.voice + 30;
    G.player.voice = G.player.maxVoice;
    const data = R.serialize();
    G.skills = {}; G.player.maxVoice = C.CALLINGS.cantor.voice;
    assert(R.restore(data), 'restore() returned false');
    eq(G.player.maxVoice, C.CALLINGS.cantor.voice + 30, 'Breath max voice after restore');
    assert(G.player.lamp === true, 'Lamp skill did not restore');
    return 'max voice ' + G.player.maxVoice + ', lamp lit';
  });

  check('save: a new chronicle clears transient story, lock and hound state', () => {
    R.newGame('BeforeReset', 'blade', {}, null);
    G.pendingStory = 3; G.pendingFinale = 2; G.houndWatch = { t: 4 };
    G.lockTarget = { name: 'stale' }; G.saveT = 14; G.gustOn = true; G.gustT = 4;
    G.stoneProgress = [1, 2]; G.battleIntro = 1; G.fade = 1; G.dialogue = { tree: 'stale' };
    G.travelTarget = { zoneKey: 'reach' }; G.bossBar = true; G.bossActive = true;
    R.newGame('AfterReset', 'blade', {}, null);
    eq([G.pendingStory, G.pendingFinale, G.houndWatch, G.lockTarget, G.travelTarget], [0, 0, null, null, null], 'story and lock state');
    eq([G.saveT, G.battleIntro, G.fade, G.dialogue, G.gustOn, G.gustT], [0, 0, 0, null, false, 0], 'timer and field state');
    eq(G.stoneProgress, [], 'stone sequence');
    assert(G.bossBar === false && G.bossActive === false, 'boss overlay survived a new chronicle');
    return 'transient state cleared';
  });

  check('companions: an unknown id cannot leave a stale companion', () => {
    R.newGame('CompanionReset', 'blade', {}, null);
    R.setCompanion('lyra');
    eq(G.companion && G.companion.id, 'lyra', 'companion was not created');
    R.setCompanion('not_a_companion');
    assert(G.companion === null, 'unknown companion left the previous one in place');
    return 'unknown id clears';
  });

  check('companions: a wait order survives a roundtrip', () => {
    R.newGame('CompanionWait', 'blade', {}, null);
    R.setCompanion('lyra');
    R.companionCommand('wait');
    eq(G.companion && G.companion.mode, 'wait', 'wait order did not take');
    G.companion.hp = 23; G.companion.voice = 11; G.companion.shield = 9; G.companion.cds.ability = 4;
    const data = R.serialize();
    eq(data.companionMode, 'wait', 'save did not record the wait order');
    R.newGame('CompanionReload', 'blade', {}, null);
    assert(R.restore(data), 'restore() returned false');
    eq(G.companion && G.companion.mode, 'wait', 'wait order was lost on load');
    eq([G.companion.hp, G.companion.voice, G.companion.shield, G.companion.cds.ability], [23, 11, 9, 4], 'companion combat state was lost on load');
    return 'companion mode and 23 hp / 11 voice / 9 shield / 4 cd restored';
  });

  await checkAsync('save: an in-flight travel cannot outlive a new chronicle', async () => {
    R.newGame('TravelBefore', 'blade', {}, null);
    R.travel('reach', 1900, 2620);
    R.newGame('TravelAfter', 'blade', {}, null);
    await wait(650);
    eq(G.zoneKey, 'oakhaven', 'travel landed in the new chronicle');
    assert(Math.abs(G.player.y - 1940) < 2, 'travel moved the new player to ' + G.player.y);
    return 'old travel timer cancelled';
  });

  await checkAsync('save: a new chronicle cancels a pending story callback', async () => {
    R.newGame('StoryBefore', 'blade', {}, null);
    R.g.startPart4();
    R.newGame('StoryAfter', 'blade', {}, null);
    await wait(1000);
    assert(G.dialogue === null, 'an old part-four arrival opened in the new chronicle');
    eq(G.zoneKey, 'oakhaven', 'old story travel landed in the new chronicle');
    return 'pending story and travel callbacks cancelled';
  });

  await checkAsync('save: an old intro card cannot overwrite a loaded zone', async () => {
    R.newGame('IntroBefore', 'blade', {}, null);
    const calls = [];
    const orig = UI.area;
    UI.area = (...a) => { calls.push(a); };
    R.loadZone('rootvault', 900, 1300, { snap: true });
    await wait(750);
    UI.area = orig;
    assert(!calls.some(a => a[0] === 'Oakhaven'), 'the new-game intro overwrote the loaded zone');
    return 'intro card did not fire after load';
  });

  check('field: a zone load clears the old lock target', () => {
    R.newGame('LockZone', 'blade', {}, null);
    R.loadZone('reach', 1900, 2620);
    G.lockTarget = { x: G.player.x + 10, y: G.player.y, dead: false, name: 'old' };
    G.houndWatch = { t: 5 }; G.lure = { t: 2 };
    R.loadZone('oakhaven', 1500, 1940);
    assert(G.lockTarget === null, 'lock target from the previous zone survived');
    assert(G.houndWatch === null && G.lure === null, 'hound watch or lure survived the zone');
    return 'zone state replaced';
  });

  check('progression: Deep Breath speeds voice recovery', () => {
    R.newGame('SlowBreath', 'cantor', {}, null);
    G.skills = {}; G.player.voice = 0;
    R.update(.5);
    const slow = G.player.voice;
    R.newGame('FastBreath', 'cantor', {}, null);
    G.skills.s_breath = 1; G.player.maxVoice += 30; G.player.voice = 0;
    R.update(.5);
    const fast = G.player.voice;
    assert(fast > slow * 1.3, 'recovery did not speed up: ' + slow + ' vs ' + fast);
    return '0.5 s recovery ' + slow.toFixed(2) + ' -> ' + fast.toFixed(2);
  });

  check('skills: Lantern-Keeper reveals hidden caches', () => {
    R.newGame('LampCache', 'quarry', {}, null);
    R.loadZone('reach', 2590, 1920);
    const cache = G.zone.interact.find(it => it.kind === 'pickup' && it.hidden);
    assert(cache, 'the Reach has no hidden cache');
    const drawn = R.pickupDraws().some(p => p.x === cache.x && p.y === cache.y);
    assert(!drawn, 'hidden cache was drawn without Lantern-Keeper');
    G.player.x = cache.x; G.player.y = cache.y;
    const before = R.interactTarget();
    assert(!before || !before.hidden, 'hidden cache was interactable without Lantern-Keeper');
    G.skills.h_lamp = 1;
    assert(R.pickupDraws().some(p => p.x === cache.x && p.y === cache.y), 'lamp did not reveal the cache');
    const after = R.interactTarget();
    assert(after && after.hidden, 'lamp did not expose the cache to interaction');
    return 'cache revealed at ' + cache.x + ',' + cache.y;
  });

  check('ui: every RES.UI method called by the game exists', () => {
    const names = ['ambient', 'area', 'battleCommand', 'battleDefeat', 'battleEnd', 'battleItemMenu', 'battleRefresh', 'battleSongMenu', 'battleStart', 'battleTargeting', 'battleVictory', 'boss', 'cinema', 'closeDialogue', 'closeSap', 'closeSongs', 'death', 'ending', 'fade', 'open', 'openDialogue', 'refreshHUD', 'sapChoice', 'startPlay', 'toast'];
    const missing = names.filter(n => typeof UI[n] !== 'function');
    assert(missing.length === 0, 'missing UI methods: ' + missing.join(', '));
    return names.length + ' methods present';
  });

  check('boss: wake clears the boss overlay and retry lock', () => {
    R.newGame('BossWake', 'blade', {}, null);
    R.loadZone('rootvault', 900, 1300, { snap: true });
    G.boss = { name: 'Test Golem', hp: 0, maxHp: 100, dead: true };
    G.bossActive = true; G.bossBar = true;
    R.wake();
    assert(G.boss === null && G.bossActive === false && G.bossBar === false, 'wake left boss state behind');
    R.update(.1);
    return 'boss state cleared on wake';
  });

  await checkAsync('save: travel cancels pending story and finale beats', async () => {
    R.newGame('PendingTravel', 'blade', {}, null);
    G.pendingStory = 2; G.pendingFinale = 2; G.flags.next_story = 'pumps';
    R.travel('reach', 1900, 2620);
    eq([G.pendingStory, G.pendingFinale, G.flags.next_story], [0, 0, null], 'pending beats survived travel start');
    await wait(500);
    R.update(3);
    assert(G.dialogue === null, 'a pending beat opened in the destination');
    eq(G.zoneKey, 'reach', 'travel did not land');
    return 'pending story and finale cancelled';
  });

  // ---------------------------------------------------------------- progression
  check('progression: level cap is 60', () => {
    R.newGame('Cap', 'blade', {}, null);
    R.addXp(1000000);
    assert(G.player.level === 60, 'a huge XP grant reached level ' + G.player.level + ', expected 60');
    const points = G.player.points;
    R.addXp(1000000);
    assert(G.player.level === 60, 'XP past the cap reached level ' + G.player.level);
    assert(G.player.points === points, 'XP past the cap granted another skill point');
    assert(R.xpNeed(60) > 0, 'the level-60 threshold is missing');
    return 'level 60 held; points ' + points;
  });

  check('progression: one skill point per level', () => {
    R.newGame('Points', 'blade', {}, null);
    const p = G.player;
    const startingPoints = p.points;
    for (let lvl = 1; lvl < 60; lvl++) {
      const need = R.xpNeed(lvl);
      assert(need === 60 + (lvl - 1) * 42, 'XP threshold changed at level ' + lvl + ': ' + need);
      const before = p.points;
      R.addXp(need);
      assert(p.level === lvl + 1, 'exact threshold moved level ' + lvl + ' to ' + p.level);
      assert(p.points === before + 1, 'level ' + p.level + ' granted ' + (p.points - before) + ' points');
    }
    assert(p.points === startingPoints + 59, 'level 60 has ' + p.points + ' points, expected ' + (startingPoints + 59));
    return 'levels 1-60, points ' + startingPoints + ' -> ' + p.points;
  });

  check('callings: roles, tradeoffs and party auras are authored', () => {
    const roles = new Set(), problems = [];
    for (const [id, call] of Object.entries(C.CALLINGS)) {
      if (!call.role || roles.has(call.role)) problems.push(id + ' has a missing or duplicate role');
      roles.add(call.role);
      for (const field of ['pros', 'cons', 'party']) {
        if (!call[field] || String(call[field]).trim().length < 8) problems.push(id + ' has no useful ' + field);
      }
      if (!/party|companion|whole party|allies/i.test(call.party || '')) problems.push(id + ' party text names no party effect');
    }
    assert(problems.length === 0, problems.join('; '));
    return Object.keys(C.CALLINGS).length + ' roles: ' + [...roles].join(', ');
  });

  check('callings: party auras change the battle line', () => {
    const problems = [];
    const auraBattle = (calling, prep) => {
      G.battle = null; G.enemies.length = 0; G.boss = null; G.bossActive = false; G.bossBar = false; G.mode = 'play';
      R.newGame('Aura ' + calling, calling, {}, null);
      if (prep) prep();
      G.battle = null; G.enemies.length = 0; G.mode = 'play';
      R.startBattle([{ type: 'hound', hp: 70, maxHp: 70, name: 'Cacophony Hound', scale: 1, seed: 0, alive: true, dead: false }], {});
      return G.battle;
    };
    const bBlade = auraBattle('blade', () => R.setCompanion('lyra'));
    const comp = bBlade.party.find(c => c.role === 'companion');
    if (!comp) problems.push('Glass-Hand battle has no companion');
    else {
      comp.maxHp = 1000; comp.hp = 1000;
      R.battleDamage(comp, 100, false);
      if (comp.hp !== 912) problems.push('Vanguard companion took ' + (1000 - comp.hp) + ', expected 88');
    }

    const bQuarry = auraBattle('quarry');
    const qp = bQuarry.party.find(c => c.isPlayer);
    qp.maxHp = 1000; qp.hp = 1000;
    R.battleDamage(qp, 100, false);
    if (qp.hp !== 908) problems.push('Underpin player took ' + (1000 - qp.hp) + ', expected 92');

    const bCantor = auraBattle('cantor');
    const cp = bCantor.party.find(c => c.isPlayer);
    cp.maxHp = 1000; cp.hp = 1;
    R.battleHeal(cp, 100, '#b6e59a');
    if (cp.hp !== 116) problems.push('Refrain healed ' + (cp.hp - 1) + ', expected 115');

    const bCorsair = auraBattle('corsair');
    const xp = bCorsair.party.find(c => c.isPlayer);
    const base = Math.round(86 + C.CALLINGS.corsair.speed * 24);
    if (xp.spd !== base + 8) problems.push('Boarding Step gave speed ' + (xp.spd - base) + ', expected 8');
    G.battle = null; G.enemies.length = 0; G.mode = 'play';

    assert(problems.length === 0, problems.join('; '));
    return 'Vanguard 88, Underpin 92, Refrain 115, Boarding Step +8';
  });

  check('progression: each calling starts with its free node and one point', () => {
    const starting = {
      blade: 'b_edge', cantor: 's_tending', corsair: 'h_nine',
      archivist: 's_name', penitent: 'b_guard', quarry: 'h_second',
    };
    const callings = Object.keys(starting);
    eq(Object.keys(C.CALLINGS).sort(), callings.slice().sort(), 'calling set');
    const problems = [];
    for (const calling of callings) {
      R.newGame('Start ' + calling, calling, {}, null);
      const expected = starting[calling];
      if (!C.SKILLS[expected]) problems.push(calling + ' points at missing skill ' + expected);
      if (JSON.stringify(Object.keys(G.skills).sort()) !== JSON.stringify([expected])) problems.push(calling + ' starts with ' + JSON.stringify(Object.keys(G.skills)));
      if (JSON.stringify(C.CALLINGS[calling].skills) !== JSON.stringify([expected])) problems.push(calling + ' data lists ' + JSON.stringify(C.CALLINGS[calling].skills));
      if (G.player.points !== 1) problems.push(calling + ' starts with ' + G.player.points + ' points');
    }
    assert(problems.length === 0, problems.join('; '));
    return callings.length + ' callings: ' + callings.map(c => starting[c]).join(', ');
  });

  check('progression: every skill requires its path prerequisite', () => {
    R.newGame('Paths', 'cantor', {}, null);
    const problems = [];
    for (const [id, s] of Object.entries(C.SKILLS)) {
      const cost = C.skillCost(id);
      const parents = (s.req || []).concat(s.reqAny ? [s.reqAny[0]] : []);
      G.skills = {};
      G.player.points = 10;
      const learnedWithout = R.learnSkill(id);
      if (parents.length) {
        if (learnedWithout) problems.push(id + ' was learned without ' + parents.join(', '));
        if (G.skills[id]) problems.push(id + ' survived a missing prerequisite');
        if (G.player.points !== 10) problems.push(id + ' spent a point on a refused skill');
      } else if (!learnedWithout || !G.skills[id]) {
        problems.push(id + ' was refused despite having no prerequisite');
      }

      G.skills = {};
      for (const req of parents) G.skills[req] = 1;
      G.player.points = 20;
      const learnedWith = R.learnSkill(id);
      if (!learnedWith) problems.push(id + ' was refused with ' + (parents.join(', ') || 'no prerequisite'));
      if (!G.skills[id]) problems.push(id + ' was not recorded after being learned');
      if (G.player.points !== 20 - cost) problems.push(id + ' charged ' + (20 - G.player.points) + ' points, expected ' + cost);
    }
    assert(problems.length === 0, problems.join('; '));
    return Object.keys(C.SKILLS).length + ' nodes checked';
  });

  check('progression: level 60 cannot fill every skill path', () => {
    const nodes = Object.keys(C.SKILLS);
    const totalCost = nodes.reduce((sum, id) => sum + C.skillCost(id), 0);
    assert(totalCost === 105, 'full tree costs ' + totalCost + ' points, expected 105');
    assert(nodes.length === 39, 'tree has ' + nodes.length + ' nodes, expected 39');
    const route = ['blade', 'song', 'hedge'].reduce((sum, branch) => sum + Object.keys(C.SKILLS)
      .filter(id => C.SKILLS[id].branch === branch && !C.SKILLS[id].alt)
      .reduce((n, id) => n + C.skillCost(id), 0), 0);
    assert(route === 66, 'one route through all three paths costs ' + route + ', expected 66');
    const problems = [];
    for (const [calling, call] of Object.entries(C.CALLINGS)) {
      const free = (call.skills || []).reduce((sum, id) => sum + C.skillCost(id), 0);
      if (route - free <= 61) problems.push(calling + ' can still take every tier at 61 points');
    }
    assert(problems.length === 0, problems.join('; '));
    const attempt = points => {
      R.newGame('CapTree', 'blade', {}, null);
      G.player.points = points;
      const order = nodes.slice().sort((a, b) => C.SKILLS[a].tier - C.SKILLS[b].tier);
      for (const id of order) {
        if (!G.skills[id]) R.learnSkill(id);
      }
      return { learned: Object.keys(G.skills).length, left: G.player.points };
    };
    const at60 = attempt(60), at61 = attempt(61);
    assert(at60.learned < nodes.length, 'level 60 filled all ' + at60.learned + ' nodes');
    assert(at61.learned < nodes.length, 'level 61 filled all ' + at61.learned + ' nodes');
    return 'tree ' + totalCost + ', route ' + route + '; 60/61 points learned ' + at60.learned + '/' + at61.learned + ' nodes';
  });

  check('progression: a fork choice closes its sibling', () => {
    const pairs = [];
    for (const [id, s] of Object.entries(C.SKILLS)) {
      for (const other of s.excludes || []) if (id < other) pairs.push([id, other]);
    }
    assert(pairs.length === 12, 'found ' + pairs.length + ' fork pairs, expected 12');
    const problems = [];
    for (const [first, second] of pairs) {
      const s = C.SKILLS[first];
      R.newGame('Fork', 'blade', {}, null);
      G.skills = {};
      for (const req of (s.req || []).concat(s.reqAny || [])) G.skills[req] = 1;
      G.player.points = 50;
      if (!R.learnSkill(first)) { problems.push(first + ' could not be learned'); continue; }
      const left = G.player.points;
      if (R.learnSkill(second)) problems.push(second + ' was learned after ' + first);
      if (G.skills[second]) problems.push(second + ' was recorded after ' + first);
      if (G.player.points !== left) problems.push(second + ' spent points after being closed');
      if (C.skillClosedBy(second, G.skills) !== first) problems.push(second + ' does not report ' + first + ' as its closer');
    }
    assert(problems.length === 0, problems.join('; '));
    return pairs.length + ' forks close cleanly';
  });

  check('progression: the sap choice grants one optional point', () => {
    R.newGame('SapBurn', 'blade', {}, null);
    const burnPoints = G.player.points;
    R.giveItem('sap_list', 1);
    R.resolveSap('burn');
    assert(G.player.points === burnPoints + 1, 'burning the list granted ' + (G.player.points - burnPoints) + ' points');
    assert(G.flags.sap_burned === 1, 'the burn choice did not set its flag');
    assert(!R.hasItem('sap_list'), 'the burned list stayed in the pack');
    R.resolveSap('burn');
    assert(G.player.points === burnPoints + 1, 'a second resolve granted another point');

    R.newGame('SapGive', 'blade', {}, null);
    const givePoints = G.player.points, giveGold = G.player.gold;
    R.giveItem('sap_list', 1);
    R.resolveSap('give');
    assert(G.player.points === givePoints, 'the give choice granted a skill point');
    assert(G.player.gold === giveGold + 80, 'the give choice paid ' + (G.player.gold - giveGold) + ' gold');
    assert(G.flags.sap_given === 1, 'the give choice did not set its flag');
    return 'burn +1 point (once), give +80 gold instead';
  });

  // ---------------------------------------------------------------- combat
  check('combat: boss battles keep each authored HP pool at level 1', () => {
    const pools = [
      { name: 'Aegis Sentinel', zone: 'grove', start: 'startAegis', hp: 560 },
      { name: 'Steam Golems', zone: 'rootvault', start: 'startGolems', hp: 620, minion: 240 },
      { name: 'Phantom Weaver', zone: 'grove', start: 'startWeaver', hp: 700 },
      { name: 'The Wearer', zone: 'mausoleum', start: 'startWearer', hp: 880 },
    ];
    const problems = [];
    const fought = [];
    // newGame() resets bossActive but not a live battle, so every start must
    // tear the previous fight down before the next boss can begin.
    const clearBattle = () => {
      G.battle = null; G.boss = null; G.bossActive = false; G.bossBar = false;
      G.enemies.length = 0; G.mode = 'play';
      try { UI.battleEnd(); UI.cinema(false); } catch (err) { /* renderer cleanup is optional */ }
    };
    for (const boss of pools) {
      R.newGame('Bosshp', 'blade', {}, null);
      const zone = C.ZONES[boss.zone];
      R.loadZone(boss.zone, zone.entry[0], zone.entry[1]);
      try {
        R.g[boss.start]();
      } catch (err) {
        problems.push(boss.name + ' threw: ' + (err && err.message ? err.message : err));
        clearBattle();
        continue;
      }
      if (G.player.level !== 1) problems.push(boss.name + ' started at level ' + G.player.level);
      const foe = G.battle && G.battle.foes.find(f => f.boss);
      if (!foe) {
        problems.push(boss.name + ' did not start a boss battle');
        clearBattle();
        continue;
      }
      fought.push(foe.hp);
      if (foe.hp !== boss.hp || foe.maxHp !== boss.hp) {
        problems.push(boss.name + ' battle HP ' + foe.hp + '/' + foe.maxHp + ', expected ' + boss.hp);
      }
      if (!foe.worldRef || foe.worldRef.maxHp !== boss.hp) {
        problems.push(boss.name + ' authored HP ' + (foe.worldRef && foe.worldRef.maxHp) + ', expected ' + boss.hp);
      }
      if (boss.minion != null) {
        const minion = G.battle.foes.find(f => !f.boss && f.type === 'golem');
        if (!minion) problems.push('Steam Golems minion missing');
        else if (minion.hp !== boss.minion) problems.push('Steam Golems minion HP ' + minion.hp + ', expected ' + boss.minion);
      }
      clearBattle();
    }
    assert(problems.length === 0, problems.join('; '));
    assert(new Set(fought).size === pools.length, 'boss pools are not distinct: ' + fought.join(' / '));
    return fought.join(' / ') + ' at level 1';
  });

  check('difficulty: Story, Standard and Hard scale enemy and boss numbers', () => {
    const wipe = () => {
      G.battle = null; G.boss = null; G.bossActive = false; G.bossBar = false; G.bossRetry = null;
      G.enemies.length = 0; G.mode = 'play';
      try { UI.battleEnd(); UI.cinema(false); } catch (err) { /* renderer cleanup is optional */ }
    };
    const hound = () => ({ type: 'hound', hp: 70, maxHp: 70, name: 'Cacophony Hound', scale: 1, seed: 0, alive: true, dead: false });
    const houndStats = diff => {
      wipe(); R.setDifficulty(diff); R.newGame('Diff ' + diff, 'blade', {}, null);
      R.loadZone('reach', C.ZONES.reach.entry[0], C.ZONES.reach.entry[1]);
      const worldHound = G.enemies.find(e => e.type === 'hound');
      assert(worldHound, diff + ' did not load a hound');
      wipe(); R.startBattle([hound()], {});
      assert(G.battle && G.battle.foes[0], diff + ' did not start a hound battle');
      return { hp: worldHound.maxHp, atk: G.battle.foes[0].atk };
    };
    const bossPools = [
      { id: 'aegis', zone: 'grove', start: 'startAegis', hp: [476, 560, 672], atk: [26, 33, 41] },
      { id: 'golems', zone: 'rootvault', start: 'startGolems', hp: [527, 620, 744], atk: [26, 33, 41], minion: [192, 240, 300] },
      { id: 'weaver', zone: 'grove', start: 'startWeaver', hp: [595, 700, 840], atk: [30, 38, 47] },
      { id: 'wearer', zone: 'mausoleum', start: 'startWearer', hp: [748, 880, 1056], atk: [30, 38, 47] },
    ];
    const diffs = ['story', 'standard', 'hard'];
    const houndExpected = { hp: [56, 70, 88], atk: [8, 11, 13] };
    const seen = [];
    for (let i = 0; i < diffs.length; i++) {
      const h = houndStats(diffs[i]);
      eq([h.hp, h.atk], [houndExpected.hp[i], houndExpected.atk[i]], diffs[i] + ' hound numbers');
      seen.push(diffs[i] + ' hound ' + h.hp + '/' + h.atk);
      for (const boss of bossPools) {
        wipe(); R.setDifficulty(diffs[i]); R.newGame('Boss ' + diffs[i], 'blade', {}, null);
        const zone = C.ZONES[boss.zone];
        R.loadZone(boss.zone, zone.entry[0], zone.entry[1]);
        R.g[boss.start]();
        const battle = G.battle;
        assert(battle && battle.boss, diffs[i] + ' ' + boss.id + ' did not start');
        const foe = battle.foes.find(f => f.boss);
        assert(foe, diffs[i] + ' ' + boss.id + ' has no boss foe');
        eq(foe.maxHp, boss.hp[i], diffs[i] + ' ' + boss.id + ' boss HP');
        eq(foe.atk, boss.atk[i], diffs[i] + ' ' + boss.id + ' boss damage');
        if (boss.minion) {
          const minion = battle.foes.find(f => !f.boss && f.type === 'golem');
          assert(minion, diffs[i] + ' Steam Golems minion missing');
          eq(minion.maxHp, boss.minion[i], diffs[i] + ' Steam Golems minion HP');
        }
        seen.push(diffs[i] + ' ' + boss.id + ' ' + foe.maxHp + '/' + foe.atk);
      }
    }
    // A setting changed after a room is already on screen must reach the next
    // contact, not leave that enemy at the old pool.
    wipe(); R.setDifficulty('standard'); R.newGame('Diff changed', 'blade', {}, null);
    R.loadZone('reach', C.ZONES.reach.entry[0], C.ZONES.reach.entry[1]);
    const laterHound = G.enemies.find(e => e.type === 'hound');
    assert(laterHound, 'changed-difficulty hound did not load');
    R.setDifficulty('hard'); R.startBattle([laterHound], {});
    assert(G.battle && G.battle.foes[0].maxHp === 88 && G.battle.foes[0].atk === 13,
      'hard change did not reach the already-spawned hound: ' + (G.battle && G.battle.foes[0].maxHp) + '/' + (G.battle && G.battle.foes[0].atk));
    seen.push('changed before contact ' + G.battle.foes[0].maxHp + '/' + G.battle.foes[0].atk);

    const fieldLoss = (diff, boss) => {
      wipe(); R.setDifficulty(diff); R.newGame('Field ' + diff, 'blade', {}, null);
      const p = G.player; p.hp = p.maxHp = 1000; p.ward = 0; p.shield = 0; p.guarding = false; p.dodging = 0;
      const before = p.hp;
      R.damagePlayer(100, { source: { kind: 'enemy', type: 'hound', boss: !!boss } });
      return before - p.hp;
    };
    const storyField = fieldLoss('story', false), standardField = fieldLoss('standard', false), hardField = fieldLoss('hard', false);
    const storyBossField = fieldLoss('story', true), standardBossField = fieldLoss('standard', true), hardBossField = fieldLoss('hard', true);
    assert(storyField < standardField && standardField < hardField, 'field enemy damage did not rise with difficulty');
    assert(storyBossField < standardBossField && standardBossField < hardBossField, 'field boss damage did not rise with difficulty');
    assert(Math.abs(storyField / standardField - .75) < .02, 'Story field hit was not about 75% of Standard');
    assert(Math.abs(hardField / standardField - 1.2) < .02, 'Hard field hit was not about 120% of Standard');
    assert(Math.abs(storyBossField / standardBossField - .8) < .02, 'Story boss field hit was not about 80% of Standard');
    assert(Math.abs(hardBossField / standardBossField - 1.25) < .02, 'Hard boss field hit was not about 125% of Standard');
    seen.push('field ' + storyField + '/' + standardField + '/' + hardField + ' boss ' + storyBossField + '/' + standardBossField + '/' + hardBossField);

    wipe(); R.setDifficulty('hard'); R.newGame('DiffCode', 'blade', {}, null);
    const code = R.exportCode();
    assert(code, 'difficulty chronicle did not export');
    R.setDifficulty('story');
    assert(R.importCode(code), 'difficulty chronicle did not import');
    eq(G.difficulty, 'hard', 'Chronicle Code difficulty');
    seen.push('code kept hard');

    assert(R.setDifficulty('invented') === 'standard', 'unknown difficulty did not fall back to standard');
    R.setDifficulty('standard'); wipe();
    return seen.join('; ');
  });

  check('boss: every boss can be retried in place without a reload', () => {
    const bosses = [
      { name: 'Aegis Sentinel', zone: 'grove', start: 'startAegis' },
      { name: 'Steam Golems', zone: 'rootvault', start: 'startGolems' },
      { name: 'Phantom Weaver', zone: 'grove', start: 'startWeaver' },
      { name: 'The Wearer', zone: 'mausoleum', start: 'startWearer' },
    ];
    const wipe = () => {
      G.battle = null; G.boss = null; G.bossActive = false; G.bossBar = false; G.bossRetry = null;
      G.enemies.length = 0; G.mode = 'play';
      try { UI.battleEnd(); UI.cinema(false); } catch (err) { /* renderer cleanup is optional */ }
    };
    const results = [];
    for (const boss of bosses) {
      wipe();
      R.setDifficulty('standard');
      R.newGame('Retry ' + boss.start, 'blade', {}, null);
      const zone = C.ZONES[boss.zone];
      R.loadZone(boss.zone, zone.entry[0], zone.entry[1]);
      if (boss.start === 'startGolems') G.flags.casing_braced = 1;
      if (boss.start === 'startWearer') { G.flags.coda_score = 1; G.flags.lamps_ward = 1; }
      R.g[boss.start]();
      const first = G.battle;
      const oldBattle = first;
      assert(first && first.boss, boss.name + ' did not open a boss battle');
      const firstFoe = first.foes.find(f => f.boss);
      const worldRef = firstFoe && firstFoe.worldRef;
      assert(worldRef, boss.name + ' battle has no world reference');
      if (boss.start === 'startGolems') {
        const late = first.foes.find(f => !f.boss);
        assert(late && late.stagger === 1, boss.name + ' initial braced opening is missing');
      }
      if (boss.start === 'startWearer') {
        assert(first.party.every(c => (c.shield || 0) >= 20), boss.name + ' initial coda ward is missing');
        assert(firstFoe.burnTurns === 3 && firstFoe.burnDmg === 6, boss.name + ' initial lamp burn is missing');
      }
      const player = first.party.find(c => c.isPlayer);
      assert(player, boss.name + ' battle has no player');
      G.player.hp = 1; G.player.voice = 0;
      player.hp = 1;
      R.battleDefeat(first);
      assert(first.phase === 'defeat', boss.name + ' did not enter defeat');
      assert(R.canRetryBoss(), boss.name + ' did not offer a retry');
      assert(G.bossRetry && G.bossRetry.group.includes(worldRef), boss.name + ' retry lost the world boss');
      for (let i = 0; i < 90 && G.mode === 'battle'; i++) R.update(.1);
      assert(G.mode === 'dead' && G.player.dead, boss.name + ' did not reach the death screen');
      assert(R.retryBoss(), boss.name + ' retry refused');
      assert(G.battle && G.battle !== oldBattle, boss.name + ' did not open a fresh battle');
      assert(G.mode === 'battle' && !R.canRetryBoss(), boss.name + ' retry did not become the live fight');
      const foe = G.battle.foes.find(f => f.boss);
      assert(foe && foe.worldRef === worldRef, boss.name + ' retry used a different boss');
      eq([foe.hp, foe.maxHp], [worldRef.maxHp, worldRef.maxHp], boss.name + ' retry boss pool');
      if (boss.start === 'startGolems') {
        const late = G.battle.foes.find(f => !f.boss);
        assert(late && late.stagger === 1, boss.name + ' retry lost the braced opening');
      }
      if (boss.start === 'startWearer') {
        assert(G.battle.party.every(c => (c.shield || 0) >= 20), boss.name + ' retry lost the coda ward');
        assert(foe.burnTurns === 3 && foe.burnDmg === 6, boss.name + ' retry lost the lamp burn');
      }
      const freshPlayer = G.battle.party.find(c => c.isPlayer);
      assert(freshPlayer && freshPlayer.hp === freshPlayer.maxHp, boss.name + ' retry did not heal the player');
      assert(G.player.hp === G.player.maxHp && G.player.voice === G.player.maxVoice, boss.name + ' retry did not restore the chronicle body');
      results.push(boss.name + ' ' + G.battle.foes.length + ' foes');
    }
    // A boss wipe keeps the retry instead of letting field Unbroken revive the
    // player. Resting at a lamp clears both the offer and the boss overlay.
    wipe();
    R.setDifficulty('standard');
    R.newGame('UnbrokenRetry', 'blade', {}, null);
    R.loadZone('rootvault', C.ZONES.rootvault.entry[0], C.ZONES.rootvault.entry[1]);
    G.skills.b_unbroken = 1; G.player.usedUnbroken = 0;
    R.g.startGolems();
    assert(G.battle && G.battle.boss, 'Unbroken scenario did not start a boss');
    R.battleDefeat(G.battle);
    for (let i = 0; i < 90 && G.mode === 'battle'; i++) R.update(.1);
    assert(G.player.dead && R.canRetryBoss(), 'boss defeat let Unbroken replace the retry path');
    assert(R.retryBoss(), 'boss retry failed after Unbroken was available');
    wipe();
    G.bossRetry = { group: [{ boss: true }], bossKind: 'golems', zone: G.zoneKey };
    assert(R.canRetryBoss(), 'rest scenario did not arm the retry');
    const lamp = C.ZONES.rootvault.lamp;
    R.restAt({ x: lamp[0], y: lamp[1] });
    assert(!R.canRetryBoss() && G.bossRetry === null, 'rest left a boss retry armed');
    assert(!G.bossActive && !G.bossBar && G.boss === null, 'rest left the boss overlay state behind');
    results.push('boss retry beats field Unbroken; rest clears retry and overlay');
    wipe();
    assert(!R.canRetryBoss(), 'retry outlived the boss rooms');
    return results.join('; ');
  });

  // ---------------------------------------------------------------- battle moves
  // Deterministic command-battle checks. They drive the real API instead of the
  // renderer: start a battle, hand the player their turn, pick a command, then
  // pump update() until the action resolves. Math.random is pinned per check.
  const hound = () => ({ type: 'hound', hp: 70, maxHp: 70, name: 'Cacophony Hound', scale: 1, seed: 0, alive: true, dead: false });
  const clearBattle = () => {
    G.battle = null; G.enemies.length = 0; G.boss = null; G.bossActive = false; G.bossBar = false; G.mode = 'play';
  };
  const openBattle = (calling, count, prep) => {
    clearBattle();
    R.newGame('Combat', calling, {}, null);
    if (prep) prep();
    clearBattle();
    R.startBattle(Array.from({ length: count || 3 }, hound), {});
    assert(G.battle, 'battle did not start for ' + calling);
    return G.battle;
  };
  const playerTurn = b => {
    const p = b.party.find(c => c.isPlayer);
    assert(p && p.alive, 'player is not in the line');
    b.phase = 'command'; b.active = p; b.pending = null; b.t = 0;
    return p;
  };
  const resolveAnim = b => {
    for (let i = 0; i < 180 && b.anim; i++) R.update(1 / 60);
    assert(!b.anim, 'battle action never resolved');
  };
  const pump = (b, seconds) => {
    for (let t = 0; t < seconds && G.battle; t += 1 / 60) R.update(1 / 60);
  };
  const forceEnemyTurn = b => {
    const foe = b.foes.find(f => f.alive);
    b.queue = [foe]; b.turn = 0; b.phase = 'between'; b.t = .5;
    b.active = null; b.anim = null; b.pending = null;
    return foe;
  };
  const pinned = fn => {
    const original = Math.random;
    Math.random = () => .5;
    try { return fn(); } finally { Math.random = original; }
  };

  check('combat: Glass Cut takes a target and deals damage', () => pinned(() => {
    const b = openBattle('blade', 1);
    const p = playerTurn(b);
    const foe = b.foes[0];
    const before = foe.hp;
    R.battleCommand('ability');
    assert(b.pending && b.pending.kind === 'ability', 'Glass Cut never asked for a target');
    R.battleTarget(foe.id);
    assert(b.anim && b.anim.action.target === foe, 'Glass Cut action carries no target');
    resolveAnim(b);
    assert(foe.hp < before, 'Glass Cut dealt no damage (foe still at ' + foe.hp + '/' + foe.maxHp + ')');
    clearBattle();
    return 'dealt ' + (before - foe.hp) + ' for ' + (p.maxVoice - p.voice) + ' voice';
  }));

  check('combat: each calling ability targets, pays and rests', () => pinned(() => {
    const cases = [
      { calling: 'blade', name: 'Glass Cut', target: true, voice: 9 },
      { calling: 'cantor', name: 'Tending Chorus', target: false, voice: 14, heal: true },
      { calling: 'corsair', name: 'Riposte', target: true, voice: 8 },
      { calling: 'archivist', name: 'Read the Name', target: true, voice: 10 },
      { calling: 'penitent', name: 'Glass-Fire', target: true, voice: 12 },
      { calling: 'quarry', name: 'Quarry Blow', target: true, voice: 8 },
    ];
    const problems = [];
    const spent = [];
    for (const c of cases) {
      const b = openBattle(c.calling, 3, () => { if (c.heal) G.player.hp = 50; });
      const p = playerTurn(b);
      const foe = b.foes[0];
      const hp0 = foe.hp, voice0 = p.voice;
      R.battleCommand('ability');
      if (c.target) {
        if (!b.pending || b.pending.kind !== 'ability') { problems.push(c.name + ' never asked for a target'); clearBattle(); continue; }
        R.battleTarget(foe.id);
      } else if (b.pending) { problems.push(c.name + ' asked for a target it does not need'); clearBattle(); continue; }
      resolveAnim(b);
      const paid = voice0 - p.voice;
      if (paid !== c.voice) problems.push(c.name + ' paid ' + paid + ' voice, expected ' + c.voice);
      if (!(p.abilityCd > 0)) problems.push(c.name + ' set no rest');
      if (c.heal) { if (!(p.hp > 50)) problems.push(c.name + ' did not heal'); }
      else if (!(foe.hp < hp0)) problems.push(c.name + ' dealt no damage');
      spent.push(c.name + ' ' + paid);
      b.phase = 'command'; b.active = p; b.pending = null; b.anim = null;
      R.battleCommand('ability');
      if (b.anim || b.pending) problems.push(c.name + ' ignored its rest');
      clearBattle();
    }
    assert(problems.length === 0, problems.join('; '));
    return spent.join(', ');
  }));

  check('combat: Corsair starts with a real pistol', () => pinned(() => {
    clearBattle();
    R.newGame('Pistol', 'corsair', {}, null);
    const it = C.ITEMS[G.equip.weapon];
    assert(it && it.kind === 'weapon', 'Corsair weapon "' + G.equip.weapon + '" is not a weapon item');
    assert(G.equip.weapon !== 'sword', 'Corsair still falls back to the Short Sword');
    const w = R.weaponDef();
    assert(w.dmg > 0 && w.reach > 0, 'pistol has no damage or reach');
    R.startBattle([hound()], {});
    const p = G.battle.party.find(c => c.isPlayer);
    const expected = Math.round(w.dmg * 1.35 + p.level * 2.4);
    assert(p.atk === expected, 'battle ATK ' + p.atk + ', expected ' + expected + ' from ' + w.name);
    clearBattle();
    return w.name + ' ' + w.dmg + ' dmg / ' + w.reach + ' reach';
  }));

  check('combat: Weaver thread phase raises a boss shield', () => pinned(() => {
    clearBattle();
    R.newGame('Loom', 'blade', {}, null);
    G.flags.boss_kind = 'weaver';
    R.startBattle([{ type: 'wearer', hp: 700, maxHp: 700, name: 'The Phantom Weaver', boss: true, scale: 1, seed: 0, alive: true, dead: false }], { boss: true });
    const b = G.battle;
    const boss = b.foes.find(f => f.boss);
    assert(boss, 'Weaver did not enter the line');
    boss.hp = Math.floor(boss.maxHp * .6);
    b.phase = 'think'; b.active = boss; boss.action = null; b.t = 0;
    pump(b, .8);
    assert(b.bossPhase === 'threads', 'phase is "' + b.bossPhase + '", not threads');
    assert(b.foes.filter(f => f.thread && f.alive).length === 2, 'threads did not spawn');
    assert(boss.bossShield === 1, 'the Weaver has no shield while the threads stand');
    clearBattle();
    return 'shield 1, 2 threads';
  }));

  check('combat: stagger costs a foe its turn', () => pinned(() => {
    const b = openBattle('blade', 3);
    const foe = b.foes[0];
    const hp0 = b.party[0].hp;
    foe.stagger = 1;
    b.queue = [foe]; b.turn = 0; b.phase = 'between'; b.t = .5; b.active = null;
    pump(b, .1);
    assert(b.phase === 'stagger', 'stagger did not take the foe\'s turn');
    pump(b, .6);
    assert(foe.stagger === 0, 'stagger counter was not consumed');
    assert(b.party[0].hp === hp0, 'the staggered foe still attacked');
    assert(b.log.some(line => /staggered/.test(line)), 'no stagger line in the log');
    clearBattle();
    return 'turn skipped';
  }));

  check('combat: guard contracts match the printed skills', () => pinned(() => {
    const plain = openBattle('blade', 3);
    const p1 = playerTurn(plain);
    R.battleCommand('guard');
    resolveAnim(plain);
    const plainGuard = p1.guard;
    clearBattle();
    const iron = openBattle('penitent', 3);
    const p2 = playerTurn(iron);
    assert(G.skills.b_guard, 'Penitent did not start with Iron Guard');
    R.battleCommand('guard');
    resolveAnim(iron);
    const ironGuard = p2.guard;
    assert(plainGuard === 1, 'plain guard set ' + plainGuard + ', expected 1');
    assert(ironGuard === 2, 'Iron Guard set ' + ironGuard + ', expected 2');
    clearBattle();
    return 'plain 1, Iron Guard 2';
  }));

  check('combat: Cantor\'s Grace soaks field damage', () => pinned(() => {
    clearBattle();
    R.newGame('Grace', 'cantor', {}, null);
    G.skills.s_grace = 1;
    G.player.hp = 60; G.player.voice = 80; G.mode = 'play';
    R.castSong('tending');
    assert(G.player.shield === 40, 'Grace set a ' + G.player.shield + '-point shield');
    const hp0 = G.player.hp;
    R.damagePlayer(30);
    assert(G.player.hp === hp0, '30 damage went through a 40-point shield');
    assert(G.player.shield === 10, 'shield is ' + G.player.shield + ' after soaking 30');
    return '40 -> 10, hp held';
  }));

  check('combat: off-hand defence reaches the battle line', () => pinned(() => {
    const b = openBattle('corsair', 3, () => { R.giveItem('buckler', 1); R.equipItem('buckler'); });
    assert(G.equip.off === 'buckler', 'buckler did not equip');
    const p = b.party.find(c => c.isPlayer);
    const body = C.ITEMS[G.equip.armor].def || 0;
    const off = C.ITEMS.buckler.def || 0;
    assert(p.def === body + off, 'battle DEF ' + p.def + ', expected ' + (body + off));
    clearBattle();
    return 'DEF ' + p.def;
  }));

  check('combat: Cantor songs cost a fifth less voice', () => pinned(() => {
    const b = openBattle('cantor', 3);
    const p = playerTurn(b);
    p.voice = 80;
    const before = p.voice;
    R.battleSong('tending');
    resolveAnim(b);
    const paid = before - p.voice;
    assert(paid === 11, 'song cost ' + paid + ' voice, expected 11');
    clearBattle();
    return '14 -> 11 voice';
  }));

  check('combat: Glass Tideline cuts on the third light hit', () => pinned(() => {
    const b = openBattle('blade', 3);
    const p = playerTurn(b);
    const foe = b.foes[0];
    foe.hp = foe.maxHp = 300;
    const strike = () => {
      b.phase = 'command'; b.active = p; b.pending = null; b.anim = null;
      R.battleCommand('attack');
      R.battleTarget(foe.id);
      resolveAnim(b);
    };
    strike();
    const afterOne = foe.hp;
    strike();
    const afterTwo = foe.hp;
    strike();
    const first = 300 - afterOne, second = afterOne - afterTwo, third = afterTwo - foe.hp;
    assert(third - second >= 3, 'third hit only added ' + (third - second) + ' shard damage');
    clearBattle();
    return 'hits ' + first + '/' + second + '/' + third;
  }));

  // ---------------------------------------------------------- field contracts
  // These drive the field API directly: a dummy roamer stands in reach, contact
  // is suppressed, and Math.random is pinned. No renderer is involved.
  const fieldTarget = () => {
    const p = G.player;
    p.x = 1500; p.y = 1500; p.action = ''; p.actionT = 0; p.dodging = 0; p.hitDone = false;
    G.mode = 'play'; G.encounterCd = 999; G.lockTarget = null;
    const en = {
      kind: 'enemy', type: 'hound', x: 1540, y: 1500, radius: 20, height: 52,
      hp: 300, maxHp: 300, poise: 999, maxPoise: 999, dead: false,
      state: 'idle', t: 0, cd: 99, speed: 0, seed: 0,
    };
    G.enemies = [en];
    G.input.aimX = en.x; G.input.aimY = en.y - 40;
    return { p, en };
  };
  const fieldSwing = (heavy, frames) => {
    R.playerAttack(heavy);
    for (let i = 0; i < (frames || 90); i++) R.update(1 / 60);
  };
  const pumpField = seconds => {
    for (let t = 0; t < seconds; t += 1 / 60) R.update(1 / 60);
  };

  check('combat: Quick Hands lightens the dodge and loads the pistol', () => pinned(() => {
    clearBattle();
    R.newGame('Quick', 'corsair', {}, null);
    G.mode = 'play';
    delete G.skills.h_nine;
    const c = G.player, c0 = c.stamina;
    R.startDodge();
    const dodgeCost = c0 - c.stamina;
    assert(c.pistolLoaded === 1, 'dodging did not load the pistol');
    assert(dodgeCost < 23, 'dodge cost ' + dodgeCost + ', expected less than the base 23');
    const a = fieldTarget();
    a.p.pistolLoaded = 1;
    const hp0 = a.en.hp;
    fieldSwing(false, 40);
    assert(a.p.pistolLoaded === 0, 'the loaded shot was not spent');
    const loadedLoss = hp0 - a.en.hp;
    clearBattle();
    R.newGame('Quick2', 'corsair', {}, null);
    G.mode = 'play';
    delete G.skills.h_nine;
    const b2 = fieldTarget();
    b2.p.pistolLoaded = 0;
    const hp1 = b2.en.hp;
    fieldSwing(false, 40);
    const plainLoss = hp1 - b2.en.hp;
    assert(loadedLoss > plainLoss, 'loaded shot ' + loadedLoss + ' did not beat plain ' + plainLoss);

    const b = openBattle('corsair', 1);
    const bp = playerTurn(b);
    bp.pistolLoaded = 0;
    R.battleCommand('guard');
    resolveAnim(b);
    assert(bp.pistolLoaded === 1, 'a command guard did not reload the pistol');
    b.phase = 'command'; b.active = bp; b.pending = null; b.anim = null;
    const foe = b.foes[0];
    foe.hp = foe.maxHp = 300;
    R.battleCommand('attack');
    R.battleTarget(foe.id);
    resolveAnim(b);
    assert(bp.pistolLoaded === 0, 'the loaded battle shot was not spent');
    clearBattle();
    return 'dodge ' + dodgeCost.toFixed(2) + ', shot ' + loadedLoss + ' vs ' + plainLoss + ', battle reload spent';
  }));

  check('combat: The Ledger reads intent and lore', () => pinned(() => {
    const b = openBattle('archivist', 1);
    assert(G.flags.ledger_hound === 1, 'first sight did not record the hound in the Ledger');
    const desc = C.ENEMIES.hound.desc;
    assert(b.log.some(line => line.includes(desc)), 'the bestiary line is missing from the battle log');
    const p = b.party.find(c => c.isPlayer);
    b.queue = [p]; b.turn = 0; b.phase = 'between'; b.t = .5; b.active = null;
    pump(b, .2);
    const foe = b.foes[0];
    assert(foe.intentForetell, 'no foretell was revealed on the player turn');
    assert(b.log.some(line => /^The Ledger: .* will /.test(line)), 'no Ledger foretell line in the log');
    clearBattle();
    return 'lore + "' + foe.intentForetell + '"';
  }));

  check('combat: glass-fire burns and the Hush bites less', () => pinned(() => {
    clearBattle();
    R.newGame('Burn', 'penitent', {}, null);
    const f = fieldTarget();
    const hp0 = f.en.hp;
    fieldSwing(true, 90);
    assert(f.en.burnT > 0, 'a heavy attack did not set a field burn');
    const burnHp = f.en.hp;
    pumpField(1.1);
    assert(f.en.hp < burnHp, 'the field burn did not tick');

    const b = openBattle('penitent', 2);
    const p = playerTurn(b);
    const foe = b.foes[0];
    foe.hp = foe.maxHp = 300;
    R.battleCommand('ability');
    R.battleTarget(foe.id);
    resolveAnim(b);
    assert(foe.burnTurns > 0, 'Glass-Fire did not leave a turn burn');
    const before = foe.hp;
    b.phase = 'between'; b.turn = b.queue.length; b.t = .5; b.active = null; b.round = 1;
    pump(b, .2);
    assert(before - foe.hp === 3, 'burn tick was ' + (before - foe.hp) + ', expected 3');

    const hushHit = calling => {
      clearBattle();
      R.newGame('Hush', calling, {}, null);
      G.equip.armor = 'jerkin';
      const hp = G.player;
      hp.hp = hp.maxHp = 200; hp.guarding = false; hp.parryT = 0; hp.shield = 0; hp.ward = 0;
      R.damagePlayer(20, { source: { type: 'quiet' } });
      return 200 - hp.hp;
    };
    const penHit = hushHit('penitent'), bladeHit = hushHit('blade');
    assert(penHit < bladeHit, 'Penitent took ' + penHit + ' from the Hush, Glass-Hand took ' + bladeHit);
    clearBattle();
    return 'field burn, turn burn 3, Hush ' + penHit + ' vs ' + bladeHit;
  }));

  check('combat: Load-Bearing and Iron Guard hold the field line', () => pinned(() => {
    clearBattle();
    R.newGame('Load', 'quarry', {}, null);
    let p = G.player;
    p.hp = p.maxHp = 200; p.guarding = true; p.parryT = 0; p.stamina = 5; p.staminaDelay = 0;
    p.guardHeavyUsed = 0; p.loadBearingUsed = 0;
    R.damagePlayer(30, {});
    assert(p.guarding, 'Load-Bearing let the first heavy blow break the guard');
    assert(p.stamina >= 1, 'Load-Bearing left ' + p.stamina + ' stamina');

    clearBattle();
    R.newGame('Iron', 'blade', {}, null);
    G.skills.b_guard = 1;
    p = G.player;
    p.hp = p.maxHp = 200; p.guarding = true; p.parryT = 0; p.stamina = 50;
    p.guardHeavyUsed = 0; p.loadBearingUsed = 0;
    const hp0 = p.hp;
    R.damagePlayer(30, {});
    assert(p.hp === hp0, 'Iron Guard did not block the first heavy blow');
    assert(p.guardHeavyUsed === 1, 'Iron Guard did not spend its block');
    R.damagePlayer(30, {});
    assert(p.hp < hp0, 'Iron Guard blocked a second heavy blow');
    clearBattle();
    return 'guard held at 1 stamina; second heavy hit ' + (hp0 - p.hp);
  }));

  check('combat: Cantor\'s Grace shields command battle', () => pinned(() => {
    const b = openBattle('cantor', 1, () => { G.skills.s_grace = 1; });
    const p = playerTurn(b);
    p.voice = 80;
    R.battleSong('tending');
    resolveAnim(b);
    assert(p.shield === 40, 'battle Grace set a ' + p.shield + '-point shield');
    const foe = forceEnemyTurn(b);
    pump(b, .1);
    assert(foe.action && foe.action.target === p, 'the enemy did not face the shielded singer');
    const hp0 = p.hp;
    pump(b, 1.2);
    assert(p.hp === hp0, 'a shielded singer lost ' + (hp0 - p.hp) + ' HP');
    assert(p.shield < 40, 'the battle shield did not absorb the blow (' + p.shield + ')');
    clearBattle();
    return '40 -> ' + p.shield + ', hp held';
  }));

  check('combat: Resonant Chord echoes in the field and the line', () => pinned(() => {
    clearBattle();
    R.newGame('ChordField', 'cantor', {}, null);
    G.mode = 'play'; G.enemies = [];
    G.skills.s_root = 1; G.skills.s_chord = 1; G.player.voice = 80;
    R.castSong('root');
    pumpField(.7);
    const beforeEcho = G.player.ward;
    pumpField(.9);
    const fieldWard = G.player.ward;
    assert(fieldWard > 12, 'field chord left the ward at ' + fieldWard + ' (pre-echo ' + beforeEcho + ')');
    clearBattle();
    const b = openBattle('cantor', 1, () => { G.skills.s_root = 1; G.skills.s_chord = 1; });
    const p = playerTurn(b);
    p.voice = 80;
    R.battleSong('root');
    resolveAnim(b);
    assert(p.ward === 4, 'battle chord left ' + p.ward + ' ward, expected 4 (3 + echo)');
    clearBattle();
    return 'field ward ' + beforeEcho.toFixed(1) + ' -> ' + fieldWard.toFixed(1) + '; battle 3 + 1';
  }));

  check('combat: Voice of the Narrow hides the song in field and battle', () => pinned(() => {
    const runField = withSkill => {
      clearBattle();
      R.newGame('Narrow', 'cantor', {}, null);
      G.mode = 'play'; G.encounterCd = 0; G.lockTarget = null;
      const p = G.player; p.x = 1500; p.y = 1500; p.voice = 80;
      if (withSkill) G.skills.s_narrow = 1;
      const en = {
        kind: 'enemy', type: 'hound', x: 1750, y: 1500, radius: 20, height: 52,
        hp: 70, maxHp: 70, poise: 22, maxPoise: 22, dead: false,
        state: 'idle', t: 0, cd: 0, speed: 0, seed: 0, wanderT: 99, dir: [0, 0],
      };
      G.enemies = [en];
      R.castSong('tending');
      const noise = R.noise();
      for (let i = 0; i < 42; i++) R.update(1 / 60);
      return { state: en.state, noise, narrowT: p.narrowT };
    };
    const loud = runField(false), hush = runField(true);
    assert(loud.state === 'chase', 'the loud song did not draw the hound (' + loud.state + ')');
    assert(hush.state === 'idle', 'the Narrow song still drew the hound (' + hush.state + ')');
    assert(loud.noise >= 5.2, 'loud song noise was ' + loud.noise);
    assert(hush.noise < 5.2, 'Narrow song noise was ' + hush.noise);

    const runBattle = withSkill => {
      clearBattle();
      const b = openBattle('cantor', 1, () => {
        R.setCompanion('lyra');
        if (withSkill) G.skills.s_narrow = 1;
      });
      const p = playerTurn(b);
      p.voice = 80;
      if (withSkill) { R.battleSong('tending'); resolveAnim(b); }
      assert(!withSkill || p.narrow === 3, 'Narrow did not mark the singer');
      const foe = forceEnemyTurn(b);
      const rnd = Math.random; Math.random = () => 0;
      pump(b, .1);
      Math.random = rnd;
      return { target: foe.action && foe.action.target, p, companion: b.party.find(c => c.role === 'companion') };
    };
    const plain = runBattle(false), narrow = runBattle(true);
    assert(plain.target === plain.p, 'without Narrow the enemy did not face the player');
    assert(narrow.target === narrow.companion, 'the Narrow singer was still chosen as the target');
    clearBattle();
    return 'noise ' + loud.noise.toFixed(1) + ' -> ' + hush.noise.toFixed(1) + '; battle target moved to the companion';
  }));

  check('combat: Unison mends and wards the companion in field and battle', () => pinned(() => {
    clearBattle();
    R.newGame('UnisonField', 'cantor', {}, null);
    R.setCompanion('lyra');
    G.mode = 'play'; G.skills.s_unison = 1; G.skills.s_root = 1;
    G.companion.hp = 10; G.player.voice = 80;
    R.castSong('tending');
    pumpField(.7);
    assert(G.companion.hp > 10, 'field Unison did not mend the companion');
    R.castSong('root');
    pumpField(.7);
    assert(G.companion.shield === 20, 'field Unison left ' + G.companion.shield + ' shield, expected 20');
    clearBattle();
    const b = openBattle('cantor', 1, () => {
      R.setCompanion('lyra'); G.skills.s_unison = 1; G.companion.hp = 10;
    });
    const p = playerTurn(b);
    p.voice = 80;
    const co = b.party.find(c => c.role === 'companion');
    assert(co && co.hp === 10, 'the battle companion did not start at 10 HP');
    R.battleSong('tending');
    resolveAnim(b);
    assert(co.hp > 10, 'battle Unison did not mend the companion');
    assert(co.shield === 20, 'battle Unison left ' + co.shield + ' shield, expected 20');
    const foe = forceEnemyTurn(b);
    const rnd = Math.random; Math.random = () => .99;
    pump(b, .1);
    Math.random = rnd;
    assert(foe.action && foe.action.target === co, 'the enemy did not test the warded companion');
    const hp0 = co.hp;
    pump(b, 1.2);
    assert(co.hp === hp0, 'the companion lost ' + (hp0 - co.hp) + ' HP through the ward');
    assert(co.shield < 20, 'the companion shield did not absorb the blow');
    clearBattle();
    return 'field mend + 20 shield; battle mend + 20 shield, hit soaked';
  }));

  check('combat: weapon speed sets the field swing', () => {
    clearBattle();
    R.newGame('Slow', 'quarry', {}, null);
    const maul = R.weaponDef();
    R.playerAttack(false);
    const slow = G.player.actionDur;
    clearBattle();
    R.newGame('Fast', 'archivist', {}, null);
    const knife = R.weaponDef();
    R.playerAttack(false);
    const fast = G.player.actionDur;
    assert(slow > fast, maul.name + ' swing ' + slow + 's did not beat ' + knife.name + ' ' + fast + 's');
    assert(Math.abs(slow - .42 / maul.speed) < 1e-9, 'maul duration ' + slow + ' does not use speed ' + maul.speed);
    clearBattle();
    return maul.name + ' ' + slow.toFixed(2) + 's vs ' + knife.name + ' ' + fast.toFixed(2) + 's';
  });

  // ------------------------------------------------------- fork alternatives
  // Every tier-4/6/8/9 alternative is driven through the real field or battle
  // code. Each run learns only the node under test, because its sibling is
  // excluded; the baseline run learns neither.
  check('forks: Blade alternatives change the field and the battle line', () => pinned(() => {
    const problems = [];
    const bladeSkills = (...ids) => ids.reduce((s, id) => (s[id] = 1, s), {});

    const dodgeRun = duelist => {
      clearBattle();
      R.newGame('Duel', 'blade', {}, null);
      G.mode = 'play';
      G.skills = bladeSkills(duelist ? 'b_duelist' : 'b_edge');
      const p = G.player;
      p.stamina = 100; p.maxStamina = 100; p.action = ''; p.dodging = 0;
      R.startDodge();
      const cost = 100 - p.stamina;
      p.dodging = 0; p.guarding = true; p.parryT = .2; p.stamina = 60;
      p.hp = p.maxHp = 500;
      R.damagePlayer(10, {});
      return { cost, riposte: p.riposteT };
    };
    const plainDodge = dodgeRun(false), duelDodge = dodgeRun(true);
    if (!(duelDodge.cost < plainDodge.cost)) problems.push("Duelist's Step dodge cost " + duelDodge.cost + ' did not beat ' + plainDodge.cost);
    if (Math.abs((plainDodge.cost - duelDodge.cost) - plainDodge.cost * .2) > .05) problems.push("Duelist's Step saved " + (plainDodge.cost - duelDodge.cost) + ' stamina');
    if (plainDodge.riposte !== 2.2 || duelDodge.riposte !== 3.2) problems.push("parry opening " + plainDodge.riposte + '/' + duelDodge.riposte + ', expected 2.2/3.2');

    const reaverHit = reaver => {
      clearBattle();
      R.newGame('Reaver', 'blade', {}, null);
      G.mode = 'play';
      G.skills = bladeSkills(reaver ? 'b_reaver' : 'b_edge');
      const f = fieldTarget();
      f.p.stamina = 60; f.p.maxStamina = 100;
      const hp0 = f.en.hp;
      fieldSwing(true, 90);
      return { loss: hp0 - f.en.hp, stamina: f.p.stamina };
    };
    const plainHeavy = reaverHit(false), reaverHeavy = reaverHit(true);
    if (!(reaverHeavy.loss > plainHeavy.loss * 1.15)) problems.push("Reaver's Weight dealt " + reaverHeavy.loss + ' vs ' + plainHeavy.loss);
    if (!(reaverHeavy.stamina > plainHeavy.stamina + 4)) problems.push("Reaver's Weight restored " + (reaverHeavy.stamina - plainHeavy.stamina) + ' stamina');

    const guardRun = steadfast => {
      clearBattle();
      R.newGame('Steadfast', 'blade', {}, null);
      G.skills = bladeSkills(steadfast ? 'b_steadfast' : 'b_edge');
      const p = G.player;
      p.hp = p.maxHp = 1000; p.stamina = 100; p.guarding = true; p.parryT = 0;
      p.guardHeavyUsed = 0; p.loadBearingUsed = 0;
      R.damagePlayer(40, {});
      return 1000 - p.hp;
    };
    const plainGuard = guardRun(false), steadyGuard = guardRun(true);
    if (!(steadyGuard < plainGuard)) problems.push('Steadfast field guard took ' + steadyGuard + ' vs ' + plainGuard);
    const guardBattle = openBattle('blade', 1, () => { G.skills.b_guard = 1; G.skills.b_steadfast = 1; });
    const guardP = playerTurn(guardBattle);
    R.battleCommand('guard');
    resolveAnim(guardBattle);
    if (guardP.guard !== 3) problems.push('Steadfast battle guard held ' + guardP.guard + ' blows, expected 3');
    clearBattle();

    const tidelessField = tideless => {
      clearBattle();
      R.newGame('Tideless', 'blade', {}, null);
      G.mode = 'play';
      G.skills = bladeSkills(tideless ? 'b_tideless' : 'b_edge');
      const f = fieldTarget();
      fieldSwing(false, 50);
      return { shardT: f.en.shardT || 0, shardDmg: f.en.shardDmg || 0 };
    };
    const plainShard = tidelessField(false), everyShard = tidelessField(true);
    if (plainShard.shardT || plainShard.shardDmg) problems.push('a plain first light hit left a shard');
    if (everyShard.shardT <= 0 || everyShard.shardDmg !== 4) problems.push('Tideless left ' + JSON.stringify(everyShard));

    const tidelessBattle = tideless => {
      const b = openBattle('blade', 1, () => { if (tideless) G.skills.b_tideless = 1; });
      const p = playerTurn(b);
      const foe = b.foes[0];
      const hp0 = foe.hp;
      R.battleCommand('attack');
      R.battleTarget(foe.id);
      resolveAnim(b);
      const loss = hp0 - foe.hp;
      clearBattle();
      return loss;
    };
    const plainHit = tidelessBattle(false), shardHit = tidelessBattle(true);
    if (shardHit - plainHit !== 6) problems.push('Tideless battle hit added ' + (shardHit - plainHit) + ', expected 6');

    assert(problems.length === 0, problems.join('; '));
    return 'Duelist dodge ' + plainDodge.cost + '->' + duelDodge.cost + ', parry ' + plainDodge.riposte + '->' + duelDodge.riposte +
      '; Reaver +' + (reaverHeavy.loss - plainHeavy.loss) + ' dmg/' + Math.round(reaverHeavy.stamina - plainHeavy.stamina) + ' stamina' +
      '; Steadfast ' + plainGuard + '->' + steadyGuard + ', guard 3; Tideless shard +4, battle +6';
  }));

  check('forks: Song alternatives change cost, wards and echoes', () => pinned(() => {
    const problems = [];
    const resetSong = (extra) => {
      clearBattle();
      R.newGame('Songfork', 'cantor', {}, null);
      G.mode = 'play';
      G.skills = Object.assign({}, G.skills, extra || {});
      G.enemies = [];
      G.player.cooldowns = {};
      G.player.hp = 1; G.player.voice = G.player.maxVoice = 90;
      return G.player;
    };

    const humRun = hum => {
      const p = resetSong(hum ? { s_hum: 1 } : {});
      const voice0 = p.voice;
      R.castSong('tending');
      const spent = voice0 - p.voice;
      pumpField(1.2);
      return { spent, healed: p.hp - 1 };
    };
    const plainHum = humRun(false), hum = humRun(true);
    if (plainHum.spent !== 11 || hum.spent !== 10) problems.push('Hum song costs ' + plainHum.spent + '/' + hum.spent + ', expected 11/10');
    if (plainHum.healed !== 36 || hum.healed !== 40) problems.push('Hum mends ' + plainHum.healed + '/' + hum.healed + ', expected 36/40');

    const rootWard = bright => {
      const p = resetSong(bright ? { s_root: 1, s_bright: 1 } : { s_root: 1 });
      R.castSong('root');
      pumpField(1.2);
      return p.ward;
    };
    const plainWard = rootWard(false), brightWard = rootWard(true);
    // The ward ticks down while the cast resolves, so compare the 3-point gap.
    if (!(plainWard > 11 && Math.abs((brightWard - plainWard) - 3) < .01)) problems.push('Root ward ' + plainWard + '/' + brightWard + ', expected a 3-point gap above 11');

    const nameHit = bright => {
      resetSong(Object.assign({ s_name: 1 }, bright ? { s_bright: 1 } : {}));
      const f = fieldTarget();
      f.en.hp = f.en.maxHp = 300;
      G.lockTarget = f.en;
      R.castSong('name');
      pumpField(1.2);
      return 300 - f.en.hp;
    };
    const plainName = nameHit(false), brightName = nameHit(true);
    if (plainName !== 46) problems.push('Read the Name dealt ' + plainName + ', expected 46');
    if (brightName !== 55) problems.push('Bright Air Read the Name dealt ' + brightName + ', expected 55');

    const holdField = hold => {
      const p = resetSong(hold ? { s_hold: 1 } : {});
      R.setCompanion('lyra');
      const co = G.companion; co.shield = 0;
      R.castSong('tending');
      pumpField(1.2);
      return { shield: p.shield || 0, companion: co.shield || 0 };
    };
    const plainHold = holdField(false), held = holdField(true);
    if (plainHold.shield || plainHold.companion) problems.push('a plain song left ' + JSON.stringify(plainHold));
    if (!(held.shield > 11 && held.companion === 12)) problems.push('Held Breath left ' + JSON.stringify(held));
    const holdBattle = openBattle('cantor', 1, () => { R.setCompanion('lyra'); G.skills.s_hold = 1; });
    const holdP = playerTurn(holdBattle);
    holdP.voice = 90;
    R.battleSong('tending');
    resolveAnim(holdBattle);
    const holdCo = holdBattle.party.find(c => c.role === 'companion');
    if (holdP.shield !== 12 || !holdCo || holdCo.shield !== 12) problems.push('battle Held Breath left ' + holdP.shield + '/' + (holdCo && holdCo.shield));
    clearBattle();

    const choirRun = choir => {
      const p = resetSong(choir ? { s_chord: 1, s_choir: 1 } : { s_chord: 1 });
      R.castSong('tending');
      pumpField(1.8);
      return p.hp - 1;
    };
    const plainEcho = choirRun(false), choirEcho = choirRun(true);
    if (plainEcho !== 54 || choirEcho !== 63) problems.push('Chord echo healed ' + plainEcho + '/' + choirEcho + ', expected 54/63');
    const choirBattle = openBattle('cantor', 1, () => { G.skills.s_root = 1; G.skills.s_chord = 1; G.skills.s_choir = 1; });
    const choirP = playerTurn(choirBattle);
    choirP.voice = 90;
    R.battleSong('root');
    resolveAnim(choirBattle);
    if (choirP.ward !== 5) problems.push('Choir Root ward ' + choirP.ward + ', expected 5');
    clearBattle();

    assert(problems.length === 0, problems.join('; '));
    return 'Hum 11->10 voice, 36->40 mend; Bright ward +3, name 46->55; Held Breath >11/12; Choir echo 54->63, battle ward 5';
  }));

  check('forks: Hedge alternatives change movement, loot, tonics and rest', () => {
    const problems = [];
    const fleetDodge = fleet => {
      clearBattle();
      R.newGame('Fleet', 'blade', {}, null);
      G.mode = 'play';
      if (fleet) G.skills.h_fleet = 1;
      const p = G.player;
      p.stamina = 100; p.maxStamina = 100; p.action = ''; p.dodging = 0;
      R.startDodge();
      return 100 - p.stamina;
    };
    const plainDodge = fleetDodge(false), fleetStep = fleetDodge(true);
    if (Math.abs(plainDodge - 23) > .01 || Math.abs(fleetStep - 19.55) > .01) problems.push('Fleet dodge costs ' + plainDodge + '/' + fleetStep + ', expected 23/19.55');

    const moveSpeed = fleet => {
      clearBattle();
      R.newGame('FleetMove', 'blade', {}, null);
      G.mode = 'play';
      if (fleet) G.skills.h_fleet = 1;
      const p = G.player;
      p.x = 1500; p.y = 1500; p.action = ''; p.dodging = 0; p.mvx = 0; p.mvy = 0;
      G.input.right = 1; G.input.left = 0; G.input.up = 0; G.input.down = 0; G.input.guard = false;
      for (let i = 0; i < 90; i++) R.update(1 / 60);
      return Math.abs(p.mvx);
    };
    const plainWalk = moveSpeed(false), fleetWalk = moveSpeed(true);
    if (!(fleetWalk > plainWalk * 1.09)) problems.push('Fleet walk ' + fleetWalk.toFixed(1) + ' vs ' + plainWalk.toFixed(1));

    const goldDrop = scavenge => {
      clearBattle();
      R.newGame('Scavenge', 'blade', {}, null);
      G.mode = 'play';
      if (scavenge) G.skills.h_scavenge = 1;
      const f = fieldTarget();
      f.en.hp = 1; f.en.maxHp = 1;
      G.player.gold = 0;
      const rnd = Math.random; Math.random = () => .4;
      try { fieldSwing(true, 60); } finally { Math.random = rnd; }
      return G.player.gold;
    };
    const plainGold = goldDrop(false), scavGold = goldDrop(true);
    if (plainGold !== 4 || scavGold !== 6) problems.push('kill gold ' + plainGold + '/' + scavGold + ', expected 4/6');

    const harvest = scavenge => {
      clearBattle();
      R.newGame('Harvest', 'blade', {}, null);
      G.mode = 'play';
      if (scavenge) G.skills.h_scavenge = 1;
      const p = G.player; p.x = 860; p.y = 760;
      const before = G.inv.herb || 0;
      const target = R.interactTarget();
      if (!target || target.kind !== 'pickup') throw new Error('the Oakhaven herb pickup is not in reach');
      R.interact();
      return (G.inv.herb || 0) - before;
    };
    const plainHarvest = harvest(false), scavHarvest = harvest(true);
    if (plainHarvest !== 1 || scavHarvest !== 2) problems.push('harvest gave ' + plainHarvest + '/' + scavHarvest + ', expected 1/2');

    const trailUse = trail => {
      clearBattle();
      R.newGame('Trail', 'cantor', {}, null);
      if (trail) G.skills.h_trail = 1;
      const p = G.player; p.hp = 10;
      R.useItem('tonic');
      const healed = p.hp - 10;
      R.giveItem('honey', 1);
      p.voice = 0;
      R.useItem('honey');
      return { healed, voice: p.voice };
    };
    const plainTrail = trailUse(false), trail = trailUse(true);
    if (plainTrail.healed !== 42 || trail.healed !== 57) problems.push('tonic healed ' + plainTrail.healed + '/' + trail.healed + ', expected 42/57');
    if (plainTrail.voice !== 30 || trail.voice !== 40) problems.push('honey restored ' + plainTrail.voice + '/' + trail.voice + ', expected 30/40');

    const rest = longroad => {
      clearBattle();
      R.newGame('Rest', 'blade', {}, null);
      if (longroad) G.skills.h_longroad = 1;
      R.setCompanion('lyra');
      const co = G.companion; co.maxHp = 100; co.hp = 10;
      const p = G.player; p.inv.tonic = 0;
      R.restAt({ x: p.x, y: p.y });
      return { companion: co.hp, tonic: p.inv.tonic || 0 };
    };
    const plainRest = rest(false), roadRest = rest(true);
    if (plainRest.companion !== 10 || plainRest.tonic !== 0) problems.push('plain rest left ' + JSON.stringify(plainRest));
    if (roadRest.companion !== 30 || roadRest.tonic !== 1) problems.push('The Long Road rest left ' + JSON.stringify(roadRest));

    assert(problems.length === 0, problems.join('; '));
    return 'Fleet dodge 23->19.55, walk +10%; Scavenger gold 4->6, harvest 1->2; Trailwise tonic 42->57, honey 30->40; Long Road 10->30 hp +1 tonic';
  });

  // These battle-side checks complement the field checks above: the three
  // forks keep separate field and command-battle implementations.
  check('forks: Sustaining Hum cuts battle song cost as it does in the field', () => {
    const spent = hum => {
      const b = openBattle('cantor', 1, () => { if (hum) G.skills.s_hum = 1; });
      const p = playerTurn(b);
      p.voice = 90;
      const before = p.voice;
      R.battleSong('tending');
      assert(b.anim && b.anim.action.kind === 'song' && b.anim.action.id === 'tending', 'battle Tending never started its action');
      resolveAnim(b);
      const cost = before - p.voice;
      clearBattle();
      return cost;
    };
    const plain = spent(false), hum = spent(true);
    assert(plain === 11 && hum === 10, 'battle Tending cost ' + plain + '/' + hum + ' voice, expected 11/10');
    return 'battle Tending 11->10 voice';
  });

  check('forks: Scavenger raises battle victory gold as it does in the field', () => pinned(() => {
    const gold = scavenge => {
      const b = openBattle('blade', 1, () => { if (scavenge) G.skills.h_scavenge = 1; });
      playerTurn(b);
      const foe = b.foes[0];
      G.player.gold = 0;
      foe.hp = 1; foe.maxHp = 1;
      R.battleCommand('attack');
      R.battleTarget(foe.id);
      resolveAnim(b);
      const won = b.result && b.result.gold;
      const wallet = G.player.gold;
      clearBattle();
      return { won, wallet };
    };
    const plain = gold(false), scav = gold(true);
    assert(plain.won === 4 && plain.wallet === 4 && scav.won === 6 && scav.wallet === 6,
      'battle victory gold ' + plain.won + '/' + scav.won + ' reported, ' + plain.wallet + '/' + scav.wallet + ' awarded; expected 4/6');
    return 'battle victory 4->6 gold (reported and awarded)';
  }));

  check('forks: Trailwise raises battle item healing as it does in the field', () => {
    const use = (trail, id) => {
      const b = openBattle('blade', 1, () => {
        if (trail) G.skills.h_trail = 1;
        G.inv.tonic = 3; G.inv.honey = 3;
      });
      const p = playerTurn(b);
      const before = G.inv[id] || 0;
      p.maxHp = 500; p.hp = 1; p.maxVoice = 100; p.voice = 0;
      R.battleItem(id);
      R.battleTarget(p.id);
      resolveAnim(b);
      const gained = id === 'tonic' ? p.hp - 1 : p.voice;
      const used = before - (G.inv[id] || 0);
      clearBattle();
      return { gained, used };
    };
    const plainTonic = use(false, 'tonic'), trailTonic = use(true, 'tonic');
    const plainHoney = use(false, 'honey'), trailHoney = use(true, 'honey');
    assert(plainTonic.gained === 42 && trailTonic.gained === 57,
      'battle tonic healed ' + plainTonic.gained + '/' + trailTonic.gained + ', expected 42/57');
    assert(plainHoney.gained === 30 && trailHoney.gained === 40,
      'battle honey restored ' + plainHoney.gained + '/' + trailHoney.gained + ', expected 30/40');
    assert(plainTonic.used === 1 && trailTonic.used === 1 && plainHoney.used === 1 && trailHoney.used === 1,
      'battle items consumed ' + plainTonic.used + '/' + trailTonic.used + ' tonics and ' + plainHoney.used + '/' + trailHoney.used + ' honeys, expected 1 each');
    return 'battle tonic 42->57, honey 30->40, one item consumed';
  });

  check('callings: Archivist and Penitent auras reach the battle line', () => pinned(() => {
    const problems = [];

    const critHit = archivist => {
      const b = openBattle('archivist', 1);
      if (!archivist) G.callingId = 'blade';
      const p = playerTurn(b);
      const foe = b.foes[0];
      const hp0 = foe.hp;
      const rnd = Math.random; Math.random = () => .15;
      try {
        R.battleCommand('attack');
        R.battleTarget(foe.id);
        resolveAnim(b);
      } finally { Math.random = rnd; }
      const loss = hp0 - foe.hp;
      clearBattle();
      return loss;
    };
    const plainCrit = critHit(false), archivistCrit = critHit(true);
    if (!(archivistCrit > plainCrit)) problems.push('The Ledger aura dealt ' + archivistCrit + ' vs ' + plainCrit);

    const quietHit = penitent => {
      clearBattle();
      R.newGame('Quiet', 'cantor', {}, null);
      clearBattle();
      R.startBattle([{ type: 'quiet', hp: 300, maxHp: 300, name: 'Hollow Quiet', atk: 40, def: 0, spd: 50, scale: 1, seed: 0, alive: true, dead: false }], {});
      const b = G.battle;
      b.foes[0].atk = 40;
      if (penitent) G.callingId = 'penitent';
      const p = b.party.find(c => c.isPlayer);
      p.hp = p.maxHp = 500; p.guard = 0; p.ward = 0; p.shield = 0;
      const foe = forceEnemyTurn(b);
      pump(b, .1);
      const aimed = !!foe.action && foe.action.target === p;
      pump(b, 1.2);
      const loss = 500 - p.hp;
      clearBattle();
      return { loss, aimed };
    };
    const plainQuiet = quietHit(false), wardQuiet = quietHit(true);
    if (!plainQuiet.aimed || !wardQuiet.aimed) problems.push('the quiet did not face the solo player');
    if (!(wardQuiet.loss < plainQuiet.loss)) problems.push('Cinder Ward took ' + wardQuiet.loss + ' vs ' + plainQuiet.loss);

    assert(problems.length === 0, problems.join('; '));
    return 'Ledger crit ' + plainCrit + ' -> ' + archivistCrit + '; Cinder Ward ' + plainQuiet.loss + ' -> ' + wardQuiet.loss;
  }));

  check('combat: three-hound encounter completes for all six callings', () => pinned(() => {
    const problems = [];
    const report = [];
    for (const calling of ['blade', 'cantor', 'corsair', 'archivist', 'penitent', 'quarry']) {
      const b = openBattle(calling, 3);
      let guard = 0;
      while (b.phase !== 'victory' && b.phase !== 'defeat' && guard++ < 6000) {
        if (b.phase === 'command' && b.active && b.active.isPlayer) {
          const p = b.active;
          const foe = b.foes.find(f => f.alive);
          const st = R.abilityState(p);
          if (st.ready && (calling !== 'cantor' || p.hp < p.maxHp * .6)) {
            R.battleCommand('ability');
            if (b.pending) R.battleTarget(foe.id);
          } else if (foe) {
            R.battleCommand('attack');
            R.battleTarget(foe.id);
          }
        }
        R.update(1 / 60);
      }
      if (b.phase !== 'victory' && b.phase !== 'defeat') problems.push(calling + ' stalled at ' + b.phase);
      else report.push(calling + ' ' + (b.phase === 'victory' ? 'W' : 'L') + b.round + 'r ' + Math.max(0, Math.round(b.party[0].hp)) + 'hp');
      clearBattle();
    }
    assert(problems.length === 0, problems.join('; '));
    return report.join(', ');
  }));

  // ---------------------------------------------------------------- calling story + packs
  check('story: each calling has one solution in three main-story scenes', () => {
    const expected = {
      blade: { node: 'hold', to: 'hold_cut' },
      quarry: { node: 'hold', to: 'hold_brace' },
      cantor: { node: 'pumps', to: 'pumps_choir' },
      corsair: { node: 'pumps', to: 'pumps_winch' },
      archivist: { node: 'mausoleum', to: 'mausoleum_score' },
      penitent: { node: 'mausoleum', to: 'mausoleum_ward' },
    };
    const problems = [];
    const scenes = new Set();
    for (const [calling, exp] of Object.entries(expected)) {
      clearBattle();
      R.newGame('Story ' + calling, calling, {}, null);
      for (const [id, node] of Object.entries(C.DIALOGUES.story.nodes)) {
        const visible = R.availableChoices(node).filter(c => c.tag === 'calling');
        const hit = visible.find(c => c.to === exp.to);
        if (id === exp.node && !hit) problems.push(calling + ' cannot see ' + exp.to + ' at ' + id);
        if (id !== exp.node && visible.length) problems.push(calling + ' sees ' + visible.map(c => c.to).join(', ') + ' at ' + id);
      }
      scenes.add(exp.node);
    }
    if (scenes.size < 3) problems.push('only ' + scenes.size + ' scenes carry a calling solution');
    assert(problems.length === 0, problems.join('; '));
    return Object.keys(expected).length + ' callings across ' + [...scenes].join(', ');
  });

  check('story: calling solutions set flags and reach their scenes', () => {
    const storySolution = (calling, nodeId, to, prep) => {
      clearBattle();
      R.newGame('Solve ' + calling, calling, {}, null);
      if (prep) prep();
      openStory(nodeId);
      const node = C.DIALOGUES.story.nodes[nodeId];
      const index = R.availableChoices(node).findIndex(c => c.to === to);
      assert(index >= 0, calling + ' cannot choose ' + to + ' at ' + nodeId);
      R.choose(index);
      return G.dialogue;
    };
    const standWithHer = () => {
      const node = C.DIALOGUES.story.nodes[G.dialogue.node];
      const index = R.availableChoices(node).findIndex(c => c.t === 'Stand with her.');
      assert(index >= 0, 'no Stand with her choice at ' + G.dialogue.node);
      R.choose(index);
    };

    for (const nodeId of ['hold', 'pumps', 'greening', 'mausoleum', 'heraldFinal']) {
      openStory(nodeId);
      assert(!R.canCloseDialogue(), nodeId + ' can be dismissed before its choice or continuation');
      R.endDialogue();
    }
    openStory('part3Arrival');
    assert(R.canCloseDialogue(), 'a terminal story card cannot be dismissed');
    R.endDialogue();

    const casing = () => R.loadZone('rootvault', C.ZONES.rootvault.entry[0], C.ZONES.rootvault.entry[1]);
    storySolution('quarry', 'hold', 'hold_brace', casing);
    const quarryXp = G.player.xp, quarryLevel = G.player.level;
    openStory('hold');
    const repeatNode = C.DIALOGUES.story.nodes.hold;
    const repeatIndex = R.availableChoices(repeatNode).findIndex(c => c.to === 'hold_brace');
    assert(repeatIndex >= 0, 'quarry solution disappeared on re-entry');
    R.choose(repeatIndex);
    assert(G.player.xp === quarryXp && G.player.level === quarryLevel, 'the casing solution granted its XP twice');
    assert(G.flags.casing_braced === 1, 'quarry solution did not brace the casing');
    R.choose(0);
    assert(G.dialogue && G.dialogue.node === 'golems', 'quarry solution did not reach the golem staging node');
    R.choose(0);
    assert(G.battle, 'quarry solution did not start the golem battle');
    const late = G.battle.foes.find(f => !f.boss);
    assert(late && late.stagger === 1, 'the braced golem was not held on the stair');
    clearBattle();

    storySolution('blade', 'hold', 'hold_cut', casing);
    assert(G.flags.casing_cut === 1, 'blade solution did not cut the feed');
    R.choose(0);
    assert(G.dialogue && G.dialogue.node === 'golems', 'blade solution did not reach the golem staging node');
    R.choose(0);
    assert(G.battle, 'blade solution did not start the golem battle');
    const golemBattle = G.battle;
    const golemBoss = golemBattle.foes.find(f => f.boss);
    golemBoss.hp = golemBoss.maxHp * .6;
    golemBattle.round = 2; golemBattle.queue = [golemBoss]; golemBattle.turn = 0;
    golemBattle.phase = 'between'; golemBattle.t = .5; golemBattle.active = null; golemBattle.anim = null; golemBattle.pending = null;
    pump(golemBattle, 2);
    assert(golemBattle.bossPhase === 'steam-vented', 'the cut feed did not vent the steam phase: ' + golemBattle.bossPhase);
    assert(!golemBoss.bossShield, 'the cut feed still left a boss shield');
    clearBattle();

    storySolution('cantor', 'pumps', 'pumps_choir');
    assert(G.flags.pump_choir === 1 && G.flags.aldric_names === 1, 'cantor solution did not bring the pump-men home');
    storySolution('corsair', 'pumps', 'pumps_winch');
    assert(G.flags.pump_winch === 1 && G.flags.aldric_names === 1, 'corsair solution did not rig the second trip');

    const mausoleumBattle = (calling, to) => {
      storySolution(calling, 'mausoleum', to, () => {
        R.loadZone('mausoleum', C.WEARER.pos[0], C.WEARER.pos[1] + 100);
        G.flags.choir_open = 1;
      });
      standWithHer();
      assert(G.battle, calling + ' solution did not start the Wearer battle');
      return G.battle;
    };
    const scoreBattle = mausoleumBattle('archivist', 'mausoleum_score');
    assert(scoreBattle.party.every(c => (c.shield || 0) >= 20), 'the marked score did not ward the line');
    clearBattle();
    const wardBattle = mausoleumBattle('penitent', 'mausoleum_ward');
    const wearer = wardBattle.foes.find(f => f.boss);
    assert(wearer && wearer.burnTurns === 3 && wearer.burnDmg === 6, 'the glass-fire lamps did not burn the Wearer');
    clearBattle();

    return 'quarry/ blade/ cantor/ corsair/ archivist/ penitent flags and battle effects reached';
  });

  check('story: queued beats survive a Chronicle Code', () => {
    R.newGame('Reload', 'blade', {}, null);
    R.loadZone('rootvault', C.ZONES.rootvault.entry[0], C.ZONES.rootvault.entry[1]);
    G.flags.golems_down = 1; G.pendingStory = 2.6; G.flags.next_story = 'pumps';
    const data = R.serialize();
    assert(data && data.storyBeat > 2 && data.storyNode === 'pumps', 'the post-boss beat was not written');
    assert(R.restore(data), 'restore failed for the post-boss beat');
    assert(G.pendingStory > 0 && G.flags.next_story === 'pumps', 'the post-boss beat was cleared by loadZone');
    for (let i = 0; i < 70 && !G.dialogue; i++) R.update(1 / 20);
    assert(G.dialogue && G.dialogue.node === 'pumps', 'the post-boss beat did not reopen after a reload');
    const midCard = R.serialize();
    assert(midCard && midCard.storyOpen === 'pumps', 'an open story card was not written');
    assert(R.restore(midCard), 'restore failed inside the story card');
    for (let i = 0; i < 8 && !G.dialogue; i++) R.update(1 / 20);
    assert(G.dialogue && G.dialogue.node === 'pumps', 'a mid-card reload lost the card');
    R.endDialogue();
    clearBattle();
    return 'post-boss and mid-card reloads resume the pumps scene';
  });

  check('encounters: four field packs cover the tactical questions', () => {
    const problems = [];
    const asks = new Set();
    for (const pack of C.PACKS || []) {
      asks.add(pack.ask);
      if (!C.ZONES[pack.zone]) problems.push(pack.id + ' has no zone');
      if (!pack.hint) problems.push(pack.id + ' has no hint');
      if (!pack.members || pack.members.length < 2) problems.push(pack.id + ' has fewer than two members');
      for (const member of pack.members || []) {
        if (!C.ENEMIES[member.type]) problems.push(pack.id + ' has unknown enemy ' + member.type);
        if (!C.ZONES[pack.zone] || !inBounds(C.ZONES[pack.zone], member.pos)) problems.push(pack.id + ' member out of bounds');
      }
    }
    for (const ask of ['guarding', 'positioning', 'song timing', 'target priority']) {
      if (!asks.has(ask)) problems.push('no pack asks for ' + ask);
    }
    assert(problems.length === 0, problems.join('; '));

    clearBattle();
    R.newGame('Packs', 'blade', {}, null);
    R.loadZone('reach', C.ZONES.reach.entry[0], C.ZONES.reach.entry[1]);
    const count = id => G.enemies.filter(e => e.packId === id).length;
    assert(count('bellbook') === 2, 'bellbook spawned ' + count('bellbook') + ' members');
    assert(count('longstair') === 2, 'longstair spawned ' + count('longstair') + ' members');
    assert(count('pincer') === 4, 'pincer spawned ' + count('pincer') + ' members');
    assert(G.enemies.some(e => e.packRole === 'marker'), 'no marker spawned');

    // Approach one wing at runtime: contact should pull only that wing, not all four.
    const pincerPack = C.PACKS.find(p => p.id === 'pincer');
    G.enemies = G.enemies.filter(e => e.packId === 'pincer');
    G.player.x = pincerPack.members[0].pos[0]; G.player.y = pincerPack.members[0].pos[1];
    G.encounterCd = 0; G.mode = 'play';
    for (const e of G.enemies) { e.state = 'chase'; e.cd = 0; }
    R.update(1 / 60);
    assert(G.battle, 'the pincer wing never opened a battle');
    assert(G.battle.foes.length === 2, 'the pincer pulled ' + G.battle.foes.length + ' of 4 hounds from one wing');
    clearBattle();

    R.loadZone('grove', C.ZONES.grove.entry[0], C.ZONES.grove.entry[1]);
    assert(G.enemies.filter(e => e.packId === 'hushchoir').length === 3, 'hushchoir did not spawn in the grove');

    let wingGap = Infinity;
    for (const a of pincerPack.members.slice(0, 2)) {
      for (const b of pincerPack.members.slice(2)) wingGap = Math.min(wingGap, Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1]));
    }
    assert(wingGap > 230, 'pincer wings are only ' + Math.round(wingGap) + ' apart; no positioning choice');
    clearBattle();
    return '4 packs, 11 members; one wing pulls 2; wings ' + Math.round(wingGap) + ' apart';
  });

  check('encounters: pack roles change the battle line', () => pinned(() => {
    const packFoe = (packId, type, role, seed) => {
      const d = C.ENEMIES[type];
      return { type, hp: d.hp, maxHp: d.hp, name: d.name, scale: 1, seed, alive: true, dead: false, packId, packRole: role || '' };
    };
    const startPack = (packId, members, calling) => {
      clearBattle();
      R.newGame('Pack ' + packId, calling || 'blade', {}, null);
      clearBattle();
      R.startBattle(members.map((m, i) => packFoe(packId, m[0], m[1], i)), {});
      assert(G.battle, 'battle did not start for ' + packId);
      return G.battle;
    };
    const forceTurn = (b, foe) => {
      b.round = 2; b.queue = [foe]; b.turn = 0; b.phase = 'between'; b.t = .5;
      b.active = null; b.anim = null; b.pending = null;
      pump(b, 2.2);
    };

    const markedBattle = startPack('bellbook', [['proctor', 'marker'], ['legionnaire', 'bell']]);
    assert(markedBattle.pack && markedBattle.pack.ask === 'target priority', 'bellbook lost its tactical identity');
    const markedPlayer = markedBattle.party.find(c => c.isPlayer);
    markedPlayer.hp = markedPlayer.maxHp = 500;
    forceTurn(markedBattle, markedBattle.foes.find(f => f.packRole === 'marker'));
    assert(markedPlayer.marked > 0, 'the Proctor never marked a name');
    clearBattle();

    const houndLoss = marked => {
      const b = startPack('plain', [['hound', '']]);
      const p = b.party.find(c => c.isPlayer);
      p.hp = p.maxHp = 500; p.def = 0; p.ward = 0; p.guard = 0; p.shield = 0; p.marked = marked ? 2 : 0;
      forceTurn(b, b.foes[0]);
      return 500 - p.hp;
    };
    const unmarkedLoss = houndLoss(false), markedLoss = houndLoss(true);
    assert(markedLoss > unmarkedLoss * 1.15, 'marked damage ' + markedLoss + ' vs unmarked ' + unmarkedLoss + ' did not reach +25%');

    const bellBattle = startPack('bellbook', [['proctor', 'marker'], ['legionnaire', 'bell']]);
    const bellPlayer = bellBattle.party.find(c => c.isPlayer);
    bellPlayer.hp = bellPlayer.maxHp = 500; bellPlayer.def = 0;
    forceTurn(bellBattle, bellBattle.foes.find(f => f.packRole === 'bell'));
    assert(bellPlayer.hp < 500, 'the bell never landed');
    assert(bellBattle.log.some(l => l.includes('comes back around')), 'the bell did not swing twice');
    clearBattle();

    const guardBattle = startPack('longstair', [['legionnaire', 'bell'], ['legionnaire', '']], 'quarry');
    const guardPlayer = guardBattle.party.find(c => c.isPlayer);
    guardBattle.active = guardPlayer; guardBattle.phase = 'command';
    R.battleCommand('guard');
    assert(guardBattle.anim && guardBattle.anim.action.kind === 'guard', 'the real guard command did not start');
    for (let i = 0; i < 20 && !guardPlayer.guard; i++) R.update(1 / 20);
    assert(guardPlayer.guard === 2, 'the Quarry guard command did not set two charges');
    clearBattle();

    const bellLoss = guarded => {
      const b = startPack('longstair', [['legionnaire', 'bell'], ['legionnaire', '']], 'quarry');
      const p = b.party.find(c => c.isPlayer);
      p.hp = p.maxHp; p.def = 0; p.ward = 0; p.shield = 0; p.guard = guarded ? 2 : 0;
      const before = p.hp;
      forceTurn(b, b.foes[0]);
      return before - p.hp;
    };
    const openBell = bellLoss(false), guardedBell = bellLoss(true);
    assert(guardedBell < openBell, 'two-charge guard took ' + guardedBell + ' vs ' + openBell + ' unguarded');
    clearBattle();

    const hushBattle = startPack('hushchoir', [['quiet', ''], ['quiet', ''], ['hound', '']]);
    assert(hushBattle.pack && hushBattle.pack.ask === 'song timing', 'hushchoir lost its tactical identity');
    const hushPlayer = hushBattle.party.find(c => c.isPlayer);
    hushPlayer.voice = hushPlayer.maxVoice = 50;
    forceTurn(hushBattle, hushBattle.foes.find(f => f.type === 'quiet'));
    assert(hushPlayer.voice < 50, 'the Quiet did not take voice');
    clearBattle();

    return 'marker marks; marked hit ' + unmarkedLoss + ' -> ' + markedLoss + '; bell ' + openBell + ' -> ' + guardedBell + ' guarded; Quiet drains ' + (50 - hushPlayer.voice) + ' voice';
  }));

  return { ok: checks.every(c => c.ok), checks };
})()
