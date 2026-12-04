# Resonance — Night One and Night Two report

**Session:** 29 November – 4 December 2026, overnight build and later passes
**Worktree:** `fresh-clone-final`
**Scope:** Night One packets 0–9; Night Two M2.1–M2.5 and close-out; M3 baseline combat audit, M3.1 contract repair, M3.2 owed-contract completion and the later M3.3–M3.7 passes. The overnight build made no commit, push, merge, deploy, reset, clean, checkout, or pull request; the M3 close-out was committed on the feature branch and merged into local main afterwards, with no push or deployment.

## Result

- Night One packets completed: **0, 1, 2, 3, 4, 5, 6 (measurement only), 7, 8 (transport/pack/reconnect), 9**.
- Night Two packets completed: **M2.1, M2.2, M2.3, M2.4, M2.5, close-out**.
- M3 baseline audit, M3.1 contract repair, M3.2 owed-contract completion and the M3.3–M3.7 passes are recorded; no damage numbers were tuned. The audit and repair record are in [`M3-COMBAT-AUDIT.md`](M3-COMBAT-AUDIT.md).
- Packet 8’s guest-side battle control was the open co-op gap. The follow-up section below implements it and records a passing two-tab host/guest smoke test.
- **Public PeerJS co-op retest, 4 December 2026:** host/join, guard in a view-only shared battle, and reconnect passed in the first pair of independent browser contexts. An extended public run then exercised guard, attack, Tending Chorus and Tending Note: attack took `f0` 500→483, Tending Chorus healed the party 460→488, and Tending Note healed 460→492; the guest was view-only and guard/reconnect passed. The committed test was then run against the local origin and the same public broker (ephemeral room `XR6G4X`): attack damage varied 14–17 (500→486 in the first run, 500→484 in a repeat, and 500→483 in the earlier cloud run), Tending Chorus 460→488, Tending Note 460→492, with guard/reconnect passing and the voice spent; it exits 1 only on the three missing host-log checks. **New failure:** the host log lines for attack, ability and song were all missing in that run (the ability line had passed in the earlier run), consistent with the post-push log trim. See the canonical “Public PeerJS follow-up” section below. The physical two-device/two-phone gate remains untested.
- Packet 6 found the 100% render-scale cost but **did not produce a new optimization**; the existing opt-in adaptive path was measured instead.
- Release candidate ready: **no**. Book One is finishable and the code/content checks pass, and co-op guest battle control plus the public PeerJS guard/reconnect paths and the attack/ability/song effects are verified between browser contexts; the ability, attack and song host log lines now all fail (the ability line had passed earlier), and 100% render scale remains below 60 FPS on the cloud software canvas.
- The overnight work was preserved uncommitted. The M3 close-out is committed on the feature branch and merged into local main; no push or deployment occurred.
- **M4 town-life pass, 3 December:** complete. Oakhaven’s crowd keeps four hourly routes and short repeatable lines; three new side quests join the four earlier Resonance quests in one journal; the Greening now closes the Oakhaven tasks instead of marking them complete. No new zone, dependency, calling or external art. The content validator, syntax checks and harness all pass; the journal UI was not pixel-reviewed in a browser.

## Packet 0 — baseline and safety

### Baseline worktree

`git status --short` before Night One edits:

```text
 M README.md
 M js/resonance/content.js
 M js/resonance/engine2d.js
 M js/resonance/game2d.js
 M js/resonance/main2d.js
 M js/resonance/paint.js
 M js/resonance/sprites.js
 M js/resonance/ui2d.js
 M js/resonance/world2d.js
 M lore/compendium/quests.md
?? RESONANCE-ROADMAP.md
?? screenshots/
```

`git diff --stat` before Night One edits: 10 files changed, 1,205 insertions, 157 deletions.

### Baseline checks

| Check | Command | Result |
|---|---|---|
| Dev server | `curl ... http://127.0.0.1:3000/` | 200 |
| Syntax | `node --check` every `js/resonance/*.js` | pass |
| Whitespace | `git diff --check` | pass |
| Browser boot | title → CONTINUE → gameplay | pass |
| Content load | `content.js` in a Node VM with `window`/`RES` shim | pass |

### Console errors

- Repeated `403` for `manifest.webmanifest` from the preview proxy. The file exists. This is a preview-host issue; recorded, not chased.
- No gameplay exception during baseline boot.

### Baseline screenshots

![Oakhaven baseline](screenshots/night1/oakhaven-baseline.png)

![Battle baseline](screenshots/night1/battle-desktop.png)

The battle screenshot is a synthetic Steam Golem encounter in Oakhaven, captured after the boss-phase work. It is a rendering sample, not a balance claim.

## Packet 1 — content graph validator

Created `tools/resonance/validate.mjs`. It loads `content.js` in a Node VM and checks:

- every dialogue `start(g)` return value and every `to` / `next` edge;
- every `NPCS[*].tree`, zone, and position;
- every quest has stages and every code-used stage index is in range;
- gates, spawns, lamps, world anchors, and enemy/zone ids;
- endings and item ids used by code;
- orphan-free dialogue nodes (text, next, or a choice).

### Validator result

```text
$ node tools/resonance/validate.mjs
Resonance content graph: {"dialogueTrees":20,"dialogueNodes":183,"npcs":18,"quests":8,"zones":5,"enemies":7,"endings":4}
OK — all authored references resolve.
```

### Broken-edge probe

A temporary copy with `to: 'ask'` changed to `to: '__graph_probe_missing__'` produced:

```text
$ RESONANCE_CONTENT=/tmp/resonance-content-probe.js node tools/resonance/validate.mjs
probe_exit=1
  x dialogue lyra.first: choice 2 points to missing node "__graph_probe_missing__"
```

The game file was not used for the probe.

### Bug found and fixed

The validator found four `g.stage('crates', 3)` calls, but `crates` has three stages (`0..2`). The two Vane closing branches now use stage `2` before `finishQuest('crates')`, preventing an out-of-range journal/HUD stage.

## Packet 2 — save versioning and migration

Changes in `js/resonance/game2d.js`:

- `SAVE_VERSION = 2`; `serialize()` writes `v: 2`.
- `restore()` accepts v1 (missing `v`) and v2.
- Quest stages clamp to `0 … stages.length - 1`; unknown quest ids are ignored.
- Unknown flags are preserved only as scalar data; object/array flags are dropped so a broken branch cannot crash on them.
- `pendingStory`, `pendingFinale`, battle/boss state reset on restore.
- `lastLamp` and `unlocked` zone ids are validated.
- Save key stays `octave.resonance.save.v1`, so existing browser saves are found.
- `load()` and `importCode()` return the restore result instead of claiming success on corrupt data.
- Co-op guests write `octave.resonance.guest.v1`, so joining with a fresh guest cannot overwrite the host’s chronicle.

### Migration proof (browser)

A current save was serialized, copied, had `v` removed, had `quests.mq.stage` set to `999`, had an unknown quest and an object flag added, and was restored:

```json
{"v":2,"migrateOk":true,"stage":17,"last":17,"zzz":null,"weird":null,"zone":"oakhaven","mode":"play","pending":[0,0],"battle":false}
```

- old save loaded: pass
- synthetic v1 loaded: pass
- quest stage clamped to the last valid stage (17): pass
- unknown quest dropped; unknown object flag dropped: pass
- invalid saved zone fell back to Oakhaven: pass
- guest join left `octave.resonance.save.v1` as the host (`calling: blade`) and wrote `octave.resonance.guest.v1` as the guest (`calling: archivist`): pass

## Packet 3 — Chronicle route proof

### Route matrix

