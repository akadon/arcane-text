# Arcane Text

An AI-driven, storytelling-first D&D text adventure with a **pure deterministic RPG engine**, **35-agent specialist micro-chat council**, **unified 5-stage text & entity extraction**, **model harness & self-healing**, and **local ComfyUI (Nova Furry XL) art generation**.

## Quick Start

```bash
npm install
npm run dev        # http://localhost:5173/
npm run comfy      # Optional local ComfyUI art server (127.0.0.1:8188)
```

Optional API setup (keys are stored server-side only via DPAPI):
```bash
npm run setup:commandcode   # Primary cheapest fast model (DeepSeek V4 Flash)
npm run setup:text          # OpenUncensored fallback models
```

## Architecture Map — Where Things Live

```text
arcane-text/
├── app/        # React UI, CSS styles, state slices, hooks, presenters, components, views
├── engine/     # Pure deterministic game engine (ZERO React, ZERO fetch/network)
│   ├── core/       # Director, world genesis, dawn, seasonal arcs, dock-clerk adventure
│   ├── turn/       # Transactional turn lifecycle (prepare, resolve-delta, commit, rewards)
│   ├── extraction/ # Unified 5-stage text & entity extraction (quote-masker, json-healer, entity-extractor, reconciler)
│   ├── rules/      # Dice, skills, spells, combat, curses, rests, survival & affordances
│   ├── world/      # Ecology (Markov weather), market sim, witness network, factions, companions
│   ├── memory/     # Evidence graph, hybrid BM25/trigram RAG, visibility gate
│   └── catalog/    # Static data catalogs (races, classes, spells, items, places, stories)
├── ai/         # ALL LLM routing, model harness, narrator prompts & 35 specialist micro-agents
│   ├── routing/    # Cheapest-first provider routes & error taxonomy
│   ├── harness/    # Capability profiles, typed contracts, JSON healer, prompt compiler, output guard, telemetry
│   ├── narrator/   # Frozen KV system prefix, volatile ledger, SSE streaming, anti-slop guard
│   ├── agents/     # 35 specialist micro-chats, bounded priority pool, cooldowns, Stage-2 synthesizer
│   └── gm/         # Gamemaster Mode AI Player & Story Writer
├── media/      # Local hardware media & persistence
│   ├── comfy/      # ComfyUI client, health/capabilities, workflow builder, render profiles
│   ├── prompts/    # Portrait visual lock, scene tags, duo conditioning, world map prompts
│   ├── audio/      # Kokoro multi-voice TTS, Web Speech fallback, procedural ambient audio
│   └── saves/      # IndexedDB v8, SHA-256 WebP blobs, .arcane.zip, cross-tab sync, PNG cards
├── gateway/    # Local Node API proxy & DPAPI credential vault
├── tests/      # ALL automated tests, evals & Playwright E2E
│   ├── unit/       # Core, boost, evolution, modules suites
│   ├── evals/      # Writer eval, extraction eval (40), harness eval (30), campaign replay
│   ├── gateway/    # HTTP boundary & security tests
│   └── e2e/        # Playwright browser suites (ui-smoke.py, ui-guided.py)
├── tools/      # Dev & local ops scripts (dev-server, configure-text, comfy/qwen launchers)
├── public/     # Static PWA assets & SVG icons
└── docs/       # Deep technical architecture documentation
```

## Where Do I Edit X?

| Task | Location |
|------|----------|
| UI screen / drawer / modal | `app/components/` or `app/views/` |
| Game state reducer | `app/state/reducers/` |
| Combat, dice, spells, survival rules | `engine/rules/` |
| Quote masking, JSON healing, entity extraction | `engine/extraction/` |
| Weather ecology, market sim, witness graph | `engine/world/` |
| Evidence graph & RAG memory | `engine/memory/` |
| LLM routing & fallback order | `ai/routing/text-providers.js` |
| Model contracts, prompt compiler, scorecards | `ai/harness/` |
| Specialist micro-chat agents | `ai/agents/` |
| ComfyUI workflows & Nova Furry XL prompts | `media/comfy/`, `media/prompts/` |
| Saves, IndexedDB, ZIP export | `media/saves/` |
| Local API proxy & key vault | `gateway/` |

## Verification Commands

```bash
npm run lint              # ESLint + strict workspace DAG + <=500 line cap
npm run verify:modules    # Loads every module across app/, engine/, ai/, media/
npm run test:model        # Gateway security, routing & specialist endpoint tests
npm run eval:extraction   # 40-case adversarial extraction torture suite
npm run eval:harness      # 30-case model harness & telemetry suite
npm run eval:writer       # 12-case storytelling & invariant evaluator
npm run verify            # 60 core engine checks
npm run verify:deep       # 64 deep checks (incl. 35-agent council & isolation)
npm run replay            # Deterministic 7-turn campaign replay
npm run build             # Production Vite build
npm run test:ui           # Live Playwright E2E tests (requires dev server on :5173)
```
