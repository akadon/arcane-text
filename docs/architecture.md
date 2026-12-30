# Arcane Text — System Architecture Handbook

> **Version:** `3.0.0` · **Runtime Stack:** React `19.2.6`, Vite `8.4.2`, Node ESM Gateway, IndexedDB (`SAVE_VERSION = 9`) + CAS Guard, Service Worker `arcane-text-v6`, ComfyUI (SDXL Illustrious / Nova Furry XL + CLIP IP-Adapter Plus / DMD2 Turbo), Optional Local CPU GLiNER2.5 Sidecar, Kokoro / Orpheus / Qwen3-TTS, Web Audio HRTF Spatial Foley & Moonshine v2 STT · **Checked Codebase:** `425` source files (`<= 500` physical lines per code file, largest `app/styles/home.css` `491/500`) · **Zero-Cycle Enforcement:** `media/` & `app/state/reducers/`.

This handbook describes the v3 implementation. Use the [test scripts](../package.json) for the current command list and the [lockfile](../package-lock.json) for resolved versions. The [roadmap](./ideas.md) distinguishes working features from open usability checks.

---

## Table of Contents

1. [System Vision, Design Philosophy & Enforced Invariants](#1-system-vision-design-philosophy--enforced-invariants)
2. [Build, Runtime Topology & Complete Workspace Map](#2-build-runtime-topology--complete-workspace-map)
3. [Canonical State Schema, 10-Slice Reducers & Frontend Architecture (`app/`)](#3-canonical-state-schema-10-slice-reducers--frontend-architecture-app)
4. [Transactional Turn Lifecycle & Core Engine (`engine/turn/`, `engine/core/`)](#4-transactional-turn-lifecycle--core-engine-engineturn-enginecore)
5. [Deterministic RPG Rules, Identity Continuity & Living World (`engine/rules/`, `engine/world/`, `engine/catalog/`)](#5-deterministic-rpg-rules-identity-continuity--living-world-enginerules-engineworld-enginecatalog)
6. [Unified 5-Stage Extraction & Epistemic Memory (`engine/extraction/`, `engine/memory/`)](#6-unified-5-stage-extraction--epistemic-memory-engineextraction-enginememory)
7. [50-Agent Specialist Council v3, Model Harness & Two-Lane Gateway (`ai/`, `gateway/`)](#7-50-agent-specialist-council-v3-model-harness--two-lane-gateway-ai-gateway)
8. [Local Media Pipeline, ComfyUI Node Graph & Audio Theater (`media/`)](#8-local-media-pipeline-comfyui-node-graph--audio-theater-media)
9. [Hybrid Persistence, CAS Multi-Tab Sync, Migrations & Studio Exports (`media/saves/`, `public/sw.js`)](#9-hybrid-persistence-cas-multi-tab-sync-migrations--studio-exports-mediasaves-publicswjs)
10. [Verification Matrix, Test Suites & Developer Tooling (`tests/`, `tools/`)](#10-verification-matrix-test-suites--developer-tooling-tests-tools)

---

## 1. System Vision, Design Philosophy & Enforced Invariants

Arcane Text separates **deterministic RPG truth** from **probabilistic LLM storytelling**. Language models narrate scenes, voice NPCs, and propose bounded deltas; they **never** own authoritative HP, gold, equipment binding, contract terms, dice outcomes, witness memory, or save revisions.

### 1.1 Static Architectural Rules (`tests/check-architecture.mjs` & `eslint.config.js`)

Every `npm run lint` executes ESLint across three environment-scoped blocks followed by `node tests/check-architecture.mjs`:

| Rule | Enforced Scope | Exact Constraint |
| --- | --- | --- |
| **Physical Line Cap** | All `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.css`, `.py`, `.ps1`, `.html`, `.sh` files (`425` checked; excluding `node_modules/`, `dist/`, `.git/`, `__pycache__/`) | Strictly `<= 500` physical lines per file. Current largest file: `app/styles/home.css` (`491/500`). |
| **Zero React in Core Layers** | `engine/`, `ai/`, `media/`, `app/state/reducers/` | Importing `react` or `react-dom` fails the build. |
| **Engine Isolation** | `engine/` | May **not** import anything under `app/` except the pure reducer entry (`app/state/reducer.js`). Zero DOM or network calls. |
| **AI & Media Isolation** | `ai/`, `media/` | May **not** import any file under `app/`. |
| **Reducer & Presenter Isolation** | `app/state/reducers/`, `app/presenters/` | Reducers may not import `app/components/`, `app/views/`, or `app/presenters/`. Presenters may not import `app/components/` or `app/views/`. |
| **Acyclic Graphs (DFS)** | `media/` and `app/state/reducers/` | Full depth-first cycle detection; **0 circular imports** permitted. |
| **ESLint 3-Block Scopes** | `eslint.config.js` | Block 1: `**/*.{js,jsx}` (browser + React Hooks + React Refresh, ignoring `public/sw.js`). Block 2: `gateway/**/*.mjs` (Node globals). Block 3: `public/sw.js` (ServiceWorker globals). Must pass with **0 errors and 0 warnings**. |

### 1.2 Nine Runtime Invariants

| # | Invariant | Enforcing Modules & Symbols |
| --- | --- | --- |
| 1 | **Transactional Turn Atomicity** | `engine/turn/prepare.js` (`prepareTurnDraft`), `engine/turn/commit.js` (`commitTurnDraft`). Aborted streams or errors discard drafts without mutating committed state, turn count, gold, or RNG. |
| 2 | **Deterministic Seeded Replay** | `engine/rules/prng.js` (`createSeededRng`, `stableStateHash`). Salting `(rngSeed, turn, command)` produces identical hashes (`seed=4242 -> finalHash=cd8d8e67` across 7 turns). |
| 3 | **Epistemic Visibility Gate** | `engine/memory/chronicle-memory.js` (`filterVisibleSecrets`, `isNpcVisible`), `engine/world/society/witness-network.js` (`getWitnessScopedEvents`), `engine/turn/recap.js` (`buildStructuredRecap`). Hidden curses, unrevealed NPC refusals, and unwitnessed events never leak to uninformed actors or prompts. |
| 4 | **Consent vs. Inspection** | `engine/turn/delta-policies.js` (`classifyPlayerSpeechAct`), `engine/core/dock-clerk-adventure.js` (`findWork`), `engine/core/director.js` (`isCalmAction`). Questions, document reading (`"Read the signatures"`), refusals (`"I agree to nothing"`), and calm beats never accept offers, spawn quests, or provoke ambushes. |
| 5 | **Non-Destructive Social Memory** | `engine/extraction/schema-gate.js`, `engine/extraction/legacy-narration/delta.js`, `engine/turn/resolve-delta.js`, `app/state/reducers/social-memory.js`. Omitted, `null`, or blank `knowledge` is always a no-op; only explicit `correction: true` or `clearKnowledge: true` replaces or clears facts. |
| 6 | **Enforceable Contracts & Pins** | `engine/world/society/offers.js` (`upsertOffer`, `pruneOffers`, `summarizeOffersForPrompt`), `app/state/reducers/social-memory.js` (`PIN_CLUE`). Explicit IDs never merge on equal titles; zero prices freeze on acceptance; accepted obligations resist expiry and eviction; pins hash full text (FNV-1a) and retain up to 500 entries. |
| 7 | **Transfer-Level Gear Binding** | `app/state/reducers/gear.js` (`findBindingCurse`, `revealBindingOnSlot`), `app/components/Inventory.jsx`. `EQUIP_ITEM`, `UNEQUIP_ITEM`, and `REMOVE_ITEM` validate binding curses before moving either slot, reveal hidden bindings on refused swaps, and clean up dangling `itemId`s on removal. |
| 8 | **CAS Multi-Tab Persistence** | `media/saves/db.js` (`putSaveRecord`), `media/saves/storage.js` (`_checkLocalConflict`, `recordTabRevision`), `app/presenters/game/useSessionEffects.js`. Writes compare `expectedRevision` against stored revision, reject stale tabs with `SAVE_CONFLICT`, and never emit `'saved'` on memory-only/quota-failed writes. |
| 9 | **Server-Side Credential Isolation** | `gateway/text-gateway.mjs`, `gateway/credentials.mjs`. API keys are encrypted via Windows DPAPI, injected only by the local Node gateway on loopback requests, and never exposed to browser JS or `localStorage`. |

---

## 2. Build, Runtime Topology & Complete Workspace Map

```mermaid
flowchart TD
    APP["app/ (135 files) — React 19 UI, Presenters, Hooks, 11-Slice Reducers, 27 CSS files"]
    AI["ai/ (45 files) — Fine-Tuned 4-Batch Council (50 Contracts), Local NLI, KV Prompt Compiler, GM Mode"]
    MEDIA["media/ (37 files) — Acyclic Auto-Media Director, Prompt Tuner, ComfyUI/DMD2, HRTF Audio, IndexedDB v9"]
    ENGINE["engine/ (155 files) — Pure Deterministic RPG Engine, Rules, Living World, Modes, Extraction, Memory"]
    GATEWAY["gateway/ (3 files) — Local Node HTTP Proxy, Semantic Router, GLiNER2.5 Bridge & DPAPI Vault"]
    COMFY["Local ComfyUI Server (127.0.0.1:8188 via Vite /comfy HTTP+WS Proxy)"]
    UPSTREAM["Hosted Text APIs (Command Code / OpenUncensored via /api/text/*)"]
    SW["public/sw.js — Offline PWA Service Worker (arcane-text-v6)"]

    APP --> ENGINE
    APP --> AI
    APP --> MEDIA
    AI --> ENGINE
    AI --> GATEWAY
    MEDIA --> ENGINE
    MEDIA --> COMFY
    GATEWAY --> UPSTREAM
    APP -.-> SW
```

### 2.1 Vite 8 Build & Dev Configuration (`vite.config.js`)

- **Plugins:** `@vitejs/plugin-react` + `hostedText()` (mounts `gateway/text-gateway.mjs` middleware in both `vite dev` and `vite preview`).
- **Path Aliases (mirrored in `jsconfig.json`):** `@app -> ./app`, `@engine -> ./engine`, `@ai -> ./ai`, `@media -> ./media`, `@gateway -> ./gateway`.
- **ComfyUI Reverse Proxy:** `/comfy/* -> http://127.0.0.1:8188/*` with `ws: true`, `changeOrigin: true`, and `Origin: http://127.0.0.1:8188` header rewrite.
- **Rollup Code Splitting (`manualChunks`):**
  - `vendor-react`: all `node_modules` (`react`, `react-dom`).
  - `world-content`: `/engine/catalog/content/*` (stories, places, items, curses).
  - `core-catalogs`: `/engine/catalog/*` (gameData, itemCatalog, spellsCatalog).
  - Heavy modals (`HubBoardModal`, `RestModal`, `ShopPanel`, `ContextViewer`, `SettingsDrawer`, `UnifiedDrawer`, `LazyModals`, `GamemasterComposer`, `OraclePanel`, `HintPanel`, `StoryInfo`) are lazy-loaded via `React.lazy`.

### 2.2 Top-Level Workspace Inventory

| Directory | Files | Subdirectories | Primary Responsibility |
| --- | ---: | --- | --- |
| `app/` | 135 | `components/`, `views/`, `presenters/`, `hooks/`, `state/`, `styles/` | React 19 UI shell, Entry Interface, Session Zero, World Hub, Living Atlas 2.0, presenters, hooks, 11-slice reducers (`features.js`), 27 CSS files. |
| `engine/` | 155 | `core/`, `turn/`, `extraction/`, `memory/`, `rules/`, `world/`, `catalog/` | Pure deterministic game engine, transactional turns, ConText/FrameNet SRL, RAG/PPR/Datalog/Evidence Graph, 5e/PF2e/Mythras/Cairn/Helios-9 rules, living world & campaign modes. |
| `ai/` | 45 | `agents/`, `harness/`, `narrator/`, `routing/`, `gm/` | Fine-tuned 4-batch shared-prefix council, local NLI canon gate, local control vectors, typed contracts, KV-cache prompt compiler, SSE streaming, anti-slop guard, Gamemaster Mode. |
| `media/` | 37 | `comfy/`, `prompts/`, `audio/`, `saves/` | Hands-free Story Auto media director, CLIP-75 prompt tuner, Nova Furry XL + DMD2 Turbo workflows, CLIP IP-Adapter Plus, Kokoro/Orpheus/Qwen3-TTS, 16-biome HRTF audio + leitmotifs, CAS IndexedDB v9 & exports. |
| `gateway/` | 3 | — | Local Node proxy (`text-gateway.mjs`), semantic router bridge (`semantic-router.mjs`) & Windows DPAPI vault (`credentials.mjs`). |
| `tests/` | 37 | `unit/`, `evals/`, `gateway/`, `e2e/` | Static DAG/line-cap checker, unit suites, adversarial evals, 4-persona playtest bots, deterministic replay, gateway tests, Playwright E2E. |
| `tools/` | 9 | — | `dev-server.mjs`, `configure-text.mjs`, `gliner-sidecar.py`, `bench-local.mjs`, `mock-llm.mjs`, `download-models.py`, ComfyUI & Qwen PowerShell launchers. |
| `public/` | 5 | — | `manifest.json`, `sw.js` (`arcane-text-v6`), `favicon.svg`, `icons.svg`, `crossing.svg`. |
| `docs/` | 3 | — | `architecture.md`, `ideas.md`, `ideas-new-features.md`. |

---

## 3. Canonical State Schema, 10-Slice Reducers & Frontend Architecture (`app/`)

### 3.1 Canonical Game State Schema (`app/state/initialState.js`)

The entire campaign state is a plain serializable JSON tree rooted in `initialState` (mirrored by `SAVE_VERSION = 9` in `media/saves/schema.js` and `media/saves/restore.js`):

| Domain | Key Fields & Default Shapes |
| --- | --- |
| **Session & UI Shell** | `screen` (`'setup'`), `username`, `gameStarted`, `loading`, `theme` (`'dark'`), `fontSize` (`'large'`), `activeModal`, `toast`, `roleMode` (`'player' \| 'gm'`), `guidedMode`, `combatStyle` (`'story' \| 'tactical'`), `difficulty`, `narrativeVerbosity` (`'enhanced'`), `ambientSound`, `campaignId`, `saveRevision`, `archivedHistoryCount`. |
| **Hero Identity & Vitals** | `character` (`name`, `sex`, `race`, `class`, `background`, `description`, `form`, `formDescription`, `formerNames`, `storyBody`, `bodyPreference`, `identityVersion`, `portraitIdentity`, `hp`, `maxHp`, `stats`, `status`), `level`, `xp`, `armorClass`, `armorType`, `shield`, `proficiencyBonus`, `hitDiceCurrent`/`hitDiceMax`, `exhaustion`, `conditions`, `deathSaves` (`successes`, `failures`, `stable`), `concentrating`, `bodyAnatomy`. |
| **5e Proficiencies & Magic** | `skillProficiencies`, `saveProficiencies`, `skillExpertise`, `featList`, `classes`, `damageResistances`, `damageVulnerabilities`, `damageImmunities`, `languages`, `senses`, `spellSlots` (`level1`..`level9`), `knownSpells`, `readyAction`, `buffs`, `curses`, `attunedItems`. |
| **Gear, Economy & Crafting** | `inventory`, `equipment` (keyed by slot), `resources` (`rations`, `torches`, `ammo`, `gold`, `components`), `credits`, `currencyName`, `shards` (`iron`, `arcane`, `hex`, `nanite`), `craftingMaterials`, `safehouse` (`owned`, `level`, `upgrades`), `worldExchangeRate`, `claimedRewards`, `availableRewards`. |
| **World, Atlas & Simulation** | `story`, `currentLocation`, `locationEnvironment`, `worldGraph` (`current`, `nodes`, `edges`), `worldClocks`, `factions`, `reputation`, `zoneStates`, `zoneChemistry`, `calendar` (`day`, `month`, `year`, `holiday`), `day`, `timeOfDay`, `weather`, `seasonalArc`, `simAdventurers`, `companions`, `activeTraps`, `puzzleNodes`, `legacyWorld`, `downtimeActivities`, `unlockedSystems`. |
| **Epistemic Memory & Offers** | `npcMemory` (per-actor `conversationHistory`, `lastMet`, `relationship`, `knowledgeAbout`, `location`, `knownHeroIdentity`), `npcRefusals`, `npcVoices`, `moraleState`, `grudgeRegistry`, `worldOffers`, `pinnedClues`, `quests` (`active`, `completed`, `failed`), `codex` (`npcs`, `locations`, `factions`, `terms`), `loreFragments`, `establishedRules`, `visibilityTags` (`curses`, `npcs`, `rules`), `causalEvents`. |
| **Narrative, Fate & Pacing** | `history`, `turn`, `act`, `sceneType`, `narrativeMood`, `flags`, `actionChoices`, `recentChoiceHistory`, `sessionRecap`, `campaignArc`, `playerChoices`, `playerGoals`, `vows`, `whiteChecks`, `epiphanies`, `achievements`, `oracleHistory`, `progressTracks`, `rngSeed`, `chaosFactor`, `adaptationFactor`, `fate` (`spark`, `dread`), `strain` (`body`, `mind`, `hex`, `standing`), `fallout`, `restsSinceLong`, `guildRank`, `guildPoints`, `corruption` (`level`, `churchNotoriety`, `scars`), `socialCombat`, `socialDuel`, `dramaTokens`, `dramaticTraits`, `slopStats`, `pendingDefenses`, `storyShift*`. |
| **Media & Timeline** | `characterPortrait`, `portraitHistory`, `sceneIllustrations`, `worldMapArt`, `diceHistory`, `undoStack`, `redoStack`, `patchTimeline`, `timelineBranches`, `activeBranchId`. |

### 3.2 Complete 10-Slice Reducer Action Catalog (`app/state/reducer.js`, `app/state/reducers/`)

`reducer.js` dispatches sequentially across acyclic slice reducers until one returns a non-`undefined` next state:

| Slice File | Handled Action Types |
| --- | --- |
| `core.js` | `SET_USERNAME`, `START_GAME`, `SET_SCENE_TYPE`, `SET_ACT`, `SET_DIFFICULTY`, `SET_SEASONAL_ARC`, `DISCOVER_ARC_CLUE`, `SET_COMBAT_STYLE`, `SET_NARRATIVE_VERBOSITY`, `SET_TUTORIAL_SEEN`, `SET_FLAG`, `ADD_PUZZLE_NODE`, `UPDATE_PUZZLE_NODE`, `ADD_NARRATION`, `REPLACE_LAST_NARRATION_TEXT`, `UPDATE_LAST_NARRATION_IMAGE_TAGS`, `ADD_ACTION`, `ADD_SYSTEM`, `ADD_DAY_BREAK_MARKER`, `SET_LOADING`, `RESTORE_STATE`, `RESET_TO_SETUP`, `SET_THEME`, `SET_FONT_SIZE`, `SET_MODAL`, `SET_TOAST`, `SET_ACTION_CHOICES`, `SET_SCENE_FRAME`, `UPDATE_LAST_NARRATION_SPEECH_PLAN`, `SET_SAVE_REVISION`, `APPLY_AGENT_ENRICHMENT` |
| `character.js` | Composite router delegating to `identity.js` -> `vitals.js` -> `gear.js`. |
| `identity.js` | `UPDATE_CHARACTER`, `UPDATE_CHARACTER_FORM`, `UPDATE_STAT`, `CLEAR_KNOWN_SPELLS`, `SET_CHARACTER_PORTRAIT`, `SET_GOAL`, `UPDATE_GOAL_STATUS`, `REMOVE_GOAL`, `SET_MOOD`, `SET_CURRENCY_NAME`, `SET_SESSION_RECAP`, `SET_PENDING_DEFENSES`, `SET_GUIDED_MODE` |
| `vitals.js` | `DAMAGE_CHARACTER`, `CLEAR_STATUSES`, `ADD_CONDITION`, `REMOVE_CONDITION`, `TICK_CONDITIONS`, `ADD_DEATH_SAVE`, `RESET_DEATH_SAVES`, `STABILIZE_CHARACTER`, `SET_SPELL_SLOTS`, `USE_SPELL_SLOT`, `RESTORE_SPELL_SLOTS`, `ADD_KNOWN_SPELL`, `PREPARE_SPELL`, `SET_READY_ACTION`, `CLEAR_READY_ACTION`, `SET_PROFICIENCY_BONUS`, `ADD_SKILL_PROFICIENCY`, `ADD_SAVE_PROFICIENCY`, `ADD_SKILL_EXPERTISE`, `ADD_FEAT`, `MULTICLASS`, `SET_HIT_DICE`, `SPEND_HIT_DICE`, `RESTORE_HIT_DICE`, `SET_EXHAUSTION`, `ADD_DAMAGE_RESISTANCE`, `ADD_DAMAGE_VULNERABILITY`, `ADD_DAMAGE_IMMUNITY`, `ADD_LANGUAGE`, `SET_SENSES`, `SET_ARMOR_CLASS`, `SET_ARMOR_TYPE`, `SET_SHIELD`, `SET_CONCENTRATING`, `CLEAR_CONCENTRATION`, `COVER`, `LEVEL_UP`, `ADD_XP` |
| `gear.js` | `ADD_ITEM`, `UPDATE_ITEM`, `USE_ITEM_CHARGE`, `REMOVE_ITEM`, `EQUIP_ITEM`, `UNEQUIP_ITEM`, `ATTUNE_ITEM`, `UNATTUNE_ITEM`, `ADD_CURSE`, `REVEAL_CURSE`, `REMOVE_CURSE`, `CLEAR_CURSES` |
| `combat.js` | `SET_COMBAT`, `UPDATE_COMBAT`, `END_COMBAT`, `ADD_BUFF`, `TICK_BUFFS`, `CLEAR_BUFFS`, `ADD_QUEST`, `ADD_PROGRESS_TRACK`, `UPDATE_PROGRESS_TRACK`, `COMPLETE_PROGRESS_TRACK`, `UNLOCK_ACHIEVEMENT`, `SET_FACTION_STANDING`, `START_SOCIAL_COMBAT`, `UPDATE_SOCIAL_COMBAT`, `END_SOCIAL_COMBAT`, `ADD_TRAP`, `DETECT_TRAP`, `DISARM_TRAP`, `REMOVE_TRAP` |
| `journey.js` | `SET_LOCATION`, `REVEAL_ATLAS_NODE`, `ADD_DICE_ROLL`, `CLEAR_DICE_HISTORY`, `ADD_COMPANION`, `UPDATE_COMPANION`, `REMOVE_COMPANION`, `SET_REPUTATION`, `ADD_CRAFTING_MATERIAL`, `REMOVE_CRAFTING_MATERIAL`, `SET_AMBIENT_SOUND`, `SET_RESOURCE`, `ADJUST_RESOURCE`, `CONSUME_RESOURCES`, `ADD_DOWNTIME_ACTIVITY`, `UPDATE_DOWNTIME`, `COMPLETE_DOWNTIME`, `SET_MORALE`, `UPDATE_MORALE`, `ADD_LORE_FRAGMENT`, `REVEAL_LORE_PIECE` |
| `social-memory.js` | `NPC_MEMORY`, `UPDATE_NPC_RELATIONSHIP`, `RECORD_NPC_REFUSAL`, `CLEAR_NPC_REFUSAL`, `UPSERT_OFFER`, `PIN_CLUE`, `UNPIN_CLUE` |
| `timeline.js` | `PUSH_UNDO_STATE`, `POP_UNDO_STATE`, `REDO_STATE`, `COMMIT_TURN_PATCH`, `FORK_TIMELINE`, `SWITCH_TIMELINE`, `SET_CAMPAIGN_ARC`, `ADVANCE_TENSION`, `ADD_MILESTONE`, `RECORD_CHOICE`, `RESOLVE_CHOICE`, `SET_RULE`, `SET_NPC_VOICE`, `AMEND_LAST_TURN_PATCH`, `COMMIT_TURN_STATE` |
| `world.js` | `ADVANCE_WORLD_CLOCK`, `REPLACE_WORLD_CLOCK`, `ADD_WORLD_CLOCK`, `ADVANCE_FACTIONS_DAY`, `SET_FACTIONS`, `ADD_CODEX`, `SET_TIME`, `SET_WEATHER`, `INCREMENT_DAY`, `ADD_ORACLE_ENTRY`, `ADVANCE_CALENDAR`, `SET_CALENDAR_HOLIDAY`, `UPDATE_LEGACY_WORLD`, `ADD_SCENE_ILLUSTRATION`, `REMOVE_SCENE_ILLUSTRATION`, `SET_RNG_SEED`, `ADJUST_SPARK`, `ADJUST_DREAD`, `ADJUST_STRAIN`, `ADD_FALLOUT`, `CLEAR_FALLOUT`, `SET_RESTS_SINCE_LONG`, `ADD_GUILD_POINTS`, `ADJUST_SHARDS`, `ADJUST_CREDITS`, `UPGRADE_SAFEHOUSE`, `UNLOCK_SYSTEM`, `RECORD_CAUSAL_EVENT`, `RECORD_GRUDGE`, `SET_ZONE_STATE`, `SET_WHITE_CHECK`, `SET_SIM_ADVENTURERS`, `ADD_VOW`, `ADVANCE_VOW`, `ADD_EPIPHANY`, `REVEAL_SECRET`, `UPDATE_SLOP_STATS`, `ADJUST_CHAOS_FACTOR`, `SET_ADAPTATION_FACTOR`, `UPDATE_CHARACTER_FORM_TAGS`, `STORY_SHIFT`, `ADJUST_CORRUPTION`, `SET_WORLD_MAP_ART`, `SET_SOCIAL_DUEL`, `ADJUST_DRAMA_TOKENS`, `SHIFT_DRAMATIC_TRAIT`, `SET_ZONE_CHEMISTRY`, `SET_BODY_ANATOMY`, `REGISTER_REWARD`, `CLAIM_REWARD` |

### 3.3 Presenters, Hooks, UI Surfaces & CSS Cascade

- **Presenters (`app/presenters/`):**
  - `game/`: `localCommands.js`, `useCommandRouter.js`, `useTurnRunner.js`, `useTurnActions.js`, `postTurnEnrichment.js`, `useSessionEffects.js`, `useTimeline.js`, `useOpening.js`, `useGamemaster.js`, `usePanels.js`, `useShortcuts.js`, `useSpellSync.js`, `useGameEvents.js`, `panels.js`, `socialDuel.js`.
  - `reader/`: `useReader.js` (scroll/paged modes, TTS playback, turn-0-safe `handleTogglePin`, timeline forking), `references.js`, `sections.js`.
  - `atlas/`: `useAtlas.js`, `geometry.js`.
  - `art/`: `useRenderQueue.js` (ComfyUI portrait/scene/map queue, WS latent previews, cancellation).
  - `composer/`: `useComposer.js` (slash command palette, voice input, command history).
  - `home/`: `useHome.js` (IndexedDB adventure listing & resume).
- **Hooks (`app/hooks/`):** `useImageOrchestrator.js` (visual-delta gating & portrait lock orchestration), `useMediaSrc.js` (object URL lifecycle & cleanup for IndexedDB `mediaHash` blobs).
- **Entry Interface ("Obsidian Rift Monolith & Illuminated Folio"):**
  - `ContentGate.jsx`, `AdventureHome.jsx`, `Bookmark.jsx`, `SetupScreen.jsx`, `home.css`, `adventure.css`.
  - Full-bleed dual-realm inline SVG backdrop, 2×2 sculptural stretched-link Portal Deck, illuminated Bookmark & Character Bookplate, and CCv3 PNG Card Import Studio (`SetupScreen.jsx` & `HubBoardModal.jsx`).
  - **Playwright E2E DOM Contracts:** Fresh `AdventureHome` exposes strictly 4 visible primary buttons (`['Player mode', 'Gamemaster mode', 'Create character', 'Load']`) and `0` visible inputs/selects/textareas; Quick-Start defaults owner `'Wanderer'`; `SetupScreen` places the Race `<select>` first in DOM with `'Kitsune'`.
- **Living Atlas 2.0 (`ContextMap.jsx`, `app/views/atlas/Realm.jsx`, `app/styles/map.css`):**
  - Memoized SVG cartography driven by semantic `--map-*` tokens for Dark Obsidian, Light Parchment, and `data-realm="scifi"` Helios-9 (cyan hex-spire). Shares `quoteTravelRoutes` with `engine/turn/prepare.js`.
- **AI Workspace (`app/components/ContextViewer.jsx`):**
  - 4 tabs (`AI Context`, `NPC Memory`, `Established Rules`, `Agent Council`). Displays live token estimates, prose hygiene (`slopStats`), hidden-curse visibility counts, model scorecards, filterable per-turn specialist traces, JSON diagnostic export, and explicit `correction: true` / `clearKnowledge: true` memory editing.
- **CSS Import Cascade (`app/styles/` — 27 files, `>= 11px` floor):**
  - `index.css` imports `mmo.css` (`shell.css`, `hero.css`, `map.css`, `actions.css`, `panels.css`, `fate.css`, `contracts.css`, `story.css`, `feedback.css`) followed by `foundation.css`, `chronicle.css`, `drawers.css`, `commands.css`, `dialogs.css`, `creation.css`, `onboarding.css`, `inventory.css`, `abilities.css`, `encounters.css`, `commerce.css`, `combat-journal.css`, and `equipment.css`. Entry/reading overrides live in `home.css`, `adventure.css`, and `reading-room.css`.

---

## 4. Transactional Turn Lifecycle & Core Engine (`engine/turn/`, `engine/core/`)

```mermaid
sequenceDiagram
    participant User as Player / Composer
    participant Local as localCommands.js
    participant Prep as prepareTurnDraft()
    participant PreC as runPreTurnCouncil()
    participant LLM as ai-narrate.js + gateway
    participant Ext as 5-Stage Extraction
    participant Res as resolveDelta() + commitTurnDraft()
    participant PostC as runPostTurnCouncil()
    participant Save as Store.save() (CAS IDB v8)

    User->>Local: Submit input
    alt Local / read-only (/info, /name, /ask, /roll)
        Local-->>User: Immediate result (0 turns, 0 network)
    else Story turn
        Local->>Prep: prepareTurnDraft(committedState, command)
        Prep-->>Local: draft (ActionSpec, seeded roll, spell/combat pre-events, directorEvent)
        Local->>PreC: Stage-1 bounded fan-out (concurrency=5) -> Stage-2 scene_director
        PreC-->>Local: Unified scene brief
        Local->>LLM: Stream narration (frozen KV prefix + volatile ledger + brief)
        LLM-->>User: Live SSE chunks (StreamingPreview)
        LLM-->>Local: Final rawReply
        Local->>Ext: quote-mask -> json-heal -> delta -> entity-extract -> schema-gate
        Ext-->>Local: Clean prose + bounded updates[]
        Local->>Res: Apply policies, combat, resources, rewards, identity, patchTimeline
        Res-->>Local: committedState
        Local->>PostC: Async post-turn specialists (art, continuity, fact-check, hostility, etc.)
        Local->>Save: Debounced CAS write (expectedRevision) + tab-local revision sync
    end
```

### 4.1 Stage-by-Stage Turn Modules (`engine/turn/`)

| Module | Responsibility |
| --- | --- |
| `prepare.js` | Builds transactional `draft` from `committedState`: parses `ActionSpec`, quotes travel via `route-quote.js`, evaluates spell pre-events, executes pre-narration player attacks, runs seeded skill checks (`rolls.js`), and rolls Director events only when `!isCalmAction(command)`. |
| `prepare-combat.js` | Resolves named enemy targeting, pre-narration weapon strikes, and PRNG-salted combat rolls before narration begins. |
| `spells.js` | Validates spell slots/casting (`buildSpellPreEvents`), applies spell damage/healing/effects, and invokes `settleCombatVictoryDraft` immediately on spell kills so lethal spells close combat and settle XP/loot cleanly. |
| `rolls.js` | Deterministic d20/advantage/disadvantage resolution from `ActionSpec`, applying proficiency, expertise, equipment bonuses, and strain/exhaustion modifiers. |
| `delta-policies.js` | Classifies player speech acts (`classifyPlayerSpeechAct`: `isPureGreeting`, `isQuestion`, `isNegated`, `hasTravelIntent`, `acceptsWork`, `smallTalk`) and transformation exposure permission (`isTransformationExposureAllowed`). |
| `resolve-delta.js` | Applies whitelisted updates (`CHOICES`, `QUEST_UPDATE`, `OFFER`, `FLAG`, `LOCATION`, `RUMOR`, `CLOCK_TICK`, `ENEMY_DAMAGE`, `PLAYER_DAMAGE`, `CORRUPTION`, `STRAIN`, `CHARACTER_FORM`, `NPC_MEMORY`, `VOW`, `NPC_REFUSAL`, etc.) with speech-act guards. |
| `resolve-combat.js` | Applies enemy/player damage, threat-stage escalation, zone chemistry ticks, and unconditional combat round advancement while combat remains active. |
| `resolve-resources.js` | Enforces single-settlement gold guards (`goldSettledThisTurn`), quest updates, flag writes, and bounded loot generation. |
| `rewards.js` | Idempotent reward settlement (`claimEligibleReward`, `settleCombatVictoryDraft`) keyed by `claimedRewards` so retries never double-pay. |
| `transformation.js` | Evaluates transformation resistance saves (`evaluateTransformationDefense`) and tracks voluntary vs. resisted exposure. |
| `commit.js` | Finalizes `committedState`: appends narration/system entries, updates `followIdentity` and witness-scoped posture gaps, evaluates Story-Earned Callings, records `patchTimeline`, and aligns dawn `sceneMeta`. |
| `enrichment.js` | Applies validated post-turn specialist patches (`applyAgentEnrichment`) with bounded deltas and visibility-gate enforcement. |
| `recap.js` | Produces structured recaps (`buildStructuredRecap`) while filtering hidden/secret NPC refusals. |
| `fallback.js` | Deterministic local prose fallback (`buildLocalFallbackReply`) when offline or all providers fail. |

### 4.2 Core World & Offline Guided Modules (`engine/core/`)

- **`director.js`**: Evaluates `isCalmAction(command)` (calm/inquiry/negation precedence: waking, resting, eating, talking, questions, and negated hostility return `true`) and `rollDirectorEvent` (never spawns forced combat in `story` mode or on calm actions).
- **`dock-clerk-adventure.js` & `guided-scenes.js` & `delve.js`**: Full offline proof adventure (*The Missing Dock Clerk's Cylinder*) with state phases `market -> offer -> road -> evidence -> berth4 -> paid -> Vespera Port / Hollowbone Crypts delve`. `findWork` guards acceptance with three orthogonal predicates: `!negatedOrQuestion` (`?`, `not`, `never`, `nothing`, `nobody`, `who/what/why/...`), `!inspectionOnly` (`read`, `inspect`, `examine`, `check`, `look at`), and strict word-boundary `affirmativeAccept`.
- **`dawn.js`**: Unified dawn transition (`buildDawnEvents`) advancing day, calendar, weather Markov chain, rest/curse ticks, and faction turns atomically whether triggered by `DAY_BREAK` or `night -> morning`.
- **`world-genesis.js`, `seasonal-arcs.js`, `story-deck.js`, `hero.js`**: Deterministic seeded open-world builder (graph nodes, factions, clocks, furry SimAdventurers with species & coats, zone states, seasonal arc selection).

---

## 5. Deterministic RPG Rules, Identity Continuity & Living World (`engine/rules/`, `engine/world/`, `engine/catalog/`)

### 5.1 5e Mechanics, Spells & Gear Binding

- **5e Armor & Gear (`app/state/equipment.js`, `engine/catalog/itemCatalog.js`, `engine/world/item-generator.js`, `engine/world/economy/shop.js`):**
  - `armorBase` (`11..18`) across light (full DEX), medium (DEX capped at `+2`), and heavy (no DEX) armor, plus shields (`+2 AC`), magical bonuses, and 3-slot attunement.
  - `shop.js` generates real healing potions with dice/flat restoration and equippable magical gear.
- **Expanded Spellbook (`engine/rules/class-spells.js`, `engine/rules/spellbook.js`, `engine/catalog/spellsCatalog.js`):**
  - Full class spell tables for Wizard/Mage, Cleric, Rogue, Fighter/Warrior, Warlock, and **Ranger**, plus 19 expanded spells across levels 1–3.
- **Binding-Curse Transfer Validation (`app/state/reducers/gear.js`, `app/components/Inventory.jsx`):**
  - `findBindingCurse(state, item)` inspects both `state.curses` and `item.curse`.
  - `UNEQUIP_ITEM`, `EQUIP_ITEM` (implicit displacement of an occupied slot), and `REMOVE_ITEM` (dropping an equipped bound item) all refuse the transfer when bound and invoke `revealBindingOnSlot` so hidden bindings reveal themselves without moving either item or altering AC.
  - Removing an unequipped cursed item removes item-only binding curses and detaches surviving character curses (`itemId: null`, `originItemName`, `itemRemoved: true`) so zero dangling `itemId` pointers ever persist.
- **Tactical Open Combat, Zone Chemistry, Social Duel & Afterlife:**
  - `tactical-open.js` (enemy intents, boss villain actions, morale breaks, strain fallout, non-lethal defeat), `zone-chemistry.js` (elemental surface interactions), `social-duel.js` (dramatic traits, drama tokens, practice affordances), and `DeathSaves.jsx` (non-blocking `vital_mode` collapse at 3 failures so chat, reader, and afterlife spirit play continue seamlessly).

### 5.2 Continuity, Dual-Realm World, Offers & Sliding-Window Undo

- **Hero Identity & Witness Posture (`engine/world/hero-continuity.js`, `engine/world/society/witness-identity.js`):**
  - `followIdentity` splits `selfNamingRequest` (with negative lookahead `(?!\s+for\b)` on `"give me a new name"`) from `feralPetNamingRequest` (`/\bnew name for the pet\b/i`), enabling `"new name for the pet"` **only** when `heroIsFeral(hero)` is `true`. Upright heroes asking `"Give me a new name for the pet"` stay intact while feral heroes (`Ron -> Cinder`) rename cleanly.
  - `witness-identity.js` tracks `heroPosture` (`upright` vs `feral`) and computes `describeWitnessIdentityGap` when a witness sees the hero in a different form or under a new name.
- **Aurelia ↔ Helios-9 Dual-Realm Lens (`engine/world/realm-lens.js`):** Translates currency (`gold` vs `credits`), rumor propagation speed, atmospheric descriptors, and bio-scanner reactions across fantasy and sci-fi zones.
- **Story-Earned Callings (`engine/world/callings.js`):** Derives emergent hero callings from causal events, epiphanies, and player choices.
- **Enforceable Offer Lifecycle (`engine/world/society/offers.js`):**
  - Monotonic lifecycle: `heard(0) -> offered(1) -> accepted(2) -> fulfilled(3) -> paid(4)` (plus `declined` / `expired`).
  - **Explicit-ID Matching:** Exact `id` match first; title fallback runs **only** when `!hasExplicitId` and a unique `(title, compatible payer)` record exists.
  - **Zero-Value Lock & Expiry Guard:** Once `accepted`/`fulfilled`/`paid`, `payer`, `terms`, `rewardGold` (even `0`), and `advanceGold` (even `0`) are frozen, and `accepted`/`fulfilled` offers reject transitions to `expired` or `declined`.
  - **Retention & Prompt Priority:** `pruneOffers(list, 24)` retains **all** `accepted`/`fulfilled` obligations and trims inactive offers first (shared by `upsertOffer` and `Store._pack`). `summarizeOffersForPrompt` places active obligations first before filling remaining slots with recent `offered`/`declined` entries.
- **Living World & Sliding-Window Undo:**
  - `ecology/ecology.js` (Markov weather), `economy/market-sim.js` & `pricing.js`, `factions.js` (4-in-6 faction turns), `world-graph.js` + `route-quote.js` (shared travel quotes & guild discounts), `companions.js` (SimAdventurers & rank-gated gambits), `salvage-forge.js` (anti-arbitrage shard forging), `mod-loader.js` (declarative JSON Def Patch Packs), and `patch-undo.js` (`__windowPatch` sliding-window compression + `anchorHistoryPatchForCompaction`).

---

## 6. Unified 5-Stage Extraction & Epistemic Memory (`engine/extraction/`, `engine/memory/`)

```mermaid
flowchart TD
    RAW["Raw LLM Reply (Prose + <<<ARCANE_STATE_DELTA>>> / Fenced JSON / Legacy Tags)"]
    S1["1. quote-masker.js — segmentProseSpans() & maskNonNarration()"]
    S2["2. json-healer.js — String-aware curly-quote repair & balanced JSON extraction"]
    S3["3. legacy-narration/delta.js — Canonical delimiter precedence, artifact stripping, dedupe"]
    S4["4. entity-extractor.js — Prose entity extraction (Helios-9 digits + typed lowConfidenceSpans)"]
    S5["5. reconciler.js & schema-gate.js — Conflict resolution, numeric clamping & strict whitelist"]

    RAW --> S1 --> S2 --> S3 --> S4 --> S5
```

### 6.1 Extraction Bounds & Non-Destructive Memory

- **`schema-gate.js` Clamping:** Whitelists `weather`, `timeOfDay`, `sceneType`, `mood`, `act (1..3)`, `choices (<=4)`, `xp (0..500)`, `enemyDamage (0..200)`, `playerDamage (0..30)`, `hp/gold (-500..500)`, `sparkDelta (-3..3)`, `dreadDelta (-5..5)`, `corruptionDelta/churchNotorietyDelta (-2..3)`, `strain (-3..4)`, `offer`/`offers`, `npcMemory`, `npcRefusal`, `grudge`, `vow`, `progress`, `condition`, `loot`, `resource`, and bounded pass-throughs (`depth <= 2`, strips `__proto__`/`constructor`/`prototype`).
- **Omission-Safe `NPC_MEMORY` Pipeline:**
  1. `schema-gate.js` omits `knowledge` from `clean.npcMemory` unless `clipString(raw.npcMemory.knowledge, 140)` is non-empty.
  2. `legacy-narration/delta.js` omits `knowledge` unless `json.npcMemory.knowledge` is a non-empty trimmed string.
  3. `resolve-delta.js` dispatches `NPC_MEMORY` only when `knowledge` is non-empty and dispatches `UPDATE_NPC_RELATIONSHIP` independently for `relationship` deltas.
  4. `social-memory.js` resolves unique case-insensitive actor keys (`resolveNpcKey`, e.g., `lysa -> Lysa` when unambiguous), treats omitted/null/blank `knowledge` as a no-op, and replaces/clears `knowledgeAbout` **only** when `correction: true` or `clearKnowledge: true` is explicitly passed (used by `ContextViewer.jsx`).
- **Collision-Free `PIN_CLUE` (`social-memory.js` & `useReader.js`):**
  - Computes `clue_${turn}_${slug}_${hashClueText(text)}` (32-bit FNV-1a hex hash of the full text) so two same-turn clues sharing a 16-character prefix (e.g., `"The key is under stair A"` vs. `"The key is under stair B"`) always get distinct IDs.
  - Preserves turn `0` via nullish coalescing (`entry?.turn ?? state.turn ?? 0`) and retains up to `500` pins across save/restore.
- **Epistemic Retrieval (`engine/memory/`):**
  - `evidence-graph.js`: links clues, witnesses, locations, and subjects; detects 3+ unlinked clue clusters (`findUnlinkedClueCluster`) to trigger `mystery_weaver`.
  - `rag-index.js`: indexes chronicle documents with hybrid BM25 + character trigram scoring, filtered through `filterVisibleSecrets`.
  - `chronicle-memory.js` & `witness-network.js`: enforces witness-scoped facts (`getNpcVisibleFacts`, `getWitnessScopedEvents`) and adjacent-location rumor spread.

---

## 7. 50-Agent Specialist Council v3, Model Harness & Two-Lane Gateway (`ai/`, `gateway/`)

### 7.1 Complete 50-Agent Roster (`ai/agents/specs.js`)

All 50 specialist micro-chats are whitelisted identically in `ai/agents/specs.js`, `ai/routing/text-providers.js` (`ALLOWED_AGENT_IDS`), and `gateway/text-gateway.mjs`, and each has a typed fail-closed schema in `ai/harness/contracts.js`.

#### Pre-Turn Specialists (17)

| Agent ID | Group | Max Tok | Temp | Timeout | Responsibility |
| --- | --- | ---: | ---: | ---: | --- |
| `intent` | pre | 220 | 0.15 | 4200ms | Classifies speech act, resolves short replies, flags info-only questions. |
| `emotion_tone_detector` | pre | 200 | 0.25 | 3800ms | Tracks player emotional posture, subtext, and interpersonal continuity. |
| `spatial_stage_director` | pre | 200 | 0.20 | 3800ms | Tracks physical staging, carried objects, sightlines, and exits. |
| `ecology_weather_director` | world | 180 | 0.30 | 3600ms | Converts weather, light level, and survival affordances into sensory cues. |
| `rumor_gossip_scout` | world | 180 | 0.45 | 3600ms | Surfaces grounded local chatter strictly from witnessed events. |
| `threat_telegraph_director` | pre | 200 | 0.25 | 3800ms | Provides fair warning signs and peaceful exits when danger nears. |
| `npc_minds` | minds | 280 | 0.35 | 4500ms | Tracks present NPC moods, agendas, and witness boundaries. |
| `npc_persona` | minds | 220 | 0.40 | 4400ms | Runs one isolated private micro-chat per present NPC with ONLY their witnessed facts. |
| `world_pacing` | pre | 200 | 0.30 | 4200ms | Detects beat loops, protects calm scenes, nudges subtle world motion. |
| `rules_adjudicator` | pre | 220 | 0.20 | 4200ms | Audits roll fairness, class/form leverage, and proportionate failure. |
| `combat_choreographer` | pre | 220 | 0.30 | 4200ms | Tailors story vs. tactical combat tempo, surface exploits, and exits. |
| `afterlife_spirit_director` | pre | 220 | 0.25 | 4200ms | Maintains post-death spirit-vs-body separation and witness perception. |
| `arcana_director` | pre | 200 | 0.30 | 3600ms | Tracks spell resonance, ley-lines, zone chemistry, and Helios tech interference. |
| `morph_director` | minds | 220 | 0.35 | 3600ms | Tracks transformation sensations, paws/tail physics, and bystander cues. |
| `memory_curator` | pre | 220 | 0.20 | 3600ms | RAG-ranked selector of salient historical facts to prevent long-campaign amnesia. |
| `mystery_weaver` | pre | 220 | 0.35 | 4000ms | Fires **only** when Evidence Graph spots 3+ unlinked clues needing payoff. |
| `companion_mind` | minds | 220 | 0.45 | 4400ms | Gives active companions an inner voice, bond continuity, and campfire vignettes. |
| `scene_director` *(Stage-2)* | pre | 280 | 0.25 | 1600ms | Stage-2 synthesizer reconciling Stage-1 briefs (2800-char slice) into one contradiction-free plan. |

*(Note: `scene_director` is Stage-2 of Pre-Turn; counting `mystery_weaver` + `scene_director`, Pre-Turn comprises 18 entries in `specs.js`, Post-Turn 22, Interactive 10 = 50 total.)*

#### Post-Turn Specialists (22)

| Agent ID | Group | Max Tok | Temp | Timeout | Responsibility |
| --- | --- | ---: | ---: | ---: | --- |
| `npc_agenda_simulator` | minds | 200 | 0.35 | 5500ms | Runs isolated micro-chats for offscreen NPCs to advance personal goals. |
| `art_director` | post | 240 | 0.25 | 5000ms | Builds Nova Furry XL Danbooru tags, feral/duo modes, and visual-delta checks. |
| `visual_continuity_auditor` | post | 220 | 0.15 | 5000ms | Locks wardrobe, coat, injuries, and feral vs. anthro consistency across scenes. |
| `hostility_safety_auditor` | post | 200 | 0.15 | 5000ms | Flags unprovoked NPC aggression or unsolicited rewards to re-ground next turn. |
| `vow_goal_tracker` | post | 200 | 0.15 | 5000ms | Detects earned progress toward sworn vows and active player goals. |
| `clock_tension_detector` | world | 200 | 0.15 | 5000ms | Audits natural advancement/slowdown of active world clocks (`-1..+1`). |
| `codex_lore_curator` | world | 220 | 0.20 | 5500ms | Captures notable world terms, customs, and relics without spoilers. |
| `continuity` | post | 320 | 0.15 | 7000ms | Filters scenery from real NPCs; tracks offers, witness facts, and canon rules. |
| `relationship_detector` | minds | 260 | 0.20 | 6000ms | Detects bounded trust shifts, standing NPC refusals, and voice cues. |
| `body_identity_detector` | post | 220 | 0.15 | 5000ms | Tracks feral vs. upright posture, exposure telegraphing, and portrait cues. |
| `extraction_verifier` | post | 200 | 0.10 | 4500ms | Fires **only** on ambiguous `lowConfidenceSpans` from `engine/extraction`. |
| `fact_checker` | post | 240 | 0.10 | 6000ms | Audits prose against hero name, feral form, death state, location, and witnesses. |
| `faction_diplomat` | world | 220 | 0.20 | 6000ms | Applies bounded `[-1, +1]` standing ripples from what factions actually heard. |
| `cartographer` | post | 240 | 0.20 | 6000ms | Validates place names, updates location summaries, extracts rumored landmarks. |
| `loot_inventory_auditor` | post | 220 | 0.10 | 5500ms | Catches spurious regex item grabs on current turn and detects consumed items. |
| `quest_detective` | post | 240 | 0.20 | 6000ms | Marks completed quest objectives and captures non-duplicate clues. |
| `atmosphere_director` | world | 200 | 0.30 | 5500ms | Tracks lighting mood, sensory anchors, weather hints, and ambient audio tracks. |
| `choice_architect` | post | 300 | 0.45 | 6500ms | Upgrades weak or repetitive action suggestions with form-aware options. |
| `prose_critic` | world | 200 | 0.15 | 5500ms | Scores coherence, repetition, POV drift, and hostility drift for next turn. |
| `dialogue_voice_director` | world | 280 | 0.20 | 6000ms | TTS-gated agent assigning speaker emotions and Kokoro voices to quoted lines. |
| `world_simulator` | world | 220 | 0.40 | 6500ms | Produces quiet offscreen faction ripples and living-world rumors between scenes. |
| `chronicler` | world | 260 | 0.25 | 7500ms | Periodically distills open threads and NPC arcs into safe chronicle memory. |

#### Interactive / On-Demand Specialists (10)

| Agent ID | Max Tok | Temp | Timeout | Responsibility |
| --- | ---: | ---: | ---: | --- |
| `lore_oracle` | 480 | 0.25 | 12000ms | Answers turn-free `/info` questions and interprets Oracle rolls from visible facts. |
| `shopkeeper_agent` | 220 | 0.45 | 8000ms | Powers live in-character haggling and deal pitching inside shops. |
| `hint_strategist` | 260 | 0.35 | 8000ms | Generates 3-tier spoiler-free hints plus a peaceful alternative. |
| `character_architect` | 320 | 0.55 | 9000ms | Weaves grounded appearance, backstory, and portrait visual lock on demand. |
| `duel_opponent` | 220 | 0.50 | 7000ms | Generates live in-character counter-arguments and tells during Social Duels. |
| `gm_coach` | 240 | 0.35 | 7000ms | Suggests checks, DCs, and NPC reaction hooks after each AI Player action in GM Mode. |
| `dream_campfire_weaver` | 240 | 0.55 | 8000ms | Weaves atmospheric rest reflections, quiet dreams, and companion moments. |
| `contract_board_curator` | 320 | 0.45 | 8000ms | Generates local guild notices and leads tied to active clocks and factions. |
| `item_appraiser_agent` | 240 | 0.35 | 7500ms | Inspects item craftsmanship, history, and use without spoiling hidden curses. |
| `codex_historian_agent` | 300 | 0.25 | 8000ms | Synthesizes witnessed facts, evidence links, and open threads for any Codex entry. |

### 7.2 Council Presets, Shedding, Two-Lane Pool & Prompt Compiler

- **Presets (`COUNCIL_PRESETS`):** `full` (50 agents), `balanced` (16 core agents), `economy` (8 low-latency agents), `light` (4 minimal agents), `classic` (single narrator call).
- **Zero-Token Smart Shedding (`orchestrator.js`):** `computeTurnChangeMask(state, command)` classifies turns (`tier: 'quiet' | 'active'`, `hasNpc`, etc.). Under `economy` or `balanced` + `quiet`, non-essential pre-turn agents are shed before any HTTP call is issued. Stage-1 fans out via `runPooledTasks` (`concurrency = 5`, `3800ms` budget), followed by Stage-2 `scene_director` (`1600ms`).
- **State Isolation (`registry.js`):** `fact_checker` (`lastFactCheck`), `hostility_safety_auditor` (`hostilityWatch`), `prose_critic` (`lastQualityCue`), `world_simulator` (`worldPulse`), `atmosphere_director` (`atmosphereAnchor`), and `visual_continuity_auditor` (`visualContinuity`) maintain isolated slots that never overwrite each other and are wiped on load/resume via `clearCampaignCouncilCues()`.
- **Two-Lane Cooldown Pool (`ai/agents/pool.js`):** Separates provider cooldowns into `agent`, `story`, and `shared` lanes. A `429` rate limit on a specialist cools down only the `agent` lane (never stalling primary narration); a `402` credit exhaustion cools down the `shared` lane across both.
- **KV-Cache Prompt Architecture (`ai/narrator/ai-prompt.js`, `ai/harness/prompt-compiler.js`):** Splits the **Frozen System Prefix** (byte-stable rules, tone, story seed for provider KV-cache hits) from the **Volatile State Ledger** (`compressStateForContext`, default `1600`-token budget, verbosity rules: `classic` 3–5 sentences, `enhanced` 160–240 words, `literary` 260–400 words).
- **Streaming, Guards & GM Mode:** `ai-narrate.js` enforces chunk-stall timeouts and salvages substantive truncated replies (`>= 160` chars); `output-guard.js` runs post-`<think>` refusal detection; `slop-guard.js` tracks cliché density; `gm-mode.js` + `gm-control-panel.js` power Grounded Gamemaster Mode (stripping partial `<<<PLAYER_META` delimiters) and the 6-mode Story Writer.

### 7.3 Local Security Gateway (`gateway/text-gateway.mjs`, `gateway/credentials.mjs`)

| Endpoint | Method | Max Body | Upstream Target & Contract |
| --- | --- | ---: | --- |
| `/api/text/status` | `GET` | — | Returns `{ openuncensored: boolean, light: boolean, utility: string \| null }`. |
| `/api/text/openuncensored/v1/chat/completions` | `POST` | 384 KB | Primary SSE streaming or JSON narration. Routes `deepseek/deepseek-v4-flash` to Command Code (if key exists) and `ALLOWED_NARRATOR_MODELS` to OpenUncensored. |
| `/api/text/agent` | `POST` | 64 KB | Non-streaming specialist micro-chats (`max_tokens` `16..600`, `temperature` `0..0.8`, `messages` `1..12`, `<= 48,000` chars). Strictly checks `ALLOWED_AGENT_IDS` (50). |
| `/api/text/tip` | `POST` | 384 KB | Static D&D tip topics (`combat`, `exploration`, `dialogue`, `inventory`); zero player story text sent. |
| `/api/text/inventory` | `POST` | 384 KB | Visible-only `gearSnapshot` equipment advice; zero hidden curses or story prose sent. |

- **Security Controls:** Rejects non-loopback sockets (`127.0.0.1`, `::1`), requires `Host` loopback + same-origin `Origin`/`Sec-Fetch-Site: same-origin` + `X-Arcane-Text: 1` header, enforces `application/json` content-type, uses `redirect: 'error'`, reads keys exclusively from Windows DPAPI (`credentials.mjs`), and strips `<think>...</think>` blocks from non-streaming responses.
- **Abort, Sticky Sessions & Credit Detection:** Aborts upstream `fetch` immediately on `req.once('close')` (incomplete request), `res.once('close')`, or timeout (`25s` agent / `120s` story). Sends campaign-sticky `CommandCode-Session-Id` for narrative turns and fresh UUIDs for utility/agent calls. Inspects both JSON `error.code` and raw error text for credit exhaustion (`402 insufficient_credits`).
- **Provider Failover Order (`ai/routing/text-providers.js`):**
  - `STORY_ROUTES`: `commandcode (deepseek/deepseek-v4-flash)` -> `openuncensored (deepseek-v4.1-flash-1214-uncensored)` -> `glm-5.3-flash-uncensored` -> `deepseek-v4.1-flash-1017-uncensored` -> `deepseek-v4.1-flash-0910-uncensored`.
  - `AGENT_ROUTES`: `commandcode (deepseek/deepseek-v4-flash)` -> `openuncensored (deepseek-v4.1-flash-1214-uncensored)` -> `glm-5.3-flash-uncensored`.

---

## 8. Local Media Pipeline, ComfyUI Node Graph & Audio Theater (`media/`)

### 8.1 Acyclic Media Graph

Shared prompt primitives live in leaf modules (`media/prompts/species-tags.js`, `media/prompts/render-settings.js`, `media/comfy/presets.js`), ensuring zero circular imports across `media/comfy/`, `media/prompts/`, `media/audio/`, and `media/saves/`.

### 8.2 Nova Furry XL ComfyUI Workflow Node Graph (`media/comfy/workflow.js`)

```mermaid
flowchart TD
    N1["[1] CheckpointLoaderSimple (novaFurryXL_ilV180A)"]
    N2["[2] VAELoader (optional SDXL VAE)"]
    N3["[3] LoraLoader (optional LoRA)"]
    N32["[32] ModelSamplingDiscrete (optional v_prediction + zsnr)"]
    N26["[26] PerturbedAttentionGuidance (PAG scale=1.5)"]
    N27["[27] CFGZeroStar (optional)"]
    N13["[13] CLIPSetLastLayer (Clip Skip -2)"]
    N45["[4,5] CLIPTextEncode (Positive & Dynamic Negative)"]
    DUO["[14..25] Optional Duo ConditioningSetAreaPercentage (x=0.0 & x=0.5, w=0.5) + ConditioningCombine"]
    LAT["Txt2Img: [6] EmptyLatentImage | Img2Img: [6] LoadImage -> [31] ImageScale(lanczos) -> [7] VAEEncode"]
    N8["[8] KSampler (Base Pass: euler_ancestral / karras, cfg=4.8, steps=26)"]
    HR_L["Latent Hi-Res: [11] LatentUpscaleBy(bislerp, 1.25x) -> [12] KSampler"]
    HR_P["Pixel Hi-Res: [28] VAEDecode -> [34,35] UpscaleModelLoader + ImageUpscaleWithModel -> [29] ImageScale -> [30] VAEEncode -> [12] KSampler"]
    N9["[9] VAEDecode -> Optional [33] ImageScale (Super-Sampled Resolution Lock)"]
    N10["[10] SaveImage"]

    N1 --> N3 --> N32 --> N26 --> N27 --> N8
    N1 --> N13 --> N45 --> DUO --> N8
    N2 --> N9
    LAT --> N8
    N8 --> HR_L --> N9 --> N10
    N8 --> HR_P --> N9
```

- **Canonical Resolutions (`CANONICAL_RESOLUTIONS`):** Portrait `832×1216`, Landscape Scene `1152×896`, Square `1024×1024`, World Map `1216×832` (`buildWorldMapWorkflow`: `pagScale=0`, `hiresFix=false`, strict no-character / no-text negative prompt).
- **Additional Workflow:** `buildIdeogramWorkflow` (`nodes 1..12`: `UnetLoaderGGUF`, `CLIPLoader[ideogram4]`, `VAELoader`, `Ideogram4Scheduler`, `EmptyFlux2LatentImage`, `BasicGuider`, `SamplerCustomAdvanced`).
- **Dynamic Negative Prompt Tiers (`buildNovaFurryNegativePrompt`):** Automatically adapts negatives for `feral` (`(anthro:1.5)`, `(bipedal:1.5)`, `(humanoid:1.4)`, clothing exclusions), `furry` (`human`, `four ears`), `hybridHuman`, and `nonFurryHumanoid`, plus sci-fi/tail/restraint exemptions when contextually requested.
- **ComfyUI Client (`media/comfy/client.js` & `health.js`):**
  - Streams live binary WebSocket latent previews (`ws://.../ws?clientId=...`) to the UI while sampling.
  - `cancelComfyPrompt` inspects `/queue` before interrupting/deleting so stale cancellations never kill an unrelated running prompt.
  - `detectComfyCapabilities` uses targeted cached `/object_info` probes instead of downloading the full multi-megabyte schema on every render.

### 8.3 Multi-Voice TTS & 13-Biome Procedural Audio (`media/audio/`)

- **TTS (`tts-local.js`, `media/prompts/speech.js`):** `splitSpeechSegments` separates narration from quoted dialogue; `selectTtsVoiceForSegment` maps NPC voice profiles (`gruff`, `warm`, `sharp`, etc.) to Kokoro voices with Web Speech API fallback.
- **Procedural Ambient Audio (`ambient.js`):** Synthesizes 13 biome-adaptive Web Audio soundscapes (`resolveAutoAmbient` maps biome + weather to `rain`, `forest`, `campfire`, `dungeon`, `tavern`, `scifi`, `harbor`, etc.) and supports automatic gain ducking (`duckAmbient`) while TTS is speaking.

---

## 9. Hybrid Persistence, CAS Multi-Tab Sync, Migrations & Studio Exports (`media/saves/`, `public/sw.js`)

```mermaid
flowchart TD
    STATE["Active Tab React State (state.saveRevision = R)"]
    PREP["_prepareWrite() & _checkLocalConflict(expectedRev)"]
    IDB["db.js — IndexedDB arcane_text_v8 (saves, media, events, timelines)"]
    LS["localStorage — Compact Copy (<=300 rows or <=80 lean rows)"]
    TAB["window 'arcane-save-revision' -> useSessionEffects -> SET_SAVE_REVISION"]
    BC["BroadcastChannel 'arcane_saves_sync' -> Warns OTHER tabs"]

    STATE --> PREP
    PREP -->|"existingRev > expectedRev"| CONFLICT["Reject: SAVE_CONFLICT + emit 'conflict' (Zero Mutation)"]
    PREP -->|"existingRev <= expectedRev"| IDB
    IDB --> LS
    LS --> TAB --> STATE
    IDB -->|"On commit"| BC
```

### 9.1 Compare-And-Swap (CAS) & Honest Persistence Status

- **IndexedDB `arcane_text_v8` (`media/saves/db.js`):** 4 object stores (`saves`, `media`, `events`, `timelines`) plus SSR/headless `MEMORY_FALLBACK`. `putSaveRecord(id, payload, { expectedRevision })` checks `existingRev > expectedRev` inside a single `readwrite` transaction and throws `Error.code = 'SAVE_CONFLICT'` without mutating the stored record.
- **Tab-Local vs. Cross-Tab Sync (`media/saves/storage.js`, `app/presenters/game/useSessionEffects.js`):**
  - Every write in the active tab (`useSessionEffects`, `useRenderQueue`, `useTimeline`, `SaveSettings`, `App`) calls `recordTabRevision(username, slot, saveRevision)`, firing tab-local `window` event `'arcane-save-revision'`.
  - `useSessionEffects.js` listens to `'arcane-save-revision'` and dispatches `SET_SAVE_REVISION` (guarded by `skipNextSaveRevRef` so it never triggers a redundant autosave).
  - Because `window` events never cross tabs, a second stale browser tab retains its older `saveRevision` and is strictly rejected with `SAVE_CONFLICT` while receiving the `BroadcastChannel('arcane_saves_sync')` toast warning.
  - Unload flushes fire on `pagehide` and on `visibilitychange` **only** when `document.visibilityState === 'hidden'`.
- **Honest Status Taxonomy (`arcane-persist-status`):**
  - `'saved'`: Full durable commit succeeded (or full non-truncated local write when IndexedDB is unavailable).
  - `'compact_only'`: Compact localStorage copy written while IndexedDB mirror is pending or unavailable for >300-entry chronicles.
  - `'degraded'`: IndexedDB unavailable/failed AND localStorage rejected the write (e.g., `QuotaExceededError`) — **never** reports `'saved'`.
  - `'conflict'`: Stale tab rejected by CAS `expectedRevision` guard.

### 9.2 Native `SAVE_VERSION = 9` Idempotent Normalizer (`media/saves/schema.js`, `cas-guard.js`, `restore.js`)

Legacy `v0 -> v7` migration ladders were retired in `v3.0.0` in favor of a single clean, idempotent `v9` normalizer (`migrate()` + `defaults()`) paired with extracted `media/saves/cas-guard.js` (`checkLocalConflict`, `recordTabRevision`, `arcane-save-revision` tab sync). Every save cleanly normalizes all core, evolution, v3.0 (`npcPersonalities`, `memoryRadarMuted`, `gearLoad`, `biTemporalFacts`, `delveTorch`), and live Volume 2 / campaign-mode domains (`attitude`, `ironmanLocked`, `intensityDirector`, `sessionZero`, `reactor`, `staminaDeck`, `activeChase`, `activeHeist`, `activeSiege`, `activePuzzle`, `lingeringInjuries`, `mysteryBoard`, `worldLegends`, `religions`, `nemeses`, `heroHooks`, `bonds`, `phobias`, `letters`, `futureLetters`, `rumors`, `settlements`, `npcSchedules`, `journalEntries`, `campaignMode`, `timeLoop`, `generation`, `legacyLineage`, `activeCartridges`, `datalog`, `sceneAffordances`, `epilogue`, `narratorPersona`, `voiceMode`, `readingPrefs`, `rlvrScores`).

### 9.3 Media Deduplication, Studio Exports & PWA (`media/saves/`, `public/sw.js`)

- **Media Blobs & GC (`db.js`):** Compresses images to WebP (`compressBlobToWebp`), hashes with Web Crypto `SHA-256` (`sha256Hex`), deduplicates in IndexedDB `media`, validates hashes on `.arcane.zip` import (rejecting forged 64-hex names), and reclaims unreferenced blobs via `pruneUnreferencedMedia(keepHashes)`.
- **Export Formats:**
  - **`.arcane.zip` (`db.js`, `zip.js`):** Pure-JS STORE-mode ZIP + CRC32 containing `campaign.json` + deduplicated `media/*` (capped at 250 entries / 128 MB on import).
  - **Obsidian Vault ZIP (`campaign-export.js`):** Markdown binder for Hero, NPCs, Locations, Quests, and interactive `Canvas/Realm-Map.canvas` JSON graph + Foundry payload export.
  - **Book Studio HTML/PDF (`chronicle-export.js`):** Print-ready `@page` illustrated chronicle (`buildPrintableChronicleHtmlAsync`) with async IndexedDB `mediaHash` inlining and HTML escaping.
  - **SillyTavern CCv3/CCv2 PNG Cards (`card-interop.js`):** Reads/writes `ccv3` and `chara` PNG text chunks for hero & companion import/export.
- **PWA Service Worker (`public/sw.js`):** Cache name `arcane-text-v6`, serving offline shell assets cleanly.

---

## 10. Verification Matrix, Test Suites & Developer Tooling (`tests/`, `tools/`)

### 10.1 Automated Verification Suites (14/14 Gates)

On 30 December 2026 the checkout at `dc6f716` had 437 tracked files. The architecture checker counted 425 source files. The module loader imported 344 JS and JSX files. Vite transformed 355 modules for production. These counts describe different sets. The [README](../README.md) lists the commands required beyond `npm test`.

The [mobile smoke test](../tests/e2e/ui-smoke.py#L376) checks horizontal overflow, reading order, narration position and touch target size. In this run the input started at y=854 on a 390×844 viewport and y=816.4 on a 320×740 viewport. Both positions were above the sidebar but below the visible bottom edge. These measurements come from a resized test page during play. They do not establish the initial position on a physical phone.

| Gate | Command | Test Files & Coverage | Verified Result |
| --- | --- | --- | --- |
| **Lint & Architecture** | `npm run lint` | `eslint.config.js` + `tests/check-architecture.mjs` (`425` files, `<= 500` lines, layer DAG, 0 cycles in `media/` & reducers) | **0 errors, 0 warnings** |
| **Module Loader** | `npm run verify:modules` | `tests/unit/verify-modules.mjs` (Vite SSR loads JS and JSX in `app/`, `engine/`, `ai/` and `media/` except `app/main.jsx`) | **344/344 passed** |
| **Core Engine** | `npm run verify` | `tests/unit/verify-core.mjs` -> `suites/core/` (`rules`, `simulation`, `campaign`, `campaign-files`, `integration`) | **60/60 passed** |
| **Boost Suite** | `npm run verify:boost` | `tests/unit/verify-boost.mjs` -> `suites/boost/` (`contracts`, `rules`: frozen prefix stability, typed contracts, 5e modifiers) | **19/19 passed** |
| **Deep Evolution** | `npm run verify:deep` | `tests/unit/verify-evolution.mjs` -> `suites/evolution/` (all waves + `combat-v3.mjs` + `vol2.mjs`: 50-agent & 4-batch council, 4-zone combat, 8 masteries, CAS conflicts, bi-temporal PPR, all 6 Volume 2 frontiers) | **97/97 passed** |
| **Gateway Security** | `npm run test:model` | `tests/gateway/model-tests.mjs` (loopback enforcement, auth stripping, streaming abort, specialist endpoints, error taxonomy) | **Passed** |
| **Extraction Eval** | `npm run eval:extraction` | `tests/evals/eval-extraction.mjs` (adversarial negation, quote-masking, reasoning-first schemas, Refusal-in-JSON, ConText/FrameNet SRL, coref-lite, Datalog, local NLI) | **85/85 passed** |
| **Harness Eval** | `npm run eval:harness` | `tests/evals/eval-harness.mjs` (30 capability routing, contract & telemetry cases) | **30/30 passed** |
| **Writer Eval** | `npm run eval:writer` | `tests/evals/eval-writer.mjs` (12 storytelling invariants: calm pacing, refusal, death continuity, witness bounds) | **12/12 passed** |
| **Router Eval** | `npm run eval:router` | `tests/evals/eval-router.mjs` (50 Three-Lane Intent Router, OOC isolation, IC dialogue escalation, 3-layer NPC personality & multi-step batching cases) | **50/50 passed** |
| **Playtest Bots** | `npm run eval:bots` | `tests/evals/playtest-bots.mjs` (4 adversarial headless personas + Dendryscope skein heatmap) | **4/4 passed** |
| **Campaign Replay** | `npm run replay` | `tests/evals/replay-campaign.mjs` (deterministic 7-turn campaign replay, `seed=4242`) | **Passed (`cd8d8e67`)** |
| **Production Build** | `npm run build` | `vite build` (`355` modules, Rollup manual chunking) | **Passed** |
| **Live Browser E2E** | `npm run test:ui` | `tests/e2e/ui-smoke.py` + `ui_campaign.py` (desktop + mobile `390×844` / `320×740`) + `ui-guided.py` (offline Dock Clerk flow, zero stray network calls) | **Passed** |

### 10.2 Developer & Operations Scripts (`tools/`)

| Script | npm Command | Purpose |
| --- | --- | --- |
| `tools/dev-server.mjs` | `npm run dev` | Starts Vite dev server with mounted `hostedText()` gateway & `/comfy` proxy on `http://localhost:5173`. |
| `tools/configure-text.mjs` | `npm run setup:commandcode`, `npm run setup:text` | Interactive CLI encrypting provider API keys into Windows DPAPI (`gateway/credentials.mjs`). |
| `tools/setup-comfy.ps1` / `start-comfy.ps1` | `npm run setup:comfy`, `npm run comfy` | Sets up and launches local ComfyUI server on `127.0.0.1:8188`. |
| `tools/gliner-sidecar.py` | `python tools/gliner-sidecar.py` | Optional local CPU GLiNER2.5 sidecar (`127.0.0.1:8788`, closed RPG ontology) behind `POST /api/extract/gliner`. |
| `tools/bench-local.mjs` | `npm run bench:local` | Benchmarks local endpoint latency. |
| `tools/mock-llm.mjs` | — | Local mock OpenAI-compatible SSE server for offline UI testing. |
| `tools/download-models.py` / `start-qwen.ps1` | — | Local model download and optional local Qwen runner helpers. |

---

## 11. Arcane Text v3.0 Upgrades Summary

- **Split-Model Routing, Local Backends & 4-Batch Council:** Added `V3_NARRATOR_TIERS` & `BUNDLED_AGENT_IDS` (`ai/routing/text-providers.js`), `llama-server`/`KoboldCpp` sampler adapters with `DRY -> Min-P -> Temp -> XTC` ordering, non-zero DRY range, XTC-off JSON lanes, and quantization guards (`ai/routing/local-adapters.js`), 4 shared-prefix Domain Bundles (`ai/agents/bundles.js`, `'bundled'` preset) with deterministic Stage-2 `mergePreTurnBriefs` (`engine/turn/merge-briefs.js`), reasoning-first `evidence`-before-verdict schema validation (`ai/harness/contracts.js`), Refusal-in-Valid-JSON + blank-after-`<think>` + `stripTrailingAssistantMenus` guards (`ai/harness/output-guard.js`).
- **Three-Lane Intent Router & IC Dialogue Sub-Loop:** Added sub-1ms `classifyThreeLaneIntent` & `detectDialogueEscalation` (`engine/turn/intent-router.js`), optional sidecar bridge (`gateway/semantic-router.mjs`), clock-pausing IC Dialogue Sub-Loop with deferred consolidation (`engine/turn/dialogue-subloop.js`), 3-Layer NPC Personality + `conflictActive` betrayal lock + 3-Tier Deterministic Wants (`engine/world/society/npc-personality.js`), multi-step benign batching & danger-halted Auto-Advance delves (`engine/turn/multi-step.js`), and the compact `Auto/Act/Chat/OOC` composer pill (`app/components/CommandInput.jsx`).
- **Tactical 4-Zone Combat & Non-Combat Mechanics:** Added 4-Zone Theatre-of-the-Mind (`engine/rules/combat/zones.js`), mechanical execution of all 8 D&D 2024 Weapon Masteries (`engine/rules/combat/masteries.js`), telegraphed enemy intents with `Push`/`Sap`/`Topple` counterplay interrupts, Mook Squad overflow kills, Dynamic Objectives, Clean Flee Campaign Loss, and Mighty Deed Stunt Die (`engine/rules/combat/intents.js`), 3-Band Resolution (`clean_hit` / `costly_hit` / `complication` in `engine/turn/rolls.js`), 2d6 Reaction Checks (`engine/rules/tactical-open.js`), and Blades-inspired Abstract Load, Flashbacks & Zone Claims (`engine/rules/flashbacks.js`).
- **Bi-Temporal HippoRAG 2 PPR, GLiNER2.5 & Calm Minimalist UI:** Extracted `media/saves/cas-guard.js`, added bi-temporal fact windows & witness belief queries (`engine/memory/evidence-graph.js`), pure-JS Personalized PageRank (`engine/memory/ppr-ranker.js`), append/invalidate-only Sleep-Time Consolidation (`engine/turn/sleep-consolidation.js`), optional `POST /api/extract/gliner` + `tools/gliner-sidecar.py` + `pruneOrphanRelations` (`engine/extraction/reconciler.js`), plus `TooltipCodex.jsx`, `CombatStrip.jsx`, and `MemoryRadar.jsx`.

---

## 12. Volume 2 Runtime Integration & Live Gameplay Features (`v3.1`)

All **41/41** Volume 2 and new gameplay modules are wired directly into the live game loop, prompt compiler, reducers (`app/state/reducers/features.js`), media pipelines, and calm UI (zero orphan library modules):

- **Fixed & Wired Volume 2 UI:** `TimelineBeads.jsx` passes numeric `turn` to `handleFork(turn)` with persisted `state.ironmanLocked`; `AttitudePill.jsx` dispatches `SET_ATTITUDE` into live state, narrator depth-0 cues (`ai/narrator/prompt-context-v3.js`), and `social-duel.js`; `VorplePopover.jsx` mounts inside `NarrativeDisplay.jsx` backed by `listLegalAffordances(state.sceneAffordances)`.
- **Engine & World Simulation Live Wiring:** `director.js` runs L4D 4-state `intensity-director.js` FSM + RimWorld `<=25%` decor ThreatPts + cartridge QBN `ink-storylets.js` + `tactical-ai.js` Utility ranking; `world-genesis.js` seeds `legends-nemesis.js`, procedural religions, settlements, NPC schedules, and `affordance-graph.js`; `dawn.js` runs `factions-assets.js` + Bannerlord regional prices, Dawn Letters & Letters to the Future, injury recovery, and Time-Loop resets; `delta-policies.js` runs `scope-srl.js` + `coref-lite.js` live; `prepare-systems.js` bridges PF2e Crunch/Mythras/Posture, Cairn Scars, Helios-9 Lancer Reactor Heat, Gloomhaven Stamina Cards, GOAP, Nemesis promotion, Spontaneous Magic/Omens/GUMSHOE, Chases, Heists, Sieges, and Companion Banter; `commit.js` writes immutable `datalog-store.js` datoms, diegetic Hero Journal entries, and `rlvr-oracle.js` quality scores.
- **AI & Media Live Wiring:** `ai/agents/orchestrator.js` runs `local-nli.js` before `fact_checker` (skipping the external LLM call on clean pass) and forwards full bundled cinematography/voice outputs (`cameraShot`, `expression`, `lighting`, `outfitTags`, `speechPlan`); `ai/agents/bundles.js` uses properly fetched `getLastNarration(state.history, 600)`, KV-stable `[CAMPAIGN ANCHOR]` + `[SCENE SNAPSHOT]`, local NLI pre-checks, and writes back to `setVisualContinuity`/`setHostilityWatch`/`setLastQualityCue`/`setLastFactCheck`; `ai/agents/client.js` enforces `inspectModelOutput` Refusal-in-Valid-JSON failover, `healPromptBoundary`, and `json_object` mode; `media/prompts/prompt-tuner.js` enforces CLIP-75 token budgeting, proper-name stripping on LLM image tags, tag conflict resolution, cinematography/injury cues, prose visual novelty gating, and smart negative prompts wired through `scene.js`, `portraits.js`, `workflow.js`, `useImageOrchestrator.js`, and `useRenderQueue.js`.
- **Hands-Free Story-Reactive Media (`media/prompts/auto-media-director.js`):** Defaults to `'dynamic'` (**Story Auto**) cadence — automatically painting scenes on openings, location/weather/time/form shifts, new NPCs, combat/chases/heists/sieges, rich action/magic/discovery/emotional beats, or every 2 turns without manual prompts or clicks, with automatic shot rotation (`wide_establishing` / `medium_action` / `close_up` / `dutch_combat` / `overhead_tactical`), automatic prose prop extraction, opt-in 4-step **DMD2 Turbo** preset, automatic World Map painting after 3 charted places, automatic portrait injury evolution, quiet background renders, 16-biome combat-aware ambient audio + NPC leitmotifs, and hands-free auto-TTS when Voice Mode is enabled.
- **New Playable Modes & Calm UI:** `SessionZeroModal.jsx` (6-question onboarding + One-Shot 5-Room, Daily Seed, Time-Loop, Inverted Dungeon, Helios-9 Guided modes), `AdventureHubModal.jsx` (Mystery Board + Brindlewood Bay Theorize, 2-action Downtime, Dawn Mail & Letters to the Future, Campfire Mode, Chase/Heist/Siege/Logic Puzzle/Reactor/Stamina Deck, `.arcane.zip` Cartridge Sandbox Validator, Play-by-Post signed turn packets, Generational Legacy +20y, Campaign Epilogue & Stats), `PreviouslyOnBanner.jsx`, `SceneFramingCard.jsx`, diegetic Hero Journal & Dyslexia/line-height prefs in `UnifiedDrawer.jsx`, and `/session0`, `/hub`, `/mystery`, `/downtime`, `/heist`, `/chase`, `/siege`, `/puzzle`, `/campfire`, `/letters`, `/future`, `/rumors`, `/schedule`, `/oneshot`, `/daily`, `/timeloop`, `/legacy`, `/epilogue`, `/overcharge`, `/stabilize`, `/omen`, `/spontaneous`, `/pbp`, `/seed`, `/helios`, `/voice` via `app/presenters/game/featureCommands.js`.
