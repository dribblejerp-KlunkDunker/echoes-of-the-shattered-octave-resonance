# Resonance — Overnight Roadmap

**Status:** 3 December 2026 — Night One and Night Two complete; M3.1–M3.7 complete, including the calling-identity story half, its encounter packs, the difficulty matrix and the no-reload boss retry; M4 town life complete.
**Scope:** `fresh-clone-final` only. The classic game and every other worktree are out of scope.
**Current milestone:** M3 — Combat and callings 2.0. **Next packet:** M3 exit gate — damage tuning and the human balance pass.
**Next target:** review the tested Story / Standard / Hard matrix and every-boss retry, then tune damage without changing the contracts.

This is both the product roadmap and the operator brief for an overnight build session. Night One is written to be **decision-complete**: a builder should be able to run packets 0–9 in order without asking the owner a question.

> This document does not execute itself. It is the brief for an agent session that has been given the night. See **Start prompt** at the end.

---

## Where Resonance stands

The game is a static HTML/CSS/JavaScript app with no build step and no package manager.

- **World:** Oakhaven, the Reach, Depot Three, the Root-vault, Whisper-Grove, the Deep Woods, the Mausoleum of Chords, and Greenroot's optional Deep Grove.
- **Main story:** the 18-stage Book One Chronicle, *The Rite*, in four parts: the Rite, the Greening, the Forgetting, and Coda.
- **Side quests:** *A Reed for Pellow*, *The Ringing Wood*, *Telling the Bees*, plus the four earlier Resonance quests.
- **Character:** six callings, songs, crafting, companions, turn-based battles.
- **Endings:** four, including the Book One ending.
- **Multiplayer:** host/guest co-op over the bundled PeerJS transport.
- **Current risk:** the content graph, route, and save checks are automated, but 100% render-scale performance and human balance/audio review remain open. The Book One work is committed on the feature branch and merged into local main.

The worktree contains the committed story, rendering, and documentation work. **Preserve all of it.** Never reset, checkout, clean, or discard the worktree during a session.

---

## North star

> A stranger can open Resonance, choose a calling, and finish Book One in one sitting without a guide, a softlock, or a console error — on a laptop and a phone.

Night One serves that sentence. It does **not** add Book Two, new zones, or a new art direction.

---

## Release gates

These are the gates for the Book One release candidate.

| Gate | What must be true |
|---|---|
| Finishable | Every one of the 18 Chronicle stages is reachable in order, and the Book One ending fires. |
| No softlocks | A player who closes a dialogue, leaves a zone, or declines a quest can always get back to the next step. |
| Side quests | All three canon side quests can be completed before the Greening, including both Ada note paths. |
| Saves | A v1 save loads without losing quests, flags, inventory, or position; an unknown flag cannot crash the game. |
| Stability | No uncaught exception in a normal start-to-ending run. |
| Performance | 60 FPS target at 100% render scale; adaptive resolution is available opt-in, with no regression from the current measured baseline. |
| Phone | The game is playable at 360×640 with touch controls and no clipped dialogue choices. |
| Co-op | Host and guest can enter the same battle and recover from a dropped link, or the limitation is reported honestly. |
| Release hygiene | README status, controls, known issues, and credits match the build. |

---

## How Night One is ordered

The order is deliberate:

1. **Prove the baseline before changing it.**
2. **Make the content graph machine-checkable.**
3. **Make saves safe.**
4. **Prove the story route.**
5. **Give the four bosses a reason to be different.**
6. **Measure before optimizing.**
7. **Make the phone and keyboard paths usable.**
8. **Check co-op.**
9. **Write the morning report.**

Nothing in Night One requires a new asset, a new library, or a lore ruling.

---

## Night One work queue

Total estimate: **7.5–8.5 hours**, including verification and the report.

