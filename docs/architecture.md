# Arcane Text · Architecture and development plan

Reviewed 25 December 2026. This is the project's single handbook. Sections 1–3 describe the checkout. Section 4 records in-memory experiments. Sections 5–10 are proposals. Section 11 is the release checklist.

**Recommended delivery order** · Each row should be independently reviewable and reversible. Add the failing test before the implementation.

| Change | First files to inspect | Status (25 Dec 2026) | Move on when |
| --- | --- | --- | --- |
| 1. Recover long saves | [Local storage](../src/services/storage.js), [patch undo](../src/services/patch-undo.js), [timeline reducer](../src/context/reducers/timeline.js) | **Shipped** (`absStart` window anchoring, `saveRevision` IDB guard, pinned `main` branch; verified across all 8 sizes in `integrity.mjs`) | All eight cases in §4.1 restore exact entry order, or clearly explain why full history is required. |
| 2. Protect intent | [Delta policies](../src/engine/turn/delta-policies.js), [delta handling](../src/engine/turn/resolve-delta.js), [offers model](../src/model/world/offers.js) | **Partial** (speech-act & transformation defense shipped; `schema-gate.js` whitelist for `offer`/`offers` and prompt injection still open — see §3) | Questions, refusals and unrelated actions pass §4.2 and §4.3 without granting effects. |
| 3. Settle a turn once | [Commit](../src/engine/turn/commit.js) and [reply parser](../src/model/narration/delta.js) | **Shipped** (canonical delimiter precedence, single-settlement gold, reconciled arrival `sceneMeta`, expandable receipts) | Repeated and conflicting representations cannot double-pay. Arrival time agrees across page, recap and save. |
| 4. Recover from failures | [Client requests](../src/services/ai-config.js), [narration](../src/services/ai-narrate.js), [gateway](../server/text-gateway.mjs) | **Shipped** (`ProviderError`, `35s`/`75s` bounds, immediate stop on `400`, provider skip on `401`/`402`, 12s slow notice with abort-on-local-outcome) | Abort and route reset still work. Malformed requests fail once. Late work passes §5.4. |
| 5. Play the revised job | [Guided scenario](../src/engine/dock-clerk-adventure.js) and [browser test](../scripts/ui-guided.py) | **Partial** (quay day-work shift & escaped-newline fix shipped; live Playwright run and `worldOffers` emission from guided adventure still open) | Both taking the job and walking away produce coherent playable evenings. |

**Current verified baseline (25 December 2026):** `npm run lint` passes (`292` source files, largest `src/services/spellbook.js` at `499/500`), `npm run verify` `60/60`, `npm run verify:boost` passing, `npm run verify:deep` `50/50` (including `scripts/suites/evolution/integrity.mjs`), `npm run verify:modules` `226/226`, `npm run replay` deterministic (`seed=4242, finalHash=cd8d8e67` with explicit outcome assertions), `npm run test:model` passing, `npm run build` succeeds (`GameScreen` chunk reduced from `506 kB` to `383 kB` via lazy-loaded overlays and `GamemasterComposer`, zero chunk-size warnings).


**The core experience** is a conversation with a world that remembers what happened. A new player should be able to start immediately, learn where they are, decide what matters and type anything. The rules explain consequences. The reader stays available even if the hero dies, the narrator times out or the image server is offline.

## 1. Run the game

Use a Node version supported by the installed Vite 8 release. From PowerShell in the repository root, install once and start Vite.

~~~powershell
npm.cmd ci
npm.cmd run dev
~~~

Open the local URL Vite prints, normally http://localhost:5173. Saves belong to the browser profile and origin. Changing between localhost and 127.0.0.1 or changing ports can make existing adventures appear missing.

| Goal | How |
| --- | --- |
| Play immediately | Choose Player mode for Mira, a Kitsune Mage at Aurelia Crossing. An unreachable narrator can lead to the offline guided mystery. |
| Make a hero | Choose Create character. Fill only the fields you care about. Reroll blanks before starting. |
| Run a game | Choose Gamemaster mode. The AI plays the hero. The optional writer suggests editable scenes. Keep the GM's own edits when an older request finishes. |
| Resume | Continue opens the latest save. Load lists adventures by hero, role and time. Home should work before the first turn. |
| Configure hosted text | Run `npm.cmd run setup:text` for OpenUncensored and `npm.cmd run setup:commandcode` for Command Code. Restart Vite after changes. Hosted calls can cost credits. |
| Enable local art | On the Windows setup, review `scripts/setup-comfy.ps1` before first install. Run `npm.cmd run setup:comfy` if required, then `npm.cmd run comfy` in a second terminal. The Vite proxy maps `/comfy` to `127.0.0.1:8188`. Confirmed local `C:\ComfyUI` inventory: `novaFurryXL_ilV180A.safetensors`, `4x-UltraSharp.safetensors`, `4x-AnimeSharp.safetensors`, `ComfyUI-GGUF`, `0` LoRAs. |
| Diagnose integrations | `npm.cmd run bench:local` checks configuration and local rendering readiness. It cannot prove a hosted key works, measure narrative quality or confirm a finished picture. |

Keep provider keys out of browser bundles, saves, screenshots, test fixtures and logs. The Windows configuration uses the user profile and DPAPI. The gateway runs in Node. A static copy of `dist` alone does not provide its API.

## 2. Follow one decision through the game

Suppose the player clicks a choice to examine a sealed crate. The label, skill and odds on the button should match the check the engine resolves. If the player stops generation, the next page must still show the unopened crate.

| Stage | Current entry points | Responsibility |
| --- | --- | --- |
| Intent | `src/services/action-spec.js`, `src/presenters/composer`, `src/presenters/game/useCommandRouter.js` | Interpret text, shortcuts and structured choices. Route local commands separately from narrated actions. |
| Prepare | `src/engine/turn/prepare.js` and `rolls.js` | Derive the draft from committed state. Stage resource costs, checks, travel and combat results. |
| Describe | `src/presenters/game/useTurnRunner.js`, `src/services/ai-narrate.js` | Choose guided resolution or a hosted reply. Publish provisional text and ignore callbacks from a superseded generation. |
| Validate | `src/model/narration`, `src/engine/turn/resolve-delta.js`, `transformation.js` and `rewards.js` | Parse proposed updates, apply game rules and settle eligible effects. A readable sentence is insufficient evidence to authorize a reward. |
| Commit | `src/engine/turn/commit.js`, `src/context/reducer.js` | Build the resulting state and publish `COMMIT_TURN_STATE`. Record scene details for historical pages and update the recap. |
| Present and persist | `src/presenters/reader`, `src/presenters/art`, `src/presenters/game/useSessionEffects.js` | Show the result, request optional art and schedule persistence. The story must remain usable without media. |

This describes narrated player turns. Renaming, item management, oracle questions, practice rolls, GM drafts and some recovery actions follow other paths. Review each path when changing cancellation or save semantics.

### Model, view and presenter boundaries

- **Model.** `src/model` holds character creation, choices, economy, world rules and narration data. `src/engine` orchestrates domain rules. `src/context/reducers` applies events. Keep React and UI dependencies out of these layers.
- **Presenter.** Hooks in `src/presenters` translate intent into operations and expose display state. Use `usePanels` for overlay state, `useTimeline` for history operations and `useGamemaster` for GM control. Keep render imports out.
- **View.** `src/views` renders feature sections. `src/components` still includes shared controls and screen coordinators. `src/styles` groups styles by feature. Make the reader work with keyboard, touch and both themes.
- **Infrastructure.** `src/infrastructure` contains save schemas and restoration, ComfyUI workflows, media requests and speech. `server` handles credentials and hosted requests. `src/services` still contains both active logic and compatibility exports. Trace callers before moving or removing a service.
- **Dependency discipline.** The source limit is 500 physical lines including comments and whitespace. Split by responsibility before the limit. Prefer a feature's direct imports internally. Keep a compatibility export only when it has callers. Avoid moving a long list of unrelated parameters into one opaque object.

### Provider and storage behavior

`src/services/text-providers.js` defines the default story sequence. `requestStory` in `src/services/ai-narrate.js` begins at the first route for every new message. The array order in the settings catalog differs from the retry order.

| Attempt | Provider | Model ID |
| --- | --- | --- |
| 1 | Command Code | `deepseek/deepseek-v4-flash` |
| 2 | OpenUncensored | `deepseek-v4.1-flash-1214-uncensored` |
| 3 | OpenUncensored | `glm-5.3-flash-uncensored` |
| 4 | OpenUncensored | `deepseek-v4.1-flash-1017-uncensored` |
| 5 | OpenUncensored | `deepseek-v4.1-flash-0910-uncensored` |