| # | Objective | First direction | Exact advancing interaction | Zone | Required state |
|---:|---|---|---|---|---|
| 0 | Speak with Lyra | Cooper's Row, green door | Lyra `first → ask` → `I will bring him back` | Oakhaven | new game |
| 1 | Ask Old Harrow | North Gate | Harrow `ask → Open it` | Oakhaven | `need_gate`, `lyra_met` |
| 2 | Find Kaelen | north past the hound-beds | Kaelen `first → ask → I will go` | Reach | `gate_open` |
| 3 | Recover the coil | headframe west of Kaelen's hut | `takeCoil` at the Depot Three bench | Depot Three | `kaelen_met`, `depot_open` |
| 4 | Bring the coil back | Kaelen's hut | Kaelen `coil → plan → I will be there` | Reach | `coil` item |
| 5 | Walk with the column | quarry shaft / Root-vault casing | `tryBoss` → `riteDoor` → cage → needle → hold → golems → `Hold the casing` | Root-vault | `coil_done`, `pass` |
| 6 | Hold the casing | same | `startGolems` starts the battle; stage advances on entry | Root-vault | `mq_stage >= 5` |
| 7 | Spend Aldric's sixty seconds | pumps speaking-tube | Golem victory → `pumps` → names or cage | Root-vault | `golems_down` |
| 8 | Grab the line | Kestrel mooring mast | `pumps → greening` advances; `greening → grabline` → `Hold the line` | Oakhaven mast | `aldric_names` optional |
| 9 | Find the Veil scribe | Whisper-Grove, Sunken Court | `grabline` → `startPart3` → `part3Arrival`; Sable `first → accept` | Whisper-Grove | `part3` |
| 10 | Calm/destroy the Aegis | Cloister, north of the court | Sable accept sets stage 10; `tryAegis` starts the fight | Whisper-Grove | `part3_taken` |
| 11 | Steal the press | Malting, north-east | `takePress` at the Tuning Room shelf | Whisper-Grove | `aegis_down` |
| 12 | Face the Weaver | Sunken Stair, west quarter | `tryWeaver` → `catacombs` → `Cut them free` → battle | Whisper-Grove | `press_taken`, `mq_stage >= 12` |
| 13 | Reach the Kestrel | south landing → Deep Woods | Weaver victory / `afterWeaver` → `startPart4` → `part4Arrival` | Deep Woods | `weaver_down` |
| 14 | Patch the lift-tank | Vane at the campfire | Vane `first → I will find the silk and valve` | Deep Woods | `part4` |
| 15 | Ring the Cantors' tombs | Mausoleum, north of camp | `takeSilk` ×3, `takeValve`, `patchTank`, then `ringTombs` ×4 | Mausoleum | `tank_quest`, `mq_stage >= 15` |
| 16 | Hold the Wearer off Lyra | Mausoleum choir door | fourth `ringTombs` → `mausoleum` → `Stand with her` | Mausoleum | `choir_open` |
| 17 | Meet the Synod's herald | Mausoleum / camp | Wearer victory → `heraldFinal` → `Go and meet him` | Mausoleum | `wearer_down` |

### Guardrails

| Guard | Behavior | Status |
|---|---|---|
| `tryBoss` before stage 5 | `The roots hold the way shut.` | pass |
| `tryBoss` after `golems_down` | `The Casing is quiet…` | pass |
| `tryAegis` before stage 10 | `Something iron stands in the alcove…` | pass |
| `tryAegis` after Aegis | `The alcove is empty…` | pass |
| `takePress` before stage 11 | `The Malting is not open to you yet.` | pass |
| `takePress` after press | `The Tuning Room shelf is empty.` | pass |
| `tryWeaver` before stage 12/press | `The stair is choked with thread…` | pass |
| `tryWeaver` after Weaver | `The loom chamber is still…` | pass |
| `takeSilk` before stage 14 | `The nest is cold…` | pass |
| `takeValve` before stage 14 | `The wreck is still burning…` | pass |
| `patchTank` without materials | names three silk and one valve | pass |
| `ringTombs` before stage 15 | `The tombs are silent…` | pass |
| `ringTombs` after four | `The bronze choir door stands open.` | pass |
| Vane after one to three tombs | `tombsPartial`: four notes, high to low | added |
| Vane after four tombs | `coda`: keep the coda alive | pass |

### Unused `catacombs` node

`openStory('catacombs')` had no caller and its choice skipped the Weaver battle by setting stage 13 and starting Part Four. It is now wired into `tryWeaver` as a one-time pre-battle beat; its choice calls `startWeaver()`. This removes the dead end and the stage skip. Validator still passes.

### Fresh route proof

A browser route harness used `RES.GAME.newGame`, normal `openNPC` / `choose` / `advance`, exact world interactions, and the real story triggers. It recorded stages `0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14 → 15 → 16 → 17`, then `ending('bookone')`:

```json
{"stage":17,"mqDone":true,"zone":"mausoleum","mode":"ending","ended":"bookone","trace":[
{"stage":5,"zone":"rootvault"},{"stage":6,"zone":"rootvault"},{"stage":7,"zone":"rootvault"},
{"stage":9,"zone":"grove"},{"stage":10,"zone":"grove"},{"stage":11,"zone":"grove"},{"stage":12,"zone":"grove"},
{"stage":13,"zone":"deepwoods"},{"stage":14,"zone":"deepwoods"},{"stage":15,"zone":"deepwoods"},
{"stage":15,"zone":"mausoleum"},{"stage":16,"zone":"mausoleum"},{"stage":17,"zone":"mausoleum"}
]}
```

The same build also restored three old saves parked in `deepgrove`: stage 5 without `part4` → `rootvault` [900,1300]; stage 14 with `part4` → `deepwoods` [1300,1900]; stage 16 with `part4` + `choir_open` → `mausoleum` [900,1400]. Both the player position and the remembered lamp moved with them.

No localStorage value was edited to make the route advance. The harness did use the game API to move between zones and accelerated boss fights by raising the test party’s stats; this proves triggers and reachability, **not** a normal-difficulty balance run.

## Packet 4 — continuity

Added to `part3Arrival` and `part4Arrival`:

- a five-line “story so far” recap;
- Whisper-Grove arrival beats for Vane, Mags, Tobiah, Kaelen, and Lyra at the Kestrel;
- Deep Woods camp beats for Vane, Tobiah, Mags, Kaelen, and Lyra;
- a reminder that Kaelen travels through Part One and the camp carries him in Part Four (`startPart4` clears the companion slot).

Added to `endGame()` a dynamic final paragraph naming what the Reach remembers. Verified at the Book One ending:

```text
What the Reach will remember: You sang the falling fifth with Lyra in the casing.
You spent Aldric's sixty seconds on the names of the men below. You carried the
Office hand-press out of the Malting. You rang all four Cantors' tombs yourself.
Before the Greening you kept A Reed for Pellow.
```

The recap/arrival connective text and the dynamic epilogue paragraph are **[PROPOSED]** connective prose. They do not add a character, location, item, or lore ruling.

## Packet 5 — boss identity

Four boss phases were implemented in the existing turn-based engine. Base HP and damage were not increased; phase multipliers stay within the existing ±15% band.

| Boss | Phase trigger | Distinct answer | Verified |
|---|---|---|---|
| Steam Golems | boss at ≤65% HP | steam shield; **sing the fifth** to crack the vent, or guard through the AoE | phase `steam`; fifth clears to `steam-cleared` |
| Aegis Sentinel | boss at ≤60% HP | hymn shield; **sing the Root Note (Hymn 9)** to make it kneel | phase `hymn`; root clears to `kneel` |
| Phantom Weaver | boss at ≤65% HP | spawns two 90-HP Hollow Threads; kill both to cut the loom | phase `threads`; both down → `threads-cut` |
| The Wearer | boss at ≤55% HP | second voice targets Lyra every other round; **keep Lyra in the coda** | phase `second-voice`; Lyra is a 130-HP battle ally |

Battle-log openings and phase lines are distinct. The bossbar note now names the answer for each phase. The tests used synthetic encounters and the real `enemyActionFor` / song resolution paths; they did not prove a level-appropriate party can win without consumables.

## Packet 6 — performance measurement

Measured on the cloud software canvas at 800×811 CSS, DPR 1.25. `E.view.scale` is the screen scale, not the render scale; canvas sizes below show the render backbuffer. 100% and 0.7× are explicit; adaptive is the opt-in path.

| Scene | Render scale | Avg frame | FPS | p95 | Canvas |
|---|---:|---:|---:|---:|---:|
| Oakhaven | 100% | 24.56 ms | 40.7 | 33.4 ms | 1000×1014 |
| Oakhaven | 0.7× | 16.67 ms | 60.0 | 16.7 ms | 700×710 |
| Oakhaven | adaptive (opt-in) | 19.44 ms | 51.4 | 33.4 ms | 800×811 |
| Whisper-Grove | 100% | 23.75 ms | 42.1 | 33.4 ms | 1000×1014 |
| Whisper-Grove | 0.7× | 16.67 ms | 60.0 | 16.8 ms | 700×710 |
| Whisper-Grove | adaptive (opt-in) | 21.59 ms | 46.3 | 33.4 ms | 900×913 |
| Boss battle | 100% | 20.65 ms | 48.4 | 33.4 ms | 1000×1014 |
| Boss battle | 0.7× | 16.67 ms | 60.0 | 16.8 ms | 700×710 |
| Boss battle | adaptive (opt-in) | 17.28 ms | 57.9 | 16.8 ms | 900×913 |

This is a current measurement, not an A/B against the roadmap’s older ~30 FPS reference on a different viewport. No new renderer change was made; the existing low-res bloom, culling, cached sprites, 60 FPS cap, and opt-in adaptive resolution path remain. 100% render scale misses the 60 FPS target in this environment; 0.7× holds it, and adaptive recovers the battle and part of Oakhaven.

