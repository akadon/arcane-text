# Arcane Text — Deep Technical Architecture & Implementation Specifications

**Repo:** `C:\Users\aka\github\akadon\arcane-text`  
**Target Stack:** React 19 + Vite 8 + IndexedDB v8 + **Qwen4-35B-A3B-Heretic** (Basalt-Ada, RTX 4080 SUPER 16 GB) + **Nova Furry XL IL v18.0 A** (ComfyUI)  
**Companion Doc:** `docs/gemini-research-and-improvements.md`  
**Date:** 2026-12-17

This document goes one level deeper than roadmap summaries: every section traces exact lines in the current codebase, diagnoses why current behavior breaks during real play, and provides drop-in data schemas, state-machine rules, math, and ComfyUI/Basalt pipeline specifications.

---

## 1. True Multi-Turn Chat & Real KV Prefix Caching (`ai-narrate.js` + `ai-prompt.js`)

### 1.1 Exact Root Cause in Current Code
Inspecting `src/services/ai-narrate.js:173-218` reveals two compounding architectural defects:
1. **Prefix cache invalidation on every turn:** `buildSystemPrompt(...)` appends volatile turn state (HP, location, time, weather, turn number, RAG hits) *inside* `messages[0]` (`role: 'system'`). Because `messages[0]` changes every turn, Basalt-Ada and llama.cpp cannot reuse the KV prefix past the first volatile line.
2. **No real conversation turns:** `buildTurnPrompt` sends only `[system, user]`, pasting prior actions and narrations into one flat `Recent history:` string (`historyWithinBudget`, lines 123–143). Qwen4's chat template never sees prior GM outputs under `role: 'assistant'`, degrading multi-turn voice, promise tracking, and spatial continuity.

### 1.2 Target 3-Zone Multi-Turn Message Architecture
Restructure `buildTurnPrompt` so `messages[]` obeys exact sequential token matching:

```js
// messages[0] — 100% FROZEN across the entire chapter (100% KV prefix hit)
{ role: 'system', content: buildFrozenSystemPrefix(story, character, immutableBible) }

// messages[1] (optional, updates only on chapter compaction / Long Rest)
{ role: 'system', content: `[CHAPTER RECAP — Turns 1–${recapEndTurn}]\n${state.sessionRecap}` }

// messages[2 .. 2k+1] — APPEND-ONLY alternating turns (90–100% KV prefix hit)
{ role: 'user', content: turnActionText }
{ role: 'assistant', content: cleanNarrationWithoutJsonBlock }
// ...

// messages[last] — ONLY volatile block prefilled each turn (~450–750 tokens)
{ role: 'user', content: buildVolatileTier4Block(state, check, spellCast, directorEvent, action) }
```

### 1.3 Volatile Tier-4 Ledger Specification (Placed Strictly in Final `user` Message)
Include every live state field that is currently missing from the main prompt:
- **Time & Day:** `Day ${state.day} | ${state.timeOfDay} | ${state.weather} | ${state.currentLocation} (${zoneState})`
- **Vitals & Risk:** `HP ${hp}/${maxHp} | AC ${ac} | Corruption ${corruption}/10 | Strain B:${b} M:${m} H:${h} S:${s} | Spark ${spark}/3 | Dread ${dread}/5`
- **Species & Social Context:** `Species: ${race} | Form: ${form || 'Baseline'} | Local Attitude: ${cityAttitude.label} (${cityAttitude.note}) | Coat/Cues: ${portraitIdentity}`
- **Full Inventory & Quests (currently missing in main prompt):** compact 1-line list of equipped + unequipped carried items (`itemPromptLabel`, hiding unidentified names) and active quest objectives (`title: next undone objective`).
- **Combat & Last Engine Outcome:** exact rolled player hit/miss, exact rolled enemy attack damage taken (`DAMAGE_CHARACTER`), living enemy HP/AC/nextIntent, and active defense gate if a transformation threat is pending.
- **Class Lens & NPC Info-Gate Reminder:** 1 compact directive matching `character.class` and reminding the GM that NPCs only divulge concrete knowledge they plausibly hold when interrogated, paid, bargained with, or tricked.

### 1.4 Compaction Policy Without Constant Cache Thrash
- Let the append-only turn window grow for **10–12 turns** (or until Long Rest / `DAY_BREAK`).
- Only at that chapter boundary, compact the oldest 8 turns into `sessionRecap` (using `generateSessionRecap` or deterministic causal-event summarization) and trim them from the active message array. Between chapter boundaries, every turn extends the prefix monotonically for near-instant TTFT.

