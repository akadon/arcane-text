# Arcane Text — Creative Expansion & Feature Thought Plan

**Repo:** `C:\Users\aka\github\akadon\arcane-text`  
**Purpose:** Brainstorm & structured design plans for **what can be added** to elevate Arcane Text into a flagship, uncensored 18+ local furry D&D open-world campaign engine (running on **Qwen4-35B-A3B-Heretic** via Basalt-Ada + **Nova Furry XL** via ComfyUI on a 16 GB RTX 4080 SUPER).  
**Companion Docs:**
- `docs/gemini-research-and-improvements.md` — Repo status overview, SRD 5.2.1 API/IP audit, and Pass-3 reality check
- `docs/deep-technical-architecture.md` — Line-level root causes, KV-cache multi-turn specs, combat math, and ComfyUI pipelines

**Design North Star:**
1. **Engine owns truth; Qwen4 owns drama.** Every rule, wound, transformation stage, clue, rumor, and species reaction is tracked deterministically in JS so long 200-turn campaigns never drift.
2. **Quality over rush.** Because turns aren't time-pressured, favor rich local Qwen4 reasoning and cohesive Nova Furry XL art over twitchy streaming or shallow spam.
3. **Quiet, book-like UI.** Hide spreadsheet clutter; let deep systems express themselves through prose, choices, portraits, and a clean zoomable Atlas.

---

## Pillar 1 — Modular Anatomy, Living Transformations & Corruption Psychology

Right now transformations sit on a single string (`character.form`) and can be washed away cheaply. Making body change, reluctance, and corruption a deep mechanical + narrative core turns Arcane Text's signature hook into something no standard RPG offers.

### 1.1 Layered Anatomy State & Chimera Combinations
Replace the single flat `form` string as the only source of truth with an underlying **Anatomy Ledger** (still rendered cleanly as a single human-readable form label in the UI):
- **Tracks:** `ears`, `tail`, `coat` (fur/scales/feathers/skin + pattern), `muzzle`, `hands` (`human | clawed | paws`), `stature`, `voice` (`speech | raspy | nonverbal`), `marks` (glamour/runes/nanites), `scars` (battle/ritual marks), and `attireState` (`armored | traveling | disguised | tattered | undressed`).
- **Why it adds huge gameplay:**
  - **Hybrid / Chimera builds:** A Wolfkin who touches a Moonthorn glamour pool and equips a draconic ring can carry *silver wolf fur + living thorn antlers + ember-scaled claws* instead of erasing their original species.
  - **Real physical gameplay constraints:** Stage-3 feral forms (`red fox`, `silver wolf`, `dire lynx`) genuinely shift `hands -> paws` (dropping heavy shields/two-handers unless wearing beast-adapted harnesses) and `voice -> nonverbal` (forcing gestures, growls, scratching symbols in dirt, telepathy, or letting a companion translate for you).
  - **Deterministic Nova Furry XL tag compiler:** `compileAnatomyBooruTags(character)` translates the live Anatomy Ledger + `attireState` + `scars` directly into exact Danbooru/e621 tags so portraits and scene CGs never lose track of your ears, markings, tail, or battle scars 80 turns later.

### 1.2 Reluctance, Instinct Urges & Intrusive Corruption Choices
Build a two-sided psychological tug-of-war: **Resolve** vs. **Corruption (`0–10`)**, tied to species-specific **Instinct Urges** (*Vulpine Trickster*, *Lupine Pack-Dominance*, *Feline Territorial Prowl*, *Draconic Hoard-Pride*, *Fey Oath-Hunger*, *Nanite Overclock*):
- **Defended Stage Progression:** Every forced external transformation triggers a pre-stage defense opportunity (Athletics break-free, CON/WIS save, Arcana counter-weave, Fate Spark brace, or striking the caster). Only self-inflicted gambles—like slipping on an unidentified cursed wilderness amulet—skip the defense roll.
- **Intrusive 3rd Choice:** As Corruption climbs, one of the 3 `ActionChoices` cards mutates with a distinct dark/feral tint—offering an alluring, effortless, or predatory shortcut that succeeds easily *at the cost of `+1 Corruption` or locking a physical trait permanently*, while the other choices keep hard-won resistance open.
- **Threshold Reflection Beats (Corruption 3, 6, 9):** Crossing a threshold triggers a short, atmospheric mirror/dream vignette during rest or dawn (noticing slit pupils staying in daylight, fangs nicking your lip, instincts answering before thought).
- **Permanent Scars & Costly Reversal:** Strip out cheap 50 gp instant resets. Reversing a deep form requires a rare **Consecration / Purge Ritual** (high gold + Arcane/Hex Shards + consecrated shrine or Fey counter-bargain + survival roll) and leaves either a **permanent cosmetic scar**, residual corruption, or **Church scrutiny**.

