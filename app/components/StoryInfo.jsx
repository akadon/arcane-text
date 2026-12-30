import { useEffect, useRef, useState } from 'react';
import { requestStory } from '../../ai/narrator/ai-narrate';
import { stripNarrativeArtifacts } from '../../ai/narrator/ai-parser';
import { runLoreOracleAgent } from '../../ai/agents/index';
import { queryEvidenceForSubject } from '../../engine/memory/evidence-graph';

const QUICK_QUESTIONS = [
  'Who is nearby right now?',
  'What stands out in this place?',
  'Are there any visible exits or risks?',
];

export default function StoryInfo({ state, subject, close }) {
  const panel = useRef(null);
  const controller = useRef(null);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState(subject.question || '');
  const data = subject.data || {};
  const name = data.name || subject.text;
  const passages = state.history.filter(e => e.type === 'narration');
  const mention = name && passages.findLast(e => e.text.toLowerCase().includes(name.toLowerCase()));
  const scene = passages.at(-1);
  const linkedEvidence = queryEvidenceForSubject(state, name || state.currentLocation)
    .filter(item => item.label.toLowerCase() !== String(name || state.currentLocation || '').toLowerCase())
    .slice(0, 6);
  const details = [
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

  const ask = async (event) => {
    event.preventDefault();
    if (busy || !question.trim()) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setAnswer('');
    try {
      const agentRes = await runLoreOracleAgent(state, {
        question,
        subject: { name, type: subject.type, details, description: data.description, mention: mention?.text },
        mode: 'info',
      }, { signal: request.signal });
      if (agentRes?.ok && agentRes.data?.answer) {
        setAnswer(agentRes.data.answer);
        return;
      }
      if (request.signal.aborted) return;
      const text = await requestStory({
        stream: false,
        max_tokens: 550,
        temperature: 0.25,
        messages: [
          { role: 'system', content: 'Answer out of character from visible evidence only. Time is paused. No new events, dialogue, secrets, rolls, consequences, actions, choices or state changes. Identify unknowns honestly. Plain prose only.' },
          { role: 'user', content: JSON.stringify({ location: state.currentLocation, day: state.day, time: state.timeOfDay, name, details, description: data.description, mention: mention?.text, recent: passages.slice(-4).map(e => e.text), question }) },
        ],
      }, request.signal);
      setAnswer(stripNarrativeArtifacts(text));
    } catch (error) {
      if (!request.signal.aborted) setAnswer(error.message);
    } finally {
      setBusy(false);
    }
  };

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

      {(data.description || data.summary) && (
        <p className="story-info-summary">{data.description || data.summary}</p>
      )}

      {(mention || (!name && scene)) && (
        <details className="info-fold" open={!name}>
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
          <span>Ask about the scene (does not spend a turn)</span>
          <input
            className="arcane-input"
            value={question}
            onChange={event => setQuestion(event.target.value)}
            placeholder="What do I know about this place or person?"
            maxLength={700}
          />
        </label>
        <div className="quick-chip-row">
          {QUICK_QUESTIONS.map(q => (
            <button key={q} type="button" className="quick-chip" onClick={() => setQuestion(q)}>{q}</button>
          ))}
        </div>
        <div className="arcane-modal-actions">
          {busy && (
            <button className="arcane-btn" type="button" onClick={() => controller.current?.abort()}>Stop</button>
          )}
          <button type="submit" className="btn-primary arcane-btn-primary" disabled={busy || !question.trim()}>
            {busy ? 'Inspecting…' : 'Ask Narrator (OOC)'}
          </button>
        </div>
      </form>

      <div className={`info-answer-card${answer ? ' has-answer' : ''}`}>
        <p role="status">{answer}</p>
      </div>
    </dialog>
  );
}