## Packet 7 — accessibility and phone

- Added a `Text size` option (100% / 115% / 130%), applied through `--text-scale` to dialogue, choices, journal, and ending text. Verified 1.3 applied through the actual Options select.
- Added a `Reduced motion` option; default is the system `prefers-reduced-motion` value. It disables engine shake, lowers flash intensity, and snaps camera moves. Verified the option toggles `body.reduce-motion` and the option value.
- Added visible `:focus-visible` outlines for buttons, links, selects, inputs, and textareas; the canvas keeps a visible focus ring when focused.
- Added 44×44 px minimums for choices and battle/command/touch controls on coarse pointers and at ≤640 px.
- Added the screen-reader fallback sentence: “Resonance is a visual game; the journal and dialogue are readable below,” linked from the canvas with `aria-describedby`.
- 360×640 checks: dialogue box scrollWidth/clientWidth 360/360; four choices 44 px tall, all inside the viewport; battle command buttons 44 px tall; no horizontal document overflow.
- Menu at 360×640: Character, Journal, Map, and Options each had `scrollWidth == clientWidth` and scroll only vertically.

![Phone dialogue](screenshots/night1/phone-360-dialogue.png)

![Phone battle](screenshots/night1/phone-360-battle.png)

Not checked: a physical phone, real touch gestures, iOS/Android browser chrome, or a screen reader. The phone checks were viewport and DOM metrics in the cloud browser.

## Packet 8 — co-op smoke test

Same-device co-op over the bundled BroadcastChannel path, two browser tabs:

- Host created a room; guest joined with the six-letter code: **pass**.
- Host saw `guestActor: true`, `peer: "Guest2"`; guest saw `hostActor: true`, `peer: "Host2"`: **pass**.
- Guest pack remained `tonic: 2, pellets: 2` while the host had `tonic: 2, pellets: 3`: **pass**.
- Host save stayed `name: Host2, calling: blade, v: 2`; guest save was `name: Guest2, calling: archivist, v: 2`: **pass**.
- Guest left; host reported `connected: false`; guest rejoined the same room; host and guest both reported connected and host/guest actors again: **pass**.
- Shared battle (Night One run): the host was in `mode: battle` at round 1, while the guest stayed `mode: play`, `hostBattle: null`, no battle banner. That was a **failed/limited** item at the time. It is superseded by the follow-up below, where the guest joins the battle as a party member and commands their own turns.

The public PeerJS broker was not used in that first smoke; same-device BroadcastChannel was used deliberately so the test had no network dependency. It was separately re-tested on 4 December 2026 between two independent browser contexts over the public broker and is recorded below. The transport itself was not rewritten.

### Public PeerJS follow-up — 4 December 2026

Two independent Chromium contexts in the cloud browser, using the active preview owner’s storage state. That copied state included unrelated cookies; the test itself only navigated the preview pages and used the public PeerJS WebSocket. No `NET19.configure()` override for broker or ICE. Host/guest were driven through `RES.NET.host()`/`join()`, not the Together lobby buttons.

- **Public broker:** both pages opened `wss://0.peerjs.com/peerjs?key=peerjs`; host `PublicHost` created code `93KS7F`, guest `PublicGuest` joined. Both connected, with no page or console errors; that final run did not record its join duration.
- **Shared battle (guard):** host started a real `Cacophony Hound` battle. Its party contained `PublicHost` (120 HP) and `p_guest` `PublicGuest` (120 HP); the guest received a view-only battle at round 1. After the host guarded through its turn, the guest became active at 2.8 s. `RES.GAME.battleCommand('guard')` changed the guest notice to `You set your guard.` (phase `waiting`), and the host log recorded `PublicGuest sets their guard.`: **pass**.
- **Guest ability (earlier run):** new contexts `HFBY8J`. The guest was `PublicGuest` as a level-1 `cantor` with `tending_chorus` and the `tending` song. `RES.GAME.battleCommand('ability')` on the guest’s turn produced `You call on Tending Chorus.` and the host log recorded `PublicGuest uses Tending Chorus.`: **pass for the command and log in that run; its heal was not measured**.
- **Extended run (guard, attack, ability, song), 4 December 2026:** fresh public contexts, room `9JF48K`; host `PublicHost` (blade) and guest `PublicGuest` (level-1 cantor with `tending_chorus` and `tending`), one 500-HP `Cacophony Hound`, mobile-sized 390×844 contexts. Guest guard passed and the host logged it. On successive guest turns: attack hit `f0` 500→483; Tending Chorus healed both party members 460→488 and spent 14 voice (80→66); Tending Note healed both 460→492 and spent 11 voice (66→55). **New failure:** the host log did not contain `PublicGuest strikes Cacophony Hound.`, `PublicGuest uses Tending Chorus.`, or `PublicGuest sings Tending Note.`; the ability line had passed in the earlier run, so the log failure now covers all three. Reconnect after forcing the guest data channel down passed at round 5: both sides reconnected, the guest stayed view-only, and the same battle/round remained. No page or console errors; both WebSockets were `wss://0.peerjs.com/peerjs?key=peerjs`.
- **Committed test run (the gate itself), 4 December 2026:** `PREVIEW_URL=http://127.0.0.1:3000 npm run test:public` ran two mobile-sized contexts against the local app origin and the real public broker, ephemeral room `XR6G4X`. Host `PublicHost` (blade) and guest `PublicGuest` (cantor with `tending_chorus` and `tending`) started a 500-HP `Cacophony Hound`. Guard and reconnect passed. Attack damage varied 14–17 across runs (`f0` 500→486 in the first run, 500→484 in a repeat, and 500→483 in the earlier cloud run); Tending Chorus healed the party 460→488 and spent 14 voice (80→66); Tending Note healed 460→492 and spent 11 voice (66→55). **The committed test fails exactly three checks:** its host log did not contain `PublicGuest strikes Cacophony Hound.`, `PublicGuest uses Tending Chorus.`, or `PublicGuest sings Tending Note.`. The ability line had passed in the earlier cloud run; reconnect after forcing the guest data channel down passed at round 5 with both sides reconnected, the guest view-only, and no page or console errors. Room codes are ephemeral; the auditor's repeat produced `RV267H` with the same results.
- **Guest attack:** new contexts `B59T2G`, four 300-HP hounds. `RES.GAME.battleCommand('attack')` followed by `RES.GAME.battleTarget('f0')` hit on the host: `f0` fell from 300 to 284 HP. The host log did **not** contain `PublicGuest strikes Cacophony Hound.` **New failure.**
- **Guest song:** the same `B59T2G` battle on the next guest turn. `RES.GAME.battleSong('tending')` produced `You sing Tending Note.` on the guest and healed the host’s party (player 117→120 HP; guest 60→69 HP). The host log did **not** contain `PublicGuest sings Tending Note.` **New failure.**
- **Likely cause:** `battleAction` pushes the action line and then trims a full log from the end (`js/resonance/game2d.js:2671`). A full log would lose the line that was just added. Ability was seen in the earlier run because the log was not full at that moment; in the extended run all three lines were absent after resolution. The exact sampling moment of each drop was not captured. Command delivery and effects pass; host-log visibility fails for attack, ability and song.
- **Local test:** `test/coop.test.js` now expects `RES.GAME.G.mode === 'battle'`, `battle.viewOnly`, and a hidden `coop-battle` banner in the normal, reconnect, and late-join scenarios. It was **not run**: local Chromium needs user-space libraries and `DISPLAY` is unset, while the test requires a headed browser. The new `test/coop-public.test.js` drives the public guard/attack/ability/song/reconnect sequence; it was run with `PREVIEW_URL=http://127.0.0.1:3000 npm run test:public` against the local origin and the real public broker (room `XR6G4X`) and exits 1 only on the three host-log checks.
- **Reconnect:** forcing the guest data-channel link closed raised `reconnects` from 0 to 1 and `lost` to 1; both sides reconnected, and host and guest stayed in the same round-1 battle (`PublicHost` host `battle`/`think`; guest `viewOnly` `battle`/`think`). `RES.NET.hostBattle()` still held round 1: **pass**.
- **Banner:** the `coop-battle` banner was hidden because `tickCoop` only shows it when `G.mode !== 'battle'`; the guest had the view-only battle UI instead. `test/coop.test.js` has been updated to that contract, but it was not run: local Chromium cannot launch without `libglib-2.0.so.0`, and the test needs a headed browser with `DISPLAY`.
- **Gate:** the physical two-device/two-phone roadmap M5 gate remains outstanding. This was a two-context cloud-browser test, not two physical devices.
- **Not tested:** physical phones, two real devices, mobile network changes, or a screen reader.

