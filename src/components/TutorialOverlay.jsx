import { useState } from 'react';
import { useGame } from '../context/GameContext';

const STEPS = [
  {
    title: 'Welcome to Arcane Text',
    text: 'An AI Game Master narrates your adventure. You type commands — anything you can imagine — and the story unfolds around you. No two playthroughs are the same.',
    icon: '📖',
  },
  {
    title: 'Commands & Slash Palette',
    text: 'Type anything: "search the room", "attack the goblin", "persuade the guard". Type / for the command palette. Use "frame [description]" to set the scene, "oracle [question]" to ask fate, "hint" when stuck.',
    icon: '⌨',
  },
  {
    title: 'Dice & Combat',
    text: 'Combat uses d20 rolls against your stats. Fumbles on natural 1s, critical effects on 20s. DCs and modifiers are shown so you understand the mechanics. Death saves trigger when you reach 0 HP.',
    icon: '🎲',
  },
  {
    title: 'Panels & Shortcuts',
    text: 'C = Character, I = Inventory, Q = Quests, L = Codex, M = Map, J = Journal, Ctrl+S = Save, Ctrl+Z = Undo, Ctrl+H = Hints, Ctrl+O = Oracle, Ctrl+A = Achievements. Click the status bar for character sheet.',
    icon: '📋',
  },
  {
    title: 'Resources & Survival',
    text: 'Manage rations, torches, ammo, and gold. Rest in safe places to recover. Craft items from monster parts and materials. Weather affects visibility and combat. Conditions like poisoned or frightened change what you can do.',
    icon: '🎒',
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
