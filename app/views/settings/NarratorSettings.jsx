import { useState } from 'react';
import { SAMPLING_PRESETS, setNarratorPrefs } from '../../../ai/routing/ai-config';
import {
  AGENT_IDS,
  AGENT_SPECS,
  COUNCIL_PRESETS,
  getAgentCouncilPrefs,
  setAgentCouncilPrefs,
  getAgentMetrics,
} from '../../../ai/agents/index';

function NarratorSettings({
  state, dispatch, usage, status, utilityUsage,
  comfyOnline, narratorPrefs, setNarratorPrefsState,
}) {
  const [councilPrefs, setCouncilPrefs] = useState(() => getAgentCouncilPrefs());
  const metrics = getAgentMetrics();
  return (
    <>
    <details className="preference-fold ">
      <summary>Narrator & difficulty</summary>
    {/* Difficulty */}
    <div className="settings-section">
      <span className="settings-label">Difficulty</span>
      <div className="settings-row">
        {['Easy', 'Medium', 'Hard'].map(d => (
          <button
            key={d}
            className={`settings-opt ${state.difficulty === d ? 'active' : ''}`}
            onClick={() => dispatch('SET_DIFFICULTY', d)}
          >
            {d}
          </button>
        ))}
      </div>
    </div>
    <section className="settings-section narrator-settings" aria-label="Narration and art">
      <span className="settings-label">AI Game Master</span>
      <div className="provider-line">
        <strong>Automatic narrator</strong>
        <span role="status">{!status ? 'Checking…' : !status.connected ? 'Server offline'
          : status.configured ? 'Key saved' : 'Key missing'}</span>
      </div>
      <p>Story, dialogue and scene hints use your campaign context. AI play uses credits.</p>
      <p>{usage.replies} replies this session{usage.tokens ? ` · ${usage.tokens.toLocaleString()} reported tokens` : ''}</p>

      <p>Every story message starts with Command Code DeepSeek. If it fails, your scene goes to OpenUncensored in order — DeepSeek 1214, GLM 5.3 Flash, DeepSeek 1017, then 0910. Each attempt may use credits. Stop cancels further attempts.</p>
      <span className="settings-label" style={{ marginTop: 6 }}>Prose Sampling</span>
      <div className="settings-row">
        {Object.values(SAMPLING_PRESETS).map(sp => (
          <button
            key={sp.id}
            className={`settings-opt ${narratorPrefs.samplingPreset === sp.id ? 'active' : ''}`}
            title={sp.desc}
            onClick={() => setNarratorPrefsState(setNarratorPrefs({ samplingPreset: sp.id }))}
          >
            {sp.label}
          </button>
        ))}
      </div>
      {status && !status.configured && <p>Run <code>npm run setup:text</code> on this PC and restart the game server.</p>}
      <div className="provider-line utility-status">
        <strong>{status?.utility === 'custom' ? 'Custom provider' : 'Command Code'}</strong>
        <span role="status">{!status ? 'Checking…' : !status.connected ? 'Server offline'
          : status.light ? 'Key saved' : 'Key missing'}</span>
      </div>
      <p>Gear reviews use visible stats, equipment slots, HP and combat status. Rules and potion tips use preset topics.</p>
      <p>{utilityUsage.replies} replies this session{utilityUsage.tokens ? ` · ${utilityUsage.tokens.toLocaleString()} reported tokens` : ''}</p>
      {status?.connected && !status.light && <p>Run <code>npm run setup:commandcode</code> and restart the game server.</p>}
      <div className="provider-line"><strong>Local art · ComfyUI</strong>
        <span>{comfyOnline === null ? 'Checking…' : comfyOnline ? 'Online' : 'Offline'}</span>
      </div>
      <p>Start art with <code>npm run comfy</code>. You can play while the image renders.</p>
      <span className="settings-label" style={{ marginTop: 8 }}>Specialist Agents (Multi-Chat)</span>
      <div className="settings-row">
        {Object.values(COUNCIL_PRESETS).map(preset => (
          <button
            key={preset.id}
            type="button"
            className={`settings-opt ${councilPrefs.preset === preset.id ? 'active' : ''}`}
            title={preset.desc}
            onClick={() => setCouncilPrefs(setAgentCouncilPrefs({ preset: preset.id }))}
          >
            {preset.label}
          </button>
        ))}
      </div>
      {councilPrefs.enabled && (
        <div style={{ marginTop: 6 }}>
          {[
            ['Pre-Turn & Stakes', id => AGENT_SPECS[id]?.group === 'pre'],
            ['NPC Minds & Companions', id => AGENT_SPECS[id]?.group === 'minds'],
            ['Post-Turn Detectors', id => AGENT_SPECS[id]?.group === 'post'],
            ['World & Interactive', id => ['world', 'interactive'].includes(AGENT_SPECS[id]?.group)],
          ].map(([title, pred]) => (
            <div key={title} style={{ marginBottom: 4 }}>
              <small style={{ display: 'block', opacity: 0.72, marginBottom: 2 }}>{title}</small>
              <div className="settings-row" style={{ flexWrap: 'wrap', gap: 4 }}>
                {AGENT_IDS.filter(pred).map(id => {
                  const spec = AGENT_SPECS[id];
                  const stat = metrics[id];
                  const active = councilPrefs.agents?.[id] !== false;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`settings-opt ${active ? 'active' : ''}`}
                      title={`${spec.desc}${stat?.calls ? ` (${stat.calls} calls, avg ${stat.avgMs}ms)` : ''}`}
                      onClick={() => setCouncilPrefs(setAgentCouncilPrefs({ agents: { [id]: !active } }))}
                    >
                      {spec.shortLabel}{stat?.calls ? ` · ${stat.calls}` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      <p>Each specialist runs a small focused chat starting on Command Code DeepSeek before falling back to OpenUncensored, and degrades offline cleanly.</p>
    </section>
    </details>
    </>
  );
}

export { NarratorSettings };