| # | Packet | Time | Output |
|---:|---|---:|---|
| 0 | Baseline and safety | 20m | `NIGHT-REPORT.md` opened; checks recorded |
| 1 | Content graph validator | 60m | `tools/resonance/validate.mjs` |
| 2 | Save versioning and migration | 50m | v2 save + v1 migration proof |
| 3 | Chronicle route proof | 60m | route matrix + guardrail fixes |
| 4 | Main-story continuity | 60m | Part Three/Four camp beats, recaps, companion state |
| 5 | Boss identity | 75m | four distinct boss phases/mechanics |
| 6 | Performance measurement | 45m | before/after table; one targeted fix |
| 7 | Accessibility and phone pass | 45m | focus, labels, text scale, touch targets |
| 8 | Co-op smoke test | 30m | host/guest/battle/reconnect report |
| 9 | Release hygiene and morning report | 30m | README notes, screenshots, `NIGHT-REPORT.md` |

If the session is ahead of schedule, start **M2.2 — side-quest parity** (under M2 below). If it is behind, drop packet 8 first, then packet 7. Never drop packet 0, 1, 2, or 9.

---

### Packet 0 — Baseline and safety (20m)

**Do**
- Record `git status --short` and `git diff --stat` in `NIGHT-REPORT.md`.
- Confirm the current dev server answers on `http://127.0.0.1:3000/`.
- Run `node --check` on every file in `js/resonance/`.
- Run `git diff --check`.
- Take one screenshot of Oakhaven and one of a battle.
- List every existing console error. The preview host currently returns 403 for `manifest.webmanifest` even though the file exists; record it and do not chase it unless it breaks play.

**Done when**
- The baseline is written down and the game still boots.
- No existing work has been reverted.

**Do not**
- Do not commit, push, merge, deploy, reset, clean, or checkout over the working tree.
- Do not touch `.playthrough`, `.look-check`, `fresh-clone-verify`, or another chat's folder.

---

### Packet 1 — Content graph validator (60m)

Create a dev-only Node script at `tools/resonance/validate.mjs`. It must load `js/resonance/content.js` in a sandbox with a `window`/`RES` shim and fail with a non-zero exit code on any broken reference.

Check at minimum:

- every dialogue tree's `start(g)` return value is a node in that tree;
- every `to` and `next` in every dialogue node resolves inside its own tree;
- every `NPCS[*].tree` resolves to a dialogue tree;
- every `QUESTS[*]` has at least one stage and no stage gap used by code;
- every `GATES[*].to` is a zone, and every `SPAWNS[*].zone` is a zone;
- every `SPAWNS[*].type` is an enemy;
- every `SKEPS`/`BOSS_GATE`/`AEGIS`/`PRESS`/`WEAVER`/`TOMBS`/`SILK`/`VALVE`/`LIFTTANK` zone is a zone;
- every `ENDINGS` key used by `endGame` exists;
- every item id handed out by a quest/reward exists in `ITEMS`;
- no duplicate quest id or dialogue node id silently overwrites another.

**Done when**
- `node tools/resonance/validate.mjs` exits 0 on the current content.
- The script is proven to catch an intentional broken `to` (temporarily break a copy, not the game file).
- The exact command and output are in the report.

This packet is the safety net for every later content edit.

---

### Packet 2 — Save versioning and migration (50m)

Current saves use `octave.resonance.save.v1` and have no version field.

**Do**
- Add `version: 2` to `serialize()`.
- Make `restore()` accept both v1 and v2.
- Preserve: `quests`, `flags`, `inv`, `equip`, `skills`, `unlocked`, `world`, `lastLamp`, `companion`, `pendingStory`, `pendingFinale`, `boss_kind`, `sideq_closed`, `bees_told`.
- Clamp a quest stage to `0 … stages.length - 1`; never let a future or missing stage break the HUD.
- Treat unknown flags as data, never as booleans that crash a branch.
- Keep the save key unchanged so existing browser saves are found.
- Add a small migration note in `renderSave()` or the README: v1 saves continue.

**Proof**
- Export a current save, load it, finish a quest stage, save, reload, and confirm the stage and inventory survive.
- Hand-edit a temporary copy to remove `version` and a few new flags; confirm it still loads.
- Confirm a guest's save is not overwritten by the host's world.

**Done when**
- The old save and a synthetic v1 save both reach gameplay.
- The report contains the exact save keys and the migration result.

---

### Packet 3 — Chronicle route proof (60m)