The gateway selects the upstream by validated model. Inventory and tip endpoints use separate short requests. A custom utility endpoint must never receive the story transcript. The first story route can receive narrative context even though it shares the utility model. Check this distinction when changing privacy settings.

`src/services/storage.js` packs game state. Normal saves write a local copy and start an asynchronous IndexedDB mirror. Compact local records can retain only the last 300 or 80 **entries**, which may cover fewer turns. `saveAsync` awaits the mirror and checks the local fallback if persistence fails. `loadAsync` compares timestamps. The restore path repairs legacy identities. Keep save keys, role, speaker, identity and historical page metadata compatible.

## 3. What the audit found

### Original audit findings & Pass 1–2 status

| Priority | Evidence in the original audit | Status / Decision |
| --- | --- | --- |
| First | `resolve-delta.js` used words such as “agree” and “deal” to infer acceptance. | **Fixed** via `src/engine/turn/delta-policies.js` (`classifyPlayerSpeechAct`, `stripQuotedSpeech`). |
| First | `changeAllowed` included broad verbs like “use” and `EMBRACE_RE` matched “accept” and “drink”. | **Fixed** via `isTransformationExposureAllowed` and hardened `evaluateTransformationDefense`. |
| First | `commit.js` added narration and scene metadata before `resolveDelta` finished. | **Fixed** — arrival `sceneMeta` (with `fromDay`/`fromLocation`) and expandable `receipts` reconcile post-resolution. |
| First | `Store.save` caught failed background mirrors silently and unanchored patches broke compact undo. | **Fixed** — `absStart` window anchoring, `saveRevision` IDB guard, `arcane-persist-status` pill, and pinned `main` branch. |
| Next | Five successive 60-second client timeouts could consume ~5 minutes. | **Fixed** — `35s` per-route / `75s` total budget, immediate stop on `400`, provider skip on `401`/`402`, 12s slow notice. |
| Next | `useTurnRunner` classified some errors by matching English message fragments. | **Fixed** — typed `ProviderError` codes end-to-end from `server/text-gateway.mjs` to `useTurnRunner.js`. |
| Next | `scripts/replay-campaign.mjs` only compared two runs without outcome assertions. | **Fixed** — explicit final-state assertions (`turn`, `location`, `gold`, `form`, quest, bounty ID) added. |

### Newly audited seams (Pass 3 priority queue)

| Priority | Evidence in the current checkout | Player impact & next action |
| --- | --- | --- |
| First | `src/services/schema-gate.js` does not whitelist `offer` / `offers` in `sanitizeStateDelta`. | AI-emitted offers are stripped before `delta.js` receives them. Add bounded `offer` / `offers` sanitization. |
| First | `worldOffers` is not yet emitted by `src/engine/dock-clerk-adventure.js` or summarized in `buildVolatileTurnState` (`src/services/ai-prompt.js`). | Guided play and hosted prompts cannot yet read the structured offer lifecycle automatically. Wire both sides. |
| Next | `PIN_CLUE` / `UNPIN_CLUE` exist in `src/context/reducers/world.js` and `UnifiedDrawer.jsx`, but `NarrativeEntryRow.jsx` / `useReader.js` have no pin button yet. | Players cannot bookmark clues directly while reading a scene. Add a one-click `Pin` toggle on narration rows. |
| Next | `src/presenters/game/useCommandRouter.js` (342 lines) still couples read-only queries, local mutations, shop handling, and narrated turn setup. | Harder to verify which commands are turn-free. Extract `src/presenters/game/localCommands.js`. |
| Next | `useTimeline.js` `replayAction` still calls `prepareTurnDraft` (re-rolling dice) and `handleLoad` lacks an incrementing load-request nonce. | Separate pure **Rewrite Prose** from **Edit Last Action** and guard rapid Slot A/B loads against out-of-order resolution. |
| Next | Four core files are near the 500-line cap: `src/services/spellbook.js` (499), `src/engine/turn/resolve-delta.js` (496), `src/services/db.js` (494), `src/components/GameModals.jsx` (472). | Split by responsibility (see §15.1) before adding new features to avoid churn and regressions. |

## 4. Reproduced failures and controls

**Read this before scheduling more features.** The following results came from in-memory experiments against this checkout on 25 December 2026. They show what the engine accepts when given particular inputs. They do not measure how often a hosted model generates those inputs. No personal campaign, provider key, paid request or live image job was used. No fixes are implied by these results.

### 4.1 Undo after compact storage · fix first

**Player symptom.** A payment disappears from the purse on undo, yet the page that describes it remains. Redo may print the same page twice.

**Reproduction.** Start with 30 gold and N synthetic narration entries named H0 through H(N−1). Commit “I accept the job” with prose “The bell rings.” and a seven-gold delta. This fixture adds two entries. Use `Store._saveLocal`, `Store.load`, then `Store.restore` with the game's story catalog. Use an empty in-memory undo stack to exercise the persisted patch. Dispatch `POP_UNDO_STATE` then `REDO_STATE`. For the lean path throw `QuotaExceededError` on the first storage write only.

| Earlier entries | After commit | Local entries | Last entry after undo | Copies of bell line after redo |
| ---: | ---: | ---: | --- | ---: |
| 15 | 17 | 17 | H14, correct | 1 |
| 298 | 300 | 300 | H297, correct | 1 |
| 299 | 301 | 300 | New player action remains | 1 |
| 300 | 302 | 300 | New narration remains | 2 |
| 997 | 999 | 300 | New narration remains | 2 |
| 77, lean | 79 | 79 | H76, correct | 1 |
| 80, lean | 82 | 80 | New narration remains | 2 |
| 998, lean | 1,000 | 80 | New narration remains | 2 |

In every row undo returned the turn counter to zero and gold to 30. Checking only resources or the number of copies of the final sentence misses the 299-entry failure. This experiment forced the local-copy path. It does not establish a failure when the full IndexedDB record wins.

**Cause.** `src/services/patch-undo.js` expresses an append reversal as a prefix length and a replacement tail. `compactStateForLocal` removes a prefix of history but preserves patch coordinates from the full array. `src/context/reducers/timeline.js` applies the old offset to the shorter array. For 300 earlier entries the inverse asks for the first 300 of the 300 remaining rows. It removes nothing. Redo appends both rows again.

**Repair in two releases.** Ship the guard in step 1 first. Ship steps 2–4 together once migration tests pass.

1. On restore, identify whether a patch and its base describe the same history window. When that cannot be established, preserve all readable pages and request the full record before undo, redo, fork or regeneration. Disable only the unsafe history operation. Keep chat, inspection and export available. Never silently treat a truncated transcript as proof of the earlier world state.
2. Persist a window descriptor with a stable first entry ID, last entry ID, absolute start, revision and branch. Give patches explicit before and after anchors. Translate offsets once, at read time, only for a matching base. Require the complete affected range. A patch crossing the missing prefix needs a full checkpoint.
3. For an append at absolute row 300 in a window starting at 2, the local cut is 298. In a window starting at 1 it is 299. Derive the cut from the entry position, never from the turn number. Do not subtract the lifetime archive count from an index recorded relative to an already compacted window.
4. Save the original copy before migration. Reopen, undo, redo, append another action, save again and repeat. Assert exact ordered entry IDs, text, actor, day, resources, receipts and branch. Include a second compaction and a case where one action generates five entries.

**Related fallback.** `buildRegenBaseState` in `src/presenters/game/useTimeline.js` falls back to slicing history and decrementing the turn when neither a matching inverse nor an earlier snapshot is available. That path retains the current inventory, location and other consequences. Test a paid ferry after loading a record without patches. Offer to continue from arrival or restore an earlier checkpoint instead of charging the crossing twice. This is a separate code-review risk, not a measured result in the table.

### 4.2 Intent and reward tests · accepted effects

Use a fresh non-guided human Mage at Aurelia Crossing with 18 HP and 30 gold. Set seed 4242, natural roll 15 and `skipDirector: true`. Prepare the player command and commit “The bell rings.” followed by `<<<ARCANE_STATE_DELTA>>>` and the following JSON. The neutral prose isolates structured changes from prose inference.

~~~json
{"quests":[{"title":"Red Seal","status":"active","detail":"Carry it"}],"gold":7}
~~~

| Player input | Active quests | Final gold | Desired interpretation |
| --- | ---: | ---: | --- |
| Ask about the job | 0 | 30 | Inquiry, correct |
| What is the deal? | 1 | 37 | Ask for terms |
| I do not accept this job | 1 | 37 | Refuse |
| How much does it pay? | 0 | 37 | Ask the price |
| I politely decline | 0 | 37 | Refuse without payment |
| I ask if I can take this job | 1 | 37 | Ask whether eligible |
| I accept the job | 1 | 37 | Accept only an existing offer. Pay only an agreed advance. |

