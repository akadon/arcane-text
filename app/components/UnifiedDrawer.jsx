import { useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { GAMBIT_PRESETS, GUILD_RANKS, maxGambitSlotsForRank } from '../../engine/world/companions';
import { spendFactionFavor } from '../../engine/world/factions';
import { ASPIRATIONAL_SINKS } from '../../engine/world/salvage-forge';
import CharacterSheet from './CharacterSheet.jsx';
import Spellbook from './Spellbook.jsx';
import Inventory from './Inventory.jsx';
import QuestLog from './QuestLog.jsx';
import Codex from './Codex.jsx';
import MemoryInspector from './MemoryInspector.jsx';

const DRAWER_TABS = [
  { id: 'hero', label: 'Hero', icon: '👤' },
  { id: 'pack', label: 'Pack', icon: '🎒' },
  { id: 'chronicle', label: 'Chronicle', icon: '📜' },
  { id: 'camp', label: 'Camp', icon: '🏕' },
];

const NOTES_STORAGE_KEY = 'at_player_journal';

function loadNotes(username) {
  try {
    const data = JSON.parse(localStorage.getItem(NOTES_STORAGE_KEY) || '{}');
    return data[username] || '';
  } catch { return ''; }
}

function saveNotes(username, text) {
  try {
    const data = JSON.parse(localStorage.getItem(NOTES_STORAGE_KEY) || '{}');
    data[username] = text;
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(data));
  } catch { /* ignore */ }
}

