# Echoes of the Shattered Octave — Resonance

A standalone HD-2D chronicle in the Resonant Reach. Painted in code, played in the browser. This repository contains the Resonance app and its complete lore archive; it does **not** need the classic game, its files, its saves or its links.

Resonance is a turn-based RPG of the Reach: six callings, songs that change the room, a town inside a hedge that eats its own noise, quests, crafting, co-op and a final choice with three endings. The classic 2.5D game is a separate project.

**Status (3 December 2026; public PeerJS co-op retest 4 December 2026):** Book One is playable from a fresh chronicle to its ending. The Night One release-candidate pass added a content-graph validator, save v2 with v1 migration, route guardrails, distinct boss phases, measured frame-time checks, text-size/reduced-motion options, and a phone pass at 360×640. Night Two is complete: all eight zones have authored palettes, weather, and synthesized ambient beds; the three canon side quests have their full mechanics; camp dialogue, story-order codex entries, four journal recaps, and battle/boss music layers are in. M3's baseline audit and contract repairs are recorded too: abilities target and pay voice, the Corsair has a real pistol, boss phases and stagger work, and each calling now has a runtime passive. M3.4 raises the level cap to 60 and replaces the linear paths with a deliberately incomplete tree: 39 nodes across three disciplines, four forks per path, and tier prices from 1 to 5. A full route costs 66 points and the complete tree costs 105, so level 60 (61 with the sap choice) cannot unlock everything. Each calling also has a distinct role, printed strength and weakness, and a party aura. The harness runs 89 checks including a six-calling hound simulation and a post-boss/mid-story reload, the full Story/Standard/Hard enemy and boss matrix, and a no-reload retry at all four bosses, every fork alternative on its field or battle surface, battle-side parity for Sustaining Hum, Scavenger and Trailwise, level-60 limits, all six party auras, corrupt-save sanitization, cancellable travel and transient-state resets. The four Song-path nodes (Resonant Chord, Voice of the Narrow, Cantor's Grace and Unison) work in both field and command battle. The 3 December M4 pass adds town life: Oakhaven’s crowd keeps morning/afternoon/evening/night routes and three short repeatable lines each; three new tasks (the North Lamp, the Quota Ledger and the Hound at the Flume) join the four earlier Resonance quests in a journal that groups the Chronicle first; and the Greening now closes the Oakhaven tasks as lost rather than marking them complete. The harness is 89/89. See [`RELEASE-NOTES.md`](RELEASE-NOTES.md) for the summary, [`RESONANCE-ROADMAP.md`](RESONANCE-ROADMAP.md) for the plan, and [`NIGHT-REPORT.md`](NIGHT-REPORT.md) for checks and open limitations.

The 1 December M3.6 pass gives each calling a real solution in three main-story scenes: the Glass-Hand cuts the casing steam feed, the Quarry-Hand braces the lock, the Cantor sings the pump-men up the shaft, the Corsair rigs the cage winch, the Catalogue Clerk reads the office score, and the Penitent sets the lamps in glass-fire. Four named field packs add tactics rather than numbers: *The Bell and the Book* marks a name for +25% damage taken, *The Long Stair* swings a bell twice, *The Hush Choir* drains voice, and *The Greenroot Pincer* splits into two hound wings 291 px apart so the approach chooses the fight.

The 2 December M3.7 pass completes M3's options. Story, Standard and Hard are selectable in Options and saved with the chronicle and its Chronicle Code. Story scales ordinary enemy HP and damage to ×0.8/×0.75 and boss HP and damage to ×0.85/×0.8; Standard is ×1; Hard scales ordinary enemies to ×1.25/×1.2 and bosses to ×1.2/×1.25. The setting is carried into the current room when contact begins. Every boss defeat now offers a retry on the battle result and on the death screen; the same world encounter is reset and the party restored without a page reload. The regression harness checks the exact numbers at all four bosses and drives each defeat-to-retry loop through the death transition.

