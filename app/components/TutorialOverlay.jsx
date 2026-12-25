import { useEffect, useState } from 'react';

const STEPS = [
  {
    title: 'Welcome to Aurelia Crossing',
    text: 'One living, random-chance open world. Begin in Aurelia Crossing’s adventurer hub and roam anywhere—from beast-cursed woods and sunken dungeons to fey courts and the distant sci-fi spires of Helios-9 Arcology.',
    icon: '🧭',
  },
  {
    title: 'Free Action & 1–3 Paths',
    text: 'Press 1, 2, or 3 for fast forward choices with live skill odds, or type anything you want. Type / for quick commands, "oracle [question]" to ask fate, or click any pin or ? rumor on the Atlas to travel.',
    icon: '⌨',
  },
  {
    title: 'Open Creative Encounters',
    text: 'Encounters never lock you into a rigid menu. Strike, cast spells, bargain, trick foes, or lean into creative hexes and progressive transformations—your portrait updates automatically as your form shifts.',
    icon: '🐾',
  },
  {
    title: 'Wanderer Drawer & Shortcuts',
    text: 'C = Hero & Spells, I = Pack, Q = Chronicle (Clocks, Quests, Codex & Notes), R = Camp & Factions, M = Full Atlas, Ctrl+S = Save, Ctrl+Z = Undo, Ctrl+O = Oracle, ? = Help.',
    icon: '📜',
  },
];

export default function TutorialOverlay({ onClose }) {
  const [idx, setIdx] = useState(0);
  const step = STEPS[idx];

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-overlay">
      <div className="modal-content tutorial-modal" role="dialog" aria-modal="true" aria-label="Tutorial">
        <div className="tutorial-body">
          <span className="tutorial-icon">{step.icon}</span>
          <h2 className="tutorial-title">{step.title}</h2>
          <p className="tutorial-text">{step.text}</p>
        </div>

        <div className="tutorial-dots">
          {STEPS.map((_, i) => (
            <button
              key={i}
              className={`tutorial-dot ${i === idx ? 'active' : ''} ${i < idx ? 'done' : ''}`}
              onClick={() => setIdx(i)}
              aria-label={`Tutorial step ${i + 1}`}
            />
          ))}
        </div>

        <div className="tutorial-nav">
          <button className="btn-ghost" onClick={onClose}>
            Skip Tutorial
          </button>
          <span className="tutorial-counter">{idx + 1} / {STEPS.length}</span>
          {idx < STEPS.length - 1 ? (
            <button className="btn-primary" onClick={() => setIdx(idx + 1)}>
              Next
            </button>
          ) : (
            <button className="btn-primary" onClick={onClose}>
              Begin Adventure
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
