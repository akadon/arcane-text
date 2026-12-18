# Arcane Text

Arcane Text is a local-first, browser-based solo D&D 5e open-world text RPG for adults. Play immediately offline in **Guided Mode** (complete with a playable mystery and 6-floor rift delve), build a custom hero in the single-screen **Character Forge**, or switch to **AI Free Play** powered by hosted story narration and a dedicated local **ComfyUI** art pipeline.

---

## Quick Start

```powershell
npm ci
npm run dev
```

Open the localhost address printed by Vite:

- **Play Now** launches *The Missing Dock Clerk* guided adventure immediately — story, dice, combat, rift delve, and saves work with **zero API calls or GPU required**. Choose a card, press `1–3`, or type a command. Switch anytime via **AI free play** on the cover or **Tools → Switch to AI**.
- **Create New Adventure** opens the single-screen Character Forge with suggested stats, gear, and species coat anchors, letting you launch directly into either Guided or AI Free Play.
- **Continue** reopens the latest save. **Home** saves cleanly before returning to the cover. Export a `.arcane.zip` campaign bundle from Settings before clearing browser storage or moving devices.

---

## Architecture Overview

| Responsibility | Engine / Provider | Details |
| --- | --- | --- |
| **Rules, Dice, Combat & World Simulation** | Pure JS Engine (`src/engine/`, `src/services/`) | Authoritative d20 checks, AC, spell slots, 3-item attunement, 300 curses, 4-in-6 faction clocks, Zone Chemistry, Anatomy Graph, Social Duels, and deterministic `mulberry32` PRNG |
| **Story Narration & Dialogue (AI Mode)** | [OpenUncensored](https://openuncensored.com/docs) · `deepseek-v4.1-flash-1214-uncensored` | Receives frozen 4-tier KV prefix + visibility-gated memory + resolved dice; emits prose + compact JSON delta (`choices`, `imageTags`, `imageMode`, `imageChanged`, `imageNegTags`) |
| **Gear Review & Rules Tips** | [Command Code](https://commandcode.ai/docs/provider) · `deepseek/deepseek-v4-flash` | Isolated utility route for **Pack → Review gear** (visible stats only, never mutates inventory) and **Hints** rules/potion tips |
| **Portraits, Scenes & Realm Maps** | Local **ComfyUI** (`http://127.0.0.1:8188`, `Nova Furry XL Illustrious v18.0A`) | Dedicated GPU (`--highvram`, FP16 accumulation), 64px-aligned super-sampled Pixel Lanczos Hi-Res, built-in PAG & v-pred support, zero-bleed duo conditioning, and multi-checkpoint/LoRA routing |

---

## Living Open World

- **Single Persistent Realm (No Story Picker)** — Every campaign opens in **Aurelia Crossing**, a bustling adventurer hub with Guild Hall, Bounty Board, Market Plaza, Hearthstone Inn, and four frontier gates radiating across one connected realm graph:
  - **Aurelia Crossing** — Adventurer Guild hub (`Adventurer's Vanguard`)
  - **Whispering Timberline** — Frontier pine forest & fox-shrines (`Wildheart Circle`)
  - **Hollowbone Crypts** — Sunken vaults & a **6-floor push-your-luck Rift Delve** (cash out at Floors 2, 4, or 6; half your shards survive if your rope snaps) (`Crimson Veil Syndicate`)
  - **Vespera Port** — Smugglers' lantern harbor & Night Ledger (`Crimson Veil Syndicate`)
  - **Drowned Bellmire** — Flooded gothic marsh & sunken chapel (`Wildheart Circle`)
  - **Moonthorn Glade** — Fey border court & glamour markets (`Wildheart Circle`)
  - **Crystal Rift Caverns** — Bioluminescent aether mines (`Helios Directorate`)
  - **Helios-9 Arcology** — Futuristic sci-fi / magitek spire-city across the eastern Rift with neon rails, synth-clinics, and its own **Helios Tech Exchange** (`gp ↔ cr` currency exchange) (`Helios Directorate`)
  - Plus **3 procedural frontier sites** sampled from the 120-place catalog per world seed.
- **Pre-Turn Fate Director (`src/engine/director.js`)** — Rolls rumors onto the Atlas, advances **Living World Clocks** into regional climaxes, spawns dynamic encounters, and breaks narrative stagnation.
- **Open Creative Combat, Social Duels & Transformations** — Combat never locks you into a rigid menu: strike, cast, improvise, parley, disengage, trigger **Zone Chemistry** surfaces, or engage **7 progressive 4-stage Transformation Build Trees** (each stage pairs a mechanical Boon + Flaw and automatically repaints your hero portrait, with Stage 1–2 img2img continuity and Stage 3 quadruped feral framing).

---

## Fine-Tuned Local ComfyUI Art Pipeline

Because text runs hosted, your local GPU stays **100% dedicated to ComfyUI** (`npm run comfy` launches with `--highvram --fast fp16_accumulation cublas_ops --preview-method auto` and keeps checkpoints warm in VRAM — `/free` only fires on error or manual click).

- **Quality Presets (Settings → Local Image Model):**
  - **Fast** — Single-pass native SDXL + light PAG (`1.2`), `22` steps (`~4–6s` warm on RTX 4080 SUPER)
  - **Balanced 2-Pass (Default)** — 64px-aligned Pixel Lanczos `1.25×` Hi-Res + PAG `1.5` + SSAA downsample (`~12–16s` warm)
  - **Ultra Painterly** — `DPM++ 2M SDE` + `1.35×` Pixel Lanczos Hi-Res + PAG `1.8` (`~18–22s` warm)
- **Fixed Canonical Resolutions & Super-Sampling (SSAA):**
  - Choose **Fixed per Slot** (default: all portraits including feral locked to **`832×1216`**, scenes **`1152×896`**, world maps **`1216×832`**), **Unified Square (`1024×1024`)**, or **Unified Landscape (`1152×896`)**.
  - Pixel Hi-Res upscales to exact 64px-aligned SDXL blocks (e.g., `1024×1536`) and Lanczos-downsamples back to the exact locked canvas size (`Locked SSAA`) for crisp anti-aliased detail and zero size jumps between Fast, Balanced, Ultra, and Img2Img stages. WebP archival preserves exact dimensions (`maxEdge: 1216`, quality `0.90`).
- **Multi-Model & Mode Routing (`src/services/render-profiles.js`):**
  - Drop additional SDXL, **NoobAI-XL**, or **Pony V6 XL** checkpoints into `C:\ComfyUI\models\checkpoints` (or LoRAs into `C:\ComfyUI\models\loras`) and assign overrides per mode (`Default`, `Feral Quadruped`, `Duo Scenes`, `Sci-Fi`, `World Map`).
  - Auto-adapts prompt preambles & native CFG/Clip Skip per family (`Illustrious / NoobAI`, `Pony score_9`, `Generic SDXL`), wires built-in **`ModelSamplingDiscrete` (`v_prediction` + `zsnr`)** for v-pred checkpoints, warns on **LoRA-vs-checkpoint family mismatches**, and **batches queued jobs by checkpoint** to avoid VRAM thrashing.
- **Zero-Bleed Duo Regional Conditioning & CLIP Tag Hygiene:**
  - Scenes featuring a companion automatically apply left/right `ConditioningSetArea` + opposing species negative masks (`nodes 14–25`).
  - GM-emitted `imageTags` (up to 280 chars), `imageMode`, `imageChanged` (auto-skips redundant renders on dialogue-only turns), and `imageNegTags` are cleaned via `sanitizeGmImageTags` + `finalizePromptTags` (underscore normalization, deduplication, feral/duo/framing conflict stripping, CLIP front-loading) and persisted on every turn.
- **In-Game Art Ergonomics:**
  - Live WebSocket step progress pill + `✕` cancel (`/comfy/interrupt`) in `MmoSidebar`.
  - Collapsible **Tags** editor beside **Paint** in `StoryBar` to tweak a turn's `imageTags` or render mode before repainting.
  - **Gallery Lightbox** (click any scene to zoom, inspect resolution/seed/render time, or copy prompt) and **Portrait Modal** with 1-click download, **Save & Repaint (Keep Seed)** vs **🎲 New Seed**, and Morph Timeline.
  - **A/B Raw Baseline** diagnostic button in Settings (fixed seed `778899`, PAG off, Hi-Res off) to evaluate new checkpoints apples-to-apples.

---

## Interface, Systems & Shortcuts

- **3-Pane Adaptive Reader** — Left **MmoSidebar** (portrait, live ComfyUI progress pill, HP/XP bars, wallet, quick consumables, 4 drawer triggers, World Clock pulse), center **NarrativeDisplay** (dialogue styling, clickable inline refs, scene art, Combat / Social Duel banners, 3 forward choice cards, voice input, `/` slash palette), right **ContextMap** (pan/zoom Fog-of-War SVG Atlas with painted parchment map backdrop, `?` rumors, and 1-click travel). Use **Focus** for distraction-free reading or **Map** to toggle the atlas.
- **Unified 4-Tab Drawer (`C / I / Q / R`)** — `Hero` (Character Sheet & Spellbook), `Pack` (Inventory, **Review gear**, Salvage-to-Shards, Prefix/Suffix Forging), `Chronicle` (Clocks, Quests, Timeline Branches, Vows, Codex, Notes), and `Camp` (Safe Haven Rest, Save, Guild Rank, Companion Gambits, Outpost Milestones, 4-in-6 Factions).
- **Persistence v8 & Interop** — IndexedDB (`arcane_text_v8`) WebP deduplication + `.arcane.zip` export/import, JSON-patch Undo/Redo (`Ctrl+Z` / `Ctrl+Y`) & Timeline Forking, SillyTavern **CCv3/CCv2 PNG Cards**, RimWorld-style **JSON Def Patch Packs**, printable **Book HTML**, Auto biome ambient sound + optional CPU **Kokoro/Piper TTS**, and WCAG 2.2 AA typography controls (`56ch`/`65ch`/`74ch`, Atkinson Hyperlegible / Dyslexic font).

| Key | Action |
| --- | --- |
| `1` / `2` / `3` | Trigger forward choice card |
| `C` / `I` / `Q` / `R` | Open Hero / Pack / Chronicle / Camp drawer |
| `M` | Expand Living World Atlas |
| `W` | AI Workspace (inspect system prompt, tokens, memory) |
| `Ctrl+O` | Oracle of Fate |
| `Ctrl+S` | Save / Load slots (v8 IndexedDB + localStorage, v0–v7 auto-migration) |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo turn |
| `Ctrl+A` / `Ctrl+H` / `?` | Achievements / Hints / Shortcuts |
| `Esc` | Close active panel or modal |

---

## Setup on Windows

1. Install dependencies: `npm ci`
2. Configure hosted text keys (encrypted via Windows DPAPI outside the checkout at `%USERPROFILE%\.arcane-text\providers.dpapi.json`):
   - `npm run setup:text` — OpenUncensored key (story narration)
   - `npm run setup:commandcode` — Command Code key (gear review & SFW rules tips)
   - On non-Windows hosts, set `OPENUNCENSORED_API_KEY` and `COMMAND_CODE_API_KEY` in the server environment (never prefix with `VITE_`).
3. Start the app: `npm run dev` (localhost only; restart after rotating keys).
4. Start local ComfyUI in a second terminal: `npm run comfy` (run `npm run setup:comfy` first if `C:\ComfyUI` is not yet installed).
5. Check keys, ComfyUI latency, GPU VRAM, checkpoints, LoRAs, and built-in nodes without spending credits: `npm run bench:local`.

### Recovery & Fallbacks
- Failed or interrupted turns leave committed state untouched — use **Retry (Same Dice)** or **Quick Local Outcome**.
- A rejected provider never auto-retries or crosses over to the other provider.
- Optional custom utility override when no Command Code key is saved: set `ARCANE_LIGHT_URL`, `ARCANE_LIGHT_MODEL`, and `ARCANE_LIGHT_API_KEY` in the server environment.

---

## Development & Test Commands

```text
npm run lint            # ESLint across the repo (0 errors)
npm run build           # Production Vite bundle check
npm run verify          # 52 core engine, determinism, KV-prefix, visibility, ComfyUI & hosted tests
npm run verify:boost    # 19 regression checks (economy, 50-turn patch undo, 100-turn replay, zip)
npm run verify:deep     # 41 fuzz & integration checks (schema, parser, migrations, render-profiles, feral, SSAA)
npm run verify:modules  # Vite SSR load verification for all 106 source modules
npm run test:model      # Hosted gateway, streaming, and utility isolation tests
npm run replay          # Deterministic 7-turn campaign replay hash check
npm run bench:local     # Zero-cost key, ComfyUI GPU VRAM, model & node readiness diagnostic
npm run test:ui         # Playwright AI smoke + guided mobile/desktop journeys (requires dev server)
npm run test:guided     # Guided offline journey only (verifies zero automatic API/ComfyUI calls)
npm test                # Runs full verification, gateway, and Playwright suites
```

Architecture & evolution design docs live in [docs/](./docs/).