**Different failures need different rules.** Adding “deal” to the small-talk list cannot solve both authorization and accounting. Treat a promise, a transfer and a change of scene as three decisions. Each needs its own source. The next table uses independent starting states and changes only the proposed payload.

| Action | Injected proposal | Observed result |
| --- | --- | --- |
| hello | Subtract seven gold | 23 gold. Repeating the turn left 16. |
| hello | Grant 50 XP | XP remained zero, a useful control. |
| hello | Move to Vespera Port | Current location changed to Vespera Port. |
| hello | Mark the unknown Red Seal contract completed | Completed quest count became one. |
| hello | Advance to night | Time changed from morning to night. |
| hello | Common loot worth 20 gold | Gold stayed at 30, a useful control. |
| I collect the purse | Top-level gold 7 and common loot with gold 7 | 44 gold and an unidentified item. Repeating left 58 gold. |
| I collect the purse | Top-level gold 7 and resource gold 7 | 37 gold. Identical normalized updates were deduplicated. |

The two payment channels can describe one purse or two legitimate transfers. Amount equality cannot distinguish them. A receipt should identify the source, such as owed wages versus recovered property. With one source and two descriptions, pay once. With two valid sources worth seven each, pay fourteen and show both.

### 4.3 Body changes and clocks

- **End-to-end turn.** With only `characterForm: "Fox"` proposed, “I use my lantern” and “I drink water” changed the human hero into a fox. “I look around” and “I accept the job” alone left the form unchanged. These controls matter because entering the transformation policy and waiving a defense are separate decisions.
- **Defense helper in isolation.** Invoke `evaluateTransformationDefense` with Fox, a required save and a fixed random source returning 0.99. “I resist” and “I take the contract” rolled a natural 20 and resisted. “I do not accept this curse”, “I accept the job” and “I drink water” applied the form without a roll. The helper is overbroad even when the outer gate sometimes prevents the call.
- **Dawn.** Begin at night on day 3. “Wait until dawn” with a morning delta produced day 4 in state and day 3 morning in the narration's `sceneMeta`. Save both departure and arrival metadata if a passage spans a boundary. Label the page by arrival, preserve departure in the journey log and refresh the recap from that same result.

### 4.4 Transport success and usable replies

`readNarration` checks delivery. `parseStateBlock` checks the state suffix. `commitTurnDraft` can complete a turn even when that suffix is incomplete. Exercise all three separately.

| Synthetic provider response | Observed result | Proposed recovery |
| --- | --- | --- |
| Text chunk followed by end of connection, no stop marker | Rejected as interrupted | Clear the provisional paragraph and keep the draft. |
| Text chunk plus `[DONE]` | Accepted | For a descriptive action with no required updates, commit once. |
| Only `[DONE]` | Rejected as empty | Offer retry or local outcome. |
| Prose, delimiter, unfinished `{"gold":` and `[DONE]` | Parser flagged truncation. Commit advanced to turn 1 with 30 gold. | For a purchase or reward, reconcile against known terms before publishing. |
| Fenced JSON gold 7 and delimited gold 7 | 37 gold | Keep one canonical representation. |
| Fenced JSON gold 9 and delimited gold 7 | 46 gold | Report conflicting versions of the same effect. Never sum them automatically. |

Prefer the delimited format for new hosted replies. Keep legacy parsing for old adapters with no canonical block. A malformed canonical block should not silently authorize a conflicting legacy value. If only flavor text is missing, use a localized sentence built from verified events. If an outcome itself is missing, keep the draft recoverable.

### 4.5 Branch retention

Starting from five committed turns, dispatch six successive forks targeting turn 4 with distinct IDs. Branch counts were 2, 3, 4, 5, 6, 6. The original `main` branch was absent after the sixth fork. This is the reducer's retention policy. The experiment bypasses UI availability checks. On quota fallback the lean copy also clears branch snapshots while retaining labels.

Show the player which branch will be retired before reaching the cap. Pin the original by default, display the last restorable turn and let the player archive a branch or keep playing on the current one. A branch label with a missing snapshot should say “Needs full save” and offer recovery. Never imply that a visible label guarantees a playable snapshot.

### 4.6 Cost and fallback behavior

I replaced `fetch` in an isolated Node process and called `requestStory`. Four simulated 503 responses followed by success produced the five model IDs in the order shown in section 2. A new successful message immediately used Command Code again. Aborting during the first request produced exactly one attempt. Repeating the same HTTP 400 error, however, produced **five attempts**. These are client request counts. The gateway may reject requests before they reach a paid service.

Keep the successful reset and abort behavior. Preserve machine-readable error codes across `server/text-gateway.mjs` and `src/services/ai-config.js` instead of inferring the next step from translated display text. A gateway rejection for malformed input should end the chain after one request. A model-specific unsupported parameter can instead trigger a validated alternate request. A provider-wide exhausted balance should skip that provider for this message only. Do not equate missing usage data with zero cost.

## 5. Proposed design for the next implementation

### 5.1 Who can change what?

A command expresses intent, the world supplies evidence and the engine applies consequences. The narrator can invent a convincing reason for a delay or describe a character's hesitation. It should have to point to a real transfer, travel edge or hazard before changing durable state.

| Operation | Minimum evidence | When evidence is absent |
| --- | --- | --- |
| Read, recall, inspect | A visible subject or historical page | Say what remains unknown. No clock, roll or encounter. |
| Talk | Speaker present or an established communication channel | Offer to leave a message or locate them. Never teleport the hero. |
| Accept work | One open offer, a matching target and affirmative intent | Record interest or ask which offer. Preserve all balances. |
| Pay or receive | A priced transaction, known payer, recipient and unique cause | Display the price or promised reward only. |
| Complete work | Active contract with satisfied objective evidence or an explicit authored exception | Preserve the clue. Do not backfill an entire contract. |
| Travel | Reachable destination and selected route, or a previously established involuntary cause | Describe the route, its risks and any missing requirement. |
| Change form | Identified exposure, resolved defense or a deliberate choice about that exposure | Keep the prior form and appearance. A warning can remain in the scene. |
| Advance time | Elapsed duration from the action or a scheduled world event | Keep the current clock. A remark about last night cannot set the clock. |
| Rename | Explicit name edit applying to the hero | Store nicknames as speaker-specific aliases where appropriate. |
| Award XP or loot | Eligible achievement or settled encounter keyed by source | Ignore duplicate suggestions and preserve the original receipt. |

### 5.2 One worked transaction

The following IDs are examples of a proposed contract. They are absent from old saves. An employer has offered twelve gold, two in advance and ten on delivery. The hero says “I'll take the delivery, but I'm not opening that case.”

~~~json
{
  "base": {"campaign":"quay","branch":"main","revision":41},
  "intent": {"verb":"accept","target":"offer-17","excluded":["open-case"]},
  "evidence": ["offer-17:open","employer:present","terms-v2"],
  "effects": [
    {"kind":"accepted","offer":"offer-17","terms":"terms-v2"},
    {"kind":"transfer","from":"guild","to":"hero","gold":2,"cause":"offer-17:advance"}
  ]
}
~~~

Starting at 30, the hero ends at 32 with ten still owed. The case stays sealed. A second copy of the proposed advance has no effect, even on a later turn. A legitimate two-gold refund has another cause and can settle independently. A later branch inherits the advance only if its fork point follows acceptance.

Use the existing reducer events and claimed-reward records underneath this representation. Keep one record of the accepted terms so a later price change cannot rewrite a promise. Scope entitlement IDs to the campaign and fork ancestry. A provider attempt ID or current turn cannot establish that an obligation is new.

**Order of operations**

1. Read the committed revision and resolve names to visible IDs. Split the sentence into action, conditions and exclusions. Track the clause each negation modifies.
2. Resolve mechanics once. Keep rolled values, prices and the selected travel edge attached to this draft. Reserve nothing in committed state.
3. Give the writer a compact list of results it must respect and a separate list of details it may invent. Treat every returned delta as a proposal with a source.
4. Normalize compatibility formats, reject conflicts, validate prerequisites and compute a single event list. Apply it to a new state. Create the page, receipt and recap from the result.
5. Immediately before publishing, compare the campaign, branch and base revision with the active game. Ignore a late result on a different branch. For a changed same-branch world, preserve the command and explain what changed.
6. Publish one commit. Start persistence, speech and media from that commit. A failed portrait must never reissue wages or repeat the story request.

### 5.3 Distinguish retry, edit, regenerate and undo

