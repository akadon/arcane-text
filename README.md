# Arcane Text

AI-driven text adventure engine in the browser. You are the protagonist; an LLM is your Game Master.

## Features

### AI Game Master
- **Streaming narration** — AI responses stream in real-time with retry logic for network resilience
- **Engine-owned mechanics** — dice, HP, spell slots, item charges, attunement and curses are resolved by the game engine; the narrator receives the results and cannot reroll or double-apply them
- **Multi-provider support** — Local Qwen4, Ollama, LM Studio, DeepSeek, OpenAI, OpenRouter or any OpenAI-compatible endpoint
- **Token optimization** — Smart context compression filters irrelevant NPCs/locations, importance-based history summarization, lightweight prompt mode (~50% token reduction)
- **Cost tracking** — Per-provider pricing, cumulative usage stats, cost estimation
- **Session recap** — Auto-generated summary of previous session on resume
- **AI Workspace (W)** — Transparent context viewer shows exactly what the AI sees: system prompt, compressed world state, recent history, token estimates. Edit NPC memories and established rules directly.
- **Narrative mood** — Select tone: Epic, Grim, Lighthearted, Tense, Mysterious, Heroic — affects AI prose style

### Character Creation
- Player name, character name, sex (male/female/non-binary)
- **6 races** — Human, Elf, Dwarf, Half-Elf, Tiefling, Orc (custom races supported)
- **6 classes** — Warrior, Mage, Rogue, Cleric, Ranger, Warlock
- **8 backgrounds** — Noble, Outlander, Scholar, Street Urchin, Soldier, Acolyte, Merchant, Mysterious Past
- **18 subclasses** — Full level-progression features across all 6 classes
- **Live stat preview** — STR/DEX/CON/INT/WIS/CHA update in real time
- **D&D 5e/2024 rules** — Proficiency bonus, 18 skills, 6 saving throws, hit dice, armor class, exhaustion, 13 damage types, concentration, cover, feats, multiclassing, subclasses, 45 eldritch invocations, 11 fighting styles, weapon mastery (8 properties)
- **Diverse NPC names** — 6 cultures (Northern, Imperial, Eastern, Desert, Wild, Underworld), 200+ unique names with titles and surnames

### Combat (D&D 5e Tactical)
- **Initiative system** — d20 + DEX mod descending order
- **Full action economy** — Attack, Defend (+2 AC), Dodge (disadvantage on attacks), Disengage (no AoO), Dash (double move), Help, Ready
- **Weapon mastery** — 8 properties (Graze, Cleave, Topple, Vex, Nick, Push, Sap, Slow)
- **Monster AI** — Wounded flee (20%), special abilities, lowest-AC targeting, defending-player avoidance, boss threat assessment, opportunity attacks
- **Spell combat rules** — spell attacks roll against enemy AC, save spells roll the target's d20 against your save DC, and damage is only applied on a hit or failed save
- **Death saves** — a dedicated death-save overlay with 3 successes before 3 failures, natural 20/1 handling, Medicine stabilization, potion use, and load-save recovery
- **Rest & Recovery (🏕)** — short rest spends a hit die and restores half your slots; long rest heals, restores slots and half your hit dice, advances the day, and resolves curse nightmares/dawn effects
- **Conditions** — D&D standard conditions with duration tracking
- **CR-balanced encounter builder** — Generate balanced encounters by environment (forest, dungeon, cave, mountain, swamp, desert, urban, coastal, ruins)

### Content Library
- **120 places** across 20 environments (town, city, temple, forest, dungeon, cave, mountain, swamp, desert, coast, ruins, tavern, market, graveyard, tower, mine, island, fey, fortress, underworld)
- **240 items** across weapons, armor, shields, rings, amulets, cloaks, boots, gloves, belts, helms, wands, staves, potions, scrolls and trinkets — including cursed, holy, potion and armor variants
- **300 curses** across 20 families and 15 themes, including slavery/ownership, feminization, feral, partial transformation and pet/companion archetypes, plus obedience, beast marks, mirrors, vows, hunger, nightmares, greed, whispers, shadows and blooms
- **500 stories** across 25 genres and 20 premises; the setup story picker searches and paginates them and offers **Surprise Me**
- **Partial by design** — entries keep open placeholders (`{owner}`, `{secret}`, `{master}`, `{form}`, `{faction}`, etc.) so the AI fills the details on the fly instead of dumping fixed lore
- **Chat access** — `/content places|items|curses|stories [search]` samples the library; `/place [environment]` generates a place, adds it to the codex and asks the AI to narrate it

