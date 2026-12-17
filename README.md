# Arcane Text

AI-driven uncensored open-world text adventure RPG in the browser. You play freely in one persistent, random-chance realm while local **Qwen4-35B-A3B-Heretic** (or any OpenAI-compatible model) serves as your Game Master and **ComfyUI Nova Furry XL (Illustrious v18.0 A)** renders character portraits and scene art.

## Living Open World

- **Single Persistent World (No Story Picker)** — Every new character launches directly into **Aurelia Crossing**, a lively isekai/adventurer hub with a Guild Hall, Bounty Board, Market Plaza, Hearthstone Inn, and four frontier gates.
- **Reachable Regions & Contrasting Cities** — Travel freely between charted locations and rumored `?` pins across the Living World Atlas:
  - **Aurelia Crossing** — Adventurer Guild hub (`Adventurer's Vanguard`)
  - **Whispering Timberline** — Beast-haunted frontier forest & fox-shrines (`Wildheart Circle`)
  - **Hollowbone Crypts** — Sunken dungeon vaults (`Crimson Veil Syndicate`)
  - **Vespera Port** — Smugglers' lantern harbor (`Crimson Veil Syndicate`)
  - **Drowned Bellmire** — Flooded gothic marsh & sunken chapel (`Wildheart Circle`)
  - **Moonthorn Glade** — Fey border court & glamour markets (`Wildheart Circle`)
  - **Crystal Rift Caverns** — Bioluminescent aether mines (`Helios Directorate`)
  - **Helios-9 Arcology** — Futuristic sci-fi / magitek spire-city across the eastern Rift with neon rails, synth-clinics, and its own **Helios Tech Exchange** shop (`Helios Directorate`)
  - Plus **3 procedural frontier locations** sampled from the 120-place catalog on each new world seed.
- **Pre-Turn Fate Director (`src/engine/director.js`)** — Before each AI turn, the engine rolls dynamic world events: breaking stagnation, charting new Atlas rumors, advancing **Living World Clocks** (which trigger regional climaxes and follow-up clocks at completion), spawning open creative encounters, or injecting world vignettes.
- **Open Creative Combat & Transformations (`CombatBanner`)** — Encounters never lock you into a rigid Turn Menu. Fight, cast spells, improvise, bargain, disengage, or play directly with progressive threats (such as `Vixen's Wild Hex`, `Silver-Wolf Bloodmark`, `Gilded Yoke`, `Thorn-Court Glamour`, `Helios Nanite Bloom`, and `Glass-Double Snare`) that reshape your character form stage-by-stage and automatically repaint your portrait.

## Character Forge & D&D 5e Rules

- **Single-Screen Character Forge** — 1-click **Randomize Wanderer**, custom race text input, `12` playable races (`Kitsune`, `Wolfkin`, `Felinid`, `Drakkin`, `Stagkin`, `Aven`, plus `Human`, `Elf`, `Dwarf`, `Half-Elf`, `Tiefling`, `Orc`), `6` classes, `8` backgrounds, difficulty selector, starter `Healing Draught`, and collapsible point-buy stats (`62`-point pool, `8–16` base stats with smart class `Recommend`) and backstory.
- **Character Customizer** — Add custom races, classes, and backgrounds or import/export JSON from the title screen.
- **Full D&D 5e Core Mechanics** — Engine-owned d20 skill checks (`18` skills + `6` saves), proficiency bonus, hit dice, armor-base AC with DEX caps & `+2` shields, conditions, curses (`Remove Curse` spell or 50 gp temple rite), 3-item attunement cap, unidentified loot protection, Spellbook with slots & concentration, Death Saves, Short/Long Rest recovery, Crafting buttons in Pack, and `15` Achievements.
- **Anti-Loop 1–3 Action Choices** — Every turn presents 3 forward-moving paths with live skill modifier/disadvantage odds and `1–3` hotkeys while rejecting passive stalls (`"look around"`, `"wait"`) and multi-turn repeats.

## Interface & Controls

- **3-Pane Layout**:
  - **Left Sidebar (`MmoSidebar`)** — Clickable portrait (with `18+` framing, transformation label, and automatic repaint indicator), HP/XP bars, wallet & low-supply warnings, **Quick Use** consumables, `4` drawer triggers (`Hero`, `Pack`, `Chronicle`, `Camp`), `Shop` / `Save` utilities, and active World Clock pulse card.
  - **Center Chronicle (`NarrativeDisplay` + `ActionChoices` + `CommandInput`)** — Multi-paragraph narration with dialogue highlighting, clickable item/NPC/location references, scene art preview banner, combat banner, 3 forward choice cards, undo/edit-regenerate/voice input, and slash command palette (`/`).
  - **Right Atlas (`ContextMap`)** — Pan/zoom Fog-of-War SVG Atlas with environment-aware backdrops (`world`, `town`, `cave`, and cyan neon `scifi` Arcology), rumored `?` pins, active `⏳` World Clock badges, connected-route chips, and 1-click travel.
