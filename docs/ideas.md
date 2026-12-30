# Arcane Text — Ideas Backlog (post v3.0.0 + Volume 2)

> Status: **ideas only, nothing here is implemented.** Ordered by how much each one changes what a player actually feels.
> Written 2026-12-30 after an audit of what Volume 2 really changed at runtime.

---

## 0. First: Volume 2 is built but mostly not connected

An import audit (`app/`, `engine/`, `ai/`, `media/`, `gateway/`) shows that **27 of the 30 Volume 2 modules are only imported by tests**. They are correct, tested libraries, but the game loop never calls them. Until they are wired in, players see almost none of Volume 2.

| Module | Imported at runtime by | Gap |
| --- | --- | --- |
| `TimelineBeads.jsx` | `NarrativeDisplay.jsx` | **Bug:** calls `handleFork({ turn })`, but `handleFork(turn)` expects a number, so `FORK_TIMELINE` gets an object. It also *forks* rather than rewinds, so the label "Rewind" is misleading. The Ironman lock is local `useState` and is lost on reload; it isn't saved. |
| `AttitudePill.jsx` | `CommandInput.jsx` | The stance is stored in local `useState` and never reaches the prompt, `social-duel.js`, or `resolveStanceModifier`. It looks like it works but does nothing. |
| `VorplePopover.jsx` | nothing | Never mounted. |
| `intensity-director.js` | nothing | `director.js` still runs the old random encounter checks. |
| `affordance-graph.js` | nothing | Scenes have no object/affordance model to feed it. |
| `rule-elements.js` | `ink-storylets.js` only | Items, buffs and curses don't carry rule elements. |
| `scope-srl.js`, `coref-lite.js` | nothing | `classifyPlayerSpeechAct` and the extractor don't use them. |
| `local-nli.js` | nothing | The `fact_checker` LLM call is still the canon gate. |
| `datalog-store.js` | nothing | Runs alongside `evidence-graph.js` but is never used. |
| `local-control.js`, `providers-v2.js` | nothing | `local-adapters.js` / `text-providers.js` don't call them. |
| PF2e / Mythras / Cairn / Helios heat / stamina / magic / factions-assets / tactical-ai | nothing | No `combatStyle` or realm branch picks any of them. |
| `consistency.js`, `paralinguistic-tts.js`, `spatial-foley.js`, `moonshine-stt.js` | nothing | `comfyui.js`, `tts-local.js` and `ambient.js` don't use them. |
| `cartridge-sandbox.js` | nothing | There is no cartridge import UI or loader. |
| `rlvr-oracle.js`, `floor-control.js`, `stances.js` (engine side), `legends-nemesis.js`, `ink-storylets.js` | nothing / UI only | — |