Build a route matrix for all 18 stages: stage → trigger → zone → required flag/item → next stage.

**Do**
- Walk the story from a fresh chronicle to the Book One ending.
- For every stage, record the first place the player is told to go and the exact interaction that advances it.
- Add directional hints where a stage can strand a player:
  - `tryBoss` before stage 5, and after `golems_down`.
  - `tryAegis` before and after the Aegis.
  - `takePress` before and after the press.
  - `tryWeaver` before and after the Weaver.
  - `takeSilk`, `takeValve`, `patchTank`, `ringTombs` before their prerequisites.
  - Vane after the tombs are rung but before the Mausoleum opens.
- Remove or wire the unused `catacombs` story node; it must not be a dead end.
- Confirm every `stageQuest('mq', n)` target exists and the HUD displays the intended objective.

**Done when**
- The route matrix is in `NIGHT-REPORT.md`.
- A fresh run reaches the Book One ending without editing localStorage.
- No stage can be skipped by closing a dialogue.

---

### Packet 4 — Main-story continuity (60m)

The story is complete, but Part Three and Part Four need to feel like the same journey.

**Do**
- Add short camp/arrival beats in Whisper-Grove and the Deep Woods that acknowledge the party: Lyra, Kaelen, Vane, Tobiah, Mags.
- Add a one-screen “story so far” recap at the start of Part Three and Part Four. Keep it to five lines and use the existing journal styling.
- Make companion state deliberate: Kaelen travels through Part One; Part Three and Four have the camp, not a silent empty slot.
- Make the ending's epilogue reflect at least the obvious choices already tracked (`sang_fifth`, `aldric_names`, `press_taken`, `choir_open`, side quests done).
- Do not add new named characters or new lore. Use the people already in the camp.

**Done when**
- Every part transition has an arrival beat and a recap.
- The final screen can name at least three things the player did.
- No new dialogue node is orphaned; the validator from Packet 1 passes.

---

### Packet 5 — Boss identity (75m)

The four bosses currently share too much of one silhouette. Make each one ask a different question without adding new art.

| Boss | Question | Reuse |
|---|---|---|
| Steam Golems | Can you hold a room while it fills with steam? | two golems, vent/guard phases |
| Aegis Sentinel | Do you fight the guard or answer the hymn? | Aegis existing model, Hymn 9 text |
| Phantom Weaver | Can you cut the threads before the voices answer? | Weaver existing model, Hollow adds |
| The Wearer | Can you keep the coda alive through the second voice? | Wearer existing model, phase 2 at half health |

**Do**
- Give each boss one telegraphed phase change with a clear line in the battle log.
- Give each boss one mechanical answer that is not “attack harder”: guard, hymn/voice, cut/add control, or keep-Lyra-alive pressure.
- Keep the existing turn-based engine. Do not add a new combat system.
- Rebalance only within ±15% of current HP/damage; record the numbers.

**Done when**
- Each fight produces a different battle-log opening and phase-two line.
- A level-appropriate party can win without consumable spam, and cannot win by guarding forever.
- The report lists each boss's phase trigger and the intended answer.

---

### Packet 6 — Performance measurement (45m)

The current measured baseline is roughly 30 FPS at 100% canvas scale in Oakhaven on the Cloud software canvas, rising to about 54–59 FPS at 0.6–0.7×. Battle was about 33 FPS. Those numbers are the reference.

**Do**
- Re-measure Oakhaven, Whisper-Grove, and one boss battle at 100%, 0.7×, and adaptive.
- Record frame time, not just FPS.
- Fix only the largest measured cost. Prefer culling, cached sprites, or draw-call reduction over a new renderer.
- Keep the 60 FPS cap and the opt-in adaptive-resolution path.
- Add a “Reduced motion” option if it is still missing; it should disable shake, bloom pulses, and large camera moves.

**Done when**
- Before/after numbers are in the report.
- The change is a measured improvement, not a claimed one.
- No visual feature is removed to get the number.

---

### Packet 7 — Accessibility and phone pass (45m)

