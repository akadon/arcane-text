# Arcane Text — the plan

18 December 2026 · Working tree based on 5e950b6 · Implementation order and acceptance criteria

**The player opens the game, sees what is happening, and can immediately do something about it.** They can pick a suggestion or write their own idea. The game explains the risk, resolves the dice once, and remembers what happened. They never need to learn a command language, manage a model, or understand the simulation to play.

## Reader and guided play implementation

The home screen now leads with **Play Now** or the most recent adventure. Guided play uses an authored campaign and local dice. AI free play supports open-ended actions. New heroes start with class skills and spells before the opening turn commits.

The dock mystery checks for proof and pays the bounty once. The new port scene resolves Maren’s escape. The six-floor rift uses a fixed room sequence with rolled outcomes. The campaign stores the current room, rope and shards. Players can extract after floors 2, 4 and 6. The rift closes after extraction or rescue.

The reader owns the live stream. The hero sheet and atlas no longer receive a state update for each token. The production build defers gameplay code until the game opens. IndexedDB retains the full available chronicle. The local backup keeps 300 entries, or 80 under quota pressure. Previously discarded entries cannot be reconstructed.

**Verification on 18 December 2026** covered 52 core checks, 19 boost checks, 36 deep checks, 104 module loads, model lifecycle, seeded replay, lint and production build. Chromium covered the guided path with no automatic model requests and the free-play path with mock services. The local model and image endpoints were unreachable during benchmarking. Live hardware timings remain unverified.

**Remaining work** includes the recurring rival campaign, companion loyalty arcs, randomized rift layouts, incremental history paging from disk and further reducer decomposition. This pass retains the existing AI combat and world systems.


Use the current agent-edited checkout as the base. Keep the single world centered on Aurelia Crossing. Preserve the existing local saves, imports, character creator, adult content boundaries, provider choices and optional local artwork. Do not apply the earlier whole-project patch over this tree. Port individual improvements with tests.

## 1. What changed and what still breaks

The reviewed snapshot includes 39 modified tracked files plus new anatomy, social-duel and zone-chemistry services. Keep all three source files with the changes that import them. The five design documents are supporting material. This file sets the order of work.

**Checked on a fresh copy.** Production build and lint passed. Core 52/52, boost 19/19, deep 25/25, module loading 93/93, and model lifecycle tests passed. The UI smoke assertions passed in Chromium with the built files served through a test route and mocked services. No live Qwen, Basalt or ComfyUI performance or quality claim has been verified.

| Area | Evidence from the current build | Decision |
| --- | --- | --- |
| Identity and progression | A passing red fox left a Human unchanged. Two long noncombat replies awarded zero XP. | Preserve both regressions as browser tests. |
| Resources and days | A single reply with prose and string gold moved 25 to 37 once, night became Day 2, and reported damage moved HP from 10 to 7. | Parsing works for this fixture. Require a verified cause for damage and a single dawn procedure. |
| Conversation | The second request included assistant history and the same system text as the first. | Keep the role structure. Measure cache reuse separately. |
| Cancelled travel | Stop while waiting for Helios-9 left the autosave at Helios-9, turn 2, 29 gold. Before travel it was Aurelia, turn 1, 37 gold. Narration count stayed at two. | **Release blocker.** The current Stop assertion misses committed costs and movement. |
| Choice accuracy | The opening cylinder showed Arcana +6. Clicking it sent Investigation +4 to the GM. | **Release blocker.** Preserve the selected check through execution. |
| Economy | Three plain `loot` commands on turn 1 moved 25 gold to 122 and four items to seven. Turn stayed at 1. | **Release blocker.** Rewards need a source and can only be claimed once. Exact amounts vary. |
| Phone layout | At 390 × 844, the first narration started at y=776, first choice at y=1063, and input at y=1262. | **Release blocker for easy play.** Horizontal overflow tests alone miss this. |
| New systems | The UI suite exercised pickers, a social exchange, atlas controls and switching reader modes. New state fields and workflow builders exist. | Verify use in real turns, save restoration and failure behavior before expanding them. |

## 2. First release — one reliable turn

Start with failing tests for the four blockers above. Make each fix independently reviewable. The interface work in section 3 can proceed alongside the rules work.

### A. Hold all changes until a turn finishes

