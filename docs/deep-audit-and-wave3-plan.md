# Arcane Text — Deep Codebase Analysis, Wave 2.5 Fixes & Wave 3–5 Roadmap

**Date:** 18 December 2026  
**Scope:** Full static + runtime audit of the live post-`theplan.md` working tree, immediate Wave 2.5 bug fixes and prompt/combat upgrades implemented in-tree, and a concrete, prioritized Wave 3–5 roadmap covering gameplay depth, bundle/performance refactoring, and live local AI benchmarking.

---

## 1. Quantitative Codebase X-Ray (Measured on Live Tree)

Static import-graph scanning, bundle inspection, and Node prompt telemetry across `src/` exposed five structural realities that were invisible to feature-level design docs:

| Metric | Measured Value | Architectural Consequence |
| --- | --- | --- |
| Main engine chunk (`arcane-engine.js`) | **497.3 KB** raw (`169.3 KB` gzip) | Dominates cold page parse; driven heavily by `src/services/systems.js` (`119.2 KB`, `1,107` lines) whose **70+ exported tables/helpers** are never imported anywhere in `src/`. |
| Monolithic reducer (`src/context/reducer.js`) | **1,840 lines / 79.1 KB**, `193` cases | **44 reducer cases (23%)** are never dispatched anywhere in `src/` (zombie actions from early prototypes: `ADD_PUZZLE_NODE`, `START_SOCIAL_COMBAT`, `ADD_DOWNTIME_ACTIVITY`, `ADD_TRAP`, `SET_PENDING_DEFENSES`, etc.). |
| Stylesheets (`src/index.css` + `src/mmo.css`) | **3,512 lines / 153.1 KB** total | **22 overlapping CSS selectors** (`.topbar-btn`, `.narrative-entry`, `.btn-tiny`, `.inv-item`, `.command-area`, etc.) override each other strictly by import cascade order. |
| React Context fan-out (`GameContext.jsx`) | Single `{ state, dispatch }` provider | Every streaming token chunk (`setStreamingText`) or toast/loading toggle triggers full-tree reconciliation across `MmoSidebar`, `ContextMap` SVG hex grids, `ActionChoices`, and `CombatBanner`. |
| Uncached GM prompt tail (pre-Wave 2.5) | **1,168–1,499 tokens** per turn | `buildVolatileTurnState` + `compressWorldState` + `buildChronicleMemory` + `buildTurnPrompt` repeated active quests **5–6×**, equipped gear **5×**, World Clocks **2×**, active combat **3×**, and session recap **2–3×** in the *same* uncached user message. |
| Unwired or under-surfaced modules | `encounters.js`, `story-mutations.js`; 33 state fields unread in UI | Several already-tested engines (`anatomy-graph.js` limb AC, `dramaticTraits`, `npcRefusals`, `vows`, `grudgeRegistry`, `zoneChemistry` exploits) were invisible or non-interactive in normal play. |

---

## 2. Live Bugs Found & Shipped in Wave 2.5

Every item below was discovered by inspecting the live tree and closed immediately with regression tests:

1. **Portrait Signature Parity & Purge Church Watch Bug (`MmoSidebar.jsx`, `GameModals.jsx`):**
   - `useImageOrchestrator.js` signed portraits with `characterPortraitSignature(character, state.bodyAnatomy)`, while `MmoSidebar.jsx` and `GameModals.jsx` omitted `state.bodyAnatomy`—causing a permanent false `"Repainting…"` state after any anatomy mutation.
   - `PortraitModal`'s `purgeForm` dispatched `churchDelta: 1` instead of `churchNotorietyDelta: 1` (silently ignored by `reducer.js`), and neither `purgeForm` nor `catalyzeForm` updated `SET_BODY_ANATOMY`. All three are now synced through one source of truth.
2. **Unconverted Director Enemy Constructor (`src/engine/director.js`):**
   - `dread_escalation` used `createCombatEnemy`, while the primary `creative_encounter` branch still emitted a raw enemy object missing `attackBonus`, `damage`, `damageType`, `morale`, and `abilities`. Now unified on `createCombatEnemy`.