| Player action | Proposed starting point | Reuse | Never do |
| --- | --- | --- | --- |
| Stop | Current committed page | Original command for editing | Install partial effects or advance to the next provider. |
| Retry same dice | Valid retained draft | Checks, enemy intent, costs and destination | Invoke the director again. |
| Quick local outcome | Same valid draft | Same consequences and known facts | Manufacture an alternate win. |
| Rewrite the prose | Already committed result | All receipts, facts and scene metadata | Touch resources, clocks or RNG. |
| Edit the last action | Verified pre-action checkpoint | Only evidence valid before the old action | Leave the old reward in place. |
| Undo and fork | Verified earlier revision | History and visible facts up to that revision | Leak ending knowledge or future illustrations. |

Today `useTimeline.replayAction` prepares another draft and passes `skipDirector: !editing`. Skipping a new director event does not reconstruct the original decision or roll. Give prose rewriting a separate operation. Keep same-dice recovery available only while its draft still matches the active revision.

### 5.4 Races worth automating

Use deferred promises so tests control completion order. Resolve B before A, then repeat in normal order. Avoid timing-dependent sleeps. Assert the visible outcome and persisted record after reload.

| Interleaving | Existing protection or concern | Required assertion |
| --- | --- | --- |
| Narrator A streams, Stop, B begins, A resolves | Turn generation is checked in `useTurnRunner`. | B remains active. A cannot clear B's spinner, change history or trigger media. |
| Load slot A, request slot B, B finishes first | `useTimeline` checks the save generation and open modal. | Only the intended slot becomes active. Test A finishing first too and define whether the most recent click wins. |
| GM submits a scene, AI player fails, retry | `useGamemaster` adds the GM narration before requesting the player response. | Exactly one human scene and one eventual AI action. Preserve the human scene across retry. |
| Writer starts, GM edits, late writer responds | Writer generation and the dirty input flag are separate. | Human text and caret survive. Keep generated suggestions outside the composer. |
| Portrait returns after identity change | `useRenderQueue` checks save generation and portrait signature. | Reject obsolete art even if network delivery preceded the identity change but blob storage finished later. |
| Scene paint starts on A, fork B reaches the same turn number | Stored scene records include turn and location. Those values may coincide. | Attach art to a stable page and branch. Retain the old painting only on its original page. |
| Speech A ends after page B starts speaking | Reader tracks a speaking key. | A's callback cannot silence B or mark B finished. |
| Autosave A starts, newer B succeeds, older A finishes | Timestamp selection alone cannot prevent an earlier write replacing a newer one. | Compare revisions inside the write transaction and read B after reopening. |

## 6. First milestone · One believable job

Use the existing Dock Clerk adventure in `src/engine/dock-clerk-adventure.js` as a repeatable reference. Keep old guided saves playable. Introduce the revised opening under a new adventure revision. Run the same decisions against both a scripted guide and mocked hosted replies.

### A sample opening to test

> The innkeeper turns your key over on the counter. “I can hold the room until the evening bell.” You count the coins in your palm again. Three short.
>
> At the quay, most of the notices offer two silver for a full day unloading salt. One pays twelve for carrying a sealed case across the river. Someone has crossed out the line for the previous carrier's name. The ink is still wet.
>
> Across the lane a ferryman is scraping red wax from his oar. A matching smear covers the bottom corner of the notice.

This example assumes the chosen origin really is short on rent, local currency supports silver and the prices exist in state. Otherwise use a different motive or render prices in the game's actual units. A wealthy hero could recognize a missing friend's handwriting. A player can walk away, wait for the ferryman or find ordinary work.

| Beat | What the player can discover | What changes |
| --- | --- | --- |
| Need | Room price, funds and deadline | Introduce one verifiable problem. Never deduct rent for reading. |
| Search | Ordinary and suspicious work, different costs and risks | Reading reveals an offer. Asking about pay reveals terms. Neither starts the quest. |
| Investigation | The ferryman witnessed an empty boat return. The clerk has a manifest. A broken seal lies at the landing. | Each witness knows only their part. Any two clues can identify the destination. |
| Commitment | Accept, negotiate, report the employer, follow the trail independently or decline | Record the offer ID and terms on acceptance. Following the trail can progress the mystery independently. |
| Journey | A watched bridge, a longer towpath or a paid ferry | Show meaningful tradeoffs. Existing threats can lead to trouble. Calm conversation never manufactures an ambush. |
| Hazard | Warm wax, a warning on the latch and an escape route | Allow inspection, tools, withdrawal or deliberate exposure. Resolve resistance before describing a lasting change. |
| Consequence | The hero notices a sensory or physical difference. Equipment or movement may feel different. | Use the actual body and prior form. Give the player space to react, seek help, conceal the change or explore it. |
| Return | Confront the employer, help the clerk, claim agreed pay or keep evidence | Pay each entitlement once. Carry witness knowledge and promises into later meetings. |

**Writing rule.** Spend words on what changed. A tense discovery can use three to five short paragraphs. A price question may need one sentence. Lead with the answer to the player's action, include one concrete reaction, then leave a decision open. Avoid recapping the entire setting, announcing mechanics in dialogue or inventing the player's feelings. A new sound reaching a previously human ear matters. Another pair of fox ears on an unchanged Kitsune needs an explanation.

### A playable conversation with consequences

Give the ferryman one motive, one limit and a distinct way of speaking. He wants his boat back before the tide turns. He saw the return crossing but never saw inside the case. He answers in terms of tide, weight and distance. The clerk worries about signing a false manifest and notices names, stamps and dates. Neither needs to deliver the whole plot.

| Player | Possible reply | What becomes true |
| --- | --- | --- |
| “Morning.” | “Mind the plank. It rolls.” He sets his boot on the loose end until you're across. | The ferryman has met the hero. No contract, gift or compulsory hook. |
| “That's an awful lot of wax for an oar.” | He stops scraping. “Boat came back light. Sat two fingers higher than when I sent her out.” | The hero learns the boat's load changed. The identity of the missing passenger remains unknown. |
| “Did you see who took the case?” | “Couldn't see past the fog. Heard the chain at the north landing, though.” | The north landing becomes a lead. The witness cannot name a culprit. |
| “So you did it.” | “If I had twelve gold to spare, would I be mending this with bootlace?” He pulls the oar out of reach. | Record the accusation if heard. The witness can refuse further questions. No instant combat. |
| “Forget it. I'll unload salt.” | The foreman slides a pair of cracked gloves along the bench. “Stack against the dry wall. I pay at the bell.” | Begin ordinary work only if still available. Treat borrowed gloves as borrowed. The rival job may progress offstage. |

If the player later returns, vary the reply according to the last encounter. An accused ferryman might point to the landing without speaking. One whose boat the hero helped repair might offer a crossing. Neither fact proves who took the case. Keep the alternative job playable to completion even if the player never investigates the mystery.

### What the narrator should remember

`sceneFocus` in `src/services/ai-narrate.js` already recognizes short replies and retrieves older prose by word overlap. Its search starts with the latest 400 history entries. The recent-message budget is measured in characters. Important facts can therefore disappear from the prompt earlier than a player expects. Keep a small durable record of unresolved decisions and retrieve by subject before relying on word overlap.

| Fact | Visibility | Update rule |
| --- | --- | --- |
| The case contains a broken ward | Private until discovered | A witness who only saw the box cannot reveal the ward. |
| The ferryman heard the north chain | Ferryman, then hero if told | Record the speaker and scene. Preserve it as testimony even if false. |
| The clerk claims no departure was logged | People present for that statement | A later manifest can contradict the claim without rewriting the conversation. |
| The employer owes ten gold | Parties to the accepted agreement | Read the terms and settled payments from the engine. A summary cannot alter debt. |
| The hero asked the clerk to use “Cinder” | Clerk and anyone who heard the request | Resolve whether this was a local alias or an explicit global rename. Preserve old quotes. |

**Prompt assembly order.** Begin with the current action and the result of its checks. Add the previous direct question and its speaker, current place and time, active body and capabilities, involved people and obligations, then at most one useful older exchange. Reserve room for the reply. Drop repeated scenery and unrelated lore before cutting a refusal, an unresolved promise or the target of “yes”. Never insert hidden truth in a section that can be quoted by a witness.

**Example of disambiguation.** If the clerk asks “Do you want me to read you the terms?” then “yes” authorizes reading only. If the clerk offers both a ferry ticket and a contract, “yes” should elicit “The ticket, the work, or both?” No time passes during clarification. If the quoted statement was “Rusk said yes”, the speaker is reporting Rusk's choice. Do not bind the hero.

### Write the body's reaction without deciding the hero's feelings

For a previously human hero after an established, failed defense, the scene might read as follows.