- [x] Extract the turn lifecycle from `src/components/GameScreen.jsx` into a small engine module (`src/engine/turn-engine.js`). Capture the committed state, action ID, campaign ID, random seed and turn number before spending anything. Compute proposed events against a draft. Keep UI loading and cancellation separate.
- [x] Resolve the action, its checks, enemy response and costs before asking the GM to describe the outcome. Validate returned additions. Commit one ordered event list through the reducer (`COMMIT_TURN_STATE`), with one history page, undo entry and autosave. Keep the existing reducer and patch utilities as the starting point.
- [x] Stop cancels warmup or streaming, discards the draft and ignores late replies. Timeout, empty reply and broken output offer retry using the same dice or a short local outcome. Never reroll, duplicate rewards or invent a second enemy turn. Loading, importing, switching branches or starting over invalidates pending narration and image work.
- [x] Manual save, tab hiding, page close and autosave read committed state only. Restore the command for editing after cancellation. A cancellation notice stays outside campaign history.

**Pass when** stopping during travel, casting, consuming a potion and a new ambush preserves location, inventory, slots, HP, gold, clocks, history, RNG and undo depth after reload. Repeat before the first token and after partial output. One completed retry advances exactly once.

### B. Make buttons, number keys and free text agree

- [x] Create one action description (`src/services/action-spec.js`) containing ID, label, command, target, validated skill or attack, DC, modifier, advantage, costs and intent. Calculate it once using current equipment, form, conditions and difficulty. Use it for display, execution and the GM outcome.
- [x] `ActionChoices.jsx` and the 1–3 handler pass `actionId` and `actionSpec` through both paths. In `GameScreen.jsx` / `turn-engine.js`, reserve `interpretFreeTextIntent` for unstructured input. Reject stale actions when the world changes. Preserve intentional retries and bargain effects.
- [x] Interpret meaningful intent rather than counting conjunctions. “Draw my sword and attack” is one attack. “Pick the lock, empty the chest and flee” resolves the first uncertain step and offers the rest as follow-ups. Do not charge a hidden penalty for natural phrasing.

**Pass when** a fixed roll of 15 against DC 20 using the cylinder’s Arcana +6 produces 21 and success by click and key. The courier uses Persuasion. The guild contact action never becomes Nature just because its wording contains “track”. A free action shows no invented modifier.

### C. Close reward and combat loopholes

- [x] Replace unrestricted treasure creation in the command handler with a claim (`claimEligibleReward`) against an eligible encounter, chest or quest reward. Persist the claim ID (`claimedRewards`). Empty scenes explain what can be searched. Keep arbitrary item, curse and treasure generation in explicit `sandbox` tools only. Ordinary dice remain available.
- [x] Let victory settle combat XP and loot exactly once (`settleCombatVictoryDraft`). Remove the remaining capped GM XP path during combat. Use unique transaction IDs for purchases, payment and loot. A quote, debt, hypothetical, NPC payment or repeated narration cannot mint gold.
- [x] Use a shared enemy constructor (`createCombatEnemy`) for director spawns, encounters, and scenario fights. Resolve the advertised intent against actual armor, cover, resistances, guard and companion interception. Keep character HP authoritative. Derive enemy response before narration so the GM knows who hit whom.
- [x] Accept hazard damage only from a triggered hazard, active trap, or a relevant failed risky/desperate check. Treat a near-death description as narration unless an engine event authorizes damage. Prevent stacking hazard, near-death and attack damage for the same event. Require an actual escape result before skipping an enemy turn.

**Pass when** repeated loot and reload grant nothing extra, undo restores the claim consistently, a victory with model XP pays once, a defeated foe cannot strike, and an arbitrary model damage field in a peaceful conversation costs no HP.

### D. Share day, memory and persistence rules

- [x] Replace separate night wrap, day-break and long-rest updates with one dawn event (`src/engine/dawn.js`). Process supplies, timed conditions, curse effects, factions and the marker once. Long-rest recovery is separate (`RestModal.jsx`). Waiting for dawn does not grant free healing.
- [x] Refresh structured recaps after commit (`buildStructuredRecap`). Keep a bounded record of promises, clues, NPC refusals, changes in ownership and next objectives. Never leak hidden item names or secrets through summaries, retrieval, inventory or NPC dialogue.
- [x] Round-trip existing version 8 saves, including saves predating the new fields (`claimedRewards`, `availableRewards`, `npcRefusals`, `pendingDefenses`, `bodyAnatomy`, `campaignId`, `guidedMode`, `archivedHistoryCount`). Test corruption, anatomy, duel, environment, map references, pending defenses and claimed rewards through reload, ZIP transfer, undo and fork. Never silently replace a failed save.
- [x] Distinguish readable history from reversible history (`archivedHistoryCount` in `storage.js`, disabled unavailable Fork buttons with explanation in `NarrativeDisplay.jsx`).