The 30 November M3.5 audit closed the gap between the printed controls and the running game: left click and hold-heavy, right-click guard/parry, Tab lock-on and the Q field song wheel now work, the touch bar strikes, rolls, guards, sings, uses, locks and opens the pack, and casting a field song no longer throws on a missing `closeSongs()`. Chronicle Code imports are sanitized (finite numbers, known item/equip/skill ids, bounded coordinates, no prototype keys), Breath and Lamp survive a roundtrip, a new game cancels in-flight travel, pending story callbacks and the intro card, clears hound/lock/battle-intro state, and zone changes drop old locks; companion HP, voice, shield and cooldowns roundtrip. The bench and notice open their menus, the sap list has a real decision modal, the world boss bar has an owner, and boss defeat or wake clears the overlay so a retry is possible. Deep Breath now speeds voice recovery, and Lantern-Keeper lights the carried lamp and reveals four hidden caches. The optimization pass reuses draw wrappers, the view object and the shaft gradient, and skips redundant battle-panel rebuilds.

## Play

The app is plain HTML, CSS and JavaScript with no build step. Serve the repository root over HTTP (opening `index.html` from the filesystem is not enough for every browser):

```bash
cd echoes-of-the-shattered-octave-resonance
python3 -m http.server 8080
```
Then open <http://localhost:8080>. Any static host will do the same. A modern browser with Canvas2D/WebGL is recommended.

## Checks

No build step is required. From the repository root:

```bash
node tools/resonance/validate.mjs   # content graph and anchor references
node tools/resonance/regress.mjs    # routes, saves, boss HP, battle moves, forks and the six-calling hound simulation
```

The regression harness runs the real game logic in a Node VM; it needs no browser or npm install.

The public-broker co-op gate is a separate Playwright run against an app origin (public HTTPS or a local preview); the broker stays public:

```bash
PREVIEW_URL=http://127.0.0.1:3000 npm run test:public
```

It drives two mobile-sized contexts through guard, attack, ability, song and a forced reconnect. The committed script was run against the local origin with the real public broker (ephemeral room `XR6G4X`) and exits 1 only on the three host-log checks for attack, ability and song; guard, reconnect, voice spend and all three effects pass, and attack damage varied 14–17. `test:public` is opt-in and is not part of `npm test`; room codes are ephemeral, so each run creates a new one.

## Controls

| Action | Key |
|---|---|
| Move | W A S D |
| Look / aim | Mouse |
| Strike / heavy | Left mouse / hold left |
| Guard / parry | Right mouse |
| Songs | Q |
| Lock on | Tab |
| Dodge roll | Space |
| Interact | E |
| Begin battle | Walk into a Cacophony |
| Battle commands | Mouse, or 1–6 |
| Touch | Left stick · Strike (hold heavy) · Guard (hold) · Roll · Songs · Use · Lock · Pack |
| Tonic | 1 |
| Honey | 2 |
| Companion | F / X |
| Menu | Esc |
| Map | M |
| Journal | J |
| Pack | I |
| Skills | K |
| Craft | R |
| Codex | L |
| Co-op | P |
| Options | O |

## What is inside

- The full standalone app: `index.html`, `css/resonance.css`, `css/resonance-battle.css`, `js/resonance/`, `js/net19.js` and the vendored PeerJS co-op transport.
- The painted portraits and bundled OFL typefaces.
- The complete lore archive: four books, the world bibles, 67 in-world library books, 157 game-layer records, every character and NPC record, every line of recorded dialogue, every enemy, all locations, quests, the Gazette and the three endings.
- Machine-readable JSON for the same records under `lore/data/`.

Start at [`lore/README.md`](lore/README.md) for the archive index. The main reading pages are [`lore/compendium/characters.md`](lore/compendium/characters.md), [`lore/dialogue/voice-lines.md`](lore/dialogue/voice-lines.md), [`lore/compendium/enemies.md`](lore/compendium/enemies.md), [`lore/compendium/world.md`](lore/compendium/world.md) and [`lore/compendium/quests.md`](lore/compendium/quests.md).

## Saves and co-op