**Idea 0.1 — "Wire-up pass" before any new features.** For each module, pick one call site, one reducer action and one E2E assertion. Suggested order (value per hour):
1. Fix the `TimelineBeads` argument bug, rename it to "Fork from here", and store `ironmanLocked` in state and saves.
2. `AttitudePill` → new `attitude` state field → narrator depth-0 cue + `resolveStanceModifier` in `social-duel.js` + `npcPersonality` trust/fear deltas.
3. `scope-srl.js` used inside `classifyPlayerSpeechAct` (it directly strengthens Invariant #4).
4. `intensity-director.js` replaces the encounter roll in `director.js`, with `phase` added to state and shown subtly in `CombatStrip`.
5. `local-nli.js` runs before the `fact_checker` call, and the LLM call is skipped when local NLI passes.
6. `legends-nemesis.js` called at genesis, with legends exposed to `codex_historian`; `promoteNemesis` triggered from `grudgeRegistry` when an enemy flees or wins.
7. `combatStyle` gets a third value, `'crunch'`, routing to `pf2e-actions` + `mythras-effects`, while `'story'` routes to `cairn-odd`. Helios realm turns on `helios-heat`.

**Idea 0.2 — Add a "dead module" architecture gate.** Extend `tests/check-architecture.mjs` so it fails when a file in `engine/`, `ai/` or `media/` is imported only from `tests/`. Modules that are intentionally offline would need an allowlist. This would stop "implemented but not connected" from happening again.

**Idea 0.3 — Make the docs honest.** `architecture.md §12` currently reads as if Volume 2 is live. Add a `Runtime: wired / library-only` column.

---

## 1. Play-feel features (new)

### 1.1 Session Zero wizard
A 6-question in-fiction onboarding: tone, lines & veils, combat crunch, pacing, realm, and companion. Its output writes `combatStyle`, content gates, `storyteller` profile (Cassandra / Phoebe / Randy) and attitude defaults. It replaces scattered settings toggles with one flow you go through once.

### 1.2 "Previously on…" cold open
When a save is loaded after more than 12 hours away, generate a 3-beat recap from `buildStructuredRecap` plus pinned clues, voiced by Kokoro, with a single scene illustration. The whole thing is skippable. Long-campaign retention is where solo-RPG tools lose players.

### 1.3 Scene framing cards
Before each new scene, show a one-line card ("Berth 4 — dusk — the tide is wrong"). The player can **swap one element** (time, weather, or who is present) for 1 spark. This gives cheap player authorship without OOC friction.

### 1.4 Rival adventuring party
Promote `simAdventurers` into a visible rival party that races the player to the same contracts, appears in rumors, and can be allied with, sabotaged, or become Nemesis candidates. This reuses `factions-assets` + `tactical-ai`.

### 1.5 Downtime phase
Between arcs, a single-screen downtime: pick 2 actions (train, craft, carouse, investigate, recover, tend safehouse). Results are deterministic and narrated in one paragraph. This gives `safehouse`, `craftingMaterials` and `vows` a real place in the loop.

### 1.6 Companion banter scheduler
Use `floor-control.js` so companions occasionally interject between turns on calm beats (max 1 per 4 turns, never in combat). Lines come from `companionMind` memory, so companions feel present without adding cost to every turn.

### 1.7 Letters & messages
NPCs send short letters that arrive at dawn (`dawn.js`): debts called in, rumors, threats from a Nemesis. Each one is an artifact the player can pin. This works as asynchronous world motion without combat.

### 1.8 Camp / campfire scenes as a mode
A dedicated calm mode built on `runDreamCampfireWeaver`: companions talk, the player can ask about backstory, nothing advances the clock, and it ends at long rest. It's the BG3 camp equivalent.

---

## 2. Mechanics depth

- **Injury & recovery arcs.** Cairn scars, Mythras hit locations and `bodyAnatomy` merge into a "lingering injury" track that heals over in-world days, can be treated by an NPC healer, and shows on the portrait through the `consistency.js` Differential edit.
- **Clocks the player can see and push.** Every faction plan is a visible segmented clock on the Atlas, and the player can spend a turn to tick a rival's clock backward (sabotage) or their own forward.
- **Reputation with teeth.** Faction standing changes shop prices (`updateRegionalCommodityPrice`), guard behavior, and which storylets are eligible, not just a number.
- **Hunger/light as a soft clock only in delves.** Keep it out of towns to protect calm play.
- **Social combat 2.0.** Make `resolveBlindDuelScript` the high-stakes version of `social-duel.js`, triggered automatically when `conflictActive` NPCs argue a contract.
- **Mystery board.** A pin-board UI over `gatherGumshoeClue` + `rollBrindlewoodTheorize`: the player drags clues together to form a theory, and the roll decides whether it becomes canon.
- **Weapon & spell crafting from legends.** Relic provenance from `simulateWorldLegends` becomes a named relic with a rule element, so every artifact has a recorded history.

---

## 3. AI / model ideas

- **Per-NPC voice profiles end-to-end.** One `voiceHint` drives the Kokoro voice, prose diction (a short style card in the NPC's slice), and portrait features, so each NPC is consistent across text, audio and image.
- **Self-calibrating router.** Log lane misroutes (whenever the player overrides the pill) to IndexedDB and periodically re-weight `intent-router.js` exemplars locally. It learns per player, with zero network.
- **Prose A/B swipe with preference memory.** "Regenerate" keeps both versions, the player picks one, and the choice feeds a small local style-preference vector injected at depth 0. This is personal anti-slop.
- **Narrator cost/latency HUD (dev mode).** Live per-turn tokens, cache-hit %, TTFT and $ from telemetry, so the bundled-council savings can actually be verified.
- **Offline-first mode.** A one-click "local only" profile: llama-server narrator + local NLI + GLiNER + Moonshine + Kokoro, with a hardware check from `planVramBudget`.
- **Eval-driven prompt changes.** Every prompt edit runs `eval:writer` + `eval:bots` + a small LLM-judge set, and the diff is stored in `docs/prompt-changelog.md`.

---

## 4. UI / UX

- **Focus mode.** Hide everything except prose + composer (`F` key). Chips and strips fade in only on hover.
- **Accessible reading.** Dyslexia-friendly font option, line-height slider, TTS read-along highlight synced to Kokoro word timings.
- **Clickable nouns for real.** Mount `VorplePopover` on entities that `TooltipCodex` already detects, and drive its verbs from `listLegalAffordances` once a scene object model exists.
- **Atlas time-lapse.** Scrub through `biTemporalFacts` to watch faction territory and NPC locations change over the campaign.
- **Controller / Steam Deck layout.** A big-chip choice mode with d-pad navigation.
- **Mobile one-thumb mode.** Composer at the bottom, choices as a swipeable carousel, and the HUD collapsed into a single top pill.

---

## 5. Content & modding

- **Cartridge loader UI.** Wire `cartridge-sandbox.js` into a "Modules" page: import `.arcane.zip`, show the validation report and tier (declarative vs. WASM), and enable it per campaign.
- **Authoring kit.** A `tools/cartridge-new.mjs` scaffold plus an in-app storylet editor with a live skein heatmap preview.
- **Second guided adventure.** A Helios-9 counterpart to the Dock Clerk (for example, a derelict-station mystery) so the sci-fi realm gets a deterministic offline proof path too.
- **Shareable campaign seeds.** Export `seed + Session Zero answers` as a short code another player can start from.

---

## 6. Engineering / quality

- **Property-based tests for rules modules.** Use fast-check-style generators, written by hand to keep zero deps. Example invariants: EV never negative, posture bounded, heat never exceeds cap without the overheat path.
- **Golden-transcript replays.** Commit 3 long (50-turn) transcripts with expected state hashes, and run them in CI alongside the 7-turn replay.
- **Save fuzzing.** Mutate random fields of real v9 saves and assert that the normalizer never throws and the reducer never produces NaN.
- **Bundle budget gate.** `director-*.js` (281 kB) and `GameScreen-*.js` (289 kB) are large. Add a size budget to `build` and split the rules modules lazily by `combatStyle`.
- **Perf trace for long campaigns.** Benchmark `retrieveRelevantMemories`, PPR, and `compressStateForContext` at 500 / 2,000 turns.
- **CI on GitHub Actions.** The 14 gates exist locally only. Run lint, verify\*, evals, build, and headless Playwright on every push.

---

## 7. Suggested next order

1. **§0 wire-up pass**, including the TimelineBeads fix and the dead-module gate.
2. CI (§6) so regressions stay visible.
3. Session Zero (§1.1) + "Previously on…" (§1.2), the biggest player-facing wins.
4. Mystery board + visible clocks (§2).
5. Cartridge loader + second guided adventure (§5).