**Do**
- Check every interactive element for a visible keyboard focus state.
- Add `aria-label`s or visible text for icon-only buttons.
- Make touch targets at least 44×44 px.
- Check 360×640: dialogue choices, battle commands, journal, map, and options must not clip.
- Add a text-size option (100 / 115 / 130%) if the CSS can support it without a redesign. If not, report why.
- Respect `prefers-reduced-motion` as the default state for the new option.
- Add a canvas fallback sentence for screen readers: “Resonance is a visual game; the journal and dialogue are readable below.”

**Done when**
- The game is playable at 360×640 with touch.
- Tab order is sane from title to creation to play.
- The report lists what was checked and what could not be checked without a phone.

---

### Packet 8 — Co-op smoke test (30m)

**Do**
- Host and join from two tabs on the same device.
- Confirm the guest appears in the host's world, both enter one battle, the guest's pack is not overwritten, and a dropped link recovers.
- If the public PeerJS broker is unreachable, record the exact failure and stop. Do not rewrite the transport.
- Do not change co-op unless a regression is proven.

**Done when**
- The report says “pass,” “blocked by broker,” or “failed with this error.”
- No unverified claim that co-op works.

---

### Packet 9 — Release hygiene and morning report (30m)

**Do**
- Write `NIGHT-REPORT.md` with:
  - packets completed and skipped;
  - files changed;
  - exact checks and their exit status;
  - before/after performance table;
  - screenshots;
  - known failures and why;
  - the next packet.
- Update `README.md` only where the build's status, controls, or known issues are now wrong.
- Keep the lore index and credits accurate.
- Do not push, merge, deploy, or open a pull request unless the owner explicitly authorized it.

**Done when**
- A person can read the report in two minutes and know whether the game is closer to release.
- The worktree is left with every change intact.

---

## Defaults — so the night needs no input

Use these whenever a decision is missing.

1. **Lore:** keep the text already in `content.js`; if something must be invented, mark it `[PROPOSED]` in the report. Do not reopen a settled ruling.
2. **Scope:** no new zones, no Book Two, no new calling, no new ending.
3. **Art:** draw with the existing code primitives in `paint.js`; no external images, fonts, or audio.
4. **Dependencies:** none. Vanilla JavaScript only.
5. **Combat:** keep the turn-based engine; change numbers only within ±15%.
6. **UI:** keep the current visual language; fix usability, do not redesign.
7. **Saves:** never delete a save to make a test pass.
8. **Git:** do not push, merge, deploy, reset, or clean. Keep the worktree and write patches if a checkpoint is needed.
9. **Blocked:** if a packet is blocked for 20 minutes, skip it, write the blocker in `NIGHT-REPORT.md`, and move on.
10. **Uncertainty:** choose the least invasive option that preserves the current game, and record the choice.

---

## Stop conditions

Stop the whole run and write the report if any of these happen:

- the game cannot boot from a clean page;
- a save is corrupted or deleted by the change;
- a packet causes more than three unrelated failing checks;
- the only way forward is a new dependency, a new zone, or a lore ruling;
- the worktree contains changes you did not make and cannot identify.

Do not “fix” a stop condition by weakening a check, hiding an error, or deleting a save.

---

## Definition of done for Night One

Night One is done when:

- [ ] the validator passes;
- [ ] a fresh chronicle reaches the Book One ending;
- [ ] all three canon side quests are proven, including both Ada paths;
- [ ] a v1 save migrates;
- [ ] each of the four bosses has a distinct phase and answer;
- [ ] the phone viewport is usable;
- [ ] co-op is reported as pass, blocked, or failed with evidence;
- [ ] `NIGHT-REPORT.md` is complete;
- [ ] no push, merge, or deployment happened.

---

## After Night One

These are the next milestones, in order. Do not start one before the previous milestone's gate is green.

### M1 — Book One release candidate (Night One)

The queue above. Exit: every release gate either passes or is explicitly waived with a reason.

### M2 — Book One definitive (Night Two)

Make the existing book feel authored rather than adapted.

**Night Two queue**

