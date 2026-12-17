# Arcane Text

AI-driven open-world text adventure RPG in the browser. You play freely in one persistent, random-chance realm while a local Qwen4 LLM (or any OpenAI-compatible model) serves as your Game Master and ComfyUI Ideogram 4.6 renders character portraits and scene art.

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

- **Single-Screen Character Forge** — 1-click **Randomize Wanderer**, custom race text input, `6` core races, `6` classes, `8` backgrounds, difficulty selector, starter `Healing Draught`, and collapsible point-buy stats (`62`-point pool, `8–16` base stats with smart class `Recommend`) and backstory.
- **Character Customizer** — Add custom races, classes, and backgrounds or import/export JSON from the title screen.
- **Full D&D 5e Core Mechanics** — Engine-owned d20 skill checks (`18` skills + `6` saves), proficiency bonus, hit dice, armor-base AC with DEX caps & `+2` shields, conditions, curses (`Remove Curse` spell or 50 gp temple rite), 3-item attunement cap, unidentified loot protection, Spellbook with slots & concentration, Death Saves, Short/Long Rest recovery, Crafting buttons in Pack, and `15` Achievements.
- **Anti-Loop 1–3 Action Choices** — Every turn presents 3 forward-moving paths with live skill modifier/disadvantage odds and `1–3` hotkeys while rejecting passive stalls (`"look around"`, `"wait"`) and multi-turn repeats.

## Interface & Controls

- **3-Pane Layout**:
  - **Left Sidebar (`MmoSidebar`)** — Clickable portrait (with `18+` framing, transformation label, and automatic repaint indicator), HP/XP bars, wallet & low-supply warnings, **Quick Use** consumables, `4` drawer triggers (`Hero`, `Pack`, `Chronicle`, `Camp`), `Shop` / `Save` utilities, and active World Clock pulse card.
  - **Center Chronicle (`NarrativeDisplay` + `ActionChoices` + `CommandInput`)** — Multi-paragraph narration with dialogue highlighting, clickable item/NPC/location references, scene art preview banner, combat banner, 3 forward choice cards, undo/edit-regenerate/voice input, and slash command palette (`/`).
  - **Right Atlas (`ContextMap`)** — Pan/zoom Fog-of-War SVG Atlas with environment-aware backdrops (`world`, `town`, `cave`, and cyan neon `scifi` Arcology), rumored `?` pins, active `⏳` World Clock badges, connected-route chips, and 1-click travel.
- **Unified 4-Tab Drawer (`C / I / Q / R`)** — Consolidates `Hero` (Character Sheet & Spellbook), `Pack` (Inventory & one-click Crafting), `Chronicle` (World Clocks, Quests, Codex & private Notes), and `Camp` (Rest, Save, Oracle, and Regional Factions).
- **Dark & Light Themes** — Toggleable from the top bar alongside Font Size (`Small / Medium / Large`), Narrative Detail (`Brief / Standard / Rich`), Difficulty, Mood, Ambient WebAudio (`rain`, `campfire`, `dungeon`, `forest`, `tavern`), and HTML Chronicle Export.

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
| `Ctrl+S` | Manual Save / Load (8 slots + autosave, v7 schema with v0–v6 auto-migration) |
| `Ctrl+Z` | Undo last turn (restores open-world Atlas, combat, and clocks) |
| `Ctrl+A` | Achievements |
| `Ctrl+H` | Hints panel |
| `?` | Shortcuts & guide |
| `Esc` | Close active panel or modal |

## Local AI & Image Setup

1. **Install dependencies:**
   ```text
   npm install
   ```
2. **Start local Qwen4 Game Master** (`127.0.0.1:8080`, proxied at `/llm/*`):
   ```text
   npm run qwen
   ```
3. **Optional — Install & start local Ideogram 4.6 Dev via ComfyUI** (`127.0.0.1:8188`, proxied at `/comfy/*`):
   ```text
   npm run setup:comfy
   npm run comfy
   ```
4. **Start the web app** (`http://localhost:5173`):
   ```text
   npm run dev
   ```

The app keeps **one GPU model resident at a time**: Qwen automatically unloads after idle timeouts or before ComfyUI renders an image, and warms back up once artwork finishes. Other providers (Ollama, LM Studio, DeepSeek, OpenAI, OpenRouter, or custom OpenAI-compatible URLs) can be selected in Settings (`☰`).

## Development & Test Commands

```text
npm run lint         # ESLint across the entire repo
npm run verify       # 28 core engine, reducer, open-world, migration, and parser checks
npm run test:model   # Qwen load dedupe, cache, 409 conflict, and unload lifecycle tests
npm run build        # Production Vite bundle check
npm run mock-llm     # Lightweight local OpenAI mock server on 127.0.0.1:8080
npm run test:ui      # Playwright end-to-end HUD test (expects running dev server)
```
