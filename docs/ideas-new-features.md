# Arcane Text — New Features Catalog & Implementation Status

> **30 December 2026** · The status tables below identify 26 implemented ideas and 10 backlog ideas out of 52. The remaining 16 lack an explicit status in those tables. An implemented component may cover only part of the original proposal.
> Companion to [ideas.md](./ideas.md).

---

## Feature status by section

| Area | Implemented scope | Backlog | Status unconfirmed |
| --- | --- | --- | --- |
| A. New ways to play | A3, A6, A7 | A1, A2, A4, A5 | — |
| B. Living-world systems | B1, B2, B3, B5, B7 | — | B4, B6 |
| C. Character & relationship depth | C1, C3, C5 | — | C2, C4, C6 |
| D. Combat & challenge (new formats) | D1, D2, D3 | — | D4, D5, D6, D7 |
| E. Exploration & discovery | E4, E5 | E1 | E2, E3 |
| F. Presentation & immersion | F2, F3 | F1, F4, F7 | F5, F6 |
| G. Meta, progression & community | G2, G3, G6 | — | G1, G4, G5 |
| H. Wild ideas (high risk, high novelty) | H2, H3, H5, H6, H7 | H1, H4 | — |

Use the IDs to find the original concept below. Before scheduling an unconfirmed item, check for existing code and a playable entry point. The final tables list known functions, commands and components.

## A. New ways to play

### A1. Duet mode (two humans, one story)
Two players share one campaign over a local link or WebRTC, each with their own hero. Turns alternate, or run simultaneously with a "both locked in" reveal. The narrator weaves both actions into one beat.
- **Fun:** Co-op tabletop without a human GM.
- **Builds on:** `floor-control.js` (who has the floor), witness network (each hero knows different things), CAS saves (host is authoritative).

### A2. Hot-seat secret agendas
Duet mode plus a hidden personal goal for each player that the other can't see (betrayal is optional). The epistemic visibility gate already guarantees per-actor secrets.
- **Fun:** Social deduction inside an RPG.

### A3. Async "play-by-post" campaigns
A player takes a turn, exports a tiny signed turn file, and a friend imports it, takes theirs, and sends it back. It works like old email chess, but for an RPG.
- **Builds on:** deterministic replay (`stableStateHash` verifies nobody tampered), `.arcane.zip`.

### A4. Spectator / stream mode
A read-only view with large text, a live dice tray, and an audience poll overlay. Viewers vote on one of the action chips and the result is fed in as the player's suggestion.
- **Fun:** Twitch-friendly solo RPG.

### A5. "Director's chair" mode
Inverse play: the AI controls the hero and the human controls the world (spawn complications, play NPCs, set clocks). It's an extension of GM mode, but the AI hero has its own goals and pushes back.

### A6. One-shot generator
"Give me a 45-minute adventure." The engine builds a 5-room dungeon (entrance, puzzle, setback, climax, twist) with a fixed clock, a pre-generated hero, and an end screen with a score.
- **Fun:** Low commitment, good for trying the game.
- **Builds on:** `generateDungeonGrid`, storylets, `intensity-director` pacing.

### A7. Daily seed challenge
Everyone gets the same seed each day, the same starting scene, and the same constraints. Afterwards players compare outcomes (gold, survivors, endings found) on a shared, opt-in board.
- **Builds on:** seeded PRNG + replay hash as proof.

---

## B. Living-world systems

### B1. Generational legacy
When the hero dies or retires, play their apprentice, child, or rival 10–30 in-world years later. The world advances through `simulateWorldLegends` ticks: factions rise or fall, old NPCs age or die, and the previous hero becomes a legend (statue, song, grudge).
- **Fun:** Death becomes a new chapter instead of game over.
- **Builds on:** `legacyWorld`, legends, Nemesis (old enemies hunt the bloodline).

