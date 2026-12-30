import { useState } from 'react';
import { rollBrindlewoodTheorize } from '../../engine/rules/spontaneous-magic.js';
import { resolveDowntimeAction, sealFutureLetter } from '../../engine/world/living-systems.js';
import { createChaseEncounter, createHeistPlan, createSiegeBattle, createLogicPuzzle, attemptPuzzleStep } from '../../engine/rules/encounters-special.js';
import { createReactorState, triggerOvercharge, stabilizeReactor } from '../../engine/rules/helios-heat.js';
import { createStaminaHand, computeMaxStaminaTurns } from '../../engine/rules/stamina-cards.js';
import { validateCartridgeManifest, auditCartridgeScript } from '../../engine/world/cartridge-sandbox.js';
import {
  advanceGenerationLegacy, buildCampaignEpilogue, exportTurnPacket,
  stepInvertedDungeonWave, triggerTimeLoopReset,
} from '../../engine/core/campaign-modes.js';

const TABS = [
  { id: 'mystery', label: '🔍 Mystery' },
  { id: 'downtime', label: '🏕 Downtime & Mail' },
  { id: 'encounters', label: '⚔ Encounters' },
  { id: 'modes', label: '📦 Legacy & Mods' },
];

const DOWNTIME_OPTIONS = [
  { id: 'train', icon: '🗡', label: 'Train', hint: 'Gain XP & sharpen combat drills' },
  { id: 'craft', icon: '⚒', label: 'Craft', hint: 'Work materials into useful gear' },
  { id: 'carouse', icon: '🍺', label: 'Carouse', hint: 'Gather rumors & build local ties' },
  { id: 'investigate', icon: '🔎', label: 'Investigate', hint: 'Pin a fresh clue on the Mystery Board' },
  { id: 'recover', icon: '🩹', label: 'Recover', hint: 'Tend wounds & restore vitality' },
  { id: 'safehouse', icon: '🏠', label: 'Safehouse', hint: 'Fortify quarters & stock supplies' },
];

