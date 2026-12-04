// ============================================================
//  content.js — the canon of Resonance: callings, people, dialogue,
//  quests, gear, recipes, skills, bestiary and the world's anchors.
//
//  Everything here is drawn from the repository's own books and bibles:
//  js/data.js (NPCS/TOPICS/ENEMIES/ITEMS/SONGS), the World Bibles, and
//  the rulings in story/Game Layer. New connective prose is written to
//  match their voices. Nothing in this file touches the classic game.
// ============================================================
'use strict';

window.RES = window.RES || {};

RES.CONTENT = (function () {
  // ---------------------------------------------------------------- callings
  // The six of js/data.js CLASSES, rebalanced for real-time play.
  const CALLINGS = {
    blade: {
      id: 'blade', name: 'Glass-Hand', hz: '174 Hz', sigil: 'glass',
      line: 'A bore-hand whose left arm is seam-glass.',
      blurb: 'Close the distance. Let the tideline pay for every victory.',
      role: 'Vanguard',
      pros: 'High health and melee pressure; kills mend you.',
      cons: 'Low voice and no ranged answer.',
      party: 'Vanguard — your companion takes 12% less damage while you stand.',
      desc: 'You worked a bore-head for the Consortium until a seam broke wrong and the glass found your hand. It drinks what it breaks. You keep it wrapped.',
      hp: 120, voice: 30, stamina: 100, speed: 1.0,
      weapon: 'sword', armor: 'jerkin', cloak: '#6f2f26',
      passive: 'Glass Tideline: every third light hit sends glass shards.',
      skills: ['b_edge'],
      start: { pellets: 3, tonic: 2 },
    },
    cantor: {
      id: 'cantor', name: 'Cantor', hz: '174 Hz', sigil: 'note',
      line: 'A parish singer with no blade and a deep song-list.',
      blurb: 'Stay behind the blade. Mend what is broken. Spend your voice where it changes the room.',
      role: 'Support',
      pros: 'Deep voice, cheap songs, and the strongest heals in the line.',
      cons: 'Lowest health and light armour; weak alone.',
      party: 'Refrain — every party battle heal is 15% stronger.',
      desc: 'An old orchard-cantor taught you the tending note and the falling fifth. You followed your parish north when the reeds went. You have never carried a sword.',
      hp: 92, voice: 80, stamina: 90, speed: 1.0,
      weapon: 'knife', armor: 'gambeson', cloak: '#2f5a4a',
      passive: 'Cantor\'s Ear: songs cost a fifth less voice.',
      skills: ['s_tending'],
      start: { tonic: 3, honey: 2 },
    },
    corsair: {
      id: 'corsair', name: 'Corsair', hz: '639 Hz', sigil: 'shot',
      line: 'Rust Coast crew, put down inland and not sent for.',
      blurb: 'Hit first, move often, and never let anything corner you.',
      role: 'Skirmisher',
      pros: 'Fastest walk and dodge; Quick Hands reloads your pistol.',
      cons: 'Thin staying power and little voice for songs.',
      party: 'Boarding Step — the whole party gains +8 speed in battle.',
      desc: 'Seven crews, six ports you cannot pronounce, one inland run that left you at a mast in the Reach. You count casks, cartridges, shares and miles to salt water.',
      hp: 104, voice: 34, stamina: 112, speed: 1.08,
      weapon: 'pistol', armor: 'jerkin', cloak: '#8a5a2b',
      passive: 'Quick Hands: dodge costs less and reloads your shot.',
      skills: ['h_nine'],
      start: { pellets: 9, tonic: 2 },
    },
    archivist: {
      id: 'archivist', name: 'Catalogue Clerk', hz: '741 Hz', sigil: 'book',
      line: 'A conscripted clerk who walked out of a harvest-house.',
      blurb: 'Read the room before it reads you.',
      role: 'Controller',
      pros: 'Reads enemy intent, finds lore, and lands critical hits.',
      cons: 'Low health and a light knife; poor in a straight fight.',
      party: 'The Ledger — the party gains +8% critical chance.',
      desc: 'The Office taught you to copy a name without reading it. You read them anyway. You left the coat on its peg and walked out with nothing of theirs but what you remember.',
      hp: 88, voice: 60, stamina: 92, speed: 1.02,
      weapon: 'knife', armor: 'hood', cloak: '#3c3a44',
      passive: 'The Ledger: enemies reveal their intent sooner; more lore.',
      skills: ['s_name'],
      start: { tonic: 2, honey: 2, pellets: 2 },
    },
    penitent: {
      id: 'penitent', name: 'Flambeau Penitent', hz: '285 Hz', sigil: 'flame',
      line: 'A bearer of the glass-fire who stopped after one Rite.',
      blurb: 'Slow and loud, but hard to put down.',
      role: 'Warden',
      pros: 'Heavy health and Glass-fire burns that keep working.',
      cons: 'Slow, loud, and thin on voice.',
      party: 'Cinder Ward — the party takes 10% less from Hush attacks.',
      desc: 'You carried for the Flambeaux eleven years and held no rank. Then a Rite went wrong and the chapter wrote it down as right. You keep the ash in a jar.',
      hp: 138, voice: 46, stamina: 96, speed: .94,
      weapon: 'mace', armor: 'chain', cloak: '#5a2a22',
      passive: 'Glass-fire: heavy attacks burn; you take less from the Hush.',
      skills: ['b_guard'],
      start: { tonic: 2, whistle: 1 },
    },
    quarry: {
      id: 'quarry', name: 'Quarry-Hand', hz: '396 Hz', sigil: 'stone',
      line: 'A stonecutter come for scrip and a cage-ride.',
      blurb: 'Solve it with muscle and let the singers handle the rest.',
      role: 'Bulwark',
      pros: 'Highest health and stamina; Load-Bearing holds the guard.',
      cons: 'Lowest voice and the slowest step.',
      party: 'Underpin — the party takes 8% less damage.',
      desc: 'You cut millstones down the Flume until the Consortium bought the quarry and stopped wanting stone. You know the sound rock makes before it goes.',
      hp: 156, voice: 22, stamina: 124, speed: .96,
      weapon: 'maul', armor: 'brig', cloak: '#4b4437',
      passive: 'Load-Bearing: guard does not break on the first heavy blow.',
      skills: ['h_second'],
      start: { tonic: 2, pellets: 1 },
    },
  };

  // The top notes are deliberately expensive. A single route through all
  // three paths costs 66 points; the level-60 cap grants 60 (61 with the sap
  // choice), so a maxed character still has to leave tiers behind.
  function skillCost(id) {
    const s = SKILLS[id];
    if (!s) return 1;
    if (s.tier >= 9) return 5;
    if (s.tier >= 7) return 4;
    if (s.tier >= 4) return 2;
    return 1;
  }

  function skillReqMet(id, learned) {
    const s = SKILLS[id];
    if (!s) return false;
    const has = learned || {};
    if (!(s.req || []).every(r => has[r])) return false;
    if (s.reqAny && s.reqAny.length && !s.reqAny.some(r => has[r])) return false;
    return true;
  }

  function skillClosedBy(id, learned) {
    const s = SKILLS[id];
    if (!s || !s.excludes) return null;
    const has = learned || {};
    return s.excludes.find(r => has[r]) || null;
  }

  // ---------------------------------------------------------------- items
  // ids follow js/data.js where the item exists there.
  const ITEMS = {
    // materials
    herb: { name: 'Meadow Herb', kind: 'mat', icon: 'herb', value: 2, desc: 'Willow-bark, feverfew and something bitter. Bettany would know it.' },
    tallow: { name: 'Tallow', kind: 'mat', icon: 'flask', value: 2, desc: 'Rendered mutton fat. Lamps, salves, and the sealing of letters.' },
    hide: { name: 'Cured Hide', kind: 'mat', icon: 'hide', value: 5, desc: 'Scraped and smoked. It smells of the tannery and will not crack.' },
    hushwool: { name: 'Hush-Wool', kind: 'mat', icon: 'wool', value: 7, desc: 'Packed fleece from the Hedge-weavers. It swallows a footfall whole.' },
    thread: { name: 'Linen Thread', kind: 'mat', icon: 'thread', value: 2, desc: 'Strong, waxed, and patient.' },
    reed: { name: 'Flume-Reed', kind: 'mat', icon: 'reed', value: 3, desc: 'Cut green from a bed by the Flume. It holds any pitch you give it, and is dead by tomorrow.' },
    flint: { name: 'Knapped Flint', kind: 'mat', icon: 'stone', value: 3, desc: 'Black, glassy, and older than the Reach.' },
    brass: { name: 'Brass Fitting', kind: 'mat', icon: 'gear', value: 6, desc: 'From a lamp, a lock, or something that used to sing.' },
    silver: { name: 'Silver Mesh', kind: 'mat', icon: 'mesh', value: 12, desc: 'Fine mesh from a Proctor\'s mask. It still holds a note.' },
    glass: { name: 'Aether-Glass', kind: 'mat', icon: 'crystal', value: 14, desc: 'Crystallized song, green at the heart. Do not press it to your skin.' },
    v_scrap: { name: 'Bell-Bronze Scrap', kind: 'mat', icon: 'gear', value: 6, desc: 'A shard of a Legion bell. The Flambeaux pay for it.' },
    v_mesh: { name: 'Silver Proctor-Mesh', kind: 'mat', icon: 'mesh', value: 14, desc: 'From a Catalogue Proctor\'s mask. It whispers numbers.' },
    v_gear: { name: 'Brass Governor-Gear', kind: 'mat', icon: 'gear', value: 18, desc: 'From a Steam Golem\'s works. Still warm.' },
    v_fork: { name: 'Silver Tuning Fork', kind: 'mat', icon: 'fork', value: 32, desc: 'Tuned to 528. A Cantor would weep to hold it.' },
    // consumables
    tonic: { name: "Bettany's Tonic", kind: 'use', icon: 'flask', value: 5, stack: 9, heal: 42, desc: 'Honey, raw egg and willow-bark. Restores 42 health.' },
    honey: { name: 'Oiled Honey', kind: 'use', icon: 'jar', value: 4, stack: 9, voice: 30, desc: 'For the throat. Restores 30 voice.' },
    pellets: { name: 'Glass Shot', kind: 'use', icon: 'shot', value: 3, stack: 30, desc: 'Pellets of Aether-Glass. They break the Cacophony. Corsairs load three at a time.' },
    whistle: { name: 'Hush-Whistle', kind: 'use', icon: 'whistle', value: 6, stack: 3, desc: 'A reed-whistle from a hush-lamp. Keeps the Hush off without calling the hounds.' },
    lure: { name: 'Lure Reed', kind: 'use', icon: 'reed', value: 4, stack: 5, desc: 'A thin, high reed. It lies where it lands and sounds one note a long while. Idle listeners go to look.' },
    // equipment
    sword: { name: 'Short Sword', kind: 'weapon', icon: 'sword', value: 20, dmg: 15, speed: 1.0, reach: 62, desc: 'Consortium issue. Short, honest, and heavier than it looks.' },
    longsword: { name: 'Synod Longsword', kind: 'weapon', icon: 'sword', value: 48, dmg: 22, speed: .92, reach: 74, desc: 'Arsenal steel with a dead queen on the pommel. It rings on the backswing.' },
    knife: { name: "Carder's Knife", kind: 'weapon', icon: 'knife', value: 8, dmg: 10, speed: 1.25, reach: 48, desc: 'A mill-hand\'s knife, ground thin. Quiet work.' },
    maul: { name: 'Steam-Maul', kind: 'weapon', icon: 'maul', value: 100, dmg: 34, speed: .7, reach: 80, desc: 'Cinderhold iron with a pressure seam. It vents when it is about to swing.' },
    mace: { name: 'Bell-Bronze Mace', kind: 'weapon', icon: 'mace', value: 40, dmg: 26, speed: .82, reach: 66, desc: 'Cast from a melted bell. It rings against the Cacophony.' },
    spear: { name: 'Tuning-Fork Spear', kind: 'weapon', icon: 'spear', value: 42, dmg: 19, speed: .88, reach: 96, desc: 'A two-tined fork on an ash shaft. It keeps the hounds at arm\'s length.' },
    pistol: { name: 'Boarding Pistol', kind: 'weapon', icon: 'shot', value: 30, dmg: 15, speed: 1.05, reach: 62, desc: 'Rust Coast work: a short barrel, a brass guard, and three glass pellets to a load. It carries like a sword and answers like a bell.' },
    glassblade: { name: 'Glass-Edge Longsword', kind: 'weapon', icon: 'sword', value: 90, dmg: 28, speed: .96, reach: 78, glass: true, desc: 'A longsword with a seam of raw glass brazed to the edge. It drinks what it breaks.' },
    // armour
    hood: { name: 'Hush-Cloth Hood', kind: 'armor', icon: 'hood', value: 16, slot: 'head', def: 3, desc: 'Packed-wool from the Hedge-weavers. Your own breathing goes soft inside it.' },
    gambeson: { name: 'Quilted Gambeson', kind: 'armor', icon: 'armor', value: 14, slot: 'body', def: 6, desc: 'Linen and wool in layers. Quiet, warm, better than nothing.' },
    jerkin: { name: "Tanner's Leather Jerkin", kind: 'armor', icon: 'armor', value: 24, slot: 'body', def: 9, desc: 'Jabez Barker\'s work. Oiled so it doesn\'t creak.' },
    hushcoat: { name: 'Hush-Cloth Coat', kind: 'armor', icon: 'coat', value: 42, slot: 'body', def: 7, desc: 'The Hedge\'s own wool. You move inside it like a held breath.' },
    brig: { name: 'Consortium Brigandine', kind: 'armor', icon: 'armor', value: 58, slot: 'body', def: 15, desc: 'Riveted plates under company canvas, stamped with a serial.' },
    chain: { name: 'Synod Chainmail', kind: 'armor', icon: 'armor', value: 75, slot: 'body', def: 18, desc: 'Arsenal mail. It shushes and chinks with every step.' },
    wardencoat: { name: 'Hedge-Warden Coat', kind: 'armor', icon: 'coat', value: 84, slot: 'body', def: 14, hush: true, desc: 'Layered hush-wool over a leather core, with thorn-clasps at the throat. The dark leans away from it.' },
    softboots: { name: 'Soft Boots', kind: 'armor', icon: 'boot', value: 9, slot: 'feet', def: 3, desc: 'Felt-soled. The cobbles hardly hear you.' },
    buckler: { name: 'Corsair Buckler', kind: 'armor', icon: 'shield', value: 14, slot: 'off', def: 5, desc: 'A fist-sized shield for close work on a deck.' },
    wardenbuckler: { name: "Warden's Buckler", kind: 'armor', icon: 'shield', value: 46, slot: 'off', def: 9, desc: 'Bell-bronze on a hide face, with a whistle in the boss for the dark hours.' },
    // valuables
    sovereigns: { name: 'Sovereigns', kind: 'gold', icon: 'coin', desc: 'Synod coin stamped with a dead queen.' },
    scrap: { name: 'Bell-Bronze Scrap', kind: 'mat', icon: 'gear', value: 6, desc: 'A shard of a Legion bell. The Flambeaux pay for it.' },
    fork_charm: { name: 'Silver Tuning Fork', kind: 'ward', icon: 'fork', value: 60, desc: 'A fork tuned to 528, worn at the belt. Songs deal +25% and cost less.' },
    writ: { name: 'Consortium Writ', kind: 'quest', icon: 'scroll', desc: 'Factor Vosk\'s seal, and a promise with very small writing at the bottom.' },
    coil: { name: 'Reverse-Phase Coil', kind: 'quest', icon: 'coil', desc: 'Brass and copper wound around a green-gold Growth crystal. Seated in the bore\'s lock it will throw the bit a quarter-tone wrong.' },
    charts: { name: "Tobiah's Charts", kind: 'quest', icon: 'scroll', desc: 'The night-shift charts of the Oakhaven works, and the only honest copy of the Vance Sequence, Revision Seven.' },
    pass: { name: 'Consortium Pass', kind: 'quest', icon: 'key', desc: 'Factor Vosk\'s seal. It opens the shaft from the quarry to the Root-vault.' },
    boots: { name: "Davin's Boots", kind: 'quest', icon: 'boot', desc: 'A dead boy\'s boots, worn at the heel. Rooke asked that they go to his mother.' },
    core: { name: 'Cracked Lilac Core', kind: 'quest', icon: 'crystal', desc: 'A Legionnaire\'s glass core, cracked. It said a name three times before it stopped.' },
    sap_list: { name: "Rooke's List", kind: 'quest', icon: 'scroll', desc: 'Names, addresses, and the dates the Grafters chalked the doors. It is the Inquisitor\'s list, and it is also Rooke\'s.' },
    reed_split: { name: 'Split First Reed', kind: 'quest', icon: 'reed', desc: "Joram Pellow's First Reed, split down the slot by the frost. A cane keeps the cut it was given, and the cut was made for one pitch." },
    fleece: { name: 'Bundle of Carded Wool', kind: 'quest', icon: 'wool', value: 4, desc: 'Grey fleece from the Carders\' mill. Wound round a blade, it deadens a ringing strike a few times over.' },
    bough_log: { name: 'Iron-bough Log', kind: 'quest', icon: 'gear', desc: 'A length of iron-bough, heavy as a bell and nearly as willing to ring. Carry it; do not run with it.' },
    liftsilk: { name: 'Bolt of Lift-Silk', kind: 'quest', icon: 'thread', desc: 'Weaverling silk, strong enough to hold lift-gas. Three bolts will patch the Kestrel\'s number-three tank.' },
    valve: { name: 'Brass Relief Valve', kind: 'quest', icon: 'gear', desc: 'Stamped OK-CATALOGUE. Taken off the Office cutter that came down east of the Kestrel.' },
    press741: { name: 'Office Hand-Press, 741', kind: 'quest', icon: 'gear', desc: 'Forty pounds of iron and brass, a felted die, a dial that reads in Hertz. Ninety seconds, three questions, eight seconds of 741.' },
  };

  // ---------------------------------------------------------------- recipes
  // At the tannery bench (R). Field salves if the Hedge-wit skill is taken.
  const RECIPES = [
    { id: 'r_tonic', name: "Bettany's Tonic", out: ['tonic', 2], mats: [['herb', 2], ['tallow', 1]], kind: 'use', desc: 'Honey, raw egg and willow-bark, done properly.', effect: 'Restores 42 health. Two doses.' },
    { id: 'r_honey', name: 'Oiled Honey', out: ['honey', 2], mats: [['herb', 1], ['tallow', 1], ['thread', 1]], kind: 'use', desc: 'Warmed, strained, and sealed in wax.', effect: 'Restores 30 voice. Two doses.' },
    { id: 'r_lure', name: 'Lure Reed', out: ['lure', 2], mats: [['reed', 2], ['thread', 1]], kind: 'use', desc: 'A thin reed split and tuned to a note that carries.', effect: 'Draws idle enemies to where it lands.' },
    { id: 'r_whistle', name: 'Hush-Whistle', out: ['whistle', 1], mats: [['reed', 1], ['brass', 1], ['tallow', 1]], kind: 'use', desc: 'A reed set in a brass cup, tuned under the Narrow.', effect: 'Keeps the Hush off for thirty seconds.' },
    { id: 'r_hood', name: 'Hush-Cloth Hood', out: ['hood', 1], mats: [['hushwool', 3], ['thread', 2]], kind: 'armor', desc: 'Three thicknesses of Hedge wool, seamed over the ears.', effect: '+3 defence. Enemies hear you later.' },
    { id: 'r_wardencoat', name: 'Hedge-Warden Coat', out: ['wardencoat', 1], mats: [['hide', 2], ['hushwool', 4], ['thread', 3]], kind: 'armor', desc: 'A long coat with thorn-clasps, built the way the Hedge itself is.', effect: '+14 defence. The Hush hurts less.' },
    { id: 'r_buckler', name: "Warden's Buckler", out: ['wardenbuckler', 1], mats: [['hide', 2], ['scrap', 2], ['brass', 2]], kind: 'armor', desc: 'Bell-bronze over hide, with a whistle in the boss.', effect: '+9 defence. Perfect parries stagger harder.' },
    { id: 'r_glassblade', name: 'Glass-Edge Longsword', out: ['glassblade', 1], mats: [['longsword', 1], ['glass', 1], ['flint', 2]], kind: 'weapon', desc: 'A longsword with a seam of raw glass brazed to the edge, cooled in tallow.', effect: '28 damage. Hits leave glass shards.' },
    { id: 'r_fork', name: 'Silver Tuning Fork', out: ['fork_charm', 1], mats: [['silver', 2], ['scrap', 1], ['brass', 1]], kind: 'ward', desc: 'A fork tuned to 528, worn at the belt.', effect: 'Songs deal +25% and cost less.' },
  ];

  // ---------------------------------------------------------------- skills
  // Three paths, nine tiers each. Four tiers fork: taking one side closes the
  // other. One point per level to 60; the first node is free at level 1.
  const SKILLS = {
    b_edge:    { branch: 'blade', tier: 1, sigil: '✦', name: 'Keen Edge', desc: 'Light attacks deal +15% damage.', req: [] },
    b_momentum:{ branch: 'blade', tier: 2, sigil: '➤', name: 'Momentum', desc: 'The third light hit staggers for 40% more.', req: ['b_edge'] },
    b_riposte: { branch: 'blade', tier: 3, sigil: '⟡', name: 'Riposte', desc: 'A perfect parry opens a heavy counter for 2.2 s.', req: ['b_momentum'] },
    b_guard:   { branch: 'blade', tier: 4, sigil: '⛨', name: 'Iron Guard', desc: 'Guard costs 35% less stamina and blocks one heavy blow.', req: ['b_riposte'], excludes: ['b_duelist'] },
    b_duelist: { branch: 'blade', tier: 4, sigil: '⟢', name: "Duelist's Step", desc: 'Dodge costs 20% less; a perfect parry holds the opening 1 s longer.', req: ['b_riposte'], excludes: ['b_guard'], alt: true },
    b_whirl:   { branch: 'blade', tier: 5, sigil: '❋', name: 'Whirl', desc: 'Charged attacks strike all around you.', reqAny: ['b_guard', 'b_duelist'] },
    b_execute: { branch: 'blade', tier: 6, sigil: '☠', name: 'Executioner', desc: '+45% damage to staggered enemies.', req: ['b_whirl'], excludes: ['b_reaver'] },
    b_reaver:  { branch: 'blade', tier: 6, sigil: '⚒', name: "Reaver's Weight", desc: 'Heavy attacks deal +18% and restore 5 stamina when they land.', req: ['b_whirl'], excludes: ['b_execute'], alt: true },
    b_blooded: { branch: 'blade', tier: 7, sigil: '❖', name: 'Blooded', desc: 'Kills restore 10% health.', reqAny: ['b_execute', 'b_reaver'] },
    b_unbroken:{ branch: 'blade', tier: 8, sigil: '✧', name: 'Unbroken', desc: 'Survive one killing blow between rests.', req: ['b_blooded'], excludes: ['b_steadfast'] },
    b_steadfast:{ branch: 'blade', tier: 8, sigil: '⌁', name: 'Steadfast', desc: 'Guard takes 10% less damage; battle guard holds one extra blow.', req: ['b_blooded'], excludes: ['b_unbroken'], alt: true },
    b_glass:   { branch: 'blade', tier: 9, sigil: '◈', name: 'Glass Tideline', desc: 'Every hit leaves glass shards that cut again.', reqAny: ['b_unbroken', 'b_steadfast'], excludes: ['b_tideless'] },
    b_tideless:{ branch: 'blade', tier: 9, sigil: '◇', name: 'Tideless', desc: 'Every light hit leaves a glass shard, not only every third.', reqAny: ['b_unbroken', 'b_steadfast'], excludes: ['b_glass'], alt: true },

    s_tending: { branch: 'song', tier: 1, sigil: '♪', name: 'Tending Note', desc: 'Unlocks the mending song.', req: [] },
    s_breath:  { branch: 'song', tier: 2, sigil: '◌', name: 'Deep Breath', desc: '+30 voice and faster recovery.', req: ['s_tending'] },
    s_fifth:   { branch: 'song', tier: 3, sigil: '♭', name: 'Falling Fifth', desc: 'Unlocks the stunning fifth.', req: ['s_breath'] },
    s_root:    { branch: 'song', tier: 4, sigil: '⌂', name: 'Root Note', desc: 'Unlocks the ward of the Root.', req: ['s_fifth'], excludes: ['s_hum'] },
    s_hum:     { branch: 'song', tier: 4, sigil: '∿', name: 'Sustaining Hum', desc: 'Songs cost 10% less voice; Tending Note mends 10% more.', req: ['s_fifth'], excludes: ['s_root'], alt: true },
    s_name:    { branch: 'song', tier: 5, sigil: '✍', name: 'Read the Name', desc: 'Unlocks the name that stops a bell.', reqAny: ['s_root', 's_hum'] },
    s_chord:   { branch: 'song', tier: 6, sigil: '♬', name: 'Resonant Chord', desc: 'Songs echo once more, weaker.', req: ['s_name'], excludes: ['s_bright'] },
    s_bright:  { branch: 'song', tier: 6, sigil: '☼', name: 'Bright Air', desc: 'Songs deal +20%; the Root Note holds one more battle turn.', req: ['s_name'], excludes: ['s_chord'], alt: true },
    s_narrow:  { branch: 'song', tier: 7, sigil: '◍', name: 'Voice of the Narrow', desc: 'Songs draw far less attention.', reqAny: ['s_chord', 's_bright'] },
    s_grace:   { branch: 'song', tier: 8, sigil: '❀', name: "Cantor's Grace", desc: 'Casting grants a 40-point shield.', req: ['s_narrow'], excludes: ['s_hold'] },
    s_hold:    { branch: 'song', tier: 8, sigil: '⊂', name: 'Held Breath', desc: 'Songs grant every ally a 12-point ward.', req: ['s_narrow'], excludes: ['s_grace'], alt: true },
    s_unison:  { branch: 'song', tier: 9, sigil: '❂', name: 'Unison', desc: 'Songs also mend or ward your companion.', reqAny: ['s_grace', 's_hold'], excludes: ['s_choir'] },
    s_choir:   { branch: 'song', tier: 9, sigil: '❍', name: 'Choir of One', desc: 'Song echoes repeat at 75% strength instead of half.', reqAny: ['s_grace', 's_hold'], excludes: ['s_unison'], alt: true },

    h_step:    { branch: 'hedge', tier: 1, sigil: '❧', name: 'Quiet Step', desc: 'Move 15% faster; enemies notice you later.', req: [] },
    h_forager: { branch: 'hedge', tier: 2, sigil: '✿', name: 'Forager', desc: 'Harvest nodes give double.', req: ['h_step'] },
    h_nine:    { branch: 'hedge', tier: 3, sigil: '➶', name: 'Nine Lives', desc: 'Dodge costs 30% less stamina.', req: ['h_forager'] },
    h_second:  { branch: 'hedge', tier: 4, sigil: '↻', name: 'Second Wind', desc: 'Stamina returns twice as fast between blows.', req: ['h_nine'], excludes: ['h_fleet'] },
    h_fleet:   { branch: 'hedge', tier: 4, sigil: '⋙', name: 'Fleet', desc: 'Move 10% faster and dodge costs 15% less.', req: ['h_nine'], excludes: ['h_second'], alt: true },
    h_lamp:    { branch: 'hedge', tier: 5, sigil: '☼', name: 'Lantern-Keeper', desc: 'Your lamp burns brighter and reveals hidden caches.', reqAny: ['h_second', 'h_fleet'] },
    h_field:   { branch: 'hedge', tier: 6, sigil: '✚', name: 'Fieldcraft', desc: 'Brew tonics anywhere, without a bench.', req: ['h_lamp'], excludes: ['h_scavenge'] },
    h_scavenge:{ branch: 'hedge', tier: 6, sigil: '❦', name: 'Scavenger', desc: 'Enemies drop 50% more gold; harvest nodes give one extra.', req: ['h_lamp'], excludes: ['h_field'], alt: true },
    h_trophy:  { branch: 'hedge', tier: 7, sigil: '✧', name: 'Trophy', desc: '+25% experience from kills and quests.', reqAny: ['h_field', 'h_scavenge'] },
    h_watch:   { branch: 'hedge', tier: 8, sigil: '☾', name: 'Long Watch', desc: 'Resting restores all voice and one extra tonic charge.', req: ['h_trophy'], excludes: ['h_trail'] },
    h_trail:   { branch: 'hedge', tier: 8, sigil: '⌘', name: 'Trailwise', desc: 'Tonics restore 15 more health and 10 more voice.', req: ['h_trophy'], excludes: ['h_watch'], alt: true },
    h_ear:     { branch: 'hedge', tier: 9, sigil: '◉', name: 'Hollow Ear', desc: 'Enemy wind-ups are telegraphed half a second sooner.', reqAny: ['h_watch', 'h_trail'], excludes: ['h_longroad'] },
    h_longroad:{ branch: 'hedge', tier: 9, sigil: '⟁', name: 'The Long Road', desc: 'Resting also restores your companion and grants an extra tonic.', reqAny: ['h_watch', 'h_trail'], excludes: ['h_ear'], alt: true },
  };

  // ---------------------------------------------------------------- quests
  const QUESTS = {
    mq: {
      title: 'The Rite', kind: 'Chronicle',
      stages: [
        { obj: 'Speak with Lyra Ashgrove at her house on Cooper\'s Row.', journal: 'I came up the Greenroot road to Oakhaven on Nullday, autumn, 419 SR. The gate-warden will know where the Cantor lives.' },
        { obj: 'Ask Old Harrow to open the North Gate.', journal: 'Lyra asked me to carry word to Kaelen Vance, who lives outside the Hedge. The Church\'s Rite falls on Hearthday, nine days out. I must go north through the gate; Harrow will open it on her word.' },
        { obj: 'Find Kaelen Vance beyond the Hedge.', journal: 'Kaelen lives outside the Hedge, north past the hound-beds. Smell the charcoal before you see him. Do not answer anything that sounds like him.' },
        { obj: 'Recover the reverse-phase coil from Depot Three in the Quarry.', journal: 'Kaelen says a reverse-phase coil seated in the bore\'s lock will snap the bit. The coil is in Depot Three of the Quarry, behind a Legionnaire. Tobiah Marsh keeps the honest copy of the charts.' },
        { obj: 'Bring the coil back to Kaelen.', journal: 'I have the coil. Kaelen will want to see it before Hearthday.' },
        { obj: 'Walk with the column to the headframe on Hearthday.', journal: 'Hearthday. They have brought Lyra out in white. The Church holds the Pure Note over Oakhaven, and I am walking with the column to the quarry. The coil is in Kaelen\'s toolbag; nobody searches the supervising engineer\'s toolbag.' },
        { obj: 'Hold the casing while the coil turns the bit.', journal: 'The coil is seated and the lock has thrown. Steam Golems have come to the casing. I must hold the room until the bit snaps.' },
        { obj: 'Spend Aldric\'s sixty seconds.', journal: 'The bit snaps and the reservoir is opened. The Root drinks, and screams, and begins to grow. Oakhaven is going under in an hour. I must get to the mooring mast before the oaks close over it.' },
        { obj: 'Grab the line. Get the town aboard the Kestrel.', journal: 'The drum is turning and the hound is on the rope. Vane is counting to ten. Children first, four to a line.' },
        { obj: 'Find the Veil scribe in Whisper-Grove.', journal: 'Part Three: The Forgetting. The Kestrel has put down over Whisper-Grove, the drowned capital of the Spectral Woods, where seventy-four thousand people forgot themselves in a few days in 416. Find the Veil scribe: she will be in the Sunken Court, north up the causeway, where the names are thickest.' },
        { obj: 'Calm or destroy the Aegis Sentinel with Hymn 9.', journal: 'The Aegis Sentinel of the Cloister stood up out of its alcove: DEFEND THE SINGERS. It is iron and bell-bronze; blades do little. The hymn board behind the risers still reads HYMN 9.' },
        { obj: 'Steal an Office hand-press from the Malting.', journal: 'The Malting, the Office\'s harvest-house on the Cloister road, north-east of the Cloister. Take a press tuned to 741.' },
        { obj: 'Go down the Sunken Stair and face the Phantom Weaver.', journal: 'Under Whisper-Grove: the Whisper Catacombs. Five missing Hollows are cut out of their cocoons, and the Phantom Weaver waits in the loom chamber. Its shroud is woven out of Whisper-Grove\'s voices.' },
        { obj: 'Reach the Kestrel in the Deep Woods.', journal: 'Part Four: Coda. The Kestrel came down in the Deep Woods of the Spectral Woods, by the Mausoleum of Chords, with her number-three lift-tank holed. The Office cutter that hunted us came down a mile to the east. Talk to Vane, and to Lyra, at the fire.' },
        { obj: 'Patch the Kestrel\'s lift-tank.', journal: 'The Lift-Tank: three bolts of lift-silk from the weaverling nests, and the brass relief valve off the Office cutter. Tobiah can patch her for forty-mile hops.' },
        { obj: 'Ring the Cantors\' tombs to open the choir.', journal: 'The four scribes\' tombs in the Mausoleum of Chords are rung from the highest note to the lowest. That opens the bronze choir door.' },
        { obj: 'Hold the Wearer off Lyra while she sings the coda.', journal: 'Coda: in the clearing by the Mausoleum of Chords, inside the ring of lamps, Lyra will sing her father\'s office at full voice, eight bars in harmony with the thing that ate him, and the coda alone. Kaelen gets one strike, when it is inside the lamps and not before.' },
        { obj: 'Meet the Synod\'s herald.', journal: 'Somebody is coming up the south road to the camp, on foot, alone, in white and gold. A Synod herald.' },
      ],
    },
    boots: {
      title: "A Dead Boy's Boots", kind: 'Side',
      stages: [
        { obj: 'Carry Davin\'s boots to Orla Hale, behind the tannery.', journal: 'Rooke gave me Davin Hale\'s boots. His mother Orla is rooted into her chair on the lane behind the tannery and cannot come for them.' },
        { obj: 'Tell Rooke that Orla has them.', journal: 'Orla has her son\'s boots. Rooke asked to know when it was done.' },
      ],
    },
    crates: {
      title: 'What the Crates Say', kind: 'Side',
      stages: [
        { obj: 'Listen at the crates in the Kestrel\'s hold, at the mooring mast.', journal: 'Hetty Bram thinks the crates in the skyship\'s hold are talking. She asked me to go up the mast-ladder and listen.' },
        { obj: 'Tell Hetty what you heard.', journal: 'The crates are full of glass cores, and they say names. Hetty should hear it from me.' },
        { obj: 'Make Captain Vane hear them too.', journal: 'Hetty paid me twenty sovereigns and wants the corsair to hear the names in his own hold.' },
      ],
    },
    stones: {
      title: 'The Grey Wethers', kind: 'Side',
      stages: [
        { obj: 'Knock the five raddled stones in the drovers\' call.', journal: 'Sable says the stones in the Grey Wethers answer a drover\'s call. The order is cut on the old gate-stone: 3, 1, 5, 2, 4.' },
        { obj: 'Return to Sable.', journal: 'The stones sounded the whole flock at once. Sable will want to know.' },
      ],
    },
    sap: {
      title: "The Surgeon's List", kind: 'Side',
      stages: [
        { obj: 'Decide what to do with Rooke\'s list of sap-marks.', journal: 'Rooke keeps a list of every door the Grafters chalked. The Inquisitor has asked for it. He has been slow to find it.' },
        { obj: 'The list is gone. Rooke will hear of it.', journal: 'I have done what I said I would. Rooke should know.' },
      ],
    },
    reed: {
      title: 'A Reed for Pellow', kind: 'Side',
      closed: 'Ada went under the oaks with her door still open, and the reed went with her.',
      stages: [
        { obj: "Find Joram Pellow's note for Ada.", journal: "Ada Pellow, on Cooper's Row, has taken her husband's First Reed down. It split in the frost. Joram Pellow went into the ground in 418 with a stone on his tongue, and Ada can no longer hold his pitch. She wants it found, and a new reed cut. Old Tam, at the Flume crossing, kept the night watch with him. The engineer outside the gate can Listen to what a reed has kept." },
        { obj: 'Take the reed back to Ada.', journal: 'Old Tam hummed Joram Pellow\'s note at the Flume crossing: one low note, a hair under the bridge-post reed, about two hundred and three. I should take it back to Ada.' },
      ],
    },
    tomas: {
      title: 'The Ringing Wood', kind: 'Side',
      closed: 'Tomas\'s wagon went down the quarry road, and the iron-bough went with it.',
      stages: [
        { obj: "Fell Tomas's chalked iron-bough quietly.", journal: "Reeds-Miner Tomas is one load short for the Synod's quota day. The iron-bough he wants is chalked at the north-east end of the clearing, a stone's throw from where the hounds sleep, and it rings like a bell when struck. Wool from the mill on the blade, a gust of wind, or a thrown stone to draw the hounds off. Then carry the log to his wagon, and do not run. If a stroke rings and a hound comes up to the tree, Tomas will call the felling off until tomorrow." },
        { obj: 'Carry the iron-bough log to Tomas\'s wagon.', journal: "The iron-bough is down. The log lies at the foot of the stump, and it has to be carried to Tomas's wagon without running, or it will knock against everything I own." },
      ],
    },
    bees: {
      title: 'Telling the Bees', kind: 'Side',
      closed: 'Bettany\'s skeps went up into the new boughs, and the news went with them.',
      stages: [
        { obj: 'Murmur the news to Bettany\'s three skeps.', journal: "Bettany's bees have stopped coming home. In the Reach you tell the bees every birth and death, and nobody has told them anything since the Hedge went up. I am to murmur the news close to three skeps: behind Bettany's house (a birth), in the Governor's orchard (the dead), by the Chapel (the stranger, which is me)." },
        { obj: 'Tell Bettany that the bees are home.', journal: 'All three skeps have had their news. Bettany will want to hear it.' },
      ],
    },
    lamp: {
      title: 'The North Lamp', kind: 'Side',
      closed: 'The North Gate went under the oak before its lamp was returned.',
      stages: [
        { obj: 'Find a light for the North Gate: buy wax from Bettany, or take the Consortium\'s oil.', journal: 'The lamp over the North Gate has gone out, and Harrow will not leave his post to fill it. Wax from Bettany\'s stall, or oil from the Consortium\'s crates at the mast. He did not say which he would rather not know about.' },
        { obj: 'Take the light back to Old Harrow at the North Gate.', journal: 'I have a light for the gate. Harrow will want it before the dead hour, and he will want to know where it came from.' },
      ],
    },
    ledger: {
      title: 'The Quota Ledger', kind: 'Side',
      stages: [
        { obj: 'Decide what to do with the quarry ledger.', journal: 'Tobiah has found a second set of signatures on every load that leaves the quarry. The Synod will pay well for it. The men who cut the stone will not.' },
      ],
    },
    hound: {
      title: 'The Hound at the Flume', kind: 'Side',
      stages: [
        { obj: 'Go to the hound-bed north of the Flume crossing and decide what to do.', journal: 'A hound has been coming to the Flume crossing at the dead hour and sitting with Old Tam. It does not growl. Tam will not drive it off himself, and he will not say why.' },
      ],
    },
  };

  // ---------------------------------------------------------------- people
  // pos is in each zone's own pixels; look is the paper-puppet's palette.
  const NPCS = {
    lyra: {
      name: 'Lyra Ashgrove', short: 'Lyra', role: 'Cantor of Oakhaven', portrait: 'lyra',
      zone: 'oakhaven', pos: [1180, 1618], yaw: -1, tree: 'lyra', wander: 0,
      look: { skin: '#d8a77f', hair: '#8f3f27', hairStyle: 'braid', coat: '#2f4a3b', trim: '#d9c9a2', cloak: '#3d5c4b', accent: '#d9a441', dress: '#4a5a42', tall: 1.0, female: true },
      combat: { hp: 160, dmg: 8, speed: 2.2, range: 240, cooldown: 3.2, ability: 'tending' },
      barks: ['Keep low. The Hedge is listening.', 'The dead hour is a door left open.', 'Sing inside the Narrow, never above it.'],
    },
    harrow: {
      name: 'Old Harrow', short: 'Harrow', role: 'Gate-warden', portrait: 'harrow',
      zone: 'oakhaven', pos: [1410, 390], yaw: 1, tree: 'harrow', wander: 0,
      look: { skin: '#b98f6b', hair: '#a9a29a', beard: true, coat: '#4a3a2a', trim: '#7d6a49', cloak: '#5b4732', accent: '#a88a51', tall: 1.02 },
      barks: ['Gate\'s shut after dusk. Keep it low.', 'I\'ve kept a gate in this town eleven years.', 'Don\'t answer the Hedge. Whatever it sounds like.'],
    },
    hetty: {
      name: 'Hetty Bram', short: 'Hetty', role: 'The Boar & Dulcimer', portrait: 'hetty',
      zone: 'oakhaven', pos: [1030, 1040], yaw: 1, tree: 'hetty', wander: 0,
      look: { skin: '#c79a74', hair: '#6b5a42', hairStyle: 'bun', coat: '#5a3e2c', trim: '#c9b58f', apron: '#d8c9a8', tall: .98, female: true },
      barks: ['Beer\'s a copper. Rooms are a sovereign.', 'We do not sing in here. Not since Davin.', 'Wipe your boots or I\'ll wipe them for you.'],
    },
    rooke: {
      name: 'Anselm Rooke', short: 'Rooke', role: 'Surgeon-Grafter', portrait: 'rooke',
      zone: 'oakhaven', pos: [1130, 760], yaw: 1, tree: 'rooke', wander: 0,
      look: { skin: '#b58f72', hair: '#3a3530', hairStyle: 'short', beard: true, coat: '#2d2b2b', trim: '#7b7a70', apron: '#433f38', accent: '#8b8175', tall: 1.03 },
      barks: ['The sap-mark means past cutting.', 'I hold the saws. Somebody has to.', 'Keep your voice down in my surgery.'],
    },
    bettany: {
      name: 'Bettany', short: 'Bettany', role: 'Midwife & tonic-maker', portrait: 'bettany',
      zone: 'oakhaven', pos: [1330, 1080], yaw: -1, tree: 'bettany', wander: 0, shop: true,
      look: { skin: '#cfa47e', hair: '#8a6a48', hairStyle: 'bun', coat: '#5c4a35', apron: '#cdbb96', shawl: '#7a5b45', tall: .95, female: true },
      barks: ['Softly, love. What ails?', 'Tonic\'s five. Honey\'s four. Shot\'s three the three.', 'I have hummed half this town into the world.'],
    },
    vosk: {
      name: 'Factor Adela Vosk', short: 'Vosk', role: 'Consortium of Bores', portrait: 'vosk',
      zone: 'oakhaven', pos: [1810, 1460], yaw: -1, tree: 'vosk', wander: 0,
      look: { skin: '#c9a58a', hair: '#2e2a27', hairStyle: 'sleek', coat: '#2a2f33', trim: '#9aa3a8', cloak: '#1f2427', accent: '#b7c0c5', tall: 1.04, female: true },
      barks: ['The Consortium pays this town\'s bread.', 'Pitch has a colour, through these lenses.', 'I have Legionnaires. You have a voice.'],
    },
    aldric: {
      name: 'Governor Aldric Vance', short: 'Aldric', role: 'Governor of Oakhaven', portrait: 'aldric',
      zone: 'oakhaven', pos: [1860, 1400], yaw: -1, tree: 'aldric', wander: 0,
      look: { skin: '#b99272', hair: '#cfc6b4', hairStyle: 'short', beard: true, coat: '#3b2f2a', trim: '#b79a5f', cloak: '#2a2622', accent: '#d9a441', tall: 1.05 },
      barks: ['The seal of Queen Maelis bids you welcome.', 'I have the Factor at one shoulder and the Church at the other.', 'Be brief.'],
    },
    orla: {
      name: 'Orla Hale', short: 'Orla', role: 'Rooted', portrait: 'orla',
      zone: 'oakhaven', pos: [700, 1160], yaw: 1, tree: 'orla', wander: 0,
      look: { skin: '#b28d6c', hair: '#a8a194', hairStyle: 'long', coat: '#4a4235', shawl: '#5b5443', rooted: true, tall: .9, female: true },
      barks: ['Mind the roots on the floor. They are mine.', 'I am a tree with a tongue.', 'I heard my son sing my harvest song.'],
    },
    ada: {
      name: 'Ada Pellow', short: 'Ada', role: "Widow of Cooper's Row", portrait: 'townswoman',
      zone: 'oakhaven', pos: [1130, 1938], yaw: -1, tree: 'ada', wander: 0,
      look: { skin: '#c9a07a', hair: '#cfc6b4', hairStyle: 'bun', coat: '#4a3a2c', shawl: '#6e5a46', apron: '#c9bda4', tall: .92, female: true },
      barks: ['Good day to you. Softly.', 'Does it ring? True enough, I suppose.', 'I have buried a husband and I have hung his reed twice.'],
    },
    pim: {
      name: 'Pim Carder', short: 'Pim', role: 'Mill-hand', portrait: 'pim',
      zone: 'oakhaven', pos: [2150, 1170], yaw: -1, tree: 'pim', wander: 1,
      look: { skin: '#d6ad86', hair: '#7a5638', hairStyle: 'short', coat: '#6b5540', accent: '#8a6a48', tall: .8 },
      barks: ['Mam says I\'m not to talk about my hands.', 'I\'m not supposed to be out.', 'Something whistled my whistle from the culvert.'],
    },
    vane: {
      name: 'Captain Vane', short: 'Vane', role: 'The Drift-Kestrel', portrait: 'vane',
      zone: 'oakhaven', pos: [2320, 690], yaw: -1, tree: 'vane', wander: 0,
      look: { skin: '#a97b58', hair: '#2f2a26', hairStyle: 'short', beard: true, coat: '#3f5a63', trim: '#c8b083', cloak: '#7a3f2c', accent: '#d9a441', hat: true, tall: 1.02 },
      barks: ['Every sailor dies, friend.', 'I\'ve been very carefully not asking for two years.', 'Children first, four to a line.'],
    },
    kaelen: {
      name: 'Kaelen Vance', short: 'Kaelen', role: 'The Dissonant Blade', portrait: 'kaelen',
      zone: 'reach', pos: [2620, 1100], yaw: -1, tree: 'kaelen', wander: 0,
      look: { skin: '#b58d72', hair: '#2c2826', hairStyle: 'mess', coat: '#3a342d', trim: '#6f6758', cloak: '#2b2722', glassArm: true, accent: '#77e4d2', tall: 1.04 },
      combat: { hp: 200, dmg: 20, speed: 2.5, range: 70, cooldown: 5.5, ability: 'dissonant' },
      barks: ['No sound carries over that bed. Say what you came to say.', 'I don\'t build things anymore. I know how they break.', 'The hounds let you past. You came quietly. Good.'],
    },
    sable: {
      name: 'Sable', short: 'Sable', role: 'Archivist of the Veil', portrait: 'sable',
      zone: 'reach', pos: [2980, 1260], yaw: -1, tree: 'sable', wander: 0,
      look: { skin: '#c4b3a2', hair: '#1f1d1e', hairStyle: 'long', coat: '#2b2a2f', trim: '#9b9686', cloak: '#232328', accent: '#c0a6ff', tall: 1.0, female: true },
      barks: ['Names are the only things the Office cannot copy true.', 'A Hollow is a name with nowhere to go.', 'You are carrying more than you think.'],
    },
    tam: {
      name: 'Old Tam', short: 'Tam', role: 'Flume-crossing watchman', portrait: 'townsman',
      zone: 'reach', pos: [2520, 1960], yaw: 1, tree: 'tam', wander: 0,
      look: { skin: '#b08a66', hair: '#c8c1b2', hairStyle: 'short', beard: true, coat: '#4a4436', trim: '#8a7a5a', tall: .96 },
      barks: ['Hm? Joram? Ask me after.', 'Two winters on the bridge, the two of us.', 'He hummed. One note, low.'],
    },
    tomas: {
      name: 'Reeds-Miner Tomas', short: 'Tomas', role: 'Timber-cutter', portrait: 'townsman',
      zone: 'reach', pos: [2010, 2440], yaw: -1, tree: 'tomas', wander: 0,
      look: { skin: '#b08560', hair: '#5a4a38', hairStyle: 'short', beard: true, coat: '#4b4133', trim: '#85724f', apron: '#5d5342', glove: true, tall: 1.02 },
      barks: ['The wagons do not creak any more. They hum.', 'Quiet, mind. The bough rings like a bell.', 'Carry it. Do not run with it.'],
    },
    tobiah: {
      name: 'Tobiah Marsh', short: 'Tobiah', role: 'Junior Engineer', portrait: 'tobiah',
      zone: 'depot', pos: [460, 720], yaw: 1, tree: 'tobiah', wander: 0,
      look: { skin: '#b98d67', hair: '#4a3a2a', hairStyle: 'short', coat: '#48544f', trim: '#8c8f7f', apron: '#5d5342', tall: .97 },
      barks: ['Night shift. Keep it under the pumps.', 'The Legionnaire in Depot Three walks when it hears boots.', 'I signed on to drill, not to whatever Stage Nine is.'],
    },
    sablewg: {
      name: 'Sable', short: 'Sable', role: 'Archivist of the Veil', portrait: 'sable',
      zone: 'grove', pos: [1180, 1580], yaw: 1, tree: 'sablewg', wander: 0,
      look: { skin: '#c4b3a2', hair: '#1f1d1e', hairStyle: 'long', coat: '#2b2a2f', trim: '#9b9686', cloak: '#232328', accent: '#c0a6ff', tall: 1.0, female: true },
      barks: ['A Hollow is a name with nowhere to go.', 'I am a list, not a cure.', 'The water remembers. That is the trouble with it.'],
    },
    vanedw: {
      name: 'Captain Vane', short: 'Vane', role: 'The Drift-Kestrel', portrait: 'vane',
      zone: 'deepwoods', pos: [1180, 1800], yaw: 1, tree: 'vanedw', wander: 0,
      look: { skin: '#a97b58', hair: '#2f2a26', hairStyle: 'short', beard: true, coat: '#3f5a63', trim: '#c8b083', cloak: '#7a3f2c', accent: '#d9a441', hat: true, tall: 1.02 },
      barks: ['Children first, four to a line.', 'I did not cut the line this time.', 'She will lift. Do not tell her I said so.'],
    },
  };

  // Ambient people, no trees: they give the town its breath.
  const CROWD = [
    { name: 'Hob the carter', zone: 'oakhaven', pos: [1390, 1260], look: { skin: '#b98d67', coat: '#4a3f33', apron: '#6b5c47', tall: .98 }, wander: 3, lines: ['Cart\'s stuck again. Third time this week.', 'They took the bells for bore-teeth, you know.', 'Mind the puddle. It\'s deeper than it looks.'] },
    { name: 'Mags', zone: 'oakhaven', pos: [1730, 1210], look: { skin: '#cfa47e', female: true, hair: '#6b4a35', hairStyle: 'bun', coat: '#5b4a3a', shawl: '#8a6a50', tall: .95 }, wander: 2, lines: ['My fingernails grew a quarter-inch between dusk and dawn.', 'Nobody remarks on anything lately.', 'Keep your lamp lit, love.'] },
    { name: 'Nell Carder', zone: 'oakhaven', pos: [2190, 1240], look: { skin: '#c79a74', female: true, hair: '#5a3e2c', hairStyle: 'braid', coat: '#4a3a2c', apron: '#b9a684', tall: .96 }, wander: 0, lines: ['He has a cough. It is not a cough.', 'The Grafters posted an inspection. I will not let them in.', 'Not today. Please.'] },
    { name: 'Sexton Orrin', zone: 'oakhaven', pos: [1980, 1250], look: { skin: '#a98063', hair: '#8f8a80', beard: true, coat: '#2f2c2a', trim: '#6f6a60', tall: 1.0 }, wander: 1, lines: ['The dead are buried with bound jaws.', 'We have not rung a bell since the Synod took them.', 'Ask me quietly. I am used to quiet.'] },
    { name: 'Parish watch', zone: 'oakhaven', pos: [1600, 620], look: { skin: '#b58d6b', coat: '#3a3b36', trim: '#7d7a63', kettle: true, tall: 1.02 }, wander: 2, lines: ['North Gate is that way. Harrow has it.', 'Keep the peace and there\'s no trouble.', 'Nothing to see. Move along.'] },
    { name: 'Raft-hand', zone: 'reach', pos: [1890, 2020], look: { skin: '#a97b58', coat: '#4a5a4a', apron: '#5d5342', tall: 1.0 }, wander: 2, lines: ['The Flume runs sweeter every year. That\'s not good.', 'Watch the pack on the common after dark.', 'Sit at our fire if you\'re cold.'] },
    { name: 'Pilgrim', zone: 'grove', pos: [1500, 1480], look: { skin: '#c4b3a2', coat: '#5a5460', cloak: '#3a3540', tall: 1.0 }, wander: 1, lines: ['The statues are not drowned. They are listening.', 'Do not touch the water at the dead hour.', 'The Spire still holds its note, they say.'] },
  ];

  // Oakhaven keeps hours. The same five people walk a different round before
  // noon, at market, at dusk and after the dead hour; the route changes where
  // they stand, not who they are. Points stay on the square and its streets.
  const CROWD_ROUTES = {
    'Hob the carter': {
      morning:   [[1390, 1260], [1320, 1180], [1320, 1100], [1400, 1050], [1500, 1080], [1560, 1160]],
      afternoon: [[1390, 1260], [1500, 1200], [1640, 1160], [1740, 1180], [1800, 1250], [1700, 1290]],
      evening:   [[1390, 1260], [1300, 1300], [1240, 1380], [1320, 1450], [1460, 1400]],
      night:     [[1390, 1260], [1420, 1340], [1400, 1440], [1300, 1500], [1220, 1420]],
    },
    Mags: {
      morning:   [[1730, 1210], [1660, 1150], [1600, 1090], [1650, 1030], [1730, 1040]],
      afternoon: [[1730, 1210], [1800, 1150], [1880, 1120], [1940, 1180], [1840, 1240]],
      evening:   [[1730, 1210], [1700, 1280], [1660, 1330], [1700, 1400], [1780, 1360]],
      night:     [[1730, 1210], [1780, 1280], [1820, 1360], [1760, 1440], [1690, 1380]],
    },
    'Nell Carder': {
      morning:   [[2190, 1240], [2230, 1180], [2280, 1120], [2320, 1180], [2250, 1230]],
      afternoon: [[2190, 1240], [2120, 1180], [2060, 1120], [1980, 1160], [2040, 1240]],
      evening:   [[2190, 1240], [2120, 1300], [2040, 1340], [1980, 1280], [2060, 1220]],
      night:     [[2190, 1240], [2220, 1320], [2180, 1400], [2100, 1440], [2060, 1360]],
    },
    'Sexton Orrin': {
      morning:   [[1980, 1250], [1960, 1150], [1940, 1050], [1920, 960], [1900, 920]],
      afternoon: [[1980, 1250], [1900, 1200], [1840, 1130], [1860, 1040], [1900, 960]],
      evening:   [[1980, 1250], [1920, 1300], [1860, 1360], [1800, 1320], [1860, 1260]],
      night:     [[1980, 1250], [1940, 1330], [1880, 1400], [1820, 1360], [1900, 1280]],
    },
    'Parish watch': {
      morning:   [[1600, 620], [1560, 700], [1540, 800], [1560, 900], [1600, 960]],
      afternoon: [[1600, 620], [1640, 700], [1680, 780], [1640, 860], [1600, 920]],
      evening:   [[1600, 620], [1600, 740], [1600, 860], [1540, 940], [1500, 880]],
      night:     [[1600, 620], [1540, 560], [1500, 500], [1560, 460], [1600, 520]],
    },
  };

  // ---------------------------------------------------------------- dialogue
  // Effects receive the game facade g. Every branch is reachable in play.
  const D = {};

  // ---- Lyra ---------------------------------------------------------------
  D.lyra = {
    start(g) {
      if (g.flag('part3')) return 'gone';
      if (g.flag('mq_stage') >= 6) return 'column';
      if (g.flag('mq_stage') >= 5) return 'hearthday';
      if (g.flag('mq_stage') >= 4) return 'coil_return';
      if (g.flag('mq_stage') >= 3) return 'coil_waiting';
      if (g.flag('mq_stage') >= 2) return 'past_hedge';
      if (g.flag('lyra_met')) return 'again';
      return 'first';
    },
    nodes: {
      first: {
        text: 'You came. Close the door — the latch sticks, it always sticks. Sit where the lamp can see you.\n\nI have a thing to ask that I should not ask anyone. The Consortium has set a Rite for Hearthday. Nine days. Stage Nine of a method called the Vance Sequence, and it wants a Cantor to hold the note at the casing. I am the local source.',
        choices: [
          { t: 'What happens at the Rite?', to: 'rite', tag: 'lore' },
          { t: 'Why me?', to: 'why', tag: 'lore' },
          { t: 'I will do it. What must I do?', to: 'ask', tag: 'quest', do: g => { g.flag('lyra_met', 1); } },
          { t: 'You should find someone else.', to: 'refuse', tag: 'lore' },
        ],
      },
      rite: {
        text: 'A four-hour unison hold at 174. A collar at my throat and a wire through my voice, and the Root will sleep for them, and then they will drink it.\n\nThey did the same at the Dawning Spire in 412. The Light heard its own note held for it, and it asked a question, and it let go. Forty singers. Three hundred days. I have read the accounts. No one who was there calls it a triumph.',
        choices: [
          { t: 'And the Cantor — you — are the fuse?', to: 'fuse', tag: 'lore' },
          { t: 'Then we break the Rite.', to: 'ask', tag: 'quest', do: g => { g.flag('lyra_met', 1); } },
        ],
      },
      fuse: {
        text: 'The margin of Revision Seven says: <i>on failure of the hold, slippage is to be absorbed by the source.</i> The source is the Cantor. It is a polite word for a wick.\n\nI would rather not be a martyr. A martyr is just a musician who gave up before the coda.',
        choices: [
          { t: 'Then we break the bore instead.', to: 'ask', tag: 'quest', do: g => { g.flag('lyra_met', 1); } },
          { t: 'I need to think.', to: null },
        ],
      },
      why: {
        text: 'Because you walked in from outside the Hedge, and you are still asking questions instead of making a bargain. Everyone inside this town has something to lose that the Consortium can name.\n\nYou have a voice. That is the whole of it. Good voices are scarce in the Reach, and the ones that are left have learned to keep quiet.',
        choices: [
          { t: 'All right. Tell me what to do.', to: 'ask', tag: 'quest', do: g => { g.flag('lyra_met', 1); } },
          { t: 'Not yet.', to: null },
        ],
      },
      refuse: {
        text: 'I could. There is a boy at the mill who has begun to put out roots, and a surgeon who is tired, and a Governor who sold us the hole we are standing in. Any of them would go if I asked, and every one of them would be dead before Hearthday.\n\nI am not asking for courage. I am asking for legs.',
        choices: [
          { t: 'Then I will go.', to: 'ask', tag: 'quest', do: g => { g.flag('lyra_met', 1); } },
          { t: 'I am sorry.', to: null },
        ],
      },
      ask: {
        text: 'Kaelen Vance wrote the method. He lives outside the Hedge, north past the hound-beds, in a charcoal-burner\'s hut. The hounds do not touch him. People say that tells you something.\n\nHarrow will open the gate on my word. Take these — glass shot, and a tonic of Bettany\'s. Go quietly, and do not sing beyond the Hedge, whatever you hear. Not even if it sounds like me.',
        choices: [
          { t: 'I will bring him back.', to: 'setout', tag: 'quest', do: g => { g.startQuest('mq', 1); g.flag('need_gate', 1); g.give('pellets', 4); g.give('tonic', 2); g.companion('lyra'); g.unlock('lyra'); } },
          { t: 'What did he do?', to: 'kaelenstory', tag: 'lore' },
        ],
      },
      kaelenstory: {
        text: 'He was my shadow when we were children. He left at seventeen for the Conservatory of Bores, and came back with an arm of glass and no words.\n\nHe calibrated the bore at the Dawning Spire. Forty singers held the note, and he was the hand at the wire. He has decided he does not deserve the inside of the Hedge. I have decided that is a child\'s arithmetic, but he is very good at arithmetic.',
        choices: [
          { t: 'I will bring him back.', to: 'setout', tag: 'quest', do: g => { g.startQuest('mq', 1); g.flag('need_gate', 1); g.give('pellets', 4); g.give('tonic', 2); g.companion('lyra'); g.unlock('lyra'); } },
        ],
      },
      setout: {
        text: 'I will walk as far as the gate with you. Past it, I am only a voice someone wants on a wire.\n\nOne thing. If you meet a woman in the mist east of his hut — pale, writing in a book by a lamp — do not tell the proctors. The Office has been asking at the gate for a woman with a ledger. Whatever she has, they want it back badly.',
        next: null,
      },
      again: {
        text: 'The gate is north. Harrow has it, and he is expecting you. I will keep the lamp lit.',
        choices: [
          { t: 'Tell me about the Rite again.', to: 'rite', tag: 'lore' },
          { t: 'What is beyond the Hedge?', to: 'beyond', tag: 'lore' },
          { t: 'I will come back.', to: null },
        ],
      },
      beyond: {
        text: 'The Long Common, then the quarry road, then Greenroot Wood if you walk far enough. Hound-beds in the hollows. A drover\'s halt at the Three Pines. And east of all of it, an arch of lilac marble that should not be standing, and beyond that the drowned capital.\n\nThe Reach is bigger than the Hedge. That is the trouble with walls.',
        choices: [
          { t: 'And the grey stones?', to: 'wethers', tag: 'lore' },
          { t: 'I will come back.', to: null },
        ],
      },
      wethers: {
        text: 'The Grey Wethers. A flock of stones lying in the grass like sheep lying down. Every one gives a note when knocked. In a high wind the whole flock sounds by itself, and the drovers say that is the country remembering a road.\n\nThere is an old call cut on the gate-stone. Three, one, five, two, four. Do not ask me what it means. I only sing it.',
        choices: [{ t: 'I will remember it.', to: null, do: g => g.unlock('wethers') }],
      },
      coil_waiting: {
        text: 'You have not gone to the quarry yet. Kaelen will not come in from the cold for a promise.\n\nThe headframe stands west of his hut, over a green-lit shaft. Depot Three is inside. Whatever walks there used to be somebody, and it will murmur about a blue jug. Do not listen long.',
        choices: [
          { t: 'What is the coil?', to: 'coilstory', tag: 'lore' },
          { t: 'I am going now.', to: null },
        ],
      },
      coilstory: {
        text: 'A reverse-phase coil throws the bit a quarter-tone wrong. The bore does not break; it corrects itself into a note it cannot hold, and snaps.\n\nKaelen builds things that break from the inside. It is the only way he knows to be useful.',
        choices: [{ t: 'I am going now.', to: null }],
      },
      coil_return: {
        text: 'You have it. I can hear it from here — the coil sings against the lamp.\n\nTake it to him. He will give you the pass, and then it is Hearthday, and I will be in white, and the town will hum under the Pure Note where they cannot punish it. When the lock throws, I will sing the falling fifth. You will need to be at the casing with him.',
        choices: [{ t: 'I will be there.', to: null, do: g => { g.stage('mq', 5); } }],
      },
      hearthday: {
        text: 'Go down by the shaft. The pass opens it. Kaelen will be at the casing with the needle, and his hands will be shaking, and that is all right.\n\nSeat the coil. Then run. If you hear me singing, keep going.',
        choices: [
          { t: 'What if I can save you instead?', to: 'save', tag: 'lore' },
          { t: 'I will see you after.', to: null },
        ],
      },
      save: {
        text: 'Then you will have to be very quick and very loud, and I will have to trust you.\n\nI have spent my whole life keeping my voice inside the Narrow. It would be a strange thing to spend it all at once.',
        choices: [{ t: 'I will come back for you.', to: null }],
      },
      column: {
        text: 'Hearthday. The Church holds the Pure Note over Oakhaven, and the town hums the Root note under it, too quietly to punish. They have walked me down in white, and the column has gone on to the quarry without me.\n\nGo after them. Kaelen is at the casing with the needle. Seat the coil, and I will sing the fifth.',
        choices: [
          { t: 'What if I can save you instead?', to: 'save', tag: 'lore' },
          { t: 'I will see you after.', to: null },
        ],
      },
      gone: {
        text: 'The door is a trunk now. The green paint is somewhere under the bark, and the lane is under the oaks.\n\nYou are not hearing me. The Hedge has been practising.',
        next: null,
      },
      epilogue: {
        text: 'Now we eat, and mend the roof, and teach the children the Narrow again. There is no grand ending to a town. There is only the next morning, and whether the bread rises.\n\nGo on. The light is good.',
        next: null,
      },
    },
  };

  // ---- Harrow -------------------------------------------------------------
  D.harrow = {
    start(g) {
      if (g.questActive('lamp')) return g.flag('lamp_light') ? 'lampTurnin' : 'lampWaiting';
      if (g.flag('lamp_closed') && !g.flag('lamp_done')) return 'lampClosed';
      if (g.flag('gate_open')) return 'open';
      if (g.flag('need_gate')) return 'ask';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Keep your voice down, friend, and welcome to what\'s left of Oakhaven. Gate\'s shut after dusk. It is not to keep you in.\n\nYou want the Cantor. Cooper\'s Row, south side of the square, the house with the green door. Go on. And keep it low.',
        choices: [
          { t: 'The lamp over your gate is out.', to: 'lamp', tag: 'quest', if: g => !g.flag('lamp_done') && !g.flag('part3') },
          { t: 'What is on the other side of the gate?', to: 'otherside', tag: 'lore' },
          { t: 'I will find her.', to: null, do: g => g.unlock('hedge') },
        ],
      },
      otherside: {
        text: 'The Long Common, and past it the quarry and the Greenroot road. Hound-beds in the hollows. Something that whistles the falling fifth at the dead hour and gets it exactly right, which nobody taught it.\n\nEleven years I\'ve kept a gate in this town. I do not open it after dark for anything with a voice I do not know.',
        choices: [{ t: 'I will find the Cantor.', to: null, do: g => g.unlock('hedge') }],
      },
      ask: {
        text: 'Lyra\'s word, is it. Then it is on her head.\n\nGo through, go quick, go quiet. His hut is north, past the hound-bed. You will smell the charcoal before you see it. Do not sing out there, and do not answer anything that sounds like him. The Hedge has been practising.',
        choices: [
          { t: 'Open it.', to: 'opened', tag: 'quest', do: g => { g.flag('gate_open', 1); g.stage('mq', 2); g.teleportHint('reach'); } },
          { t: 'The lamp over the gate is still out.', to: 'lamp', tag: 'quest', if: g => !g.flag('lamp_done') && !g.flag('part3') },
          { t: 'What is the hound-bed?', to: 'houndbed', tag: 'lore' },
        ],
      },
      houndbed: {
        text: 'A hollow in the common where the pack lies up. Walk the road and keep to the stones. If they come, do not run in a straight line, and do not stop to count them.',
        choices: [{ t: 'Open the gate.', to: 'opened', tag: 'quest', do: g => { g.flag('gate_open', 1); g.stage('mq', 2); g.teleportHint('reach'); } }],
      },
      opened: {
        text: 'There. The latch is stiff, and the third bar sticks, and if you are not back by the dead hour I will bar it anyway.\n\nGo on. And friend — if the Hedge says your name, it is not your name. It is only the shape of it.',
        next: null,
      },
      open: {
        text: 'Gate\'s open, and the town is quieter than it should be. That is the Rite coming. You can hear the censers on the road if you stand still.',
        choices: [
          { t: 'The lamp over your gate is out.', to: 'lamp', tag: 'quest', if: g => !g.flag('lamp_done') && !g.flag('part3') },
          { t: 'Anything on the road?', to: 'roads', tag: 'lore' },
          { t: 'I will be back before the dead hour.', to: null },
        ],
      },
      roads: {
        text: 'An Office column walked the quarry road at noon, taking names. Hounds on the common after dark. The raft-hands have a fire on the Stride; they will share it.\n\nAnd there is a light in the trees east of the engineer\'s hut. A woman with a book. The proctors have been asking after her twice today.',
        choices: [{ t: 'I will look.', to: null, do: g => g.unlock('sable') }],
      },
      lamp: {
        text: 'The lamp over the arch. It has been out since Nullday, and I have been standing under it in the dark like a fool with a key.\n\nI cannot leave the gate to fetch a light. Bettany keeps wax at her stall, and the Consortium keeps oil at the mast. I would rather not know which one you choose. I would rather have the lamp lit.',
        choices: [
          { t: 'I will find a light.', to: null, tag: 'quest', do: g => { g.startQuest('lamp', 0); } },
          { t: 'Not tonight.', to: null },
        ],
      },
      lampWaiting: {
        text: 'Bettany\'s stall, in the square. Or the Consortium\'s crates at the mast, if you can carry the smell of them.\n\nBefore the dead hour, friend. The dark out here is not the ordinary kind.',
        choices: [{ t: 'I am going.', to: null }],
      },
      lampTurnin: {
        text: 'There. The arch has a light under it again, and the road north looks like a road instead of a mouth.\n\nTake this. It is a warden\'s charm: a lamp that does not need a wick, and eyes for what the Hedge hides. You will see the caches the Lantern-Keepers leave. And seventy-five sovereigns, for the wax and the walking. Do not tell the Synod I gave it to you.',
        choices: [{ t: 'Thank you, Harrow.', to: null, tag: 'quest', do: g => { g.flag('lamp_done', 1); g.flag('lamp_ward', 1); g.gold(75); g.finishQuest('lamp'); g.xp(100); } }],
      },
      lampClosed: {
        text: 'The lamp is under a hundred feet of oak. So is the gate, and the road, and the woman with the book.\n\nGo on. There is nothing to light here now.',
        choices: [{ t: 'I am sorry.', to: null }],
      },
    },
  };

  // ---- Kaelen -------------------------------------------------------------
  D.kaelen = {
    start(g) {
      if (g.flag('boss_down')) return 'after';
      if (g.flag('coil_done')) return 'pass';
      if (g.has('coil')) return 'coil';
      if (g.flag('kaelen_met')) return 'waiting';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Mind the bed, twenty paces off the door. No sound carries over it for a day. Say what you came to say.\n\nShe sent you. Of course she did. The hounds let you past, which means you came quietly. Good.',
        choices: [
          { t: 'Lyra needs you to break the Rite.', to: 'ask', tag: 'quest' },
          { t: 'What happened at the Dawning Spire?', to: 'spire', tag: 'lore' },
          { t: 'That arm.', to: 'arm', tag: 'lore' },
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
        ],
      },
      reed: {
        text: 'He takes the reed as if it might still be warm. The glass palm lies along the split, and the glass hums once, far down its length. "Cane keeps the cut it was given," he says. "Somebody tuned this against a man\'s breastbone and cut the slot to what they heard. The slot remembers." A long breath. "Two hundred and three, near enough. A man who hummed to himself. Not in a hurry." He gives it back. "Tell her it was in the cane all along." A pause. "It generally is."',
        choices: [{ t: 'Tell her it was in the cane.', to: null, do: g => { g.flag('reed_note', 1); g.flag('reed_via', 2); g.stage('reed', 1); } }],
      },
      spire: {
        text: 'Revision Seven. My method, improved in an Arbiterium hand. Stage Nine is a four-hour hold at 174 with a collar and a wire.\n\nThey did it at the Spire with forty singers for three hundred days. On the last morning the Light heard its own note held for it, and it asked a question, and it let go. I was there. I failed to stabilize it. That is the lie I tell. The truth is that I heard the question and I did not answer.',
        choices: [
          { t: 'What was the question?', to: 'question', tag: 'lore' },
          { t: 'Then help me break the Rite.', to: 'ask', tag: 'quest' },
        ],
      },
      question: {
        text: 'It was not in words. It was a note held too long in a room with no one to hand it to.\n\nI have spent seven years deciding what it meant. I have not finished. I do know that the answer is not a collar and a wire.',
        choices: [{ t: 'Then help me break the Rite.', to: 'ask', tag: 'quest' }],
      },
      arm: {
        text: 'It drinks what it breaks. Every Legionnaire I put down, the ring gets fuller and the tideline climbs. Three fingers from the shoulder this morning. When it reaches the heart they call it Heartglass, and you become a humming statue, alive and aware.\n\nPeople ask if it hurts. It does not. That is the part I would like them to stop asking about.',
        choices: [
          { t: 'How do we break the bore?', to: 'ask', tag: 'quest' },
          { t: 'I am sorry.', to: 'sorry', tag: 'lore' },
        ],
      },
      sorry: {
        text: 'Don\'t be. I am an engineer; I know a bad load path when I draw one. If I carry all of it, no one else has to. It sounds noble. It is arithmetic.',
        choices: [{ t: 'Then let me carry some of it.', to: 'ask', tag: 'quest' }],
      },
      ask: {
        text: 'The bore has a lock at the casing. Seat a reverse-phase coil in it and the bit goes a quarter-tone wrong and snaps itself.\n\nThere is a coil in Depot Three at the quarry, in the engineers\' stores, behind a Legionnaire that walked me across town last week. Bring it to me. And bring Tobiah Marsh\'s charts if you find them; a boy on the night shift keeps the only honest copy of my method.\n\nGo in at the headframe. Do not sing. Do not answer anything that sounds like me.',
        choices: [
          { t: 'I will go.', to: 'go', tag: 'quest', do: g => { g.flag('kaelen_met', 1); g.stage('mq', 3); g.startQuest('mq', 3); g.unlock('kaelen'); g.companion('kaelen'); g.flag('depot_open', 1); } },
          { t: 'Why not come yourself?', to: 'why', tag: 'lore' },
        ],
      },
      why: {
        text: 'Because the Factor watched me at Depot Three, and I would rather she had nothing to find. Because the pass is in her hand, not mine. And because if I stand at that casing before Hearthday I will do the brave, stupid thing early, and the wire will be empty when it matters.\n\nYou are better at being seen than I am.',
        choices: [{ t: 'I will go.', to: 'go', tag: 'quest', do: g => { g.flag('kaelen_met', 1); g.stage('mq', 3); g.startQuest('mq', 3); g.unlock('kaelen'); g.companion('kaelen'); g.flag('depot_open', 1); } }],
      },
      go: {
        text: 'Take the road west. The headframe is a timber tower over a green-lit shaft; you cannot miss it. Depot Three is through the pump-hall.\n\nAnd take this. It is not a weapon. It is a way of listening. When the Legionnaire in there murmurs about a blue jug, it is not remembering. It is practising.',
        choices: [{ t: 'I will bring it back.', to: null, do: g => g.give('tonic', 1) }],
      },
      waiting: {
        text: 'Depot Three. The headframe, west. The Legionnaire walks when it hears boots.\n\nIf the coil is not there, come back and tell me, and we will think of something worse.',
        choices: [
          { t: 'Tell me about the Root.', to: 'root', tag: 'lore' },
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
          { t: 'I am going.', to: null },
        ],
      },
      root: {
        text: 'I laid my hand on it once. The humming stopped, and something turned toward me. It is tired. It has been holding a lullaby for ten thousand years and it keeps losing the tune.\n\nThe Consortium calls that a resource. The Church calls it a god. I call it a very old thing in a very small room, and we are the ones who put the collar on it.',
        choices: [{ t: 'I will go to the quarry.', to: null }],
      },
      coil: {
        text: 'You got it out past the bell. Good. Keep the coil; it goes down in your bag, not mine. Nobody searches the supervising engineer\'s toolbag, they say, but the Factor watched me at Depot Three, and I would rather she had nothing to find.\n\nHere. The Consortium\'s pass. It opens the shaft from the quarry to the Root-vault.',
        choices: [
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
          { t: 'I have the charts too.', to: 'charts', tag: 'lore', if: g => g.has('charts') },
          { t: 'What happens on Hearthday?', to: 'plan', tag: 'quest' },
        ],
      },
      charts: {
        text: 'Revision Seven, with the margin. <i>On failure of the hold, slippage is to be absorbed by the source.</i>\n\nYou understand what that means? She is not the steadying hand. She is the fuse. The Consortium has been very careful to call it a procedure.\n\nKeep them. If I keep them I will read them again, and I have read them enough.',
        choices: [
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
          { t: 'What happens on Hearthday?', to: 'plan', tag: 'quest' },
        ],
      },
      plan: {
        text: 'On Hearthday, when the Church is holding its note, go down and seat it in the lock while they are all looking at Lyra. I will be the hand at the wire.\n\nShe will sing the falling fifth against the bore. If it holds, the bit snaps and the Rite has nothing to drink. If it does not — run. Do not come back for me.',
        choices: [
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
          { t: 'I am not leaving either of you.', to: 'promise', tag: 'lore' },
          { t: 'I will be there.', to: 'done', tag: 'quest', do: g => { g.flag('coil_done', 1); g.stage('mq', 5); g.give('pass'); g.finishQuest('coil'); } },
        ],
      },
      promise: {
        text: 'That is a good promise to make in a warm room.\n\nMake it again at the casing, when the glass is loud, and I will believe you.',
        choices: [
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
          { t: 'I will be there.', to: 'done', tag: 'quest', do: g => { g.flag('coil_done', 1); g.stage('mq', 5); g.give('pass'); } },
        ],
      },
      done: {
        text: 'Hearthday, then. The pass opens the shaft. I will be at the casing with the needle, and my hands will be shaking, and that is all right.\n\nSeat the coil. Then run.',
        choices: [
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
          { t: 'I will be there.', to: null },
        ],
      },
      pass: {
        text: 'Hearthday. Go down by the shaft; the pass opens it. I will be at the casing.\n\nIf you hear Lyra singing, keep going. If you hear me, do not answer.',
        choices: [
          { t: 'What will you do with the wire?', to: 'wire', tag: 'lore' },
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
          { t: 'I will see you at the casing.', to: null },
        ],
      },
      wire: {
        text: 'I will hold the note steady while she turns it. That is all. A hand at a wire, the way I was taught.\n\nThe last time I did it, forty people were singing. This time it will be two. I find I prefer the smaller number.',
        choices: [{ t: 'I will see you there.', to: null }],
      },
      after: {
        text: 'The bore is quiet. You did that.\n\nI do not know what to do with a morning that has no wire in it. I suppose I will learn, the way anyone learns a new instrument.',
        choices: [
          { t: 'Will you Listen to this reed?', to: 'reed', tag: 'quest', if: g => g.has('reed_split') && !g.flag('reed_note') && !g.flag('reed_closed') },
          { t: 'Lyra is asking for you.', to: 'lyra_after' },
          { t: 'Rest. I will keep watch.', to: null },
        ],
      },
      lyra_after: {
        text: 'Then I will go in. Through the gate, in daylight, like a person.\n\nEleven years I have been outside that Hedge. It is a longer walk than it looks.',
        next: null,
      },
    },
  };

  // ---- Hetty --------------------------------------------------------------
  D.hetty = {
    start(g) {
      if (g.flag('vane_told')) return 'done';
      if (g.flag('crates_heard')) return 'heard';
      if (g.flag('hetty_crates')) return 'waiting';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Sit anywhere that isn\'t broken. Small beer or smaller. We do not sing in here, not since Davin.\n\nYou look like you have a steady head. I have a favour, and it is a stupid one, and I would rather ask a stranger than a neighbour.',
        choices: [
          { t: 'What favour?', to: 'ask', tag: 'quest' },
          { t: 'Who was Davin?', to: 'davin', tag: 'lore' },
          { t: 'Just a beer.', to: 'beer' },
        ],
      },
      davin: {
        text: 'Davin Hale. Sang his mother\'s harvest song here on a Driftday, loud enough to make the rafters ring. The hounds sang it back, all the lines, even the fourth.\n\nThat was the last anyone saw of him. His mother is on the lane behind the tannery. She is rooted now. She cannot come for the boots.',
        choices: [
          { t: 'What is the favour?', to: 'ask', tag: 'quest' },
          { t: 'I will ask after her.', to: null, do: g => g.unlock('orla') },
        ],
      },
      beer: {
        text: 'A copper. And listen — if you are going up the mast-ladder tonight, go before the dead hour. The corsair\'s crates are louder after dark.',
        choices: [{ t: 'What crates?', to: 'ask', tag: 'quest' }],
      },
      ask: {
        text: 'Go up the mast-ladder to the corsair\'s ship and listen at the crates in her hold. Tell me I am an old woman hearing things. Please tell me that.',
        choices: [
          { t: 'I will listen.', to: 'take', tag: 'quest', do: g => { g.flag('hetty_crates', 1); g.startQuest('crates', 0); } },
          { t: 'Why not ask Vane yourself?', to: 'vane', tag: 'lore' },
        ],
      },
      vane: {
        text: 'Because he drinks in that corner and laughs too loud at nothing, and when I look at him I see a man who has been very carefully not asking a question for two years.\n\nI am an innkeeper. I know what a man is not saying.',
        choices: [{ t: 'I will listen.', to: 'take', tag: 'quest', do: g => { g.flag('hetty_crates', 1); g.startQuest('crates', 0); } }],
      },
      take: {
        text: 'The mooring mast is at the east end of the town, past the mill. Up the ladder, hatch on the port side. If the hatch is shut, knock twice and say you are from me.\n\nDo not open a crate. Just listen.',
        next: null,
      },
      waiting: {
        text: 'The mast is east, past the mill. Hatch on the port side. Two knocks.',
        choices: [{ t: 'I am going now.', to: null }],
      },
      heard: {
        text: 'You heard them. Names. Children\'s names. Gods.\n\nHere. Twenty sovereigns, and it isn\'t for the listening, it\'s for the forgetting. Go and talk to the corsair. Make him hear them too. I have held my tongue for two years and I am done holding it.',
        choices: [
          { t: 'I will make him hear it.', to: null, tag: 'quest', do: g => { g.gold(20); g.stage('crates', 2); g.flag('hetty_paid', 1); g.unlock('kestrel'); } },
        ],
      },
      done: {
        text: 'So he will not deliver. Good. Let him be frightened in company.\n\nSit down. The first one\'s on the house, and if anyone asks, I never said a word.',
        choices: [
          { t: 'What will happen on Hearthday?', to: 'hearthday', tag: 'lore' },
          { t: 'Thank you, Hetty.', to: null },
        ],
      },
      hearthday: {
        text: 'The Church walks Lyra down in white, and the town hums under the Pure Note where they cannot punish it, and the Consortium takes the Root, and we all have bread for a year and something else for longer.\n\nThat is what they say. I have run this inn through three bad winters. Bread is not the only thing a town needs.',
        choices: [{ t: 'I will do what I can.', to: null }],
      },
    },
  };

  // ---- Rooke --------------------------------------------------------------
  D.rooke = {
    start(g) {
      if (g.flag('sap_resolved')) return 'sap_done';
      if (g.flag('sap_done')) return 'sap_done';
      if (g.flag('boots_returned')) return 'boots_done';
      if (g.flag('rooke_boots')) return 'waiting';
      return 'first';
    },
    nodes: {
      first: {
        text: 'I have cut more limbs than any butcher in the Reach and done every one with care. Sit. I will not chalk your door today.\n\nThe sap-mark means past cutting. Now it also means the Inquisitor\'s list. Keep that to yourself.',
        choices: [
          { t: 'You have a favour to ask.', to: 'boots', tag: 'quest' },
          { t: 'What is the sap-sickness?', to: 'sap', tag: 'lore' },
          { t: 'Tell me about the Grafters.', to: 'grafters', tag: 'lore' },
        ],
      },
      sap: {
        text: 'The burl-sick put out roots. Warmth first, then the name, then the outline. I have cut four this year and every one asked me to wait until morning.\n\nI do not know what it wants. I know it is not cruel. That is the part that keeps me awake.',
        choices: [
          { t: 'And the Inquisitor?', to: 'grafters', tag: 'lore' },
          { t: 'You have a favour to ask.', to: 'boots', tag: 'quest' },
        ],
      },
      grafters: {
        text: 'The Synod sends the saws. I hold them. Somebody has to hold them who will stop when the patient asks.\n\nThe Inquisitor has asked for my list of sap-marks. I have been slow to find it. If he gets it, every door on that list gets a knock at the same hour, and not all of them are sick.',
        choices: [
          { t: 'I could take the list.', to: 'list', tag: 'quest', if: g => !g.flag('sap_done') },
          { t: 'You have a favour to ask.', to: 'boots', tag: 'quest' },
        ],
      },
      list: {
        text: 'Could you. Then it is out of my hands, and I can be a surgeon again instead of a clerk.\n\nBurn it, or give it to the Inquisitor, or lose it in the Flume. I will not ask which. I will only ask that you decide before Hearthday.',
        choices: [
          { t: 'I will take it.', to: null, tag: 'quest', do: g => { g.give('sap_list', 1); g.startQuest('sap', 0); } },
          { t: 'Not yet.', to: 'boots', tag: 'quest' },
        ],
      },
      boots: {
        text: 'These were Davin Hale\'s boots. His mother is rooted into her chair on the lane behind the tannery and cannot come for them. Take them to her. Do not sing. She may ask you to. Do not.',
        choices: [
          { t: 'I will take them to her.', to: 'take', tag: 'quest', do: g => { g.flag('rooke_boots', 1); g.give('boots', 1); g.startQuest('boots', 0); } },
          { t: 'Why not go yourself?', to: 'cross', tag: 'lore' },
        ],
      },
      cross: {
        text: 'I could not cross her floor. I have tried. The roots come up through the boards and they know me.\n\nI cut her son out of a chair like that one. She does not blame me. That is worse than if she did.',
        choices: [{ t: 'I will take them.', to: 'take', tag: 'quest', do: g => { g.flag('rooke_boots', 1); g.give('boots', 1); g.startQuest('boots', 0); } }],
      },
      take: {
        text: 'The lane behind the tannery, the last door before the culvert. Tell her they were clean. They are. I washed them myself.\n\nAnd if she asks you to sing the harvest song, do not. Not even the first line.',
        next: null,
      },
      waiting: {
        text: 'The lane behind the tannery. Last door before the culvert.\n\nIf she asks you to sing, do not.',
        choices: [{ t: 'I am going.', to: null }],
      },
      boots_done: {
        text: 'She has them. Good. I could not cross her floor.\n\nTake these; Bettany\'s, not mine. Mine are for cutting.',
        choices: [
          { t: 'She has them, Rooke.', to: null, tag: 'quest', do: g => { g.finishQuest('boots'); g.xp(60); } },
          { t: 'There is the matter of your list.', to: 'list', tag: 'quest', if: g => !g.flag('sap_done') },
          { t: 'What happens on Hearthday?', to: 'hearthday', tag: 'lore' },
          { t: 'Thank you, Rooke.', to: null },
        ],
      },
      hearthday: {
        text: 'The Church will walk the Cantor down in white, and the Consortium will take the Root, and I will be here with my saws, waiting to see which of us the winter brings.\n\nI have no good answer for you. Only the list, and the boots, and the door I will not chalk.',
        choices: [{ t: 'That is enough.', to: null }],
      },
      sap_done: {
        text: 'It is done, then. I find I do not want to know which way you took.\n\nSit. Let me look at that shoulder before you go back into the dark.',
        choices: [{ t: 'Thank you, Rooke.', to: null, do: g => { if (!g.flag('sap_healed')) { g.flag('sap_healed', 1); g.heal(30); } g.flag('sap_done', 1); g.finishQuest('sap'); } }],
      },
    },
  };

  // ---- Orla ---------------------------------------------------------------
  D.orla = {
    start(g) { return g.has('boots') ? 'boots' : (g.flag('boots_delivered') ? 'done' : 'first'); },
    nodes: {
      first: {
        text: 'Come closer, I cannot turn. Are you here about Davin?\n\nMind the roots on the floor. They are mine.',
        choices: [
          { t: 'I am sorry for your son.', to: 'sorry', tag: 'lore' },
          { t: 'I have something of his.', to: 'boots', tag: 'quest', if: g => g.has('boots') },
          { t: 'How long have you been rooted?', to: 'rooted', tag: 'lore' },
        ],
      },
      sorry: {
        text: 'Everyone is sorry. It is a good thing to be. It does not get you up the stairs.\n\nHe had big feet for a boy. He sang my harvest song at the Boar, and something with nobody inside it sang it back. All the lines. Even the fourth.',
        choices: [{ t: 'I have something of his.', to: 'boots', tag: 'quest', if: g => g.has('boots') }, { t: 'Rest easy, Orla.', to: null }],
      },
      rooted: {
        text: 'Since Rootday. Bettany hummed me through it, and the Grafters have not been told.\n\nI am a tree with a tongue. Shout at me if you like; I cannot leave.',
        choices: [{ t: 'I have something of his.', to: 'boots', tag: 'quest', if: g => g.has('boots') }, { t: 'I will leave you be.', to: null }],
      },
      boots: {
        text: 'His boots. He had big feet for a boy.\n\nWill you sing it? The harvest song, just the first line. I would like to hear it from a mouth that has somebody in it.\n\n...No. No, you are right. Lyra promised she would sing me down proper, before the fire. That is enough. Thank you for the boots.',
        choices: [
          { t: 'I will sing it, if you want.', to: 'sing', tag: 'lore' },
          { t: 'I will tell Rooke.', to: 'close', tag: 'quest', do: g => { g.take('boots', 1); g.flag('boots_delivered', 1); g.flag('wiki_sang', 0); g.stage('boots', 1); g.give('sovereigns', 8); g.unlock('orla'); g.unlock('davin'); } },
        ],
      },
      sing: {
        text: 'You would? ... Not here. Not with the street listening. Sing it at the Boar, on a Driftday, when there is somebody to hear it who has not been told to be quiet.\n\nThat is what I would like. That is what he would have liked.',
        choices: [
          { t: 'I will sing it at the Boar.', to: 'close', tag: 'quest', do: g => { g.take('boots', 1); g.flag('boots_delivered', 1); g.flag('sang_promise', 1); g.stage('boots', 1); g.give('sovereigns', 8); g.unlock('orla'); g.unlock('davin'); g.affinity('hetty', 1); } },
          { t: 'I will tell Rooke.', to: 'close', tag: 'quest', do: g => { g.take('boots', 1); g.flag('boots_delivered', 1); g.stage('boots', 1); g.give('sovereigns', 8); g.unlock('orla'); } },
        ],
      },
      close: {
        text: 'Go on. Mind the roots on the way out.\n\nAnd if you see the Cantor before Hearthday, tell her I am still saying the words. Badly, and out of order, but saying them.',
        next: null,
      },
      done: {
        text: 'The boots are by the door. They are the only thing in this room that still fits.\n\nMind the roots.',
        choices: [{ t: 'Rest easy, Orla.', to: null }],
      },
    },
  };

  // ---- Ada ----------------------------------------------------------------
  D.ada = {
    start(g) {
      if (g.flag('reed_closed') && !g.flag('reed_done')) return 'closed';
      if (g.flag('reed_done')) return 'done';
      if (g.flag('reed_note')) return 'ready';
      if (g.flag('reed_taken')) return 'waiting';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Does it ring? No, never mind; I only say it from habit. Look up. That is Joram\'s reed. His mother hung it over his cradle and I carried it to this door the day we married. It split in the frost three nights ago, down the slot, and now it hangs with its mouth open as if it had something to tell me.\n\nI held his pitch the night he died, in my head, because there is nowhere else to hold it now. I put the stone on his tongue when he let go. Since then I have hummed it every evening to keep it. Tonight it came out mine.',
        choices: [
          { t: 'Tell me about Joram.', to: 'joram', tag: 'lore' },
          { t: 'I will find his note.', to: 'accept', tag: 'quest', do: g => { g.flag('reed_taken', 1); g.give('reed_split', 1); g.startQuest('reed', 0); } },
          { t: 'I am sorry. I cannot help.', to: 'declined' },
        ],
      },
      joram: {
        text: 'Joram went in 418. The family holds the note until the body lets go, and in the old days it was sung out after. It cannot be now. The Hedge eats a note before it is halfway to the door.\n\nHe hummed. Never a tune. One note, when he was thinking, or the bread was proving, or he had been told something he did not like.',
        choices: [
          { t: 'I will find his note.', to: 'accept', tag: 'quest', do: g => { g.flag('reed_taken', 1); g.give('reed_split', 1); g.startQuest('reed', 0); } },
          { t: 'I am sorry. I cannot help.', to: 'declined' },
        ],
      },
      accept: {
        text: 'She reaches up with a hooked stick and brings the reed down, and puts it in your hands as if it might spill. "Joram hummed. Never a tune. One note, when he was thinking, or the bread was proving, or he had been told something he did not like. Old Tam kept the night watch with him two winters; Tam will have it. Or the engineer outside the gate, with the arm. They say the glass hears what a thing has kept. I would not know how to ask him."\n\nShe wipes her hand down her apron. "When you have the note, come back. I will not hang a reed that is not his."',
        choices: [
          { t: 'Where do I look?', to: 'where', tag: 'quest' },
          { t: 'I will go.', to: null },
        ],
      },
      where: {
        text: 'Old Tam at the Flume crossing kept the night watch with Joram. Or Kaelen, the engineer past the north gate, if you can bear him. Either will do. Tam will hum it for you; Kaelen can Listen to what the reed has kept.',
        next: null,
      },
      waiting: {
        text: 'Have you his note? No. Tam at the Flume crossing kept the watch with him. Or the engineer past the north gate, if you can bear him. Either will do.',
        choices: [
          { t: 'I will go.', to: null },
          { t: 'Tell me about Joram.', to: 'joram', tag: 'lore' },
        ],
      },
      ready: {
        text: 'You have it. It is in the way you hold your mouth. There is cane in the shed. Cut it, and tune it against your breastbone the way a Cantor does. I will watch, if you do not mind. I cannot do it; my breath is not what it was.',
        choices: [
          { t: 'Cut the cane and tune it to his note.', to: 'cut', tag: 'quest', do: g => { g.take('reed_split', 1); g.give('sovereigns', 8); g.give('honey', 1); g.flag('reed_done', 1); g.stage('reed', 1); g.finishQuest('reed'); g.unlock('ada'); } },
          { t: 'Not yet.', to: 'notyet' },
        ],
      },
      notyet: {
        text: 'Take your time. He never hurried either.',
        next: null,
      },
      cut: {
        text: (g) => {
          const who = g.flag('reed_via') === 2 ? '"In the cane the whole time, the engineer said," she says. "Well. I held it too hard, then."' : '"Tam had it right," she says. "Tam would."';
          return "The cane is green and a hand long. You hold it against your breastbone and hum until the cane hums back, then cut the slot. You blow across it and nothing comes. Of course nothing comes; it is the Hedge. But Ada's hand has closed on your wrist. \"That is him,\" she says. \"In the bone. You need not have heard it. That is him.\"\n\nShe hangs it herself, on the old nail, with the hooked stick, and it turns once and hangs level. " + who + " Then, more quietly: \"It was a comfort to have it wrong. A wrong reed can be mended. This one is right, and that is the end of him, isn't it.\"\n\nShe presses eight sovereigns and a jar of honey on you and goes in. The door is barred from inside before you have turned, and from behind it, very low, someone begins to hum.";
        },
        next: null,
      },
      done: {
        text: 'A new reed on the old nail. It hangs level. It does not sound; nothing does in here. Ada sits under it of an evening, and the lane has stopped crossing the street.',
        choices: [{ t: 'Rest easy, Ada.', to: null }],
      },
      closed: {
        text: 'The door is a trunk now. The nail is somewhere in the bark, and the reed with it, and Ada is under the hundredth ring of the oak.\n\nThe lane is quiet. It is all quiet.',
        choices: [{ t: 'Rest easy, Ada.', to: null }],
      },
      declined: {
        text: 'No. Nobody can, I suppose. Thank you for standing there.',
        next: null,
      },
    },
  };

  // ---- Tam ----------------------------------------------------------------
  D.tam = {
    start(g) {
      if (g.questActive('hound')) return 'waiting';
      if (g.flag('reed_closed') && !g.flag('reed_done')) return 'closed';
      if (g.flag('reed_done')) return 'after';
      if (g.flag('reed_note')) return 'again';
      if (g.flag('reed_taken')) return 'ask';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Hm? Joram? Ask me after. I have a question of my own sitting on me.',
        choices: [
          { t: 'There is a hound at your crossing.', to: 'hound', tag: 'quest', if: g => !g.flag('hound_done') && g.flag('mq_stage') >= 2 },
          { t: 'I will leave you to it.', to: null },
        ],
      },
      closed: {
        text: 'The town went under the oaks, and the crossing is under a trunk. Ada\'s reed is lost with it.\n\nThe hound-bed north of us is still there, in the hollow. Whatever the Greening does to the rest, it has not filled that in.',
        choices: [
          { t: 'There is a hound at your crossing.', to: 'hound', tag: 'quest', if: g => !g.flag('hound_done') && (g.flag('mq_stage') || 0) >= 2 },
          { t: 'Rest easy, Tam.', to: null },
        ],
      },
      waiting: {
        text: 'The hound-bed is north of us, in the hollow the old pack used. Go on. Drive it off or sit with it; either way, it will be done at the bed.',
        choices: [{ t: 'I will see to it.', to: null }],
      },
      hound: {
        text: 'There is a hound at the crossing. It comes down off the common at the dead hour and lies in the hound-bed north of us, where the old pack used to lie, and it does not growl. It is not one of the pack. It is waiting for something.\n\nI have not driven it off. I am too old to want to, or too old to say why. Go and see to it. Drive it off with a stone, or leave it something to eat. Either way, decide, and it will be done at the bed.',
        choices: [
          { t: 'I will see to it.', to: null, tag: 'quest', do: g => { g.startQuest('hound', 0); } },
          { t: 'Not my business.', to: null },
        ],
      },
      ask: {
        text: 'Joram. Hm. Two winters on the bridge, the two of us, and he never said ten words. He hummed. One note, low, like a man testing a plank. He came in a hair under the bridge-post reed when the wind was right, and the post sang back at him, and he nodded at it. Here.',
        choices: [
          { t: 'Will you hum it for me?', to: 'hum', tag: 'quest', do: g => { g.flag('reed_note', 1); g.flag('reed_via', 1); g.stage('reed', 1); } },
          { t: 'There is a hound at your crossing.', to: 'hound', tag: 'quest', if: g => !g.flag('hound_done') && g.flag('mq_stage') >= 2 },
          { t: 'Not yet.', to: null },
        ],
      },
      hum: {
        text: 'Tam hums it, low. You feel it in your breastbone before you hear it: a flat, patient note, about two hundred and three.',
        next: null,
      },
      again: {
        text: 'Again, then. Here.',
        choices: [
          { t: 'There is a hound at your crossing.', to: 'hound', tag: 'quest', if: g => !g.flag('hound_done') && g.flag('mq_stage') >= 2 },
          { t: 'I will leave you to it.', to: null },
        ],
      },
      after: {
        text: 'Ada has her reed, then. Good. A wrong reed can be mended; a right one is the end of a thing. She will sit under it, and the lane will leave her alone.',
        choices: [
          { t: 'There is a hound at your crossing.', to: 'hound', tag: 'quest', if: g => !g.flag('hound_done') && g.flag('mq_stage') >= 2 },
          { t: 'Rest easy, Tam.', to: null },
        ],
      },
    },
  };

  // ---- Tomas --------------------------------------------------------------
  D.tomas = {
    start(g) {
      if (g.flag('tomas_closed') && !g.flag('tomas_done')) return 'closed';
      if (g.flag('tomas_done')) return 'after';
      if (g.flag('tomas_felled')) return 'deliver';
      if (g.flag('tomas_taken')) return 'waiting';
      if (g.flag('tomas_closed')) return 'closed';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Does it ring? Good. Keep it that way. I need someone who can be quiet, and I am not built for it.\n\nHe holds up the glove. Three fingers to a saw, and the fourth grew back wrong. Everybody looks. Quota day is close and I am one load short. There is an iron-bough at the north-east end of the clearing, a stone\'s throw from where the hounds sleep. It rings like a bell the moment you strike it, and a hound comes to a ring like a dog to its name. The Hedge eats noise in town. Out here nothing eats anything.',
        choices: [
          { t: 'Tell me how to fell it quietly.', to: 'accept', tag: 'quest', do: g => { g.flag('tomas_taken', 1); g.startQuest('tomas', 0); } },
          { t: 'That is not my trade.', to: 'declined' },
        ],
      },
      accept: {
        text: 'Three ways, and none of them sure. Wool: take a fistful of carded fleece from the mill and bind the blade, and the bough only knocks. Nell is not carding; she will not miss it. Wind: when a gust is up the wood has something else to ring over; you will hear the oaks lean. Stones: there is a scree at the foot of the stump; throw one out past the hound-bed and let the dogs argue with it.\n\nStrike, wait, let the ringing die, strike again. But if a stroke rings and a hound comes up to the tree, I will call it off with two notes, and you will leave the wood a day to forget the hour. Then carry the log to my wagon. Carry it; do not run it. It knocks on everything.',
        next: null,
      },
      waiting: {
        text: (g) => {
          if (g.flag('tomas_called_off')) return 'Not today. The bough rang and a hound came up to it, and I called the dog off with two notes. Leave the wood a day to forget the hour, then come back and we will be quieter.';
          return 'Not yet. The bough is at the north-east end of the clearing, past the hound-bed, chalked. Quiet, mind. Wool on the blade, a gust when the oaks lean, or a stone out past the hound-bed to draw the dogs off.';
        },
        choices: [
          { t: 'I have the log.', to: 'deliver', if: g => g.has('bough_log') },
          { t: 'I will see it done.', to: null },
        ],
      },
      deliver: {
        text: 'It is down. I felt it in the cart-boards before I heard anything. Fetch the log; it lies at the foot of the stump. Carry it, do not run it.',
        choices: [
          { t: 'Hand him the log.', to: 'paid', tag: 'quest', if: g => g.has('bough_log'), do: g => { g.take('bough_log', 1); g.flag('tomas_done', 1); g.gold(18); g.stage('tomas', 1); g.finishQuest('tomas'); g.unlock('tomas'); } },
          { t: 'I will bring it.', to: null },
        ],
      },
      paid: {
        text: 'He takes the log in the crook of the bad hand and sets it on the wagon without a sound. The wagon hums. "That is the quota. It goes to shore the headframe, because the Consortium likes timber that rings; they can hear the bore from the road. I know what it holds up."\n\nHe counts eighteen sovereigns out of a sock, and the sock hums too. "I need the quota or the Synod takes the wagon and the mare. You may think what you like of me. I have been thinking it since Firstfruit."',
        next: null,
      },
      declined: {
        text: 'No. Nobody\'s trade. Come back if the quota frightens you more than the hounds do.',
        next: null,
      },
      after: {
        text: 'The wagon went out with the bough wrapped in sacking. The hounds on the north road never stirred.\n\nI stood a round for the mare. Not for you. For the mare.',
        next: null,
      },
      closed: {
        text: 'Oakhaven is gone under the oaks. The wagon went down the road, and the iron-bough, felled or standing, is somebody else\'s quota now.',
        next: null,
      },
    },
  };

  // ---- Bettany ------------------------------------------------------------
  D.bettany = {
    start(g) {
      if (g.flag('bees_closed') && !g.flag('bees_done')) return 'closed';
      if (g.flag('bees_done')) return 'after';
      if (g.flag('bees_taken')) return ((g.flag('bees_told') || 0) === 7) ? 'beesTurnin' : 'beesWaiting';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Softly, love, and come round where the cloth hides my mouth. My bees have stopped coming home. Three skeps, my mother\'s and hers before, and they go out to the orchard and the chapel lime and they do not come back to the straw. They hang in the Hedge-wool in clumps, like a bruise. Nobody has told them anything since the Hedge went up. You tell the bees, in the Reach, every birth and every death, or they go.\n\nAnd you cannot tell a bee out loud in a town that eats its sounds. It wants a murmur, close, at the straw. I have a bad knee and forty-one lullabies in me and nothing left over. Will you tell them for me?',
        choices: [
          { t: 'Tell me what to say.', to: 'beesAccept', tag: 'quest', do: g => { g.flag('bees_taken', 1); g.startQuest('bees', 0); } },
          { t: 'A jar of wax for the North Gate.', to: 'lampWax', tag: 'quest', if: g => g.questActive('lamp') && !g.flag('lamp_light') },
          { t: 'Show me what you have.', to: 'shop', tag: 'shop' },
          { t: 'Tell me about the town.', to: 'town', tag: 'lore' },
          { t: 'What do you know of the Rite?', to: 'rite', tag: 'lore' },
        ],
      },
      beesAccept: {
        text: 'Three skeps, three tellings. The one behind my house wants the birth: a girl to the Madders on Nullday, with her grandmother\'s hands. The one in the Governor\'s orchard wants the dead, in order of the years: Essa, the year the old king went into the glass, and Joram Pellow in 418. The one by the Chapel wants the stranger, and you know who that is.\n\nStand close, keep your voice in your chest, and murmur it. N, if your hands know it. Or press E at the straw. Stand still while you do it: bees mind a hurry more than a shout, and they mind a shout worse than hounds do.',
        next: null,
      },
      beesWaiting: {
        text: 'Behind my house, in the Governor\'s orchard, by the Chapel. Close, and low. I can hear which of them have had it; they go quiet in a different way.',
        choices: [
          { t: 'Show me what you have.', to: 'shop', tag: 'shop' },
          { t: 'I will finish it.', to: null },
        ],
      },
      beesTurnin: {
        text: 'She does not say anything for a moment. Then she lifts a hand to her ear. "They are home. I can hear them from here, under the market. I would know that kettle-sound anywhere."\n\nShe puts two jars of honey into your hands and six sovereigns on top. "Now it hums, and a hum is a sound, and a sound brings hounds. I shall be buying fleece for the skeps till the leaf falls. There is your invoice, love. I did not ask for it either."',
        choices: [
          { t: 'Take the honey and the six.', to: 'beesPaid', tag: 'quest', do: g => { g.flag('bees_done', 1); g.flag('bees_told', 7); g.give('honey', 2); g.gold(6); g.stage('bees', 1); g.finishQuest('bees'); g.unlock('bees'); } },
        ],
      },
      beesPaid: {
        text: 'The skeps hum behind the house, low and even, the way a kettle thinks about boiling. Bettany goes back to her stall and does not look at the Hedge.',
        next: null,
      },
      after: {
        text: 'They are home. All three. You can hear them from the square if the wind is right, and the hounds cannot hear it, which is the only reason I allow it.',
        choices: [{ t: 'Show me what you have.', to: 'shop', tag: 'shop' }, { t: 'Good.', to: null }],
      },
      shop: {
        text: 'There. Take what you need, and if you are going past the Hedge, take a whistle. The Hush does not knock.',
        choices: [
          { t: 'Wax for Harrow\'s gate, forty.', to: 'lampWax', tag: 'quest', if: g => g.questActive('lamp') && !g.flag('lamp_light') },
          { t: 'Tonic, two.', to: 'shop', tag: 'shop', do: g => g.buy('tonic', 5, 2) },
          { t: 'Honey, one.', to: 'shop', tag: 'shop', do: g => g.buy('honey', 4, 1) },
          { t: 'Glass shot, three.', to: 'shop', tag: 'shop', do: g => g.buy('pellets', 3, 3) },
          { t: 'A hush-whistle.', to: 'shop', tag: 'shop', do: g => g.buy('whistle', 8, 1) },
          { t: 'Nothing today.', to: null },
        ],
      },
      lampWax: {
        text: 'Wax for Harrow\'s gate. Forty sovereigns, love, and I will wrap it in cloth so the cold does not get at it.\n\nHe has not come himself. I noticed. Do not tell me why.',
        choices: [
          { t: 'Buy the wax.', to: null, tag: 'quest', do: g => { if (g.pay(40)) { g.flag('lamp_light', 1); g.stage('lamp', 1); g.say('Bettany wraps the wax in cloth and puts it in your hands. "Wrap it warm," she says.'); } } },
          { t: 'Not yet.', to: null },
        ],
      },
      closed: {
        text: 'The bees went up into the new boughs, and the skeps went with them, and the stall is only a stall now.\n\nThere is nothing left to murmur to.',
        choices: [{ t: 'I am sorry, Bettany.', to: null }],
      },
      town: {
        text: 'I have hummed forty-one births through a clay jar so the hounds would not hear the mother. Forty-one. I keep the count on the stall-post, under the cloth.\n\nThey walked the Cantor past my stall this morning in white. I put a jar of honey in her hand. The proctor took it off her before the corner.',
        choices: [{ t: 'Show me what you have.', to: 'shop', tag: 'shop' }, { t: 'I will see she eats.', to: null }],
      },
      rite: {
        text: 'They say it is a blessing. A blessing that wants a collar and a wire, and a Cantor with a good throat.\n\nI have heard a woman scream through a birth and I have heard a town sing under its breath. I know which one I would call a blessing.',
        choices: [{ t: 'Show me what you have.', to: 'shop', tag: 'shop' }, { t: 'I will do what I can.', to: null }],
      },
    },
  };

  // ---- Vosk ---------------------------------------------------------------
  D.vosk = {
    start(g) {
      if (g.flag('mq_stage') >= 5 && !g.flag('vosk_deal')) return 'deal';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Pitch has a colour, through these lenses. Yours is an unremarkable brown. State your business.\n\nThe Consortium pays this town\'s bread. Remember that before you speak.',
        choices: [
          { t: 'What is Stage Nine?', to: 'stage', tag: 'lore' },
          { t: 'You are bleeding the Root dry.', to: 'accuse', tag: 'lore' },
          { t: 'I need a light for the North Gate.', to: 'lampOil', tag: 'quest', if: g => g.questActive('lamp') && !g.flag('lamp_light') },
          { t: 'I have business with the Governor.', to: null },
        ],
      },
      stage: {
        text: 'Stage Nine. Source: Cantor, local, one. Collar: standard. Wire: standard. It is a procedure, not a sacrifice.\n\nThe Church likes the robes. We like the yield. The town likes bread. I have never understood why anyone finds this difficult.',
        choices: [
          { t: 'The Cantor is the fuse.', to: 'fuse', tag: 'lore' },
          { t: 'What is the yield?', to: 'yield', tag: 'lore' },
        ],
      },
      fuse: {
        text: 'The margin calls it a source. You are reading it as a person. That is a category error, and a very expensive one.\n\nIf the hold fails, the Root takes what is nearest. That is physics, not malice.',
        choices: [{ t: 'You are lying to yourself.', to: 'accuse', tag: 'lore' }, { t: 'What is the yield?', to: 'yield', tag: 'lore' }],
      },
      yield: {
        text: 'Enough glass to light the Reach for forty years, and a bore that does not have to be re-cut every decade. The alternative is a town that eats its seed corn and a Church that burns whoever is loudest.\n\nYou may hate me. I am used to it. But do the arithmetic before you burn the only engine.',
        choices: [{ t: 'I have heard enough.', to: null }],
      },
      accuse: {
        text: 'I am relieving a resource so that people can eat. You are comforting yourself with a story in which the hungry are innocent.\n\nThe Root is not a god. It is a very large instrument, and it is out of tune, and we are the only ones with a wrench.',
        choices: [{ t: 'What is Stage Nine?', to: 'stage', tag: 'lore' }, { t: 'I have heard enough.', to: null }],
      },
      lampOil: {
        text: 'Oil for a gate-lamp? You want me to say "take a flask" so you can pretend it was not a bargain.\n\nHere. The Consortium keeps a crate of lamp-oil at the mast. Take one, and I will write nothing down. Or pay me sixty and make us both honest for an evening.',
        choices: [
          { t: 'Take a flask.', to: null, tag: 'quest', do: g => { g.flag('lamp_light', 1); g.affinity('vosk', -2); g.stage('lamp', 1); g.say('You take a flask from the crate. The Factor watches you do it and writes nothing down. That is worse.'); } },
          { t: 'Pay the Factor.', to: null, tag: 'quest', do: g => { if (g.pay(60)) { g.flag('lamp_light', 1); g.stage('lamp', 1); g.say('Sixty sovereigns on the crate-head. The Factor counts them twice and puts them away.'); } } },
          { t: 'Not tonight.', to: null },
        ],
      },
      deal: {
        text: 'You are the one who has been climbing around the quarry. Sit. I will be brief, because the Church is coming and I have a great deal to be brief about.\n\nThe bore will fail on Hearthday, one way or another. If it fails badly, the town loses its light and its bread. If it fails <i>well</i> — if a hand at the wire keeps it from taking anyone — the Consortium can re-cut it in a year, and Oakhaven eats through the winter.\n\nI will pay you more than the Cantor can. And I will not pretend it is a kindness.',
        choices: [
          { t: 'What do you want me to do?', to: 'deal2', tag: 'quest' },
          { t: 'You want me to let her sing.', to: 'deal2', tag: 'quest' },
          { t: 'I need a light for the North Gate.', to: 'lampOil', tag: 'quest', if: g => g.questActive('lamp') && !g.flag('lamp_light') },
          { t: 'No. Not for any price.', to: 'refuse', tag: 'lore' },
        ],
      },
      deal2: {
        text: 'Nothing dramatic. When the coil is seated, do not run to her. Keep the Kaelen boy off the wire and let the Rite finish its four hours. I will have a surgeon and a stretcher at the casing. She will come out hoarse, not hollow.\n\nTwo hundred sovereigns, and a Consortium writ that will keep you warm anywhere from here to Cinderhold. I am not asking you to be cruel. I am asking you to be an adult.',
        choices: [
          { t: 'I will take the writ.', to: 'accept', tag: 'quest', do: g => { g.flag('vosk_deal', 1); g.flag('ending_consortium', 1); g.gold(200); g.item('writ', 1); g.affinity('vosk', 3); g.finishQuest('mq'); } },
          { t: 'I will decide at the casing.', to: 'later', tag: 'lore' },
          { t: 'I need a light for the North Gate.', to: 'lampOil', tag: 'quest', if: g => g.questActive('lamp') && !g.flag('lamp_light') },
          { t: 'No. Not for any price.', to: 'refuse', tag: 'lore' },
        ],
      },
      later: {
        text: 'Of course. Take your time. It is the only thing anyone in this town has been allowed to take for free.\n\nWhen you decide, decide quickly. The dead hour is not a metaphor in this country.',
        next: null,
      },
      accept: {
        text: 'A pleasure. The writ is sealed. Do not lose it; the Consortium does not replace stationery.\n\nAnd traveler — if your conscience keeps you awake, remember that I paid you to keep a town fed, not to enjoy it.',
        next: null,
      },
      refuse: {
        text: 'Then we will both live with the arithmetic.\n\nDo not mistake my disappointment for surprise. I have met idealists before. They are generally thinner by spring.',
        next: null,
      },
    },
  };

  // ---- Aldric -------------------------------------------------------------
  D.aldric = {
    start(g) { return 'first'; },
    nodes: {
      first: {
        text: 'The seal of Queen Maelis bids you welcome. Her signature on the decrees is famously steady for a woman dead a hundred and forty years.\n\nYes? Be brief. I have the Factor at one shoulder and the Church at the other.',
        choices: [
          { t: 'You sold the Root.', to: 'sold', tag: 'lore' },
          { t: 'What happens to Oakhaven on Hearthday?', to: 'hearthday', tag: 'lore' },
          { t: 'I have no business with you.', to: null },
        ],
      },
      sold: {
        text: 'In the Cascade famine I had a town and no bread. The Consortium had bread and wanted a hole. I made the arithmetic. I have been making it ever since.\n\nMy son thinks penance is a thing you do alone, in a hut, in the smoke. It is not. It is a thing you do in a room full of people who need feeding.',
        choices: [{ t: 'And if the arithmetic is wrong?', to: 'wrong', tag: 'lore' }, { t: 'What happens on Hearthday?', to: 'hearthday', tag: 'lore' }],
      },
      wrong: {
        text: 'Then I will have been wrong in good company. Every governor in the Reach has a hole under his town and a purse from someone.\n\nYou are young enough to want a cleaner answer. I hope you keep it.',
        choices: [{ t: 'What happens on Hearthday?', to: 'hearthday', tag: 'lore' }, { t: 'Goodbye, Governor.', to: null }],
      },
      hearthday: {
        text: 'The Church sings. The Consortium drinks. The town eats. And somewhere under the quarry a very old thing either sleeps or does not.\n\nIf you are going down there, take a lamp. The dark in the Root-vault is not the ordinary kind.',
        choices: [{ t: 'I will take a lamp.', to: null, do: g => g.unlock('root') }],
      },
    },
  };

  // ---- Pim ----------------------------------------------------------------
  D.pim = {
    start() { return 'first'; },
    nodes: {
      first: {
        text: 'Shh. Mam says I\'m not to talk to anybody about my hands.\n\n...You\'re not a Grafter, are you?',
        choices: [
          { t: 'I am not a Grafter.', to: 'hands', tag: 'lore' },
          { t: 'Why would I be a Grafter?', to: 'hands', tag: 'lore' },
        ],
      },
      hands: {
        text: 'They put a chalk mark on our door. Mam cried and then she stopped, and she hasn\'t been out since.\n\nSomething whistled my whistle from the culvert. Only me and Lyra know my whistle. I didn\'t go. I nearly went.',
        choices: [{ t: 'Do not go. Not for anything.', to: 'end', tag: 'lore', do: g => { g.unlock('hush'); g.affinity('lyra', 1); } }],
      },
      end: {
        text: 'I won\'t. ...Will you tell Lyra I kept it quiet? She said that\'s the whole trick. Keeping it quiet.',
        next: null,
      },
    },
  };

  // ---- Vane ---------------------------------------------------------------
  D.vane = {
    start(g) {
      if (g.flag('vane_told')) return 'done';
      if (g.flag('crates_heard')) return 'heard';
      return 'first';
    },
    nodes: {
      first: {
        text: 'Every sailor dies, friend. The trick is to be somewhere else when it happens. Sit; I\'m buying, because I\'m frightened.\n\nCorsair, Rust Coast, retired from the sea on account of the sea. What\'ll you have?',
        choices: [
          { t: 'You are carrying stolen cores.', to: 'accuse', tag: 'lore' },
          { t: 'What is in the crates?', to: 'crates', tag: 'lore' },
          { t: 'Just a drink.', to: 'drink' },
        ],
      },
      drink: {
        text: 'Rust Coast rum, cut with something the Reach calls water. It is not water.\n\nYou have the look of somebody about to tell me something I already know and have been drinking not to hear.',
        choices: [{ t: 'The crates are talking.', to: 'heard', tag: 'quest', if: g => g.flag('crates_heard') }, { t: 'What is in the crates?', to: 'crates', tag: 'lore' }],
      },
      crates: {
        text: 'Twelve crates of replacement cores for the quarry garrison. I don\'t ask what\'s in them. I have been very carefully not asking for two years. It is a skill.\n\nI bought this ship with money I\'d rather not discuss, from people I\'d rather not name. She holds eighteen if nobody\'s fat.',
        choices: [{ t: 'They say names.', to: 'heard', tag: 'quest', if: g => g.flag('crates_heard') }, { t: 'And if I listen?', to: 'accuse', tag: 'lore' }],
      },
      accuse: {
        text: 'Careful. I have a hold full of things I am not supposed to know about, and a crew who would rather I kept not knowing.\n\nIf you want to make me hear something, make it something I can put down.',
        choices: [{ t: 'The crates say children\'s names.', to: 'heard', tag: 'quest', if: g => g.flag('crates_heard') }, { t: 'I have nothing to say to you.', to: null }],
      },
      heard: {
        text: '...Annet Sowerby. Six years old. She asked the Carder boy his name through the side of a crate.\n\nI know. I\'ve known since the first run. One thousand three hundred and forty-two, if anyone\'s counting, and someone is. Right. Right. We are not delivering.',
        choices: [
          { t: 'Then help me. Tell the Cantor.', to: 'plan', tag: 'quest', do: g => { g.flag('vane_told', 1); g.stage('crates', 2); g.finishQuest('crates'); g.unlock('kestrel'); g.affinity('hetty', 1); g.gold(30); } },
          { t: 'Get the ship ready.', to: 'plan', tag: 'quest', do: g => { g.flag('vane_told', 1); g.stage('crates', 2); g.finishQuest('crates'); g.unlock('kestrel'); g.affinity('hetty', 1); g.gold(30); } },
        ],
      },
      plan: {
        text: 'Children first, four to a line. I\'ll be at the mast. If this town comes apart on Hearthday — and towns do, I have seen it — the Kestrel lifts.\n\nGo and do your clever thing in the ground. When it goes wrong, run toward the ship, not away from the trees.',
        next: null,
      },
      done: {
        text: 'Crates are off. I put them in the Flume at the dead hour and watched them go down.\n\nI feel lighter. Also poorer. Mostly lighter.',
        choices: [{ t: 'Keep the mast ready.', to: null }],
      },
    },
  };

  // ---- Sable --------------------------------------------------------------
  D.sable = {
    start(g) {
      if (g.flag('stones_done')) {
        if (g.flag('stones_rewarded') && !g.flag('grove_open')) { g.flag('grove_open', 1); g.unlock('grove'); }
        return g.flag('stones_rewarded') ? 'after' : 'stones_done';
      }
      if (g.flag('studio_met')) return 'again';
      return 'first';
    },
    nodes: {
      first: {
        text: 'You are loud. Not in the throat — in the ledger. Something has been writing you down since you came through the Hedge.\n\nSit, if you like. The lamp is the only thing here the Office cannot read.',
        choices: [
          { t: 'Who are you?', to: 'who', tag: 'lore' },
          { t: 'What is that book?', to: 'book', tag: 'lore' },
          { t: 'The proctors are looking for you.', to: 'proctors', tag: 'quest' },
        ],
      },
      who: {
        text: 'A scribe of the Veil, which should not be possible; the Veil was folded into the Catalogue years ago. I keep a copy-book of my own now. An ordinary one.\n\nI write down what I see before the Office can enter it as something else.',
        choices: [
          { t: 'What is that book?', to: 'book', tag: 'lore' },
          { t: 'The proctors are looking for you.', to: 'proctors', tag: 'quest' },
        ],
      },
      book: {
        text: 'Names. The ones the crates say, the ones the Legion murmurs, the ones the Hedge has been practising. I have three hundred and six. I am missing one.\n\nA cracked core came out of the quarry last month. It said its own name three times and then stopped. The Office has it now. If you find a core like that, I would like to hear what it says.',
        choices: [
          { t: 'I will look for one.', to: 'core', tag: 'quest' },
          { t: 'The proctors are looking for you.', to: 'proctors', tag: 'quest' },
        ],
      },
      core: {
        text: 'Then we have an understanding. Do not open it near a lamp. Names are shy.\n\nAnd traveler — the stones in the Grey Wethers answer a drover\'s call. I have the order from the old gate-stone. Knock them 3, 1, 5, 2, 4, and tell me what the flock sounds like. I have never heard it with someone else listening.',
        choices: [{ t: 'I will do it.', to: 'wethers', tag: 'quest', do: g => { g.flag('studio_met', 1); g.startQuest('stones', 0); g.unlock('sable'); g.unlock('wethers'); } }],
      },
      wethers: {
        text: 'Good. The flock is west of the road, in the hollow where the grass lies flat. Count them from the drover\'s stone, not from the road.\n\nThe order is cut on the gate-stone: three, one, five, two, four. Do not knock the tall one first; it is proud, and it will reset the rest.',
        next: null,
      },
      proctors: {
        text: 'They are always looking for me. It is the only steady employment in the Reach.\n\nIf they ask at the gate, tell them you saw a woman with a ledger. They will go east and search the trees, and I will be west, in the hollow, listening to stones. Truth is a matter of coordinates.',
        choices: [
          { t: 'I will not tell them.', to: 'ally', tag: 'quest', do: g => { g.flag('studio_met', 1); g.affinity('sable', 2); g.startQuest('stones', 0); g.unlock('sable'); g.unlock('wethers'); } },
          { t: 'What do you want from me?', to: 'book', tag: 'lore' },
        ],
      },
      ally: {
        text: 'Then we are allies, which is a word I have not used since the Veil. You will find the Grey Wethers west of the road, in the hollow where the grass lies flat.\n\nKnock them three, one, five, two, four. Then come back and tell me what you heard. I will be here. I am always here.',
        next: null,
      },
      again: {
        text: 'The stones are west of the road, in the flat hollow. Three, one, five, two, four.\n\nIf you have found a core, bring it. Names are shy, but they are not silent.',
        choices: [
          { t: 'Tell me about the Reach.', to: 'reach', tag: 'lore' },
          { t: 'I will come back.', to: null },
        ],
      },
      reach: {
        text: 'A province held together by a hedge, a song and a lie about a dead queen. The lie is the load-bearing one.\n\nYou can hear it if you stand still on the common at dusk: the whole Reach humming under its breath, one note under the Pure Note, too quiet to punish.',
        choices: [{ t: 'I will listen.', to: null, do: g => g.unlock('narrow') }],
      },
      stones_done: {
        text: 'You heard it. The whole flock at once, like a drover counting sheep in a language with no numbers.\n\nTake this. It is a fork tuned to 528. I have no use for it; I only write things down. You are the one who has to go and make a sound.\n\nAnd the marble arch at the east edge of the Reach will know your step now. I have set its note in your name; it will let you into Whisper-Grove. Walk softly. The water remembers.',
        choices: [
          { t: 'Thank you, Sable.', to: null, tag: 'quest', do: g => {
            if (!g.flag('stones_rewarded')) {
              g.give('fork_charm', 1); g.give('silver', 2); g.xp(120);
              g.flag('stones_rewarded', 1);
            }
            g.finishQuest('stones');
            g.flag('grove_open', 1);
            g.unlock('grove');
          } },
        ],
      },
      after: {
        text: 'The arch is open. I have written your name into its note, and the water beyond will remember it.\n\nWalk softly. The drowned court is not empty.',
        choices: [{ t: 'I will walk it.', to: null }],
      },
    },
  };

  // ---- Tobiah -------------------------------------------------------------
  D.tobiah = {
    start(g) { return g.flag('tobiah_met') ? 'again' : 'first'; },
    nodes: {
      first: {
        text: 'Night shift. Keep it under the pumps and the bells won\'t turn. Are you — are you with him? With Engineer Vance?\n\nNobody comes down here who isn\'t on the roster. Which you aren\'t.',
        choices: [
          { t: 'I am here for the coil.', to: 'coil', tag: 'quest' },
          { t: 'The quarry ledger does not add up.', to: 'ledger', tag: 'quest', if: g => !g.flag('ledger_done') && (g.flag('mq_stage') || 0) >= 2 },
          { t: 'What is Stage Nine?', to: 'stage', tag: 'lore' },
        ],
      },
      stage: {
        text: 'I learned the Vance Sequence at fourteen. I asked its author to sign my copy. He did. Then he looked at it for a long time and told me to keep the charts somewhere the Factor would not look.\n\nI have been keeping them under the pump-house floor for a year. I think about them every shift.',
        choices: [{ t: 'I need the coil.', to: 'coil', tag: 'quest' }],
      },
      coil: {
        text: 'Take the charts. The coil is in Depot Three, past the pump-hall. The Legionnaire there murmurs about a blue jug. Don\'t listen to it long.\n\nAnd if you see him — tell him I kept the copy. Tell him I read the margin.',
        choices: [
          { t: 'I will tell him.', to: 'give', tag: 'quest', do: g => { g.flag('tobiah_met', 1); g.give('charts', 1); g.stage('mq', 3); g.unlock('tobiah'); g.flag('depot_open', 1); } },
          { t: 'What does the margin say?', to: 'margin', tag: 'lore' },
        ],
      },
      margin: {
        text: '<i>On failure of the hold, slippage is to be absorbed by the source.</i>\n\nSource: Cantor, local, one. He wrote it in his own hand and then he signed my copy. I keep thinking about the order of those two facts.',
        choices: [{ t: 'I will get the coil.', to: 'give', tag: 'quest', do: g => { g.flag('tobiah_met', 1); g.give('charts', 1); g.stage('mq', 3); g.unlock('tobiah'); g.flag('depot_open', 1); } }],
      },
      give: {
        text: 'Depot Three is through the pump-hall, west side. The Legionnaire walks when it hears boots.\n\nIf you break the lock on the stores, the bell will know. Do it quickly.',
        next: null,
      },
      again: {
        text: 'The stores are west, past the pump-hall. If the bell has started, it is already awake.\n\nI will keep the pumps running. It is what I am good for.',
        choices: [
          { t: 'The quarry ledger does not add up.', to: 'ledger', tag: 'quest', if: g => !g.flag('ledger_done') && g.flag('mq_stage') >= 2 },
          { t: 'Thank you, Tobiah.', to: null },
        ],
      },
      ledger: {
        text: 'Every load that leaves this quarry is signed twice: once by the Synod\'s tallyman and once by the men who cut it. The numbers do not agree, and I have been carrying the difference in my head for a month.\n\nIf the Synod gets this, they will pay me for it and every man on the pumps will answer for the shortfall. If I write it off, the Synod never pays me, the men keep their places, and every shop in the Reach will charge me full price. What would you do?',
        choices: [
          { t: 'Send it up the shaft.', to: 'ledgerDone', tag: 'quest', do: g => { g.startQuest('ledger', 0); g.finishQuest('ledger'); g.flag('ledger_done', 1); g.flag('synod_warrant', 1); g.gold(90); g.xp(90); } },
          { t: 'Write it off for the men.', to: 'ledgerDone', tag: 'quest', do: g => { g.startQuest('ledger', 0); g.finishQuest('ledger'); g.flag('ledger_done', 1); g.affinity('vosk', -1); } },
          { t: 'Not yet.', to: null },
        ],
      },
      ledgerDone: {
        text: (g) => g.flag('synod_warrant') ? 'Then it is the Synod\'s ledger. Ninety sovereigns in my hand, and a warrant with my name spelled right for once.\n\nThe men will not know I was the one. That is the price, and I have paid it.' : 'Then it is our ledger. The Synod never pays me, the men keep their places, and every shop in the Reach will charge me full price.\n\nI will keep the pumps running. It is what I am good for.',
        next: null,
      },
    },
  };

  // ---- Sable in Whisper-Grove ---------------------------------------------
  D.sablewg = {
    start(g) {
      if (g.flag('mq_stage') >= 13) return 'after';
      if (g.flag('mq_stage') >= 12) return 'weaver';
      if (g.flag('mq_stage') >= 11) return 'press';
      if (g.flag('mq_stage') >= 10) return 'aegis';
      return 'first';
    },
    nodes: {
      first: {
        text: 'A Veil scribe sits at the fountain in the Sunken Court, reading names out of a floating book to the Hollows. She does not look up when you come.\n\n"You are the one who came out of Oakhaven. I read the smoke from here. I am Sable. I am a list, not a cure. The Office has a harvest-house on the Cloister road, and a press in it tuned to seven forty-one. We need one. Before that, the Cloister: something in it guards the risers, and it has been guarding them since the singers died."',
        choices: [
          { t: 'What is in the Cloister?', to: 'cloister', tag: 'lore' },
          { t: 'I will get your press.', to: 'accept', tag: 'quest', do: g => { g.flag('part3_taken', 1); g.stage('mq', 10); g.unlock('grove'); } },
        ],
      },
      cloister: {
        text: 'The Aegis Sentinel. Iron and bell-bronze, and a stencil on its chest that says DEFEND THE SINGERS. It has been defending an empty room for three years. The hymn board behind the risers still reads HYMN 9. Sing it, and it may kneel. Fight it, and it will not.',
        choices: [{ t: 'I will get the press.', to: 'accept', tag: 'quest', do: g => { g.flag('part3_taken', 1); g.stage('mq', 10); g.unlock('grove'); } }],
      },
      accept: {
        text: 'The Cloister is north of the court, up the causeway. The Malting is north-east of it, past the Cloister road. Take a press; do not stop to read the forms.\n\nAnd traveler — the water here remembers names. If one of them sounds like yours, do not answer it.',
        next: null,
      },
      aegis: {
        text: 'The Aegis is still standing. Hymn 9 is on the board behind the risers. Sing it, or put it down. I do not care which; I care about the press.',
        next: null,
      },
      press: {
        text: 'You have the press. Good. Now the Catacombs, under the Sunken Stair. The Weaver has been taking Hollows out of the west quarter and sewing them into its shroud. Five are still alive in the threads. Cut them free, and end it.',
        choices: [{ t: 'I will go down.', to: 'weaver', tag: 'quest', do: g => { g.stage('mq', 12); } }],
      },
      weaver: {
        text: 'The stair is in the west quarter, in the drowned house on the far side of the court. Take a lamp. The Weaver speaks in voices you know; that is not a reason to answer.',
        next: null,
      },
      after: {
        text: 'The shroud is cut. The names are in the Ledger. The Kestrel is waiting at the south landing, and the Deep Woods are north.\n\nGo. I will read what you did into the book, and this time I will not rub it out.',
        next: null,
      },
    },
  };

  // ---- Vane at the Deep Woods camp ----------------------------------------
  D.vanedw = {
    start(g) {
      if (g.flag('mq_stage') >= 17) return 'herald';
      if (g.flag('mq_stage') >= 16 && g.flag('choir_open')) return 'coda';
      if (g.flag('tombs_rung') && !g.flag('choir_open')) return 'tombsPartial';
      if (g.flag('mq_stage') >= 16) return 'tombs';
      if (g.flag('mq_stage') >= 15) return 'tombs';
      if (g.flag('tank_quest')) return 'tank';
      return 'first';
    },
    nodes: {
      first: {
        text: 'The Kestrel came down in the Deep Woods with her number-three lift-tank holed. The Office cutter that hunted us came down a mile to the east.\n\nHere is the arithmetic. Tobiah can patch her for forty-mile hops if he has silk that holds gas, and the Spectral Woods are full of things that spin exactly that; there are nests in the south-west. He also needs a relief valve, and the nearest one is on the Office cutter. That will have a horn on it. Mind the horn.',
        choices: [
          { t: 'I will find the silk and the valve.', to: 'tank', tag: 'quest', do: g => { g.flag('tank_quest', 1); g.stage('mq', 14); } },
          { t: 'What happened to the line?', to: 'line', tag: 'lore' },
        ],
      },
      line: {
        text: 'I held the axe for ten heartbeats in 414, and then I cut it. Forty-eight men lived. This time the grapnel came over the rail and I did not cut it. I am still deciding whether that was courage or arithmetic.\n\nDo not tell Mags I said anything sensible. She reads lips.',
        choices: [{ t: 'I will find the silk and the valve.', to: 'tank', tag: 'quest', do: g => { g.flag('tank_quest', 1); g.stage('mq', 14); } }],
      },
      tank: {
        text: 'Three bolts of lift-silk from the weaverling nests in the south-west, and the brass relief valve off the cutter in the east. Tobiah is at the fire with his tools and his patience.',
        choices: [
          { t: 'Give Tobiah the silk and valve.', to: 'patched', tag: 'quest', if: g => g.has('liftsilk', 3) && g.has('valve'), do: g => { g.take('liftsilk', 3); g.take('valve', 1); g.flag('tank_patched', 1); g.stage('mq', 15); } },
          { t: 'Not yet.', to: null },
        ],
      },
      patched: {
        text: 'Tobiah works an hour without speaking, the silk going on in long careful laps like a bandage, then the valve, then a long low hiss that makes him close his eyes.\n\n"There," he says. "She\'ll lift. Don\'t tell her I said so; she gets ideas." Vane puts his hand flat on the hull, the way you would steady a horse.',
        next: null,
      },
      tombs: {
        text: 'Lyra has gone north to the Mausoleum of Chords. She means to sing her father\'s office at full voice and make the Wearer come to her. Kaelen has gone after her with the glass arm humming.\n\nRing the four scribes\' tombs high to low. That opens the choir. Then keep it off her.',
        next: null,
      },
      tombsPartial: {
        text: 'The Mausoleum is answering, but not yet open. Keep to the order cut on the lintel: highest tomb first, then the next, then the next, then the lowest. Four notes, high to low.',
        next: null,
      },
      coda: {
        text: 'She is inside the ring of lamps. Kaelen gets one strike, when it is inside the lamps and not before. If she loses the coda, sing it with her. If she loses her voice, sing it for her.',
        next: null,
      },
      herald: {
        text: 'Somebody is coming up the south road, on foot, alone, in white and gold. A Synod herald.\n\nI have put the kettle on. It seemed the thing to do.',
        next: null,
      },
    },
  };

  // ---- the Rite, the Greening and the road after --------------------------
  D.story = {
    start() { return 'riteDoor'; },
    nodes: {
      houndWait: {
        text: 'The hound-bed is a hollow in the common, pressed flat by a hundred years of dogs, and the hound is lying in it with its head on its paws. It looks at you and does not stand.\n\nIt is thin. It is not afraid. A stone in your hand would be enough, and a hare would be a different answer.',
        choices: [
          { t: 'Drive it off with a stone.', to: null, tag: 'quest', do: g => { g.flag('hound_done', 1); g.finishQuest('hound'); g.say('The hound takes the stone and goes down the common without a sound, and does not look back.'); } },
          { t: 'Leave it the hare.', to: null, tag: 'quest', do: g => { g.flag('hound_calm', 1); g.flag('hound_done', 1); g.finishQuest('hound'); g.xp(90); g.say('The hound eats, and then it follows you to the road, and stops at the stones as if it had come to an understanding.'); } },
          { t: 'Not yet.', to: null },
        ],
      },
      riteDoor: {
        text: 'The choir comes down Cooper\'s Row first, holding the Note, and the Flambeaux with their staves of glass-fire, and the Inquisitor with the censer; behind them the Governor in his chain and the Factor in her green lenses. Two sisters in grey bring Lyra out in a white wool shift with the seams turned, a gorget of thin gold at her throat, her hair combed, and two bell-helmed Legionnaires fall in at her shoulders.\n\nThis is the Rite. Oakhaven will not be the same after today.',
        choices: [
          { t: 'Walk with them.', to: 'cage' },
          { t: 'Not yet.', to: null },
        ],
      },
      cage: {
        text: 'The cage drops four hundred feet, and the world changes twice on the way: cut stone, then clay, grey and sweating, then the chamber.\n\nA room made out of a root. It curves up and over you like the inside of a bell, grey-brown and ridged, and every ridge has veins in it, green-gold, glowing. The bore is a machine the size of a barn with its head buried in the wall of the Root, and where it goes in, the Root bleeds.\n\nLyra crosses the platform and puts her hand on a pump-man\'s wrist. She hums a thread of the Root note, breathed rather than sung. His lips stop. For about the length of a breath, he is there.',
        next: 'needle',
      },
      needle: {
        text: 'The case is opened on the platform: the brass collar, and the four tuning pegs, and the ivory spool of copper wire, and the long silver needle curved like a new moon.\n\nKaelen angles his shoulder so that the Inquisitor sees the collar and not the place beneath the jaw where his left hand is. The collar goes on to the second notch, one looser than it should be. The glass thumb catches a pinch of skin along the side of her throat, and the needle goes through it, and the copper wire after with a little jerk. Blood comes at once, a bright line on the white wool.\n\n"Speak, daughter."\n\n"I," says Lyra Ashgrove. "Am. Fortunate."',
        next: 'hold',
      },
      hold: {
        text: 'She sings one hundred and seventy-four, and the bore takes it, and the room goes quiet in the way a room goes quiet when a huge thing stops working.\n\nThen the note begins to slip. Kaelen\'s hand is on the wire. The Factor\'s lenses are on the plate. Somewhere above, the town is humming the Root note under the Pure Note, too quietly to punish.\n\nLyra finds you across the platform and opens her mouth around the falling fifth.',
        choices: [
          { t: 'Brace the lock with the bore-jack.', to: 'hold_brace', tag: 'calling', if: g => g.calling === 'quarry' },
          { t: 'Cut the steam feed above the stairs.', to: 'hold_cut', tag: 'calling', if: g => g.calling === 'blade' },
          { t: 'Sing it down with her.', to: 'golems', do: g => { g.flag('sang_fifth', 1); } },
          { t: 'Keep your voice. Watch the stairs.', to: 'golems' },
        ],
      },
      hold_brace: {
        text: 'You know stone, and you know a jack. The casing has a service notch under the lock, and the bore-jack from the quarry kit fits it as if it had been cut for the purpose. You set your shoulder, take the weight, and drive the pin home.\n\nThe lock grinds a quarter-turn and stops. Above, the stair buckles; the first golem will have to tear its way through its own landing to reach the ring. The second is already coming.\n\nLyra watches you do it, and does not stop singing.',
        effect: g => { if (!g.flag('casing_braced')) { g.flag('casing_braced', 1); g.xp(60); } },
        choices: [{ t: 'Hold the casing.', to: 'golems', tag: 'quest' }],
      },
      hold_cut: {
        text: 'Your left hand finds the steam feed by feel before your eyes do: a copper line running down the wall to the stair vents. The glass at your knuckles sings once as you close your fist.\n\nYou cut it clean. Scalding white goes up the stairwell instead of into the ring. The first golem comes through the cloud with its boiler screaming, and the vent that would have shielded it is already open to the air.\n\nKaelen glances at the severed line, then at you. "That was the only one," he says. "Good."',
        effect: g => { if (!g.flag('casing_cut')) { g.flag('casing_cut', 1); g.xp(60); } },
        choices: [{ t: 'Hold the casing.', to: 'golems', tag: 'quest' }],
      },
      golems: {
        text: 'The coil turns the bit a quarter-tone wrong. The lock throws.\n\nFour Steam Golems come down the casing stairs at once, and the Factor\'s voice comes over the speaking-tube: "The Consortium kept four at the casing. Hold the room."\n\nKaelen puts his shoulder against the bore and his glass arm through the first one\'s chest. Two are stopped by the word <i>Enough</i>. The other two are yours.',
        choices: [{ t: 'Hold the casing.', to: null, tag: 'quest', do: g => { g.startGolems(); } }],
      },
      pumps: {
        text: 'The bit snaps. You hear it go, a sound like a bell dropped down a well.\n\nThen, from a speaking-tube on the wall, the Governor\'s voice, small and tinny from four hundred feet above: "Sixty seconds on the reservoir gates. Anyone below, get to the cage." And then, not raised, because it has not risen in years: "Get to the cage. I\'m counting. Forty-one. Forty."\n\nTwelve men on the pumps. The cage holds eight. Four go up with Tobiah and the sisters. Eight are left.',
        choices: [
          { t: 'Sing the eight names up the shaft.', to: 'pumps_choir', tag: 'calling', if: g => g.calling === 'cantor' },
          { t: 'Rig the cage winch for a second trip.', to: 'pumps_winch', tag: 'calling', if: g => g.calling === 'corsair' },
          { t: 'Spend the sixty seconds on the names.', to: 'greening', tag: 'quest', do: g => { g.flag('aldric_names', 1); g.xp(80); } },
          { t: 'Get to the cage.', to: 'greening', tag: 'quest' },
        ],
      },
      pumps_choir: {
        text: 'You put your voice into the speaking-tube. Not a shout: a line. The eight names of the men on the pumps, one after another, in the cadence Lyra uses for the dead.\n\nBelow, the answering clang stops. Then boots. They come up the service stair in the dark, following the only thing in the shaft that is not the water.\n\nTwelve go up. No one stays to count.',
        effect: g => { g.flag('pump_choir', 1); g.flag('aldric_names', 1); g.xp(120); },
        choices: [{ t: 'Follow them up.', to: 'greening', tag: 'quest' }],
      },
      pumps_winch: {
        text: 'You have rigged worse winches in worse weather. The cage drum has a second purchase the Consortium never fitted a line to, and the counterweight is a crate of green-glass cores that nobody down here will miss.\n\nYou take the brake off, run the empty cage up, and bring it back for the second load. It is not a brave thing. It is a thing that works.\n\nTwelve go up. The water takes the pumps.',
        effect: g => { g.flag('pump_winch', 1); g.flag('aldric_names', 1); g.xp(100); },
        choices: [{ t: 'Follow them up.', to: 'greening', tag: 'quest' }],
      },
      greening: {
        text: 'The reservoir dumps forty thousand gallons into an open wound. The Root drinks it. And screams. And cracks. And begins to grow.\n\nLeaves are coming up the shaft behind you. The oaks in the town above are doubling and ringing. Oakhaven is going under in an hour. The Drift-Kestrel is at the mooring mast, and she takes children first, four to a line.',
        next: 'grabline',
      },
      grabline: {
        text: 'The drum is turning when you reach the mast. Mags has the winch; Vane is counting the town onto the deck. The hound is on the rope, and the line snags in a crown of new oak, and for a moment the whole ship leans.\n\n"Grab the line!" Vane shouts. "Children first! Four to a line!"\n\nYou get your hands on it. The count goes on.',
        choices: [
          { t: 'Hold the line.', to: null, tag: 'quest', do: g => { g.startPart3(); } },
        ],
      },
      malting: {
        text: 'The Malting smells of wet paper and hot iron. A hand-press stands in the Tuning Room, tuned to seven forty-one, with a felted die and a dial that reads in Hertz.\n\nYou take it. On the shelf under it, a grey Arbiterium folder is dated eight months before the Fracture: <i>The object of Stage 9 is not the Root.</i>',
        choices: [{ t: 'Take the press and the folder.', to: null, tag: 'quest', do: g => { g.stage('mq', 12); g.flag('press_taken', 1); g.unlock('catalogue'); } }],
      },
      catacombs: {
        text: 'The Sunken Stair goes down into the Whisper Catacombs. Five Hollows hang in the Weaver\'s threads, still moving. The loom chamber is deeper, and the shroud on it is woven out of Whisper-Grove\'s voices.\n\nThe Weaver speaks in voices you know. That is not a reason to answer.',
        choices: [{ t: 'Cut them free.', to: null, tag: 'quest', do: g => { g.startWeaver(); } }],
      },
      aegisAfter: {
        text: 'The Aegis kneels by the empty risers and chimes the alto line, or it stops and the alcove is only an alcove. Either way the Cloister is quiet.\n\nNow the Malting, the Office\'s harvest-house on the Cloister road, north-east of the Cloister. Take a press tuned to seven forty-one. Do not stop to read the forms.',
        next: null,
      },
      afterWeaver: {
        text: 'The shroud comes off the loom. Five Hollows walk back up the Sunken Stair on their own, and the voices of Whisper-Grove go up with them.\n\nThe Kestrel is at the south landing. The Deep Woods are north, and the Office cutter is already in the air behind you.',
        choices: [{ t: 'Get to the Kestrel.', to: null, tag: 'quest', do: g => { g.startPart4(); } }],
      },
      part3Arrival: {
        text: 'The story so far: Lyra asked you to break the Rite; Kaelen\'s coil snapped the bit; Oakhaven went under and the Kestrel took the town aboard; the Aegis guarded an empty choir; and the Office still has a press tuned to seven forty-one.\n\nThe Kestrel puts down over Whisper-Grove, the drowned capital of the Spectral Woods, where seventy-four thousand people forgot themselves in a few days in 416. The water is shallow and full of lilac marble. The statues are not quite drowned.\n\nVane stays at the winch with Mags and Tobiah, counting the living aboard. Kaelen comes down the ramp behind you, glass arm hooded. Lyra stays at the rail, listening north.\n\nSable is in the Sunken Court, north up the causeway, where the names are thickest. The Cloister of the Lost Choir is north of that, and the Office\'s Malting is beyond it.',
        next: null,
      },
      part4Arrival: {
        text: 'The story so far: the Rite is broken; the Kestrel is carrying Oakhaven; the Aegis is quiet; the Weaver\'s shroud is cut; and the names of Whisper-Grove are going home in Sable\'s ledger.\n\nThe Kestrel comes down through a hundred feet of silver willow and stops in the Deep Woods with her number-three lift-tank holed. The Office cutter goes down a mile to the east.\n\nBy the fire: Vane, Tobiah, Mags with her arm in a sling, Kaelen, and Lyra, who is listening north with her whole body. Mags has the kettle on and is pretending not to count the blankets. Kaelen is already looking at the tank. Lyra is already listening.\n\nThe Mausoleum of Chords is north of the camp, ringing very faintly.',
        next: null,
      },
      heraldFinal: {
        text: 'The Wearer bursts inside the ring of lamps, and everything it ever ate comes out at once, ending with Tobin Ashgrove, getting louder. The echoes go out over the Deep Woods one by one. Then the Mausoleum of Chords is only a building again.\n\nIn the morning somebody comes up the south road on foot, alone, in white and gold: a Synod herald with a writ of grace and a ledger of names.',
        choices: [{ t: 'Go and meet him.', to: null, tag: 'quest', do: g => { g.ending('bookone'); } }],
      },
      mausoleum: {
        text: 'The bronze choir door opens on a room built to be listened to. Lyra stands inside a ring of lamps with her father\'s office in her mouth. Kaelen is at the edge of the light with the glass arm humming.\n\nOutside, the Wearer is coming through the willows, singing the office back to her in her father\'s voice.',
        choices: [
          { t: 'Read the office score before it arrives.', to: 'mausoleum_score', tag: 'calling', if: g => g.calling === 'archivist' },
          { t: 'Set the lamps in a glass-fire ward.', to: 'mausoleum_ward', tag: 'calling', if: g => g.calling === 'penitent' },
          { t: 'Stand with her.', to: null, tag: 'quest', do: g => { g.startWearer(); } },
        ],
      },
      mausoleum_score: {
        text: 'The office is cut on the lintel in the old notation, four staves and a fifth for the voice that answers. You read it the way the Office taught you to read a name: not as sound, but as a shape.\n\nThere. The second voice enters on the seventh bar, under the coda, where the Wearer will try to turn Lyra\'s own line against her. You mark the bar with chalk and put the chalk in her hand.\n\n"Keep the coda above it," you say. "It cannot take a line it has to reach up for."',
        effect: g => { g.flag('coda_score', 1); g.xp(80); },
        choices: [{ t: 'Stand with her.', to: null, tag: 'quest', do: g => { g.startWearer(); } }],
      },
      mausoleum_ward: {
        text: 'You take the ash out of the jar and put a pinch in each lamp, the way the Flambeaux mark a threshold. The flames go from yellow to a thin, clean green.\n\nThe Wearer comes through the willows and stops at the edge of the ring. It has worn fire before. It has not worn this fire. The glass in the lamps remembers a Rite it was not supposed to survive, and it leans toward the thing in the mask.\n\nLyra does not break the coda.',
        effect: g => { g.flag('lamps_ward', 1); g.xp(80); },
        choices: [{ t: 'Stand with her.', to: null, tag: 'quest', do: g => { g.startWearer(); } }],
      },
    },
  };

  // ---- Finale -------------------------------------------------------------
  // Opens on its own when the Wearer falls.
  D.finale = {
    start() { return 'wake'; },
    nodes: {
      wake: {
        text: 'The bore is silent. Green light leaks out of the casing and dies on the floor. Lyra comes down the shaft stairs with her collar still on, and Kaelen is at the wire with his glass arm shaking, and the whole Root-vault is holding its breath.\n\n<i>Choose. This is the one the Reach will remember.</i>',
        choices: [
          { t: 'Sing the fifth with Lyra. Break the bore and save them both.', to: 'save', tag: 'quest', do: g => { g.flag('ending_save', 1); } },
          { t: 'Keep Kaelen off the wire. Let Lyra finish the Rite.', to: 'rite', tag: 'quest', do: g => { g.flag('ending_rite', 1); } },
          { t: 'Take Vosk\'s writ. Keep the engine, and the town fed.', to: 'consortium', tag: 'quest', if: g => g.flag('vosk_deal'), do: g => { g.flag('ending_consortium', 1); } },
          { t: 'Say nothing. Let them choose.', to: 'silent', tag: 'quest', do: g => { g.flag('ending_save', 1); } },
        ],
      },
      save: {
        text: 'You put your voice under hers. The fifth falls, and the bore takes the turn, and the bit snaps somewhere deep in the rock with a sound like a bell being unmade.\n\nKaelen pulls his hand off the wire. Lyra keeps singing until there is nothing left to sing against, and then she is hoarse, and alive, and holding your sleeve like a woman on a pier.',
        next: null,
      },
      rite: {
        text: 'You hold Kaelen back. He fights you for a moment, and then he does not. The Rite finishes its four hours. The Root goes quiet in the way a patient goes quiet.\n\nLyra comes off the wire hoarse and hollow-eyed. The Consortium\'s light burns in the Reach for another forty years. Oakhaven eats. You do not know what to do with your hands.',
        next: null,
      },
      consortium: {
        text: 'You show the writ. Kaelen looks at it, and then at you, and something in his face closes like a door.\n\nLyra finishes the Rite. The Root is bled to the edge of sleep. In the spring the Consortium re-cuts the bore and the town eats, and the Cantor does not sing again, and the Reach is very quiet in a way that has nothing to do with the Hush.',
        next: null,
      },
      silent: {
        text: 'Lyra looks at you. Kaelen looks at you. The moment stretches, and then Lyra makes the choice with her own mouth, the way she has made every other one.\n\nShe sings the fifth. The bore breaks. The Reach will say a traveler stood by and let a Cantor spend her voice. They will also say the town was still standing in the morning.',
        next: null,
      },
    },
  };

  // ---------------------------------------------------------------- bestiary
  const ENEMIES = {
    hound: {
      name: 'Cacophony Hound', kind: 'hound', hp: 70, dmg: 11, speed: 132, xp: 28,
      aggro: 260, reach: 46, poise: 22, radius: 20, height: 52,
      look: { body: '#2b2522', mane: '#6e2a22', ember: '#ff8a4a', eye: '#ffd27a' },
      desc: 'Static with appetite. Up close you can hear screaming inside it.',
      tell: 'It gathers itself low before it leaps. Sidestep, do not back away.',
    },
    legionnaire: {
      name: 'Carillon Legionnaire', kind: 'humanoid', hp: 160, dmg: 18, speed: 66, xp: 55,
      aggro: 230, reach: 78, poise: 46, radius: 24, height: 104,
      look: { armor: '#8f8a7e', bell: '#a8863f', cloth: '#4a2e28', core: '#8ee6d2', weapon: 'halberd' },
      desc: 'A bell-shaped helm. Stand close and you can hear someone murmuring inside.',
      tell: 'The halberd comes around in a wide arc. Roll through it, not away.',
    },
    proctor: {
      name: 'Catalogue Proctor', kind: 'caster', hp: 90, dmg: 13, speed: 74, xp: 42,
      aggro: 330, reach: 210, poise: 26, radius: 22, height: 100,
      look: { robe: '#4e4b48', mask: '#c9c6bd', silver: '#b7c0c5', press: '#8ee6d2' },
      desc: 'Grey oilcloth, silver mesh, a hand-press tuned to 741.',
      tell: 'It raises the press before it fires. Break line of sight or close the distance.',
    },
    golem: {
      name: 'Steam Golem', kind: 'golem', hp: 280, dmg: 26, speed: 48, xp: 110,
      aggro: 250, reach: 66, poise: 80, radius: 30, height: 118,
      look: { iron: '#5a5650', brass: '#a8863f', steam: '#d8d2c4', gear: '#8c6a3a' },
      desc: 'A boiler on legs. It vents when it is about to swing.',
      tell: 'The vent is the tell. Step out of the ring before the slam lands.',
    },
    quiet: {
      name: 'A Quiet', kind: 'quiet', hp: 150, dmg: 20, speed: 58, xp: 70,
      aggro: 300, reach: 60, poise: 40, radius: 24, height: 108,
      look: { void: '#141318', pale: '#cfc8bd', edge: '#8a7fd0' },
      desc: 'A hole in the world. Glass shot cannot ring inside it. Iron can.',
      tell: 'It silences voice within its reach. Fight it with the blade.',
    },
    mite: {
      name: 'Cacophony Swarm', kind: 'swarm', hp: 26, dmg: 6, speed: 126, xp: 12,
      aggro: 190, reach: 34, poise: 8, radius: 14, height: 26,
      look: { body: '#2a211e', ember: '#ff9a5a' },
      desc: 'Mites and leeches. They strip a room of sound.',
      tell: 'They come in numbers. Keep moving.',
    },
    wearer: {
      name: 'The Wearer', kind: 'boss', hp: 1600, dmg: 30, speed: 82, xp: 900,
      aggro: 900, reach: 96, poise: 140, radius: 34, height: 128,
      look: { body: '#2a2724', coat: '#3f3a34', glass: '#77e4d2', mask: '#cfc8bd', core: '#c0a6ff' },
      desc: 'It wears Tobin Ashgrove. It has been practising your voice.',
      tell: 'When it stops moving, it is listening for you. Break the line.',
    },
  };

  const SPAWNS = [
    { zone: 'reach', type: 'hound', pos: [980, 1260], pack: 3 },
    { zone: 'reach', type: 'mite', pos: [1500, 900], pack: 4 },
    { zone: 'reach', type: 'quiet', pos: [3230, 1320] },
    { zone: 'depot', type: 'legionnaire', pos: [980, 470], elite: true, name: 'Tamsin Reed' },
    { zone: 'depot', type: 'mite', pos: [640, 820], pack: 4 },
    { zone: 'grove', type: 'quiet', pos: [1120, 780] },
    { zone: 'deepwoods', type: 'hound', pos: [1900, 1300], pack: 3 },
    { zone: 'mausoleum', type: 'wearer', pos: [900, 380], boss: true },
  ];

  // Named field encounters. The former solo proctor, legionnaire, hound and
  // quiet spawns at these points are folded into packs, so the enemy mix is
  // preserved without duplicating the same guard on the same ground. Each pack
  // is placed around an existing landmark so the approach, the first target and
  // the voice budget all matter. Roles are read by the command battle: a marker
  // marks, a bell swings twice, a quiet drinks voice, and a split pack can be
  // pulled one wing at a time.
  const PACKS = [
    {
      id: 'bellbook', name: 'The Bell and the Book', zone: 'reach',
      ask: 'target priority', hint: 'The Proctor marks a name; break the mask before the bell closes.',
      members: [
        { type: 'proctor', role: 'marker', pos: [2450, 1820] },
        { type: 'legionnaire', role: 'bell', pos: [2510, 1860] },
      ],
    },
    {
      id: 'hushchoir', name: 'The Hush Choir', zone: 'grove',
      ask: 'song timing', hint: 'The Quiets drink voice. Spend the fifth before the room goes silent.',
      members: [
        { type: 'quiet', pos: [2010, 1520] },
        { type: 'quiet', pos: [1950, 1460] },
        { type: 'hound', pos: [2070, 1570] },
      ],
    },
    {
      id: 'longstair', name: 'The Long Stair', zone: 'reach',
      ask: 'guarding', hint: 'A bell and its shieldmate on a narrow road. Guard the first swing; a Quarry-Hand can brace both.',
      members: [
        { type: 'legionnaire', role: 'bell', pos: [620, 1700] },
        { type: 'legionnaire', pos: [680, 1740] },
      ],
    },
    {
      id: 'pincer', name: 'The Greenroot Pincer', zone: 'reach',
      ask: 'positioning', hint: 'The pack is split across the road. Approach from one wing and pull it alone.',
      members: [
        { type: 'hound', pos: [1600, 2140] },
        { type: 'hound', pos: [1640, 2220] },
        { type: 'hound', pos: [1920, 2140] },
        { type: 'hound', pos: [1960, 2220] },
      ],
    },
  ];

  // ---------------------------------------------------------------- world anchors
  const ZONES = {
    oakhaven: {
      name: 'Oakhaven', sub: 'inside the Hedge', kicker: 'The Resonant Reach',
      w: 3000, h: 2200, ambience: 'town', music: 'town', light: 0.42, weather: 'clear',
      entry: [1500, 1980], lamp: [1500, 1140],
    },
    reach: {
      name: 'The Long Common', sub: 'beyond the Hedge', kicker: 'The Resonant Reach',
      w: 3800, h: 2900, ambience: 'meadow', music: 'wild', light: 0.38, weather: 'leaves',
      entry: [1900, 2700], lamp: [1900, 2620],
    },
    depot: {
      name: 'Depot Three', sub: 'the Oakhaven works', kicker: 'Consortium of Bores',
      w: 1600, h: 1200, ambience: 'cave', music: 'cave', light: 0.04, weather: 'none',
      entry: [220, 1040], lamp: [210, 1000],
    },
    grove: {
      name: 'Whisper-Grove', sub: 'the drowned marble capital', kicker: 'The Spectral Woods',
      w: 3200, h: 2600, ambience: 'grove', music: 'grove', light: 0.3, weather: 'petals',
      entry: [240, 2260], lamp: [380, 2180],
    },
    deepgrove: {
      name: 'The Deep Grove', sub: 'the Stool', kicker: 'Greenroot Wood',
      w: 2400, h: 2200, ambience: 'deep', music: 'deep', light: 0.14, weather: 'fireflies',
      entry: [1180, 2020], lamp: [1160, 1900],
    },
    rootvault: {
      name: 'The Root-vault', sub: 'under the Oakhaven quarry', kicker: 'The Resonant Reach',
      w: 1800, h: 1600, ambience: 'cave', music: 'cave', light: 0.04, weather: 'embers',
      entry: [900, 1380], lamp: [900, 1320],
    },
    deepwoods: {
      name: 'The Deep Woods', sub: "the Kestrel's camp", kicker: 'The Spectral Woods',
      w: 2600, h: 2200, ambience: 'deep', music: 'deep', light: 0.16, weather: 'fireflies',
      entry: [1300, 2020], lamp: [1260, 1950],
    },
    mausoleum: {
      name: 'The Mausoleum of Chords', sub: 'the ring of lamps', kicker: 'The Spectral Woods',
      w: 1800, h: 1700, ambience: 'cave', music: 'mausoleum', light: 0.12, weather: 'motes',
      entry: [900, 1500], lamp: [900, 1440],
    },
  };

  const LAMPS = [
    { zone: 'oakhaven', pos: [1500, 1140], name: 'Oakhaven square' },
    { zone: 'oakhaven', pos: [1190, 1470], name: "Lyra's house" },
    { zone: 'oakhaven', pos: [1465, 250], name: 'North Gate' },
    { zone: 'reach', pos: [1900, 2620], name: 'The Hedge gate' },
    { zone: 'reach', pos: [2610, 1080], name: "Kaelen's hut" },
    { zone: 'reach', pos: [640, 2010], name: 'The quarry adit' },
    { zone: 'reach', pos: [910, 880], name: 'The Grey Wethers' },
    { zone: 'depot', pos: [210, 1000], name: 'Depot stair' },
    { zone: 'grove', pos: [400, 2180], name: 'The marble arch' },
    { zone: 'grove', pos: [1600, 1580], name: 'The Sunken Court' },
    { zone: 'deepgrove', pos: [1160, 1900], name: 'The gap in Greenroot' },
    { zone: 'deepgrove', pos: [1100, 1000], name: 'The Stool' },
    { zone: 'rootvault', pos: [900, 1320], name: 'The cage landing' },
    { zone: 'rootvault', pos: [900, 520], name: 'The Casing' },
    { zone: 'deepwoods', pos: [1260, 1950], name: 'The south landing' },
    { zone: 'deepwoods', pos: [1300, 1700], name: "The Kestrel's camp" },
    { zone: 'mausoleum', pos: [900, 1440], name: 'The narthex' },
    { zone: 'mausoleum', pos: [900, 380], name: 'The ring of lamps' },
  ];

  const GATES = [
    { zone: 'oakhaven', pos: [1500, 170], to: 'reach', tx: 1900, ty: 2700, label: 'North Gate', need: 'gate_open', lockedText: 'The gate is barred. Harrow keeps the key.' },
    { zone: 'reach', pos: [1900, 2790], to: 'oakhaven', tx: 1500, ty: 2050, label: 'Oakhaven', back: true },
    { zone: 'reach', pos: [520, 2070], to: 'depot', tx: 240, ty: 930, label: 'Depot Three', need: 'depot_open', lockedText: 'The adit is sealed with a Consortium lock. Kaelen spoke of a headframe.' },
    { zone: 'depot', pos: [240, 960], to: 'reach', tx: 640, ty: 2050, label: 'The headframe', back: true },
    { zone: 'reach', pos: [3580, 2380], to: 'grove', tx: 260, ty: 2240, label: 'The marble arch', need: 'grove_open', lockedText: 'The arch is cold and sings a note you cannot hold. Perhaps Sable knows it.' },
    { zone: 'grove', pos: [150, 2300], to: 'reach', tx: 3480, ty: 2360, label: 'Back to the Reach', back: true },
    { zone: 'reach', pos: [1900, 380], to: 'deepgrove', tx: 1180, ty: 2040, label: 'The Deep Grove', need: 'coil_done', lockedText: 'The gap in the oaks closes as you approach. Kaelen\'s pass may open it.' },
    { zone: 'deepgrove', pos: [1180, 2100], to: 'reach', tx: 1900, ty: 300, label: 'Out of the wood', back: true },
    { zone: 'reach', pos: [760, 2030], to: 'rootvault', tx: 900, ty: 1120, label: 'The Root-vault lift', need: 'coil_done', lockedText: 'The cage is chained until Kaelen sets the pass.' },
    { zone: 'rootvault', pos: [900, 1480], to: 'reach', tx: 760, ty: 1970, label: 'The quarry headframe', back: true },
    { zone: 'grove', pos: [2920, 2100], to: 'deepwoods', tx: 1300, ty: 1880, label: 'The south landing', need: 'part4', lockedText: 'The Kestrel has not put down here yet.' },
    { zone: 'deepwoods', pos: [1300, 2110], to: 'grove', tx: 2920, ty: 2040, label: 'Back to Whisper-Grove', back: true },
    { zone: 'deepwoods', pos: [1300, 330], to: 'mausoleum', tx: 900, ty: 1500, label: 'The Mausoleum of Chords', need: 'part4' },
    { zone: 'mausoleum', pos: [900, 1600], to: 'deepwoods', tx: 1300, ty: 430, label: 'Out to the Deep Woods', back: true },
  ];

  const PICKUPS = [
    // oakhaven
    { zone: 'oakhaven', item: 'herb', n: 1, pos: [860, 760], respawn: 2 },
    { zone: 'oakhaven', item: 'herb', n: 1, pos: [2010, 1320], respawn: 2 },
    { zone: 'oakhaven', item: 'tallow', n: 1, pos: [740, 1380], respawn: 3 },
    { zone: 'oakhaven', item: 'thread', n: 1, pos: [980, 900], respawn: 3 },
    { zone: 'oakhaven', item: 'sovereigns', n: 6, pos: [2320, 640], respawn: 5 },
    // reach
    { zone: 'reach', item: 'reed', n: 2, pos: [2540, 1920], respawn: 2 },
    { zone: 'reach', item: 'herb', n: 1, pos: [1440, 1320], respawn: 2 },
    { zone: 'reach', item: 'herb', n: 1, pos: [2220, 2360], respawn: 2 },
    { zone: 'reach', item: 'flint', n: 2, pos: [820, 1980], respawn: 3 },
    { zone: 'reach', item: 'flint', n: 1, pos: [1150, 2260], respawn: 3 },
    { zone: 'reach', item: 'tallow', n: 1, pos: [2860, 1720], respawn: 3 },
    { zone: 'reach', item: 'hide', n: 1, pos: [980, 1460], respawn: 3 },
    { zone: 'reach', item: 'hushwool', n: 1, pos: [3150, 880], respawn: 4 },
    { zone: 'reach', item: 'brass', n: 1, pos: [640, 1820], respawn: 4 },
    { zone: 'reach', item: 'sovereigns', n: 12, pos: [2110, 640], respawn: 6 },
    { zone: 'reach', item: 'glass', n: 1, pos: [520, 2140], respawn: 5 },
    // grove
    { zone: 'grove', item: 'glass', n: 1, pos: [2210, 1420], respawn: 5 },
    { zone: 'grove', item: 'silver', n: 1, pos: [1180, 1700], respawn: 5 },
    { zone: 'grove', item: 'herb', n: 2, pos: [2420, 1900], respawn: 2 },
    { zone: 'grove', item: 'sovereigns', n: 18, pos: [1820, 820], respawn: 6 },
    // deep grove (optional Greenroot)
    { zone: 'deepgrove', item: 'glass', n: 2, pos: [1460, 900], respawn: 6 },
    { zone: 'deepgrove', item: 'herb', n: 2, pos: [820, 1300], respawn: 3 },
    // root-vault
    { zone: 'rootvault', item: 'brass', n: 1, pos: [1360, 1160], respawn: 5 },
    { zone: 'rootvault', item: 'silver', n: 1, pos: [430, 1160], respawn: 5 },
    // deep woods
    { zone: 'deepwoods', item: 'glass', n: 1, pos: [2050, 1600], respawn: 5 },
    { zone: 'deepwoods', item: 'herb', n: 2, pos: [760, 1500], respawn: 3 },
    // mausoleum
    { zone: 'mausoleum', item: 'silver', n: 1, pos: [420, 920], respawn: 5 },
    { zone: 'mausoleum', item: 'glass', n: 1, pos: [1380, 920], respawn: 5 },
    // Lantern-Keeper caches: invisible until h_lamp is learned.
    { zone: 'reach', item: 'silver', n: 2, pos: [2590, 1920], respawn: 6, hidden: true },
    { zone: 'rootvault', item: 'brass', n: 2, pos: [1310, 1160], respawn: 6, hidden: true },
    { zone: 'deepwoods', item: 'glass', n: 2, pos: [2000, 1600], respawn: 6, hidden: true },
    { zone: 'mausoleum', item: 'silver', n: 2, pos: [470, 920], respawn: 6, hidden: true },
    { zone: 'oakhaven', item: 'silver', n: 2, pos: [1250, 620], respawn: 6, hidden: true },
    { zone: 'depot', item: 'brass', n: 2, pos: [1320, 1120], respawn: 6, hidden: true },
  ];

  const BENCH = { zone: 'oakhaven', pos: [740, 1300] };
  const STONES = {
    zone: 'reach', center: [900, 900],
    list: [
      { pos: [820, 840], note: 'C', n: 1 },
      { pos: [900, 790], note: 'E', n: 2 },
      { pos: [980, 850], note: 'G', n: 3 },
      { pos: [860, 960], note: 'A', n: 4 },
      { pos: [950, 970], note: 'D', n: 5 },
    ],
    order: [3, 1, 5, 2, 4],
  };
  const CRATES = { zone: 'oakhaven', pos: [2380, 760] };
  const SKEPS = [
    { zone: 'oakhaven', pos: [1300, 960], bit: 1, name: "Bettany's skep", news: 'A girl born to the Madders on Nullday, with her grandmother\'s hands.', told: 'The straw hums back once, the way a kettle thinks about boiling.' },
    { zone: 'oakhaven', pos: [2010, 1420], bit: 2, name: "The orchard skep", news: 'The dead, in the order of the years: Essa, the year the old king went into the glass; Joram Pellow, in 418.', told: 'Inside the straw something settles.' },
    { zone: 'oakhaven', pos: [2040, 840], bit: 4, name: 'The chapel skep', news: 'Your own name, and that you came up the Greenroot road in the autumn.', told: 'The hum inside changes by a half-tone, as if somebody had made room.' },
  ];
  const BOUGH = { zone: 'reach', pos: [3050, 640], name: 'The chalked iron-bough' };
  const SCREE = { zone: 'reach', pos: [3138, 680], name: 'A scree of loose stones' };
  const WAGON = { zone: 'reach', pos: [2100, 2470], name: "Tomas's timber wagon" };
  const FLEECE = { zone: 'oakhaven', pos: [2100, 1400], name: 'A sacking of grey fleece' };
  const BOSS_GATE = { zone: 'rootvault', pos: [900, 460], need: 'coil_done' };
  const AEGIS = { zone: 'grove', pos: [1960, 960], name: 'The Aegis Sentinel' };
  const PRESS = { zone: 'grove', pos: [2600, 1800], name: 'An Office hand-press' };
  const WEAVER = { zone: 'grove', pos: [950, 700], name: 'The Whisper Catacombs' };
  const TOMBS = { zone: 'mausoleum', pos: [900, 900], name: "The Cantors' tombs" };
  const SILK = { zone: 'deepwoods', pos: [1900, 1300], name: 'A weaverling nest' };
  const VALVE = { zone: 'deepwoods', pos: [2150, 1000], name: 'The Office cutter' };
  const LIFTTANK = { zone: 'deepwoods', pos: [1140, 1660], name: "The Kestrel's lift-tank" };
  const WEARER = { zone: 'mausoleum', pos: [900, 380], name: 'The Wearer' };

  const SIGNS = [
    { zone: 'oakhaven', pos: [1550, 1700], text: 'OAKHAVEN. North Gate, and the road beyond.' },
    { zone: 'reach', pos: [1860, 2480], text: 'THE LONG COMMON. Quarry road west. Greenroot north. Hold the Narrow.' },
    { zone: 'grove', pos: [360, 2180], text: 'WHISPER-GROVE. Walk softly. The water remembers.' },
  ];

  // ---------------------------------------------------------------- codex
  const CODEX = {
    oakhaven: { title: 'Oakhaven', body: 'Capital of the Resonant Reach, under the seal of a queen who has been dead a hundred and forty years. Since 417 the Consortium has milked the Growth Anchor\'s root from the quarry, and the law has gone soft. Saplings split cobbles overnight.' },
    hedge: { title: 'The Hedge', body: 'Planted in 417 after the first hounds came. Three men deep of thorn and packed wool. It keeps the Narrow for us. But at the dead hour it has started to speak in the voices of our dead. Never answer it. Answering tells it you are there.' },
    narrow: { title: 'The Narrow', body: 'Too loud brings the hounds, too still brings the Hush. Mortals live in the band between two predators. Speak in a murmur. Keep a hush-lamp lit so no room ever goes silent.' },
    cacophony: { title: 'The Cacophony', body: 'What song becomes when the Hush bites it. They hunt voices because every voice is a small song, and they wear what they eat. Aether-Glass breaks them. They will not cross the glassed.' },
    hush: { title: 'The Hush', body: 'It is not empty. It is a silence that is alive, patient, and hungry, and it does not kill what it takes. It digests. Where a law thins, the Hush leans in.' },
    root: { title: 'The Root', body: 'The Root of the Growth Anchor, 174 Hz. The Spire is the tower you can see; the Anchor is what is inside it, and the Root is where it drinks. There is something singing down there, a lullaby, and it keeps losing the tune.' },
    glass: { title: 'Aether-Glass', body: 'Crystallized song: a Chorister\'s voice bled out and set. Every tanker of fuel is part god. Raw glass crystallizes flesh in four stages: ringing, frost, set, heartglass.' },
    rite: { title: 'The Rite of Pure Unison', body: 'A four-hour unison hold at 174 Hz, sung at the casing with a collar and a wire. The Vance Sequence, Revision Seven, Stage Nine. Source: Cantor, local. They did the same thing at the Dawning Spire in 412 and the Light let go.' },
    lyra: { title: 'Lyra Ashgrove', body: 'Cantor of Oakhaven. She sings the births and the burials. Her father was taken in 417. A martyr, she says, is just a musician who gave up before the coda.' },
    kaelen: { title: 'Kaelen Vance', body: 'Chief Resonant Engineer of the Consortium by twenty-seven. He calibrated the bore at the Dawning Spire. His left arm is Light-glass, Stage Three and spreading; anyone who knows glass can read his past off his skin.' },
    sable: { title: 'Sable', body: 'A scribe of the Silent Veil, which should not exist; the Veil was folded into the Catalogue years ago. She keeps a copy-book of names the Office has not entered yet. The proctors want it back.' },
    catalogue: { title: 'The Catalogue', body: 'Formerly the Silent Veil. Registrar-General Quist runs the harvest-houses where people are Unnamed: a hand-press tuned to 741, eight seconds of contact. What remains is a Hollow, repeating the last thing it did.' },
    flume: { title: 'The Chlorophyll Flume', body: 'The green river. It carries Growth-water down from the Anchor\'s country to the orchards. It has been running sweeter and faster since 417, which is not good news. What it carries, it also carries voices in.' },
    wethers: { title: 'The Grey Wethers', body: 'A flock of grey stones in the grass, each with a note of its own. Knock them in the drovers\' call and the whole flock answers. In a high wind, it sounds by itself.' },
    grove: { title: 'Whisper-Grove', body: 'The drowned marble capital of the Spectral Woods. Lilac stone, shallow water, statues that are not quite drowned. The Dawning Spire still holds its note above the Sunken Court.' },
    kestrel: { title: 'The Drift-Kestrel', body: 'A skyship at the mooring mast. Captain Vane, late of the Wave-Cutter, Rust Coast. Twelve crates in his hold for the quarry garrison, and at the dead hour the crates say names.' },
    orla: { title: 'Orla Hale', body: 'Rooted into her chair on the lane behind the tannery. Her son Davin sang a harvest song at the Boar and something with nobody inside it sang it back.' },
    davin: { title: 'The Fourth Line', body: 'Davin Hale sang his mother\'s harvest song at the Boar on a Driftday. The hounds sang it back, all the lines, even the fourth. That was the last anyone saw of him.' },
    tobiah: { title: 'Tobiah Marsh', body: 'A junior engineer on the Oakhaven night shift, and the only man who kept an honest copy of Kaelen\'s method. He wrote the margin in Kaelen\'s own hand: on failure of the hold, slippage is to be absorbed by the source. He keeps the pumps running, and later the Kestrel\'s number-three lift-tank.' },
    ada: { title: 'Ada Pellow', body: 'A widow of Cooper\'s Row. Her husband Joram went into the ground in 418 with a stone on his tongue, and the First Reed she kept split in the frost. She wanted his note cut true more than she wanted it to sound. She sits under a reed that hangs level, and the lane has stopped crossing her street.' },
    bees: { title: 'Telling the Bees', body: 'In the Reach you tell the bees every birth and death, or they go. Bettany\'s three skeps had gone quiet since the Hedge went up: one behind her house wanted a birth, one in the Governor\'s orchard the dead, one by the Chapel the stranger. A murmur close to the straw, not a shout.' },
    tomas: { title: 'Reeds-Miner Tomas', body: 'A timber-cutter on the Long Common, one load short of the Synod\'s quota. The iron-bough he fells is chalked at the edge of the hound-beds and rings like a bell. He will call the felling off rather than lose a man to a stroke, and he counts his pay out of a sock that hums.' },
    deepwoods: { title: 'The Deep Woods', body: 'The spectral willow country north of Whisper-Grove. The trees are a hundred feet of silver, the ground keeps no road, and the Kestrel came down in it with her number-three tank holed. The Office cutter went down a mile east. South-west are weaverling nests; north, the Mausoleum of Chords.' },
    mausoleum: { title: 'The Mausoleum of Chords', body: 'The Cantors\' tombs in the Deep Woods, four scribes rung from the highest note to the lowest. The bells open the bronze choir door. Inside, the Wearer waits where Lyra\'s father\'s office was last sung, and the coda is the only bar it cannot answer.' },
  };

  // Main entries open with the chronicle; side entries open where they are met.
  const CODEX_ORDER = [
    'oakhaven', 'hedge', 'narrow', 'hush', 'flume', 'wethers', 'cacophony',
    'glass', 'rite', 'lyra', 'kaelen', 'tobiah', 'orla', 'davin', 'ada', 'tomas', 'bees',
    'root', 'kestrel', 'sable', 'grove', 'catalogue', 'deepwoods', 'mausoleum',
  ];

  // Entry id -> earliest mq stage at which the chronicle has earned it.
  const CODEX_BEATS = {
    oakhaven: 0, hedge: 1, narrow: 1, rite: 1, lyra: 1,
    flume: 2, cacophony: 2,
    glass: 3, kaelen: 3, tobiah: 3,
    root: 5, kestrel: 8,
    sable: 9, grove: 9, catalogue: 12,
    deepwoods: 13, mausoleum: 16,
  };

  // One orientation card per part, using only facts the chronicle has already told.
  const JOURNAL_RECAPS = {
    part1: {
      title: 'Part One — The Rite',
      text: 'Oakhaven stands under the Hedge, and the Church\'s Rite of Pure Unison falls on Hearthday. Lyra Ashgrove has sent for me. Whatever the Cantor wants, the town is already holding its breath.',
    },
    part2: {
      title: 'Part Two — The Greening',
      text: 'Kaelen\'s coil turned the bit, and the Root drank. Oakhaven is going under, and the Kestrel is waiting at the mooring mast. I have to get the town aboard before the oaks close over it.',
    },
    part3: {
      title: 'Part Three — The Forgetting',
      text: 'The Rite is broken and Oakhaven is under; the Kestrel is carrying the town. She has put down over Whisper-Grove. Sable is in the Sunken Court, and the Office\'s Malting is beyond the Cloister.',
    },
    part4: {
      title: 'Part Four — Coda',
      text: 'The Kestrel came down in the Deep Woods with her number-three tank holed. Sable\'s ledger is carrying the names home, and the Phantom Weaver\'s shroud is cut. Tobiah can patch the tank with lift-silk and a relief valve; the Mausoleum of Chords is north of the camp.',
    },
  };

  // ---------------------------------------------------------------- endings
  const ENDINGS = {
    bookone: {
      kicker: 'Chronicle I · Book One',
      title: 'The Herald on the South Road',
      paras: [
        'The Wearer bursts inside the ring of lamps, and everything it ever ate comes out at once, ending with Tobin Ashgrove, getting louder. Then the echoes go out over the Deep Woods, one by one, and the Mausoleum of Chords is only a building again.',
        'Lyra comes back to the fire with her father\'s office still in her mouth. She does not sing it. She sits down beside Kaelen and takes the glass hand, not the easy one, and the camp is quiet in the way a room is quiet after a bell.',
        'In the morning somebody comes up the south road on foot, alone, in white and gold: a Synod herald with a writ of grace and a ledger of names. Vane puts the kettle on. Kaelen goes to meet him. Lyra stays by the fire and waits to hear what the Reach has decided she is.',
        'Book One ends there, with the herald\'s shadow long on the moss and the Kestrel\'s number-three tank holding, and the Deep Woods listening for the next note.',
      ],
    },
    save: {
      kicker: 'Chronicle I · The Fifth',
      title: 'The Bore Is Broken',
      paras: [
        'The bit snaps at the root of the world, and the note it was holding lets go all at once. Green light goes up the shaft like a flock startled out of grass. In Oakhaven, every window rattles and every dog barks once and then thinks better of it.',
        'Lyra comes home hoarse. She cannot hold the tending note for six weeks, and when it comes back it is lower than it was, and she says that is fitting: the Reach has a new register now, one the Consortium did not write down.',
        'Kaelen walks through the North Gate in daylight for the first time in eleven years. Harrow does not bar it after him. The Hedge says his name that night, very softly, and he does not answer.',
        'The Consortium does not re-cut the bore. The Church does not hold the Rite. Oakhaven eats its seed corn, and then its neighbours\' seed corn, and then— in the spring— something new. Springs do that.',
      ],
    },
    rite: {
      kicker: 'Chronicle I · The Long Hold',
      title: 'The Rite Is Kept',
      paras: [
        'Four hours is a long time to listen to a town hold its breath. At the end of it the Root is quiet, and the light in the Reach is steady, and the Consortium\'s engines go on turning.',
        'Lyra comes off the wire with a hand at her throat. She does not sing at the burial that week. She stands at the back with the collar still in her pocket, and when the cantor from Greenroot offers to take the note, she lets her.',
        'Oakhaven eats through the winter. The Rite is written down as a success. In the accounts, Stage Nine has no margin, and the margin was the only honest sentence in the book.',
        'You did what an adult would do. You keep telling yourself that. On quiet evenings, the telling is louder than the wind.',
      ],
    },
    consortium: {
      kicker: 'Chronicle I · The Yield',
      title: 'The Engine Is Kept',
      paras: [
        'The writ is sealed in red wax. The Consortium re-cuts the bore in the spring, and the lights of the Reach burn brighter than they have in a decade, and the Factor sends you a case of Rust Coast rum with a note that says <i>arithmetic</i>.',
        'Kaelen does not come through the gate. He sends his tools up to the Conservatory in a crate and stays in the hut, and when the glass reaches his heart they say he hums. They say it is almost in tune.',
        'Lyra keeps her voice. She uses it for the burials. She does not use it for the Rite again, and when the Consortium asks, the Governor says the Cantor is resting, and the Governor is not lying.',
        'Oakhaven is fed. The Reach is lit. Somewhere under the quarry the Root learns the shape of the collar, and holds the note it is given, and does not ask its question again.',
      ],
    },
  };

  // ---------------------------------------------------------------- misc
  const AMBIENT = {
    oakhaven: [
      'A bell rings somewhere, once, and is cut off.',
      'Two children run past with a hoop and a stick, laughing until they remember to be quiet.',
      'The smell of the tannery crosses the square, then the smell of bread.',
      'A proctor stands very still at the corner, writing in a book.',
      'Somewhere a woman hums the root note, under her breath, too low to punish.',
    ],
    reach: [
      'The Flume runs overhead in its grown channel, a green line against the dusk.',
      'A hawk turns over the common, and the grass bends away from the wind.',
      'Something moves in the hound-bed hollow and then stops moving.',
      'The stones stand in the grass like sheep lying down.',
    ],
    grove: [
      'The water takes the light and gives it back a different colour.',
      'A statue turns its head a fraction, or the light does.',
      'Petals come down from nowhere and settle on the Sunken Court.',
      'The Spire hums a note you feel in your teeth.',
    ],
    deepgrove: [
      'The oaks lean in, listening.',
      'A ring of pale mushrooms has come up around the Stool in the last hour.',
      'Something under the roots is sending in no key the Octave uses.',
    ],
    rootvault: [
      'The pumps count under the floor, slow as a sleeper breathing.',
      'Green light moves along a seam in the Root and does not come back.',
      'Somewhere above, the cage knocks once against the shaft.',
    ],
    deepwoods: [
      'Silver willow fronds touch the moss, and the moss lights where they touch.',
      'The Kestrel ticks as she cools, a mile from anywhere she meant to be.',
      'Far north, the Mausoleum of Chords rings once and thinks better of it.',
    ],
    mausoleum: [
      'Four tombs wait under the lamps, each with its own note.',
      'The bronze choir door holds a hum you feel in your teeth.',
      'A lamp gutters, and the ring of light moves a hand’s width closer.',
    ],
  };

  // Camp life: short, stage-aware chatter while the party is encamped in
  // Whisper-Grove (Part Three) or the Deep Woods (Part Four).
  const CAMP_LINES = {
    part3: {
      site: { zone: 'grove', x: 2920, y: 2080, r: 300 },
      early: [
        { who: 'Lyra', text: "The Kestrel is down safe. The water is listening back; I can hear it under the marble." },
        { who: 'Kaelen', text: "The ramp held. Do not ask the hull to do it twice." },
        { who: 'Vane', text: "Winch is set. If the marble starts singing, come back to the ship." },
        { who: 'Tobiah', text: "The lift-tank is holding. Keep the landing clear." },
        { who: 'Mags', text: "Kettle's on. Nobody goes into the dead city without a cup." },
      ],
      mid: [
        { who: 'Lyra', text: "The Cloister has gone quiet. I do not trust a quiet room." },
        { who: 'Kaelen', text: "A press tuned to seven forty-one. Keep it away from the hull." },
        { who: 'Vane', text: "The landing is holding. The Kestrel is not leaving without us." },
        { who: 'Tobiah', text: "The hull ticks when it cools. That is all it is. I think." },
        { who: 'Mags', text: "Your coat is wet through. Sit by the fire before the catacombs." },
      ],
      late: [
        { who: 'Lyra', text: "The names are going home. I can hear them leaving." },
        { who: 'Kaelen', text: "The Deep Woods are north. The tank is ready for one more hop." },
        { who: 'Vane', text: "South landing is open. Get aboard before the Office finds its feet." },
        { who: 'Tobiah', text: "Valve is packed. Try not to drop it in the willows." },
        { who: 'Mags', text: "Take the tea. You will need something warm where you are going." },
      ],
    },
    part4: {
      site: { zone: 'deepwoods', x: 1180, y: 1800, r: 300 },
      early: [
        { who: 'Lyra', text: "The Mausoleum is north. It is ringing for me." },
        { who: 'Kaelen', text: "Three bolts and a valve. Then we can leave this clearing." },
        { who: 'Vane', text: "Camp is set. Nests south-west, cutter east. Come back before dark." },
        { who: 'Tobiah', text: "Silk first, valve second. Bring both and I will make her lift." },
        { who: 'Mags', text: "Arm's not broken. Kettle's not cold. Sit down anyway." },
      ],
      mid: [
        { who: 'Lyra', text: "The choir door is opening. I can feel the four notes in my teeth." },
        { who: 'Kaelen', text: "The tank will hold. The rest of us will have to." },
        { who: 'Vane', text: "She will lift for forty miles. Enough to reach the Mausoleum." },
        { who: 'Tobiah', text: "The patch is holding. Do not make me say it twice." },
        { who: 'Mags', text: "Blankets are counted. Nobody sleeps outside tonight." },
      ],
      late: [
        { who: 'Lyra', text: "The ring of lamps is waiting. I am not afraid of my father's voice." },
        { who: 'Kaelen', text: "One strike. When it is inside the lamps. Not before." },
        { who: 'Vane', text: "The Kestrel is ready. Come back and we will leave this wood." },
        { who: 'Tobiah', text: "Tank is holding. Valve is holding. I am holding." },
        { who: 'Mags', text: "Come back to the fire. I will keep the kettle on." },
      ],
    },
  };

  const CONTROLS = [
    ['Move', 'W A S D'], ['Look / aim', 'Mouse'], ['Strike', 'Left mouse'], ['Heavy', 'Hold left mouse'],
    ['Guard / parry', 'Right mouse'], ['Dodge roll', 'Space'], ['Songs', 'Q'], ['Interact', 'E'],
    ['Lock on', 'Tab'], ['Tonic', '1'], ['Honey', '2'], ['Companion', 'F / X'], ['Menu', 'Esc'], ['Map', 'M'],
  ];

  return {
    CALLINGS, ITEMS, RECIPES, SKILLS, skillCost, skillReqMet, skillClosedBy, QUESTS, NPCS, CROWD, CROWD_ROUTES, DIALOGUES: D, ENEMIES, SPAWNS, PACKS,
    ZONES, LAMPS, GATES, PICKUPS, BENCH, STONES, CRATES, SKEPS, BOUGH, SCREE, WAGON, FLEECE, BOSS_GATE,
    AEGIS, PRESS, WEAVER, TOMBS, SILK, VALVE, LIFTTANK, WEARER, SIGNS, CODEX, ENDINGS,
    CODEX_ORDER, CODEX_BEATS, JOURNAL_RECAPS,
    AMBIENT, CAMP_LINES, CONTROLS,
  };
})();
