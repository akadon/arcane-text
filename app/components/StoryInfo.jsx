import { useEffect, useRef, useState } from 'react';
import { requestStory } from '../../ai/narrator/ai-narrate';
import { stripNarrativeArtifacts } from '../../ai/narrator/ai-parser';
import { runLoreOracleAgent } from '../../ai/agents/index';
import { queryEvidenceForSubject } from '../../engine/memory/evidence-graph';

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
  const details = [data.type, data.rarity, data.value != null && `${data.value} gp`, data.faction,
    ...Object.entries(data.stats || {}).filter(([,n]) => typeof n !== 'object').map(([k,n]) => `${k} ${n}`),
    ...(data.effects || []).map(e => [e.kind, e.dice].filter(Boolean).join(' '))].filter(Boolean);
  useEffect(() => {
    panel.current.showModal();
    return () => controller.current?.abort();
  }, []);
  const ask = async event => {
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
      const text = await requestStory({ stream: false, max_tokens: 550, temperature: 0.25, messages: [
        { role: 'system', content: 'Answer out of character from visible evidence only. Time is paused. No new events, dialogue, secrets, rolls, consequences, actions, choices or state changes. Identify unknowns honestly. Plain prose only.' },
        { role: 'user', content: JSON.stringify({ location: state.currentLocation, day: state.day, time: state.timeOfDay, name, details, description: data.description, mention: mention?.text, recent: passages.slice(-4).map(e => e.text), question }) },
      ] }, request.signal);
      setAnswer(stripNarrativeArtifacts(text));
    } catch (error) {
      if (!request.signal.aborted) setAnswer(error.message);
    } finally { setBusy(false); }
  };
  return <dialog className="story-info" ref={panel} onClose={close} aria-label="Story information">
    <button className="btn-tiny" style={{float:'right'}} onClick={close}>Close</button>
    <small>{subject.type || 'Scene'} · Time paused</small>
    <h2>{name || state.currentLocation}</h2>
    {details.length > 0 && <strong>{details.join(' · ')}</strong>}
    <p>{data.description || data.summary || (!name && `Day ${state.day} · ${state.timeOfDay} · ${state.weather}`)}</p>
    {(mention || !name && scene) && <details open={!name}><summary>{mention ? 'Last mention' : 'What you can see'}</summary><p>{(mention || scene).text}</p></details>}
    {linkedEvidence.length > 0 && (
      <details>
        <summary>Connected evidence ({linkedEvidence.length} · offline)</summary>
        <ul>
          {linkedEvidence.map(ev => <li key={ev.id}><strong>{ev.kind}:</strong> {ev.label}</li>)}
        </ul>
      </details>
    )}
    <form onSubmit={ask}>
      <label>Ask about the scene without taking a turn
        <input value={question} onChange={event => setQuestion(event.target.value)} placeholder="What do I know about this place?" maxLength={700}/>
      </label>
      <button className="btn-primary" disabled={busy || !question.trim()}>{busy ? 'Checking…' : 'Ask narrator · uses AI credits'}</button>
      {busy && <button className="btn-tiny" type="button" onClick={() => controller.current?.abort()}>Stop</button>}
    </form>
    <p role="status">{answer}</p>
  </dialog>;
}
