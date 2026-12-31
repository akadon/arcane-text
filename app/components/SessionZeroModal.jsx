import { useState } from 'react';
import { applySessionZero, generateOneShotCampaign, buildDailySeedConfig, buildHeliosGuidedOpening } from '../../engine/core/campaign-modes.js';

export function SessionZeroModal({ state, dispatch, onClose }) {
  const [tone, setTone] = useState(state.sessionZero?.tone || 'epic');
  const [crunch, setCrunch] = useState(state.combatStyle || 'tactical');
  const [storyteller, setStoryteller] = useState(state.sessionZero?.storyteller || 'cassandra');
  const [mode, setMode] = useState(state.campaignMode || 'standard');
  const [realm, setRealm] = useState(state.locationEnvironment === 'scifi' ? 'scifi' : 'fantasy');
  const [attitude, setAttitude] = useState(state.attitude || 'distanced');
  const [linesVeils, setLinesVeils] = useState((state.sessionZero?.linesVeils || []).join(', '));
  const [forbiddenTropes, setForbiddenTropes] = useState((state.sessionZero?.forbiddenTropes || []).join(', '));

  const handleApply = (e) => {
    e.preventDefault();
    const patch = applySessionZero(state, {
      tone,
      crunch,
      storyteller,
      mode,
      realm,
      attitude,
      linesVeils: linesVeils.split(',').map(s => s.trim()).filter(Boolean),
      forbiddenTropes: forbiddenTropes.split(',').map(s => s.trim()).filter(Boolean),
    });
    dispatch('SET_COMBAT_STYLE', patch.combatStyle);
    dispatch('SET_MOOD', patch.narrativeMood);
    dispatch('SET_ATTITUDE', patch.attitude);
    dispatch('SET_CAMPAIGN_MODE', patch.campaignMode);
    dispatch('SET_INTENSITY_DIRECTOR', patch.intensityDirector);
    dispatch('SET_SESSION_ZERO', patch.sessionZero);
    if (patch.timeLoop) dispatch('UPDATE_TIME_LOOP', patch.timeLoop);
    if (patch.reactor) dispatch('SET_REACTOR', patch.reactor);
    if (mode === 'oneshot') {
      const oneshot = generateOneShotCampaign(state.rngSeed || 2026);
      dispatch('ADD_SYSTEM', { text: `🗺 One-Shot Started: ${oneshot.rooms[0].title} — ${oneshot.rooms[0].beat} (12-turn cap).` });
    } else if (mode === 'daily_seed') {
      const daily = buildDailySeedConfig();
      dispatch('SET_RNG_SEED', daily.seed);
      dispatch('TOGGLE_IRONMAN', true);
      dispatch('ADD_SYSTEM', { text: `📅 Daily Seed ${daily.code}: ${daily.constraint}.` });
    } else if (mode === 'helios_guided') {
      dispatch('SET_LOCATION', { name: 'Helios-9 Relay 7', environment: 'scifi', summary: 'Quarantined derelict relay ring.' });
      dispatch('ADD_SYSTEM', { text: buildHeliosGuidedOpening(state.character) });
    } else {
      dispatch('ADD_SYSTEM', { text: `✦ Campaign setup updated: ${crunch} combat · ${storyteller} pacing · ${tone} tone.` });
    }
    onClose?.();
  };

  return (
    <div className="arcane-modal-backdrop" role="dialog" aria-modal="true" aria-label="Campaign Setup" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="arcane-modal">
        <div className="arcane-modal-head">
          <div>
            <span className="arcane-modal-kicker">Rules &amp; Pacing</span>
            <h2>Campaign Setup</h2>
          </div>
          <button type="button" className="arcane-close-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <p className="arcane-modal-lead">
          Adjust how your campaign feels, how detailed combat rolls are, and how often danger escalates.
        </p>

        <form className="arcane-modal-body" onSubmit={handleApply}>
          <div className="arcane-form-grid">
            <label className="arcane-field">
              <span>Story Tone</span>
              <select className="arcane-select" value={tone} onChange={e => setTone(e.target.value)}>
                <option value="epic">Epic Fantasy</option>
                <option value="grim">Grim &amp; Gritty</option>
                <option value="mysterious">Mysterious</option>
                <option value="tense">Tense &amp; High-Stakes</option>
                <option value="lighthearted">Lighthearted</option>
              </select>
            </label>

            <label className="arcane-field">
              <span>Combat Rules Depth</span>
              <select className="arcane-select" value={crunch} onChange={e => setCrunch(e.target.value)}>
                <option value="story">Story (Light &amp; Narrative)</option>
                <option value="tactical">Tactical (Zones &amp; Masteries)</option>
                <option value="crunch">Crunch (3-Action &amp; Posture)</option>
              </select>
            </label>

            <label className="arcane-field">
              <span>Pacing Director</span>
              <select className="arcane-select" value={storyteller} onChange={e => setStoryteller(e.target.value)}>
                <option value="cassandra">Cassandra — Steady rising arcs</option>
                <option value="phoebe">Phoebe — Longer calm lulls</option>
                <option value="randy">Randy — Unpredictable sandbox</option>
              </select>
            </label>

            <label className="arcane-field">
              <span>Campaign Format</span>
              <select className="arcane-select" value={mode} onChange={e => setMode(e.target.value)}>
                <option value="standard">Standard Open Sandbox</option>
                <option value="oneshot">One-Shot 5-Room Adventure</option>
                <option value="daily_seed">Daily Seed Challenge (Ironman)</option>
                <option value="timeloop">Time-Loop Mystery</option>
                <option value="inverted_dungeon">Inverted Dungeon (Defend Vault)</option>
                <option value="helios_guided">Helios-9 Derelict Station</option>
              </select>
            </label>

            <label className="arcane-field">
              <span>Starting Realm</span>
              <select className="arcane-select" value={realm} onChange={e => setRealm(e.target.value)}>
                <option value="fantasy">Aurelia (Fantasy)</option>
                <option value="scifi">Helios-9 (Sci-Fi)</option>
              </select>
            </label>

            <label className="arcane-field">
              <span>Default Demeanor</span>
              <select className="arcane-select" value={attitude} onChange={e => setAttitude(e.target.value)}>
                <option value="friendly">Warm / Friendly</option>
                <option value="playful">Wry / Playful</option>
                <option value="distanced">Cool / Guarded</option>
                <option value="intimidating">Hard / Intimidating</option>
                <option value="vulnerable">Open / Candid</option>
              </select>
            </label>
          </div>

          <label className="arcane-field">
            <span>Topics to Avoid (optional, comma-separated)</span>
            <input className="arcane-input" type="text" value={linesVeils} onChange={e => setLinesVeils(e.target.value)} placeholder="e.g. spiders, claustrophobia" />
          </label>

          <label className="arcane-field">
            <span>Forbidden Tropes &amp; Behaviors (optional, comma-separated)</span>
            <input className="arcane-input" type="text" value={forbiddenTropes} onChange={e => setForbiddenTropes(e.target.value)} placeholder="e.g. predatory growling, sudden amnesia, melodramatic speeches, instant trust" />
          </label>

          <div className="arcane-modal-actions">
            <button type="button" className="arcane-btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="arcane-btn-primary">Save Campaign Setup</button>
          </div>
        </form>
      </div>
    </div>
  );
}