![Public PeerJS guest battle](screenshots/night6/coop-public-battle-guest.png)

The guest’s view after reconnect: round 1, both party bars, and the Cacophony turn order; the banner is absent while the guest is in the view-only battle.

![Public PeerJS guest after attack and song](screenshots/night6/coop-public-battle-guest-actions.png)

The same view-only contract after the guest’s attack and song: the host resolved both effects, but the host log lines are missing; this image is not proof that the host saw the action names.

## Packet 9 — release hygiene and morning report

Updated `README.md` with the current status, complete controls, v1/v2 save behavior, guest save key, co-op limitation, text-size/reduced-motion options, and known issues. Updated the lore index earlier in the work (not during this pass). No push, merge, deploy, or PR.

### Final checks

| Check | Command | Result |
|---|---|---|
| Content graph | `node tools/resonance/validate.mjs` | exit 0; 20 trees, 183 nodes, 18 NPCs, 8 quests, 8 zones, 7 enemies, 4 endings |
| Syntax | `node --check` every `js/resonance/*.js` | exit 0 |
| Whitespace | `git diff --check` | exit 0 |
| Route | fresh browser chronicle to `bookone` ending | pass with API-accelerated battles |
| Save migration | v1 → v2 in browser | pass |
| Boss phases | four synthetic phase triggers + counters | pass |
| Phone | 360×640 dialogue/battle/menu | DOM checks pass; no physical phone |
| Co-op (same device) | host/guest/pack/reconnect/battle | presence, pack, reconnect pass; guest battle control implemented and smoke-tested below |
| Co-op (public PeerJS) | two contexts; join, shared battle, guest guard, ability, attack/song, reconnect | guard/reconnect and attack/ability/song effects pass; host log lines for attack, ability and song fail; no two physical devices |
| Performance | frame-time sampling | table above; 100% below 60 FPS |

### Files changed this session

- `tools/resonance/validate.mjs` (new)
- `NIGHT-REPORT.md` (new)
- `js/resonance/content.js` (crates stage fix; catacombs wiring; Vane partial-ring hint; recaps/arrival prose)
- `js/resonance/game2d.js` (save v2/migration, guest save key, boss phases, Lyra ally, dynamic epilogue, catacombs trigger, co-op guest battle party/view/command path)
- `js/resonance/net.js` (co-op hello payload, battle snapshots, guest command channel, drop fallback)
- `js/resonance/ui2d.js` (bossbar phase notes, text-size/reduced-motion options, guest key on join, guest battle command seat)
- `js/resonance/engine2d.js` (reduced-motion support)
- `css/resonance.css` (text scale, focus, touch targets, screen-reader class)
- `index.html` (fallback sentence, version bumps)
- `README.md` (status, controls, save/co-op notes, known issues)
- `screenshots/night1/` (Oakhaven, battle, phone dialogue, phone battle)

Existing uncommitted files were preserved; no reset, clean, checkout, commit, push, merge, deploy, or PR was performed.

### Known failures / limitations

- 100% render scale is below 60 FPS on the cloud software canvas (Oakhaven 40.7, Whisper-Grove 42.1, boss battle 48.4). 0.7× holds 60; adaptive is opt-in and does not fully recover Oakhaven/Grove in this sample.
- Co-op battle control is host-authoritative. The guest can attack, guard, use their calling ability, and sing on their turn; items and flee remain host-side. Attack and guard were exercised in the two-tab smoke; song and ability paths are implemented but were not part of that smoke. A separate public PeerJS two-context check passed on 4 December 2026 (canonical section above): guard and reconnect passed; the guest was view-only with no banner; ability, attack and song effects all passed (ability heal 460→488; attack damage varied 14–17: `f0` 500→483 in the earlier cloud run, 500→486 in the first committed run, and 500→484 in a repeat; song 460→492). **New failure:** the host log lines for attack, ability and song were all missing, likely because of the post-push log trim at `js/resonance/game2d.js:2671`, so the host sees the damage/heal but not the action name; the ability line had passed earlier. The committed script was run against the local origin with the real public broker (room `XR6G4X`) and exits 1 only on those three host-log checks; guard, voice spend and reconnect pass. `test/coop-public.test.js` is the reproducible public run. The local `test/coop.test.js` still expects the view-only battle and no banner; it was not run because it needs a headed browser and local Chromium needs user-space libraries. The physical two-device/two-phone roadmap gate remains outstanding.
- The route and boss proofs used API-driven test setups and accelerated battles. They prove reachability and phase logic, not a normal-difficulty no-consumable win.
- The preview host’s `manifest.webmanifest` 403 remains.
- Main codex beats erased by a pre-M2.4 load are rebuilt from the `mq` stage. Side entries are recovered only when their ids still exist in the old `unlocked` array; a save already resaved by the old filter cannot recover them.
- The browser test chronicle replaced the local autosave during route testing. Repository files and existing worktree edits were not reset; no repository file was deleted. The test browser save is a test state, not a user-facing release save.
- No physical phone or screen-reader validation was possible in this environment.

### Night Two — M2.1 visual identity

The first Night Two packet gives the three canon-spine zones their own visual language without new image assets:

- `paint.js` gained `vault`, `silver`, and `tomb` ground biomes, plus `root_cluster`, `root_barrier`, and `hush_lamp` props.
- The Root-vault uses brass-and-root glass ground, broken slabs, root clusters, amber work-lights, green casing light, and drifting embers.
- The Deep Woods uses a silver ground field, pale vertical trunks, silver-willow canopies, low silver light, and fireflies.
- The Mausoleum uses a violet marble field, concentric choir soundings, a ring of violet hush-lamps, tomb-side lamps, and rising motes.
- Weather support in `engine2d.js` now includes `embers` and `motes` alongside the existing leaves, petals, fireflies, and rain.

Runtime checks: all three maps build with their interaction anchors intact (Root-vault 29 objects/18 lights; Deep Woods 56/11; Mausoleum 34/15), the browser showed the expected `ember`, `firefly`, and `mote` particles in the three zones, and the gate transitions into the Root-vault and Deep Woods were re-checked after their arrival points moved. A full API-driven route then ran Lyra → Harrow → Kaelen → the Depot coil → golems → pumps/Part Three → Aegis → press/Malting → Weaver/Part Four → tank → tombs → Wearer → `heraldFinal` without a step error, ending at stage 17 with `ended = 'bookone'`, `mode = 'ending'` and `mqDone` true. The only console errors were the known `manifest.webmanifest` 403.

A later review pass kept the three identities but simplified how they are painted: one `BIOMES` table now drives base, wash and tones (the separate maps are gone); the dedicated `tombTile` was deleted in favour of the shared `stoneTile` with violet tones; the Root-vault root props share one `feather` edge helper; and the three drifting-weather kinds share one `DRIFT` table and one spawn path. The validator and syntax checks still pass, and all eight zones still build with distinct mean colours. No new zones, props, assets or mechanics were added.

A browser screenshot pass now covers the three entries, the Root-vault mid-path and casing approach, the Deep Woods camp and Kestrel, and the Mausoleum nave and choir. It found and fixed five visual faults: ground plazas were painted over the roads, so the walking line was invisible; the Root-vault barrels formed a wall across the central path and its boss barrier reused a rectangular hedge sprite; the Kestrel sat on the Deep Woods road with no hull collision; and the silver ground texture read as rain. The roads now paint over plazas, the barrels and root clusters sit clear of the path, Kestrel moved west with a hull collider, the arrival points clear the gatehouse sprites, and the three zones read as distinct places. Screenshot evidence is in `screenshots/m2/`.

### Night Two — M2.2 side-quest parity

The second Night Two packet gives the three canon side quests their book mechanics, inside the existing dialogue, quest, interactable and input systems.

- **Tomas — The Ringing Wood.** The Reach now has a gust cycle (nine seconds of wind, then roughly half a minute of quiet) and a scree of loose stones at the foot of the chalked bough. Any of the three canonical covers works: wool wraps (three quiet strikes from one fleece bundle), a live gust (`A gust takes the note and carries it off`), or a thrown stone that buys three quiet strokes while the hounds worry it. A stroke with no cover rings: it alerts or spawns a hound, and a hound in chase within sixteen cells of the tree inside fourteen seconds makes Tomas call the felling off with two falling notes, sends the dog away, resets the kerf, and closes the bough until the next rest. The bough prompt names the gust and the call-off.
- **Ada — the late Kaelen path.** Kaelen offers the reed in `coil`, `charts`, `plan`, `promise` and `after`, not only in the early nodes. Taking it keeps `reed_via = 2`, advances the reed quest, and Ada's cut scene still credits the engineer.
- **Bettany — Telling the Bees.** The murmur now has a real noise budget: standing is silent, walking adds 3.1, a dodge or a swing adds 5.4, a recent hit adds 2.6, and a hound in chase within about five cells adds 3.2. A skep accepts the news only below 5.2 noise and within 2.4 cells; a noisy attempt gets its own refusal and writes no skep bit. `N` murmurs at the nearest skep, `E` still works, and the prompt shows `N`.