| # | Packet | Output | Status |
|---:|---|---|---|
| 0 | Canon-spine checkpoint | Re-run validator, Book One route, and old-save migration against the split zones | done |
| 1 | **M2.1 — Visual identity by zone** | Root-vault brass-and-root glass, Deep Woods silver willow, Mausoleum violet hush-lamps and drifting motes; the five older zones already carry their identities | done |
| 2 | **M2.2 — Side-quest parity** | Tomas’s three approaches and hound interruption; Ada’s late Kaelen path; the bees’ noise threshold | done |
| 3 | **M2.3 — Camp life** | Short evolving lines for Lyra, Kaelen, Vane, Tobiah, and Mags in Parts Three and Four | done |
| 4 | **M2.4 — Codex and journal** | Story-order codex unlocks; one journal recap per part | done |
| 5 | **M2.5 — Audio pass** | One ambient bed per zone, one battle layer, one boss sting; keep the generative score | done |
| 6 | Close-out | Final checks, release notes, and the next packet in `NIGHT-REPORT.md` | done |

- **Visual identity by zone:** Oakhaven’s lamplit timber, the Reach’s wet green, Depot Three’s brass and steam, the Root-vault’s brass-and-root glass, Whisper-Grove’s lilac water, the Deep Woods’ silver willow, the Mausoleum’s violet hush-lamps. Use palette, weather, props, and transitions already supported by `paint.js` and `world2d.js`.
- **Side-quest parity:** Tomas gets the three canonical approaches (wool, wind, drawn-off hounds) and the hound interruption; Ada’s late Kaelen path is always available; the bees’ murmur has a real noise threshold.
- **Camp life:** Lyra, Kaelen, Vane, Tobiah, and Mags have short evolving lines in Part Three and Four. The table now has early/mid/late phases per part and cycles all five speakers in the camp zone.
- **Codex and journal:** the Book One codex entries unlock in story order (17 main beats across 24 ordered entries, with side roads unlocking where they are met); the journal has one recap per part. Codex progress is saved separately from zone discovery and migrates from older saves.
- **Audio pass:** one ambient bed per zone (filtered wind plus a zone-tuned pad), one battle pulse layer, and a three-note boss sting, all under the existing generative score. No audio asset or dependency was added.
- **Close-out:** final checks pass (validator, all runtime syntax, 18/18 harness, whitespace); release notes are in `RELEASE-NOTES.md`. Release candidate remains **no** because 100% render scale is below 60 FPS and the audio mix has not had a human audition.

Exit: a player can describe each of the eight zones by its look and sound, and all three side quests have their book mechanics.

### M3 — Combat and callings 2.0 (Nights Three–Four)

**Baseline audit:** complete. [`M3-COMBAT-AUDIT.md`](M3-COMBAT-AUDIT.md) records the six level-1 stat lines, current abilities and passives, a shared three-hound encounter, boss HP/phase behavior and the guard formulas. It found that five of six abilities share one resolver, Blade's Glass Cut is a no-op, most printed passives are not implemented, and the battle builder flattened every level-1 boss to 542 HP. That clamp has since been removed, so boss pools are 560–880 again.

**M3.1 contract repair:** complete. Glass Cut now targets and damages; every calling has its own ability id, target step, voice cost and turns of rest; the Corsair carries a real Boarding Pistol; the Weaver's thread phase raises a shield; stagger costs a turn; Iron Guard absorbs two hits; Cantor's Grace soaks damage; off-hand DEF counts; the Cantor and Glass-Hand passives work in command battle. No base damage number was tuned. The five contracts still owed at M3.1 are now closed: Quick Hands, The Ledger, the glass-fire burn, Load-Bearing, the field/command guard split, weapon speed and field-side Iron Guard "one heavy blow". See the audit's M3.2 section for the mechanics and the encounter matrix. The calling-specific story solutions and encounter packs are complete in M3.6; the difficulty option and every-boss retry are complete in M3.7.