### World Systems
- **Hexcrawl map** — Procedural hex map generation (10x8), terrain types with distinct colors, exploration fog of war, POIs with icons and names, directional travel with random encounters
- **Faction strategy AI** — 7 archetypes (Kingdom, Cult, Thieves Guild, Mercenary Company, Academic Order, Druidic Circle, Noble House) with GOAP-based goal/action planning, independent resource management, territory control, daily news feed
- **Calendar** — 10 months, 303 days/year, 4 seasons, 8 moon phases, holidays
- **Economy** — 8 shop types, 80+ items with D&D 5e prices, 15 region types with price modifiers (0.9-2.0x), CHA discount, haggling (DC 15)
- **46 monsters** — Full bestiary with CR, HP, AC, damage, abilities, loot tiers
- **NPC relationships** — -10 to +10 favorability with 21 labeled tiers (Nemesis → Legendary Bond), proactive NPC reactions based on relationship scores, automatic detection of friendly/hostile player actions
- **Auto-sync inventory** — Natural language detection of item acquisition/usage from AI narration, not just explicit tags
- **Configurable currency** — Name your world's currency (gold, credits, crowns, etc.)

### Narrative & Interaction
- **Player journal (N)** — Private freeform notes, never sent to AI, persistent across sessions
- **Inline clickable references** — Items (blue), NPCs (purple), locations (green) detected in narration and clickable for details
- **Inventory gating** — Frontend checks block "use/drink/equip X" if item not in inventory
- **Day/night cycle** — Time advances with rests, day breaks heal 30% HP, consume resources, advance calendar
- **Environmental storytelling** — Clue and hazard generation per environment type
- **Monster part harvesting** — Defeated monsters yield crafting components (hides, fangs, essences, organs)
- **Crafting system** — Recipes from gathered materials and monster parts

### Panels & Overlays
- **Quickbar** — Every panel and modal is one click away from the top bar (character, inventory, spellbook, quests, codex, map, journal, rest, dice, save, hints, oracle, AI context)
- **Panel drawer (C/I/B/Q/L)** — Slide-in right panel: Character, Inventory, Spellbook, Quests, Codex with NPC relationship badges
- **Context viewer (W)** — Slide-in AI workspace: system prompt, compressed state, recent history, NPC memory editor, established rules viewer
- **Player journal (N)** — Slide-in freeform notes panel
- **Shop panel** — Buy/sell tabs, store browser, 2-column item grid, transaction log, haggling
- **Combat overlay** — Initiative order with HP bars, combat log, and clickable Attack/Defend/Dodge/Disengage/Dash/Flee actions
- **HUD corner** — Always-visible alerts: wounds, conditions, hostile NPCs
- **Status footer** — Compact strip: HP, Level, Day, Time, Weather, Gold, Conditions, Death saves, Location
- **Slash command palette (/)** — Context-aware (combat/dialogue/exploration/downtime) command menu with keyboard navigation
- **Ambient audio** — Procedural rain, campfire, dungeon, forest and tavern beds with a volume control

### Dice & Oracle
- **Dice roller (D)** — d4, d6, d8, d10, d12, d20, d100, advantage/disadvantage, modifiers, custom expressions (`2d6+3`), skill checks and saving throws, persistent roll history
- **Engine-rolled checks in chat** — risky actions automatically roll the right 5e skill against a DC; the result is shown in chat, stored in the dice ledger, and sent to the AI as a final, non-rerollable outcome
- **Oracle** — Yes/no questions of fate with likelihood modifiers (certain → impossible), twist results
- **Fumbles & wild magic** — Natural 1 fumble table, spell wild magic surges

### Magic Items, Curses & Spellbook
- **Procedural magic items** — six rarities (common → legendary), weapons, armor, shields, rings, amulets, cloaks, boots, gloves, belts, helms, wands, staves, potions, scrolls and trinkets
- **Affixes & charges** — +N weapons/armor, elemental damage, resistances, skill/stat bonuses, spell-charged wands and staves, consumable potions/scrolls
- **Attunement** — three-item cap, attune/unattune from the Inventory; attuned effects (including AC, DEX/STR bonuses, weapon bonuses, saves, skills and damage resistances) only apply while worn and attuned
- **Curses** — hidden curses with warning clues: bloodthirst, binding, greed, nightmares, frailty, whispers and life drain. Curses trigger on kills, rests, dawn and affected checks; Remove Curse (spell or temple rite) breaks them
- **Spellbook (B)** — known spells, prepared state, slots, spell attack bonus/save DC, cast from the panel or chat, upcasting, cantrip scaling, concentration, damage/healing/save/buff effects
- **Loot** — generated magic items from combat, `/loot`, `roll item`, `roll loot`, `roll curse`, and the Dice Tray
- **Item cards** — rarity, effects, charges, value, history, curse warnings, Identify/Attune/Use/Drop actions
- **Unidentified loot** — generated items start unidentified. The story may say only that an item or container was found; names, rarity, effects, charges, value, curses and magic are hidden until Identify or attunement. Inspecting the item shows only container, color, smell and visible markings; the narrator is explicitly forbidden from hinting (“you sense it is magical”, “it looks valuable”, “it might heal”)