> The latch snaps back. You hear it twice. First from the box in your hands, then from a point impossibly high above your left temple.
>
> A drop of rain hits the same spot. Something flicks under your hood and throws the water off. When you reach up, the edge of a narrow ear folds against your palm. You can feel the seam of your glove from both sides.
>
> The clerk has stopped halfway down the steps. “Can you hear the bell under the quay?” His lips barely move. Beneath the boards, a small brass note sounds again.

If the hero already has fox ears, keep the old anatomy and show only a newly established change, such as hearing the submerged bell. If the defense succeeded, leave the body untouched and let the bell vibrate through the latch. A feral hero with no gloves needs a different physical cue. A player who immediately asks for a cure should get an answer about help, cost or uncertainty before the story introduces another danger.

### Keep the world moving fairly

- Give the employer a departure deadline and the ferryman a tide schedule. Advance them only through established elapsed time. Inspecting the warning twice cannot make a boat leave.
- When a lead disappears, preserve the consequence. A departed witness leaves an empty berth, a crew list or a dockworker with partial knowledge. Do not teleport the witness back or grant the answer.
- When the character refuses the employer, record the refusal and the reason if offered. A different NPC can mention the same incident only after learning about it. A changed offer needs a concrete reason, such as a second missing courier.
- Let a failed check change cost, position or certainty. A failed search might locate the manifest after the gate closes. Keep both the clue and the missed departure in memory.
- Use one threat at a time in ordinary scenes. When the character eats, sleeps or speaks with a friend, allow a complete quiet beat. A scheduled danger can arrive only if the story has established its cause and timing.

### Implementation sequence

1. **Classify the request once.** Extend the existing action specification with an intent, target ID and optional offer or hazard ID. Parse uncertainty, questions, negation and quotations before treating an action as binding. Preserve the player's original words. Displayed choices and number keys carry the same specification. Ambiguous instructions may ask for clarification in the story without spending a turn.
2. **Track offers explicitly.** Use proposed states `heard → offered → accepted → fulfilled → paid` with separate decline and expiry paths. Keep the payer, terms, source and prerequisites. An NPC can describe work without being able to hire the player. A genuine gift needs a reason and a unique transfer ID.
3. **Record exposure separately.** A proposed hazard records source, trigger, warning, possible defense and resulting change. Drinking water or accepting wages cannot satisfy the trigger on a sealed case. Test voluntary acceptance and a resisted involuntary hazard separately.
4. **Build one outcome.** Resolve facts before presenting the final page. Derive a compact receipt from committed events, including source, quantity and reason. If prose contradicts rejected updates, replace only the conflicting beat with a grounded local sentence or present a recoverable draft. Never roll again to fix the wording.
5. **Leave a memory.** Store who saw the event and what each participant actually learned. Derive the player's recap from visible facts. An unseen employer cannot instantly know what happened inside the warehouse.

### Regression cases to write first

| Input or interruption | Injected complication | Required result |
| --- | --- | --- |
| “What is the deal?” | Narrator proposes an active quest and a coin gift | Terms only. No new quest, money or item. |
| “I don't accept. Who signed this?” | A previous line mentions a curse | No acceptance or voluntary change. The witness answers only if informed. |
| “I accept the job, but leave the case shut.” | Narrator proposes a new form | Only that job becomes active. Body, portrait signature and inventory remain unchanged. |
| “I use my lantern to read the warning.” | A hazard is present | Reading reveals the warning. No exposure. |
| “I open it with tongs.” | The tool was sold yesterday | Acknowledge the missing tool and allow a different approach. No fictional tool is created. |
| Stop at the first streamed word, then retry | Travel, spell cost and check share a draft | Stopping commits nothing. Same-dice retry preserves the original roll. Successful replay charges once. |
| Return for pay, reload and return again | Item and gold appear in both prose and structured updates | One receipt, one payment and one completed contract. |

## 7. Second milestone · Keep the conversation open

### Reader and controls

- Keep location, current prose and the composer visible first. Put rarely used rules and panels behind Tools. Offer a default reading preset and a compact mobile preset. Keep model IDs, render dimensions and diagnostics in advanced settings.
- Give **Inspect** a read-only path. Selecting a person, place or item opens just that subject, known facts, last encounter and relevant actions. “What do I know about this seal?” uses visible memory. “Ask the clerk about the seal” is a world action. Label the difference before sending.
- Show a receipt directly under the affected paragraph. “Received 12 gold from the guild · contract paid” should open the transaction details. Reopening the page must never grant the reward again. Screen readers should announce the receipt once.
- Treat old pages as records. Preserve the scene, weather and names as they appeared then. Offer return to latest or an explicit branch. Keep historical choices inert while allowing inspection and copying.
- Improve speech through `src/infrastructure/media/speech.js` and `src/services/tts-local.js`. Read committed prose once, skip tags and controls, preserve paragraph pauses, and stop on page change, load or cancellation. If a selected voice disappears, offer an available voice without interrupting play.

### Combat and death

Default to story combat. Describe a threat through an observable action, such as a bow drawn toward the door. Give an opening to intervene, bargain, flee or act freely. Keep initiative, modifiers and tactical detail expandable. Resolve the player's strike before any surviving enemy response. A defeated enemy cannot retaliate.

Keep the inline recovery flow in `src/components/DeathSaves.jsx`. Each roll should produce a specific beat that reflects the last injury, terrain or nearby ally. Three failures establish death in the fiction. Preserve history, typing, saves and voluntary continuation. Let the player describe an aftermath, change viewpoint or seek a return. Record a resurrection only when the story establishes it.

**Exit test.** At 320×740, 390×844 and desktop width, finish a fight, inspect the last injury, hear the final paragraph, type after death, reload and continue. No modal covers the conversation. Inspecting, listening and opening the map do not advance time, rolls, threats or balances.

### Atlas and art

Keep world coordinates stable. In `src/presenters/atlas` use one camera transform for terrain, roads, borders, city limits, labels, hit testing and the hero marker. Separate world scale from the local encounter view. Show “You are here”, district, nearest exit and visible travel costs. Center restores orientation after zooming. A generated background can decorate the terrain but cannot move cities or create roads.

Use the same identity snapshot for portrait and scene. Include hero ID, identity revision, current anatomy, coat and body preference in render matching. A feral quadruped should remain a quadruped in both views. Reject stale images after renaming, transformation, a branch switch or a load. An unavailable ComfyUI service should leave the last valid image in place and expose a retry reason.

**Exit test.** Pinch around a landmark, pan, resize, center and reload. The same point stays under the cursor during zoom and the marker remains inside the correct boundary. Queue a feral portrait, change form and resolve the old request last. Compare prompt inputs automatically and inspect actual rendered anatomy separately.

## 8. Reliability work to ship alongside the first two milestones

### Protect long adventures first

1. Build fixtures with 79, 80, 81, 299, 300, 301 and 1,000 history entries. Include a renamed hero, a pre-revision save, a journal clue, a spent reward, a GM draft and a fork. Verify which fields are intended to survive before adding new persistence.
2. Simulate quota exhaustion, a blocked database, a failed background write, two tabs and an older asynchronous write finishing last. Compare slot, campaign ID, revision, full count, first and last entry IDs and last committed turn.
3. Give saves a monotonically increasing revision per campaign and branch. Keep a last-known-good full record until the replacement is readable. Distinguish “saving”, “saved”, “recent pages only” and “failed”. A degraded save should offer recovery or export before navigating away.
4. If profiling justifies it, store older pages in immutable IndexedDB chunks keyed by campaign, branch and range. Persist the index after writing the chunks. Keep a small current window and fetch earlier pages on demand. Do not silently concatenate divergent branches.
5. Migrate by reading old and new formats, writing the new copy separately and verifying it before switching the pointer. Test repeated restoration for idempotence. Retain the original for rollback until recovery is proven.

### Bound retries and isolate media

Adopt typed outcomes for cancellation, timeout, configuration, refusal, malformed output, rate limiting and network failure. Keep the existing route order. A suggested first experiment is a 45-second interactive budget with an early local option after 10 seconds. Tune with measured latency and allow the player to keep waiting. Do not silently skip a slow but healthy provider based on one sample.

- Retry eligible transport failures with the same draft. Clear provisional text before another route starts. Stop must abort the whole chain. Ignore late responses using campaign, generation and draft identity.
- Do not retry an invalid local request across five providers. Handle authentication failure for one provider separately from a missing network. Respect explicit rate-limit delays. Avoid parallel paid requests.
- Record route name, attempt, duration, outcome and token counts when available. Diagnostics should be local and opt-in. Exclude prompt text, keys, private dialogue and full saves.
- Inject a failure after streaming starts, then success, then start a second message. Assert one commit, no duplicated fragments, one charge to game resources and a return to the first route. Provider billing is separate from in-game costs.
- Keep optional image and speech failures out of narrative retries. Test health, queue submission, completion, image fetch and display as separate stages. A successful health check proves only reachability.

