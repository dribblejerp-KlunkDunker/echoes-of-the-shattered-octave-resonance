# Resonance — Book One Definitive

**Night Two release notes — 29 November 2026, updated 2 December for M3.7**

Book One Definitive is the Night Two content pass on the existing Book One build. The book is playable from a fresh chronicle to its ending, and the M2 content queue is complete. This is not yet a public 1.0 release candidate: the 100% render-scale performance gate and a human balance/audio review remain open.

## What changed

- **Eight authored zones.** The Root-vault, Deep Woods, and Mausoleum gained their own palettes, props, light, weather, and transitions, joining Oakhaven, the Reach, Depot Three, Whisper-Grove, and the Deep Grove. No external art was added.
- **Full side-quest mechanics.** *The Ringing Wood* supports wool, live gust, and thrown-stone covers, plus the hound interruption and Tomas's call-off. Ada's late Kaelen reed path is available through Part Four. *Telling the Bees* now has a real noise threshold and its own refusal.
- **Camp life.** Thirty short lines cover five speakers across early, mid, and late phases in the Part Three and Part Four camps.
- **Codex and journal.** All 24 codex entries follow story order, with 17 main beats tied to chronicle stages. Each of the four parts has a journal recap. Codex progress is saved separately and migrates from older saves.
- **Audio layers.** Every zone has a synthesized ambient bed, the generative score continues underneath, battles add a low pulse layer, and bosses have a three-note sting. No audio files, samples, or dependencies were added.
- **Guest battle control.** A co-op guest joins the host's battle as a real party member and can attack, guard, use a calling ability, or sing on their turn. The host remains authoritative.
- **Calling contracts.** Quick Hands, The Ledger, the glass-fire burn, Load-Bearing, field Iron Guard's heavy-blow block, weapon speed, and the field/command guard split are implemented. The harness is at 76 checks, including a six-calling three-hound simulation and a post-boss/mid-story reload, every fork alternative on its field or battle surface, battle-side parity for Sustaining Hum, Scavenger and Trailwise, the M3.7 difficulty matrix, a no-reload retry at all four bosses, corrupt-save sanitization, cancellable travel and transient-state resets. No damage number was tuned.
- **Calling identity, story half.** Each calling now has one authored solution in the main story: the Glass-Hand cuts the casing steam feed (the golem steam phase loses its shield), the Quarry-Hand braces the lock (one golem loses its first turn), the Cantor sings the pump-men up the shaft, the Corsair rigs the cage for a second trip (both save all twelve), the Catalogue Clerk reads the office score (20-point party shield at the Wearer), and the Penitent sets the lamps in glass-fire (3 rounds of 6 burn). Four named field packs add tactics: *The Bell and the Book* marks a name for +25% damage taken, *The Long Stair* swings a bell twice behind a shieldmate and asks for a guard on the first swing, *The Hush Choir* drains voice, and *The Greenroot Pincer* splits into two wings 291 px apart. Story cards with a live choice or continuation now refuse Leave/Escape, and casing solutions grant their XP once.
- **Difficulty and every-boss retry.** Story, Standard and Hard are selectable in Options and stored with the chronicle and Chronicle Code. Story uses ordinary enemy HP/damage ×0.8/×0.75 and boss HP/damage ×0.85/×0.8; Standard ×1; Hard uses enemy ×1.25/×1.2 and boss ×1.2/×1.25. The numbers apply to ordinary spawns, all four authored boss pools and field/command damage, and a setting changed after a room is on screen carries into the next contact. A boss defeat now stores the same encounter and offers a retry on both the battle result and death screen; the player and companion are restored and the identical fight restarts without a reload. Unbroken cannot replace a boss party wipe with a field revive, and resting clears the stored retry. The harness drives each of the four bosses through defeat, death and retry, checks field damage and Chronicle Code persistence, and verifies the casing brace and Wearer coda/lamp openings survive the retry.
- **M3.5 audit repairs.** The printed field controls now match the game: left click and hold-heavy, right-click guard/parry, Tab lock-on and the Q song wheel. The wheel shows all four songs, marks the unlearned ones and disables cooldowns, and updates voice; the touch bar has Strike, Guard, Roll, Songs, Use, Lock and Pack. A field cast no longer throws on a missing `closeSongs()`. Chronicle Code imports reject or neutralize non-finite numbers, unknown item/equip/skill ids, prototype keys, absurd coordinates and stale companions; Breath and Lamp are restored correctly. Starting or loading a chronicle cancels in-flight travel, pending story callbacks and the intro card, and clears hound, lock, gust, stone and battle-intro state; zone changes drop the old lock, companion wait and combat state roundtrip, and the portrait phone wheel clears the touch bar down to 320×480. The bench, notice and sap-list interactions now have UI owners: bench opens Crafting, the notice opens the Codex, and Rooke's list opens a real Burn/Give/Leave choice. The world boss bar renders and hides, boss defeat or wake clears the overlay and retry lock, and the UI facade is covered by the harness. Deep Breath now speeds voice recovery. Lantern-Keeper lights the carried lamp and reveals four caches that are invisible without it. The optimization pass reuses draw wrappers, the view object, the shaft gradient and smoke sprite, and skips unchanged battle-panel rebuilds.
- **Song-path completion.** Resonant Chord echoes each song at half strength, Voice of the Narrow reduces field detection/noise and diverts command targeting, Cantor's Grace shields both surfaces, and Unison mends or wards the companion. Four new harness checks cover the four nodes in field and command battle.
- **Level 60 and branching paths.** The cap is now 60, one point per level plus the one-time sap point. The three disciplines hold 39 nodes; tiers 4, 6, 8 and 9 fork, and choosing one side closes its sibling. Tiers 1–3 cost 1, 4–6 cost 2, 7–8 cost 4, and tier 9 costs 5. A full route through all three paths costs 66 points; the complete tree costs 105. Level 60 has 60 points and level 61 has 61, so neither can unlock everything. The skill menu groups each fork under a “Choose one” rail and labels closed siblings.
- **Calling identity.** Each calling now prints a role, a strength, a weakness and a party aura. The Glass-Hand is a Vanguard whose companion takes 12% less damage; the Cantor is Support with 15% stronger party heals; the Corsair is a Skirmisher granting the party +8 speed; the Catalogue Clerk is a Controller granting +8% party critical chance; the Flambeau Penitent is a Warden reducing party damage from Hush attacks by 10%; the Quarry-Hand is a Bulwark reducing party damage by 8%.