Runtime checks in the live page, through the game API: the stone path set distraction 3 and felled the bough with a log; the gust path felled it; a gust allowed to expire produced a ringing stroke and a hound; wool bound three wraps and then felled; a ringing stroke armed the hound watch, and the call-off set `tomas_called_off`, cleared the kerf, removed the hound, refused further strokes and cleared on rest. A skep murmur succeeded at noise 0, refused at noise 5.4 without writing a bit, and also ran from the `N` key. All five late Kaelen nodes carried the reed choice, and the `coil` route produced `reed_via = 2`, `reed_note = 1` and reed stage 1. Both Ada routes were re-run: Tam gave `reed_via = 1` and the hum, and the turn-in set `reed_done`, paid eight sovereigns and the honey, with the engineer line present in Ada's cut text. Prompt checks showed `N — Murmur the news to the skep`, `N — Too loud — stand still to murmur`, `E — Strike the iron-bough — the gust will cover it`, and `E — Throw a stone to draw the hounds off`. The validator still reports 8 zones, 20 trees, 183 nodes, 18 NPCs, 8 quests, 7 enemies and 4 endings; the only console error was the known `manifest.webmanifest` 403.

### Night Two — M2.3 camp life

M2.3 adds `CAMP_LINES` to the content table: thirty short lines, five speakers in each of six phase buckets. Part Three has early, mid and late lines for the Kestrel camp in Whisper-Grove; Part Four has early, mid and late lines for the fire in the Deep Woods. Each phase includes Lyra, Kaelen, Vane, Tobiah and Mags, and the phase rolls over at the press/Weaver, tank patch and tombs/choir beats.

`campLine()` selects the part and phase, cycles through the five speakers, and returns a single `who: line` toast. It now requires the player to be within 300 px of the Kestrel landing in `grove` (Part Three) or the camp fire in `deepwoods` (Part Four). `updateAmbient()` uses a 12–20 second camp cadence inside those radii; outside them, ordinary zone ambience stays at 26–44 seconds, so both parts keep their atmospheric lines. The line index resets for a new game and at both part transitions. No new NPCs, props, maps, save fields or lore were added.

Checks:

- content validator: 8 zones, 20 trees, 183 nodes, 18 NPCs, 8 quests, 7 enemies, 4 endings; exit 0;
- `node --check js/resonance/content.js` and `node --check js/resonance/game2d.js`;
- `git diff --check`;
- live-page API runs for Part Three stages 9, 10 and 12 and Part Four stages 13, 15 and 16 each returned all five speakers in order; the first lines were `Lyra: The Kestrel is down safe…`, `Lyra: The Cloister has gone quiet…`, `Lyra: The names are going home…`, `Lyra: The Mausoleum is north…`, `Lyra: The choir door is opening…` and `Lyra: The ring of lamps is waiting…`;
- live-page gating runs drove the real `RES.GAME.update()` loop with a due ambient timer: at the grove landing and the Deep Woods fire, five `.toast` elements appeared for Lyra, Kaelen, Vane, Tobiah and Mags in order; at the Sunken Court and the north road, the normal zone line appeared instead (`A statue turns its head…`, `Silver willow fronds…`) with 40.9 s and 30.4 s ambient timers;
- the original Mausoleum save remained at `mausoleum` [920.96370748129, 1002.5218516446203] after the browser checks.

These are connective camp lines using the existing party; they add no new lore.

### Co-op guest battle control (Packet 8 follow-up)

The guest is now a real party member in the host's turn-based battle. The host stays authoritative; the guest receives a view-only battle state over the existing `res.snap` channel, renders the normal battle UI, and sends one resolved command per turn over `res.cmd`.

Implementation:

- `startBattle` adds `p_guest` when a host is linked and the guest actor exists, using the guest's hello payload (name, calling, level, known songs, HP).
- `snapshotState` carries a `battle` view; the guest rebuilds `G.battle` locally as `viewOnly`, so it never runs the host's battle loop. The host's camera and actor drawing skip the guest's view-only copy.
- Guest commands: attack, guard, ability and song. `battleCommand`, `battleSong`, `battleTarget` and `battleBack` branch to guest senders. `battleItem` refuses because the guest's pack stays on the guest's own chronicle, and flee remains host-only.
- The host validates turn ownership, living target, song ownership and voice cost in `guestBattleCommand`, then resolves with the existing engine. The host UI shows `Waiting for <guest>` and the host API refuses to command the guest's character.
- If the link drops, or the guest's turn exceeds 20 seconds, the host guards for them instead of softlocking the battle.
- Party HP and voice sync back to the guest actor and through snapshots to the guest's own player.

Smoke test: same-device BroadcastChannel co-op, two tabs, a real `startBattle` against a hound. Room `F9BJ6N`.

- Host party contained `HostSeat` (level 1, 120/120) and `GuestSeat` (level 3, 77/88, 60/60 voice) as `p_guest`: pass. The guest's level, HP, max HP and voice came through the hello payload rather than defaulting to level 1 and 40 voice.
- Guest battle UI was visible with cards `HostSeat` and `GuestSeat`, buttons `Attack`, `Song`, `Ability`, `Guard`, and the footer `Your turn.`; no `Item` or `Flee`: pass.
- Host command hijack check: calling the host's `battleCommand('guard')` on the guest's turn left the phase at `command`, active `GuestSeat`: pass.
- Guest attack through the guest UI: log `GuestSeat strikes Cacophony Hound.`; hound HP 70 → 50 (20 damage); the guest's view received the same hit and HP 50: pass.
- Guest guard through the guest UI: host phase became `anim` with active `GuestSeat`; the guard resolved with `guard: 1` and the log `GuestSeat will take less from the next blow.`: pass.
- HP sync: host guest actor 67 == battle guest member 67 == guest's own player 67, with level 3, max HP 88 and 60 voice still in place: pass.
- No page errors or console errors; only the known 403 fetches were filtered. The test chronicle used the host and guest save keys, and the previous localStorage values were restored (both absent before the test).

Not part of this smoke: song and ability commands were implemented but not exercised end-to-end here; items and flee stay host-side; no human balance pass was done. The public PeerJS path is recorded once in the canonical 4 December section above: guard and reconnect passed; ability, attack and song resolved their effects but their host log lines failed in the extended run; the ability line had passed in the earlier run. The guest's song cost uses the base cost, not the guest's own skill/charm discounts.

### Night Two — M2.4 codex and journal

M2.4 makes the codex follow the chronicle's order and gives every part one orientation card in the journal.

- Codex progress now has its own persisted track, `G.codex`. Codex ids previously shared `G.unlocked`, and `restore()` filtered that array to real zones, so every codex entry was silently dropped on load. Saves now write `codex`; restore keeps zone ids and codex ids separately, uses codex ids left in older `unlocked` arrays when the new track is absent, then replays the main-story beats for the save's `mq` stage.
- `CODEX_BEATS` maps the 17 main entries to their earliest `mq` stage: `oakhaven` 0; `hedge`, `narrow`, `rite`, `lyra` 1; `flume`, `cacophony` 2; `glass`, `kaelen`, `tobiah` 3; `root` 5; `kestrel` 8; `sable`, `grove` 9; `catalogue` 12; `deepwoods` 13; `mausoleum` 16. `syncCodex(stage)` runs from `startQuest`/`stageQuest` for `mq` and quietly on restore. Existing contextual `g.unlock()` calls remain for side entries.
- Four existing unlock ids had no card (`tobiah`, `ada`, `bees`, `tomas`); `deepwoods` and `mausoleum` were added so Part Four has codex beats. All 24 entries now appear in `CODEX_ORDER` in story order. The validator fails on an unknown or duplicate order id, a codex entry missing from the order, an invalid beat stage, a missing recap, or an unlock id without a card.
- `JOURNAL_RECAPS` has Part One–Four. `journalRecap()` selects the part from the `part4`/`part3` flags or the `mq` stage, and the journal renders one `.journal-entry.recap` card above the quest entries. The codex header shows `n of 24` and says main entries open in story order.
- The six new codex bodies and four recap cards are `[PROPOSED]` connective prose built only from facts already in the dialogue, quests and ending. No new named characters, zones, callings, endings, art or dependencies were added.

Checks:

- content validator: `{"dialogueTrees":20,"dialogueNodes":183,"npcs":18,"quests":8,"zones":8,"enemies":7,"endings":4,"codex":24}`, exit 0;
- `node --check` on `content.js`, `game2d.js` and `ui2d.js`: exit 0;
- regression harness: 18/18 checks passed, including a codex roundtrip with a side entry and a legacy `unlocked` migration case;
- `git diff --check`: exit 0;
- live browser, fresh chronicle: initial codex was `[oakhaven]`. Stage additions were exactly `1: hedge, narrow, rite, lyra`; `2: flume, cacophony`; `3: glass, kaelen, tobiah`; `5: root`; `8: kestrel`; `9: sable, grove`; `12: catalogue`; `13: deepwoods`; `16: mausoleum`. At stage 16 the codex held all 17 main entries, no side entries were falsely unlocked, and `codexList()` matched `CODEX_ORDER`;
- save persistence: `serialize()` wrote 17 codex ids; both `restore()` and an actual `load()` from localStorage kept all 17. A legacy object with no `codex` key, codex ids in `unlocked`, and `mq` stage 9 restored 14 entries (the migrated ids plus beats through stage 9) with no errors. The regression harness now locks both paths: a stage-9 roundtrip retains a side entry, and a legacy save with `ada` in `unlocked` migrates it while only real zones remain in `unlocked`;
- journal: Part One → Two → Three → Four returned the titles `Part One — The Rite`, `Part Two — The Greening`, `Part Three — The Forgetting`, `Part Four — Coda`; the live journal showed the Part Four recap under `the story so far` with two entries (recap plus the main quest);
- codex UI: 24 cards, 17 unlocked, header `17 of 24 entries in the chronicle. Main entries open in story order; side roads open as you walk them.`; Oakhaven was open and Ada Pellow was still locked;
- no page errors; the only console errors were the known `manifest.webmanifest` 403s. The test save keys were restored. The journal/codex UI was visually checked at 1440×900 and 390×844: the recap card stayed inside the menu column at both widths; the codex progress line wrapped to two lines at 390px without overflow. The original 11px italic progress line read too faint at desktop, so `.codex-progress` is now 12px normal with stronger contrast. Screenshots: `screenshots/m2.4/journal-desktop.png`, `codex-desktop.png`, `journal-narrow.png`, `codex-narrow.png`.

### Night Two — M2.5 audio pass

M2.5 adds the missing layers to the existing WebAudio score. It uses no audio files, samples or dependencies; everything is synthesized in the current audio IIFE.

- `engine2d.js` now has an eight-entry `BEDS` table. Each zone has its own filter type/frequency, bed gain and three-note pad intervals: `oakhaven` hearth and rain, `reach` wet grass, `depot` brass and steam, `grove` drowned marble, `deepgrove` old green, `rootvault` root and glass, `deepwoods` silver willows, and `mausoleum` choir stone. `setZone()` crossfades the filtered wind bed, pad gain and pad oscillator frequencies over roughly two seconds.
- A `battleG` pulse bus sits under the existing generative score. `setBattle(true)` starts a low root-and-fifth pulse at roughly 130 BPM; battle start, victory, defeat, normal end, guest battle start/end, title return and zone loads turn it off or on as appropriate. The generative chords and random notes continue unchanged.
- The existing `boss` effect is now a short three-note motif over a low thump and filtered noise. Boss start functions call it; the ordinary battle entrance no longer double-fires the same sting. The generative score is still the bed under it.
- Asset query versions were bumped: `engine2d.js?v=21`, `game2d.js?v=27`, `ui2d.js?v=24`.

Checks:

- `node --check` on `engine2d.js`, `game2d.js` and `ui2d.js`: exit 0;
- content validator: 8 zones, 20 trees, 183 nodes, 18 NPCs, 8 quests, 7 enemies, 4 endings, 24 codex entries; exit 0;
- regression harness: 18/18 checks passed;
- `git diff --check`: exit 0;
- live browser with a real user gesture: AudioContext `running`; all eight zones returned their expected bed names with `started: true`; `setBattle(true)` returned `battle: true`, `setBattle(false)` returned `battle: false`; a real `startBattle` against a Reach enemy also returned `battle: true`, and `UI.battleEnd()` returned it to `false`; `boss()` raised no error;
- no page errors; the only console errors were the known `manifest.webmanifest` 403s. The test save keys were restored. This was an AudioContext/state check, not a listening test: the synthesized balance and timbre still need a human audition.

### Close-out — final checks and release notes

The Night Two queue is complete. `RELEASE-NOTES.md` records the M2.1–M2.5 changes, compatibility notes, verification, and open limitations.

Final checks, 29 November 2026:

- `node --check` on all nine `js/resonance/*.js`: exit 0;
- content validator: 8 zones, 20 dialogue trees, 183 nodes, 18 NPCs, 8 quests, 7 enemies, 4 endings, 24 codex entries; exit 0;
- regression harness: 18/18 checks passed, including the Book One route, v1 split-zone and codex migration, and the v2 roundtrip; exit 0;
- `git diff --check`: exit 0;
- local page served over HTTP: 200; no game code changed after the M2.5 live audio check.

Release candidate ready: **no**. The content and automated checks pass, but 100% render scale remains below 60 FPS on the cloud software canvas, and neither the combat balance nor the synthesized audio mix has had a human pass. Close-out does not waive those gates.

### M3 — Combat and callings baseline audit

[`M3-COMBAT-AUDIT.md`](M3-COMBAT-AUDIT.md) records the six level-1 calling stat lines, the current battle abilities, the 3 × Cacophony Hound calibration encounter, boss HP/phase behavior, and the field/command guard formulas.

Key findings:

- Five of six battle abilities share the same 2.2× damage resolver. Blade's Glass Cut is a no-op because the command path does not pass it a target; only the Cantor's Tending Chorus has a distinct effect (free 28-point party heal).
- The Corsair's starting pistol has no item definition and silently falls back to the Short Sword. Off-hand DEF and weapon speed are also unused.
- At audit time all six printed calling passives lacked dedicated implementations, and `s_grace` added a shield that `damagePlayer()` never read. M3.1 implements the Glass-Hand and Cantor passives and makes the shield soak damage; M3.2 implements the other four.
- The battle builder used to clamp every level-1 boss to 542 HP, erasing the authored 560–880 HP differences. That clamp has been removed, so each boss now keeps its own level-scaled pool (Aegis 560, Golems 620, Weaver 700, Wearer 880 at level 1). The Weaver's thread phase never sets a boss shield, and ability `stagger` does not skip a turn.
- The regression harness proves route and save reachability, asserts each boss's battle HP against its authored pool, drives real battle commands with pinned RNG, and (after M3.2) simulates the shared three-hound encounter for all six callings. Those outcomes are a contract measurement, not a win-rate or balance verdict.

The audit itself was read-only. Live-page checks created a fresh chronicle for each calling, read the generated battle party/foe values, executed one ability per calling, and restored localStorage. The only console errors were the known `manifest.webmanifest` 403s. The M3.1 repair that followed is recorded below.

### M3.1 — Combat contract repair

**Complete.** The harness grew from 19 to 29 checks, all passing. New checks pin `Math.random`, start battles through the public API, hand the player a turn and resolve commands through the real animation timer. They cover Glass Cut's target and damage, every calling ability's target step, voice cost and rest, the Boarding Pistol, the Weaver thread shield, stagger losing a turn, guard absorb counts, Cantor's Grace soak, off-hand DEF, the Cantor song discount and the Glass-Hand third-hit shard.

Fixes, with no damage numbers tuned:

- Glass Cut now enters the target flow and deals the same `ATK × 2.2` as the other damaging abilities. Each calling has its own ability id and a provisional voice cost plus turns of rest: Glass Cut 9/2, Tending Chorus 14/3, Riposte 8/2, Read the Name 10/3, Glass-Fire 12/3, Quarry Blow 8/3.
- The Corsair's `pistol` is now a real Boarding Pistol (15 damage, 62 reach, matching the old fallback), so battle ATK comes from the item instead of a silent sword.
- The Weaver's thread phase raises `bossShield` and cutting both threads clears it; `stagger` now consumes the actor's turn.
- Iron Guard absorbs two hits in command battle, Cantor's Grace's 40-point shield soaks field damage, off-hand DEF counts in both surfaces, Cantor songs cost a fifth less voice, and Glass-Hand's third light hit adds the existing 4-point shard cut in command battle.

### M3.2 — Owed contract completion