export function AdventureHubModal({ state, dispatch, onClose, initialTab = 'mystery' }) {
  const [tab, setTab] = useState(initialTab);
  const [theoryText, setTheoryText] = useState('');
  const [futureText, setFutureText] = useState('');
  const [futureDays, setFutureDays] = useState(3);
  const [cartridgeJson, setCartridgeJson] = useState('{"id":"harbor_pack","title":"Harbor Pack","engineVersion":"3.0.0","storylets":[]}');
  const [cartridgeReport, setCartridgeReport] = useState(null);
  const [heirName, setHeirName] = useState('');
  const [pbpOutput, setPbpOutput] = useState('');

  const clues = state.mysteryBoard?.clues || [];

  const handleTheorize = () => {
    const d1 = 1 + ((state.turn || 1) * 3 % 6);
    const d2 = 1 + ((clues.length + 2) * 5 % 6);
    const res = rollBrindlewoodTheorize({ die1: d1, die2: d2, matchedClues: Math.max(1, clues.length), mysteryComplexity: 4 });
    dispatch('UPDATE_MYSTERY_BOARD', {
      solved: res.theoryBecomesTruth,
      culpritCanon: res.theoryBecomesTruth ? (theoryText || 'Your deduced culprit') : null,
      theories: [...(state.mysteryBoard?.theories || []), { text: theoryText || 'Theory', total: res.total, band: res.band }],
    });
    dispatch('ADD_SYSTEM', {
      text: `🔍 Brindlewood Theorize (${res.total}): ${res.theoryBecomesTruth ? `Your theory becomes CANON (${res.band.replace('_', ' ')})!` : 'Theory falters — the trail shifts!'}`,
    });
    setTheoryText('');
  };

  const handleDowntime = (actionId) => {
    const res = resolveDowntimeAction(state, actionId);
    if (res.xpDelta) dispatch('ADD_XP', res.xpDelta);
    if (res.goldDelta) dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: res.goldDelta });
    if (res.sparkDelta) dispatch('ADJUST_SPARK', res.sparkDelta);
    if (res.healHp) dispatch('HEAL_CHARACTER', res.healHp);
    if (res.clueText) {
      dispatch('UPDATE_MYSTERY_BOARD', { clues: [...clues, { id: `dt_${state.turn || 0}_${clues.length + 1}`, text: res.clueText }] });
    }
    dispatch('ADD_SYSTEM', { text: `🏕 Downtime (${res.label}): ${res.note}` });
  };

  const handleValidateCartridge = () => {
    try {
      const parsed = JSON.parse(cartridgeJson);
      const manifestCheck = validateCartridgeManifest(parsed);
      const scriptCheck = auditCartridgeScript(parsed.script || '');
      const ok = manifestCheck.valid && scriptCheck.safe;
      setCartridgeReport({ ok, tier: manifestCheck.tier, errors: [...manifestCheck.errors, ...scriptCheck.violations], budget: scriptCheck.runtimeConfig });
      if (ok) {
        dispatch('REGISTER_CARTRIDGE', parsed);
        dispatch('ADD_SYSTEM', { text: `📦 Cartridge loaded: ${parsed.title} (${manifestCheck.tier}).` });
      }
    } catch {
      setCartridgeReport({ ok: false, errors: ['invalid_json'] });
    }
  };

  return (
    <div className="arcane-modal-backdrop" role="dialog" aria-modal="true" aria-label="World & Adventure Hub" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="arcane-modal wide">
        <div className="arcane-modal-head">
          <div>
            <span className="arcane-modal-kicker">Campaign Activities</span>
            <h2>World &amp; Adventure Hub</h2>
          </div>
          <button type="button" className="arcane-close-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className="arcane-tabs" role="tablist">
          {TABS.map(t => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`arcane-tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="arcane-modal-body">
          {tab === 'mystery' && (
            <div className="arcane-section">
              <div className="arcane-section-head">
                <strong>Mystery Clue Board ({clues.length})</strong>
                {state.mysteryBoard?.solved && <span className="arcane-pill gold">Solved: {state.mysteryBoard.culpritCanon}</span>}
              </div>
              {clues.length === 0 ? (
                <p className="arcane-empty">No clues pinned yet. Examine suspicious objects in the story or run <b>Investigate</b> under Downtime.</p>
              ) : (
                <div className="arcane-clue-list">
                  {clues.map((c, i) => (
                    <div key={c.id || i} className="arcane-clue-card">
                      <span>#{i + 1}</span>
                      <p>{c.text || c}</p>
                    </div>
                  ))}
                </div>
              )}
              <div className="arcane-inline-form">
                <input className="arcane-input" type="text" value={theoryText} onChange={e => setTheoryText(e.target.value)} placeholder="Propose who is behind it and why…" />
                <button type="button" className="arcane-btn-primary" onClick={handleTheorize}>Theorize (2d6+Clues)</button>
              </div>
            </div>
          )}

          {tab === 'downtime' && (
            <div className="arcane-section">
              <div className="arcane-section-head">
                <strong>Between-Adventure Downtime</strong>
                <button type="button" className="arcane-btn-primary" onClick={() => {
                  dispatch('SET_SCENE_FRAME', 'Calm campfire scene — time paused, companions converse freely.');
                  dispatch('ADD_SYSTEM', { text: '🔥 Entered calm Campfire Scene (clock paused).' });
                  onClose?.();
                }}>
                  🔥 Campfire Scene
                </button>
              </div>
              <div className="arcane-card-grid">
                {DOWNTIME_OPTIONS.map(opt => (
                  <button key={opt.id} type="button" className="arcane-action-card" onClick={() => handleDowntime(opt.id)}>
                    <strong>{opt.icon} {opt.label}</strong>
                    <small>{opt.hint}</small>
                  </button>
                ))}
              </div>
              <div className="arcane-subblock">
                <strong>Dawn Mail ({(state.letters || []).length})</strong>
                {(state.letters || []).length === 0 ? (
                  <p className="arcane-empty">No letters received yet. NPCs and factions send missives at dawn.</p>
                ) : (state.letters || []).slice(-4).map(l => (
                  <div key={l.id} className="arcane-mail-card">
                    <div><strong>{l.subject}</strong> <small>— {l.from}</small></div>
                    <p>{l.body}</p>
                  </div>
                ))}
              </div>
              <div className="arcane-inline-form">
                <input className="arcane-input" type="text" value={futureText} onChange={e => setFutureText(e.target.value)} placeholder="Seal a Letter to your Future Self…" />
                <input className="arcane-input narrow" type="number" min={1} max={30} value={futureDays} onChange={e => setFutureDays(Number(e.target.value))} title="Days until delivery" />
                <button type="button" className="arcane-btn" onClick={() => {
                  if (!futureText.trim()) return;
                  dispatch('ADD_FUTURE_LETTER', sealFutureLetter(futureText, (state.day || 1) + futureDays, state.day || 1));
                  dispatch('ADD_SYSTEM', { text: `✉ Sealed Letter to the Future for Day ${(state.day || 1) + futureDays}.` });
                  setFutureText('');
                }}>Seal</button>
              </div>
            </div>
          )}

          {tab === 'encounters' && (
            <div className="arcane-section">
              <p className="arcane-empty" style={{ marginBottom: 4 }}>Trigger specialized tabletop encounter formats directly in your campaign:</p>
              <div className="arcane-card-grid">
                <button type="button" className="arcane-action-card" onClick={() => { dispatch('SET_ACTIVE_CHASE', createChaseEncounter()); dispatch('ADD_SYSTEM', { text: '🏃 Chase Scene started (Gap 2/5)!' }); }}>
                  <strong>🏃 Start Chase</strong><small>Track pursuit gap &amp; obstacles</small>
                </button>
                <button type="button" className="arcane-action-card" onClick={() => { dispatch('SET_ACTIVE_HEIST', createHeistPlan()); dispatch('ADD_SYSTEM', { text: '🗝 Heist Planning started (Alarm 0/6).' }); }}>
                  <strong>🗝 Start Heist</strong><small>Flashbacks &amp; 6-step alarm clock</small>
                </button>
                <button type="button" className="arcane-action-card" onClick={() => { dispatch('SET_ACTIVE_SIEGE', createSiegeBattle()); dispatch('ADD_SYSTEM', { text: '🏰 Siege Battle started (Ally 6 vs Enemy 6 Morale).' }); }}>
                  <strong>🏰 Start Siege</strong><small>Frontline morale &amp; breaches</small>
                </button>
                <button type="button" className="arcane-action-card" onClick={() => { dispatch('SET_ACTIVE_PUZZLE', createLogicPuzzle()); dispatch('ADD_SYSTEM', { text: '⚙ Logic Puzzle active: pull brass, iron, copper in order.' }); }}>
                  <strong>⚙ Spawn Puzzle</strong><small>Interactive mechanical sequence</small>
                </button>
                <button type="button" className="arcane-action-card" onClick={() => { const d = createStaminaHand(Array.from({ length: 8 }, (_, i) => ({ id: `c${i + 1}`, name: `Card ${i + 1}` }))); dispatch('SET_STAMINA_DECK', d); dispatch('ADD_SYSTEM', { text: `🃏 Stamina Hand ready (8 cards · max ${computeMaxStaminaTurns(8)} turns).` }); }}>
                  <strong>🃏 Stamina Deck</strong><small>Gloomhaven-style card exhaustion</small>
                </button>
                <button type="button" className="arcane-action-card" onClick={() => { const r = triggerOvercharge(state.reactor || createReactorState()); dispatch('SET_REACTOR', r.state); dispatch('ADD_SYSTEM', { text: `⚡ Reactor Overcharge (+${r.heatAdded} Heat → ${r.state.heat}/${r.state.heatCap}).` }); }}>
                  <strong>⚡ Helios Overcharge</strong><small>Push sci-fi reactor for extra power</small>
                </button>
                <button type="button" className="arcane-action-card" onClick={() => { const r = stabilizeReactor(state.reactor || createReactorState()); dispatch('SET_REACTOR', r); dispatch('ADD_SYSTEM', { text: '❄ Reactor Stabilized (0 Heat).' }); }}>
                  <strong>❄ Stabilize Reactor</strong><small>Vent heat back to zero</small>
                </button>
              </div>
              {state.activePuzzle && !state.activePuzzle.solved && (
                <div className="arcane-subblock">
                  <strong>{state.activePuzzle.title}</strong>
                  <small>Entered: {state.activePuzzle.entered.join(' → ') || 'none'}</small>
                  <div className="quick-chip-row">
                    {['brass', 'iron', 'copper'].map(sym => (
                      <button key={sym} type="button" className="arcane-btn" onClick={() => {
                        const res = attemptPuzzleStep(state.activePuzzle, sym);
                        dispatch('SET_ACTIVE_PUZZLE', res.puzzle);
                        dispatch('ADD_SYSTEM', { text: `⚙ Lever ${sym}: ${res.status.replace(/_/g, ' ')}.` });
                      }}>Pull {sym}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'modes' && (
            <div className="arcane-section">
              <div className="arcane-subblock">
                <strong>Cartridge Validator (.arcane.zip / Sandbox)</strong>
                <textarea className="arcane-textarea" rows={3} value={cartridgeJson} onChange={e => setCartridgeJson(e.target.value)} />
                <div className="arcane-modal-actions">
                  <button type="button" className="arcane-btn-primary" onClick={handleValidateCartridge}>Validate &amp; Load</button>
                </div>
                {cartridgeReport && (
                  <p className="arcane-empty">
                    {cartridgeReport.ok ? `✓ Valid (${cartridgeReport.tier}, ${cartridgeReport.budget.interruptTimeoutMs}ms cap)` : `✕ Rejected: ${cartridgeReport.errors.join(', ')}`}
                  </p>
                )}
              </div>
              <div className="quick-chip-row">
                <button type="button" className="arcane-btn" onClick={() => { const r = triggerTimeLoopReset(state); dispatch('UPDATE_TIME_LOOP', r.timeLoop); dispatch('ADD_SYSTEM', { text: r.notice }); }}>⏳ Time Loop</button>
                <button type="button" className="arcane-btn" onClick={() => { const w = stepInvertedDungeonWave(state, 'oil_snare'); dispatch('ADD_SYSTEM', { text: `🛡 Inverted Dungeon: ${w.summary}` }); }}>🛡 Defend Vault</button>
                <button type="button" className="arcane-btn" onClick={() => setPbpOutput(JSON.stringify(exportTurnPacket(state)))}>📨 Play-by-Post Export</button>
                <button type="button" className="arcane-btn-primary" onClick={() => { const ep = buildCampaignEpilogue(state); dispatch('SET_EPILOGUE', ep); dispatch('ADD_SYSTEM', { text: `📜 Epilogue generated (${ep.stats.turns} turns).` }); }}>📜 Epilogue</button>
              </div>
              {pbpOutput && <textarea className="arcane-textarea" readOnly rows={2} value={pbpOutput} />}
              <div className="arcane-inline-form">
                <input className="arcane-input" type="text" value={heirName} onChange={e => setHeirName(e.target.value)} placeholder="Next Generation Heir name…" />
                <button type="button" className="arcane-btn" onClick={() => {
                  const leg = advanceGenerationLegacy(state, heirName || `${state.character?.name || 'Hero'} II`);
                  dispatch('ADVANCE_LEGACY_GENERATION', leg);
                  dispatch('ADD_SYSTEM', { text: `🏛 Generation ${leg.generation}: ${leg.nextCharacter.name} takes up the mantle.` });
                }}>Advance +20y</button>
              </div>
              {state.epilogue && (
                <div className="arcane-mail-card">
                  <strong>Campaign Epilogue ({state.epilogue.stats.turns} turns · {state.epilogue.stats.words} words)</strong>
                  {state.epilogue.cards.map((c, idx) => <p key={idx}><b>{c.title}:</b> {c.body}</p>)}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
