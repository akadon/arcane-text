# Arcane Text — Overview, Improvement Ideas & Deep Technical Research

**Repo:** `C:\Users\aka\github\akadon\arcane-text`  
**Baseline:** `master` at `5e950b6` (+ uncommitted Stop-button abort fix in `src/components/GameScreen.jsx`, `src/services/ai-narrate.js`, `scripts/verify-evolution.mjs`, `scripts/ui-smoke.py`)  
**Date:** 2026-12-17  

---

## 1. Current State Overview

Arcane Text is a local-first, offline-capable React 19 + Vite PWA (`react` and `react-dom` only at runtime) combining deterministic JavaScript D&D 5e rules, a single connected open-world Atlas anchored in **Aurelia Crossing** (with sci-fi transit to **Helios-9 Arcology**), local **Qwen4-35B-A3B-Heretic** narration on Basalt-Ada (`/llm`), and local **Nova Furry XL** Illustrious rendering on ComfyUI (`/comfy`).

### What is solid today
- **Core engine & verification:** `npm run verify` (`52/52`), `npm run verify:boost` (`19/19`), `npm run verify:deep` (`21/21`), `npm run test:model`, `node scripts/verify-modules.mjs` (`90/90`), Vite production build (`167ms`), and Playwright `scripts/ui-smoke.py` all pass on the current working tree.
- **Persistence & GPU orchestration:** IndexedDB v8 (`src/services/db.js`) stores deduplicated WebP media and `.arcane.zip` campaign bundles; `src/services/ai-config.js`, `src/services/model-control.js`, and `src/services/comfyui.js` handle Basalt detection and Qwen/ComfyUI VRAM handoffs.
- **Stop-button abort (uncommitted):** `ai-narrate.js` and `GameScreen.jsx` now abort in-flight streams cleanly, discard partial prose, clear loading immediately, and never retry on user stop.

### Immediate small bugs still in the current tree
1. **State-restore regression in `src/components/GameScreen.jsx:784-789`:** `onStateRestored` replaced `images.resetForLoad()` with `inFlightRef.current = false;` instead of keeping both, so importing a `.arcane.zip` save will not reset the image queue or portrait signature.
2. **ESLint warning in `src/components/GameScreen.jsx:655`:** missing `state.classes` in the setup `useEffect` dependency array.
3. **Unfinished modal/CSS fixes left over from commit `5e950b6`:**
   - `src/mmo.css` references five undefined CSS custom properties (`--bg-panel`, `--border-gold`, `--gold-bright`, `--text-dim`, and `--font` in `src/index.css`), causing transparent health popovers and broken `button:focus-visible` outlines.
   - `src/components/RestModal.jsx:67` dispatches `INCREMENT_DAY` without `ADD_DAY_BREAK_MARKER`.
   - `src/components/GameModals.jsx:55` (`SaveLoadModal` `Del`) closes the modal instead of refreshing slots; `PortraitModal` `Save & Repaint` calls `onRepaint?.()` without passing `{ portraitIdentity: trimmed }` (stale closure).
   - `src/components/CharacterSheet.jsx:50` renders `+-1` for negative DEX initiative.
   - `src/App.jsx:42-62` keeps a legacy unescaped inline HTML `handleExport` separate from `src/services/chronicle-export.js`.

---

## 2. Deep Architectural Synthesis of Playtest Findings

Cross-referencing the codebase with the 26 playtest findings previously logged in `docs/issue-research-log.md` exposes six high-impact systemic gaps where the UI looks richer than the underlying loop behaves in play.