### B2. Rumor mill with mutation
Rumors spread through the witness network and **change at every hop** (numbers inflate, names swap, villains change). The player can trace a rumor back to its source, and that trail becomes an investigation.
- **Builds on:** `queryTransitiveWitnesses`, Datalog `told` edges.

### B3. NPC daily schedules
Named NPCs have deterministic routines (dock at dawn, tavern at dusk, temple on holy days). Finding someone means knowing their schedule, and breaking into a house is easier when the owner is out.
- **Builds on:** calendar, `timeOfDay`, GOAP for deviations.

### B4. Weather & seasons that matter mechanically
Winter freezes rivers into new routes, storms close ports, harvest season drops food prices, and festivals spawn unique storylets once a year.
- **Builds on:** ecology Markov weather, Bannerlord economy, storylet predicates.

### B5. Settlements that grow or die
Towns have population, prosperity, and safety. Player actions (clearing bandits, funding a well, burning a granary) shift them, and visible changes (new shops, abandoned houses) show up on the Atlas and in art prompts.

### B6. Dynamic bounty board economy
Contracts are posted by real faction needs (from the faction asset sim). Ignore a contract and someone else (the rival party) takes it, and the world reflects the result.

### B7. Black market & smuggling layer
A second, hidden economy: contraband prices, heat with the guard, fences who remember you. Helios-9 gets data-smuggling; Aurelia gets relic trafficking.

---

## C. Character & relationship depth

### C1. Bonds with mechanical weight
A bond with an NPC or companion (rival, mentor, lover, debt) grants one specific benefit and one specific obligation. Breaking a bond leaves a permanent scar trait.
- **Builds on:** Wildermyth hooks, npc-personality `conflictActive`.

### C2. Companion personal quests
Every companion has a 3-act personal arc triggered by loyalty thresholds. Completing it unlocks a signature ability, and ignoring it can make them leave or betray.

### C3. Memory journal (diegetic)
The hero keeps an in-world journal written *in their voice* by the narrator. It is unreliable when the hero is cursed or transformed: entries contradict reality and the player has to notice.
- **Fun:** Unreliable-narrator mechanics.
- **Builds on:** bi-temporal facts (truth vs. belief), witness belief queries.

### C4. Reputation masks / identities
Adopt aliases with separate reputations. Being recognized costs the cover, and transformations naturally create new identities.
- **Builds on:** `witness-identity.js`, `heroPosture`, identity gaps.

### C5. Phobias, vices, and habits
Small personality mechanics that emerge from play: survive drowning and gain a water phobia (disadvantage near deep water) until it's overcome through a vow.

### C6. Dreams & visions as a channel
Long rests can trigger dreams that leak hidden truths in symbolic form (the epistemic gate allows *obfuscated* leaks). The player interprets them on the mystery board.

---

## D. Combat & challenge (new formats)

### D1. Siege / mass battle mode
Abstract army-vs-army resolution (units as Mook squads with morale), where the hero's personal actions in key zones swing the battle.
- **Builds on:** zones, Mook overflow, faction assets, morale checks.

### D2. Chase scenes
A distinct mini-system with a lead/gap track, obstacles drawn from the environment, and complications ("a cart blocks the alley"). Clean Flee becomes a real scene instead of a single button.

### D3. Heists
A planning phase (scout, gather gear, recruit) followed by an execution phase with Blades-style flashbacks. The engine tracks alarm level and exits.
- **Builds on:** `flashbacks.js`, affordance graph (locks, keys, guards).

### D4. Duels of honor with seconds and rules
Formal duels with negotiated terms (to first blood, to yield, to death). Breaking terms costs reputation everywhere.

### D5. Boss phases & arenas
Bosses change telegraphed intents per phase, and the arena itself changes (flooding, collapsing, darkening).
- **Builds on:** intents, posture, zone chemistry.

### D6. Monster ecology & hunting
Track, research, and prepare for creatures (Witcher-style): learning a weakness through `resolveRecallKnowledge` or a bestiary entry grants real bonuses. Hunted creatures drop crafting materials tied to their biology.

