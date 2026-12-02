# M3 — Combat and callings baseline audit

**Date:** 29 November 2026
**Build:** `fresh-clone-final`, after the M2 close-out
**Scope:** baseline audit plus the M3.1 contract repair, M3.2 owed-contract completion and the later M3.3–M3.7 passes recorded at the end. No damage tuning, no new zones or assets. The overnight work was committed on the feature branch and merged into local main at close-out.
**Revision:** M3.1 contract repair, the M3.2 owed-contract completion, the M3.3 Song-path completion, the M3.4 level-60 branching pass, the M3.5 audit repairs, the M3.6 calling-identity pass, and the M3.7 difficulty/retry pass applied (see [M3.1 outcome](#m31--contract-repair-outcome), [M3.2 completion](#m32--owed-contract-completion), [M3.3 completion](#m33--song-path-completion), [M3.4 progression](#m34--level-60-branching-paths-and-calling-roles) and [M3.7](#m37--difficulty-and-every-boss-retry)); boss HP pools are distinct and the harness is at 76/76.

## Verdict

The six callings have distinct health, voice, stamina, gear and speed lines, but they do **not** yet have distinct combat kits.

- Five of six battle ability buttons use the same damage resolver; only the Cantor's Tending Chorus has a different effect.
- The Glass-Hand's Glass Cut is currently a no-op: the command path does not pass it a target, so it logs the ability and deals no damage.
- Battle abilities have no voice, stamina, cooldown or once-per-fight cost. The generic “ability” is a free 2.2× attack.
- Field combat and command battle use different damage, defence, guard and skill rules. Several calling skills work in only one of the two.
- No calling passive is implemented as a passive. Some overlap exists because a calling starts with a related skill, but the printed passive text is not the source of the behaviour.
- Every boss used to be clamped to `500 + level × 42` HP by `startBattle()`, flattening all four to 542 HP at level 1. The clamp has been removed; each boss now enters with its own authored, level-scaled pool (560–880 at level 1).
- At audit time the regression harness proved only route and save reachability and boss battle HP. M3.1 added deterministic battle-move checks (targeting, costs, guard, stagger, phases); M3.2 adds a six-calling whole-encounter simulation, but its outcomes are still not a balance verdict.

Do not rebalance the six callings until the ability, passive and boss contracts below are repaired.

## Level-1 calling baseline

Live values from a fresh chronicle per calling. Battle ATK is `round(weapon damage × 1.35 + level × 2.4)`; battle DEF is the armour's `def`; battle SPD is `round(86 + calling speed × 24)`.

| Calling | HP | Voice | Stamina | Field speed | Weapon damage / reach | Armour DEF | Battle ATK / DEF / SPD | Free starting skill | Level-1 songs |
|---|---:|---:|---:|---:|---|---:|---|---|---|
| Glass-Hand (`blade`) | 120 | 30 | 100 | 1.00 | Short Sword 15 / 62 | 9 | 23 / 9 / 110 | Keen Edge | — |
| Cantor (`cantor`) | 92 | 80 | 90 | 1.00 | Carder's Knife 10 / 48 | 6 | 16 / 6 / 110 | Tending Note | Tending Note |
| Corsair (`corsair`) | 104 | 34 | 112 | 1.08 | `pistol` — **no item exists**; falls back to Short Sword 15 / 62 | 9 | 23 / 9 / 112 | Nine Lives | — |
| Catalogue Clerk (`archivist`) | 88 | 60 | 92 | 1.02 | Carder's Knife 10 / 48 | 3 | 16 / 3 / 110 | Read the Name | Read the Name |
| Flambeau Penitent (`penitent`) | 138 | 46 | 96 | 0.94 | Bell-Bronze Mace 26 / 66 | 18 | 38 / 18 / 109 | Iron Guard | — |
| Quarry-Hand (`quarry`) | 156 | 22 | 124 | 0.96 | Steam-Maul 34 / 80 | 15 | 48 / 15 / 109 | Second Wind | — |

Notes:

- The Corsair's starting `weapon: 'pistol'` has no `C.ITEMS.pistol` definition. `weaponDef()` silently returns the Short Sword. The live battle line therefore showed “Short Sword, 15 damage” for a Corsair.
- Weapon `speed` values are not used by either combat surface. Field swing duration is fixed at 0.42 s light / 0.82 s heavy; battle turn order uses calling speed only.
- An equipped off-hand buckler contributes no DEF: `armorDef()` reads only the body/head armour, and `makePartyMember()` stores only that DEF.
- The free starting skills do not equally affect combat: Keen Edge affects field light attacks and battle attacks; Tending Note and Read the Name unlock songs; Nine Lives, Iron Guard and Second Wind affect field stamina/dodge/guard only.

## Battle abilities as implemented

At audit time the `ABILITY` table gave each calling a name and icon but the resolver was shared. M3.1 gives each calling its own id, target step and costs (see the outcome section).

| Calling | Button | Runtime effect at level 1 | Cost / cooldown | Current problem |
|---|---|---|---|---|
| Glass-Hand | Glass Cut | **0 damage.** Logs “uses Glass Cut.” | None | `battleCommand()` only routes a target for `dissonant_slash`; the generic resolver needs `act.target` and returns. |
| Cantor | Tending Chorus | Heals every living party member for `26 + 2 × level` = **28**. | None | Free, uncapped group heal. It competes with the 32-point Tending Note song but costs no voice. |
| Corsair | Riposte | Generic single-target damage: `ATK × 2.2` = **51** raw. | None | No reaction, counter or riposte trigger. |
| Catalogue Clerk | Read the Name | Same generic damage: **35** raw. | None | Not the Read the Name song; no stagger, name or lore effect. |
| Flambeau Penitent | Glass-Fire | Same generic damage: **84** raw. | None | No burn, no Hush defence; the name describes an effect that does not exist. |
| Quarry-Hand | Quarry Blow | Same generic damage: **106** raw. | None | No guard break, poise or positioning effect. |

The generic ability branch is:

```js
battleDamage(t, a.atk * 2.2, true);
t.stagger = 1;
```

`battleDamage()` does not use the `crit` flag as a multiplier. At audit time the command turn loop never read `target.stagger`; M3.1 makes a stagger cost the actor its turn.

Live confirmation: a command-mode Glass Cut left the same hound at 70 HP; Tending Chorus moved the Cantor from 50 to 78 HP; Riposte, Read the Name, Glass-Fire and Quarry Blow dealt 51, 35, 84 and 106 raw respectively (the two highest killed the 70 HP hound, so their observed damage capped at 70).

## Representative encounter

**Shared calibration encounter:** the first Reach hound-bed, **3 × Cacophony Hound**, at level 1, with the calling's starting gear, no companion and no consumables.

Why this encounter: it is the earliest repeatable fight and it exercises single-target damage, incoming pressure, guard timing and healing. Using the same pack for all six callings makes the first comparison like-for-like; it does not yet test a calling-specific answer.

Enemy stats from the live battle:

| Enemy | HP each | ATK | DEF | SPD |
|---|---:|---:|---:|---:|
| Cacophony Hound ×3 | 70 (210 total) | 11 | 4 | 99 |

Damage assumptions for the table: `rand = 1.0`, no critical, no guard except the guard column. Basic damage is `ATK − hound DEF/2`, with the Glass-Hand's Keen Edge +12% battle bonus. Raw ability damage is `ATK × 2.2`; Cantor's ability is a heal instead. Incoming is a hound's `11 × 1.2 − DEF × 0.55`; guarded is that value × 0.42. Actual basic hits vary by ±10% and critical 10% for 1.65×.

| Calling | Basic vs hound | Basic hits to kill one | Ability raw | Ability hits to kill one | Incoming per hound | Guarded per hound |
|---|---:|---:|---:|---:|---:|---:|
| Glass-Hand | 23.5 | 3 | 51 | 2 | 8.3 | 3.5 |
| Cantor | 14 | 5 | heal 28 | — | 9.9 | 4.2 |
| Corsair | 21 | 4 | 51 | 2 | 8.3 | 3.5 |
| Catalogue Clerk | 14 | 5 | 35 | 2 | 11.5 | 4.8 |
| Flambeau Penitent | 36 | 2 | 84 | 1 | 3.3 | 1.4 |
| Quarry-Hand | 46 | 2 | 106 | 1 | 4.9 | 2.1 |

At this level the player's SPD is 109–112 and the hounds' is 99, so the player usually acts first. All three hounds still act each round. Guard absorbs one hit only (two with Iron Guard); the other hounds bypass it. The Cantor and Clerk have 92 and 88 HP against roughly 30–35 incoming damage from a three-hound round, while the Cantor's free ability heals 28 and deals no damage. Those are warning signs, not a win-rate result; no automated encounter simulation exists yet.

## Boss baseline

Live level-1 boss checks:

| Boss | Authored HP | Battle HP | ATK | DEF | Phase trigger | Intended answer | Current phase status |
|---|---:|---:|---:|---:|---|---|---|
| Steam Golems (boss + minion) | 620 + 240 | 620 + 240 | 33 / 26 | 13 | 65% | Guard the steam, or sing Falling Fifth into the vent | Golem shield appears; Fifth clears it |
| Aegis Sentinel | 560 | 560 | 33 | 13 | 60% | Guard the hymn, or answer with Root Note | Golem shield appears; Root clears it |
| Phantom Weaver | 700 | 700 | 38 | 22 | 65% | Cut both Hollow Threads | Threads spawn; M3.1 adds the thread-phase shield, and cutting both clears it |
| The Wearer | 880 | 880 | 38 | 22 | 55% | Keep Lyra alive through the second voice | Second voice targets Lyra on even rounds |

The battle builder now uses the enemy's own pool:

```js
const hp = en.boss ? en.maxHp : en.hp;
```

The removed cap (`Math.min(en.maxHp, 500 + level × 42)`) set every boss to 542 HP at level 1, erasing the authored differences. Boss creation still adds level growth per level above 1: Golems `620 + 48/level` (minion `240 + 20/level`), Aegis `560 + 40/level`, Weaver `700 + 45/level`, Wearer `880 + 55/level`. Phase thresholds read `hp / maxHp`, so 65 / 60 / 65 / 55 percent still trigger at the same fractions of a longer fight.

At audit time `stagger` did not skip a turn and the Weaver's thread phase never set `bossShield`; M3.1 fixes both (see the outcome section).

## Guard and defence numbers

There are two incompatible guard systems.

**Command battle**

- Guard absorbs one hit, restores 9 voice, and reduces each absorbed hit to **42%** (58% reduction). M3.1 gives Iron Guard a second charge.
- Each absorbed hit spends one charge; there is no stamina cost or cooldown.
- `Iron Guard` (`b_guard`) now gives the player two guard charges in command battle. Every calling still uses the same 42% reduction.
- Enemy damage is reduced by `DEF × 0.55` before guard, then guard is applied.

**Field combat**

- Holding guard reduces damage to **28%**; with Iron Guard, to **18%**.
- Guard drains 6 stamina per second and an additional `1.6 × incoming damage`. At 0 stamina it breaks.
- Iron Guard lets the player guard at 0 stamina and applies the 18% multiplier, but it does **not** implement its printed “blocks one heavy blow” effect. Its printed “35% less stamina” cost is also absent.
- Armour is a percentage reduction here: `1 − DEF × 0.012` (3.6% at DEF 3, 21.6% at DEF 18). Command battle uses the flat subtraction above instead.
- A hound's 11-damage field hit becomes about 9–11 before guard, 2–3 while guarding, or 2 with Iron Guard. Command guard produces 1.4–4.8 against the same hound, depending on the calling.

## Calling passives and skill gaps

At audit time none of the six printed passives had a dedicated implementation. M3.1 implements two of them; the other four still lack a mechanic:

| Calling | Printed passive | Current status |
|---|---|---|
| Glass-Hand | Every third light hit sends glass shards | M3.1: every third command-battle light hit adds the existing 4-point shard cut. The field light combo has no check; `b_glass` remains the field shard skill. |
| Cantor | Songs cost a fifth less voice | M3.1: songs cost 20% less voice in both surfaces. |
| Corsair | Dodge costs less and reloads your shot | No reload or shot system. Nine Lives supplies the field dodge discount, but not the passive as printed. |
| Catalogue Clerk | Enemies reveal intent sooner; more lore | No intent display or calling-specific lore path. |
| Flambeau Penitent | Heavy attacks burn; take less from the Hush | No burn and no Hush defence. |
| Quarry-Hand | Guard does not break on the first heavy blow | Not implemented; Iron Guard only bypasses the 0-stamina guard check. |

Other combat-wide gaps that matter before tuning:

- M3.3 closed the Song-path gaps: `s_chord`, `s_narrow`, `s_grace` and `s_unison` now have field and command-battle effects. See [M3.3](#m33--song-path-completion).
- `s_breath` works in both surfaces. `s_tending`, `s_fifth`, `s_root` and `s_name` have both field and battle effects, with different numbers.
- `b_riposte`, `b_blooded`, `b_unbroken`, `b_whirl` and `b_momentum` are field-only. `b_execute` uses “staggered” in the field but “below 35% HP” in battle. `b_glass` behaves differently in each.
- The Cantor's free Tending Chorus (28, all party) and the paid Tending Note (32, all party) occupy the same role; the free ability is the better default unless voice is needed for a different song.
- There are no calling-specific story solutions in `content.js`; a search for calling checks finds only creation/save/networking uses. M3's “one calling-specific solution in at least three main-story scenes” is not started.

## What must change before balance work

Do these in order, without tuning damage numbers first. *(Audit-time list. M3.1 closed the targeting/cost half of item 1, part of item 3 (`b_guard`, `s_grace`, off-hand DEF and two passives), item 4, item 5 and the harness half of item 6. M3.2 closed item 2, the remaining passives and weapon speed in item 3, and the encounter-simulation half of item 6 — see the outcome sections.)*

1. **Fix the ability contract.** Give every calling a real, implemented effect; route Blade's Glass Cut to a target or remove the target requirement; add explicit costs/cooldowns/once-per-fight limits so the free 2.2× button is not always correct. Add tests for each ability, including the Blade no-op.
2. **Choose and document the canonical combat surface.** Field combat and command battle cannot keep different DEF, guard, stagger and skill rules without a stated design reason. Either unify them or label which skills are field-only and which are battle-only.
3. **Implement or retire the printed passives.** Every calling passive should be testable in the surface where it is advertised. The same applies to `b_guard`, `s_grace`, `s_chord`, `s_narrow`, `s_unison`, off-hand DEF, and weapon speed. Do not leave text promising effects the code does not perform.
4. **Fix the Corsair's gear.** Add a real pistol item or change the calling to a defined weapon. Make sure the battle ATK and field reach shown to the player come from that item, not a silent sword fallback.
5. **Repair boss identity before boss numbers.** The `500 + level × 42` clamp has been removed, so authored HP differences now reach battle. Set a real Weaver shield for the thread phase, make stagger affect turn order/actions, and test each phase answer. Add a retry path at each boss as part of the M3 design. *(Delivered in M3.7: every boss now stores its encounter and restarts it from the battle result or death screen without a reload.)*
6. **Build a deterministic combat harness.** The 29-check harness proves route and save behavior, asserts each boss's battle HP, and drives real battle commands with pinned RNG. It still does not simulate whole encounters. Add: all six callings against the same hound pack; each ability and song; command guard versus field guard; boss phase transitions; and the no-op/selection paths. Record total damage, turns, HP and resource spend.
7. **Only then calibrate.** Use the hound pack as the common level-1 control, then the four bosses at their intended levels. Keep changes within the roadmap's ±15% envelope and record before/after numbers. Do not use the current hound outcomes as a balance verdict until steps 1–6 are green.

## M3.1 repair packet (delivered)

All five bullets below were delivered; the outcome section records the numbers and what remains.

- Fix ability targeting and make the six ability buttons mechanically distinct.
- Add the missing Corsair weapon and make the printed passive/skill contract match runtime.
- Unify or document guard/DEF/stagger behavior across field and command battle.
- Keep the boss-HP assertion green; fix the Weaver phase shield.
- Add the deterministic combat harness with a failing test for Glass Cut first, then the six-calling hound matrix.

The current numbers are a useful baseline, not a balance target.

## M3.1 — contract repair outcome

Recorded 29 November 2026. No damage number was tuned: damaging abilities still resolve at `ATK × 2.2`, and basic attacks are unchanged.

**Abilities.** Each calling now has its own ability id, a real target step where it needs one, a voice cost and turns of rest. Glass Cut enters the target flow and deals instead of logging a no-op.

| Calling | Ability | Target | Voice | Rest | Level-1 effect |
|---|---|---|---:|---:|---:|
| Glass-Hand | Glass Cut | one foe | 9 | 2 | 51 |
| Cantor | Tending Chorus | whole party | 14 | 3 | heal 28 |
| Corsair | Riposte | one foe | 8 | 2 | 51 |
| Catalogue Clerk | Read the Name | one foe | 10 | 3 | 35 |
| Flambeau Penitent | Glass-Fire | one foe | 12 | 3 | 84 |
| Quarry-Hand | Quarry Blow | one foe | 8 | 3 | 106 |

The costs are provisional contract values, not tuned balance. A spent or resting ability is refused with a notice, and the battle UI shows the voice price and disabled state.

**Bosses.** Authored pools reach battle (560 / 620 / 700 / 880 at level 1). The Weaver's thread phase now sets `bossShield` (55% damage taken) and cutting both threads clears it. `stagger` now costs the actor its turn instead of only writing a log line.

**Guard, defence and passives.** Iron Guard absorbs two command-battle hits and shows the difference in the log; plain guard still absorbs one. Cantor's Grace's 40-point shield is now spent before health in `damagePlayer()`. Off-hand DEF is added to field mitigation and to battle DEF. Cantor songs cost a fifth less voice in both surfaces. Glass-Hand's third light hit in command battle adds the existing 4-point shard cut.

**Harness (at the M3.1 close).** `node tools/resonance/regress.mjs` was 29 checks. The ten new battle checks pin `Math.random`, start battles through the public API, hand the player a turn, resolve commands through the real animation timer, and assert: Glass Cut target/damage, all six abilities' target/cost/rest, the Boarding Pistol, the Weaver shield, stagger, guard absorb counts, the Grace shield, off-hand DEF, the Cantor discount and the third-hit shard. The M3.2 section below adds six more.

**M3.2 completion.** The five items still owed at the end of M3.1 were closed in the next pass; see [M3.2 — owed contract completion](#m32--owed-contract-completion). The harness closed that pass at 35 checks; M3.3 and the progression checks below raise it to 45.

## M3.2 — owed contract completion

Recorded 29 November 2026. This closes the five contracts the M3.1 outcome listed as still owed. No existing damage number was tuned. The loaded pistol shot reuses the existing 4-point glass cut, the burn is a new 3-point-per-round effect, and the encounter simulation is a measurement, not a balance pass.

**Calling passives.**

| Calling | Printed passive | Runtime contract | Harness evidence |
|---|---|---|---|
| Corsair | Quick Hands: dodge costs less and reloads your shot | Field dodge costs ×0.75 on top of Nine Lives; a dodge loads the pistol. The next landed pistol attack adds the existing 4-point glass cut. In command battle the Corsair starts loaded, Guard reloads, and the next landed attack spends the shot. | dodge 17.25 (base 23), loaded shot 19 vs plain 15, battle guard reload + spent |
| Catalogue Clerk | The Ledger: enemies reveal their intent sooner; more lore | On the Clerk's command turn the log previews every living foe's foretell for the round. The first sight of an enemy type records its bestiary line in `G.flags.ledger_<type>` and the battle log. The preview cannot advance a boss phase or spend the enemy's target roll. | lore line + `gathering to leap` |
| Flambeau Penitent | Glass-fire: heavy attacks burn; you take less from the Hush | Field heavy attacks set a 3-second burn at 3 damage per second. The Glass-Fire ability sets a 3-round burn at 3 per round. Quiet and swarm enemies deal 20% less to the Penitent in both surfaces. | field burn ticks; ability burn 3; Hush 14 vs 18 |
| Quarry-Hand | Load-Bearing: guard does not break on the first heavy blow | Field guard survives the first heavy blow at 1 stamina instead of breaking. Command guard gains a second charge, the turn-based expression of the same promise. | guard held at 1 stamina |
| Glass-Hand | Glass Tideline: every third light hit sends glass shards | Unchanged from M3.1 in command battle; the field combo still uses `b_glass`. | third hit 24/24/28 |
| Cantor | Cantor's Ear: songs cost a fifth less voice | Unchanged from M3.1 in both surfaces. | 14 → 11 voice |

**Guard and defence are deliberately two surfaces.** Field play is real-time and spends stamina; command battle is turn-based and spends guard charges. The rules are now documented in code and here rather than left as an accidental split.

| Surface | Guard | Defence | Stagger |
|---|---|---|---|
| Field | held; 6 stamina/s (3.9 with Iron Guard); 28% damage (18% with Iron Guard); Iron Guard blocks the first heavy blow; Load-Bearing keeps the guard at 1 stamina | percentage armour: `1 − DEF × 0.012`; off-hand DEF is added | heavy hits set poise/stagger; burn ticks on the roamer |
| Command | one charge; two with Iron Guard or Load-Bearing; 42% damage; restores 9 voice | flat subtraction: `enemy ATK × multiplier − DEF × 0.55`; off-hand DEF is added | a staggered actor loses its turn |

Iron Guard's printed 35% stamina reduction and "one heavy blow" are field-side; its second guard charge is the command-side expression. Neither surface is presented as the other.

**Weapon speed.** Field swing duration is `0.42 / speed` light and `0.82 / speed` heavy; damage is unchanged. Command turn order still uses the calling's speed, so a weapon is a field tempo choice, not a hidden battle-speed stat.

**Whole-encounter simulation.** The harness now runs the shared 3 × Cacophony Hound, level-1 encounter for all six callings with pinned RNG and a fixed policy: attack; use the calling ability whenever affordable; the Cantor heals only below 60% health; target the first living foe.

| Calling | Result | Rounds | HP left |
|---|---:|---:|---:|
| Glass-Hand | win | 6 | 72 |
| Cantor | loss | 4 | 0 |
| Corsair | win | 6 | 56 |
| Catalogue Clerk | loss | 3 | 0 |
| Flambeau Penitent | win | 4 | 123 |
| Quarry-Hand | win | 4 | 131 |

This is a contract measurement, not a win-rate or balance verdict. The Cantor and Clerk losses match the audit's warning about their low pools and lack of mitigation. No damage number was changed in response.

**Harness at the M3.2 close.** `node tools/resonance/regress.mjs` was 35/35 checks. Six new checks covered the four owed passives, weapon speed and the six-calling encounter. The field tests exposed a latent `const dt` reassignment in the hitstop path that would throw on the first field hit; it is now `let dt`.

## M3.3 — Song-path completion

Recorded 30 November 2026. The four Song-path nodes that had no complete combat effect now have one in both field and command battle. No base damage number was tuned; Chord echoes the existing effects at half strength.

| Node | Field | Command battle |
|---|---|---|
| **Resonant Chord** (`s_chord`) | The resolved song echoes after 0.8 s at half strength: Tending heals for half again; Fifth adds 1.3 s of stagger (capped at 4.2 s); Root adds 6 s of ward (capped at 24 s); Name deals half damage and refreshes 1.7 s of stagger. | The song echoes immediately at half strength: Tending heals the party for `16 × power`; Fifth deals `10.5 × power` to every living foe; Root adds one ward turn (3 → 4); Name deals `26 × power` to the named target. |
| **Voice of the Narrow** (`s_narrow`) | For 6 s after a song, the singer's action noise falls from 5.4 to 1.2 and idle enemies need to be 45% closer to notice them (`aggro × 1.4 × 0.55`). | For 3 rounds, enemies choose any other living party member before the singer. If the singer stands alone, they remain a valid target. |
| **Cantor's Grace** (`s_grace`) | The existing 40-point shield is granted on cast and is spent before health in `damagePlayer()`. | The same 40-point shield is granted on cast; `battleDamage()` spends it before HP. A fully absorbed blow leaves health unchanged. |
| **Unison** (`s_unison`) | Tending mends the companion for the song's healing; every other song grants a 20-point companion shield (10 more if Chord echoes it), capped at 40. The field shield carries into the next battle. | Every song grants the living companion a 20-point shield, capped at 40; Tending already mends the whole party, including the companion. |

**State hygiene.** Field echo and Narrow timers are cleared on zone change and battle entry, so a song cannot resolve into a stale target or leak a field buff into a later scene.

**Harness.** `node tools/resonance/regress.mjs` was **45/45** at that point. Four checks cover each Song node in both surfaces: Grace 40 → 30 with HP held in command battle; Chord field ward 11.8 → 16.9 and battle ward 3 → 4; Narrow noise 5.4 → 1.2 with the battle target moved to the companion; Unison field/battle mend plus a 20-point shield that soaks a hound hit. Six further checks pin the level-30 cap, one point per level, all six free starting nodes, every skill's prerequisite refusal/acceptance, the full-tree cost at the cap, and the one-time sap point. The M3.4 pass below raises the suite to 52/52 and supersedes that cap.

**Still open.** Calling-specific story solutions in at least three main-story scenes, encounter packs, a difficulty option and a boss retry path were M3 work at this point. M3.6 closes the first two: six calling solutions across the casing, pumps and mausoleum, and four tactical packs (target priority, guarding, song timing, positioning). M3.7 closes the difficulty option and the every-boss retry. Damage tuning still waits on the exit-gate pass.

## M3.4 — Level 60, branching paths and calling roles

Recorded 30 November 2026. The interim 27-node, level-30 cap is superseded. The level cap is now 60, one point per level, and the optional sap choice makes 61 possible. The three disciplines hold 39 nodes: the original 27 plus four fork pairs per path. Tiers 4, 6, 8 and 9 are forks; taking one side closes its sibling.

Tier prices are 1 point for tiers 1–3, 2 for tiers 4–6, 4 for tiers 7–8, and 5 for tier 9. A single route through all three paths costs 66 points; the complete tree, including every alternate, costs 105. Level 60 has 60 points and level 61 has 61, so a maxed character cannot unlock everything. The skill menu groups forks under “Choose one,” prints each node's price, and writes “closed by …” on a passed-over sibling.

Each calling now has a role, a printed strength and weakness, and a party aura: Vanguard (companion takes 12% less damage), Support (party heals +15%), Skirmisher (party +8 speed), Controller (party +8% critical chance), Warden (party takes 10% less from Hush attacks), and Bulwark (party takes 8% less damage). These are real battle-line modifiers, not only labels. The twelve new fork effects are Duelist's Step, Reaver's Weight, Steadfast, Tideless, Sustaining Hum, Bright Air, Held Breath, Choir of One, Fleet, Scavenger, Trailwise and The Long Road; none changes a base damage number.

**Harness.** 52/52 at this point. New checks cover the 60 cap, one point per level to 60, all 39 node prerequisites, the 12 fork locks, all 12 fork alternatives on their field or battle surface, the 105-point full-tree cost against the 66-point route and the 60/61 caps, the six calling roles, and all six party-aura behaviors. The M3.5 suite was 69/69, including battle-side parity for Sustaining Hum, Scavenger and Trailwise; M3.6 later raised it to 74/74 and M3.7 to 76/76. The UI was checked at 1440, 390 and 360 CSS pixels with no horizontal overflow; 12 fork groups and 39 nodes render, and the role/weakness/party copy appears in creation and on the character sheet.

## M3.7 — Difficulty and every-boss retry

Recorded 2 December 2026. M3's two remaining contracts are delivered without new zones, dependencies, art, or base damage numbers.

**Difficulty.** `story`, `standard` and `hard` are stored in the device options, the chronicle save and the Chronicle Code. The authored multipliers are:

| Setting | Enemy HP | Enemy damage | Boss HP | Boss damage |
|---|---:|---:|---:|---:|
| Story | ×0.8 | ×0.75 | ×0.85 | ×0.8 |
| Standard | ×1 | ×1 | ×1 | ×1 |
| Hard | ×1.25 | ×1.2 | ×1.2 | ×1.25 |

Ordinary enemy and boss HP is rounded at spawn; damage is applied at battle start and to field strikes. A changed setting is carried into a room that is already on screen before the next contact. The harness checks a hound and all four bosses at all three settings: Story 56 HP/8 damage hound, 476/26 Aegis, 527/26 golems, 595/30 Weaver, 748/30 Wearer; Standard 70/11, 560/33, 620/33, 700/38, 880/38; Hard 88/13, 672/41, 744/41, 840/47, 1056/47. The Steam Golems minion is 192/240/300 across the three settings. It also pins field enemy and boss damage ratios, a change made after a room spawned, and a Chronicle Code roundtrip at Hard.

**Retry.** `battleDefeat()` records the boss encounter group, boss kind and Lyra ally state. The battle result offers *Try the room again* and the death screen offers *Retry the boss*. `retryBoss()` resets the same world enemies to their authored pools, restores the player and companion, and calls the real `startBattle()` again. A boss defeat holds its result for 4.2 s before the death transition; the retry remains available there. Unbroken cannot replace a boss party wipe with a field revive, and resting at a lamp clears the stored offer. No reload, no page navigation, and no duplicate boss is created. The harness drives Aegis, Steam Golems, Weaver and Wearer through defeat, the death transition and a fresh battle against the same `worldRef`, including the casing brace and the Wearer's coda/lamp openings.

**Harness at the M3.7 close.** `node tools/resonance/regress.mjs` is **76/76**. No browser pixel review was performed for the new menu row or death button in this pass; the Node harness covers the gameplay states, and the UI methods and bindings exist.
