# Arcane Text — Expansion Wave 2 Thought Plan

**Repo:** `C:\Users\aka\github\akadon\arcane-text`
**Builds on:** `docs/creative-expansion-thought-plan.md` (Pillars 1–8). Nothing from Wave 1 is repeated here: Anatomy Ledger, Corruption, the Church, the 4-axis bonds, camp beats, curios, class lenses, the lunar calendar, echoes, rumors, rival companies, the Hall of Legends, the visual modes, the book UI and origins are all assumed.
**Scope:** New systems that aren't in Wave 1 yet, each tied to the modules that already exist, with an effort estimate and its dependencies.

**Legend:** Effort `S` ≤ 1 day · `M` 2–4 days · `L` 1–2 weeks. Impact `★` to `★★★`.

---

## Grounding: what the engine already gives us

| Existing module | Hook we can build on |
| :--- | :--- |
| `engine/director.js` | Pre-turn event roll (stagnation breaker, Dread spend, World Clocks with `CLOCK_FOLLOWUPS` chains, QBN storylets) |
| `services/companions.js` | Guild Ranks → Gambit slots, 3 Gambit presets, `advanceSimAdventurers`, 4 hard-coded campfire vignettes |
| `services/factions.js` | `runFourInSixFactionTurns`, `spendFactionFavor`, `getFactionNews` |
| `services/salvage-forge.js` | Shards, `FORGE_AFFIXES`, `ASPIRATIONAL_SINKS`, gold↔credits Rift exchange |
| `services/economy.js` | Shopkeepers, regional price modifiers, haggling |
| `services/tactical-open.js` | Position/Effect, enemy intents, boss villain actions, Strain fallout |
| `services/card-interop.js` | Character Card V3 PNG read/write → `cardToSimAdventurer` |
| `services/patch-undo.js` | Reversible state patches (could grow into branching timelines) |
| `services/hexcrawl.js` + `world-graph.js` | Hex map, POIs, pointcrawl routes, overloaded hazard die |
| `components/OraclePanel.jsx`, `Codex.jsx`, `ScenarioEditor.jsx` | UI surfaces we can reuse instead of adding new chrome |

The idea behind Wave 2: **give the player things to own, people to lose, and places to delve into**, and give the engine better tools for remembering and pacing.

---

## Pillar 9: Home, Hearth & Ownership

People stay with long campaigns when they own something. Right now gold has nowhere meaningful to go apart from `ASPIRATIONAL_SINKS`.

### 9.1 Player Holdings (Den / Guild House / Safehouse)
- **Tiers:** `Rented Loft` (Hearthstone Inn) → `Burrow / Townhouse` → `Guild Chapterhouse` → `Fortified Lodge`. The location choice matters: Aurelia (neutral), Fanghearth (beastfolk-safe), Vespera (smuggler access), Helios-9 (tech services).
- **Rooms as upgrades:** `Stash` (carry overflow), `Alchemy Nook` (Pillar 11 brewing), `Forge Anvil` (local `forgeAffixOnItem` without the city fee), `Trophy Wall` (displays relic cards and broken boss parts), `Scrying Table` (pays to reveal 1 rumored node per week), `Guest Quarters` (companions heal faster and get bonus bond ticks).
- **Upkeep and threat:** weekly upkeep in gold, plus an optional **Raid Clock** that starts once you anger a faction, so your home can become a target. This wires straight into existing `worldClocks`.
- **Files:** new `services/holdings.js`; reducer slice `state.holdings`; surfaced as a tab inside `UnifiedDrawer.jsx` (not new chrome).
- **Effort:** `M` · **Impact:** ★★★

### 9.2 Hirelings & Retainers
- Non-companion staff: `Steward` (collects rent, sells junk), `Courier` (runs quests remotely and returns in N days), `Scout` (pre-reveals hazards on the next route), `Tailor` (refits armor for the current anatomy, which pairs with Wave 1 §1.3).
- Each hireling is a 1-line deterministic stat block with a loyalty value. Unpaid wages lead to theft or desertion, picked up via `scheduledEchoes`.
- **Effort:** `S–M` · **Impact:** ★★

### 9.3 Trophy & Memory Room
- Every boss kill, broken monster part, and milestone CG gets pinned to the Trophy Wall. Clicking one opens the chronicle page where it happened.
- It doubles as the in-game "achievements" screen, so no separate achievement system is needed.
- **Effort:** `S` (once 9.1 exists) · **Impact:** ★★

