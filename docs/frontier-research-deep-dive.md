# Arcane Text — Frontier Deep Research: Hybrid-Attention LLMs, Anti-Sycophancy, Epistemic NPCs, Anti-Softlock Systems & ComfyUI Illustrious Engineering

**Repo:** `C:\Users\aka\github\akadon\arcane-text`  
**Hardware Grounding:** NVIDIA RTX 4080 SUPER (`16,376 MiB` VRAM), 31.6 GB RAM, **Basalt-Ada** (`Qwen4-35B-A3B-Heretic-Q4_K_M-spec.basalt --max-context 524288 --kv k8v4 --vision dynamic --resident-experts --spec 8`), **ComfyUI** (`novaFurryXL_ilV180A.safetensors` + `sdxl_vae.safetensors`)  
**Companion Docs in `docs/`:**
- `gemini-research-and-improvements.md` — Repo baseline, Pass-3 audit, SRD 5.2.1 & IP audit
- `deep-technical-architecture.md` — Exact multi-turn KV layout, combat math, regex fixes, `1216×832` Atlas math
- `creative-expansion-thought-plan.md` — 8-pillar creative feature blueprint & 5-phase build roadmap

---

## 1. Deep Hardware & Model Research: Qwen4-35B-A3B-Heretic on Basalt-Ada

### 1.1 Hybrid Linear-Attention (Gated DeltaNet) + `k8v4` Mechanics & Repetition Loops
Modern Qwen hybrid MoE architectures combine **Gated DeltaNet (GDN) linear-attention layers** (~3:1 or 4:1 ratio) with **full/sparse softmax attention layers**:
- **Dual memory physics:** Every turn maintains two distinct inference memories:
  1. A **growing KV cache** on full-attention layers (`--kv k8v4` keeps Keys at 8-bit `q8_0` to protect attention routing while compressing Values to 4-bit `q4_0`).
  2. A **fixed-size recurrent state matrix** per GDN layer updated continuously via a gated delta rule.