export default function UnifiedDrawer({ activeTab, onTabChange, onClose, onOpenRest, onOpenSave, onOpenOracle, onOpenContext }) {
  const { state, dispatch } = useGame();
  const [heroView, setHeroView] = useState('sheet');
  const [chronicleView, setChronicleView] = useState('threads');
  const [chronicleQuery, setChronicleQuery] = useState('');
  const [notes, setNotes] = useState(() => loadNotes(state.username));

  const invCount = state.inventory?.length || 0;
  const activeLeads = (state.quests?.active?.length || 0) + (state.worldClocks?.length || 0);
  const hasSpells = (state.knownSpells?.length || 0) > 0
    || Object.values(state.spellSlots || {}).some(s => s?.max > 0);

  const handleNotesChange = (e) => {
    setNotes(e.target.value);
    saveNotes(state.username, e.target.value);
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="panel-drawer unified-drawer" role="dialog" aria-modal="true" aria-label="Wanderer drawer">
        <div className="panel-drawer-header">
          <span className="panel-drawer-title">
            {DRAWER_TABS.find(t => t.id === activeTab)?.label || 'Hero'}
          </span>
          <button className="panel-drawer-close" onClick={onClose} aria-label="Close drawer">&times;</button>
        </div>

        <div className="drawer-tabs">
          {DRAWER_TABS.map(t => {
            const badge = t.id === 'pack' && invCount > 0 ? invCount : t.id === 'chronicle' && activeLeads > 0 ? activeLeads : null;
            return (
              <button
                key={t.id}
                className={`drawer-tab ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => onTabChange(t.id)}
              >
                <span>{t.icon} {t.label}</span>
                {badge && <span className="drawer-tab-badge">{badge}</span>}
              </button>
            );
          })}
        </div>

        <div className="drawer-content">
          {activeTab === 'hero' && (
            <div className="unified-pane">
              {hasSpells && (
                <div className="unified-subtabs">
                  <button className={`unified-subtab ${heroView === 'sheet' ? 'active' : ''}`} onClick={() => setHeroView('sheet')}>Character</button>
                  <button className={`unified-subtab ${heroView === 'spells' ? 'active' : ''}`} onClick={() => setHeroView('spells')}>Spells</button>
                </div>
              )}
              {heroView === 'spells' && hasSpells ? <Spellbook /> : <CharacterSheet />}
              <div className="camp-card">
                <h4>Reading &amp; Telemetry Preferences</h4>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`btn-tiny ${state.readingPrefs?.dyslexiaFont ? 'active' : ''}`}
                    onClick={() => dispatch('SET_READING_PREFS', { dyslexiaFont: !state.readingPrefs?.dyslexiaFont })}
                  >
                    Dyslexia Font: {state.readingPrefs?.dyslexiaFont ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    className="btn-tiny"
                    onClick={() => dispatch('SET_READING_PREFS', { lineHeight: (state.readingPrefs?.lineHeight || 1.65) >= 1.9 ? 1.55 : Number(((state.readingPrefs?.lineHeight || 1.65) + 0.15).toFixed(2)) })}
                  >
                    Line Height: {state.readingPrefs?.lineHeight || 1.65}
                  </button>
                  {(state.rlvrScores || []).length > 0 && (
                    <small style={{ opacity: 0.75 }}>
                      RLVR Quality: {(state.rlvrScores[state.rlvrScores.length - 1]?.reward ?? 0).toFixed(2)}
                    </small>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pack' && <Inventory />}

          {activeTab === 'chronicle' && (
            <div className="unified-pane">
              <div className="unified-subtabs">
                <button className={`unified-subtab ${chronicleView === 'threads' ? 'active' : ''}`} onClick={() => setChronicleView('threads')}>Clocks &amp; Leads</button>
                <button className={`unified-subtab ${chronicleView === 'memory' ? 'active' : ''}`} onClick={() => setChronicleView('memory')}>Memory DB</button>
                <button className={`unified-subtab ${chronicleView === 'codex' ? 'active' : ''}`} onClick={() => setChronicleView('codex')}>World Codex</button>
                <button className={`unified-subtab ${chronicleView === 'journal' ? 'active' : ''}`} onClick={() => setChronicleView('journal')}>Hero Journal</button>
                <button className={`unified-subtab ${chronicleView === 'notes' ? 'active' : ''}`} onClick={() => setChronicleView('notes')}>Notes</button>
              </div>

              {chronicleView === 'memory' && <MemoryInspector />}

              {chronicleView === 'threads' && (
                <div className="chronicle-threads">
                  <input
                    type="search"
                    className="chronicle-search-input"
                    value={chronicleQuery}
                    onChange={e => setChronicleQuery(e.target.value)}
                    placeholder="Search past turns, NPCs, or places…"
                    aria-label="Search chronicle"
                  />
                  {chronicleQuery.trim().length >= 2 && (() => {
                    const q = chronicleQuery.trim().toLowerCase();
                    const matches = (state.history || [])
                      .filter(e => e?.type === 'narration' && (
                        String(e.text || '').toLowerCase().includes(q)
                        || String(e.sceneMeta?.location || '').toLowerCase().includes(q)
                      ))
                      .slice(-8)
                      .reverse();
                    return (
                      <div className="clock-list">
                        <span className="quest-section-label">Search results ({matches.length})</span>
                        {matches.length === 0 ? <small>No matching passages.</small> : matches.map((m, idx) => (
                          <div key={idx} className="clock-card pinned-clue-card">
                            <div className="clock-card-head">
                              <small>Day {m.sceneMeta?.day || state.day || 1} · {m.sceneMeta?.location || state.currentLocation}</small>
                              <button type="button" className="btn-tiny" onClick={() => dispatch('PIN_CLUE', { text: String(m.text || '').slice(0, 220), location: m.sceneMeta?.location || state.currentLocation, day: m.sceneMeta?.day || state.day || 1, turn: m.turn || 0 })}>📌 Pin</button>
                            </div>
                            <p>{String(m.text || '').slice(0, 180)}{String(m.text || '').length > 180 ? '…' : ''}</p>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                  {(state.timelineBranches || []).length > 0 && (
                    <div className="clock-list">
                      <span className="quest-section-label">Chronicle Timelines ({state.activeBranchId || 'main'})</span>
                      <div className="timeline-branch-row">
                        {state.timelineBranches.map(b => {
                          const isCurrent = b.id === (state.activeBranchId || 'main');
                          return (
                            <button
                              key={b.id}
                              type="button"
                              className={`btn-tiny${isCurrent ? ' active' : ''}`}
                              disabled={state.loading || isCurrent || !b.snapshot}
                              onClick={() => {
                                dispatch('SWITCH_TIMELINE', b.id);
                                setTimeout(() => dispatch('SET_TOAST', null), 2400);
                              }}
                            >
                              {isCurrent ? '✓ Active' : !b.snapshot ? 'Needs full save' : 'Switch'}: {b.label} (T{b.turn})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {(state.worldOffers || []).length > 0 && (
                    <div className="clock-list">
                      <span className="quest-section-label">Offers &amp; Promises</span>
                      {state.worldOffers.slice(-6).reverse().map(offer => (
                        <div key={offer.id} className="clock-card">
                          <div className="clock-card-head">
                            <strong>{offer.title}</strong>
                            <span>{offer.status}{offer.rewardGold > 0 ? ` · ${offer.rewardGold}gp` : ''}</span>
                          </div>
                          {offer.terms && <p>{offer.terms}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                  {(state.pinnedClues || []).length > 0 && (
                    <div className="clock-list">
                      <span className="quest-section-label">Pinned Clues ({state.pinnedClues.length})</span>
                      {state.pinnedClues.slice(0, 8).map(clue => (
                        <div key={clue.id} className="clock-card pinned-clue-card">
                          <div className="clock-card-head">
                            <small>Day {clue.day} · {clue.location}</small>
                            <button type="button" className="btn-tiny" onClick={() => dispatch('UNPIN_CLUE', clue.id)} aria-label="Unpin clue">✕</button>
                          </div>
                          <p>{clue.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {(state.vows || []).length > 0 && (
                    <div className="clock-list">
                      <span className="quest-section-label">Sworn Vows</span>
                      {state.vows.map(vow => (
                        <div key={vow.id} className="clock-card">
                          <div className="clock-card-head">
                            <strong>{vow.title}</strong>
                            <span>{vow.progress}/{vow.max || 10}</span>
                          </div>
                          <div className="clock-bar"><i style={{ width: `${Math.min(100, ((vow.progress || 0) / (vow.max || 10)) * 100)}%` }} /></div>
                        </div>
                      ))}
                    </div>
                  )}
                  {(state.worldClocks || []).length > 0 && (
                    <div className="clock-list">
                      <span className="quest-section-label">Living World Clocks</span>
                      {state.worldClocks.map(clock => (
                        <div key={clock.id} className="clock-card">
                          <div className="clock-card-head">
                            <strong>{clock.name}</strong>
                            <span>{clock.progress}/{clock.max}</span>
                          </div>
                          <div className="clock-bar"><i style={{ width: `${Math.min(100, (clock.progress / Math.max(1, clock.max)) * 100)}%` }} /></div>
                          <small>{clock.location}{clock.faction ? ` · ${clock.faction}` : ''}</small>
                          {clock.summary && <p>{clock.summary}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                  <QuestLog />
                </div>
              )}

              {chronicleView === 'codex' && <Codex />}

              {chronicleView === 'journal' && (
                <div className="unified-notes">
                  <p className="unified-notes-hint">Diegetic hero journal (entries may become unreliable when cursed or corrupted).</p>
                  {(state.journalEntries || []).length === 0 ? (
                    <p style={{ opacity: 0.7 }}>No journal entries written yet.</p>
                  ) : (
                    (state.journalEntries || []).slice(-12).reverse().map(j => (
                      <div key={j.id} className="clock-card" style={{ marginBottom: '0.45rem' }}>
                        <small>Day {j.day} · T{j.turn} · {j.location}{j.unreliable ? ' · ⚠ Unreliable' : ''}</small>
                        <p style={{ margin: '0.2rem 0 0' }}>{j.text}</p>
                      </div>
                    ))
                  )}
                </div>
              )}

              {chronicleView === 'notes' && (
                <div className="unified-notes">
                  <p className="unified-notes-hint">Private wanderer notes (auto-saved locally; never sent to the AI).</p>
                  <textarea
                    className="player-journal-textarea"
                    rows={12}
                    value={notes}
                    onChange={handleNotesChange}
                    placeholder="Jot down rumors, NPC secrets, hex clues, or plans..."
                  />
                  <div className="unified-notes-actions">
                    <button type="button" className="btn-tiny" onClick={onOpenContext}>Inspect AI Memory</button>
                  </div>
                </div>
              )}
              <div className="camp-card">
                <h4>Reading &amp; Telemetry Preferences</h4>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`btn-tiny ${state.readingPrefs?.dyslexiaFont ? 'active' : ''}`}
                    onClick={() => dispatch('SET_READING_PREFS', { dyslexiaFont: !state.readingPrefs?.dyslexiaFont })}
                  >
                    Dyslexia Font: {state.readingPrefs?.dyslexiaFont ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    className="btn-tiny"
                    onClick={() => dispatch('SET_READING_PREFS', { lineHeight: (state.readingPrefs?.lineHeight || 1.65) >= 1.9 ? 1.55 : Number(((state.readingPrefs?.lineHeight || 1.65) + 0.15).toFixed(2)) })}
                  >
                    Line Height: {state.readingPrefs?.lineHeight || 1.65}
                  </button>
                  {(state.rlvrScores || []).length > 0 && (
                    <small style={{ opacity: 0.75 }}>
                      RLVR Quality: {(state.rlvrScores[state.rlvrScores.length - 1]?.reward ?? 0).toFixed(2)}
                    </small>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'camp' && (
            <div className="camp-pane">
              <div className="camp-card">
                <h4>Make Camp &amp; Recover</h4>
                <p>Short rest spends Hit Dice; Long rest restores HP/slots and advances the living world by one day.</p>
                <button type="button" className="btn-primary" onClick={onOpenRest}>Open Rest &amp; Recovery</button>
              </div>
              <div className="camp-card">
                <h4>Save &amp; Load</h4>
                <p>Autosave runs every turn. Manage manual checkpoint slots anytime.</p>
                <button type="button" className="btn-ghost" onClick={onOpenSave}>Open Save Slots</button>
              </div>
              <div className="camp-card">
                <h4>Oracle of Fate</h4>
                <p>Ask yes/no fate questions whenever you want chance to decide a world detail.</p>
                <button type="button" className="btn-ghost" onClick={onOpenOracle}>Open Oracle (Ctrl+O)</button>
              </div>
              {(state.companions || []).length > 0 && (
                <div className="camp-card">
                  <h4>Party &amp; Gambits ({maxGambitSlotsForRank(state.guildRank)} slots)</h4>
                  {state.companions.map(comp => (
                    <div key={comp.name} className="camp-companion-row">
                      <div>
                        <strong>{comp.name}</strong> <small>{comp.class || 'Ally'} · {comp.preset || 'vanguard'}</small>
                      </div>
                      <select
                        className="btn-tiny"
                        value={comp.preset || 'vanguard'}
                        onChange={(e) => {
                          const preset = e.target.value;
                          dispatch('UPDATE_COMPANION', { name: comp.name, preset, gambits: GAMBIT_PRESETS[preset] });
                        }}
                      >
                        <option value="vanguard">Vanguard</option>
                        <option value="healer">Healer</option>
                        <option value="trickster">Trickster</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}
              {(state.unlockedSystems?.guild || (state.turn || 0) >= 3 || (state.resources?.gold || 0) >= 150) && (
                <div className="camp-card">
                  <h4>Guild Rank ({state.guildRank || 'Copper'} · {state.guildPoints || 0} pts)</h4>
                  <p>{(GUILD_RANKS.find(r => r.rank === (state.guildRank || 'Copper')) || GUILD_RANKS[0]).perk}</p>
                  {ASPIRATIONAL_SINKS.map(sink => {
                    const owned = Boolean((state.safehouse?.upgrades || []).includes(sink.id) || (sink.id === 'aurelia_safehouse' && state.safehouse?.owned));
                    return (
                      <div key={sink.id} className="camp-faction-row">
                        <span title={sink.desc}>{sink.name}</span>
                        {owned ? (
                          <span className="sink-owned">Owned</span>
                        ) : (
                          <button
                            type="button"
                            className="btn-tiny"
                            disabled={(state.resources?.gold || 0) < sink.cost}
                            onClick={() => {
                              if (owned || (state.resources?.gold || 0) < sink.cost) return;
                              dispatch('ADJUST_RESOURCE', { resource: 'gold', delta: -sink.cost });
                              dispatch('UPGRADE_SAFEHOUSE', { upgrade: sink.id, level: (state.safehouse?.level || 0) + 1 });
                              dispatch('ADD_GUILD_POINTS', 15);
                              dispatch('ADD_SYSTEM', { text: `Purchased ${sink.name} (${sink.cost} gp)! ${sink.desc}` });
                            }}
                          >
                            {sink.cost} gp
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {(state.factions || []).length > 0 && (
                <div className="camp-card">
                  <h4>Regional Factions &amp; Pact Rituals</h4>
                  <div className="camp-factions">
                    {state.factions.map(f => (
                      <div key={f.id || f.name} className="camp-faction-row">
                        <div>
                          <strong>{f.name}</strong>
                          {f.clock && <small> · Clock {f.clock.progress}/{f.clock.max}</small>}
                        </div>
                        <div className="camp-faction-actions">
                          <span>{f.standing >= 0 ? `+${f.standing}` : f.standing}</span>
                          <button
                            type="button"
                            className="btn-tiny"
                            disabled={(f.standing || 0) < 2 || (!Object.values(state.worldGraph?.nodes || {}).some(n => n.status === 'unseen') && !(state.worldClocks || []).some(c => c.progress > 0 && c.progress < c.max))}
                            title="Spend 2 Standing to reveal an unseen Atlas lead or ease an active World Clock (-1)"
                            onClick={() => {
                              const unseen = Object.values(state.worldGraph?.nodes || {}).find(n => n.status === 'unseen');
                              const activeClock = (state.worldClocks || []).find(c => c.progress > 0 && c.progress < c.max);
                              if (!unseen && !activeClock) return;
                              const res = spendFactionFavor(f, 2, unseen ? 'hidden Atlas lead' : `easing ${activeClock.name}`);
                              if (!res.ok) return;
                              dispatch('SET_FACTION_STANDING', { name: f.name, standing: -2 });
                              if (unseen) {
                                dispatch('REVEAL_ATLAS_NODE', { name: unseen.name });
                                dispatch('ADD_SYSTEM', { text: `${res.message} Charted: ${unseen.name}.` });
                              } else if (activeClock) {
                                dispatch('ADVANCE_WORLD_CLOCK', { id: activeClock.id, delta: -1 });
                                dispatch('ADD_SYSTEM', { text: `${res.message} Eased clock "${activeClock.name}" by 1 segment.` });
                              }
                            }}
                          >
                            Pact (2)
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="camp-card">
                <h4>Reading &amp; Telemetry Preferences</h4>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`btn-tiny ${state.readingPrefs?.dyslexiaFont ? 'active' : ''}`}
                    onClick={() => dispatch('SET_READING_PREFS', { dyslexiaFont: !state.readingPrefs?.dyslexiaFont })}
                  >
                    Dyslexia Font: {state.readingPrefs?.dyslexiaFont ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    className="btn-tiny"
                    onClick={() => dispatch('SET_READING_PREFS', { lineHeight: (state.readingPrefs?.lineHeight || 1.65) >= 1.9 ? 1.55 : Number(((state.readingPrefs?.lineHeight || 1.65) + 0.15).toFixed(2)) })}
                  >
                    Line Height: {state.readingPrefs?.lineHeight || 1.65}
                  </button>
                  {(state.rlvrScores || []).length > 0 && (
                    <small style={{ opacity: 0.75 }}>
                      RLVR Quality: {(state.rlvrScores[state.rlvrScores.length - 1]?.reward ?? 0).toFixed(2)}
                    </small>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