---

## 2. Deterministic Combat Damage, Enemy Intents & Combat-Only XP

### 2.1 Root Cause in Current Code
- `DAMAGE_CHARACTER` exists in `src/context/reducer.js:999-1010`, yet has **zero callers** in `src/`.
- `combat.playerHp` is read at `src/services/ai-narrate.js:169` but never updated.
- `NEAR_DEATH` is emitted by `src/services/ai-parser.js` but hits `default: break;` in `GameScreen.jsx`.
- `parseNarrativeText` auto-awards up to 18 XP whenever prose length > 100 chars, and `case 'XP'` grants arbitrary AI XP outside combat.

### 2.2 Engine-Owned Round Resolution Loop (`src/services/tactical-open.js` + `GameScreen.jsx`)
On every combat turn where living enemies remain after the player's action:

1. **Resolve Living Enemy Telegraphed Intent (`resolveEnemyTurn(combat, state, rand)`):**
   - Look up each living enemy's primary attack from `BESTIARY` (`attackBonus`, `damage` dice, `damageType`) or CR-scaled fallback (`hit = 2 + Math.floor(cr)`, `damage = 1d6 + Math.floor(cr)`).
   - **Strike intent:** roll `1d20 + attackBonus` vs `effectiveAC` (modified by `Guard`, `Cover`, `Shield`, transformation AC bonus, and companion Vanguard `Intercept Strike` gambit).
     - Hit: roll damage dice, apply `damageResistances` (half) / `damageImmunities` (0) / `damageVulnerabilities` (double), dispatch `DAMAGE_CHARACTER` (`amount`, `source`, `damageType`), and sync `combat.playerHp`.
     - Crit (Nat 20): roll damage dice twice and add `+1 Body Strain`.
   - **Threat/Hex intent (`round % 2 === 0` with `threatTrait`):** DO NOT auto-transform. Open a **Transformation Defense Gate** (see Section 3.2).
   - **Guard / Flank intent:** apply temporary enemy `+2 AC` or inflict `-1 Position` / `+1 Dread` until countered.
2. **Handle `NEAR_DEATH` & Exploration Hazards:**
   - Wire `case 'NEAR_DEATH'` in `GameScreen.jsx` to deal `Math.max(1, Math.floor(hp * 0.5))` damage (minimum dropping to `1 HP` or `0 HP` on Hard) + add `Moderate` Body Fallout.
   - Add bounded `playerDamage` (`0..30`, clamped in `schema-gate.js`) for non-combat traps/falls, routed through `DAMAGE_CHARACTER` only when a failed check or trap occurred on that turn.
3. **Strict Combat-Only XP:**
   - Remove the `text.length > 100` `ADD_XP` block in `parseNarrativeText`.
   - Ignore `case 'XP'` in `applyStateUpdates` unless `nextState.combat?.active` or an enemy was defeated this turn (capped at `Math.max(15, defeatedCr * 35)`).
   - Keep `finishOpenCombatVictory` as the canonical XP award path.

---

## 3. Fixing the Human-to-Fox Bug, Defended Transformations, Corruption & Species Prejudice

### 3.1 Exact Bug & Fix in `src/services/narrative-parser.js:258-295`
In current code:
- Line 269 scans the **entire narration** for any word like `tail`, `ears`, or `fur`, then checks `lowerSource.includes(st.form)`. Mentioning `"a red fox darts past the tavern door, tail flashing"` immediately returns `'red fox'` and transforms a Human hero.
- Line 284 (`/\byou\s+(?:are|become|have become)\s+(?:now\s+)?(?:an?\s+)?([^.,;!?]{3,50})/i`) matches ordinary sentences like `"you are a stranger here"`.