3. **Non-Transactional Contract Acceptance (`HubBoardModal.jsx`, `GameScreen.jsx`):**
   - Clicking `Take Contract` previously committed `ADD_QUEST`, `+5 Guild Points`, and `UNLOCK_SYSTEM` *before* the turn ran, leaking rewards if the player clicked `Stop`. Contracts now pass `preEvents` into `prepareTurnDraft`, making cancellation 100% atomic.
4. **Prompt Tail Deduplication (`ai-prompt.js`, `chronicle-memory.js`, `ai-narrate.js`):**
   - Added `compactForTurn: true` for turn-tail assembly, deduplicated equipped items from pack listings, moved static momentum/dice rules into the 100%-KV-cached `frozen` system prefix, and removed duplicate `[TURN]` combat/location blocks.
   - **Verified Live Node Measurement (`measure-prompt.mjs`):**
     - **Turn 1 tail:** `1,168 → 765 tokens` (**−34.5%**)
     - **Turn 15 combat tail:** `1,460 → 952 tokens` (**−34.8%**)
     - **Turn 40 long campaign tail:** `1,499 → 991 tokens` (**−33.9%**) — bringing every turn strictly below the 1,000-token uncached prefill ceiling while keeping the frozen system prefix byte-stable (`1,777 tokens`).
5. **Real Combat, Social Duel, Companion, Vow & Harness Upgrades:**
   - `CombatBanner.jsx`: Surfaces active `zoneChemistry` surfaces/clouds with clickable elemental reaction buttons (`🔥 Ignite oil`, `⚡ Shock water`), displays enemy morale tags (`shaken`/`routed`), and routes all 5 quick combat buttons through `buildActionSpec`.
   - `companions.js` + `turn-engine.js`: Replaced text-only gambit logs with `executeCompanionGambit` (real Healing Word HP recovery, Soothing Aura Strain relief, Shield Wall `+2 AC` buff, and sneak/flank damage capable of settling combat victory).
   - `GameScreen.jsx` + `CharacterSheet.jsx` + `SlashCommandPalette.jsx` + `schema-gate.js`: Wired Versu `getPracticeAffordances` chips and `Spend 2 Drama (+5 Inspired)` inside `.social-duel-banner`; surfaced Drama Tokens, Signature Traits, Body Anatomy tags/scars, and Standing NPC Refusals on `CharacterSheet`; wired `/vow` + JSON `vow` / `npcRefusal` deltas; preserved explicit choice `dc`/`position`/`effect` in `sanitizeChoice`.
   - Added `scripts/bench-local.mjs` (`npm run bench:local`) for live Qwen/Basalt + ComfyUI timing/KV-reuse telemetry and `scripts/replay-campaign.mjs` (`npm run replay`) for deterministic seeded replay hashing.

---

## 3. Wave 3 — Gameplay & Open-World Story Frontier (Next Implementation Phase)

Follow the strict discipline from `theplan.md §6`: add **one high-leverage system at a time**, keep every mechanical rule in pure deterministic JS, and ask *what concrete decision it changes for the player*.

### 3.1 Recurring Rival & Grudge Ambush Engine (`src/engine/rivals.js` + `director.js`)
- **Problem:** `grudgeRegistry` is recorded and prompted, but rivals never visibly track the player across the Atlas or adapt tactically to how the player beat or tricked them before.
- **Design:**
  - Promote 3 named autonomous rival squads/hunters (*Vane of the Gilded Spur*, *Inquisitor Halverson*, *Sable of the Chrome-Hounds*)—distinct from patented Nemesis hierarchy ladders—who track `affinity`, `scars`, `learnedCounters`, and current Atlas node.
  - When `grudgeRegistry[name].affinity <= -2`, `director.js` can trigger a **Rival Intercept** carrying their remembered scar and one mechanical counter (e.g., insulated cloak after a lightning defeat, silvered wards after a fox-hex ambush) plus a non-combat parley/bribe/duel resolution path.
  - Surface active Rivals in `UnifiedDrawer → Chronicle` with known location, scar, and bounty/truce options.

