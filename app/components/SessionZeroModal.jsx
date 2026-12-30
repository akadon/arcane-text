/**
 * 6-Question Session Zero Onboarding Wizard.
 * Compiles tone, combat crunch (Story / Tactical / Crunch), Storyteller profile,
 * Campaign Mode (Standard / One-Shot / Daily Seed / Time Loop / Inverted Dungeon / Helios-9),
 * Lines & Veils, and Starting Attitude directly into live state.
 */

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
      dispatch('ADD_SYSTEM', { text: `✦ Session Zero configured: ${crunch} combat · ${storyteller} pacing · ${tone} tone.` });
    }
    onClose?.();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Session Zero Wizard">
      <div className="modal-card" style={{ maxWidth: '520px', width: '94vw', padding: '1rem 1.2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
          <h3 style={{ margin: 0 }}>Session Zero</h3>
          <button type="button" className="btn-tiny" onClick={onClose}>✕</button>
        </div>
        <form onSubmit={handleApply} style={{ display: 'grid', gap: '0.65rem', fontSize: '0.86rem' }}>
          <label>1. Tone
            <select value={tone} onChange={e => setTone(e.target.value)} style={{ width: '100%' }}>
              <option value="epic">Epic</option>
              <option value="grim">Grim</option>
              <option value="mysterious">Mysterious</option>
              <option value="tense">Tense</option>
              <option value="lighthearted">Lighthearted</option>
            </select>
          </label>
          <label>2. Combat Crunch
            <select value={crunch} onChange={e => setCrunch(e.target.value)} style={{ width: '100%' }}>
              <option value="story">Story (Cairn Auto-Hit &amp; Scars)</option>
              <option value="tactical">Tactical (4-Zone &amp; 5e Masteries)</option>
              <option value="crunch">Crunch (PF2e 3-Action, Mythras &amp; Posture)</option>
            </select>
          </label>
          <label>3. Storyteller Pacing
            <select value={storyteller} onChange={e => setStoryteller(e.target.value)} style={{ width: '100%' }}>
              <option value="cassandra">Cassandra (Steady Rising Arcs)</option>
              <option value="phoebe">Phoebe (Long Calm Lulls)</option>
              <option value="randy">Randy (High-Variance Wild Sandbox)</option>
            </select>
          </label>
          <label>4. Campaign Format
            <select value={mode} onChange={e => setMode(e.target.value)} style={{ width: '100%' }}>
              <option value="standard">Standard Open Sandbox</option>
              <option value="oneshot">One-Shot 5-Room Adventure</option>
              <option value="daily_seed">Daily Seed Challenge (Ironman)</option>
              <option value="timeloop">Time-Loop Mystery (Retain Knowledge)</option>
              <option value="inverted_dungeon">Inverted Dungeon (Defend Vault)</option>
              <option value="helios_guided">Helios-9 Derelict Station (Guided)</option>
            </select>
          </label>
          <label>5. Starting Realm &amp; Attitude
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <select value={realm} onChange={e => setRealm(e.target.value)} style={{ flex: 1 }}>
                <option value="fantasy">Aurelia (Fantasy)</option>
                <option value="scifi">Helios-9 (Sci-Fi Reactor)</option>
              </select>
              <select value={attitude} onChange={e => setAttitude(e.target.value)} style={{ flex: 1 }}>
                <option value="friendly">Friendly</option>
                <option value="playful">Playful</option>
                <option value="distanced">Distanced</option>
                <option value="intimidating">Intimidating</option>
                <option value="vulnerable">Vulnerable</option>
              </select>
            </div>
          </label>
          <label>6. Lines &amp; Veils (comma-separated)
            <input type="text" value={linesVeils} onChange={e => setLinesVeils(e.target.value)} placeholder="e.g. spiders, body horror" style={{ width: '100%' }} />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.3rem' }}>
            <button type="button" className="btn-tiny" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-tiny active">Apply Session Zero</button>
          </div>
        </form>
      </div>
    </div>
  );
}