### Reduce coupling where failures cross layers

| Step | Change | Proof before removing old code |
| --- | --- | --- |
| 1 | Extract read-only, local mutation and narrated handlers from `useCommandRouter`. Let each return an explicit result describing costs and intended effects. | Run a command table through typed text, chips and hotkeys. Compare target, check, elapsed time and committed events. |
| 2 | Separate provider response parsing from turn orchestration. Keep one normalizer for guided, local and hosted drafts. | Identical canonical outcomes produce identical receipts and page metadata under each transport. |
| 3 | Move remaining quest, item and hazard decisions from the large delta switch into feature policies. Reuse existing eligibility and transformation helpers. | An event is accepted, rejected with a reason or ignored as a duplicate. Negative fixtures cover every new policy. |
| 4 | Profile the reader, sidebar and atlas while streaming. Subscribe only the live paragraph to transient text. Split contexts only where measured renders justify it. | Capture React render counts before and after the same stream. A text-only chunk should not repaint the map. |
| 5 | Measure initial and lazy chunks on the same production build. Load optional GM tools, advanced settings and art controls when needed. | Compare transferred bytes and time to first usable input on a cold load. Keep offline guided play independent of optional downloads. |

Keep `scripts/check-architecture.mjs` in lint and tests. It checks line counts and selected import boundaries. It does not prove that indirect imports are acyclic or that two modules implement the same rule identically. Add a dependency graph check and a small contract test before deleting an adapter.

## 9. Expansion backlog in dependency order

Introduce one feature at a time through the same job. Each must produce a visible consequence, survive save and restore, and leave an alternative route when the player refuses it.

| Order | Idea | Smallest useful version | Defer until |
| --- | --- | --- | --- |
| 1 | Witnesses and recurring rivals | A spared smuggler recognizes the hero by a witnessed act. He can warn, bargain or avoid them. Travel danger requires a credible sighting and a warning. | Offer IDs, witness knowledge and calm-turn tests exist. |
| 2 | Companion loyalty | A companion remembers one broken promise and raises it at camp. Apology, restitution and departure have different later dialogue. | Memory can distinguish witnessed events from rumor. |
| 3 | Reactive borders | An inspection point responds to a specific warrant, local law or known deed. A sanctuary, advocate or alternate route remains available. | The atlas can preview border costs and the engine checks reachability. |
| 4 | Form-specific play | A scent trail, a narrow gap and a locked latch offer different solutions for different bodies. Pair each advantage with a practical constraint. | Anatomy, equipment and art share one identity revision. |
| 5 | Persistent Rift delve | Prototype two floors and one exit. Save rooms, opened caches and the return point. Expand to six floors with extraction on 2, 4 and 6 only after reload tests pass. | One-time rewards and branch-safe save recovery pass. |
| 6 | Home and craft | Rent the original room, stash one item and use a local ingredient to repair equipment. Move items by ID. | Transfer receipts prevent duplication across inventory and storage. |
| 7 | Long-form chronicle | Pin a clue, search by person or place, resume with a spoiler-safe recap and generate an epilogue from resolved promises. | Historical pages retain stable IDs and visibility rules. |

Keep alternate origins, faction wars, mounts, familiars, content packs and illustrated exports behind these smaller experiments. Prefer a new consequence in a familiar place over another dashboard. Do not put an extra model critique call on every turn without evidence that it improves outcomes enough to justify latency and cost.

## 10. Evaluate the writer

Maintain a small set of synthetic campaign transcripts. Cover an ordinary morning, a job search, a skeptical negotiation, a refusal, a misleading witness, a failed escape, a resisted change, a voluntary change, a renamed hero, a quiet recovery, a death and a return days later.

For each transcript, keep the visible starting facts, private facts, player sentence, expected events, forbidden events and a short description of a good reply. Compare the old and proposed prompt against the same starting state and provider. Shuffle the order for human review. Keep offline fixtures deterministic and run paid comparisons separately.

Score each dimension from 0 to 2. A zero is a contradiction or omission, one is plausible but generic, and two is specific and consistent.

| Dimension | Reviewer question |
| --- | --- |
| Causality | Can I point to the choice, warning or established fact that produced the consequence? |
| Agency | Did the narrator leave the hero's next action and personal commitments to me? |
| Knowledge | Could each speaker know what they said? Did the recap hide unrevealed facts? |
| Continuity | Do name, anatomy, equipment, location and relationships match the committed state? |
| Voice and pace | Did this character answer in a distinctive way with enough detail for this moment? |

Proposed release target for revised prompts is a median of at least 8/10 with no unauthorized rewards, commitments, identity changes or hidden-information leaks. A high writing score cannot compensate for a broken state invariant. Track wait time and provider attempts alongside quality.

## 11. Storytelling, narrative pacing and witness knowledge

### 11.1 Three-layer witness & knowledge graph

Upgrade `npcMemory` from flat strings to structured facts: `{ factId, text, source: 'witnessed'|'told_by_hero'|'rumor'|'deduced', turn, location, witnesses, confidence }`.

- Only facts tagged `witnessed` by an NPC (or explicitly shared via `told_by_hero`) may be spoken in dialogue by that NPC.
- Inject a compact `[NPC DOES NOT KNOW]` line in `buildVolatileTurnState` for active speakers who missed offscreen events (for example, an employer who never entered the bonded warehouse).
- Never let a rumor or hero-side deduction rewrite an eyewitness record; keep contradictory testimony side by side.

### 11.2 Structural beat-pacing tracker

Record a lightweight beat tag per turn (`inquiry`, `clue_found`, `negotiation`, `travel_arrival`, `quiet_rest`, `hazard_warning`, `transformation_onset`, `aftermath`, `conflict`).

- Prevent consecutive repetition of identical mystery beats (the Day 2 Turn 94 failure mode where crates/stones/stairs re-introduce themselves endlessly).
- Guarantee quiet beats stay quiet: waking up, eating, bathing, shopping, and ordinary conversation never spawn ambushes or crisis interruptions.

### 11.3 Independent NPC agendas, limits & attitude evolution

Store `{ goal, limit, mood, trustTrend, lastTurn }` per named NPC so characters act out of credible self-interest (tide schedules, fear of signing false manifests, debts, guild loyalty) rather than defaulting to hostility or instant compliance.

### 11.4 Slow-burn transformation arcs & sensory integration

- Enforce a three-beat cadence for lasting changes: **involuntary sensation** → **practical gear/social friction** → **open player response**.
- Respect established anatomy from `bodyAnatomy` and `character.form`: never re-grow fox ears on an existing Kitsune, and give feral quadrupeds paw/muzzle/scale cues instead of hands or upright gestures.
- Pair each form with real world affordances and constraints (scent trails and narrow gaps vs. speech limits, heavy armor, and town scrutiny).

### 11.5 Dynamic death saves & aftermath modes

Replace static strings in `src/components/DeathSaves.jsx` with location-, injury-, and companion-aware beats. After three failures, keep history, typing, and saves open and offer explicit non-blocking story directions: *Continue as Spirit*, *Switch Viewpoint*, *Seek Return*, or *Write Epilogue*.

### 11.6 Action-choice orthogonality & turn-free clarification

Guarantee the three suggested choices span orthogonal axes (focal action, class/form/investigative lens, and peaceful/social/exit pivot). When a short reply (`"yes"`, `"sure"`) is ambiguous across multiple open offers, ask a turn-free in-fiction clarification instead of guessing an agreement.

### 11.7 Gamemaster mode & Story Writer co-authoring

Keep GM edits authoritative when late writer drafts arrive (dirty-input flag + generation counter). Add configurable AI-player personality profiles and surface `worldOffers`, `worldClocks`, `npcRefusals`, `pinnedClues`, and `visibilityTags` inside the GM Control Panel.

## 12. Image generation and visual continuity (ComfyUI / Nova Furry XL)

### 12.1 Grounded local hardware & model matrix

Confirmed local installation at `C:\ComfyUI`:

| Component | Installed asset | Implication |
| --- | --- | --- |
| Checkpoint | `novaFurryXL_ilV180A.safetensors` | Illustrious-based furry/fantasy XL model; Clip Skip `-2`, CFG `4.5–4.8`, PAG `1.5`, `CFGZeroStar` supported. |
| Upscalers | `4x-UltraSharp.safetensors`, `4x-AnimeSharp.safetensors` | Pixel-space Hi-Res Fix available with zero custom nodes; can select upscaler by active style. |
| Custom nodes | `ComfyUI-GGUF` | Keep default workflows 100% built-in core nodes with automatic fallback if optional nodes are absent. |
| LoRAs | `0` installed | Rely on strong prompt anchoring, seed locking, and `img2img` morph progression until user adds LoRAs. |