### Voice & Media
- **TTS output** — Web Speech API narration with stop control
- **Voice input** — Speech-to-text with interim display, microphone toggle
- **Image generation** — Pollinations.ai scene illustration from narrative context

### Technical
- React 19, Vite 8, local Qwen4 / OpenAI-compatible providers
- useReducer context with 100+ action types
- localStorage save/load with v6 migration (dice ledger, curses, attunement, buffs), 8 save slots
- Responsive CSS with dark/light themes, mobile breakpoints (768px, 480px)
- Service worker PWA with cache-first strategy
- Error boundary, 45s API timeout with AbortController
- Code-split services: ai (6 modules), combat, economy, factions, hexcrawl, encounters, relationships, narrative parser

## Local AI (Qwen4)

The default Game Master is the local Qwen4 server — no API key, no cloud calls.

1. Start the model: `G:\start-model.bat` (Basalt server on `127.0.0.1:8080`).
2. Start the app: `npm install` then `npm run dev`.
3. Open `http://localhost:5173`. The settings drawer (`☰`) shows the AI status; it should read **Online · Qwen4-35B-A3B · 512K ctx**.

The dev and preview servers proxy `/llm/*` to `127.0.0.1:8080`, so the browser never hits CORS. Requests to the local model disable the reasoning pass — short game turns would otherwise spend their whole token budget thinking and return empty content.

Other providers (Ollama, LM Studio, DeepSeek, OpenAI, OpenRouter, or any OpenAI-compatible endpoint) can be selected in the same settings panel, with per-provider endpoint, model, and API key.

## Tech Stack
- React 19, Vite 8
- Local Qwen4 (OpenAI-compatible), DeepSeek Chat API, Ollama, LM Studio
- Plain CSS (custom properties, dark/light theming)
- Web Speech API (TTS + STT)
- Pollinations.ai (image generation)

## Quick Reference

### Keyboard Shortcuts
| Key | Action |
|-----|--------|
| `C` | Character sheet |
| `I` | Inventory |
| `B` | Spellbook |
| `D` | Dice tray |
| `Q` | Quest log |
| `L` | Codex / Lore |
| `W` | AI Workspace (context viewer) |
| `N` | Player journal |
| `M` | World map |
| `J` | Journal / History |
| `Ctrl+S` | Save / Load |
| `Ctrl+H` | Hints |
| `Ctrl+Z` | Undo last turn |
| `Esc` | Close any panel |
| `/` | Command palette |
| `↑↓` | Command history |

### Commands
| Command | Action |
|---------|--------|
| `/relations` | NPC relationship summary |
| `/factions` | Active faction status |
| `/explore` | Generate hex world map |
| `/explore [dir]` | Travel on hex map |
| `/encounter [env]` | CR-balanced encounter |
| `/harvest [monster]` | Harvest monster parts |
| `/mood [type]` | Set narrative mood |
| `/currency [name]` | Rename currency |
| `/relations` | View NPC standings |
| `relations` | Ditto |
| `goal [text]` | Set character goal |
| `goals` | List active goals |
| `oracle [question]` | Ask fate a question |
| `hint` | Get hints when stuck |
| `rest` | Rest and recover |
| `craft [name]` | Craft an item |
| `prepare [spell]` | Prepare/unprepare a spell |
| `spells` | View spellbook and slots |
| `cast [spell]` | Cast a prepared spell (cantrips at will) |
| `cast [spell] at level [N]` | Upcast using a higher slot |
| `check [skill] [adv/dis]` | Roll a skill check |
| `save [str/dex/con/int/wis/cha]` | Roll a saving throw |
| `roll 2d6+3` | Roll a dice expression |
| `roll item [rarity]` | Generate and add a random magic item |
| `roll loot [rarity]` | Generate a treasure drop |
| `roll curse` | Generate an unidentified cursed item |
| `identify [item]` | Identify an item (curses stay hidden) |
| `attune [item]` / `unattune [item]` | Manage attunement |
| `remove curse` | Break a curse via spell slot or a 50 gp temple rite |
| `shop` | Browse shops in the current location |
| `content [places/items/curses/stories] [search]` | Browse the partial content library |
| `place [environment]` | Generate and visit a random place |
| `lore` | View discovered lore fragments |
| `downtime [activity]` | Start a downtime activity |
| `persuade [target]` | Social combat |
| `frame [description]` | Frame next scene |
| `illustrate` | Generate scene illustration |
| `voice of [npc]` | Check NPC voice profile |