### D7. Arena / gladiator ladder
An optional side activity with escalating fights, crowd favor (a spark-like currency), sponsors, and named champions who appear as Nemesis candidates.

---

## E. Exploration & discovery

### E1. Hex-crawl overland mode
An optional hex map in which each hex has a terrain type, encounter table, and a secret to discover. Travel costs supplies, and getting lost is possible.
- **Builds on:** world graph, delve torch clock, Atlas.

### E2. Cartography as gameplay
The player's map is only what they've charted, *in their own drawing quality*. Buying a map from an NPC may include deliberate errors. The Atlas renders "known vs. believed".

### E3. Ruins with layered history
Dungeons generated from legends: a fortress built by Sultan 2, later looted in Year 840, now a cult hideout. Each layer leaves artifacts and inscriptions the player can read to reconstruct history.

### E4. Languages & translation
Inscriptions and NPCs speak languages the hero may not know. The text is shown garbled and becomes partially readable as you learn or hire a translator (who may lie).

### E5. Puzzle rooms with real logic
Deterministic puzzles (levers, mirrors, riddles, weights) solved through the affordance graph, never by the LLM. The narrator only describes; the engine judges.

---

## F. Presentation & immersion

### F1. Illustrated comic-page recap
At the end of a session, auto-generate a 4–6 panel comic page from key beats with speech bubbles, using consistent character identity.
- **Builds on:** ComfyUI, `consistency.js`, recap.

### F2. Dynamic soundtrack themes per character
Each major NPC gets a short leitmotif (procedural Web Audio) that plays softly when they appear and becomes a minor key once they betray you.

### F3. Voice-only mode
Full hands-free play: Moonshine STT → narrator → TTS, with spatial audio for NPC positions. The screen can be off. Good for accessibility and walks.

### F4. Animated portraits
Subtle idle animation (breathing, blinking, ember flicker) through layered sprites or a short AnimateDiff loop for key NPCs.

### F5. Diegetic UI themes per realm
Aurelia uses parchment, wax seals, and ink-bleed transitions. Helios-9 uses CRT scanlines, terminal fonts, and glitch transitions on damage.

### F6. Printable artifacts
Handouts the player can print: wanted posters, letters, maps, and the character sheet as a proper PDF, generated from state.

### F7. AR dice / physical dice input
Roll real dice, type or speak the result, and the engine accepts it (with an honesty toggle). For tabletop purists.

---

## G. Meta, progression & community

### G1. Codex of discoveries (cross-campaign)
Unlocked lore, creatures, and endings persist across campaigns as a collection with completion percentage, without spoiling secrets of unplayed paths.

### G2. Endings & epilogues
Campaigns can actually *end*. When major arcs resolve, the game produces an epilogue slideshow ("What became of…") for every major NPC and faction, based on state.

### G3. Achievements that reward roleplay
"Talked your way past 10 fights", "Never killed a sentient being", "Kept every vow". The rewards are cosmetic or new starting options.

### G4. Character gallery & sharing
Export a hero as a CCv3 card with portrait, history summary, and scars, and import a friend's hero as an NPC or rival in your world.

### G5. Community storylet packs
A curated index of cartridges (just a JSON list of URLs, no server) with validation badges from the sandbox audit.

### G6. Campaign statistics
"Your Chronicle in numbers": turns, words written, dice rolled, NPCs met, gold earned and lost, most-visited place, deadliest enemy. Shareable as an image.

---

## H. Wild ideas (high risk, high novelty)

