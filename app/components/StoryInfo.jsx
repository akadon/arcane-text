import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/GameContext.jsx';
import { requestStory } from '../../ai/narrator/ai-narrate';
import { stripNarrativeArtifacts } from '../../ai/narrator/ai-parser';
import { runLoreOracleAgent } from '../../ai/agents/index';
import { enrichSubjectCanon } from '../../ai/agents/canon-enrich.js';
import { queryEvidenceForSubject } from '../../engine/memory/evidence-graph';

const SCENE_QUICK_QUESTIONS = [
  'Who is nearby right now?',
  'What stands out in this place?',
  'Are there any visible exits or risks?',
];

const NPC_QUICK_QUESTIONS = [
  'What species & look do they have?',
  'What is their voice and vibe?',
  'Make them a fox-kin with vivid details',
];

export default function StoryInfo({ state, subject, close }) {
  const { dispatch } = useGame();
  const panel = useRef(null);
  const controller = useRef(null);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState(subject.question || '');
  const [canonSavedNote, setCanonSavedNote] = useState('');

  const data = subject.data || {};
  const name = data.name || subject.text;
  const subjType = String(subject.type || '').toLowerCase();
  const isNpc = subjType === 'npc' || (Boolean(name) && (state.codex?.npcs || []).some(n => n?.name?.toLowerCase() === String(name).toLowerCase()));
  const codexCategory = isNpc ? 'npcs' : subjType === 'location' ? 'locations' : subjType === 'item' ? 'items' : 'npcs';
  const liveCodexEntry = name
    ? (state.codex?.[codexCategory] || []).find(e => e?.name?.toLowerCase() === String(name).toLowerCase()) || null
    : null;

  const [weaveCanon, setWeaveCanon] = useState(Boolean(name));
  const passages = state.history.filter(e => e.type === 'narration');
  const mention = name && passages.findLast(e => e.text.toLowerCase().includes(name.toLowerCase()));
  const scene = passages.at(-1);
  const linkedEvidence = queryEvidenceForSubject(state, name || state.currentLocation)
    .filter(item => item.label.toLowerCase() !== String(name || state.currentLocation || '').toLowerCase())
    .slice(0, 6);

  const effectiveDesc = liveCodexEntry?.description || data.description || data.summary || '';
  const details = [
    liveCodexEntry?.species,
    liveCodexEntry?.role,
    data.type,
    data.rarity,
    data.value != null && `${data.value} gp`,
    data.faction,
    ...Object.entries(data.stats || {}).filter(([, n]) => typeof n !== 'object').map(([k, n]) => `${k} ${n}`),
    ...(data.effects || []).map(e => [e.kind, e.dice].filter(Boolean).join(' ')),
  ].filter(Boolean);

  useEffect(() => {
    panel.current?.showModal();
    return () => controller.current?.abort();
  }, []);

  const persistCanonToState = (res) => {
    if (!name || !res) return;
    const entry = {
      name,
      ...(res.species ? { species: res.species } : {}),
      ...(res.role ? { role: res.role } : {}),
      ...(res.appearance ? { appearance: res.appearance } : {}),
      description: res.canonSummary || res.answer || effectiveDesc,
    };
    dispatch('ADD_CODEX', { category: codexCategory, entry });
    if (codexCategory === 'npcs') {
      dispatch('NPC_MEMORY', {
        name,
        knowledge: [res.species, res.appearance || res.canonSummary].filter(Boolean).join(' — '),
        location: state.currentLocation || '',
      });
    }
    setCanonSavedNote('✓ Saved to story canon — the narrator & scene art will use these details in future turns.');
  };

  const runEnrich = async (promptText = '') => {
    if (busy || !name) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setAnswer('');
    setCanonSavedNote('');
    try {
      const res = await enrichSubjectCanon(state, {
        name,
        type: isNpc ? 'npc' : (subjType || 'subject'),
        existingDesc: effectiveDesc,
        mention: mention?.text || '',
        question: promptText,
      }, request.signal);
      if (request.signal.aborted) return;
      setAnswer(res.answer || '');
      if (res.ok && res.answer) persistCanonToState(res);
    } catch (error) {
      if (!request.signal.aborted) setAnswer(error.message);
    } finally {
      setBusy(false);
    }
  };

  const ask = async (event) => {
    event.preventDefault();
    if (busy || !question.trim()) return;
    if (weaveCanon && name) {
      await runEnrich(question.trim());
      return;
    }
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setAnswer('');
    setCanonSavedNote('');
    try {
      const agentRes = await runLoreOracleAgent(state, {
        question,
        subject: { name, type: subject.type, details, description: effectiveDesc, mention: mention?.text },
        mode: 'info',
      }, { signal: request.signal });
      if (agentRes?.ok && agentRes.data?.answer) {
        setAnswer(agentRes.data.answer);
        return;
      }
      if (request.signal.aborted) return;
      const text = await requestStory({
        stream: false,
        max_tokens: 1800,
        temperature: 0.25,
        messages: [
          { role: 'system', content: 'Answer out of character from visible evidence only. Time is paused. No new events, dialogue, secrets, rolls, consequences, actions, choices or state changes. Identify unknowns honestly. Plain prose only.' },
          { role: 'user', content: JSON.stringify({ location: state.currentLocation, day: state.day, time: state.timeOfDay, name, details, description: effectiveDesc, mention: mention?.text, recent: passages.slice(-4).map(e => e.text), question }) },
        ],
      }, request.signal);
      setAnswer(stripNarrativeArtifacts(text));
    } catch (error) {
      if (!request.signal.aborted) setAnswer(error.message);
    } finally {
      setBusy(false);
    }
  };

  const quickList = name && isNpc ? NPC_QUICK_QUESTIONS : SCENE_QUICK_QUESTIONS;

  return (
    <dialog className="story-info" ref={panel} onClose={close} aria-label="Story information">
      <div className="arcane-modal-head">
        <div>
          <span className="arcane-modal-kicker">{subject.type || 'Scene Inspector'} · Time Paused (OOC)</span>
          <h2>{name || state.currentLocation}</h2>
        </div>
        <button type="button" className="arcane-close-btn" onClick={close} aria-label="Close">Close</button>
      </div>

      <div className="story-info-meta">
        <span>Day {state.day || 1}</span>
        <span>{state.timeOfDay || 'morning'}</span>
        <span>{state.weather || 'clear'}</span>
        {details.map((d, i) => <span key={i} className="accent">{d}</span>)}
      </div>

      {effectiveDesc && <p className="story-info-summary">{effectiveDesc}</p>}

      {name && (
        <div className="story-info-enrich-row">
          <button type="button" className="arcane-btn-primary" disabled={busy} onClick={() => runEnrich('')}>
            {busy ? 'Weaving details…' : `✨ Flesh Out ${name} & Save to Story`}
          </button>
          <small>Invents fitting appearance/species &amp; makes it canon for future turns.</small>
        </div>
      )}

      {(mention || (!name && scene)) && (
        <details className="info-fold" open={!name && !effectiveDesc}>
          <summary>{mention ? 'Last mention in chronicle' : 'What you can see right now'}</summary>
          <p>{(mention || scene).text}</p>
        </details>
      )}

      {linkedEvidence.length > 0 && (
        <details className="info-fold">
          <summary>Connected clues &amp; people ({linkedEvidence.length})</summary>
          <div className="info-evidence-chips">
            {linkedEvidence.map(ev => (
              <span key={ev.id} className="info-evidence-chip">
                <b>{ev.kind}:</b> {ev.label}
              </span>
            ))}
          </div>
        </details>
      )}

      <form className="story-info-form" onSubmit={ask}>
        <label className="arcane-field">
          <span>{name ? `Ask about or shape ${name} (time paused)` : 'Ask about the scene without taking a turn'}</span>
          <input
            className="arcane-input"
            value={question}
            onChange={event => setQuestion(event.target.value)}
            placeholder={name ? `e.g. "What does ${name} look like?" or "Make them a fox-kin"` : 'What do I know about this place or person?'}
            maxLength={700}
          />
        </label>
        <div className="quick-chip-row">
          {quickList.map(q => (
            <button key={q} type="button" className="quick-chip" onClick={() => setQuestion(q)}>{q}</button>
          ))}
        </div>
        {name && (
          <label className="info-canon-toggle">
            <input type="checkbox" checked={weaveCanon} onChange={e => setWeaveCanon(e.target.checked)} />
            <span>Weave new details into story canon (non-OOC narrator will use them)</span>
          </label>
        )}
        <div className="arcane-modal-actions">
          {busy && (
            <button className="arcane-btn" type="button" onClick={() => controller.current?.abort()}>Stop</button>
          )}
          <button type="submit" className="btn-primary arcane-btn-primary" disabled={busy || !question.trim()}>
            {busy ? 'Checking…' : weaveCanon && name ? 'Ask & Save to Canon' : 'Ask Narrator (OOC)'}
          </button>
        </div>
      </form>

      <div className={`info-answer-card${answer ? ' has-answer' : ''}`}>
        <p role="status">{answer}</p>
        {canonSavedNote && <div className="info-canon-saved">{canonSavedNote}</div>}
      </div>
    </dialog>
  );
}