- **M3.2 calling mechanics:** complete — the four remaining printed passives now have runtime mechanics, guard/DEF are documented per surface, weapon speed drives the field swing, and the harness simulates all six callings against the same hound pack.
- **M3.3 Song-path completion:** complete — Resonant Chord echoes songs at half strength, Voice of the Narrow quiets field detection and diverts command targeting, Cantor's Grace shields both surfaces, and Unison mends or wards the companion.
- **M3.4 Level 60 and branching callings:** complete — the cap is 60, the three paths hold 39 nodes with 12 mutually exclusive fork choices, and tiers cost 1/2/4/5. A full route costs 66 and the complete tree 105, so 60/61 points cannot unlock everything. Each calling prints a role, strength, weakness and party aura, and those auras act in the battle line.
- **M3.5 Whole-app audit and optimization:** complete — field mouse/Tab/Q and touch controls now match the printed cards, the song wheel works, Chronicle Code imports are sanitized, new/loaded games cancel travel and clear transient state, companion wait, HP/voice/shield and Breath/Lamp survive a roundtrip, pending timers and the intro card are cancelled, Lantern-Keeper reveals hidden caches, the bench, notice, sap list and boss bar have real UI owners, and the renderer/UI skip redundant allocation and DOM work. Battle-side parity checks pin Sustaining Hum's song cost, Scavenger's victory gold and Trailwise's item healing. The suite was 69/69 at that close.
- **M3.6 Calling identity, story half:** complete — Blade cuts the casing steam feed, Quarry braces the lock, Cantor sings the pump-men up the shaft, Corsair rigs the cage winch, Catalogue Clerk reads the office score, and Penitent sets the lamps in glass-fire. Four named field packs ask for target priority, guarding, song timing and positioning; the marker, double bell, voice-draining Quiet and split pincer are real command-battle or approach mechanics; story choices cannot be dismissed into a dead end and reloading resumes queued or open story cards. The suite was 74/74 at that close.
- **M3.7 Difficulty and every-boss retry:** complete — Story, Standard and Hard are device options and are saved in the chronicle and Chronicle Code. Story uses enemy HP/damage ×0.8/×0.75 and boss HP/damage ×0.85/×0.8; Standard is ×1; Hard uses enemy ×1.25/×1.2 and boss ×1.2/×1.25. HP is authored at spawn (ordinary and boss), damage is applied at contact, and a difficulty change carries into a room already on screen. A boss defeat freezes the same world encounter, restores the player and companion, and starts the identical fight from both the battle result and death screen without a reload. The suite is 76/76.
- One real mechanical identity per calling, not only stat differences — complete across M3.2–M3.6.
- One calling-specific solution in at least three main-story scenes — complete in M3.6 (six solutions across casing, pumps and mausoleum).
- Enemy packs that ask for guarding, positioning, song timing, or target priority — complete in M3.6 (four packs).
- A difficulty option (Story / Standard / Hard) with tested numbers — complete in M3.7; the harness checks every enemy/boss pair at all three settings.
- A defeat/retry path at every boss that does not require a reload — complete in M3.7; the harness drives all four bosses through death and back into the same encounter.

Exit: two players of different callings describe the combat differently.

### M4 — Town life and side content (Night Five)

**Complete (3 December 2026).** No new zone, dependency, calling, ending, named character or external art.

- [x] Oakhaven’s crowd has routes by hour and short, repeatable lines. Five speakers walk morning (5–11), afternoon (11–17), evening (17–21) and night (21–5) routes, and each rotates three short lines. The hour comes from `G.world.tod`.
- [x] Three to five new side quests in the existing zones, each with one choice and one reward that changes play. *The North Lamp* is offered by Harrow before the Rite and lights the North Gate with wax (40 sovereigns) or Consortium oil (60 sovereigns, or a stolen flask at −2 Vosk affinity), then opens six hidden caches through the Warden’s Charm; Harrow pays 75 sovereigns. *The Quota Ledger* pays 90 sovereigns and 90 XP (95 with the warrant it grants, +5% XP after that); writing it off for the quarry-men refuses the Synod’s payment, earns no boon, and costs a little Vosk regard. *The Hound at the Flume* is a story choice at a new hound-bed: driving it off is a no-boon memory; sitting with it is the one reward — 90 XP, and the next hound that winds up holds 25% longer.
- [x] The four earlier Resonance quests are folded into the same journal presentation as the canon three. `journalList()` returns the Chronicle first, then all tasks; the journal groups them as “The main chronicle” and “Tasks” with kept and lost counts. The Greening closes the four Oakhaven tasks as lost instead of completing them, and Rooke and Orla no longer finish the boots or sap early.
- [x] No new zone. The only new interaction is the hound-bed in the existing Reach; the Ledger and Hound stay available after the Greening, and the Lamp is offered before it.