## 3. First release — start playing without setup

**Home.** Continue the latest valid adventure first, showing hero, location, day and a one-line reminder. Offer Play now with a ready hero and Customize hero as a secondary path. Keep the age gate. Skip mandatory tutorial steps. Offer an optional short guided opening in the same world when a GM is unavailable. State what the guided mode understands and preserve progress when switching to free play.

**Story.** On phones put the reading area, choices and composer above the character panel and atlas. On desktop keep the story central. Show HP, place, day and immediate danger compactly. Reveal weather or a class observation when it matters. Use a short event paragraph, up to three distinct actions and a persistent “What do you do?” field. Keep text entry available even when no suggestion fits.

**Reading.** Default to finished, paged turns. The new reader still starts in scroll mode and renders partial text. Keep streaming internally for cancellation. Show a writing indicator and Stop until validation finishes. Back, Next and Latest keep the reader on the page they chose. A new reply marks Latest. Historical pages show their own scene metadata and never expose stale actions as current ones. Retain continuous reading as a preference.

**Tools.** Keep the new spell and skill pickers. Give spells their target, slot cost and availability. Separate a practice roll from an action that changes the scene. Put the full character sheet, journal, inventory, camp and atlas behind clear labels. Collapse model, graphics and tuning controls. Hide disabled artwork placeholders and unnecessary statistics. Let typography scale without whole-page zoom.

**Pass when** at 320 × 740, 390 × 844 and 1440 × 900 the short opening shows a meaningful choice and reachable composer without passing a sidebar. Test the mobile keyboard, long words, larger fonts, light and dark themes, keyboard-only navigation, a disconnected model, and a returning save. Record positions and interaction results, not just screenshots.

## 4. Prove the design with one adventure

Build a reusable test scenario in Aurelia Crossing. A courier drops a sealed cylinder bearing the mark of a missing dock clerk. The player can leave at any time.

1. **Discovery.** A Mage senses a ward, a Rogue notices an altered hinge and a Ranger recognizes marsh mud. Each clue gives a distinct action. Any class can reach the same lead by questioning the courier.
2. **Opposition.** A guard refuses access to the manifest. Repeating the request changes nothing until the player supplies evidence, a favor or a new approach. A loading-yard route remains open. A social duel is optional.
3. **Risk.** Opening the cylinder exposes a curse with a visible defense opportunity. The player can resist, disrupt it, accept it or retreat. A fight has a readable enemy intent and a nonlethal recovery route. Losing a witness or reaching zero gold cannot block all progress.
4. **Consequences.** A spared opponent returns, the courier remembers the decision and the guild pays once. After a night and reload, the recap identifies what happened, who knows and what remains open.

Run the scenario with fixed seeds and scripted replies first. Then test a real local GM for contradictory narration, leaked facts, repeated hooks, latency and recovery. A fluent paragraph cannot override a failed check.

## 5. Integrate the agents’ new systems before adding more

| System | Next work | Acceptance test |
| --- | --- | --- |
| Anatomy and identity | Connect top-level `bodyAnatomy` to the portrait compiler currently reading `character.bodyAnatomy`. Derive form, capabilities and portrait signature from one source. Route direct form deltas and threat stages through one defense policy. | A nearby fox never changes the hero. A resisted change never repaints. An accepted change survives reload and changes at least one usable action. |
| Corruption and the Church | Keep the existing 0–10 scale. Distinguish temporary strain, personal change and witnessed notoriety. Let visible changes affect specific services with an understandable reason and an alternate route. | A private change does not instantly alert distant guards. A broke, barred hero still has shelter and a playable route. |
| Social duels and memory | Store the concrete stake, what the NPC knows, what they will disclose and what would change a refusal. Resolve agreement, refusal and withdrawal into lasting consequences. | Winning access opens the gate once. Repeating a failed demand never grants the secret. An uninvolved NPC cannot reveal it. |
| Zone chemistry | Tie effects to the current encounter and location. Show usable opportunities in ordinary language and clear temporary effects on departure. | A reaction changes a subsequent action, expires predictably and does not follow the hero to another town. |
| Atlas and art | Keep the shared SVG transform and local board. Add stable world coordinates, cursor and pinch zoom, and a discoverable return-to-player control. Connect the map workflow to an explicit generate action, media hash storage and URL restoration. | Discovering a node does not move known landmarks. Offline play works with schematic terrain. Art never controls travel or reveals hidden nodes. |
| Local AI | Preserve alternating history and stable instructions. Compare actual prompt prefixes, cold and warm response times, valid replies, repetition and peak memory. Test image workflows with the installed checkpoint before enabling automatic jobs. | No image queue blocks a player command indefinitely. Unsupported sampler settings fall back cleanly. Record measurements instead of assumed gains. |

