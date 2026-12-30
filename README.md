# Arcane Text

**Arcane Text** (`v3.0.0`) is an AI-driven, storytelling-first tabletop RPG and interactive fiction studio built on a **pure deterministic RPG engine**, a **native 4-batch shared-prefix specialist council (`'bundled'` default, 50 typed contracts)**, **`glm-5.3-flash-uncensored` primary OpenUncensored routing**, a **sub-1ms Three-Lane Intent Router & IC Dialogue Sub-Loop**, **4-Zone Theatre-of-the-Mind combat with all 8 D&D 2024 Weapon Masteries**, **bi-temporal HippoRAG 2 PPR memory**, an **optional local CPU GLiNER2.5 sidecar**, **local ComfyUI (Nova Furry XL) illustration & Kokoro multi-voice audio**, and **CAS-protected IndexedDB v9 persistence (`arcane-text-v6` SW)**.

> For a deep technical breakdown of every subsystem, invariant, data flow, and contract, read **[docs/architecture.md](./docs/architecture.md)**.

---

## Key Capabilities

- **Deterministic Transactional RPG Engine (`engine/`):** Zero React and zero network calls. Every turn runs through an explicit `prepareTurnDraft -> stream -> 5-stage extraction -> resolveDelta -> commitTurnDraft` transaction with seeded PRNG (`mulberry32`), 5e D&D rules (`armorBase` AC, Ranger + expanded spellbook, spell-kill victory settlement), calm-action precedence, tactical & story combat modes, afterlife `vital_mode`, and sliding-window patch undo/redo.
- **50-Agent Specialist Council v3 (`ai/agents/`):** Pre-Turn, Post-Turn, and Interactive/Modal micro-agents with a zero-token `turnChangeMask` router, `economy` preset shedding, Stage-2 `scene_director` synthesis, isolated `fact_checker` / `hostility_watch` / `prose_critic` state, and 50/50 typed fail-closed JSON contracts.
- **Unified 5-Stage Extraction & Epistemic Memory (`engine/extraction/`, `engine/memory/`):** Quote masking, string-aware JSON healing, Helios-9/fantasy entity extraction with typed `lowConfidenceSpans`, reconciler, strict `schema-gate.js`, non-destructive `NPC_MEMORY` with unique case-insensitive actor resolution, Evidence Graph, hybrid BM25/trigram RAG, and witness-scoped hero identity.
- **Two-Lane Model Harness & Local Security Gateway (`ai/harness/`, `gateway/`):** KV-cache frozen system prefix + volatile ledger, two-lane `pool.js` cooldown isolation (`agent` vs `story` vs `shared`), anti-slop & output guards, Grounded Gamemaster Mode, and a local Node proxy with `req.once('close')` cancellation, sticky session routing, raw-text credit detection, and Windows DPAPI server-side credential storage.
- **Obsidian Rift Entry UI & Living Atlas 2.0 (`app/`):** Sculptural dual-realm Entry Interface ("Obsidian Rift Monolith & Illuminated Folio"), Calm Reading Room & HUD, semantic `--map-*` Living Atlas 2.0 (Dark Obsidian, Light Parchment, and Helios-9 Sci-Fi themes), CCv3 PNG Character Card Import Studio, and an inspectable AI Workspace (`ContextViewer`).
- **Local ComfyUI Art & Hands-Free Story-Reactive Media (`media/`):** Acyclic `media/` pipeline defaulting to **`'dynamic'` ("Story Auto")** cadence (`auto-media-director.js`) — automatically illustrating openings, location/weather/time/form shifts, new NPCs, combat/chases/heists/sieges, dramatic prose beats, or every 2 turns without manual prompts or clicks, with automatic camera-shot rotation, automatic prose prop extraction, CLIP-75 token budgeting & proper-name stripping (`prompt-tuner.js`), posture-tiered Nova Furry XL workflows + **DMD2 Turbo (~2s)** 4-step preset, CLIP IP-Adapter Plus / Differential Diffusion (`consistency.js`), automatic World Map painting after 3 charted places, automatic portrait injury evolution, Kokoro / Orpheus / Qwen3-TTS, **16-biome** combat-aware procedural Web Audio with NPC leitmotifs & TTS ducking, and Moonshine v2 STT / Silero VAD.
- **Live Volume 2 & Sandbox Campaign Systems (`engine/`, `app/components/`):** Every module is wired into the live runtime (`41/41` verified): **Session Zero Wizard** (tone, `story`/`tactical`/`crunch` combat, Cassandra/Phoebe/Randy storyteller, lines & veils), **World & Adventure Hub** (GUMSHOE + Brindlewood Bay **Mystery Board**, 2-action **Downtime**, **Dawn Mail & Letters to the Future**, **Campfire Mode**, **Chase / Heist / Siege / Deterministic Logic Puzzles**, **Helios-9 Lancer Reactor Heat**, **Gloomhaven Stamina Cards**, **`.arcane.zip` QuickJS-NG WASM Cartridge Validator**, **Play-by-Post** signed turn packets, **Generational Legacy (+20y)**, **Time-Loop Mode**, **One-Shot 5-Room Generator**, **Daily Seed Challenge**, **Inverted Dungeon**, **Campaign Epilogue & Stats**, **Helios-9 Guided Adventure**), **L4D Intensity FSM**, **Inform-7 Object Affordances + `VorplePopover`**, **Roadwarden 5-Attitude `AttitudePill`**, **Sorcery! `TimelineBeads` with persisted Fate-Lock**, **Diegetic Unreliable Hero Journal**, **Local NLI Canon Gate**, **ConText/FrameNet SRL**, **Immutable Datalog Triplestore**, **CLIP IP-Adapter Plus / DMD2 / Differential Diffusion**, **HRTF Spatial Foley + Leitmotifs**, and **Moonshine v2 STT / Silero VAD**.
- **Durable Hybrid Persistence & Studio Exports (`media/saves/`, `public/sw.js`):** IndexedDB v9 + compact `localStorage` fallback with Compare-And-Swap (`expectedRevision`) multi-tab conflict protection, honest `saved` / `compact_only` / `degraded` / `conflict` status reporting, SHA-256 deduplicated WebP media with garbage collection (`pruneUnreferencedMedia`), `.arcane.zip` bundles, Obsidian Markdown + `Realm-Map.canvas` ZIP export, async Book Studio HTML/PDF export, CCv3 PNG cards, and PWA Service Worker (`arcane-text-v6`).

