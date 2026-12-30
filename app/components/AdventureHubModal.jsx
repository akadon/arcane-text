/**
 * Unified World & Adventure Hub Modal:
 *   1. Mystery Board (GUMSHOE clues + Brindlewood Bay Theorize roll)
 *   2. Downtime, Dawn Mail, Letters to the Future & Campfire Mode
 *   3. Special Encounters (Chase, Heist, Siege, Logic Puzzle, Helios-9 Reactor, Stamina Cards)
 *   4. Cartridges (.arcane.zip Sandbox Validator), Modes, Play-by-Post, Legacy & Epilogue
 */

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
  { id: 'mystery', label: 'Mystery' },
  { id: 'downtime', label: 'Downtime & Mail' },
  { id: 'encounters', label: 'Encounters' },
  { id: 'modes', label: 'Cartridges & Legacy' },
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
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="World & Adventure Hub">
      <div className="modal-card" style={{ maxWidth: '640px', width: '95vw', maxHeight: '86vh', overflowY: 'auto', padding: '1rem 1.2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
          <h3 style={{ margin: 0 }}>World &amp; Adventure Hub</h3>
          <button type="button" className="btn-tiny" onClick={onClose}>✕</button>
        </div>
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.8rem' }}>
          {TABS.map(t => (
            <button key={t.id} type="button" className={`btn-tiny ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'mystery' && (
          <div style={{ display: 'grid', gap: '0.6rem', fontSize: '0.85rem' }}>
            <div><strong>Mystery Board ({clues.length} clues)</strong> {state.mysteryBoard?.solved && <span>· Solved: {state.mysteryBoard.culpritCanon}</span>}</div>
            <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
              {clues.length === 0 ? <li>No clues pinned yet. Examine scene objects or run Downtime Investigate.</li> : clues.map((c, i) => <li key={c.id || i}>{c.text || c}</li>)}
            </ul>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <input type="text" value={theoryText} onChange={e => setTheoryText(e.target.value)} placeholder="State your culprit theory…" style={{ flex: 1 }} />
              <button type="button" className="btn-tiny active" onClick={handleTheorize}>Theorize (2d6+Clues)</button>
            </div>
          </div>
        )}

        {tab === 'downtime' && (
          <div style={{ display: 'grid', gap: '0.7rem', fontSize: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {['train', 'craft', 'carouse', 'investigate', 'recover', 'safehouse'].map(id => (
                <button key={id} type="button" className="btn-tiny" onClick={() => handleDowntime(id)}>{id[0].toUpperCase() + id.slice(1)}</button>
              ))}
              <button type="button" className="btn-tiny active" onClick={() => { dispatch('SET_SCENE_FRAME', 'Calm campfire scene — time paused, companions converse freely.'); dispatch('ADD_SYSTEM', { text: '🔥 Entered calm Campfire Scene (clock paused).' }); onClose?.(); }}>
                🔥 Campfire Scene
              </button>
            </div>
            <div>
              <strong>Dawn Mail ({(state.letters || []).length})</strong>
              {(state.letters || []).slice(-4).map(l => (
                <div key={l.id} style={{ padding: '0.35rem', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '6px', marginTop: '0.3rem' }}>
                  <strong>{l.subject}</strong> — <small>{l.from}</small>
                  <div>{l.body}</div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <input type="text" value={futureText} onChange={e => setFutureText(e.target.value)} placeholder="Seal a Letter to the Future…" style={{ flex: 1 }} />
              <input type="number" min={1} max={30} value={futureDays} onChange={e => setFutureDays(Number(e.target.value))} style={{ width: '60px' }} />
              <button type="button" className="btn-tiny" onClick={() => {
                if (!futureText.trim()) return;
                dispatch('ADD_FUTURE_LETTER', sealFutureLetter(futureText, (state.day || 1) + futureDays, state.day || 1));
                dispatch('ADD_SYSTEM', { text: `✉ Sealed Letter to the Future for Day ${(state.day || 1) + futureDays}.` });
                setFutureText('');
              }}>Seal</button>
            </div>
          </div>
        )}

        {tab === 'encounters' && (
          <div style={{ display: 'grid', gap: '0.6rem', fontSize: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn-tiny" onClick={() => { dispatch('SET_ACTIVE_CHASE', createChaseEncounter()); dispatch('ADD_SYSTEM', { text: '🏃 Chase Scene started (Gap 2/5)!' }); }}>Start Chase</button>
              <button type="button" className="btn-tiny" onClick={() => { dispatch('SET_ACTIVE_HEIST', createHeistPlan()); dispatch('ADD_SYSTEM', { text: '🗝 Heist Planning started (Alarm 0/6).' }); }}>Start Heist</button>
              <button type="button" className="btn-tiny" onClick={() => { dispatch('SET_ACTIVE_SIEGE', createSiegeBattle()); dispatch('ADD_SYSTEM', { text: '🏰 Siege Battle started (Ally 6 vs Enemy 6 Morale).' }); }}>Start Siege</button>
              <button type="button" className="btn-tiny" onClick={() => { dispatch('SET_ACTIVE_PUZZLE', createLogicPuzzle()); dispatch('ADD_SYSTEM', { text: '⚙ Logic Puzzle active: pull brass, iron, copper in order.' }); }}>Spawn Puzzle</button>
              <button type="button" className="btn-tiny" onClick={() => { const d = createStaminaHand(Array.from({ length: 8 }, (_, i) => ({ id: `c${i + 1}`, name: `Card ${i + 1}` }))); dispatch('SET_STAMINA_DECK', d); dispatch('ADD_SYSTEM', { text: `🃏 Stamina Hand ready (8 cards · max ${computeMaxStaminaTurns(8)} turns).` }); }}>Init Stamina Deck</button>
              <button type="button" className="btn-tiny" onClick={() => { const r = triggerOvercharge(state.reactor || createReactorState()); dispatch('SET_REACTOR', r.state); dispatch('ADD_SYSTEM', { text: `⚡ Reactor Overcharge (+${r.heatAdded} Heat → ${r.state.heat}/${r.state.heatCap}).` }); }}>Helios Overcharge</button>
              <button type="button" className="btn-tiny" onClick={() => { const r = stabilizeReactor(state.reactor || createReactorState()); dispatch('SET_REACTOR', r); dispatch('ADD_SYSTEM', { text: '❄ Reactor Stabilized (0 Heat).' }); }}>Stabilize</button>
            </div>
            {state.activePuzzle && !state.activePuzzle.solved && (
              <div style={{ padding: '0.45rem', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '6px' }}>
                <strong>{state.activePuzzle.title}</strong> ({state.activePuzzle.entered.join(' → ') || 'none'})
                <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.3rem' }}>
                  {['brass', 'iron', 'copper'].map(sym => (
                    <button key={sym} type="button" className="btn-tiny" onClick={() => {
                      const res = attemptPuzzleStep(state.activePuzzle, sym);
                      dispatch('SET_ACTIVE_PUZZLE', res.puzzle);
                      dispatch('ADD_SYSTEM', { text: `⚙ Lever ${sym}: ${res.status.replace(/_/g, ' ')}.` });
                    }}>{sym}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'modes' && (
          <div style={{ display: 'grid', gap: '0.65rem', fontSize: '0.84rem' }}>
            <div>
              <strong>Cartridge Validator (.arcane.zip / QuickJS-NG WASM Sandbox)</strong>
              <textarea rows={3} value={cartridgeJson} onChange={e => setCartridgeJson(e.target.value)} style={{ width: '100%', marginTop: '0.25rem' }} />
              <button type="button" className="btn-tiny active" onClick={handleValidateCartridge}>Validate &amp; Load Cartridge</button>
              {cartridgeReport && (
                <div style={{ marginTop: '0.25rem', opacity: 0.85 }}>
                  {cartridgeReport.ok ? `✓ Valid (${cartridgeReport.tier}, ${cartridgeReport.budget.interruptTimeoutMs}ms WASM cap)` : `✕ Rejected: ${cartridgeReport.errors.join(', ')}`}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn-tiny" onClick={() => { const r = triggerTimeLoopReset(state); dispatch('UPDATE_TIME_LOOP', r.timeLoop); dispatch('ADD_SYSTEM', { text: r.notice }); }}>⏳ Trigger Time Loop</button>
              <button type="button" className="btn-tiny" onClick={() => { const w = stepInvertedDungeonWave(state, 'oil_snare'); dispatch('ADD_SYSTEM', { text: `🛡 Inverted Dungeon: ${w.summary}` }); }}>🛡 Defend Vault Wave</button>
              <button type="button" className="btn-tiny" onClick={() => setPbpOutput(JSON.stringify(exportTurnPacket(state)))}>📨 Export Play-by-Post Packet</button>
              <button type="button" className="btn-tiny active" onClick={() => { const ep = buildCampaignEpilogue(state); dispatch('SET_EPILOGUE', ep); dispatch('ADD_SYSTEM', { text: `📜 Epilogue generated (${ep.stats.turns} turns, hash ${ep.stats.proofHash}).` }); }}>📜 Generate Epilogue</button>
            </div>
            {pbpOutput && <textarea readOnly rows={2} value={pbpOutput} style={{ width: '100%', fontSize: '0.75rem' }} />}
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <input type="text" value={heirName} onChange={e => setHeirName(e.target.value)} placeholder="Next Generation Heir name…" style={{ flex: 1 }} />
              <button type="button" className="btn-tiny" onClick={() => {
                const leg = advanceGenerationLegacy(state, heirName || `${state.character?.name || 'Hero'} II`);
                dispatch('ADVANCE_LEGACY_GENERATION', leg);
                dispatch('ADD_SYSTEM', { text: `🏛 Generation ${leg.generation}: ${leg.nextCharacter.name} takes up the mantle. ${leg.archivedLegend.monument}` });
              }}>Advance Generation (+20y)</button>
            </div>
            {state.epilogue && (
              <div style={{ padding: '0.5rem', border: '1px solid rgba(212,175,55,0.3)', borderRadius: '6px' }}>
                <strong>Campaign Epilogue ({state.epilogue.stats.turns} turns · {state.epilogue.stats.words} words)</strong>
                {state.epilogue.cards.map((c, idx) => <div key={idx}><b>{c.title}:</b> {c.body}</div>)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