**Exact replacement rules for `detectCharacterForm(text, currentForm)`:**
1. Split `source` into individual sentences (`source.split(/(?<=[.!?])\s+/`).
2. Only inspect a sentence if it contains **both** a 2nd-person body subject (`/\b(you|your body|your form|your shape|your flesh|your skin|your ears|your tail|your hands|your muzzle)\b/i`) **and** an explicit transformation verb (`/\b(transform|transforms|transformed|morph|morphs|morphed|polymorph|reshape|reshaped|remade|sprout|sprouts|twist(?:s|ed)? into|shift(?:s|ed)? into|turn(?:s|ed)? into)\b/i`).
3. Remove the generic `\byou (?:are|become|have become)` pattern completely.
4. Keep `characterPortrait` visually gated: in `MmoSidebar.jsx` and `PortraitModal`, if `characterPortrait.promptSignature !== characterPortraitSignature(state.character)`, render a neutral species placeholder + `"Updating portrait…"` instead of showing an old fox image for a Human character. Reset `portraitSigRef.current = ''` on job failure/abort in `useImageOrchestrator.js` so retries always fire.

### 3.2 Pre-Transformation Defense Gate
Before any forced transformation stage advances (Stage 0→1 or N→N+1):
- Set `state.pendingTransform = { treeId, nextStage, source, dc, defenseOptions: ['athletics', 'wisdom_save', 'arcana', 'fight', 'spark'] }`.
- Player gets an explicit turn/prompt to resist via:
  - **Physical/Mental Save:** Athletics (brace/break free), CON/WIS save (resist hex), or Arcana (disrupt weave) vs `DC 11 + stage * 2`.
  - **Spend 1 Fate Spark:** automatic brace/deflection (+1 Strain instead of morph).
  - **Counter-Attack / Free-Text Defense:** resolved with a check; success blocks the stage and damages/staggers the caster.
- **Exception (Self-Inflicted Risk):** Equipping an **unidentified** cursed wilderness amulet/ring bypasses the defense gate (player chose not to have a Mage/temple analyze it first). Meanwhile, `generateShop()` and `generateShopMagic()` guarantee `cursed: false, identified: true` for all city-bought gear.

### 3.3 Permanence, Corruption (`0–10`), Church & Species Prejudice Schemas
Add two clean deterministic state fields in `reducer.js` + `storage.js` (v8 compatible):

```js
// 1. Dedicated Corruption state (separate from transient Strain)
corruption: {
  level: 0,           // 0..10 (never auto-cleared by Long Rest)
  scars: [],          // permanent narrative/physical marks
  churchNotoriety: 0, // 0..10 (rises on visible morphs, forbidden rites, or heresy)
}

// 2. Per-location species attitude matrix in world-genesis.js
// Each Atlas node declares attitude tiers: 'welcoming' | 'neutral' | 'wary' | 'hostile' | 'oppressive'
speciesAttitudes: {
  'Aurelia Crossing':   { beastfolk: 'welcoming', human: 'welcoming', elf: 'neutral',   churchPresence: 'moderate' },
  'Moonthorn Glade':    { beastfolk: 'welcoming', elf: 'welcoming',   human: 'wary',      churchPresence: 'none' },
  'Vespera Port':       { beastfolk: 'neutral',   human: 'neutral',   elf: 'wary',      churchPresence: 'low' },
  'Helios-9 Arcology':  { beastfolk: 'wary',      human: 'neutral',   synth: 'welcoming', churchPresence: 'none' },
  // Frontier/pure-human or pure-elf cities can roll 'hostile' or 'oppressive'
}
```

**Mechanical effects (not just flavor):**
- **Pricing & Services:** `getZoneMarketMultiplier` applies species attitude (`welcoming: 0.90×`, `wary: 1.15×`, `hostile: 1.35×` + inn/temple refusal unless disguised or holding Guild Silver+ / Pact favor).
- **Purification Rite:** Replace cheap 50 gp reset with a **High Consecration / Purge Ritual** (requires a consecrated shrine or temple, `250 gp` + `2 Arcane/Hex Shards`, rolls a CON/WIS survival check, leaves `+1` residual corruption scar or Church debt, and is blocked if `churchNotoriety >= 7`).
- **Corruption-Influenced Choices (`action-choices.js`):**
  - `corruption 3–5`: 1 of the 3 choices can surface a sharp beast/corrupted instinct marked with a clear risk/corruption badge, paired with a restraint/resistance option.
  - `corruption 6–8`: darker/predatory or hex-embracing options unlock new shortcuts with higher Effect at the cost of `+1 Corruption` or `+1 Church Notoriety`.
  - `corruption 9–10`: intrusive whispers alter dialogue checks in purist settlements while granting apex predatory intimidation/senses.

---

## 4. Non-Streaming Paged Chronicle, Micro-Blocks & Chat Magic/Skills