---

## Quick Start

### 1. Local Development & Offline Guided Play (No API Keys Required)

Use a Node version supported by the locked Vite release (`^20.19.0 || >=22.12.0`). Run these commands from the project root.

```bash
npm install
npm run dev        # Starts Vite + local gateway at http://localhost:5173/
```

On Windows, double-clicking `start.bat` automatically starts local ComfyUI (if installed at `C:\ComfyUI` and not already listening on `127.0.0.1:8188`), starts the optional local GLiNER2.5 CPU sidecar (if installed), and launches Arcane Text in your browser.

You can immediately play the offline guided proof adventure (*The Missing Dock Clerk's Cylinder*) or explore the full UI, Atlas, Character Creation, and Gamemaster tools with zero external credentials.

### 2. Optional Hosted AI Narration & Specialist Council

API keys are never stored in browser `localStorage` — they are encrypted server-side via Windows DPAPI and injected only by the local Node gateway:

```bash
npm run setup:commandcode   # Primary fast model (DeepSeek V4 Flash)
npm run setup:text          # OpenUncensored fallback models
```

### 3. Optional Local ComfyUI Art Server (Nova Furry XL)

```bash
npm run setup:comfy         # One-time local ComfyUI setup
npm run comfy               # Starts local ComfyUI server on 127.0.0.1:8188
```

---

## Repository Layout

```text
arcane-text/
├── app/          # 135 files — React 19 UI, CSS themes, 11-slice reducers (incl. features.js), hooks, presenters, views
├── engine/       # 155 files — Pure deterministic RPG engine (ZERO React, ZERO fetch/network)
│   ├── core/         # Director, intensity FSM, affordance graph, world genesis, dawn, campaign modes, delve
│   ├── turn/         # Transactional turn lifecycle (prepare, prepare-systems, resolve-delta, commit, RLVR oracle)
│   ├── extraction/   # 5-stage extraction + ConText/FrameNet SRL, coref-lite, reconciler, schema-gate
│   ├── rules/        # 5e/PF2e/Mythras/Cairn/Helios-9 heat/Stamina/Spontaneous magic, chases/heists/sieges/puzzles, rule elements
│   ├── world/        # Witness identity, living systems (rumors/schedules/mail/downtime), legends/Nemesis, tactical AI, cartridges
│   ├── memory/       # Chronicle memory, bi-temporal Evidence Graph, HippoRAG 2 PPR, immutable Datalog triplestore, hybrid RAG
│   └── catalog/      # Static catalogs (races, classes, spells, items, curses, places, stories)
├── ai/           # 45 files — LLM routing, local control vectors, model harness, local NLI, 4-batch council & GM mode
│   ├── routing/      # Provider routes, Volume 2 registry, llama-server/KoboldCpp adapters & activation steering
│   ├── harness/      # Capabilities, typed contracts, local NLI canon gate, prompt compiler, output guard, telemetry
│   ├── narrator/     # Frozen KV prefix, volatile ledger, prompt-context-v3, SSE streaming, anti-slop guard
│   ├── agents/       # Fine-tuned 4-batch shared-prefix council (50 contracts), two-lane pool/cooldowns, Stage-2 merger
│   └── gm/           # Grounded Gamemaster Mode AI Player, Control Panel & Story Writer
├── media/        # 37 files — Acyclic local hardware media, auto-media director, prompt tuner, audio & persistence
│   ├── comfy/        # ComfyUI WS/HTTP client, Nova Furry XL + DMD2 Turbo workflows, CLIP IP-Adapter Plus consistency
│   ├── prompts/      # Auto-media director, CLIP-75 prompt tuner, species tags, portrait visual lock, scene/duo/map prompts
│   ├── audio/        # Kokoro/Orpheus/Qwen3-TTS, 16-biome HRTF spatial foley + NPC leitmotifs, Moonshine v2 STT / Silero VAD
│   └── saves/        # IndexedDB v9, CAS guard, SHA-256 WebP blobs, .arcane.zip, Obsidian & Book Studio, CCv3 cards
├── gateway/      # 3 files — Local Node API proxy, semantic router bridge, GLiNER2.5 sidecar proxy & DPAPI vault
├── tests/        # 37 files — Architecture DAG check, unit suites, adversarial evals, playtest bots & Playwright E2E
├── tools/        # 9 files — Dev server, credential configurator, ComfyUI launchers, GLiNER2.5 sidecar, local benchmark
├── public/       # 5 files — PWA manifest, Service Worker (arcane-text-v6), SVG icons
└── docs/         # 3 files — System architecture handbook & feature roadmap/status trackers
```

---

## Where Do I Edit X?

| Task | Location |
| --- | --- |
| Entry UI, Session Zero, World Hub, modals, drawers, HUD, Atlas | `app/components/`, `app/views/`, `app/styles/` |
| State slices & reducers (incl. `features.js`) | `app/state/reducers/` |
| Slash commands (`/session0`, `/hub`, `/mystery`, `/chase`, `/heist`, `/legacy`, etc.) | `app/presenters/game/localCommands.js`, `featureCommands.js` |
| Turn preparation, live Volume 2 systems, delta resolution, commit | `engine/turn/` |
| Combat (5e/PF2e/Mythras/Cairn/Helios-9), chases/heists/sieges/puzzles, rule elements | `engine/rules/` |
| Quote masking, JSON healing, ConText/FrameNet SRL, coref-lite, extraction | `engine/extraction/` |
| Living systems (rumors, schedules, mail, downtime), campaign modes, cartridges | `engine/world/`, `engine/core/campaign-modes.js` |
| Evidence Graph, HippoRAG 2 PPR, Datalog triplestore & hybrid RAG | `engine/memory/` |
| LLM routing, local control vectors, local NLI & contracts | `ai/routing/`, `ai/harness/` |
| Fine-tuned 4-batch shared-prefix council (`bundles.js`) & 50 contracts | `ai/agents/` |
| Hands-free Story Auto media director, CLIP-75 prompt tuner, ComfyUI/DMD2, 16-biome audio | `media/prompts/`, `media/comfy/`, `media/audio/` |
| IndexedDB v9, CAS guard, ZIP/Obsidian/Book/CCv3 exports | `media/saves/` |
| Local API proxy, semantic router, GLiNER2.5 bridge & DPAPI vault | `gateway/` |

---

## Verification & Quality Gates

For browser tests, install the Python Playwright package and start the game in a separate terminal. Both suites default to Microsoft Edge and `http://localhost:5173`. For another port set `ARCANE_UI_URL` to the URL printed by Vite.

```powershell
python -m pip install playwright
# Leave npm run dev running in the first terminal.
npm test
```

`npm test` runs the architecture check, unit suites, module loading, gateway tests, extraction, harness, writer and browser checks. Run these additional checks for the full table below.

```powershell
npm run lint
npm run eval:router
npm run eval:bots
npm run replay
npm run build
```

The 30 December 2026 run used an isolated Vite server and mocked services. A passing browser run confirms the exercised flows. It does not measure live model quality, image latency or physical phone keyboard behavior.

Every code file is enforced at `<= 500` physical lines with strict layer boundaries and zero circular imports inside `media/` and `app/state/reducers/`.

| Command | Scope | Verified Status |
| --- | --- | --- |
| `npm run lint` | ESLint (`app/`, `engine/`, `ai/`, `media/`, `gateway/`, `public/sw.js`) + Architecture DAG & 500-line cap | `425` files, 0 errors/warnings |
| `npm run verify:modules` | Load JS and JSX under `app/`, `engine/`, `ai/` and `media/`, excluding `app/main.jsx` | `344/344` passed |
| `npm run verify` | Core deterministic engine, rules, continuity & integration checks | `60/60` passed |
| `npm run verify:boost` | Contracts, prompt prefix stability & extended rules | `19/19` passed |
| `npm run verify:deep` | Evolution, 50-agent & v3 4-batch council, 4-zone combat, 8 masteries, CAS conflicts, bi-temporal PPR & live Volume 2 systems | `97/97` passed |
| `npm run test:model` | Gateway proxy security, streaming aborts, error taxonomy & specialist endpoints | Passed |
| `npm run eval:extraction` | Adversarial extraction, reasoning-first schemas, Refusal-in-JSON, GLiNER pruning, ConText/FrameNet SRL, coref-lite, Datalog & local NLI | `85/85` passed |
| `npm run eval:harness` | Model harness capability routing, contracts & telemetry | `30/30` passed |
| `npm run eval:writer` | Storytelling invariants (calm pacing, refusal, death continuity, witness bounds) | `12/12` passed |
| `npm run eval:router` | Three-Lane Intent Router, OOC isolation, IC dialogue escalation, 3-layer NPC personality & multi-step batching | `50/50` passed |
| `npm run eval:bots` | Headless adversarial QA playtest bots (4 personas) & Dendryscope skein heatmap | `4/4` personas passed |
| `npm run replay` | Deterministic 7-turn campaign replay (`seed=4242`) | Passed (`finalHash=cd8d8e67`) |
| `npm run build` | Production Vite client bundle (`355` modules) | Passed |
| `npm run test:ui` | Live Playwright browser E2E (`ui-smoke.py` + `ui-guided.py` against `:5173`) | Passed |