---

## Pillar 10: Companions That Can Leave, Change & Grieve

`companions.js` currently handles tactics, not people. This pillar turns them into people.

### 10.1 Companion Personal Arcs (Loyalty Quests)
- Every recruitable companion gets a seeded **3-beat personal arc**: `Hook → Complication → Resolution`. The beats unlock at bond thresholds and are placed as QBN storylets that only fire when that companion is in the party.
- How the arc resolves changes the companion for good: a new Gambit preset slot, a changed outlook, or (if you fail them) departure or betrayal.
- **Data shape:** `companion.arc = { stage: 0..3, seedTheme: 'lost_sibling'|'debt'|'curse'|'revenge'|'exile', flags: [] }`.
- **Effort:** `M` · **Impact:** ★★★

### 10.2 Approval Tags on Choices
- Each companion holds 3–4 **values** (`mercy`, `profit`, `order`, `wildness`, `loyalty`, `curiosity`). Action choices and parsed outcomes carry value tags, and companions react with a one-line aside plus small axis deltas.
- The reaction is deterministic and the line is LLM-flavored. The engine decides *who* reacts and *how strongly*; Qwen only writes the line.
- **Files:** `action-choices.js` (attach `valueTags[]`), `relationships.js` (`detectFavorChange` reads the tags).
- **Effort:** `S–M` · **Impact:** ★★★

### 10.3 Inter-Companion Dynamics
- Pairwise companion relationships (`rivalry`, `friendship`, `romance`, `resentment`) evolve off-screen while camping.
- A **Banter Deck** replaces the 4 hard-coded `CAMPFIRE_VIGNETTES` with pair-specific templates that fire at most once per pair per stage.
- If two companions with high rivalry are both in the party during a crisis, one of them issues an ultimatum.
- **Effort:** `M` · **Impact:** ★★

### 10.4 Companions Share the Curse Systems
- Companions can be hexed, transformed, or corrupted too, and they run on the same Anatomy Ledger. This produces scenes like defending a companion mid-transformation, deciding whether to purge them, or watching them embrace it.
- Their portraits refresh through the same deterministic tag compiler.
- **Effort:** `M` (depends on Wave 1 §1.1) · **Impact:** ★★★

### 10.5 Permadeath, Grief & Memorials
- Companion death becomes optional and real, tied to the Wave 1 Lethality dial. After a death you get a **Memorial beat**, a grief modifier on the others (a temporary Strain bump), their gear left behind, and a gravestone pin on the Atlas.
- Under `Forgiving`, death turns into **Grievous Injury**: they're out for N days and recover at your Holding.
- **Effort:** `S–M` · **Impact:** ★★

### 10.6 Import Any Character Card as a Companion
- `card-interop.js` can already read V3 PNG cards into SimAdventurers. The next step is a full **Recruitable Companion Import**: map the card's description onto species, coat, personality values, a Gambit preset guess, and seed the portrait from the embedded image.
- This gives the game a user-generated cast with no content-authoring cost.
- **Effort:** `S` · **Impact:** ★★

---

## Pillar 11: Alchemy, Herbalism & Experimental Crafting

### 11.1 Biome Gathering
- Each biome has a seeded reagent table (Timberline: `foxglow moss`, `cedar resin`; Bellmire: `bell-reed`, `drowned lily`; Helios-9: `coolant gel`, `nanite dust`; Moonthorn: `glamour dew`, `thorn-silk`).
- Gathering is a Survival/Nature check on a `gather` verb, and only works where the location's `environment` matches.

### 11.2 Deterministic Recipe Discovery
- Any 2–3 reagents can be combined. The result is a **pure function of `(campaignSeed, sorted reagent ids)`**, so every campaign has its own alchemy "chemistry" to discover.
- Outcomes cover healing, scent-masking balm, glamour tonic (temporary cosmetic trait), **reversal tincture** (knocks back 1 transformation stage, with a side effect), morph brews (the self-inflicted gamble path), explosive flasks, or sludge.
- A **Recipe Journal** stores discovered combos. Failed brews are also recorded ("Moss + Gel → inert sludge").
- **Files:** new `services/alchemy.js`; uses `prng.js`; items flow through the existing `item-generator.js` shape.
- **Effort:** `M` · **Impact:** ★★★ (this is the cheapest way to make reversal a player-driven skill rather than a shop purchase)