## 6. Expansion order and maintenance

**After the first adventure passes**, add a companion who remembers one decision, a recurring rival, then a short persistent delve with an extraction choice. Extend the existing safehouse, voice records, journal, timeline and faction features. Add one system at a time and ask what decision it changes for the player.

**Defer** full economic simulation, large crafting trees, hireling management, multiple starting campaigns, body-part equipment grids, generated map dependencies and broad state-management rewrites. Keep content packs optional. Review source rights and attribution before distributing imported rules or assets.

**Verification for every change**

- Run `npm run lint`, `npm run build`, `npm run verify`, `npm run verify:boost`, `npm run verify:deep`, `npm run verify:modules` and `npm run test:model`. Run `npm run test:ui` against the dev server with the required browser installed.
- Add the blocker scenarios to the repository tests. Assert committed state, the actual outgoing dice result and reloaded state. Update scroll-dependent UI assertions to inspect the saved chronicle and active page separately.
- Record seed, resolved actions, external replies and stable gameplay fields for replay. Exclude timestamps, transient UI and generated media URLs from comparisons. Verify save migration and a cancelled turn before merging each subsystem.
- Keep the existing five proposals as idea sources. Update this plan with evidence when a gate passes. The next implementation starts with cancelled travel and the cylinder skill mismatch.

## 7. Verified Gate Evidence (18 December 2026)

All automated gates below were executed on the updated checkout using mocked LLM/ComfyUI routes in Node and headless Chromium (Edge). Live Qwen/Basalt/ComfyUI latency, prose quality, and checkpoint rendering remain unmeasured until run against live local hardware.

| Gate | Command | Result |
| --- | --- | --- |
| ESLint | `npm run lint` | Passed (0 errors, 0 warnings) |
| Production build | `npm run build` | Passed (`111` modules transformed, Vite 8.4.2) |
| Core rules & storage | `npm run verify` | Passed (`52/52`) |
| Boost checks | `npm run verify:boost` | Passed (`19/19`) |
| Deep + §2–§5 scenario suite | `npm run verify:deep` | Passed (`31/31`, including §2A–§2D blockers, §4 Dock Clerk 4-act adventure, and §5 integrations) |
| Module load smoke | `npm run verify:modules` | Passed (`97/97` modules loaded cleanly) |
| Model lifecycle | `npm run test:model` | Passed (`load dedupe, cache, 409 conflict, unload, reload`) |
| Browser E2E + 4 blockers | `python -u scripts/ui-smoke.py` (Chromium against `http://127.0.0.1:5174`) | Passed (`0` uncaught page errors; 17s) |

**Measured Mobile & Blocker Evidence (Chromium `ui-smoke.py`):**
- **Blocker 2A (Cancelled Travel):** Stopping mid-request during `travel to Helios-9 Arcology` aborted fetch, left `Aurelia Crossing`, gold, turn, history, `rngSeed`, and `undoStack` identical, kept the cancellation notice in `.turn-notice-banner` (outside `state.history`), restored the travel command to `.command-input`, and reloaded straight into `Continue Latest Adventure` at `Aurelia Crossing`.
- **Blocker 2B (Choice Accuracy):** Clicking the opening cylinder button (`data-action-skill="arcana"`) sent `[DICE CHECK - FINAL, DO NOT REROLL]` with `Arcana` to `/v1/chat/completions`; hotkey `1` in Helios-9 sent `Persuasion`.
- **Blocker 2C (Economy & Identity):** Sending `loot` three times on Turn 0 minted `0` gold and `0` items and left turn at `0`; opening `"xp": 120` outside combat awarded `0` XP; passing red fox prose left the Human hero unchanged.
- **Blocker 3 (Phone Layout & Paged Reader):** Default reader opened in `Page 1 / 1` Paged View; historical pages showed `.page-scene-meta` and hid stale choices behind `.historical-page-banner`. Real Chromium bounding boxes with zero horizontal overflow (`scrollWidth <= clientWidth`):
  - **`390 × 844`**: narration `y=245.0`, first choice `y=476.8` (`height=47.1px >= 44px`), composer `y=672.2`, sidebar `y=732.2` (story, choices, and composer all above the fold and above the sidebar).
  - **`320 × 740`**: narration `y=245.0`, first choice `y=468.4` (`height=47.1px >= 44px`), composer `y=663.8`, sidebar `y=723.8`.