### 2.1 Real Combat Stakes: Player Damage & Combat-Only XP
- **Current gap:** `DAMAGE_CHARACTER` in `src/context/reducer.js` has zero callers anywhere in `src/`. `combat.playerHp` is read by prompts (`src/services/ai-narrate.js`) but never updated, `NEAR_DEATH` emitted by `ai-parser.js` is ignored in `GameScreen.jsx`, and `getEnemyNextIntent` (`src/services/tactical-open.js`) is decorative. Meanwhile, XP is handed out on every long paragraph (`parseNarrativeText` auto-XP) and via uncapped AI `xp` deltas.
- **Recommended architecture:**
  1. **Engine-resolved enemy turn:** On every combat round (after the player's action or failed check), roll each living enemy's telegraphed `nextIntent` against the player's effective AC using `BESTIARY` attack bonuses and damage dice (`src/services/systems.js`, `src/services/dice-engine.js`). Dispatch `DAMAGE_CHARACTER` and sync `combat.playerHp`, triggering `DeathSaves` at `0 HP`.
  2. **Handle `NEAR_DEATH`:** Map `NEAR_DEATH` in `GameScreen.jsx` to a real HP drop / Severe Fallout consequence rather than `default: break;`.
  3. **Strict combat-only XP:** Remove prose-length auto-XP completely and ignore AI `xp` outside active combat victory, keeping `finishOpenCombatVictory` (CR-scaled) as the single authoritative XP source.
  4. **Feed actual outcomes back to the GM:** Pass the exact rolled enemy hit/miss and new HP/conditions in Tier 4 of the next turn prompt so Qwen4 narrates real wounds instead of inventing harmless grazes.

### 2.2 True Multi-Turn Chat Integration & Rolling Memory
- **Current gap:** `buildTurnPrompt` in `src/services/ai-narrate.js` sends only two messages (`[system, user]`), flattening past turns into a single `Recent history` string with `> ` prefixes and hard-dropping older turns past the char cap (`generateSessionRecap` in `src/services/systems.js` is never called). Full unequipped inventory and quest objectives are also omitted from the main system prompt.
- **Recommended architecture:**
  1. **Role-structured transcript:** Emit `[system (frozen Tier 1–2 prefix), ...recent alternating user/assistant turns, user (Tier 4 volatile state + current action)]`. Strip JSON state blocks from past `assistant` messages so the model does not mimic stale deltas.
  2. **Preserve KV-cache prefix stability:** Keep `system` byte-identical across turns so Basalt-Ada / llama-server prefix caching stays hot; place volatile HP, gold, Day/Time, full inventory summary, active quest objectives, and RAG hits strictly in the final `user` turn.
  3. **Rolling chapter recap:** Whenever turns drop off the sliding window, fold them into a deterministic or lightweight rolling `sessionRecap` pinned at the top of the conversation window so promises and dialogue never silently vanish.

### 2.3 Day Progression, Gold Coercion & Safe City Gear
- **Days (`dayBreak` & time wrap):**
  - Include `Day ${state.day}` and explicit `dayBreak` instructions in `src/services/ai-prompt.js`.
  - Add deterministic phase wrap (`morning -> afternoon -> evening -> night -> morning` increments `day` once, avoiding double-increment when `dayBreak: true` is also sent).
  - Support natural sleep/wait commands (`sleep`, `wait until morning`, `camp for the night`) and dispatch `ADD_DAY_BREAK_MARKER` from `RestModal.jsx` and every day-increment path.
- **Gold pickup:** Coerce `Number(delta)` inside `ADJUST_RESOURCE` in `reducer.js`, parse numeric strings in `ai-parser.js`, and add a deduplicated prose-gold fallback in `parseNarrativeText` only when the JSON delta did not already report gold/loot.
- **City gear safety vs. wilderness risk:** Guarantee `generateShop()` and `generateShopMagic()` always produce `cursed: false, identified: true` items (analyzed before sale), reserving hidden curses strictly for unidentified wilderness/dungeon loot so equipping an unanalyzed amulet is an informed player gamble.
- **Multi-action economy:** Detect compound multi-clause commands (`and`, `then`, `;`, `, while`) in `handleCommand`. Either resolve only the primary declared action and prompt for follow-up, or charge an explicit extra check / `+1 Dread` / `+1 Strain` per extra major action so stacking four actions in one message is never free.

### 2.4 Transformation Defense, Permanence, Corruption & Species World
- **Fix false human-to-fox portrait bug first:**
  - Tighten `detectCharacterForm` (`src/services/narrative-parser.js`) so mentioning a fox NPC or a passing metaphor never mutates a Human hero's `form`. Require explicit player-directed transformation phrasing (`your ears stretch`, `you transform into`, etc.).
  - When `characterPortrait.promptSignature !== characterPortraitSignature(state.character)`, hide the mismatched stale portrait behind a clean placeholder instead of displaying the wrong species while ComfyUI is offline or busy.
  - Clear `portraitSigRef` when a portrait job fails or is aborted so retries always re-queue reliably.
- **Defended transformation gate:** Before forced Stage 1 (and optionally each escalation), offer a deterministic defense roll (Athletics / Will / Arcana / Spend Spark / Counter-Strike) rather than auto-advancing on any failed check. Only knowingly equipping an unidentified cursed item bypasses the defense gate.
- **Permanence, Corruption & Church:**
  - Add a dedicated `corruption` meter (`0–10`) separate from transient `strain`.
  - Make transformations sticky: replace the cheap 50 gp `Purification Rite` with a rare/costly ritual (e.g., Shrine/Temple quest or high gold + residual corruption scar + Church scrutiny).
  - Add a **Faith / Church** institution faction and a **species-attitude matrix** on world nodes (e.g., human/elven purist towns vs. beastfolk-solidarity enclaves vs. Aurelia's cosmopolitan hub) modifying shop prices, inn/service access, guard hostility, and dialogue tone.
  - Feed `corruption` into `src/services/action-choices.js`: as corruption rises, one of the 3 choices can surface an intrusive/darker instinct alongside a clear resistance/restraint option, with transparent risk/odds badges.

### 2.5 Paged, Non-Streaming Chat, Structured Micro-Blocks & Easy Magic/Skills
- **Non-streaming reveal:** Keep `narrateStreamWithRetry` for abort/timeout/retry reliability, but stop pushing partial chunks to `streamingText`. Show a calm writing state (`The Game Master is writing…` + Stop button) and reveal the finished, cleaned narration all at once on `onDone`.
- **Paged chronicle (`Prev / Next / Latest`):** Group history by `turn` (keeping player action + narration + system lines together on one page, with day dividers as page headers). If the player is reading an older page when a turn finishes, stay on that page and show a `"New page available → Latest"` pill instead of yanking scroll position.
- **Shorter structured narration + class discovery + NPC gating:**
  - Trim `VERBOSITY_RULES` in `ai-prompt.js` to tight action-and-consequence prose plus optional compact `sceneBlocks: { place, weather, event }`.
  - Add a 1-line class-driven passive lens (`Mage` senses wards/residue, `Rogue` spots exits/locks, `Warrior` reads stances/threats, `Cleric` senses corruption/omens, `Ranger` reads tracks/weather) revealing only one surface lead at a time.
  - Add explicit anti-hook NPC rules: NPCs never volunteer vague `"I heard the third temple has something"` teasers; concrete knowledge requires interrogation, payment/trade, persuasion, or being tricked.
- **Chat-first magic & skills:** Add a compact composer bar above `CommandInput` with a **Spells** popover (known/prepared spells, slots left, upcast level, 1-click Cast) and **Skills** picker (modifiers, proficiency, Adv/Dis toggle, sends `check <skill>`), plus argument autocomplete for `/cast `, `/skill `, `/save `, `/roll `, and fixing `/spells` so it opens the spell picker instead of sending the literal word `"spells"`.

### 2.6 Single-Layer Map Rework, Local/Fight Board & AI World Map Art
- **Single-transform Atlas:** Move terrain, biomes, routes, pins, and labels inside one `<g transform="translate(...) scale(...)">` world layer in `ContextMap.jsx` while keeping zoom/compass/HUD controls fixed in screen space. Use non-passive wheel listeners for cursor-anchored zoom, pinch zoom, `Center on Me`, and stable node coordinates (never auto-refitting/jumping every node when a new rumor is added). Fix the inverted `isWideViewport` breakpoint (`<= 1020` vs desktop) and make `MapModal` a true widescreen atlas overlay with light-theme map palettes.
- **Lower Local / Fight schematic panel:** Split `.mmo-map-pane` into top World Atlas (~58%) + bottom collapsible schematic panel (~42%) that automatically switches between:
  - **Local view** (current location exits/routes, NPCs present, detected traps, retryable White Checks, active clocks), and
  - **Fight board** when `state.combat?.active` (player vs enemy HP/AC/intent/threat-stage tokens; clicking an enemy prefills `strike <enemy>`).
- **AI-generated world map art (ComfyUI):** Keep geography deterministic in `worldGraph`, render a low-detail schematic PNG of charted nodes/biomes/routes (excluding `unseen` nodes to prevent spoilers), upload via `uploadComfyImageBlob`, and run a dedicated map `img2img` preset (`denoise ~0.40–0.50`, no-text/no-character negative prompt, landscape `1216×832`) persisted via `worldMapArt.mediaHash` in IndexedDB + `.arcane.zip`. Regenerate only on explicit user click, with graceful SVG fallback when ComfyUI is offline.

### 2.7 UI Simplification & 130% Default Scale
- **130% default visual scale:** Use scaled CSS typography/spacing tokens and adjusted grid breakpoints rather than naive root `zoom: 1.3` so 1440px desktop 3-column layout, 768px tablet, and 390px mobile stay overflow-free and modals fit `100dvh`.
- **Cut UI clutter:**
  - Slim `SettingsDrawer.jsx` (currently 720 lines) to an **Essentials** view (AI endpoint/model/Test/Save, Theme, Text size, Story Detail, Difficulty, Save/Export, New Game) with a single collapsed **Advanced** section for Local Model Memory, Qwen tuning, ComfyUI tuning, and ZIP/CCv3 tools.
  - Delete visible shortcut tables, `<kbd>` badges, and Settings Session Stats while keeping keyboard handlers active under the hood.
  - Hide Ambient Sound and TTS controls (and per-message chat TTS button) by default while preserving save-file migration fields.
  - Rename the sidebar's confusing `"Wanderer"` section to clear functional navigation (`Menu` / `Actions`) and fold the full `CharacterSheet` attribute/save/skill matrix behind a collapsed `Details` section.

---

## 3. Deep Research: D&D 5e/5.5e Data Ecosystem & Licensing Audit

### 3.1 Build-Time Static SRD Ingestion vs. Live APIs
Evaluating the December 2026 free D&D API landscape against Arcane Text's local-first architecture yields a clear split:

| Source / Category | Verdict for Arcane Text | Technical Rationale |
| :--- | :--- | :--- |
| **Open5e v2 (`api.open5e.com/v2/`)** pinned to `document__key=srd-2024` | **Use at build/dev time only** | Broadest hosted 2024 SRD 5.2 catalog (`339` spells, `330+` creatures, `24` classes/subclasses). Must pin `document__key=srd-2024` (Open5e silently ignores misspelled params like V1 `document__slug` and leaks third-party OGL/ORC books) and filter magic-item rarity client-side. |
| **5e-bits monorepo (`packages/5e-database`) & `adkinn/srd-5.2.1`** | **Best offline static source** | Zero latency, zero rate limits, pure `CC-BY-4.0` JSON suitable for compiling into static catalogs or `mod-loader.js` patch packs. |
| **`dnd5eapi.co` (`/graphql/2014`, `?lang=`)** | **Optional build-time helper** | Cleanest 2014 SRD 5.1 schema and built-in localization (`fr-FR`, `pt-BR`, `ru`), though `/api/2024` routes are still in rollout transition. |
| **Doungim REST/MCP, Moddable.Games MCP** | **Skip for runtime** | Local Qwen4 talks directly via `/llm` without an MCP host; Doungim mandates intrusive per-item brand/canonical-URL citations that clash with UI simplification. |
| **Remote Dice APIs (`Rolz`, `Provable.io`, `dddice`, `APIVerve`, `TinyFn`)** | **Skip** | `src/services/prng.js` (`mulberry32`) + `src/services/dice-engine.js` already provide zero-latency, offline, byte-replayable rolls. |
| **Campaign CRUD / Unofficial (`Kanka`, `World Anvil`, `Archivist`, `DDB`)** | **Skip** | Paywalled APIs, browser CORS blocks, or PAT token risks in a zero-backend SPA; `.arcane.zip` + CCv3 PNG cards already cover offline portability. |

### 3.2 Concrete Mod-Pack Expansion Path
Extend `VALID_TARGETS` in `src/services/mod-loader.js` (currently `['places', 'races', 'classes', 'storylets', 'threats', 'curses']`) to include `'spells'` and `'monsters'`, then add a dev-only script (`scripts/import-srd-pack.mjs`) that fetches pinned `srd-2024` spells, weapon masteries, and SRD creatures into an importable JSON Patch Pack. This powers Astra 6.3's `§16` (enemy attacks) and `§21` (chat spell picker) without bloating the base bundle or adding external runtime calls.

### 3.3 Public-Repo IP & Licensing Hygiene Finding
Wizards of the Coast's `CC-BY-4.0` SRD 5.1 and SRD 5.2.1 explicitly exclude WotC Product Identity monsters, and WotC actively issues DMCA takedowns against non-SRD JSON dumps. In the current repository:
- `src/services/systems.js` (`BESTIARY` lines 728, 743, 750) and `src/services/encounters.js` (lines 6, 11) currently include **`displacer_beast`**, **`mind_flayer`**, and **`beholder`**.
- **Action:** Rename and reskin those three entries to original / `CC-BY-4.0`-clean equivalents (e.g., *Mirage Panther*, *Mind Leech*, *Gaze Tyrant*) before keeping the repository public long-term.

---

## 4. Additional High-Leverage Improvement Ideas

Beyond the logged playtest fixes, five targeted upgrades will noticeably elevate long local furry D&D campaigns:

1. **Automated 100-Fight Combat & Economy Balance Harness (`scripts/sim-combat.mjs`):**
   Once enemy damage (`§16`) and combat-only XP (`§15`) are wired, run a headless seeded simulation across Levels 1–5 verifying that players actually lose HP, use healing/Safe Haven rests, never get one-shot on Turn 1, and advance levels at a steady cadence.
2. **Dedicated ComfyUI Workflow Presets (Portrait vs. Scene vs. World Map):**
   Split `buildNovaFurryWorkflow` (`src/services/comfyui.js`) into three clean presets:
   - *Portrait:* `832×1216`, locked base seed + staged `img2img` denoise (`0.35 / 0.55 / 0.75`), coat/markings identity anchor.
   - *Scene:* `1152×768` / `1024×768`, duo companion identity tags when a recruited furry companion is in the party.
   - *World Map:* `1216×832` schematic-to-`img2img`, dedicated cartography prompt and strict no-character / no-text negative prompt.
3. **Species-Aware Sensory & Physicality Cues in Prompts:**
   Feed the hero's species and active transformation stage traits (ears, tail, coat/scales, muzzle, claws, height, voice) as a compact 1-line cue in Tier 4 so Qwen4 weaves species physicality naturally into weather, combat, stealth, and adult/social scenes without over-describing on every turn.
4. **Companion Portrait Slots & Visual Party Strip:**
   Give recruited `SimAdventurers` / companions optional cached portrait thumbnails (`mediaHash`) using their stored `species` and `coat` fields so the Camp/Party drawer and duo scenes share visual continuity.
5. **Single-Pass Style & State Regression Eval (`scripts/eval-gm.mjs`):**
   Add an optional live-endpoint script hitting local Basalt-Ada (`Qwen4-35B-A3B-Heretic`) across 10 scripted prompts (combat damage, gold pickup, night-to-morning wrap, NPC interrogation without vague hooks, forced transformation defense, human hero staying human) to measure prompt compliance and KV-cache TTFT whenever `ai-prompt.js` changes.

---

## 5. Recommended Implementation Order

| Phase | Focus | Key Deliverables |
| :--- | :--- | :--- |
| **Phase 1: Truth & Stability** | Fix broken mechanics & regressions first | Restore `images.resetForLoad()` + lint dep in `GameScreen.jsx`; fix false human-to-fox form detection & stale portrait hiding; wire enemy attack HP damage (`DAMAGE_CHARACTER`) & `NEAR_DEATH`; lock XP to combat only; fix Day progression (`dayBreak`, wrap, `RestModal` marker) & gold coercion; guarantee safe city shop gear; reskin 3 non-SRD monsters. |
| **Phase 2: Chat & Play Loop** | Make every turn feel sharp & responsive | Switch to non-streaming reveal + paged `Prev/Next/Latest` chronicle; move `ai-narrate.js` to true alternating `user`/`assistant` turns + rolling summary; add short `Place/Weather/Event` blocks, class passive lens, NPC info gating, and compound-action economy; add inline composer `/cast` spell & `/skill` pickers. |
| **Phase 3: Transformation & World Depth** | Fulfill core furry D&D theme | Add pre-transformation defense gate; add `corruption` meter, costly Purification Rite, Church faction, species-prejudice city matrix, and corruption-influenced choices. |
| **Phase 4: Map & Tactical Board** | Fix map UX & add encounter board | Rework `ContextMap.jsx` onto a single world transform layer with stable coordinates, cursor/pinch zoom, light theme, and full widescreen modal; add lower Local/Fight schematic board; wire ComfyUI schematic→`img2img` AI world map art. |
| **Phase 5: 130% Simplified UI & SRD Packs** | Cut clutter & scale cleanly | Define missing CSS tokens & light-theme contrast; roll out 130% default scale; slim `SettingsDrawer` to Essentials + collapsed Advanced; remove shortcut/sound/stats clutter; rename `"Wanderer"` nav; extend `mod-loader.js` with `spells`/`monsters` + build-time SRD 5.2.1 importer. |


---

## 6. Pass-3 Expansion Blueprint Audit (Reality Check Against Current Code & Playtest Goals)

The Pass-3 Expansion Blueprint contains several standout systemic designs, but it was written against an older snapshot of the repo and must be reconciled with both the current `5e950b6` codebase and the user's real playtest priorities.

### 6.1 Outdated Assumptions in Pass-3 (Already Built or Superseded)
- **Already implemented in `5e950b6`:** IndexedDB v8 + WebP media storage (`src/services/db.js`), `.arcane.zip` export/import, JSON-patch undo/redo & timeline branching (`src/services/patch-undo.js`), frozen 4-Tier KV-aligned prompt (`src/services/ai-prompt.js`), hybrid BM25+trigram RAG (`src/services/rag-index.js`), anti-slop hygiene (`src/services/slop-guard.js`), Safe Haven resting (`src/services/rest-rules.js`), Companion Gambits (`src/services/companions.js`), and CCv3 PNG card interop (`src/services/card-interop.js`).
- **Deleted/changed files:** Pass-3 targets `src/services/combat.js` (removed in `5e950b6`; tactical combat now lives in `src/services/tactical-open.js` + `src/components/CombatBanner.jsx` + `GameScreen.jsx`).
- **Hardware/runtime mismatch:**
  - Pass-3 assumes `llama-server` `/slots/0` save/restore; your live Qwen4 server runs **Basalt-Ada** (`C:\llama.cpp\basalt-serve-console.ps1`), which handles caching natively and returns `404` on `/slots/0`.
  - Pass-3 assumes **Ideogram 4.6 Dev** + **Flux.1 Kontext GGUF** (SFW-censored); your live uncensored furry pipeline is **Nova Furry XL Illustrious** (`novaFurryXL_ilV180A.safetensors`) on ComfyUI.
- **UX direction clash:** Pass-3's Tier-2 **Speculative Prefetching** (streaming Choice 1 while reading) and **MUD Aliases / Dual-Tempo / XYFlow DAG** run counter to your playtest feedback requesting **non-streaming completed pages**, **less UI/stats/shortcut chrome**, and **fixing core gameplay truth first** (HP damage, combat-only XP, working days, permanent corrupting transformations, species prejudice, and a working single-layer map).

### 6.2 Highest-Value Pass-3 Ideas Worth Harvesting Later (Into Opt-In Packs)
1. **Bi-Temporal Memory Edges (`valid_from` / `valid_to` + `witnessIds[]`):** Direct upgrade to `src/services/chronicle-memory.js` and `src/services/rag-index.js` — prevents superseded world facts from contradicting current play while staying 100% browser-local in IndexedDB.
2. **Graph-Distance Rumor Propagation & Decay:** Fits naturally onto `worldGraph` (`src/services/world-graph.js`) so news from Vespera Port or Helios-9 takes days to travel and mutates by faction spin — reinforces your "NPCs only share what they plausibly know" rule (`§7`).
3. **Rift Bleed Contamination (`Moonthorn Glade` ↔ `Helios-9 Arcology`):** Mechanizes the fantasy-vs-sci-fi contrast with a simple deterministic mismatch formula (`|B - R| / 200`) triggering Rift glitches and hybrid loot.
4. **Fey Intangible-Currency Contracts & Shadowrun-style Resonance Budget:** Pairs cleanly with permanent corrupting transformations (`§9–§10`) — Archfey barter vows/memories instead of gold, and Helios chrome competes with arcane resonance.
5. **Nova Furry XL 5-Expression Portrait Strip:** Adapt Pass-3's expression-strip idea directly onto **Nova Furry XL** (instead of censored Flux Kontext) — cache 4–5 mood/wound/morph portraits per stage in IndexedDB for instant 0-GPU mood swaps.
6. **GUMSHOE Core Clues + Brindlewood Theorize & Paced Confidant Ranks:** Eliminates brittle pre-plotted LLM mysteries and prevents rushed companion/romance pacing.
7. **Playstyle Preset Packs (`rulesConfig`):** Keep the default experience streamlined and quiet, gating heavy subsystems (Rift Delves, Active Crafting Synthesis, Outpost Networks, Rumor/Ecology Sims, Director Lorebook Console) behind opt-in packs with a `<= 2 active packs` cognitive-load guard.