### 11.3 Cross-Realm Fusion Recipes
- A Fey reagent combined with a Helios reagent gives a **Magitek-Fey** consumable, which is unstable and powerful. It's the consumable counterpart to Wave 1's Rift artifacts and uses `getCrossRealmTradeBonus`.
- **Effort:** `S` (after 11.2) · **Impact:** ★

---

## Pillar 12: Delves (Procedural Dungeon Crawls with Push-Your-Luck)

Right now a dungeon node is a single location string. Delves give it depth.

### 12.1 Room-Graph Dungeons
- Entering a `cave` / `dungeon_depths` node generates a seeded **5–9 room graph**. The structure follows the classic "5-Room Dungeon" beats: entrance/guardian → puzzle/roleplay → setback/trap → climax → reward/twist.
- Rooms carry tags (`trap`, `lore`, `curio`, `shrine`, `lair`, `locked:<keyId>`). Keys and locks are generated as a solvable dependency graph.
- The Local/Fight board from Wave 1 §7.3 renders the room graph as a node diagram while inside.
- **Files:** new `engine/delve.js`; reuses `hexcrawl.js` generators for flavor; `ContextMap.jsx` local pane.
- **Effort:** `L` · **Impact:** ★★★

### 12.2 Light, Supplies & Extraction
- **Torch / Lantern Clock:** each room spends light. Darkness gives disadvantage on Perception, and Dread rises faster. Night-vision species (felines, Drakkin) get a real advantage here.
- **Depth tiers:** each level down raises curio rarity and curse severity.
- **Extraction choice** at every staircase: leave with what you've got, or go deeper. Leaving mid-delve keeps loot but resets the dungeon's state partially. The whole delve is a push-your-luck loop.
- **Effort:** `M` · **Impact:** ★★

### 12.3 Persistent Dungeon State
- Cleared rooms stay cleared and corpses stay put. Returning after N days repopulates rooms from the controlling faction (`Crimson Veil` reclaims Hollowbone), so the faction turn system shows up physically.
- **Effort:** `S–M` · **Impact:** ★★

---

## Pillar 13: The Nemesis System

### 13.1 Enemies Who Survive Remember You
- When a named or elite enemy flees, is spared, or wins, it gets promoted into a **Nemesis record**: `{ name, species, scar, grudge, rank, lastSeen, traitsLearned[] }`.
- **Adaptation:** a nemesis learns a counter to whatever beat it last time (fire → fire-ward cloak, sneak attack → keeps its back to walls). It's deterministic, taken from the player's most-used damage tag.
- **Return:** it comes back through `scheduledEchoes` with a new scar visible in its portrait tags and a callback line.
- **Hierarchy:** Nemeses climb a faction ladder (`Lieutenant → Captain → Warlord`). Killing one creates a power vacuum, which feeds a new World Clock.
- **Files:** new `services/nemesis.js`; hooks into `encounters.js` defeat and flee resolution, `director.js` event roll, and `factions.js`.
- **Effort:** `M–L` · **Impact:** ★★★ (this is the strongest "emergent story" system per line of code)

### 13.2 Mercy & Recruitment Paths
- A defeated nemesis can be spared, interrogated, ransomed, or **converted** into an informant or companion if respect is high enough. That ties into Wave 1 §3.3's non-lethal encounters.
- **Effort:** `S` (after 13.1) · **Impact:** ★★

---

## Pillar 14: Procedural Mysteries & Investigations

### 14.1 Seeded Whodunit Generator
- Generates `{ victim, culprit, motive, means, opportunity, redHerrings[2] }` from existing NPCs and factions at a location.
- Clues follow the **Three Clue Rule** (at least 3 clues per conclusion) and get scattered across NPC dialogue, scenes, and items. All of them are concrete and pin to Wave 1's Clue Pinboard.
- **Accusation scene:** the player names the culprit plus a motive. A wrong accusation brings consequences: an innocent is jailed, the culprit escapes and becomes a Nemesis candidate, and town reputation drops.
- **LLM boundary:** Qwen is never told the culprit in the prompt. It only gets the clue currently being revealed. This stops accidental spoilers.
- **Files:** new `engine/mystery.js`; `chronicle-memory.js` visibility tags already support secret gating.
- **Effort:** `M–L` · **Impact:** ★★★