## Compatibility and scope

- No new zones, callings, endings, named characters, or external assets.
- Saves remain v2; v1 saves migrate without losing quests, flags, inventory, position, or codex progress where the old data still exists.
- Co-op remains host-authoritative. Items and flee stay with the host; the public PeerJS path was not re-tested in this pass.
- The M3.2, M3.3 Song-path and M3.4 progression passes are committed on the feature branch and merged into local main. No push or deployment was performed.

## Verification

| Check | Command | Result |
|---|---|---|
| Content graph | `node tools/resonance/validate.mjs` | Pass — 8 zones, 20 dialogue trees, 189 nodes, 18 NPCs, 8 quests, 7 enemies, 4 packs, 4 endings, 24 codex entries |
| Syntax | `node --check js/resonance/*.js` | Pass — all nine runtime scripts |
| Regression harness | `node tools/resonance/regress.mjs` | Pass — 76/76 (includes the four boss HP pools, deterministic battle moves, the six-calling hound simulation, the four Song-path contracts, all 12 fork effects on their field or battle surfaces, battle-side Hum/Scavenger/Trailwise parity, level-60 limits, 12 fork locks, all six party auras, six calling story solutions, four tactical packs, story-scene close guards, one-shot casing XP, post-boss and mid-story reload resumption, the exact Story/Standard/Hard hound and four-boss matrix, a death-to-retry loop at every boss, corrupt-save sanitization, cancellable travel and transient resets) |
| Browser audit | local full browser | Field wheel/cast, light/heavy, guard, touch guard/attack and Tab lock passed; idle battle DOM mutations 52 → 1 over 3 s; per-frame gradients 123 → 109; Oakhaven software-canvas FPS ~41 before and after |
| Whitespace | `git diff --check` | Pass |
| Local page | `python3 -m http.server 3000` | HTTP 200 |
| Route and saves | regression harness | Book One reaches stage 17/ending; v1 split-zone and codex migration pass; v2 roundtrip passes |

The M2.5 browser check also confirmed a running AudioContext, distinct bed names in all eight zones, and battle-layer start/stop through a real battle. That was a state check, not a listening test.

## Known limitations

- At 100% render scale the cloud software canvas measured Oakhaven 40.7 FPS, Whisper-Grove 42.1 FPS, and a boss battle 48.4 FPS. 0.7× held 60 FPS. Adaptive resolution remains opt-in.
- The route and boss proofs are API-driven and use accelerated battles; they prove reachability and phase logic, not a normal-difficulty no-consumable win.
- Guest song and ability commands are implemented but were not exercised end-to-end in the two-tab smoke; guest attack and guard were.
- The synthesized audio balance and timbre have not had a human audition.
- A physical phone and screen-reader validation were not possible in this environment.
- The preview host still returns `403` for `manifest.webmanifest`; play is unaffected.

## Next

M3's difficulty option and every-boss retry path are in. The next packet is M3's exit gate: a damage-tuning and human balance pass over the tested matrix, without changing the calling, difficulty or retry contracts.