**Complete.** The five contracts listed as still owed after M3.1 are implemented and covered by the harness, which grew from 29 to 35 checks. No existing damage number was tuned. The full mechanics, guard/DEF surface table and the six-calling encounter matrix are in [`M3-COMBAT-AUDIT.md`](M3-COMBAT-AUDIT.md#m32--owed-contract-completion).

- **Quick Hands:** field dodge costs 25% less on top of Nine Lives and loads the pistol; the next landed pistol attack adds the existing 4-point glass cut. In command battle the Corsair starts loaded, Guard reloads, and the next landed attack spends the shot.
- **The Ledger:** the Clerk's command turn previews every living foe's foretell for the round in the log; first sight of an enemy type records its bestiary line. The preview does not advance a boss phase or spend the enemy's target roll.
- **Glass-fire:** field heavy attacks burn for 3 seconds at 3/s; the Glass-Fire ability burns for 3 rounds at 3/round; Quiet and swarm enemies deal 20% less to the Penitent in both surfaces.
- **Load-Bearing:** field guard survives the first heavy blow at 1 stamina; command guard gains a second charge.
- **Weapon speed:** field swing duration now divides by the weapon's speed; damage is unchanged. Command turn order still uses calling speed.
- **Guard/DEF split:** documented rather than unified. Field is held/stamina/percentage armour; command is charges/voice/flat subtraction. Iron Guard's stamina reduction and heavy-blow block are field-side; its second charge is command-side.
- **Encounter simulation:** the harness runs the shared 3-hound level-1 fight for all six callings. With the fixed policy the results are Blade W6 72 HP, Cantor L4 0 HP, Corsair W6 56 HP, Clerk L3 0 HP, Penitent W4 123 HP, Quarry W4 131 HP. These are contract measurements, not a balance verdict; the two losses are consistent with the audit's low-HP, low-mitigation warning.
- **Harness at the M3.2 close:** 35/35 checks passed. The new field tests exposed a latent `const dt` reassignment in the hitstop path that would throw on the first field hit; it is now `let dt`.

Still open after M3.5: calling-specific story solutions in at least three main-story scenes, encounter packs, a difficulty option, and a boss retry path. M3.6 closes the first two; M3.7 closes the difficulty option and every-boss retry. No damage tuning has been done.

### M3.3 — Song-path completion

**Complete.** The four Song-path nodes that the audit listed as incomplete now work in both field and command battle. Four Song checks and six progression checks bring the harness from 35 to 45. No base damage number was tuned.

- **Resonant Chord:** field songs echo once after 0.8 s at half strength (half heal, extra stagger, extra ward or half damage); command-battle songs echo immediately at half strength (party heal, foe damage, one ward turn or named damage).
- **Voice of the Narrow:** field songs cut action noise from 5.4 to 1.2 and reduce enemy detection to 55% for 6 s; command-battle enemies avoid the singer for 3 rounds while another party member stands.
- **Cantor's Grace:** the existing 40-point field shield now also exists in command battle and is spent before HP.
- **Unison:** songs mend the companion on Tending and ward them with a 20-point shield on the other songs in both surfaces; the field shield carries into battle.
- **Harness:** 45/45 checks passed at that point. The Song checks are Grace's battle shield, Chord's field and battle echo, Narrow's field detection/battle targeting, and Unison's field/battle companion mend and ward. Six progression checks also pin the level-30 cap, one point per level, all six free starting nodes, every skill prerequisite, the full-tree cost at the cap, and the one-time sap point. The M3.4 pass below raises the suite to 52/52 and supersedes that cap.

**Progression cap.** The old 27-node tree cost 26 points against a 30/31-point cap, so every character could eventually own every node. That was not the intended build choice. Tiers 7–9 now cost 2 points: the tree costs 36, and after a free starting node a character needs 35. Level 30 has 30 points and level 31 (with the sap choice) has 31, leaving five and four points short. The cap check learns at most 24 nodes at 30 and 25 at 31, never all 27. This interim cap is superseded by the M3.4 redesign below.

### M3.4 — Level 60 and branching callings

**Complete.** The level cap is 60, one point per level, plus the optional sap point. The three disciplines now have 39 nodes: the original 27 plus four mutually exclusive fork pairs per path. Tiers 1–3 cost 1; tiers 4–6 cost 2; tiers 7–8 cost 4; tier 9 costs 5. A single route through all three paths costs 66 points and the complete tree costs 105, so level 60 (60 points) and level 61 (with the sap point) cannot unlock everything. The menu groups each fork under “Choose one,” shows each node's price, and writes “closed by …” on the sibling that was passed over.

- **Roles and party auras.** The Glass-Hand is a Vanguard whose companion takes 12% less damage; the Cantor is Support with 15% stronger party heals; the Corsair is a Skirmisher granting +8 party speed; the Catalogue Clerk is a Controller granting the party +8% critical chance; the Flambeau Penitent is a Warden reducing party damage from Hush attacks by 10%; the Quarry-Hand is a Bulwark reducing party damage by 8%. Role, strength, weakness and party lines appear in creation and on the character sheet.
- **Fork effects.** The new alternatives are Duelist's Step, Reaver's Weight, Steadfast, Tideless, Sustaining Hum, Bright Air, Held Breath, Choir of One, Fleet, Scavenger, Trailwise and The Long Road. Each has a runtime effect in the field, command battle, or both; none changes a base damage number.
- **Harness.** 52/52 checks pass. New checks pin the 60 cap, one point per level to 60, all 39 node prerequisites, the 12 fork locks, the 105-point full-tree cost against the 66-point route and the 60/61 caps, the six calling roles, and all six party-aura behaviors (Vanguard 88, Underpin 92, Refrain 115, Boarding Step +8, Ledger crit, Cinder Ward). The follow-up harness pass drives all 12 fork alternatives through their actual field or battle surface, including Duelist dodge/parry, Reaver damage/stamina, Steadfast guard, Tideless shards, Sustaining Hum, Bright Air, Held Breath, Choir echoes, Fleet, Scavenger, Trailwise and The Long Road.
- **UI check.** Desktop at 1440 and narrow widths at 390 and 360 show no horizontal overflow; desktop keeps three columns and narrow becomes one. The skill menu shows 12 fork groups and all 39 nodes, and the creation/character surfaces show the role, strength, weakness and party lines.

### M3.5 — Whole-app audit and final optimization

**Complete.** The audit was defect-led; the only content additions are four hidden Lantern-Keeper caches needed to make that printed skill real. Field mouse controls were documented but unbound; the touch bar had been relabelled to menu shortcuts; `castSong()` called a missing `UI.closeSongs()`; Chronicle Codes trusted imported numbers, ids, coordinates and companions; and a new chronicle or load left pending story/finale, hound-watch, lock, travel, gust, stone-sequence and battle-intro state behind. The field wheel shows all four songs, marks the unlearned ones, disables cooldowns, updates voice, and closes on mode changes. Right-click guard, Tab lock-on and the touch Guard button use the existing `setGuard`/`toggleLock` paths. Imports now clamp level/hp/voice/stamina/gold/points, filter inventory, equipment, skills, affinity, world, meta and last-lamp data, reject malformed Chronicle Codes and reset transient state. Breath's +30 max voice and Lamp's flag are restored rather than lost. The bench and notice now reach the real `openMenu`, the sap list has a Burn/Give/Leave modal, and the world boss bar, boss defeat and wake paths have UI owners; a stale boss overlay can no longer soft-lock the retry. The window `RES.UI` surface now has a harness check that walks every method the game calls.

- **Harness.** 69/69 checks pass. Seventeen new checks cover corrupt-save sanitization, Breath/Lamp roundtrip, transient-state clearing on a new chronicle, unknown-companion clearing, a wait order and 23 hp / 11 voice / 9 shield surviving save/load, an in-flight travel timer cancelled by a new chronicle, a pending part-four story callback cancelled by a new chronicle, an old intro card unable to overwrite a loaded zone, zone-load lock cleanup, Deep Breath recovery speed, the Lantern-Keeper cache reveal, every `RES.UI` method the game calls, boss defeat/wake cleanup, travel cancelling pending story/finale beats, and battle-side parity for Sustaining Hum's song cost, Scavenger's victory gold and Trailwise's item healing.
- **Optimization.** The renderer reuses draw wrappers, the view object, the shaft gradient, the smoke sprite and its draw array; the battle panel now skips rebuilding when its round/order/party/boss/log signature is unchanged. In the same browser sample, idle command-battle DOM mutations fell from 52 to 1 over 3 s and Oakhaven per-frame gradient objects fell from 123 to 109. Oakhaven's software-canvas frame rate stayed at about 41 FPS before and after, so the gain is fewer allocations and DOM writes, not a higher software-canvas cap.
- **Browser check.** Field wheel and cast, left click light, hold-heavy, right-click guard, touch guard and touch strike, and Tab lock-on all passed in the full browser. The desktop wheel and portrait 320×480, 360×540 and 360×640 touch geometry were inspected; the wheel sits above the touch bar, keeps the Songs button reachable, and hides the other touch buttons under the open wheel.

### M3.6 — Calling identity, story half

**Complete.** Six calling-specific solutions now appear in three main-story scenes, and four named field packs ask different tactical questions. No zone, dependency or external art was added.

- **The casing:** the Glass-Hand cuts the steam feed, so the golems' 65% steam phase becomes an open vent with no boss shield; the Quarry-Hand braces the lock, and one golem loses its first turn. Both are visible only to that calling at the falling-fifth choice.
- **The pumps:** the Cantor sings the eight remaining pump-men up the shaft and the Corsair rigs the cage for a second trip, bringing all twelve out instead of eight. Both choices set `aldric_names` and a distinct ending remembrance.
- **The mausoleum:** the Catalogue Clerk reads the office score and starts the Wearer fight with a 20-point shield on the line; the Penitent sets the lamps in glass-fire and starts the Wearer burning for 3 rounds at 6. Both choices appear before "Stand with her."
- **Encounter packs:** *The Bell and the Book* (Proctor marks a name for +25% damage taken; kill it first), *The Long Stair* (a bell Legionnaire swings twice on alternating rounds while a shieldmate holds the road; guard the first swing, and only a Quarry-Hand can brace both), *The Hush Choir* (two Quiets drain 12 voice each; sing before the room goes silent), and *The Greenroot Pincer* (two hound wings 291 px apart; approach one wing to pull it alone). The pack name and hint enter the battle log.
- **Story-scene safety:** Leave and Escape refuse to close a story card that still has a choice or continuation, so the new middle scenes cannot strand the chronicle; terminal cards still close. The casing solutions grant their 60 XP once, so re-opening the gate cannot farm them. Regression covers both paths.
- **Harness.** 74/74 checks passed at that close. Five new checks cover the six calling choices and their flags/effects, the four-pack tactic set and spawn counts, the marker, double-bell and Quiet mechanics, the story close guard and one-shot casing XP, and post-boss/mid-card reloads. The content validator now checks pack ids, zones, members, bounds and the four tactical questions.

### M3.7 — Difficulty and every-boss retry

**Complete.** M3's last two open contracts are now in, with no new zones, dependencies, or external art. No base damage number was tuned.

- **Difficulty:** Story, Standard and Hard are selectable in Options and stored with the device options, the chronicle save and the Chronicle Code. The authored matrix is Story enemy HP/damage ×0.8/×0.75 and boss HP/damage ×0.85/×0.8; Standard ×1; Hard enemy ×1.25/×1.2 and boss ×1.2/×1.25. Ordinary enemy and boss HP is set at spawn; damage is applied at contact; a setting changed while a room is already on screen is carried into the next contact rather than leaving that fight on the old numbers.
- **Retry:** A defeated boss stores its encounter group, boss kind and Lyra ally state. Both the battle result and the death screen offer a retry. The retry resets the same world enemies to their authored pools, restores the player's HP/voice/stamina and the companion, and starts the identical encounter without reloading the page. Non-boss defeats keep the old 1.7-second fall; a boss holds the result for 4.2 seconds, then the death screen keeps the retry available. Unbroken does not consume a boss party wipe into a field revive; resting at a lamp clears any stored retry.
- **Harness:** 76/76 checks pass. The difficulty check drives all three settings against a hound and all four boss starts, pinning ordinary HP/damage, boss HP/damage and the Steam Golems minion, then pins field damage at all three settings, a change made after a room spawned, and a Chronicle Code roundtrip. The retry check drives Aegis, the Steam Golems, the Weaver and the Wearer through defeat, the death transition and a fresh battle against the same world boss. The UI menu and death button are wired but were not pixel-reviewed in a browser; the Node harness covers the gameplay states and the UI methods exist.

### Next packet

**M3 exit gate — damage tuning and the human balance pass.** Review the tested difficulty and retry matrix, tune damage without changing the calling or difficulty contracts, and record M3's exit gate. No new zones, dependencies, or external art.

## M4 — Town life and side content

**Complete (3 December 2026).** No new zones, dependencies, callings, endings, named characters or external art were added. The packet is the M4 exit the roadmap asks for: a player who ignores the main story for an hour has something to do and something to remember.

- **Hourly crowd.** Oakhaven’s five ambient speakers — Reeve Sable, Hetty Bram, Hob the carter, Meg the fishwife and the porter — have routes for morning (5–11), afternoon (11–17), evening (17–21) and night (21–5). On each route change they walk to a new point, and each keeps three short lines that rotate in order when the player speaks to them. The hour comes from `G.world.tod` in 30-second real-time units, so the town changes through a normal day rather than standing still. `CROWD_ROUTES` is authored next to the zone data and the validator checks every bucket has at least two in-zone points.
- **Three new tasks, each with one choice and a play-changing reward.**
  - *The North Lamp* (`lamp`): Harrow asks for it as soon as you meet him, before the Rite, and again before he opens the gate; the Greening has put the gate-lamp out. Bettany will sell wax for 40 sovereigns, or Vosk will take 60 for a flask (or let you steal one at a −2 affinity cost); either lights the gate. Harrow pays 75 sovereigns and grants the Warden’s Charm (`lamp_ward`), which reveals hidden caches — six are in place and invisible without it, including new caches in Oakhaven and Depot. The harness checks all six with and without the charm, and Harrow’s waiting and lost states.
  - *The Quota Ledger* (`ledger`): Tobiah’s honest books, offered in Depot Three and still available after the Greening. Stealing them for the Synod pays 90 sovereigns and 90 XP (95 with the warrant it grants, +5% experience after that); writing them off for the quarry-men refuses the Synod’s payment, earns no boon, and costs a little Vosk regard. The choice is irreversible and the other reward never appears.
  - *The Hound at the Flume* (`hound`): Old Tam’s hound is old, deaf and full of static, and the hound-bed remains after the Greening. Driving it off is a no-boon memory of the old pack. Sitting with it instead is the one reward (`hound_calm`): 90 XP, and the next hound that winds up holds 25% longer before it strikes. The hound-bed is a new interaction in the Reach; the choice happens in the story card before the hound is ever a battle enemy.
- **Earlier task repair.** Rooke and Orla no longer finish *A Dead Boy’s Boots* early. Orla takes the boots, hands over 8 sovereigns and tells you to see Rooke; the task closes at Rooke, who pays 60 XP. Rooke now hears the sap list instead of resolving it himself; the task closes when he has heard what happened. The Greening sets `closed` on `reed`, `tomas`, `bees` and `lamp` instead of marking them `done`; closed tasks show in the journal as lost under the Greening and cannot be advanced or restarted. A Part Three save closes unfinished Oakhaven tasks on load.
- **One journal.** `journalList()` returns the chronicle first, then every task, grouped as “The main chronicle” and “Tasks”, with kept and lost counts, the Greening’s closure note and its stage objective. The journal recap still leads the page.
- **Harness.** 89/89 checks pass. New checks cover the boots 0→1→done hand-off and the sap 0→1→done hand-off, the lamp offered before the Rite and its waiting/lost states, both the 40-sovereign wax and 60-sovereign or stolen oil, all six caches with and without the charm, the ledger’s 90 sovereigns and 95 XP with its warrant, its no-boon write-off and one Vosk regard, and the hound’s story choice, calm wind-up (90 XP), save/load restoration and no-boon drive-off, the three pre-start side markers, the Ledger and Hound staying available after Part Three, and a Part Three restore leaving the stored save, zone, world time/day, codex and unlocks alone. They also pin the Greening close, the chronicle-first order and Oakhaven’s four crowd buckets, hour line and ordered repeats. The content validator now checks quest starts and `CROWD_ROUTES`; the graph is 11 quests over 203 dialogue nodes.
- **Limitation.** The journal grouping, closed styling and “Look into the hound-bed” prompt were checked by syntax and API only; the browser page and the journal layout were not pixel-reviewed in this pass.

## Definition-of-done status

- [x] validator passes
- [x] fresh chronicle reaches the Book One ending (API-driven proof)
- [x] all three canon side quests proven, including both Ada paths (API-driven browser tests in the M2.2 pass)
- [x] v1 save migrates
- [x] each of the four bosses has a distinct phase and answer
- [x] phone viewport usable in DOM checks
- [x] co-op reported as pass, blocked, or failed with evidence — transport/pack/reconnect/guard pass; attack/ability/song effects pass but their host log lines fail; guest view-only path updated; public test script added and run; it fails only the three host-log checks
- [x] `NIGHT-REPORT.md` complete
- [x] no push or deployment happened (the later M3 close-out was merged into local main)
