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
- **Local ComfyUI Art & Audio Theater (`media/`):** Acyclic `media/` pipeline supporting posture-tiered Nova Furry XL Illustrious workflows, `ConditioningSetAreaPercentage` duo masks, live WebSocket latent previews, `/queue`-checked cancellation, targeted capability probes, Kokoro multi-voice TTS with Web Speech fallback, and a 13-biome procedural Web Audio soundscape with TTS ducking.
- **Live Volume 2 & Sandbox Campaign Systems (`engine/`, `app/components/`):** Every module is wired into the live runtime (`41/41` verified): **Session Zero Wizard** (tone, `story`/`tactical`/`crunch` combat, Cassandra/Phoebe/Randy storyteller, lines & veils), **World & Adventure Hub** (GUMSHOE + Brindlewood Bay **Mystery Board**, 2-action **Downtime**, **Dawn Mail & Letters to the Future**, **Campfire Mode**, **Chase / Heist / Siege / Deterministic Logic Puzzles**, **Helios-9 Lancer Reactor Heat**, **Gloomhaven Stamina Cards**, **`.arcane.zip` QuickJS-NG WASM Cartridge Validator**, **Play-by-Post** signed turn packets, **Generational Legacy (+20y)**, **Time-Loop Mode**, **One-Shot 5-Room Generator**, **Daily Seed Challenge**, **Inverted Dungeon**, **Campaign Epilogue & Stats**, **Helios-9 Guided Adventure**), **L4D Intensity FSM**, **Inform-7 Object Affordances + `VorplePopover`**, **Roadwarden 5-Attitude `AttitudePill`**, **Sorcery! `TimelineBeads` with persisted Fate-Lock**, **Diegetic Unreliable Hero Journal**, **Local NLI Canon Gate**, **ConText/FrameNet SRL**, **Immutable Datalog Triplestore**, **CLIP IP-Adapter Plus / DMD2 / Differential Diffusion**, **HRTF Spatial Foley + Leitmotifs**, and **Moonshine v2 STT / Silero VAD**.
- **Durable Hybrid Persistence & Studio Exports (`media/saves/`, `public/sw.js`):** IndexedDB v9 + compact `localStorage` fallback with Compare-And-Swap (`expectedRevision`) multi-tab conflict protection, honest `saved` / `compact_only` / `degraded` / `conflict` status reporting, SHA-256 deduplicated WebP media with garbage collection (`pruneUnreferencedMedia`), `.arcane.zip` bundles, Obsidian Markdown + `Realm-Map.canvas` ZIP export, async Book Studio HTML/PDF export, CCv3 PNG cards, and PWA Service Worker (`arcane-text-v6`).

---

## Quick Start

### 1. Local Development & Offline Guided Play (No API Keys Required)

```bash
npm install
npm run dev        # Starts Vite + local gateway at http://localhost:5173/
```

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
├── app/          # 123 files — React 19 UI, CSS themes, 10-slice reducers, hooks, presenters, views
├── engine/       # 120 files — Pure deterministic RPG engine (ZERO React, ZERO fetch/network)
│   ├── core/         # Director, world genesis, dawn, seasonal arcs, Dock Clerk guided adventure, delve
│   ├── turn/         # Transactional turn lifecycle (prepare, resolve-delta, commit, rewards, spells)
│   ├── extraction/   # 5-stage extraction (quote-masker, json-healer, entity-extractor, reconciler, schema-gate)
│   ├── rules/        # 5e dice, skills, spells, combat, curses, rests, survival, zone chemistry, patch-undo
│   ├── world/        # Witness identity, dual-realm lens, callings, offers, ecology, market sim, world graph
│   ├── memory/       # Chronicle memory, Evidence Graph, hybrid BM25/trigram RAG, visibility gate
│   └── catalog/      # Static catalogs (races, classes, spells, items, curses, places, stories)
├── ai/           # 39 files — LLM routing, model harness, narrator prompts, 50 specialist agents & GM mode
│   ├── routing/      # Provider routes, adapters, error taxonomy & config
│   ├── harness/      # Capabilities, 50/50 typed contracts, prompt compiler, output guard, telemetry
│   ├── narrator/     # Frozen KV prefix, volatile ledger, SSE streaming, anti-slop guard
│   ├── agents/       # 50 specialist micro-chats, two-lane pool/cooldowns, Stage-2 synthesizer
│   └── gm/           # Grounded Gamemaster Mode AI Player, Control Panel & Story Writer
├── media/        # 30 files — Acyclic local hardware media, prompts, audio & persistence
│   ├── comfy/        # ComfyUI WS/HTTP client, targeted capability probes, Nova Furry XL workflows
│   ├── prompts/      # Species tags, render settings, portrait visual lock, scene/duo/map prompts
│   ├── audio/        # Kokoro multi-voice TTS, Web Speech fallback, 13-biome procedural ambient audio
│   └── saves/        # IndexedDB v8, CAS storage, SHA-256 WebP blobs, .arcane.zip, Obsidian & Book Studio
├── gateway/      # 2 files — Local Node API proxy (abort/sticky/credit guard) & DPAPI credential vault
├── tests/        # 34 files — Architecture DAG check, unit suites, evals, gateway tests & Playwright E2E
├── tools/        # 8 files — Dev server, credential configurator, ComfyUI launchers, local benchmark
├── public/       # 5 files — PWA manifest, Service Worker (arcane-text-v5), SVG icons
└── docs/
    └── architecture.md  # Complete technical architecture & invariants handbook
```

---

## Where Do I Edit X?

| Task | Location |
| --- | --- |
| Entry UI, modals, drawers, HUD, Atlas | `app/components/`, `app/views/`, `app/styles/` |
| State slices & reducers | `app/state/reducers/` |
| Turn preparation, delta resolution, commit | `engine/turn/` |
| Combat, dice, spells, curses, patch undo | `engine/rules/` |
| Quote masking, JSON healing, entity extraction | `engine/extraction/` |
| Identity continuity, offers, dual-realm lens, routes | `engine/world/` |
| Evidence Graph & hybrid RAG memory | `engine/memory/` |
| LLM routing, provider fallback & contracts | `ai/routing/`, `ai/harness/` |
| 50 specialist micro-chat agents & pool | `ai/agents/` |
| ComfyUI workflows, Nova Furry XL prompts, TTS, ambient | `media/comfy/`, `media/prompts/`, `media/audio/` |
| IndexedDB v8, CAS saves, ZIP/Obsidian/Book/CCv3 exports | `media/saves/` |
| Local API proxy & DPAPI key vault | `gateway/` |

---

## Verification & Quality Gates

Every code file is enforced at `<= 500` physical lines with strict layer boundaries and zero circular imports inside `media/` and `app/state/reducers/`.

| Command | Scope | Verified Status |
| --- | --- | --- |
| `npm run lint` | ESLint (`app/`, `engine/`, `ai/`, `media/`, `gateway/`, `public/sw.js`) + Architecture DAG & 500-line cap | `424` files, 0 errors/warnings |
| `npm run verify:modules` | Clean ESM import load of every module across `app/`, `engine/`, `ai/`, `media/` | Passed (100% modules) |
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
| `npm run build` | Production Vite client bundle (`354` modules) | Passed |
| `npm run test:ui` | Live Playwright browser E2E (`ui-smoke.py` + `ui-guided.py` against `:5173`) | Passed |