- **Unified 4-Tab Drawer (`C / I / Q / R`)** — Consolidates `Hero` (Character Sheet & Spellbook), `Pack` (Inventory, **Salvage-to-Shards**, & Deterministic **Prefix/Suffix Forging**), `Chronicle` (World Clocks, Quests, Timeline Branches, Vows, Codex & private Notes), and `Camp` (Safe Haven Rest, Save, Guild Rank Progress, Companion Gambits, Aspirational Milestones, & 4-in-6 Regional Factions with Pact Rituals).
- **Diegetic Hub Boards & Fate Tension** — Open **Aurelia Bronze Guild Board**, **Vespera Night Ledger**, or **Helios-9 Directorate Terminal** (`gp ↔ cr` currency exchange, bounties, and **SimAdventurer** recruitment), manage **Spark / Dread / Devil's Bargains** on choices, track **Escalation Die / Next Intent / 4-Track Strain Fallout** in combat, and inspect **4-Stage Transformation Build Trees & Morph Timeline** in Portrait View.
- **Persistence v8, AI & Ecosystem** — Seeded `mulberry32` deterministic world generation, IndexedDB (`arcane_text_v8`) WebP media deduplication & `.arcane.zip` bundles, JSON-patch Undo/Redo (`Ctrl+Z` / `Ctrl+Y`) & Timeline Forking, 4-Tier KV-cache prompt prefix + Visibility-Tagged memory isolation + zero-VRAM hybrid RAG + Anti-Slop prose hygiene, TopBar **Engine Health Pill**, **Auto** biome ambient audio + optional CPU **Kokoro/Piper TTS**, **SillyTavern CCv3/CCv2 PNG Cards**, RimWorld-style **JSON Def Patch Packs**, printable **Book HTML**, and WCAG 2.2 AA typography controls (`56ch`/`65ch`/`74ch`, Atkinson Hyperlegible / Dyslexic font).

### Keyboard Shortcuts
| Key | Action |
|-----|--------|
| `1` / `2` / `3` | Trigger forward choice card |
| `C` | Hero & Spellbook drawer |
| `I` | Pack & Crafting drawer |
| `Q` | Chronicle (Clocks, Quests, Codex, Notes) |
| `R` | Camp (Rest, Save, Oracle, Factions) |
| `M` | Expand Living World Atlas |
| `W` | AI Workspace (inspect system prompt, token count, NPC memory, rules) |
| `Ctrl+O` | Oracle of Fate (yes/no likelihood dice) |
| `Ctrl+S` | Manual Save / Load (8 slots + autosave, v8 IndexedDB + localStorage schema with v0–v7 auto-migration) |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo turn |
| `Ctrl+A` | Achievements |
| `Ctrl+H` | Hints panel |
| `?` | Shortcuts & guide |
| `Esc` | Close active panel or modal |

## Local AI & Image Setup

1. **Install dependencies:**
   ```text
   npm install
   ```
2. **Start local Qwen4-Heretic Game Master** (`127.0.0.1:8080`, proxied at `/llm/*` — supports `Uncensored Furry RP` zero-think and `Deep GM Reasoning` low-think presets):
   ```text
   npm run qwen
   ```
3. **Optional — Install & start local Nova Furry XL (`IL v18.0 A`) via ComfyUI** (`127.0.0.1:8188`, proxied at `/comfy/*`):
   ```text
   npm run setup:comfy
   npm run comfy
   ```
4. **Start the web app** (`http://localhost:5173`):
   ```text
   npm run dev
   ```

The app keeps **one GPU model resident at a time**: Qwen4-Heretic automatically unloads after idle timeouts or before ComfyUI renders with **Nova Furry XL**, and warms back up once artwork finishes. Settings (`☰`) exposes **Qwen4-Heretic Fine-Tuning** (`Uncensored Furry RP` / `Deep GM Reasoning` / `Brisk` + Temp slider) and **ComfyUI Fine-Tuning** (Checkpoint picker, optional LoRA slot, CFG `3.5–5.5`, Steps `24–36`, `18+ Uncensored` visual mode, or legacy Ideogram toggle). Other providers (Ollama, LM Studio, DeepSeek, OpenAI, OpenRouter, or custom OpenAI-compatible URLs) can also be selected in Settings (`☰`).

## Development & Test Commands

```text
npm run lint            # ESLint across the entire repo (0 errors, 0 warnings)
npm run verify          # 52 core engine, determinism, KV-prefix, visibility-gate, Nova Furry XL & Qwen4 checks
npm run verify:boost    # 19 boost regression checks (economy, undo, seeded replay, zip, UI contracts)
npm run verify:deep     # 20 fuzz/integration checks (schema, parser, migrations, visibility, RAG, combat)
npm run verify:modules  # Vite SSR load check for all source modules (import/export compatibility)
npm test                # Runs all verification suites, model lifecycle tests, and the browser UI smoke test
npm run test:model      # Qwen load dedupe, cache, 409 conflict, and unload lifecycle tests
npm run build           # Production Vite bundle check
npm run mock-llm        # Lightweight local OpenAI mock server on 127.0.0.1:8080
npm run test:ui         # Playwright end-to-end desktop (1440px) & mobile (390px) test (expects running dev server)
```