### 1.3 Disguises, Tailored Beast-Gear & Attire Continuity
- **Passing in hostile towns:** Growing ears, tails, horns, or wings creates real logistical tension—hooded cloaks, alchemical scent-masking balms, tailored slit-back tunics, and illusion glamours become practical gear rather than flavor text.
- **Armor & morph interaction:** Rapidly shifting into a horned Drakkin, winged Wyvern, or broad Lupine hybrid can strain or burst fitted human armor unless reforged by a beastfolk tailor (in Fanghearth / Aurelia's Guild District) or fitted with Helios-9 adaptive nano-weave!

---

## Pillar 2 — A Politically Divided World: Species Prejudice, The Church & Cultural Borders

Turn the Atlas from neutral fantasy dots into a world with sharp cultural friction, power structures, and real reasons to care *who* you are and *where* you walk.

### 2.1 New 5th Major Faction — The Order of the Unblemished Sun (The Church)
- **Ideology:** Doctrinal purity; views arcane beast-morphing, Rift mutations, and Fey bargains as spiritual contagion.
- **Mechanical teeth:**
  - Tracks **`churchNotoriety` (`0–10`)** separately from general faction standing.
  - Controls consecrated cathedrals, toll-inquisition checkpoints, and witch-hunter patrols.
  - At low notoriety: cold suspicion, higher titration fees, sermons warning against the wilds.
  - At high notoriety (`5+`): inquisitors demand inspections at gates, inns refuse beds without forged papers, and silver-chained hunters track visible Corruption.
- **Splinter Faction — The Lantern Mercy:** Quiet underground clerics operating near Drowned Bellmire and Aurelia's lower wards who offer secret sanctuary and palliative salves to transformed or hunted travelers in exchange for dangerous courier runs.

### 2.2 Cultural Attitude Matrix Across Cities & New Frontier Hubs
Expand the world graph with distinct regional politics (still starting calmly in **Aurelia Crossing**):

| Region / Settlement | Dominant Culture | Species & Tech Attitude | Gameplay Consequence |
| :--- | :--- | :--- | :--- |
| **Aurelia Crossing** *(Hub)* | Adventurer's Vanguard | Cosmopolitan (`Guild Plate > bloodline`), quiet Church chaplains in Upper Ward | Safe baseline hub; Silver+ rank opens diplomatic perks |
| **Highcrown Bastion** *(New — North)* | Pure-Human Citadel & Church | Strict human supremacy; curfews, `1.4×` beastfolk surcharges, collared/indentured beastfolk labor | Requires disguise, forged Syndicate papers, or stealth; unlocks liberation, smuggling & intrigue quests |
| **Silverleaf Spire** *(New — NW)* | Elven Arcane Enclave | Elven isolationist; distrusts humans, beastfolk, and Helios chrome alike | High arcane appraisal & spellcraft access only via favor, bloodline, or Fey leverage |
| **Fanghearth Warren** *(New — West Wilds)* | Wildheart Beastfolk Sanctuary | Deep beastfolk solidarity (`0.85×` prices, free dens, pack crafting); wary of humans/Church | Safe haven for transformed/beastfolk heroes; secret forest shortcuts bypassing Highcrown roads |
| **Vespera Port** *(Coast)* | Crimson Veil Syndicate | Coin-first free port; illicit collars, forged papers, black-market morph brews | Best source of forged transit IDs, scent-balms, and high-risk curio auctions |
| **Moonthorn Glade** *(Fey Border)* | Thorn-Court Fey | Polite, predatory; barters intangible vows/memories/names instead of gold | Source of ancient glamours, Fey pacts, and high-stakes riddles |
| **Helios-9 Arcology** *(East Sci-Fi)* | Helios Directorate | Post-biological; indifferent to medieval prejudice, strict on **Bio-ID & Rift Registration** | Unregistered organic mutations trigger scanner alerts unless carrying a spoofed Bio-ID chip or Chrome clearance |

### 2.3 Real Navigation Tools for Hostile Borders
- **Forged Transit Papers & Guild Charters** (bought from Syndicate brokers or earned via Guild Rank).
- **Underground Safe-Houses & Beastfolk Trails** (unlocked via Fanghearth solidarity or Pact favors).
- **Rift Bleed Continuum (`Moonthorn Glade` ↔ `Helios-9 Arcology`):** Crossing between pure Fey magic and hard sci-fi Arcology tech creates measurable **Rift Interference** when high-arcane mages cast in Helios-9 or chrome-augmented cyborgs invoke tech in Moonthorn Glade—trading glitch hazards for prized hybrid **Magitek-Fey Artifacts**.

---

## Pillar 3 — Adult Social Depth, Multi-Axis Bonds & Non-Lethal Encounters (18+ Consenting)

Designed specifically for a mature, uncensored local campaign (strictly consenting adults) without turning companions into shallow approval dispensers.

### 3.1 Four-Axis Relationship Vector
Track every recurring NPC and companion across four separate axes instead of one flat score:
- **`trust` (`-10..+10`):** Will they watch your back when you sleep?
- **`respect` (`-10..+10`):** Do they treat you as an equal, rival, or subordinate?
- **`desire` (`0..10`):** Romantic, physical, or charged sensual pull.
- **`leverage`:** `none | weak_hook | strong_hook | sworn_oath | pack_bond`.
- **Emergent archetypes automatically fall out of combinations:**
  - *High Respect + High Desire + Low Trust* -> fiery, sharp-tongued rival tension (e.g. a Syndicate felinid fixer who flirts over a blade).
  - *High Trust + High Desire* -> slow-burn devoted partner with protective camp scenes and combo combat gambits.
  - *Strong Hook + Negative Trust* -> tense blackmail or reluctant debt-bound ally who looks for an opening to turn the tables.

### 3.2 Interactive Camp, Inn & Bathhouse Downtime Beats
Turn Long Rests at **Hearthstone Inn**, **Vespera Steam-Baths**, **Fanghearth Dens**, or wilderness camps into optional **1-beat interactive downtime cards** before advancing to morning:
- *Tend Wounds & Scars* (heals minor Strain + builds `trust`)
- *Inspect Changing Markings* (acknowledges new ears/tail/scales/corruption with a companion)
- *Share a Bottle / Trade Rumors* (concrete local leads if you pay or trade secrets—never vague hooks)
- *Spar / Practice Gambits* (raises `respect` and unlocks combo tactics)
- *Private Night / Intimacy* (player-initiated consensual 18+ scene matching your chosen intimacy dial; never forced by the AI)

### 3.3 Non-Lethal Encounters & Power-Play Stakes
Expand encounter types beyond "drain enemy HP to 0":
- **High-Stakes Wagers & Fey Riddles** (stake a secret, a favor, a day of service, or an unidentified charm).
- **Capture, Ransom & Escape Scenes** (losing to Crimson Veil slavers, Chain-Cantors, or Highcrown guards doesn't just show Game Over—it can pivot into a tense breakout, smuggling deal, or clever turning of the guard's own contract).
- **Sensual Distraction, Bluff & Interrogation** (use Charisma, Insight, or species charm to extract concrete information, lift a gate key, or defuse an ambush).

### 3.4 Private Campaign Tone & Content Dials
Clean local toggles (never preachy, stored per campaign, injected into Tier 1/2):
- **Intimacy Mode:** `Fade-to-Black | Sensual | Explicit Consensual`
- **Transformation Focus:** `Subtle | Anthro & Hybrid | Deep Feral & Corruptive`
- **World Grittiness (Prejudice / Church / Danger):** `Adventure | Gritty Realism | Dark Frontier`
- **Combat Lethality:** `Forgiving | True 5e Stakes | Brutal Scars`

---

## Pillar 4 — Core Gameplay Depth Without Spreadsheet Bloat

Make D&D mechanics feel sharp, risky, and tactile while keeping the screen clean.

### 4.1 The Unidentified Curio Gamble & Appraisal Loop
- **City shops = 100% safe, certified stock.** Merchants in Aurelia Crossing, Helios-9, and licensed Guild stalls analyze their wares before selling.
- **Wilderness / Crypt / Black-Market drops = Unidentified Curios.** Described only by sensory appearance (*"a warm amber collar humming softly"*, *"a silver-filigree ring smelling of pine and ozone"*).
- **Meaningful choice:** Pay `25 gp` to an apothecary/mage in town or cast `/cast Identify` to learn safe vs. cursed truth—OR equip it mid-dungeon in a pinch and risk either a huge relic boost or an immediate undefended curse/transformation!

### 4.2 Class-Driven Discovery & World Verbs
Give every starting class one distinct **passive observation lens** (surfacing 1 subtle scene clue per beat) PLUS unique world verbs:
- **Mage:** Auto-senses wards/ley-lines/enchanted traps; field-identifies relics; optional **Improvised `/weave` spellcraft** (verb + noun casting with a `-4` spontaneity tax so prepared spells stay king in combat).
- **Warrior:** Reads ambush silhouettes & enemy weapon stances; shatters barred doors/chains; earns respect bonuses with Vanguard & mercenaries.
- **Rogue:** Spots hidden exits, smuggler cant, trapped locks, and pocketed keys; unlocks Vespera black-market shortcuts.
- **Cleric:** Senses `corruption`, undead, and hex auras on disguised NPCs; navigates Church checkpoints or performs field consecration rites.
- **Ranger:** Reads tracks, species scents, and shifting weather; can establish **hidden wilderness bivouacs** (earning rare Safe-Haven camp spots out in the wilds).
- **Warlock:** Hears Rift/Fey whispers; negotiates intangible-currency pacts with Moonthorn entities or rogue Helios-9 AIs.

### 4.3 Real Combat Stakes, Part-Breaking & Battle Scars
- **Two-way combat:** Engine rolls enemy `BESTIARY` attacks against your AC using telegraphed intents (`Strike`, `Hex/Transform`, `Flank`, `Guard`), deducting real HP via `DAMAGE_CHARACTER` and triggering `DeathSaves` at `0 HP`.
- **Combat-only XP:** Fighting and defeating foes awards XP; talking, walking, and long narration paragraphs never inflate levels.
- **Tactical Monster Part-Breaking (Opt-In / Bosses):** Elite monsters expose 1–2 targetable parts (*Moonfang Jaw*, *Briar Thorn-Crown*, *Synth Arc-Capacitor*). Breaking a part weakens the boss's signature move AND yields a guaranteed crafting component that imprints a matching deterministic affix onto gear!
- **Lasting Battle Scars:** Surviving a critical hit or dropping near `0 HP` can log a permanent scar on your Anatomy Ledger—remembered by NPCs and subtly reflected on future portraits.

### 4.4 Lunar Cycle, Weather Physics & Seasonal World Calendar
Wire `state.calendar` (`day 1..30`, `month 1..12`) into active gameplay:
- **Real Days:** Prompt tracks `Day N`, night→morning wraps cleanly, `RestModal` marks new day pages, and chat understands `sleep` / `camp until morning`.
- **Lunar Phases:** Full Moon (Days 14–16) intensifies Lupine/Wildheart corruption checks, opens secret Moonthorn Moon-Gates, and increases Church patrols.
- **Weather Effects:** Rain/Fog dampens scent-tracking (aiding disguised beastfolk!) and softens fire magic; Frost is shrugged off naturally by thick-furred species (`Wolfkin`, `Kitsune`, `Stagkin`) while hitting exposed forms harder; Rift Storms boost arcane power near Helios-9 while raising glitch risk.
- **Recurring World Days:** Day 15 *Wildheart Howl*, Day 22 *Aurelia Guild Fair & Caravan Auction*, Day 30 *Helios-9 Rift Alignment*.

### 4.5 Anti-Compound Action Economy & Concrete Clue Pinboard
- **Compound commands:** Splitting stacked multi-clause turns (`"I strike the guard, loot his key, pick the lock, and sprint down the alley"`) so extra actions either require a second check / `+1 Dread` or resolve cleanly one decisive beat at a time.
- **Strict NPC Info Gating + Clue Pinboard:** NPCs never drop vague *"I heard the third temple has something"* hooks. Information must be earned via interrogation, coin, trade, persuasion, or trickery—and concrete findings (*"Tide Gate Manifest #44"*, *"Inquisitor Vane's Seal"*, *"Fox-Shrine Lantern Key"*) pin onto a clean **Clue Board** in Chronicle where combining 2–3 concrete facts reveals hidden Atlas locations or faction plots!

---

## Pillar 5 — Living Simulation & Long-Campaign Emergence (Zero Extra VRAM)

1. **Scheduled Consequence Echoes (`scheduledEchoes[]`):**
   - Major player choices (sparing an enemy, cheating a Syndicate broker, humiliating a Church priest, breaking a Fey vow) queue a dormant deterministic callback triggered `3–15` turns or `2–7` days later when you enter a matching region or inn.
   - Costs **0 prompt tokens** while dormant; fires a razor-sharp 2-sentence Director brief on the exact beat it triggers.
2. **Bi-Temporal Memory Edges (`valid_from` / `valid_to` + `witnessIds[]`):**
   - Upgrade `chronicle-memory.js` and `rag-index.js` so superseded facts are *closed* rather than overwritten or duplicated (preventing dead NPCs from reappearing alive or conquered towns from acting peaceful), while `witnessIds[]` ensures NPCs only know events they actually saw or heard about.
3. **Graph-Hop Rumor Propagation & Spin:**
   - World events ripple across Atlas edges over days (`~1.5 days/hop`), decaying in accuracy and picking up local faction spin—letting you outrun your own notoriety or intentionally seed false rumors in Vespera Port to misdirect Church hunters or rival companies.
4. **Rival Adventuring Companies & Off-Screen World Motion:**
   - Named 3-member NPC squads (*The Gilded Spur*, *Chrome-Hound Collective*, *Ash-Lantern Trio*) roam the Atlas, claim ignored bounties if you delay too long, and occasionally cross your path in taverns or dungeons carrying loot you passed up.
5. **Cross-Campaign Hall of Legends:**
   - Archive finished or retired heroes in IndexedDB so future campaigns in a new seed can encounter your previous furry hero as a veteran tavern mentor, a cautionary Church legend, or recover their named masterwork weapon in a crypt!

---

## Pillar 6 — Local AI & Visual Storytelling Superpowers (Basalt-Ada + Nova Furry XL)

Take full advantage of your 16 GB RTX 4080 SUPER and relaxed per-turn pacing.

### 6.1 True Multi-Turn KV-Cache Architecture
- **Frozen System Prefix (`messages[0]`):** Static GM craft rules, tone dials, species/NPC-gating rules, and immutable hero core—never mutated mid-chapter so Basalt-Ada caches it 100%.
- **Append-Only Alternating History (`user` / `assistant`):** Real conversation turns with JSON blocks stripped once at commit time, compacting into a rolling chapter recap only every 10–12 turns or on Long Rest.
- **Volatile Tier-4 Suffix (`messages[last]`):** Live `Day N`, Time, Weather, HP/AC, Corruption, full carried Inventory, active Quest objectives, last rolled enemy damage, Class Lens, and visibility-gated RAG hits.

### 6.2 Quality-First "Deep GM" Thinking & OOC Director Whisper
- **Optional Deep Thinking Turn:** Let Qwen4-35B-A3B-Heretic spend ~150–300 internal `<think>` tokens checking continuity, NPC knowledge boundaries, species physicality, and anti-cliché craft before writing crisp 2–4 sentence prose + `sceneBlocks`.
- **OOC `/steer` Whisper:** A discreet `"Whisper to GM"` option lets you steer story direction out-of-character without spending a turn or breaking roleplay (e.g. `/steer let's meet a gruff wolfkin smith at the forge` or `/steer escalate the Church patrol tension`).

### 6.3 Four Specialized Nova Furry XL Visual Modes (All IndexedDB WebP Cached)
1. **Master Portrait + Sequential Expression Strip (`832×1216`, `denoise 0.40`):** Generate a base portrait on creation / stage morph, plus sequential `img2img` variants (`neutral`, `guarded`, `wounded`, `alluring`, `corrupted`) cached as ~38 KB WebP blobs—enabling instant 0-GPU mood reactions on the sidebar every turn!
2. **Duo & Companion Scene CGs (`1152×768`):** When traveling or resting with a recruited furry companion, compile BOTH your Anatomy Ledger tags and the companion's `species + coat` tags into `2characters, duo` visual-novel CGs for milestone moments.
3. **1:1 Aligned AI World Map Art (`1216×832`):** Browser `OffscreenCanvas` renders a clean blank landmass/biome/road schematic strictly from charted Atlas nodes -> ComfyUI `img2img` (`denoise 0.65`, optional SDXL ControlNet Lineart `strength 0.70`, no-text/no-character negative prompt) paints vintage parchment (fantasy) or glowing cyan holographic cartography (Helios-9) locked directly beneath clickable SVG pins!
4. **On-Demand Illustrated Relic Cards (`768×768`):** Optional `"Paint Relic"` button on unique cursed curios or forged masterwork weapons, saving a permanent thumbnail directly onto that item's `mediaHash`.

### 6.4 Illustrated Graphic-Novel Chronicle Export
- Upgrade `chronicle-export.js` so exporting a completed campaign embeds your IndexedDB WebP hero portraits, expression milestones, world map art, and scene CGs straight into a single offline, printable illustrated storybook HTML!

---

## Pillar 7 — Calm, High-Craft Book UI, Reworked Atlas & Chat-First Controls

Designed directly around your playtest feedback for clarity, readability, and zero clutter.

### 7.1 Non-Streaming Paged Book Chronicle
- Hide token-by-token streaming jitter behind a calm writing indicator (`The Game Master is writing…` + instant `Stop` abort).
- Group turns into **crisp pages** (`◀ Prev | Page X of Y (Day D) | Next ▶ | Latest`), showing compact **`Place / Weather / Event`** micro-blocks at the top, 2–4 punchy narrative sentences, and a subtle class-lens note.
- Staying on an older page while a new turn completes never hijacks scroll—just reveals a quiet `"New page ready → Latest"` pill.

### 7.2 Chat-First Magic & Skills Bar
- Add two quiet quick-pickers directly above the chat input:
  - **`✨ Spells`:** grouped known/prepared spells, slots left, upcast level selector, inline item/enemy target picker for `Identify` / `Remove Curse`, and 1-click cast.
  - **`🎲 Skills`:** searchable 18-skill list showing live modifiers (including transformation bonuses), `Normal / Adv / Dis` toggle, and 1-click roll or action insert.
- Live argument autocomplete for `/cast `, `/skill `, `/save `, `/roll `, and `/steer `.

### 7.3 Single-Transform Atlas + Automatic Local / Fight Schematic Board
- **Top Pane — True Zoomable World Atlas:** Terrain, AI map artwork, fog-of-war, curved risk-coded routes, and clickable pins share **one unified `1216×832` camera transform layer** with cursor-anchored wheel zoom, pinch zoom, `Center on Me`, stable pin positions (no jumping on discovery), light-theme map palette, and a full widescreen Atlas modal.
- **Bottom Pane — Context-Aware Local / Fight Board:**
  - During exploration: **`Local — {currentLocation}`** showing exit spokes, NPCs here, detected traps, retryable White Checks, and active clocks.
  - During combat: automatically flips to **`Encounter — Round N`** showing clickable enemy HP/AC/intent/boss-action tokens and threat-stage pips (click an enemy to prefill `strike <enemy>`).

### 7.4 130% Scaled Quiet Shell
- Scale default desktop UI smoothly to ~130% readability via typography & spacing tokens (preserving 3-column desktop and zero-overflow 390px mobile without naive root `zoom`).
- **Declutter pass:** Rename `"Wanderer"` sidebar section to **`Actions`**; remove visible shortcut tables, `<kbd>` badges, ambient sound chrome, chat TTS buttons, and Session Stats (keeping keyboard shortcuts and save-field compatibility silently active); fold full 6-stat/18-skill tables under `CharacterSheet -> Details`; slim `SettingsDrawer` into **Essentials** + one collapsed **Advanced** section.

---

## Pillar 8 — Origins, Replayability & Modding Ecosystem

### 8.1 Multiple Starting Origins (Same Living World, Different Entry Drama)
Keep **Aurelia Crossing** as the default 1-click start, with optional origin picks in Character Forge:
1. **Aurelia Guild Recruit *(Default)*:** Fresh Copper-Plate adventurer stepping into the cobblestone guild plaza.
2. **Highcrown Fugitive:** Starts on the misty Timberline road with `+2 Church Notoriety`, stolen gate papers, and a Fanghearth contact waiting in the pines.
3. **Helios-9 Rift Drifter:** Starts inside the neon sci-fi Arcology with Directorate credits, a glitching telemetry visor, and a smuggling contract west to Aurelia.
4. **Moonthorn Debt-Bound:** Starts with an intangible Fey vow already sworn and a subtle Stage-1 cosmetic mark glowing on their portrait.
5. **Vespera Smuggler:** Starts at the rain-soaked Tide Gate docks with a Syndicate Weak Hook and one mysterious unidentified curio in their pack.

### 8.2 Clean Build-Time SRD 5.2.1 Pack & Mod-Pack Expansion
- Replace the 3 non-SRD WotC Product Identity monsters (`beholder`, `mind_flayer`, `displacer_beast`) in `systems.js` / `encounters.js` with original `CC-BY-4.0`-clean equivalents (*Gaze Tyrant*, *Mind Leech*, *Mirage Panther*).
- Expand `src/services/mod-loader.js` targets to support **`spells`, `monsters`, `factions`, and `transformations`**, paired with a dev-only script (`scripts/import-srd-pack.mjs`) importing pinned **Open5e v2 `document__key=srd-2024`** / `5e-database` spells, weapon masteries, and SRD creatures into zero-latency offline JSON packs.

---

## Master Phased Build Plan (Priority Order)

| Phase | Goal | Core Features Shipped |
| :--- | :--- | :--- |
| **Phase 1: Core Truth & Bugfixes** | Make every existing system tell the truth | Restore `images.resetForLoad()` + fix ESLint warning; fix Human-to-Fox `detectCharacterForm` + hide mismatched stale portraits; wire real enemy HP damage (`DAMAGE_CHARACTER`) & `NEAR_DEATH`; lock XP strictly to combat; fix Day progression (`dayBreak`, night→morning wrap, `RestModal` marker, chat `sleep`); fix Gold coercion + prose fallback; guarantee safe city shops vs risky wild curios; rename 3 non-SRD monsters. |
| **Phase 2: Chat Rewrite & Magic/Skills UX** | Make turn-to-turn play feel sharp & book-like | Switch `ai-narrate.js` to true multi-turn `[frozen system, chapter recap, user/assistant turns, Tier-4 ledger]` (real Basalt KV caching + full inventory/quests); switch to non-streaming reveal + paged `Prev/Next/Latest` chronicle; add `Place/Weather/Event` micro-blocks, Class Discovery Lens, strict NPC info gating, compound-action economy, OOC `/steer`, and inline composer **`✨ Spells`** & **`🎲 Skills`** pickers. |
| **Phase 3: Anatomy, Corruption & Divided World** | Deliver the signature furry D&D campaign depth | Add layered Anatomy Ledger + deterministic Booru tag compiler; add pre-transformation defense gate (`pendingTransform`); add `corruption` (`0–10`), intrusive corruption choices, costly Consecration Purge, Battle Scars, Lunar Cycle; add **Order of the Unblemished Sun (Church)**, **Highcrown Bastion**, **Silverleaf Spire**, **Fanghearth Warren**, species attitude matrix, disguises/forged papers, 4-axis relationships, interactive Camp beats, and private Campaign Tone Dials. |
| **Phase 4: Unified Atlas, Local/Fight Board & AI Visuals** | Transform spatial & visual immersion | Rework `ContextMap.jsx` onto single `1216×832` transform camera with cursor zoom, light theme & widescreen modal; add lower automatic Local/Fight schematic board; ship ComfyUI `OffscreenCanvas schematic -> img2img` AI World Map Art; add Nova Furry XL sequential `denoise 0.40` Expression Strips, Duo Scene CGs, and Illustrated Storybook HTML export. |
| **Phase 5: Quiet 130% UI Shell & Sandbox Depth** | Polish ergonomics & long-campaign replayability | Repair undefined CSS variables & mobile 44px touch targets; roll out 130% token scale; slim `SettingsDrawer` to Essentials + Advanced; remove shortcut/sound/stats chrome; rename `"Wanderer"` nav; add Scheduled Consequence Echoes, Bi-Temporal Memory + Graph-Hop Rumors, Clue Pinboard, Rival Companies, Optional Starting Origins, Cross-Campaign Hall of Legends, and SRD 5.2.1 Mod-Pack expansion. |