### 12.2 Tier 1 improvements (100% built-in ComfyUI core nodes)

1. **Style-aware upscaler routing:** use `4x-AnimeSharp.safetensors` for `anime` / `kemono` / `comic` styles and `4x-UltraSharp.safetensors` for `painterly` / `dark` / `cinematic` / `watercolor`.
2. **Persistent `character.visualLock`:** generate one concise visual identity token string at character creation (coat/fur/scale palette, markings, eye color, build, signature accessory) and pin it across portraits, morph stages, and scene illustrations so appearance never drifts over 100+ turns.
3. **Five-state anatomy prompt & negative matrix:** `humanoid`, `kemonomimi/stage1`, `anthro/stage2`, `feral quadruped/stage3`, and `ethereal spirit/stage4`, automatically stripping clothing/weapon tags in feral mode and preserving glowing spirit/nine-tail continuity.
4. **Visual-delta scene gating:** score scene changes (location arrival, form shift, combat start, companion entrance, weather/time jump) so unchanged dialogue turns avoid wasting GPU cycles while milestone turns always render.
5. **Portrait Studio & Gallery upgrades:** side-by-side morph timeline comparison, seed lock/reroll, one-click style swap, copy full positive/negative prompt, and render telemetry badges (`checkpoint`, `sampler`, `steps`, `CFG`, `PAG`, `CFGZeroStar`, `elapsedMs`).

### 12.3 Tier 2 optional custom-node extensions (auto-detected via `/object_info`)

- **IP-Adapter Plus / FaceID:** pixel-anchored hero likeness across wide landscape scenes.
- **ControlNet Depth / OpenPose:** reliable dynamic action poses and clean two-character duo framing.
- **Impact Pack FaceDetailer:** sharp facial detail on wide landscape renders.
- All Tier 2 paths must remain strictly optional and silently fall back to Tier 1 when absent.

### 12.4 World map cartography alignment

Use `buildDynamicWorldMapPrompt(worldGraph)` to describe the actual charted/rumored biomes (guild town, pine woods, mountain ridge, coastal bay, crystal canyon, chrome arcology) under strict overhead parchment cartography with zero-text and zero-character negative conditioning.

## 13. Reading room, atlas 2.0, audio and accessibility

### 13.1 Reading room ergonomics & keyboard craft

- Maintain paged/scroll parity with `StreamingPreview.jsx` isolating per-token re-renders.
- Keyboard shortcuts: `←` / `→` page flip, `Home` / `End` jump to start/latest, `/` focus composer, `Esc` close overlay and restore focus.
- Preserve zero horizontal overflow (`scrollWidth <= clientWidth + 1`) across `320px`, `390px`, `768px`, `1024px`, and `1440px` in both dark and light themes.

### 13.2 Inline read-only entity inspector & pin workflow

Add a one-click `Pin` toggle on narration rows wired to `PIN_CLUE` / `UNPIN_CLUE`. Clicking highlighted NPCs, places, or items opens a read-only view showing visible facts, last witnessed turn, attitude, and `Ask Info (time paused)`.

### 13.3 Chronicle search & investigation board

Add client-side instant search inside `UnifiedDrawer.jsx` across `history` narration entries, `pinnedClues`, `worldOffers`, receipts, and timeline branches by person, place, or keyword — 100% read-only.

### 13.4 Expandable receipts & clean consequence feed

Keep narration prose clean while exposing expandable `<details class="story-gains">` receipts showing exact source, quantity, and cause with `role="status"` announcements.

### 13.5 Living World Atlas 2.0

Add a local district zoom layer for major hubs (e.g., Aurelia Crossing sub-districts), route cost/risk/border-warrant labels, full keyboard pan/zoom/center, and `prefers-reduced-motion` support.

### 13.6 Multi-voice local TTS & adaptive biome ambience

Map `state.npcVoices` to distinct Kokoro/Piper voices (or browser pitch/rate profiles) so spoken dialogue stands apart from narration. Keep sentence-chunked playback with paragraph pauses, instant stop on page flip/load/undo, and persistent ambient volume/mute controls.

## 14. Persistence scaling, multi-tab safety and portability

### 14.1 Chunked IndexedDB history store

For very long adventures (500–2,000+ turns), store immutable 100-entry chunks (`history_chunks` keyed by `campaignId:branchId:chunkIndex`) with on-demand paging so autosaves remain `< 5 ms` and never stall the UI thread.

### 14.2 Multi-tab coordination (`BroadcastChannel`)

Notify open tabs when the same `username:slot` advances `saveRevision`. Show a non-blocking banner offering *Reload Latest* instead of silently letting an older tab overwrite newer progress.

### 14.3 Storage quota health & guided recovery

Check `navigator.storage.estimate()` proactively, retain a last-known-good full snapshot before migration, surface `compact_only` / `degraded` state via the sidebar persistence pill, and offer one-click `.arcane.zip` backup before navigating away.

### 14.4 Ecosystem portability

Keep all export formats lossless and self-contained: `.arcane.zip` (with deduplicated WebP media), Obsidian Markdown vault, Printable Illustrated Chronicle HTML, Foundry VTT JSON, SillyTavern CCv3 PNG cards, and versioned SRD 5.2.1 attribution.

## 15. Codebase health, performance budgets and refactor targets

### 15.1 Hotspot split plan (500-line discipline)

| File | Current lines | Planned split |
| --- | ---: | --- |
| `src/services/spellbook.js` | 499 | Split spell catalog data from casting/slot/concentration rules. |
| `src/engine/turn/resolve-delta.js` | 496 | Extract quest/offer, resource/loot, and combat/strain handlers into focused policy helpers. |
| `src/services/db.js` | 494 | Move pure-JS ZIP (`crc32`, `buildZipArchive`, `parseZipArchive`, bundle export/import) to `src/infrastructure/saves/zip.js`. |
| `src/components/GameModals.jsx` | 472 | Split `GalleryModal`, `PortraitModal`, and `SaveLoadModal` into individual lazy-loaded files. |
| `src/views/settings/ArtSettings.jsx` | 468 | Extract per-mode override matrix and ComfyUI diagnostics card. |
| `src/presenters/game/useCommandRouter.js` | 342 | Extract read-only and pure local utility commands into `src/presenters/game/localCommands.js`. |

### 15.2 Architecture checker 2.0

Extend `scripts/check-architecture.mjs` with directed import-cycle detection and unused-file / orphan-export reporting alongside the existing 500-line and MVP layer-boundary checks.

### 15.3 Runtime & bundle performance budgets

- `GameScreen` lazy chunk target: `< 400 kB` uncompressed (currently `383.00 kB`).
- Zero chronicle-wide re-renders per streamed token (`StreamingPreview.jsx`).
- Memoized `ContextMap` unaffected by typing or text streaming.
- Offline guided play loads with zero dependency on GM composer, settings, or art chunks.

## 16. Quality engineering, async race suite and writer evaluation

### 16.1 Automated async race harness (`scripts/suites/evolution/races.mjs`)

Use deferred promises (no flaky sleeps) to automate all eight interleavings listed in §5.4: stream/stop/start, rapid Slot A/B load order, GM retry, writer dirty-input, portrait blob-storage race, forked scene turn collision, overlapping TTS callbacks, and out-of-order autosave revision writes.

### 16.2 Offline 12-scenario writer benchmark (`scripts/eval-writer.mjs`)

Encode the §10 transcript suite (ordinary morning, job search, skeptical negotiation, refusal, misleading witness, failed escape, resisted change, voluntary change, rename, quiet recovery, death, return days later) with deterministic invariant checks and blind A/B scoring support for hosted model changes.

### 16.3 Playwright browser verification matrix

Verify `scripts/ui-smoke.py` and `scripts/ui-guided.py` against a live local server across `320px`, `390px`, and `1440px`, dark and light themes, keyboard navigation, focus restoration, post-death continuation, GM mode editing, offline guided fallback, and degraded storage recovery.

## 17. Sequenced multi-wave implementation roadmap (Waves A–F)

