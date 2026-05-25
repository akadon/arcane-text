import { useState } from 'react';
import { useGame } from '../context/GameContext';

const STEPS = [
  {
    title: 'Welcome to Arcane Text',
    text: 'An AI Game Master narrates your adventure. You type commands — anything you can imagine — and the story unfolds around you. No two playthroughs are the same.',
    icon: '📖',
  },
  {
    title: 'Commands',
    text: 'Type anything: "search the room", "attack the goblin with my sword", "talk to the innkeeper about the old war". The AI interprets your intent and responds with rich narrative.',
    icon: '⌨',
  },
  {
    title: 'Dice & Combat',
    text: 'Click 🎲 Roll to cast any die. The result prefixes your next command. Combat uses d20 rolls against your stats. Quick action buttons adapt to your current scene.',
    icon: '🎲',
  },
  {
    title: 'Panels & Shortcuts',
    text: 'I = Inventory, C = Character sheet, Q = Quest log, L = Codex/lore, M = World map, J = Journal history, P = Toggle right panel, Esc = Close modals, Ctrl+Z = Undo.',
    icon: '📋',
  },
  {
    title: 'Privacy',
    text: 'Everything lives in your browser. No accounts, no tracking, no servers. Only the AI requests leave your machine — and even those contain just the story context.',
    icon: '🔒',
  },
];

export default function TutorialOverlay({ onClose }) {
  const { state } = useGame();
  const [idx, setIdx] = useState(0);
  const step = STEPS[idx];

  return (
    <div className="modal-overlay">
      <div className="modal-content tutorial-modal">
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