### 3.2 Persistent Rift Delves with Extraction Portals (`src/services/delve.js`)
- **Problem:** Crystal Rift Caverns and Hollowbone Crypts are static Atlas nodes without push-your-luck dungeon tension or an aspirational shard loop.
- **Design:**
  - Seeded `mulberry32` 6-floor delve (`delve.js`, strictly optional—never gates main story) accessible from Crystal Rift Caverns or Hollowbone Crypts.
  - Each floor rolls one room archetype (Encounter, Anomaly/Chemistry Puzzle, Relic Cache, Shrine) and grants a **Delve Boon** (run-local buff) + **Rift Shards**.
  - **Extraction Portals at Floors 2, 4, and 6 (Apex Boss):** Leaving early banks 100% of shards and loot; defeat triggers an emergency Rift ejection banking 50% of shards with zero permanent gear loss (nonlethal failure-forward loop).

### 3.3 Living Church Watch, Enclave Sanctuary & Species Reactivity (`src/services/world-reactivity.js`)
- **Problem:** `corruption.churchNotoriety`, `Order of the Unblemished Sun`, `Highcrown Bastion`, `Fanghearth Warren`, and `speciesAttitude` exist in data, yet high `churchNotoriety` does not unlock distinct checkpoints, disguises, or beastfolk safe-houses.
- **Design:**
  - At `churchNotoriety >= 3` in `purist_human` nodes (`Highcrown Bastion`), travel/entry triggers a **Consecration Checkpoint** with 4 player choices: *Bribe/Forged Papers* (Persuasion/Gold), *Veil Cloak/Hood* (Stealth), *Social Duel the Inquisitor*, or *Smuggler Tunnel / Fanghearth Sanctuary* (always playable even at `0 gp` so a broke transformed hero is never soft-locked).
  - In `beastfolk_welcoming` nodes (`Fanghearth Warren`, `Moonthorn Glade`), accepted furry/anthro forms unlock discounted sanctuary healing, unique alchemy tonics, and form-specific dialogue leads.

### 3.4 Form-Unlocked Actions & True Anatomy Synergy (`action-choices.js`, `equipment.js`)
- **Problem:** Accepted transformations modify stats and portrait art, but `ActionChoices` only partially reflects physical anatomy capabilities.
- **Design:**
  - Wire `state.bodyAnatomy` tags into `action-choices.js` so physical changes visibly change at least one usable scene action (e.g., `fox ears` unlocks keen-scent/eavesdrop tracking with `+2`; `claws`/`fangs` unlocks unarmed lethal/disarm strikes; `wings`/`tail` unlocks high-ledge bypasses; `nanite` unlocks Helios-9 direct terminal taps).
  - Add an opt-in **"Limb Armor Mode"** toggle or summary readout leveraging `computeAveragedLimbAc` when non-humanoid appendages (`wings`, `tail`, `digitigrade legs`) are acquired.

### 3.5 Companion Loyalty Arcs & Decision Memory (`companions.js`, `RestModal.jsx`)
- **Design:**
  - Extend `recordCompanionMemory` so major committed flags (`rusk_spared`, `dock_clerk_paid`, `halden_duel_won`, `formChanged`, `churchNotoriety >= 3`) attach concrete memory lines to active companions and inject 1 compact line per companion into `buildVolatileTurnState`.
  - During Safe Haven Long Rest (`RestModal.jsx`), surface a **Campfire Exchange** referencing a remembered player decision (`bond >= 3` unlocks a companion signature Passive or personal Vow).

---

## 4. Wave 4 — Architecture, Performance & Bundle Diet

Target measurable wins on cold load, frame smoothness, and long-campaign maintainability:

1. **Bundle Diet — Cut `arcane-engine.js` from 497 KB to `< 240 KB`:**
   - Audit and split `src/services/systems.js` (`119.2 KB`) into focused lazy/tree-shakable modules (`bestiary.js`, `calendar-holidays.js`, `conditions-achievements.js`) and remove the ~70 unused legacy lookup exports (keeping thin re-exports only for verified external tests).
   - Remove or wire the `44` undispatched legacy cases in `src/context/reducer.js` (`1,840 lines`) and split `reducer.js` into 5 clean domain reducers (`core`, `combat`, `world`, `character`, `timeline`) combined in a thin root dispatcher—cutting reducer cognitive overhead by >60%.
   - Delete or integrate the 2 unimported services (`src/services/story-mutations.js`, `src/services/encounters.js`).