### 14.2 Bounty-Board Mystery Contracts
- Guild Hall posts `Investigation` contracts (missing courier, poisoned well, forged guild plates) beside combat bounties. They reward Guild Rank points, so combat isn't the only way up the ranks.
- **Effort:** `S` · **Impact:** ★★

---

## Pillar 15: Law, Crime & Wanted Levels

This is separate from Wave 1's Church Notoriety. It covers secular law, tracked **per settlement**.

- **`wanted[settlement] = 0..5`**, raised by witnessed theft, assault, trespass, or smuggling. It only goes up if witnesses survive or report, using the Wave 1 `witnessIds[]` field.
- **Escalation ladder:** suspicion → guard questioning → fines → arrest attempt → bounty hunters dispatched along Atlas edges.
- **Resolution options:** pay the fine, bribe (an economy check), serve jail time (a time-skip with a jailbreak option), stand trial (a social encounter with evidence, a Persuasion clock, and the chance to call a companion as witness), or flee and change disguise.
- **Jurisdiction:** Vespera barely cares, Helios-9 uses Bio-ID records (you can't just leave), and Fanghearth has its own pack justice.
- **Files:** new `services/law.js`; hooks into the action parser for crime verbs.
- **Effort:** `M` · **Impact:** ★★

---

## Pillar 16: Journeys, Provisions & Mounts

### 16.1 Journey Roles (The One Ring-style)
- Multi-day travel resolves as a **Journey Phase**. Each party member (companions included) takes a role: `Guide` (route events), `Scout` (ambush detection), `Hunter` (provisions), `Lookout` (weather and threats).
- The journey produces 1–3 **Journey Events** sized to route length, using existing `rollOverloadedHazardDie`. Fast travel still exists, but only along routes you've already walked.

### 16.2 Provisions & Exhaustion
- Rations and water as light resources (a simple counter, no weight sim). Running out builds 5e exhaustion levels.
- Hunters and Rangers can forage, and feral-form players can **hunt as a beast** (a species verb, see Pillar 17).

### 16.3 Mounts & Caravans
- Rentable or owned mounts (`riding stag`, `swamp strider`, `Helios hover-skiff` in sci-fi zones) cut travel days and can be injured.
- **Escort Caravans:** a paid contract with a moving defend objective over a multi-day journey. Pairs with the economy's trade runs (Pillar 18).
- **Effort:** `M` overall · **Impact:** ★★

---

## Pillar 17: Species Verbs & Senses

Wave 1 gives each *class* a lens. This pillar gives each *species and form* a set of verbs, so it's the body you have, not your training, that unlocks them.

| Form family | Verb / sense | Mechanical effect |
| :--- | :--- | :--- |
| Canid (Wolfkin, fox stages) | `/scent <target>` | Track people and items across a location; reveals hidden NPCs; fails in rain (ties to weather) |
| Feline | `darkvision`, `/pounce` | Ignores dim-light penalties in Delves; surprise-round advantage from stealth |
| Avian / winged | `/glide`, `/perch` | Skips 1 route hazard; overhead scouting reveals adjacent rooms or nodes |
| Draconic | `/hoard-sense`, `/roar` | Senses treasure and curio rarity; frightens low-CR foes |
| Cervid (Stagkin) | `/forage`, `/charge` | Doubles provisions; charge damage on open ground |
| Aquatic (Bellmire forms) | `/dive` | Accesses underwater Delve rooms and sunken Bellmire shrines |
| Synthetic (Helios chrome) | `/interface`, `/scan` | Hacks terminals and reads Bio-ID; broken by Fey interference |

- Verbs appear automatically in the Wave 1 `🎲 Skills` picker when your current form grants them, so the player finds them by transforming.
- **Files:** `transformations.js` (add `verbs[]` per stage), `ai-parser.js` (route verbs).
- **Effort:** `S–M` · **Impact:** ★★★ (this makes transformation feel like *gaining* something, not only losing control)

---

## Pillar 18: A Living Economy

- **Supply/Demand per settlement:** each hub tracks stock pressure for ~8 goods categories. World Clock climaxes push prices (a Vespera blockade drives smuggled goods up, the Rift opening drives magitek down).
- **Trade Runs:** buy low in one hub and sell high in another. Profit is capped by risk on the route. This uses `getZoneMarketMultiplier` + `computeRiftExchangeRate`.
- **Loans & Debt:** borrow from the Syndicate (high interest, enforcers appear as echoes) or the Guild Bank (needs a rank, lower interest). Debt is visible on the Character Sheet.
- **Investments:** buy a share in a caravan, inn, or Helios startup, which pays dividends or collapses depending on faction turns.
- **Merchant Memory:** a shopkeeper remembers haggling. A lowball insult gives worse prices next time, and loyal custom earns a better tier.
- **Effort:** `M` · **Impact:** ★★

---

## Pillar 19: Downtime & Time-Skips

Between big arcs, a week-scale activity screen (one modal reused from `RestModal.jsx`):

| Activity | Cost | Result |
| :--- | :--- | :--- |
| Carousing | gold | New contact NPC or a complication (debt, rival, wanted +1) |
| Work a Job | time | Gold based on best skill; can surface a quest hook |
| Research | gold + time | Lore on a curio, a nemesis weakness, or a mystery clue |
| Training | gold + time | New language, tool proficiency, or +1 Gambit slot practice |
| Crafting / Brewing | reagents | Uses Pillar 11 without dungeon pressure |
| Tend the Holding | time | Upkeep reduction, room upgrade progress |
| Seek Purge / Embrace | varies | Deliberately pushes or reverses transformation outside crisis |

- Time-skips advance the calendar, faction turns, sim adventurers, rumor hops, and echoes in one batch. The world visibly moves on, and a single **"While You Were Away"** summary page sums it up.
- **Effort:** `M` · **Impact:** ★★

---

## Pillar 20: Languages, Literacy & Ciphers

- Known languages: `Common`, `Sylvan` (Fey), `Thieves' Cant` (Vespera), `Draconic`, `Helios Binary`, `Old Bell-Tongue` (Bellmire ruins).
- Text the player can't read renders **visibly scrambled** in the chronicle (the engine substitutes before display, and the LLM writes in plain text). Translating needs a companion, a Research downtime, or a tonic from Pillar 11.
- Inscriptions and letters can hold Pillar 14 mystery clues, so learning languages actually matters.
- **Effort:** `S` · **Impact:** ★

---

## Pillar 21: Narrative Arcs, Endgame & Endings

### 21.1 Act Structure on Top of the Sandbox
- A light **Act tracker** (`Act I: Copper Days` → `Act II: The Divided Frontier` → `Act III: The Rift Opens`) advances on Guild Rank + World Clock climaxes, not on fixed quests.
- Each act changes the Director's tables: Act III adds high-tier threats and faction war events.

### 21.2 Faction War & Realm Decisions
- At Act III, two or three factions reach open conflict through `runFourInSixFactionTurns`. The player can back one side, broker peace, or exploit the chaos.
- **Realm-Shaping Decisions** are 3–4 big, irreversible choices (seal or open the Rift, topple or reform the Church, free or claim Moonthorn) that permanently rewrite node attitudes.

### 21.3 Fallout-Style Epilogue Slides
- Retiring or finishing a campaign generates per-faction, per-companion, and per-region **epilogue cards**. They come deterministically from final state, so they can't be hallucinated. Each card gets an optional Nova Furry XL illustration.
- They feed straight into Wave 1's illustrated Chronicle Export and Hall of Legends.
- **Effort:** `M–L` · **Impact:** ★★★

---

## Pillar 22: Branching Timelines & Player Tools

### 22.1 Timeline Tree (Fork from Any Page)
- `patch-undo.js` already records reversible patches. Grow it into a **branch tree**: fork a new timeline from any chronicle page, label it, and switch between branches. Media blobs are shared by `mediaHash`, so branches stay cheap.
- **UI:** a small branch glyph on paged chronicle headers. A tree view lives inside the Save panel.
- **Effort:** `M` · **Impact:** ★★ (great for "what if I'd spared him")

### 22.2 Player Journal & Pins
- Free-text notes attached to pages, NPCs, or Atlas nodes. They're stored locally and **optionally** injected into Tier-4 as "player's own notes", so the GM respects your theories without confirming them.
- **Effort:** `S` · **Impact:** ★

### 22.3 "Previously On…" Session Recap
- On load, a 3–5 sentence recap is built from the last chapter summary plus open quests and the active Nemesis, rendered as the first page. Cost: a single cheap LLM call, cached per save.
- **Effort:** `S` · **Impact:** ★★

### 22.4 Inline Entity Links
- Named NPCs, places, and items in the prose become subtle hover/tap links into `Codex.jsx`. A deterministic post-pass matches against known entity names (no LLM markup required).
- **Effort:** `S–M` · **Impact:** ★★

### 22.5 Full-Text Chronicle Search
- A local index (reusing `rag-index.js` tokenization) to search "where did I meet the otter smith?" and jump to the page.
- **Effort:** `S` · **Impact:** ★

---

## Pillar 23: GM Craft & Voice Consistency

### 23.1 NPC Voice Cards
- Each recurring NPC stores a **voice card**: `{ diction, verbalTic, topicsTheyAvoid, oneSampleLine }`, generated once on first meaningful contact and frozen.
- It's injected only when that NPC is in-scene, so cost is roughly 40 tokens per present NPC. NPCs stop sounding the same.
- **Effort:** `S` · **Impact:** ★★★

### 23.2 Narrative Voice Presets
- Per-campaign prose styles: `Storybook Warm`, `Pulp Adventure`, `Gothic Dread`, `Wry & Witty`, `Terse Noir`. Each is a ~60-token style block in the frozen system prefix, so it stays KV-cache friendly.
- **Effort:** `S` · **Impact:** ★★

### 23.3 Name Registry & Anti-Repeat
- A global registry of used names, phrases, and NPC archetypes per campaign. `names.js` won't reuse names and `slop-guard.js` gets a campaign-local repeated-phrase list (e.g. a third "a shiver runs down your spine" triggers a rewrite).
- **Effort:** `S` · **Impact:** ★★

### 23.4 Two-Pass "Critic" Mode (Optional, Quality Tier)
- Pass 1 drafts the turn, and a cheap pass 2 checks it against a 6-point rubric: continuity, NPC knowledge, species physicality, agency (no deciding for the player), concreteness, and length. It rewrites only if the draft fails.
- This only runs when the Wave 1 "Deep GM" toggle is on. The pacing isn't time-pressured, so the extra latency is acceptable.
- **Effort:** `S–M` · **Impact:** ★★

---

## Pillar 24: Bestiary Knowledge & Beast Bonds

### 24.1 Knowledge-Based Bestiary
- Each creature type has knowledge tiers unlocked by encounters, Research, or class lenses: `Seen → Studied → Mastered`.
- Higher tiers reveal weaknesses, part-break targets, and harvest yields in the Codex, and give a small attack or save bonus. Knowledge becomes the reward instead of XP inflation.
- **Effort:** `S–M` · **Impact:** ★★

### 24.2 Familiars & Beast Companions
- Non-humanoid beasts (a fox kit, a crystal moth, a scrap-drone) can be befriended through Animal Handling, food, or Fey bargain. They act as **familiars** with one utility verb each (scout, fetch, light, alarm), not full companions.
- A familiar can be **bonded**: shared senses, plus a Stage-1 cosmetic trait leaking across from it (a gentle self-chosen transformation path).
- **Effort:** `M` · **Impact:** ★★

---

## Pillar 25: Engine, Performance & Dev Tooling

These don't show up in gameplay, but they make every other pillar safer to build.

| Item | What | Why | Effort |
| :--- | :--- | :--- | :--- |
| **Deterministic Replay Harness** | `scripts/replay.mjs`: seed + action log → final state hash | Catch regressions in reducer/director without the LLM (mock narration) | `M` |
| **Balance Simulator** | Monte-Carlo combat sims across level, CR, and adaptation factor | Tune `director.js` HP formulas and Gambit power with numbers | `S–M` |
| **Engine in a Web Worker** | Move director, faction turns, and rumor hops off the main thread | Prevents UI hitching during time-skips (Pillar 19 batches) | `M` |
| **Reducer Slicing** | Split the 75 KB `reducer.js` into domain slices (`combat`, `world`, `social`, `inventory`, `holdings`) | Every Wave 2 pillar adds state, and this avoids a 150 KB god-reducer | `M` |
| **Save Schema Versioning + Migrations** | `saveVersion` + ordered migration fns in `storage.js` | Wave 2 adds many fields, so old saves must keep loading | `S` |
| **Token Budget Inspector** | Dev panel in `ContextViewer.jsx` showing per-tier token counts and KV-cache hit estimate | Keeps prompt growth honest as systems inject context | `S` |
| **VRAM Choreography** | `model-control.js` decides LLM-resident vs image-gen-resident and batches CG requests into rest beats | 16 GB budget: avoid thrash between Qwen and Nova Furry XL | `S–M` |
| **Content Lint** | Script validating `content/*.js` (unique ids, no orphaned tags, stage chains complete) | 120 places, 240 items, 300 curses and 500 stories make silent duplicates likely | `S` |

---

## Cross-Pillar Synergy Map

```mermaid
flowchart LR
  N["Nemesis (13)"] --> E["Scheduled Echoes (W1)"]
  N --> F["Faction Ladder (factions.js)"]
  M["Mysteries (14)"] --> C["Clue Pinboard (W1)"]
  M --> N
  L["Law & Wanted (15)"] --> W["witnessIds (W1)"]
  A["Alchemy (11)"] --> T["Transformation Reversal (W1)"]
  S["Species Verbs (17)"] --> D["Delves (12)"]
  S --> J["Journeys (16)"]
  H["Holdings (9)"] --> A
  H --> TR["Trophy Wall"]
  D --> TR
  CP["Companion Arcs (10)"] --> EP["Epilogue Slides (21)"]
  N --> EP
  H --> EP
  DT["Downtime (19)"] --> A
  DT --> M
  DT --> R["Rumor Hops (W1)"]
```

---

## Priority Matrix

| Tier | Items | Rationale |
| :--- | :--- | :--- |
| **Quick wins (S, high impact)** | NPC Voice Cards (23.1), Approval Tags (10.2), Species Verbs (17), Card → Companion import (10.6), "Previously On…" (22.3), Name Registry (23.3), Save migrations (25) | Each takes under a day and makes the game feel better right away |
| **Signature systems (M–L, ★★★)** | Nemesis (13), Companion Arcs + shared curses (10.1/10.4), Alchemy discovery (11.2), Delves (12), Holdings (9.1), Mysteries (14), Epilogues (21.3) | These make Arcane Text more than "an LLM with dice" |
| **Depth layer (M, ★★)** | Law (15), Journeys (16), Living Economy (18), Downtime (19), Timeline Tree (22.1), Bestiary/Familiars (24) | Give the sandbox texture once the signature systems are in |
| **Foundation first** | Reducer slicing, Replay harness, Content lint (25) | Do these **before** the signature systems so state growth stays sane |

---

## Suggested Wave 2 Phasing (after Wave 1 Phase 3)

| Phase | Goal | Ships |
| :--- | :--- | :--- |
| **W2-A: Foundation** | Make state growth safe | Reducer slices, save migrations, replay harness, content lint, token inspector |
| **W2-B: People** | Characters you care about | Voice Cards, Approval Tags, Companion Arcs, Banter Deck, shared curses, card import, grief/memorials |
| **W2-C: Enemies & Secrets** | Emergent antagonists | Nemesis + mercy paths, Mystery generator, investigation contracts, Law & Wanted |
| **W2-D: Places** | Depth under the Atlas | Delves (room graph, light, extraction, persistence), Species Verbs, Journeys & mounts |
| **W2-E: Ownership & Economy** | Reasons to earn | Holdings + hirelings + Trophy Wall, Alchemy discovery, Living Economy, Downtime & time-skips |
| **W2-F: Endgame & Tools** | Closure and replay | Act tracker, Faction War, Realm Decisions, Epilogue Slides, Timeline Tree, Journal, Search, Entity Links, Critic Mode |

---

## Guardrails (apply to all Wave 2 work)

1. **The engine decides and the LLM narrates.** Every new system resolves outcomes in JS and hands Qwen a short brief. No new system should rely on the LLM remembering state.
2. **Volatile state goes in the suffix.** New per-turn data (wanted level, light clock, nemesis presence) goes in Tier-4 only, never the frozen prefix, to keep the KV cache intact.
3. **No new chrome without removing some.** New features live inside existing surfaces (`UnifiedDrawer`, `Codex`, `RestModal`, the Local/Fight board) to stay consistent with the Wave 1 declutter.
4. **Seeded, reproducible content.** Alchemy, mysteries, delves, and nemesis adaptations are all pure functions of the campaign seed plus state, which keeps them replay-testable.
5. **Consent stays player-driven.** Pillar 10/24 intimacy or transformation content follows the Wave 1 tone dials, and companions and familiars never initiate explicit content beyond the chosen dial.
6. **Save compatibility.** Every new slice ships with a migration default so a mid-campaign save picks up Wave 2 features cleanly.