| Wave | Scope | Primary files | Exit verification |
| --- | --- | --- | --- |
| **Wave A** | Immediate seam closure & race guards (`offer`/`offers` in `schema-gate.js`, guided adventure `worldOffers`, prompt offer line, reader `Pin` button, `localCommands.js` split, `handleLoad` nonce, live Playwright run) | `schema-gate.js`, `dock-clerk-adventure.js`, `ai-prompt.js`, `NarrativeEntryRow.jsx`, `useCommandRouter.js`, `useTimeline.js` | `lint`, `verify`, `verify:boost`, `verify:deep`, `replay`, `test:model`, `build`, `test:ui` all pass. |
| **Wave B** | Narrative depth (structured witness facts, `[NPC DOES NOT KNOW]`, beat-pacing tracker, NPC agendas, dynamic death beats, pure Rewrite Prose) | `chronicle-memory.js`, `ai-narrate.js`, `DeathSaves.jsx`, `useTimeline.js` | `eval-writer.mjs` invariants pass; no repeated mystery beats across 20-turn sim. |
| **Wave C** | Visual continuity (style-aware upscaler, `visualLock`, visual-delta scene gating, Portrait Studio morph compare, optional Tier-2 `/object_info` auto-detect) | `render-settings.js`, `render-profiles.js`, `portraits.js`, `scene.js`, `useRenderQueue.js`, `GameModals.jsx` | Art suite passes; live ComfyUI portrait + feral scene + map render visually verified. |
| **Wave D** | Reading room, Atlas 2.0, Chronicle search, inline entity inspector, keyboard nav & multi-voice local TTS | `UnifiedDrawer.jsx`, `ContextMap.jsx`, `useAtlas.js`, `tts-local.js`, `reading-room.css` | Playwright desktop/mobile + keyboard/focus + reduced-motion checks pass. |
| **Wave E** | Chunked IndexedDB history (`history_chunks`), `BroadcastChannel` multi-tab guard, quota telemetry & hotspot splits (`spellbook.js`, `resolve-delta.js`, `db.js`, `GameModals.jsx`, `ArtSettings.jsx`) | `db.js`, `storage.js`, `spellbook.js`, `resolve-delta.js`, `check-architecture.mjs` | 1,000+ turn autosave `< 5 ms`; zero files `> 450` lines; zero import cycles. |
| **Wave F** | Living world expansion in §9 order (recurring rivals, companion loyalty, reactive borders, form-specific play, persistent Rift delve, home/stash/repair) | `director.js`, `companions.js`, `world-graph.js`, `delve.js`, `salvage-forge.js` | Each feature passes save/restore, refusal-branch, and single-receipt tests. |

## 18. Release checklist

From the repository root, run these checks with dependencies installed. For browser tests start Vite in another terminal. Install Python Playwright and its Chromium browser first, or configure the installed Edge channel.

~~~powershell
npm.cmd run lint
npm.cmd run build
npm.cmd run verify
npm.cmd run verify:boost
npm.cmd run verify:deep
npm.cmd run verify:modules
npm.cmd run replay
npm.cmd run test:model
$env:ARCANE_UI_URL = 'http://localhost:5173'
npm.cmd run test:ui
~~~

`npm.cmd test` groups architecture, core, boost, deep, module, model and UI checks. Lint, production build and replay remain separate. Use the actual Vite port. The UI suite runs `scripts/ui-smoke.py` and `scripts/ui-guided.py`. Keep browser profiles isolated from real saves.

- **Engine.** Stop, retry and reload around travel, spells, gold and combat. Verify a single dawn across explicit day change, night-to-morning transition and long rest. Add expected state assertions to replay alongside hashes.
- **Story.** Run the job matrix and check receipts, negative cases, no forced attack on a calm turn and no spoiler in inspection. Verify that a quoted NPC name never renames the hero.
- **Interface.** Check mobile and desktop, both themes, keyboard-only navigation, focus restoration, Home before turn one, Continue, manual Load, GM editing and nonblocking death.
- **Recovery.** Corrupt one test slot, interrupt a mirror write and disable the image server. Other adventures must remain accessible. Check that the player understands what is safely stored.
- **Live checks.** Report mocks separately from real hosted replies, actual audio playback and completed local renders. Record date, build, model, cold and warm timings and failures. Never label configuration discovery a successful generation.
- **Maintenance.** Update this file when behavior changes. Move shipped proposals into the current architecture and remove obsolete assumptions. Keep executable evidence in tests and avoid duplicating change logs here.

### Content attribution

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/).

The game adapts rules for interactive play. Keep attribution alongside `src/services/srd52.js` and in applicable exports. Record source, version, changes and usage rights for imported content. Review existing bestiary and media provenance before distributing a content pack.

## Specialist Multi-Agent Council (Parallel Micro-Chats)

Arcane Text no longer forces a single monolithic LLM chat to handle intent disambiguation, NPC psychology, pacing, art direction, scenery filtering, choice design, and memory summarization all at once.

### Gateway Route: `/api/text/agent`
- Defined in [`server/text-gateway.mjs`](../server/text-gateway.mjs) and [`src/services/text-providers.js`](../src/services/text-providers.js).
- Strict whitelist (`ALLOWED_AGENT_IDS`), bounded message count/size (`<= 12` messages, `<= 48 KB` total chars, `max_tokens <= 512`, `temperature <= 0.8`, `stream: false`).
- **Cheapest-first routing (`AGENT_ROUTES`):**
  1. Command Code (`deepseek/deepseek-v4-flash`) with per-request `CommandCode-Session-Id` UUID.
  2. OpenUncensored (`deepseek-v4.1-flash-1214-uncensored`).
  3. OpenUncensored (`glm-5.3-flash-uncensored`).
- Never sends story/agent context to a custom equipment provider (`ARCANE_LIGHT_URL`).

### The 33 Specialist Micro-Agents (`src/services/agents/`)
- **Specs & Registry (`specs.js`, `registry.js`):** Defines all 33 agents across 4 presets (`Deep Council (33)`, `Balanced (12)`, `Light (4)`, `Single-Chat`), session trace ring buffer (`MAX_TRACES = 96`, with optional per-NPC `entity` tag), and feedback caches (`Fact Check`, `World Pulse`, `Prose Critic`, `Atmosphere`).
- **2-Stage Hierarchical Pre-Turn Council (`runPreTurnCouncil`, 5.2s race deadline):**
  - **Stage 1 (Parallel Fan-Out, 3.6s budget):** `intent`, `npc_minds`, **`npc_persona` (isolated 1-chat-per-present-NPC)**, `memory_curator` (semantic RAG curator), `world_pacing`, `rules_adjudicator`, `combat_choreographer` (combat only), `companion_mind` (when companions exist), `afterlife_spirit_director` (dead/dying/spirit only), `morph_director` (transformed/feral only), and `arcana_director` (spell/magic actions only).
  - **Stage 2 (Hierarchical Synthesis, 1.6s budget):** `scene_director` reconciles Stage-1 briefs into one contradiction-free `[UNIFIED SCENE DIRECTION]` block while preserving `[PRIVATE NPC PERSPECTIVES]`. Degrades cleanly to Stage-1 briefs on timeout/offline.
  - **Per-NPC Isolation Guarantee:** Every `npc_persona` micro-chat receives ONLY that NPC's own witnessed facts, voice, refusals, and agenda — never another NPC's secrets or hidden curses.
- **Post-Turn Detectors & Verifiers (`runPostTurnCouncil`, non-blocking):**
  - `art_director`, `continuity`, **`fact_checker` (independent ground-truth contradiction verifier)**, `relationship_detector`, `body_identity_detector`, `cartographer`, `loot_inventory_auditor`, `quest_detective`, `atmosphere_director`, `faction_diplomat` (clamped `[-1, +1]`), `choice_architect`, `prose_critic`, `dialogue_voice_director`, `world_simulator`, and `chronicler`.
- **Interactive On-Demand Specialists:**
  - `lore_oracle` (`StoryInfo` & `OraclePanel`), `shopkeeper_agent` (`ShopPanel`), `hint_strategist` (`HintPanel`), `character_architect` (`SetupScreen` review), `duel_opponent` (`SocialDuel`), and `gm_coach` (Gamemaster Mode).

### Reliability & Controls
- **Offline fallback & circuit breaker (`client.js`):** Every specialist degrades cleanly to deterministic local logic on timeout, `503`, or network failure without blocking or failing a player turn.
- **Abort & race safety (`useTurnRunner.js`):** Stop aborts pre-turn council calls and streaming narration alike; post-turn callbacks verify `generation`, `saveGeneration`, and `branchId` before dispatching.
- **UI Controls & Inspector:**
  - `NarratorSettings.jsx`: `Full Council` / `Balanced` / `Single-Chat` presets plus per-agent toggles and session call counts.
  - `ContextViewer.jsx`: `Agent Council` tab displaying per-agent ok/fallback metrics, average latency, and recent traces.
  - `MmoSidebar.jsx`: Live transient `arcane-agent-activity` status pill during active specialist passes.