2. **Eliminate Streaming & Toast Re-Render Fan-Out (`GameContext.jsx`):**
   - Split `GameContext` into `GameDispatchContext` (stable `dispatch` ref—zero re-renders) + `GameStateContext` (or a lightweight `useGameSelector(selector)` backed by `useSyncExternalStore`), and isolate `streamingText` inside `NarrativeDisplay` (or a dedicated `StreamContext`) so `ContextMap`'s SVG hex map and `MmoSidebar` NEVER re-render during token streaming!
3. **CSS Token Unification & Cascade Cleanup (`index.css` + `mmo.css`):**
   - Deduplicate the 22 overlapping selectors between `src/index.css` (98.6 KB) and `src/mmo.css` (54.5 KB) into one layered design-token stylesheet (`tokens.css` → `base.css` → `layout-mmo.css` → `modals.css`) with zero `!important` overrides.
4. **IndexedDB Cold-Archive History Pagination (`db.js` + `storage.js` + `NarrativeDisplay.jsx`):**
   - Currently `storage.js` trims `history` at 300 entries and records `archivedHistoryCount`. Persist overflow pages (`entries 1..N-300`) into a dedicated IndexedDB `chronicleArchive` store keyed by `campaignId`, allowing players in 200+ turn campaigns to browse earlier days without bloating `localStorage` or React state!

---

## 5. Wave 5 — Local AI (Qwen4-Heretic / Basalt) & Nova Furry XL Verification

1. **Execute Live Hardware Benchmark Baseline (`npm run bench:local`):**
   - Run `npm run qwen` and `npm run bench:local` on the target 16 GB GPU and record real Turn 1 (cold/warm) and Turn 2 (KV prefix reuse) TTFT, `prompt_tokens`, decode tok/s, JSON delta validity, and slop count inside `docs/theplan.md`.
   - Measure actual KV prefix cache hit rates across 10 consecutive turns with the newly deduplicated `< 1,000`-token tail.
2. **Structured-Output Reliability & Model Fallback Matrix:**
   - Add an automatic single-retry JSON repair pass (`repairMalformedDelta`) only when `parseStateBlock` detects `truncated: true` or missing `choices`, falling back cleanly to deterministic `fallbackActionChoices` without stalling the turn.
   - Expose per-provider capability badges cleanly in `SettingsDrawer.jsx` (Basalt vs. llama.cpp `/slots` vs. Ollama vs. Cloud).
3. **Nova Furry XL Portrait & Multi-Stage Continuity:**
   - Validate installed checkpoint (`novaFurryXL_ilV180A.safetensors`), CLIP Skip `-2`, img2img denoise progression (`0.42 → 0.58`), and 1216×832 world map workflow live against `http://127.0.0.1:8188`, recording actual wall-clock render seconds and VRAM handoff safety.

---

## 6. Recommended Execution Priority

| Priority | Initiative | Estimated Effort | Player / Engineering Payoff |
| --- | --- | --- | --- |
| **P0 (Done in Wave 2.5)** | Live audit bugs (portrait signature, Purge Church Watch, Director enemy stats, transactional contracts), 34% prompt tail cut, CombatBanner chemistry/ActionSpecs, real Companion Gambits, Social Duel affordances, Vows, `bench:local` & `replay` | Completed & Verified | Immediate faster local turns, zero leaked contract/portrait bugs, richer live combat & social play |
| **P1 (Next)** | **Live `npm run bench:local` run + Wave 3.1–3.2** (Recurring Rivals + 6-floor Persistent Rift Delve with Extraction Portals) | Medium | Real hardware metrics + high-replayability open-world dungeon & rival stakes |
| **P2** | **Wave 3.3–3.5** (Church Checkpoints & Beastfolk Sanctuary routes, Anatomy-unlocked scene actions, Companion Loyalty Campfire scenes) | Medium | Deepens the signature furry/transformation & faction sandbox identity |
| **P3** | **Wave 4.1–4.2** (`GameContext` selector split + `systems.js` / `reducer.js` decomposition + CSS dedup) | Medium-High | Cuts main JS bundle ~50%, eliminates streaming UI jank, shrinks reducer to maintainable slices |
| **P4** | **Wave 4.4 & Wave 5.3** (IndexedDB cold archive past 300 entries + live Nova Furry XL img2img checkpoint tuning) | Medium | Supports 200+ turn campaigns & seamless portrait progression |