- **H1. The world remembers other campaigns.** An optional "multiverse" in which a hero who died in campaign A appears as a ghost or legend in campaign B on the same machine.
- **H2. Time loops.** A campaign type where each in-world day resets, but the hero keeps knowledge (bi-temporal memory makes this clean). Solve the loop by learning everything.
- **H3. The narrator as a character.** An optional meta-layer in which the narrator has a personality and an agenda and can be argued with in OOC. Some outcomes depend on convincing it.
- **H4. Body-swap / possession scenes.** The player temporarily controls an NPC with that NPC's knowledge only (witness-scoped), then returns to the hero with what they learned.
- **H5. Inverted dungeon.** The player is the dungeon's boss, placing traps and minions while AI adventurers invade (`simAdventurers` + `tactical-ai`).
- **H6. Procedural religions.** Gods generated from legends, with tenets, rivalries, and miracles. Faith becomes a resource, and heresy is a faction mechanic.
- **H7. Letters to the future.** The player writes a sealed letter in-game that opens N days later and can unlock content based on whether the predictions came true.

---

## Top 10 picks — Implementation Status

| # | Idea | Status | Live Implementation |
| --- | --- | --- | --- |
| 1 | **B1 Generational legacy** | **[IMPLEMENTED]** | `advanceGenerationLegacy` (`campaign-modes.js`), `AdventureHubModal.jsx`, `/legacy` |
| 2 | **D3 Heists** | **[IMPLEMENTED]** | `createHeistPlan` / `stepHeistExecution` (`encounters-special.js`), `AdventureHubModal.jsx`, `/heist` |
| 3 | **A6 One-shot generator** | **[IMPLEMENTED]** | `generateOneShotCampaign` (`campaign-modes.js`), `SessionZeroModal.jsx`, `/oneshot` |
| 4 | **G2 Endings & epilogues** | **[IMPLEMENTED]** | `buildCampaignEpilogue` & `computeCampaignStats` (`campaign-modes.js`), `AdventureHubModal.jsx`, `/epilogue` |
| 5 | **B2 Mutating rumor mill** | **[IMPLEMENTED]** | `propagateMutatingRumor` (`living-systems.js` + `datalog-store.js`), `/rumors` |
| 6 | **C3 Unreliable journal** | **[IMPLEMENTED]** | `composeJournalEntry` (`living-systems.js`), `UnifiedDrawer.jsx` Hero Journal tab |
| 7 | **D2 Chase scenes** | **[IMPLEMENTED]** | `createChaseEncounter` / `stepChaseTurn` (`encounters-special.js`), `CombatStrip.jsx`, `/chase` |
| 8 | **F1 Comic-page recap** | **[BACKLOG]** | Future multi-panel ComfyUI comic-strip exporter |
| 9 | **A7 Daily seed challenge** | **[IMPLEMENTED]** | `buildDailySeedConfig` (`campaign-modes.js`), `SessionZeroModal.jsx`, `/daily` |
| 10 | **H2 Time-loop campaign** | **[IMPLEMENTED]** | `triggerTimeLoopReset` (`campaign-modes.js` + `dawn.js`), `AdventureHubModal.jsx`, `/timeloop` |

### Additional Implemented Systems from Sections A–H
- **[IMPLEMENTED]:** `A3` Play-by-Post signed packets (`/pbp`), `B3` NPC Daily Schedules (`/schedule`), `B5` Settlements & `B7` Black Market (`living-systems.js`), `C1` Bonds & `C5` Phobias (`features.js`), `D1` Siege/Mass Battle (`/siege`), `E4` Language Garbling & `E5` Deterministic Logic Puzzles (`/puzzle`), `F2` Character Leitmotifs (`ambient.js`), `F3` Hands-Free Voice Mode (`/voice`), `G3` Roleplay Badges & `G6` Campaign Stats (`campaign-modes.js`), `H3` Narrator Persona, `H5` Inverted Dungeon, `H6` Procedural Religions, `H7` Letters to the Future (`/future`).
- **[BACKLOG]:** `A1/A2` WebRTC Duet Co-op, `A4` Twitch Spectator Polls, `A5` Director's Chair, `E1` Hex-Crawl Overland, `F4` AnimateDiff Animated Portraits, `F7` Physical/AR Dice Input, `H1` Cross-Campaign Multiverse Ghosts, `H4` Body-Swap Possession.