Saves live in the browser’s local storage for this origin. Clearing site data removes them. Saves are v2; v1 saves load without losing quests, flags, inventory or position, and out-of-range quest stages are clamped. A co-op guest writes a separate guest chronicle, so joining with a fresh guest does not overwrite the host’s save. **Play Together** uses a six-letter room code over the bundled PeerJS transport; two tabs on one device can use the BroadcastChannel path, and both players need the page open for the public PeerJS path. Reconnect after a dropped link is supported by the transport. Shared battles are host-authoritative: the guest joins the host’s battle as a party member and calls their own attack, guard, calling ability, or song on their turn. The guest’s pack stays with their own chronicle, so items and the retreat call remain the host’s. Attack and guard were smoke-tested over the same-device BroadcastChannel path. The public PeerJS path was re-tested between independent mobile-sized browser contexts on 4 December 2026 using the direct `RES.NET.host()`/`join()` API, with no broker/ICE override: guard and forced reconnect passed; the guest was view-only with the banner hidden. An earlier run measured a guest attack (`f0` 300→284) and song (party 117/60→120/69, guest voice 80→69) but their host log lines were missing, and the ability command/log passed in that run without its heal being measured. The committed public test was then run against the local origin with the real public broker (ephemeral room `XR6G4X`): guard and forced reconnect passed; attack damage varied 14–17 (`f0` 500→486 in the first run, 500→484 in a repeat, and 500→483 in an earlier cloud sequence), Tending Chorus healed the party 460→488 (guest voice 80→66), and Tending Note healed it 460→492 (voice 66→55). All three effects resolved, but **the host log did not contain the attack, ability, or song line**; because the ability line had passed earlier, the ability log is now also a failure. The likely cause is the post-push log trim at `js/resonance/game2d.js:2671`. The new `test/coop-public.test.js` was run and exits 1 only on those three host-log checks. `test/coop.test.js` now expects the view-only battle and no banner, but it was not run: it requires a headed browser, and local Chromium needs user-space libraries. The M5 physical two-device gate remains outstanding. Full record: NIGHT-REPORT “Public PeerJS follow-up — 4 December 2026”.

## Credits and status

See [`CREDITS.md`](CREDITS.md). The project’s code and art provenance are recorded there honestly, including the parts that are unverified. The story archive marks draft and proposal documents rather than silently treating them as canon.

### Known issues

- The preview host returns `403` for `manifest.webmanifest` even though the file exists; this does not block play.
- Adaptive resolution is opt-in and off by default. At 100% render scale the cloud software canvas measured below 60 FPS in Oakhaven and Whisper-Grove; 0.7× held 60 FPS in the Night One sample. The M3.5 software-canvas sample held about 41 FPS in Oakhaven before and after the render/UI pass; that pass reduced per-frame gradient objects (123 → 109) and idle battle DOM mutations (52 → 1 over 3 s), but it did not raise the software canvas's frame cap.
- Co-op host/guest presence, guest pack isolation, reconnect, and guest battle commands were checked on the same device over BroadcastChannel. The guest can attack, guard, use their calling ability, and sing; items and flee stay host-side. The public PeerJS check is recorded in the co-op paragraph above and the NIGHT-REPORT canonical section. **New failure:** attack, ability and song effects reach the host, but their host log lines are missing, likely because of the post-push log trim at `js/resonance/game2d.js:2671`; the ability log had passed earlier. The committed `test/coop-public.test.js` was run against the local origin with the real public broker (ephemeral room `XR6G4X`): guard and reconnect pass; attack damage varied 14–17 (500→486 in the first run and 500→484 in a repeat), ability 460→488/voice 80→66 and song 460→492/voice 66→55 pass; it exits 1 only on those three host-log checks. `test/coop.test.js` was updated to the view-only contract but not run because it needs a headed browser; local Chromium also needs user-space libraries. The physical two-device/two-phone gate remains outstanding.
- The Night One route proof used the browser game API to drive interactions and accelerated boss battles; it was not a human balance playthrough.
- The M2.5 ambient and battle layers were verified by AudioContext and state checks, not a human listening pass; their balance and timbre remain unaudited.
- M3's difficulty option and every-boss retry path are in; no damage tuning has been done, and the difficulty matrix is a contract check rather than a full balance or win-rate pass.

This is a preservation and continuation build: the app is playable, and the world is here to build on.