Exit: a player who ignores the main story for an hour still has something to do and something to remember. The harness is 89/89; the journal UI was syntax- and API-checked but not pixel-reviewed.

### M5 — Phone, accessibility, and co-op (Night Six)

- A real phone pass at 360×640 and 390×844.
- Full keyboard navigation; screen-reader labels; text scale; reduced motion.
- Co-op tested on two real devices, including a reconnect and a battle.
- An offline/PWA check: the game opens after the first load, and a save survives.

Exit: the release gates hold on a phone and on two devices.

### M6 — Book Two: The Dawning Heights (Night Seven onward)

Only after M1–M5.

- Read the Book Two source and the existing Phase 92–97 records.
- Build one new zone at a time, with the same validator, route proof, save test, and performance budget as Book One.
- New callings, enemies, and songs only where the book requires them.
- Every new line gets a source or a `[PROPOSED]` mark.

Exit: Book Two has its own beginning, middle, end, and one thing players will describe to a friend.

---

## Backlog (deliberately not scheduled)

These are real, but they are not overnight work:

- full controller support;
- localization beyond the existing archive;
- a public content editor;
- a second co-op mode;
- a Book One “director’s commentary” codex;
- Steam/desktop packaging;
- speedrun and accessibility certification.

---

## Start prompt — Night Two (completed)

This brief is retained as the record of the Night Two session. For the next session, use the M3 next packet in `NIGHT-REPORT.md`.

Paste this into a fresh agent session. It is written so the session should not need another decision from the owner.

```text
You are the Night Two builder for Resonance, in this repository's fresh-clone-final folder.

Read RESONANCE-ROADMAP.md in full first. M1 is complete and M2.1 is done. Start at M2.2 — side-quest parity — then continue M2.3 to M2.5 and the close-out. This is a decision-complete brief: do not ask the owner questions; use the Defaults section.

Rules:
- Work only in fresh-clone-final. Never touch the classic game, fresh-clone-verify, or another chat.
- Preserve the existing uncommitted work. Never reset, clean, checkout over, or discard it.
- No new dependencies, zones, callings, endings, or external art.
- After every packet, run node tools/resonance/validate.mjs, node --check on every changed js/resonance file, and git diff --check. Re-run the Book One route after any map, trigger, or save change.
- Keep NIGHT-REPORT.md current with checks, results, and blockers.
- If blocked for 20 minutes, skip the packet, record why, and continue.
- Do not push, merge, deploy, reset, or clean. Do not create a pull request.
- At the end, leave the worktree intact and give the owner a short report with the next packet.

Start with M2.2. Work until the M2 queue is complete or a Stop condition is met.
```

---

## Morning report template

```markdown
# Resonance — Night One report

## Result
- Packets completed:
- Packets skipped:
- Release candidate ready: yes / no

## Checks
| Check | Command | Result |
|---|---|---|
| Content graph | `node tools/resonance/validate.mjs` | |
| Syntax | `node --check js/resonance/*.js` | |
| Whitespace | `git diff --check` | |
| Story route | fresh chronicle to Book One ending | |
| Side quests | Ada (Tam + Kaelen), Tomas, Bees | |
| Save migration | v1 → v2 | |
| Phone | 360×640 | |
| Co-op | host/guest/battle/reconnect | |

## Performance
| Scene | Scale | Before | After |
|---|---:|---:|---:|

## Files changed
-

## Known failures
- No damage-tuning pass has been made. M3.7 proves the difficulty and retry contracts, not a win-rate or human balance verdict.

## Next packet
**M3 exit gate — damage tuning and the human balance pass.** Review the tested matrix, tune damage without changing the calling or difficulty contracts, and record M3's exit gate. No new zones, dependencies, or external art.
```