### 4.1 Non-Streaming Reveal + Turn-Based Pages (`NarrativeDisplay.jsx`)
- Keep `narrateStreamWithRetry` under the hood (preserving AbortController, timeout, and Stop semantics), but do **not** call `setStreamingText(...)` on `onChunk`.
- Show a single calm writing indicator (`The Game Master is writing…` + `Stop`) while `state.loading` is true.
- Group `state.history` into **pages by `turn`** (opening narration = Page 1; each subsequent `ADD_ACTION` starts a new page containing that turn's action, resulting narration, `sceneBlocks`, passive aside, and system lines; `day_break` markers render as day headers at the top of the new page).
- **Controls:** `◀ Prev | Page X of Y (Day D) | Next ▶ | Latest`.
  - If the player is reading Page `X < Y` when a new turn finishes, stay on Page `X` and display a non-intrusive `"New page ready → Latest"` pill.
  - Only the latest page exposes `Edit`, `Regenerate`, and `Undo`; older pages stay clean read-only pages (with optional `Fork`).

### 4.2 Shorter Structured Narration (`sceneBlocks`) & Class Discovery
Add an optional compact object to the JSON delta (`schema-gate.js` + `ai-parser.js`):
```json
"sceneBlocks": {
  "place": "Aurelia's rain-slicked guild plaza under swaying brass lanterns.",
  "weather": "Cold drizzle drumming on slate roofs; evening mist.",
  "event": "A courier collides with your shoulder, dropping a humming Helios-9 cylinder."
}
```
- Render `sceneBlocks` as three tight, scannable 1-line chips/lines at the top of the page, keeping main narration prose to **2–3 punchy action/consequence sentences** (no wall-of-text repetition of weather/location already shown in the sidebar).
- Inject a single 1-line **Class Discovery Lens** into Tier 4 based on `character.class` (Mage -> arcane residue/wards; Rogue -> exits/locks/pockets; Warrior -> stance/weapons/chokepoints; Cleric -> corruption/omens; Ranger -> tracks/scent/weather; Warlock -> pacts/entity echoes) restricted to **one subtle clue per turn**.

### 4.3 Chat-First Spell & Skill Pickers (`CommandInput.jsx` + `SlashCommandPalette.jsx`)
- Add two compact buttons directly above the composer input: **`✨ Spells`** and **`🎲 Skills`**.
- **`✨ Spells` popover:** groups `state.knownSpells` by level, displays remaining `spellSlots`, prepared status, upcast level selector (`L1–L5`), and 1-click `Cast` (calling `handleSpellCast` directly without opening the Hero drawer). For `Identify` or `Remove Curse`, show a quick inline target list of unidentified/cursed items instead of silently picking index 0.
- **`🎲 Skills` popover:** searchable list of all 18 5e skills showing live modifier (`getSkillModifier + getTransformationSkillBonus`), proficiency/expertise dot, `Normal / Adv / Dis` toggle, and 1-click `Roll` or `Insert into action`.
- **Slash argument autocomplete:** typing `/cast ` filters known spells live; `/skill ` filters skills; `/save ` filters abilities; `/spells` opens the inline Spell popover instead of submitting `"spells"` as chat prose.

---

## 5. Unified Single-Layer Atlas, Local/Fight Board & ComfyUI Map Pipeline

### 5.1 Exact Single-Transform Camera Math (`ContextMap.jsx` + `world-graph.js`)
Define a fixed canonical world canvas matching SDXL landscape aspect:
```js
export const ATLAS_WORLD_W = 1216;
export const ATLAS_WORLD_H = 832;
```
1. **Stable World Coordinates:** Map every `worldGraph.nodes[name]` deterministically to `(wx, wy)` inside `[96..1120] × [96..736]` using a fixed world bounds scale (never recomputing `maxDist` across discovered nodes, so pins never jump when new rumors appear).
2. **One Camera Transform Layer:** Store `{ zoom, panX, panY }` (`zoom` in `[0.65, 3.0]`). Attach a **non-passive** `wheel` listener via `ref.current.addEventListener('wheel', onWheel, { passive: false })` so zooming anchors cleanly under the cursor without scrolling the page:
   ```js
   const nextZoom = clamp(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 0.65, 3.0);
   const ratio = nextZoom / zoom;
   const nextPanX = cursorSvgX - (cursorSvgX - panX) * ratio;
   const nextPanY = cursorSvgY - (cursorSvgY - panY) * ratio;
   ```
3. **Unified `<g transform="translate(panX, panY) scale(zoom)">`:** Contains:
   - Layer 0: `<image href={worldMapArtUrl} x="0" y="0" width="1216" height="832" />` (if generated) OR deterministic biome polygons/coastlines tied directly to `worldGraph` node regions.
   - Layer 1: World-space fog-of-war mask (radial cutouts centered on charted `(wx, wy)` — never desyncing on zoom/pan).
   - Layer 2: Curved quadratic Bézier routes (`<path>`), color-coded by route risk / faction control.
   - Layer 3: Interactive pins & labels scaled by `1 / Math.pow(zoom, 0.65)` so text stays legible at every zoom level.
4. **Screen-space HUD overlay (outside `<g>`):** `Center on Me`, `+ / − / 1:1`, `Generate Map Art`, and compact legend. Fix `isWideViewport` so desktop renders landscape and `MapModal` opens as a true widescreen overlay (`92vw × 88vh`) with a docked location inspector.

### 5.2 ComfyUI `Schematic -> Img2Img` World Map Pipeline (16 GB RTX 4080 SUPER)
Because diffusion models cannot spell map labels accurately, keep all text/pins in the SVG overlay and generate **blank illustrated cartography** aligned 1:1 to `1216×832`:
1. **Browser `OffscreenCanvas` Schematic (`1216×832`):** Draw soft color-blocked landmasses, ocean/river/forest/swamp/arcology biome regions, and faint road strokes strictly from **charted** nodes (`status !== 'unseen'`), leaving uncharted areas in neutral parchment/fog. Zero text, zero pin circles.
2. **Upload & ComfyUI Workflow (`buildWorldMapWorkflow` in `comfyui.js`):**
   - Upload schematic PNG via `uploadComfyImageBlob`.
   - **Base path (works today with zero extra downloads):** `LoadImage` -> `VAEEncode` -> `KSampler` (`denoise: 0.65`, `steps: 28`, `cfg: 5.0`, `dpmpp_2m`, `karras`) using a dedicated cartography prompt (`top-down illustrated fantasy parchment world map, hand-drawn coastlines, forests, mountain ridges, antique cartography, clean blank parchment, no text` — or holographic topographic blueprint for Helios-9 view) and strict map negative prompt (`text, letters, words, labels, watermark, characters, people, furry, portrait, face, 3d render, ui, grid numbers`).
   - **Optional ControlNet upgrade (if `controlnet` SDXL Lineart/Union model exists in `C:\ComfyUI\models\controlnet`):** attach `ControlNetApplyAdvanced` (`strength: 0.70`, `start_percent: 0.0`, `end_percent: 0.75`) on the schematic edges so coastlines and roads lock tightly to the clickable SVG graph.
3. **Persistence:** Compress output to WebP in IndexedDB (`storeMediaBlob`), save `state.worldMapArt = { mediaHash, graphSignature, seed, style, generatedAt }`, include `worldMapArt.mediaHash` in `.arcane.zip`, and regenerate only on explicit click.

### 5.3 Lower Local / Fight Schematic Panel
Split `.mmo-map-pane` into top World Atlas (~58%) + bottom collapsible schematic card (~42%) that switches automatically:
- **Exploration (`Local — {currentLocation}`):** shows current place anchor, connected exit spokes (risk + 1-click travel), NPCs currently at this location (`npcMemory` + `simAdventurers`), detected traps, retryable White Checks, and active clocks.
- **Combat (`Encounter — Round N`):** automatically activates when `state.combat?.active`, displaying player HP/AC/Strain vs. clickable enemy tokens (HP bar, AC, telegraphed `nextIntent`, boss Villain Action telegraph, threat-stage pips). Clicking an enemy prefills `strike <enemy>` in the composer.

---

## 6. Nova Furry XL Identity Continuity & Expression Strips (16 GB VRAM)

Empirical SDXL/Illustrious testing on 16 GB VRAM (FP16 checkpoint ~6.8 GB VRAM, leaving ~7.5 GB headroom) establishes three concrete upgrades over full txt2img repaints:

1. **Sequential Img2Img Expression Strip (`denoise 0.38–0.42`):**
   - Never ask SDXL to paint a 4-panel expression grid in one 1024×1024 frame (causes face blending and malformed muzzles/eyes).
   - Instead, from the hero's cached Stage-0 (or current transformation stage) master portrait (`832×1216`), run sequential `img2img` passes at **`denoise: 0.40`** keeping the exact `portraitIdentity` anchor tags and swapping only the expression tag (`neutral expression`, `guarded frown, narrowed eyes`, `wounded, bruised, grit teeth`, `smirk, alluring gaze`, `corrupted glow, wild eyes`).
   - Cache each WebP blob (~38 KB) under `portraitExpressions[stage][mood]` in IndexedDB so mood swaps during play cost **0 ms GPU time**.
2. **Optional IP-Adapter Plus / FaceID Lock (`weight 0.62–0.72`):**
   - If SDXL IP-Adapter nodes/models are detected via `/comfy/object_info`, wire the Stage-0 portrait into `IPAdapterApply` at `weight: 0.65` with `img2img denoise: 0.48–0.55` during stage transitions so facial structure and markings persist even more faithfully across major furry/scalie morphs.
3. **Staged Transformation Denoise Curve:**
   - Stage 1 (subtle ears/markings): `denoise 0.36`
   - Stage 2 (hybrid anthro features): `denoise 0.54`
   - Stage 3 (full feral / heavy shift): `denoise 0.74`
   - Stage 4 (apex mythic form): `denoise 0.78`

---

## 7. 130% Visual Scale, CSS Token Repair & Simplified Shell

1. **Repair Undefined CSS Variables Immediately:** Define `--bg-panel`, `--border-gold`, `--gold-bright`, `--text-dim`, and `--font` in both `:root` (dark) and `[data-theme="light"]` in `src/index.css`, and restore 44px mobile touch targets by removing the conflicting `min-height: 32px` override at `src/index.css:2339`.
2. **130% Default Scale Without Root `zoom` Overflow:**
   - Bump base typography tokens (`--font-xs: 13px`, `--font-sm: 15px`, `--font-md: 17px`, `--font-lg: 20px`, narrative prose `18–19px` in a `62ch` column), widen `.topbar` to `52px`, adjust desktop 3-column grid tracks (`290px / minmax(0, 1fr) / 360px` at `>= 1360px`), and keep `<= 760px` / `390px` mobile at clean 100% responsive sizing with zero horizontal overflow.
3. **Quiet Default Interface:**
   - Rename `"Wanderer"` sidebar header to **`Actions`**, remove `<kbd>` badges and duplicate shortcut tables, hide Ambient/TTS controls and Session Stats by default, collapse `CharacterSheet` full 6-stat/18-skill grid under a `<details>` toggle, and split `SettingsDrawer` into **Essentials** + collapsed **Advanced**.

---

## 8. Recommended Verification Matrix for Every New Phase

| Subsystem | Automated Verification Gate |
| :--- | :--- |
| Multi-turn KV prompt | Assert `messages[0]` (`system`) is byte-identical across 10 simulated turns; assert `messages.length` grows monotonically by 2 per turn until chapter compaction; assert `Day N`, full inventory, and active quest objectives appear in `messages.at(-1)`. |
| Combat damage & XP | Assert enemy `Strike` reduces `character.hp` via `DAMAGE_CHARACTER` and syncs `combat.playerHp`; assert 0 XP awarded from 500-char non-combat narration; assert 100-fight balance sim stays playable across Levels 1–5. |
| Form detection & Defense | Assert `"a red fox darts across the street, tail flashing"` returns `null` for a Human hero; assert forced Stage 1 opens `pendingTransform` defense gate before mutating `character.form`; assert city shop items never roll `cursed: true`. |
| Days & Gold | Assert `night -> morning` wraps `day` +1 once without double-increment; assert `RestModal` Long Rest emits `ADD_DAY_BREAK_MARKER`; assert string gold deltas (`"15"`) coerce cleanly and prose gold fallback never double-counts JSON loot. |
| Paged non-streaming chat | Playwright asserts narration count does not increment while fetch hangs, Stop discards partial output, Prev/Next/Latest pages navigate cleanly, and `"New page ready"` appears when viewing Page 1 during a new turn. |
| Unified Atlas & Map Art | Playwright asserts zooming/panning transforms terrain + routes + pins inside one `<g>` without node coordinate jumps, Local/Fight board switches on active combat, and mocked ComfyUI map generation persists `worldMapArt.mediaHash`. |
