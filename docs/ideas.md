# Arcane Text — Roadmap & Status Tracker (post v3.0.0 + Volume 2)

> **30 December 2026** · The previous integration pass reported 41 connected modules. A DONE label records implementation. Use the [verification table](./architecture.md#101-automated-verification-suites-1414-gates) for tested behavior and the [feature catalog](./ideas-new-features.md) for individual ideas.

---

## 0. Volume 2 Runtime Wire-Up Pass — **[DONE]**

All Volume 2 modules are now wired into the live game loop, prompt compiler, reducers (`app/state/reducers/features.js`), media pipelines, and UI, and all three UI bugs are fixed:

- `[DONE]` `TimelineBeads.jsx`: fixed numeric `turn` passed to `handleFork(turn)`, relabeled to `Forks` / `Fork T{n}`, and persisted `ironmanLocked` in Redux/v9 save state (`TOGGLE_IRONMAN`).
- `[DONE]` `AttitudePill.jsx`: dispatches `SET_ATTITUDE` into live state, narrator depth-0 cues (`prompt-context-v3.js`), and `social-duel.js` (`resolveStanceModifier`).
- `[DONE]` `VorplePopover.jsx`: mounted in `NarrativeDisplay.jsx` backed by `listLegalAffordances(state.sceneAffordances)`.
- `[DONE]` All 27 engine/AI/media Volume 2 modules wired into `director.js`, `world-genesis.js`, `dawn.js`, `delta-policies.js`, `prepare-systems.js`, `social-duel.js`, `commit.js`, `bundles.js`, `orchestrator.js`, `local-adapters.js`, `text-providers.js`, `workflow.js`, `tts-local.js`, `ambient.js`, and `useComposer.js`.
- `[BACKLOG]` Automated "dead module" gate inside `tests/check-architecture.mjs`.

---

## 1. Play-feel features

- `[DONE]` **1.1 Session Zero wizard** (`SessionZeroModal.jsx`, `/session0`)
- `[DONE]` **1.2 "Previously on…" cold open** (`PreviouslyOnBanner.jsx` with Kokoro TTS voice button)
- `[DONE]` **1.3 Scene framing cards** (`SceneFramingCard.jsx` — 1-Spark weather/time swap)
- `[DONE]` **1.5 Downtime phase** (`AdventureHubModal.jsx` Downtime tab, `resolveDowntimeAction`, `/downtime`)
- `[DONE]` **1.6 Companion banter scheduler** (`maybeTriggerCompanionBanter` in `living-systems.js` via `floor-control.js`)
- `[DONE]` **1.7 Letters & messages** (`generateDawnLetters`, `sealFutureLetter`, Dawn Mail inbox, `/letters`, `/future`)
- `[DONE]` **1.8 Camp / campfire scenes** (`AdventureHubModal.jsx`, `/campfire`)
- `[DONE]` **1.9 Hands-free Story-Reactive Auto Media** (`auto-media-director.js`, default `'dynamic'` cadence, DMD2 Turbo, auto World Map & portrait injury evolution, 16-biome combat-aware ambient audio + NPC leitmotifs)
- `[BACKLOG]` **1.4 Rival adventuring party** (visible rival contract racing UI)

## 2. Mechanics depth

- `[DONE]` **Injury & recovery arcs** (`lingeringInjuries`, `tickInjuryRecovery`, portrait signature integration)
- `[DONE]` **Social combat 2.0** (`resolveBlindDuelScript` + `resolveStanceModifier` wired into `social-duel.js`)
- `[DONE]` **Mystery board** (`AdventureHubModal.jsx` Mystery tab + GUMSHOE + Brindlewood Bay `Theorize`)
- `[DONE]` **Reputation & regional economy** (`factions-assets.js` + `tickSettlement` + `updateRegionalCommodityPrice`)
- `[BACKLOG]` Interactive sabotage-clock clicks directly on the Atlas canvas; relic provenance forging UI.

## 3. AI / model ideas

- `[DONE]` **Fine-tuned 4-batch council & local NLI** (`bundles.js` `getLastNarration(state.history)` fix, Refusal-in-JSON failover in `client.js`, `prompt-tuner.js` CLIP-75 budgeting, `local-nli.js` pre-check)
- `[BACKLOG]` Self-calibrating router exemplar re-weighting; prose A/B swipe preference vector; full dev-mode cost/latency overlay; `docs/prompt-changelog.md`.

## 4. UI / UX

- `[DONE]` **Focus mode**, **Dyslexia font & line-height controls** (`UnifiedDrawer.jsx` Camp tab), **VorplePopover clickable nouns**, **TimelineBeads Fate-Lock**, **AttitudePill**
- `[BACKLOG]` Atlas bi-temporal time-lapse scrubber; Controller/Steam Deck layout; mobile one-thumb swipeable choice carousel.

## 5. Content & modding

- `[DONE]` **Cartridge loader & validator UI** (`AdventureHubModal.jsx` Cartridges tab via `cartridge-sandbox.js`)
- `[DONE]` **Second guided adventure** (`buildHeliosGuidedOpening` / `resolveHeliosGuidedTurn` + `/helios` + Session Zero option)
- `[DONE]` **Shareable campaign seeds** (`encodeCampaignSeed` / `decodeCampaignSeed`, `/seed`)
- `[BACKLOG]` `tools/cartridge-new.mjs` CLI scaffold + visual storylet editor.

## 5.1 Mobile follow-up · Keep free typing within reach

- `[BACKLOG]` At the latest turn, show a reachable writing control even when all suggestions wrap. Preserve the reader’s scroll position while browsing older paragraphs.
- `[BACKLOG]` Extend [the viewport assertions](../tests/e2e/ui-smoke.py#L376) at 390×844 and 320×740. Check that the input or an accessible Write button fits completely inside the visible viewport. Verify tapping it focuses the composer without submitting a turn.
- `[BACKLOG]` Test a long reply, an open keyboard and a dismissed keyboard. Keep the final paragraph readable and retain an unsent draft through all three states.

## 6. Engineering / quality (`[BACKLOG]`)

- `[BACKLOG]` Property-based fast-check rules generators, 50-turn golden transcripts, save fuzzer, bundle-size budget gate, 2,000-turn perf benchmark, GitHub Actions CI workflow.
