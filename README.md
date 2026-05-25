# Arcane Text

AI-driven text adventure engine in the browser. You are the protagonist; an LLM is your Game Master.

## Features

### Core
- **AI Game Master** — DeepSeek Chat narrates a reactive, persistent world. Every command gets a fresh, contextual response.
- **Two story modes** — *The Last Light of Kiara* (curated dark fantasy) or *Open World* (any setting you describe).
- **Dice system** — d4, d6, d8, d10, d12, d20, d100 with a built-in roller. Pending rolls are consumed by the next action.
- **Save/load** — 5 save slots per player, stored in localStorage. Save and resume any time.

### Character Creation
- **Player name** — Separate from character name. Used for save management.
- **Continue or create** — Landing page shows existing saves for returning players, or jump into a new creation flow.
- **Character name** — Independent of the player login name.
- **Sex selection** — Male, female, or non-binary.
- **Six races** — Human, Elf, Dwarf, Half-Elf, Tiefling, Orc — each with unique stat bonuses. Free-text custom races supported.
- **Six classes** — Warrior, Mage, Rogue, Cleric, Ranger, Warlock — each with stat modifiers, starting items, and distinct playstyle.
- **Eight backgrounds** — Noble, Outlander, Scholar, Street Urchin, Soldier, Acolyte, Merchant, Mysterious Past — each with a stat point and flavor items.
- **Live stat preview** — See your STR/DEX/CON/INT/WIS/CHA update in real time as you pick race, class, and background.

### Gameplay
- **Narrative display** — Serif-prose main feed with fade-in animation. Actions in gold monospace, system messages in italic.
- **Right-side panel** — Character sheet, inventory, quest log, and codex in a collapsible sidebar. Toggle with `P` or the edge button.
- **Mini status bar** — HP bar, level, XP progress, turn counter, location, and active quest count at a glance.
- **Quick actions** — Attack (auto d20), Talk, Search, Rest, Use Item buttons below the input.
- **Command input** — Free-text with verb autocomplete and ↑↓ history.
- **Keyboard shortcuts** — `I` inventory, `C` character, `Q` quests, `L` codex, `M` map, `J` journal, `P` toggle panel, `Esc` close modal, `Ctrl+Z` undo.
- **World map** — Visual list of discovered locations, current location highlighted.
- **Journal** — Full turn-by-turn history browser.
- **Undo** — Rewind your last turn if a command goes badly.

### Technical
- **React 19 + Vite** — Fast HMR dev server, optimized production builds.
- **useReducer context** — Centralized game state with 20+ action types.
- **Tag-based state parsing** — AI outputs `[ITEM]`, `[NPC]`, `[LOCATION]` tags that are parsed into structured game state (inventory, codex, map).
- **AI-generated items & codex** — The GM generates items with stats/rarities and codex entries dynamically from narrative text.
- **XP & leveling** — XP awarded per narrative length. Level-ups grant +10 max HP. Multi-level jumps handled correctly.
- **Dark/light themes** — Toggle via the top bar. Persisted to localStorage.
- **Font size control** — Small, medium, large. Persisted.
- **Error boundary** — Catches React render errors, offers reload.
- **AbortController** — 45-second API timeout with clean error handling.

## Tech Stack
- React 19
- Vite 8
- DeepSeek Chat API
- Plain CSS (custom properties, dark/light theming, no framework)

## Getting Started

```bash
npm install
npm run dev        # dev server on localhost:5173
npm run build      # production build to dist/
npm run preview    # preview production build
```

## How to Play

1. Enter your name on the landing page.
2. If you have saved games, they appear under "Welcome back" — click to resume.
3. Click **Create New Adventure** to build a character.
4. Choose a character name, sex, race, class, background, and story.
5. The AI narrates your opening scene. Type commands to play.

### Command examples
- `look around` — take in your surroundings
- `go to the tavern` — travel
- `attack the shadowspawn with my sword` — combat (dice are auto-rolled)
- `talk to the innkeeper about the old bloodline` — dialogue
- `search the desk for hidden compartments` — investigation
- `cast a fireball at the advancing horde` — magic

### Dice
Click the 🎲 button in the command area to roll any die. The result prefixes your next command — e.g., `[d20: 17] attack the goblin`.

## Project Structure

```
src/
  context/GameContext.jsx   — Central state, reducer, provider
  services/ai.js            — DeepSeek API, dice system
  services/storage.js       — localStorage save/load
  data/gameData.js          — Stories, races, classes, backgrounds, verbs
  components/
    App.jsx                 — Root layout
    TopBar.jsx              — Title bar, theme, font, save, new game
    SetupScreen.jsx         — Login + character creation flow
    GameScreen.jsx          — Main game orchestrator
    NarrativeDisplay.jsx    — Story text feed
    CommandInput.jsx        — Input, quick actions, dice
    Sidebar.jsx             — Right panel tabs
    CharacterSheet.jsx      — Stats, HP, XP, equipment
    Inventory.jsx           — Items with equip/use/compare
    QuestLog.jsx            — Active/completed/failed quests
    Codex.jsx               — NPCs, locations, factions, terms
    ErrorBoundary.jsx       — React error catch
  index.css                 — All styles
```
