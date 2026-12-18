# Arcane Text

Arcane Text is a browser-based solo fantasy RPG for adults. Start a guided adventure with a ready hero, build a custom character, or play with an AI Game Master.

## Start playing

Run `npm install` once, then `npm run dev` and open the local address printed by Vite.

- **Play Now** starts the dock mystery immediately. The story, dice and saves work without a model or image server. Choose a card, press 1–3 or type a move. Guided play understands the story actions shown on screen. For open-ended narration, choose **AI free play** or use **Tools → Switch to AI**.
- **Create New Adventure** opens the character sheet with suggested stats and gear. Choose a guided or AI start at the bottom of the sheet.
- **Continue** reopens the latest save. **Home** saves the current adventure before returning to the cover. Starting a new adventure keeps previous runs, even if you reuse a name. Keep the same browser profile and site address to see local saves. Export a campaign from Settings before clearing browser data or moving to a different device.

The missing clerk’s trail leads from the guild to Vespera Port. In Hollowbone Crypts you can try a six-floor rift. Choose between the safer check and the higher payout. Cash out after floors 2, 4 or 6. If your rope runs out, half your shards survive and your gear stays with you.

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
- **Action cards** show the skill bonus and target difficulty. Free moves need no roll. Guided scenes preserve available exits even when they appeared in an earlier turn.

## Interface & Controls

- **Reader layout** — Guided play opens with a hero sidebar and a story page. Use **Focus** to read without the sidebar or **Map** to open the atlas. On phones the sticky navigation jumps to the story, actions, hero, journal, map and saves.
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

## AI routing and local art

**Play Now** works offline. Choose **AI free play** on the cover or **Tools → Switch to AI** in the story to enable hosted narration. Each AI request can use credits.

| Action | Provider | Data used |
| --- | --- | --- |
| AI turns, dialogue, scene hints and other story text, including adult material | [OpenUncensored](https://openuncensored.com/docs) · `deepseek-v4.1-flash-1214-uncensored` | Command, relevant story context, recent messages and resolved dice |
| **Pack → Review gear** | [Command Code](https://commandcode.ai/docs/provider) · `deepseek/deepseek-v4-flash` | Visible gear types, slots, stats, rarity, attunement, HP and combat status |
| General rules and potion tips in **Hints** | Command Code | One preset topic |
| Portraits, scenes and maps | Local ComfyUI on port 8188 | Art prompt, selected workflow and local image references |
| Inventory changes, equipment, rolls, purchases, combat, rewards and guided play | Game engine | Local rules and save data |

Use **I** or `/inventory` to open the Pack. In AI mode, **Review gear** asks for one recommendation covering up to 48 pieces of gear, equipped first. **Show item** reveals the suggested card. Reviews spend no turns and never equip, identify or consume anything. The game resolves the selected item number locally. The server rebuilds each utility request from allowed fields. It excludes names, player commands, item descriptions, hidden properties, NPC memories and story history. Unidentified items are listed as unknown. Free-form adventure text stays on the narrator route even if it mentions an item.

### Setup on Windows

1. Install dependencies with `npm ci`.
2. Run `npm run setup:text` in a terminal and paste the OpenUncensored key at the hidden prompt. Then run `npm run setup:commandcode` for the Command Code key. Use a plan with Provider API access. Each command replaces just its own key.
3. Run `npm run dev` and use the localhost URL printed by Vite. Restart the server after changing credentials. The status panel checks local key presence without making a paid request.
4. For images, run `npm run comfy` in a second terminal. If ComfyUI is missing, see `scripts/setup-comfy.ps1` before running `npm run setup:comfy`. Typing, choosing a move and generating text work while ComfyUI paints.

Windows encrypts both keys for the current account at `%USERPROFILE%\.arcane-text\providers.dpapi.json`. The file stays outside the checkout. Other systems can set `OPENUNCENSORED_API_KEY` and `COMMAND_CODE_API_KEY` in the server process environment. Never prefix credentials with `VITE_`. Both `npm run dev` and `npm run preview` include the local text gateway. A static dist folder alone supports offline play. The paid API routes accept same-origin requests on localhost only. Old browser provider selections, endpoints and stored keys are ignored.

### Recovery and diagnostics

- A failed or interrupted turn leaves the committed story alone. Choose **Retry (Same Dice)** for another request or **Quick Local Outcome** to finish without sending anything. An unavailable opening starts the guided mystery.
- A missing or rejected provider never triggers an automatic paid retry or transfers its request to the other provider. Gear, combat and inventory controls still work locally.
- To use a different utility provider on a computer without a Command Code key, supply `ARCANE_LIGHT_URL` (full HTTPS chat completions URL), `ARCANE_LIGHT_MODEL` and `ARCANE_LIGHT_API_KEY` in the server environment. A configured Command Code key always takes priority and only goes to its official endpoint.
- Use `npm run bench:local` to check key presence, utility routing and ComfyUI latency without generating text or art. A saved key does not guarantee available credits.

## Development & Test Commands

```text
npm run lint            # ESLint across the entire repo (0 errors, 0 warnings)
npm run verify          # 52 core engine, determinism, KV-prefix, visibility-gate, Nova Furry XL & hosted defaults
npm run verify:boost    # 19 boost regression checks (economy, undo, seeded replay, zip, UI contracts)
npm run verify:deep     # 39 fuzz/integration checks (schema, parser, migrations, visibility, RAG, combat)
npm run verify:modules  # Vite SSR load check for all source modules (import/export compatibility)
npm test                # Runs all verification suites, hosted gateway tests, and the browser UI smoke test
npm run test:model      # Hosted gateway, streaming and light-task isolation tests
npm run build           # Production Vite bundle check
npm run bench:local     # Check local configuration and ComfyUI queue latency
npm run test:ui         # Playwright AI smoke and guided journeys with the dev server running
npm run test:guided     # Guided play only, from age notice through save and resume
```