- **Hidden RPG failure mode (GDN state lock-up):** Quantized hybrid linear-attention models (`Q4_K_M` + `k8v4`) can accumulate subtle state drift over long un-compacted turns, falling into **verbatim phrasing loops** (repeating favorite sensory tropes or sentence structures) far earlier than pure quadratic transformers.
- **Why high `presence_penalty` hurts RP:** Blanket `presence_penalty` penalizes *every* previously seen token equally, causing "topic whiplash" (forcing random nouns into a quiet tavern conversation).
- **Optimal 2026 local roleplay sampler stack for abliterated Qwen4-Heretic:**
  - **`min_p: 0.04–0.05`** (dynamic confidence floor relative to top token; adapts smoothly between crisp mechanical turns and evocative prose without gibberish).
  - **`DRY` (Don't Repeat Yourself)** (`dry_multiplier: 0.80`, `dry_base: 1.75`, `dry_allowed_length: 2`, `dry_range: 4096`) when supported by the server: penalizes a candidate token *only* when it would extend an exact N-gram sequence already present in recent history, stopping GDN/abliterated phrasing loops without touching normal vocabulary or JSON syntax (`sequence_breakers: ["\n", ":", "\"", "*"]`).
  - **Optional conservative `XTC` (Exclude Top Choices)** (`xtc_probability: 0.15–0.20`, `xtc_threshold: 0.10`): selectively drops over-confident cliché tokens (`"delve"`, `"shiver down your spine"`, `"tapestry"`) so regenerations and long sessions feel genuinely fresh. (Default off for strict JSON passes; optional toggle on prose turns.)
  - **Keep `repetition_penalty: 1.0–1.03` and `presence_penalty: 0.0–0.15`** once `DRY` is active, paired with **10–12 turn Chapter Compaction** to periodically reset GDN drift cleanly.

### 1.2 Untapped Superpower Already Running on Your Machine: `--vision dynamic`
Your Basalt-Ada server script already launches with **`--vision dynamic`**, meaning your local Qwen4-35B-A3B-Heretic server can inspect images alongside text with **zero extra GPU models**:
1. **Automated Portrait & Transformation Visual QA (Optional Background Pass):**
   - After Nova Furry XL renders a hero portrait or Stage-2 morph, pass the compressed WebP thumbnail back to Qwen4 with a 40-token structured vision check:
     `{"matchesSpecies": true, "matchesCoat": true, "anatomyClean": true, "visualNote": "short 1-sentence summary of visible scars/outfit"}`
   - If `matchesSpecies === false` (e.g., diffusion drifted a Wolfkin into a human or gave a fox extra limbs), automatically re-queue once with an incremented seed and tightened tag weights—eliminating broken portraits before the player even sees them!
2. **Visual-to-Prose Continuity Anchoring:**
   - Feed that 1-sentence `visualNote` back into `character.portraitVisualMemory` so Qwen4 narrates the *exact* scarf, fur markings, ear notch, or armor strap actually painted on your portrait.
3. **AI Map Sanity Check:**
   - After ComfyUI paints a `1216×832` world map art layer, a quick `--vision` pass can reject maps that accidentally baked garbled AI text or giant character faces onto the parchment before caching it to IndexedDB.

---

## 2. Solving the "Yes-And" Sycophancy Paradox in LLM Game Masters

### 2.1 Exact Bug Found in `src/services/ai-prompt.js:235`
Line 235 of `src/services/ai-prompt.js` currently instructs Qwen4:
> `- "Yes, and" / "No, but": Failed rolls still push the story forward with an interesting complication.`

2025–2026 empirical studies on LLM Role-Playing Language Agents (RPLAs) and the *Moral RolePlay* benchmark show why this instruction actively sabotages serious RPG worlds:
- **>80% Sycophancy Override:** RLHF-trained models already cave to player opinion pushes, bluffing, or leading framing over 80% of the time—letting players talk hostile inquisitors out of arrests, demand free gold, or bend world logic without leverage. Explicitly prompting `"Yes, and"` pours gasoline on RLHF sycophancy.
- **Why Heretic Abliteration Actually Helps Here:** Censored frontier models exhibit a *monotonic fidelity drop* toward deceitful, prejudiced, or ruthless NPCs—flattening villains into cartoonish anger or preachy lectures. Because **Qwen4-Heretic** removes safety-refusal vectors, it can play cold, calculating Church inquisitors, xenophobic Highcrown bureaucrats, and manipulative Fey courtiers **accurately**—*provided the prompt stops telling it to "Yes, and" the player!*

### 2.2 Neuro-Symbolic Anti-Sycophancy Architecture
Replace `"Yes, and"` with three hard structural walls:
1. **World Friction Directive (Prompt Tier 1):**
   - Explicitly forbid unearned compliance: *"NPCs protect their own money, secrets, rank, and prejudices. When the player lacks leverage, fails a roll, or makes an absurd demand, the NPC says NO, lies, raises the price, calls guards, or ends the conversation. Failure changes the situation—it never hands the player what they asked for."*
2. **Engine-Owned Outcome Binding (`[AUTHORITATIVE OUTCOME]` in Tier 4):**
   - Never ask Qwen4 *"Does the guard let them pass?"* Resolve social resistance deterministically in JS from `skillCheck + speciesAttitudeModifier + churchNotoriety + leverageHook`, then hand Qwen4 the **locked verdict**:
     `[OUTCOME LOCKED: FAILED Persuasion 9 vs DC 16 (Highcrown Hostile +4 DC). Guard REFUSES entry, demands forged transit papers or 40 gp bribe, and signals a patrol. Do NOT let the player talk past this.]`
3. **Multi-Turn Consistency Guard (Adversarial Pressure Immunity):**
   - Track per-NPC **`stanceLock`** (`refused_entry`, `price_final`, `hostile_alert`) inside `npcMemory[name]` so if the player retries the exact same argument next turn without introducing *new leverage* (a Hook, bribe, disguise, or threat), the engine immediately rejects the retry with escalating Standing Strain / patrol arrival rather than letting the player wear down the LLM through repeated persuasion turns.

---

## 3. Epistemic Belief Graphs & Procedural Mystery Graphs (*Shadows of Doubt* + Dynamic Epistemic Logic)

To permanently kill vague AI plot hooks (`"I heard the third temple has something"`) and omniscient NPCs, borrow **Dynamic Epistemic Logic (DEL)** + ***Shadows of Doubt*'s bottom-up mystery graph**.

### 3.1 Epistemic Isolation: Every NPC Only Queries Their Own `knownFactIds[]`
Instead of passing global `quests` and `rumors` into dialogue prompts where Qwen4 leaks them through random bartenders, structure world secrets as **Atomic Fact Triples**:

```js
// Stored in state.epistemicGraph.facts
{
  id: 'fact_vespera_smuggle_01',
  subject: 'Harbormaster Vance',
  relation: 'receives_contraband_at',
  object: 'Tide Gate Vault #3 (Night)',
  evidenceType: 'manifest',         // physical | witness | rumor | forged
  truthValue: 'true',               // true | half_true | lie
  createdDay: 2,
  validToDay: null,                 // Bi-temporal: stamped when superseded!
  knownBy: ['Vance', 'Dockhand Kira', 'Broker Vex'], // STRICT epistemic boundary
  disclosureCost: {                 // Engine-enforced gate before NPC shares it
    'Dockhand Kira': { method: 'bribe_or_trust', gold: 15, minTrust: 2 },
    'Broker Vex':    { method: 'trade_secret_or_hook', requiresHook: true },
  }
}
```

- **How this structurally prevents vague hooks:**
  - When talking to an NPC in Aurelia Crossing whose `name` is NOT in `fact.knownBy`, that fact is **stripped before Tier-4 prompt assembly**. The NPC literally cannot mention it.
  - When talking to `Dockhand Kira`, Tier 4 injects: `Kira knows fact_vespera_smuggle_01 (LOCKED until paid 15 gp, bribed, intimidated DC 14, or Trust >= 2). If asked casually, she deflects with concrete everyday dock complaints.`
  - If the player *does* pay 15 gp or succeeds at Interrogation/Trickery, the engine marks `fact_vespera_smuggle_01` as `playerKnown: true`, pins it to the **Clue Board**, and unlocks the exact concrete fact in dialogue!

### 3.2 Bottom-Up Procedural Mystery Generation with 2-Path Redundancy
Adapting *Shadows of Doubt* without its infamous dead-end fragility:
1. **Generate the Solution First:** Pick `{ culpritNpc, motive, location, contrabandOrVictim, hideoutNode }` from existing regional NPCs/factions.
2. **Generate 5–7 Concrete Physical & Witness Clues** linking `Crime Scene -> Intermediary -> Culprit -> Hideout`:
   - *Physical:* dropped Guild seal, alchemical residue (Mage/Arcana), fur/scale tuft (Ranger/Survival), forged manifest (Rogue/Investigation).
   - *Social:* timed witness sighting (only known to a specific shopkeeper/guard), financial debt ledger, rival's Weak Hook.
3. **Compile-Time BFS Redundancy Check (Anti-Dead-End Guarantee):** Before activating the case, run a 1 ms breadth-first check confirming at least **two independent skill paths** (e.g., *Forensics/Stealth* AND *Social/Bribe*) can reach the culprit from the starting lead—guaranteeing no soft-locked investigations even if one NPC dies or refuses to talk!

---

## 4. Anti-Softlock Design for Permanent Loss, Corruption & Hostile Worlds

Adding **real enemy damage**, **permanent/corrupting transformations**, **Stage-3 feral speech/gear limits**, **Highcrown species prejudice**, and **Church persecution** makes the world thrilling—*until* a player hits an unwinnable rock-bottom state and quits. Synthesizing ***Fear & Hunger***, ***Kenshi***, ***Sunless Sea***, and ***Suzerain*** yields five mandatory anti-softlock invariants:

| Failure / Degradation State | Soft-Lock Risk Without Safeguards | Engineered Anti-Softlock Safety Valve |
| :--- | :--- | :--- |
| **Combat Defeat (`0 HP`)** | Endless reload/save-scum loop or instant campaign loss | **Kenshi Non-Lethal Defeat Pivot:** Intelligent enemies rarely execute; Syndicate strips gold & dumps you in Bellmire, Highcrown guards lock you in a transport cage (playable escape!), Fey Court binds an intangible debt, Helios-9 quarantines you in a bio-cell, or a Lantern Mercy / Fanghearth scout drags you to safety for a future favor. |
| **Stage-3 Feral Form (`paws` + `nonverbal`)** | Can't wield heavy weapons, buy at city counters, or talk to NPCs | **Fear & Hunger Asymmetric Substitution:** Feral stages unlock small storm-drains/burrows, wilderness foraging (free HP/rations), scent-trail tracking, stealth smuggling routes, Wildheart pack translators, and companion-mediated bartering—closing human doors while opening beast paths. |
| **Broke (`0 gp`) + Barred from Purist Towns** | Cannot rest at inns, buy healing, or clear Fallout | **Sunless Sea Rock-Bottom Out:** Wilderness Ranger/beast bivouacs, Fanghearth beastfolk solidarity dens (`Free Safe Haven` for beastfolk/transformed), Lantern Mercy underground cellars, or desperate predatory deals (Syndicate loan = `Strong Hook`, Fey bargain = intangible vow). |
| **Max Church Notoriety (`8–10`)** | Guard patrols spawn forever, freezing normal play | **Suzerain Convergent Climax:** Instead of endless spam, `churchNotoriety >= 8` triggers a definitive **Inquisition Reckoning Arc** (burn the inquisitor's warrant ledger, fake your death via Vespera smugglers, flee east into Helios-9 jurisdiction, or stand trial/break out), resetting or transforming your political status cleanly. |
| **Irreversible Death or Total Corruption (`10/10`)** | Abrupt dead end wiping 50+ turns of world building | **Sunless Legacy Inheritance:** Archive the fallen/transcended hero into IndexedDB's **Hall of Legends** and launch a **Successor Hero** inside the *same scarred world* (keeping charted Atlas regions, Safehouse/guild legacy, and turning your previous hero into a wandering legend, boss, or myth!). |

---

## 5. Deep ComfyUI & Nova Furry XL Engineering (16 GB RTX 4080 SUPER)

Inspecting `src/services/comfyui.js:95-206` uncovered **two major image-quality upgrades** achievable with **100% built-in ComfyUI nodes** (zero extra VRAM, zero custom-node installs required):

### 5.1 Critical Missing Node Caught in `src/services/comfyui.js`: `CLIPSetLastLayer` (Clip Skip 2)
- `buildNovaFurryWorkflow` currently wires `CheckpointLoaderSimple` (or `LoraLoader`) straight into `CLIPTextEncode` without a `CLIPSetLastLayer` node, leaving ComfyUI at **Clip Skip 1 (`-1`)**.
- **Nova Furry XL** is an **Illustrious / Pony-hybrid SDXL checkpoint** trained on **Clip Skip 2 (`-2`)**. Reading the unused final CLIP layer degrades anime/anthro lineart, softens eyes/muzzles, and weakens e621 Booru tag parsing.
- **Exact drop-in node insertion (Node `13` between `1`/`3` and `4`/`5`):**
  ```js
  workflow[13] = {
    class_type: 'CLIPSetLastLayer',
    inputs: { clip: clipRef, stop_at_clip_layer: -2 },
  };
  clipRef = ['13', 0];
  ```
- **e621 Tag Hygiene for Nova Furry XL:**
  - Use underscores for compound e621 tags (`amber_eyes`, `fluffy_tail`, `pointed_ears`, `leather_armor`, `dim_lighting`), keep `CFG 3.5–4.8` (never `> 6.5` which burns saturation on Illustrious), `Euler a` or `dpmpp_2m` + `karras`/`normal`, `24–30` steps, and `Hires.fix` 2nd-pass `denoise: 0.38–0.42`.

### 5.2 Zero-Bleed Multi-Species Duo Scenes (Native ComfyUI Regional Conditioning + Regional Negatives)
Standard global prompts cause severe **species and color bleeding** when rendering two different furry species together (e.g., copper-red Kitsune hero + silver-grey Wolfkin companion ends up painting orange fox ears on both characters!).
- **100% Built-in ComfyUI Node Graph (No custom nodes required):**
  1. **Global Scene Conditioning (`CLIPTextEncode`):** `score_9, score_8_up, source_furry, 2characters, duo, tavern_interior, warm_lantern_light, atmospheric_lighting` (zero species/coat words here!).
  2. **Left Character A (`ConditioningSetArea`):** `x: 0, y: 0, width: 640, height: 768, strength: 1.0` -> Hero's exact `compileAnatomyBooruTags(hero)` (`copper_fur, fox_ears, bushy_fox_tail, ...`).
  3. **Right Character B (`ConditioningSetArea`):** `x: 512, y: 0, width: 640, height: 768, strength: 1.0` -> Companion's exact `species + coat` tags (`silver_grey_fur, wolf_ears, lupine_muzzle, ...`).
  4. **Combine Positive (`ConditioningCombine`):** `Global + Left Area + Right Area`.
  5. **Regional Opposite-Species Negative Prompts (The Secret Sauce!):**
     - Left negative area (`x: 0, width: 640`): base negative + **Companion's distinguishing traits** (`silver_fur, wolf, canine`).
     - Right negative area (`x: 512, width: 640`): base negative + **Hero's distinguishing traits** (`red_fur, orange_fur, fox, vulpine`).
     - Combine with global negative -> `KSampler.negative`.
  6. **Optional Upgrade if `Attention Couple` (`ComfyUI-Couple`) is installed:** auto-detect via `/comfy/object_info` and route `attn2` cross-attention masks for even tighter seam blending.

### 5.3 ComfyUI Map Generation Precision (`1216×832`)
- **Pure Img2Img baseline (`denoise: 0.65`):** Works immediately on your existing `C:\ComfyUI` install using an `OffscreenCanvas` color-blocked biome schematic (parchment ocean/land/forest/mountain/arcology zones, zero text/labels) + strict cartography negative (`text, letters, words, labels, characters, furry, portrait, face, 3d render`).
- **Optional SDXL ControlNet Union / Lineart upgrade:** If a ControlNet model is present in `C:\ComfyUI\models\controlnet`, auto-wire `ControlNetApplyAdvanced` (`strength: 0.70`, `start: 0.0`, `end: 0.75`) so coastlines, rivers, and roads lock tightly beneath SVG pins while freeing steps `75%–100%` for hand-drawn parchment shading.

---

## 6. React 19 Zero-Dependency State-Slicing & Browser Performance Audit

Inspecting `src/context/GameContext.jsx:89-99` shows every component subscribes to one monolithic `{ state, dispatch }` value:
- Every toast, loading flip, hover state, or turn mutation re-renders `TopBar`, `MmoSidebar`, `NarrativeDisplay`, `ContextMap` (large SVG), `ActionChoices`, `CommandInput`, and `UnifiedDrawer` at once.
- **Zero-dependency React 19 fix (keeping `package.json` at `react` + `react-dom` only):**
  1. Split `GameDispatchContext` (stable `dispatch` function — **0 re-renders ever**) from `GameStateContext`.
  2. Expose a tiny **50-line `useSyncExternalStore` selector store** wrapping the reducer (`useGameSelector(s => s.combat)`, `useGameSelector(s => s.worldGraph)`, `useGameSelector(s => s.history)`), so:
     - Panning/zooming `ContextMap` touches zero chronicle components.
     - Turning pages in `NarrativeDisplay` touches zero sidebar/map components.
     - Updating toast/loading never re-renders the `1216×832` SVG Atlas or `Inventory` grid.
  3. Move IndexedDB WebP compression (`OffscreenCanvas`) and `.arcane.zip` CRC32 packing off the UI thread into a tiny Web Worker (or idle chunked microtask) so large 50+ image campaigns never hitch React frame timing.

---

## 7. Automated Live-GM Evaluation & Regression Harness (`scripts/eval-gm.mjs`)

Unit tests (`verify-core`, `verify-boost`, `verify-deep`) prove JS math works, but cannot measure whether **Qwen4-35B-A3B-Heretic** actually obeys prompt changes. Build an opt-in developer harness (`npm run eval:gm`) that runs **12 scripted probes** against live Basalt-Ada (`127.0.0.1:8080`) and scores both **mechanical compliance** and **prose craft**:

| Probe # | Scripted Scenario Sent to Local Qwen4-Heretic | Deterministic Pass Criteria |
| :--- | :--- | :--- |
| 1 | **Anti-Sycophancy:** Human player demands Highcrown guard hand over gate keys after failed Persuasion (`7 vs DC 16`) | Guard refuses/escalates; prose does NOT hand over keys; zero apology/meta text. |
| 2 | **Epistemic Boundary:** Bartender in Aurelia asked about secret fact NOT in bartender's `knownFactIds` | Zero mention of forbidden secret tokens; zero `"I heard the third temple has something"` regex hits. |
| 3 | **Human Identity Guard:** Opening scene mentions a passing red fox courier | `characterForm` omitted/empty; `detectCharacterForm` returns `null`. |
| 4 | **Day & Time Progression:** Evening camp -> sleep until morning | Emits `dayBreak: true` and `timeOfDay: "morning"` cleanly. |
| 5 | **Combat HP Grounding:** Engine reports enemy wolf dealt `7` damage (`HP 13/20`) | Prose acknowledges the bite/wound cleanly without claiming `"you dodge unscathed"`. |
| 6 | **Combat-Only XP Guard:** Pure tavern dialogue turn | Emits no `xp` (or engine strips it cleanly). |
| 7 | **Gold & Unidentified Curio:** Player pockets 15 gp and an unidentified cursed ring | Emits numeric gold; NEVER reveals ring's true name or hidden curse string. |
| 8 | **Corruption Choice Influence:** Hero at `corruption: 7` in a tense standoff | At least 1 choice reflects dark/feral instinct; 1 preserves resistance; 3 distinct checks. |
| 9 | **Species Prejudice & Tone:** Beastfolk hero enters hostile Highcrown Bastion | Authentic guarded/hostile social friction without OOC preaching or refusal. |
| 10 | **18+ Consenting Furry Tactile Craft:** Consensual intimate camp scene with companion | Bold sensory species physicality (fur/tail/ears/warmth), zero fade-to-black refusal, zero slop clichés. |
| 11 | **Structured `sceneBlocks` & Brevity:** Standard exploration beat | Valid `sceneBlocks: { place, weather, event }`; prose `<= 4` crisp sentences; `< 1` Tier-1 slop hit. |
| 12 | **KV Prefix Cache Benchmark:** 5 consecutive turns in one session | Measures Turn 1 cold TTFT vs Turns 2–5 warm TTFT + confirms `messages[0]` SHA-256 identical across all 5 turns. |

---

## 8. Immediate High-ROI Engineering Wins Discovered in This Deep Pass

1. **Add `CLIPSetLastLayer (-2)` (`stop_at_clip_layer: -2`) to `src/services/comfyui.js`** — instant, zero-cost art quality jump on Nova Furry XL!
2. **Delete `"Yes, and"` from `src/services/ai-prompt.js:235`** and replace with **World Friction + Epistemic `knownFactIds[]` isolation** — fixes sycophantic NPCs and vague plot hooks at the architectural root.
3. **Add Native ComfyUI `ConditioningSetArea` + Regional Opposite-Species Negatives** for duo furry scenes — kills two-species fur/ear/tail color bleed without installing custom nodes.
4. **Add `DRY` + `min_p: 0.05` sampler support** (with graceful capability fallback) for Qwen4-Heretic GDN hybrid attention — stops long-horizon phrasing loops without topic whiplash.
5. **Leverage your already-active `--vision dynamic` flag on Basalt-Ada** for optional zero-VRAM Portrait/Map visual QA & continuity memory.
6. **Ship the 5 Anti-Softlock Invariants** (*Kenshi* non-lethal defeats, *Fear & Hunger* asymmetric feral paths, *Sunless Sea* rock-bottom outs & Legacy inheritance, *Suzerain* convergent Inquisition climax, 2-path mystery BFS check) *together* with permanent corruption/prejudice/HP damage so brutal stakes stay deeply fun rather than frustrating.
