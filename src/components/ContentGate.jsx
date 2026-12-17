import { useState } from 'react';

export default function ContentGate({ onAccept }) {
  const [denied, setDenied] = useState(false);

  return (
    <div className="content-gate" role="dialog" aria-modal="true" aria-label="Adult content notice">
      <div className="content-gate-card">
        <span className="content-gate-badge">18+</span>
        <h2>Arcane Text is an adult fantasy</h2>
        <p>
          This experience contains <strong>explicit consensual sexual content</strong>, graphic violence,
          profanity, and other mature themes. All characters are adults. You must be 18 or older to enter.
        </p>
        <p className="content-gate-small">
          Explicit sex is allowed when consensual and between adults. Minors, non-consensual sexual content,
          and sexual violence are never permitted. You can change the story, steer the tone, or stop at any time.
        </p>
        {denied ? (
          <div className="content-gate-denied">You must be 18 or older to use Arcane Text.</div>
        ) : (
          <div className="content-gate-actions">
            <button className="btn-primary" onClick={onAccept}>I am 18+ — Enter</button>
            <button className="btn-ghost" onClick={() => setDenied(true)}>I am under 18</button>
          </div>
        )}
      </div>
    </div>
  );
}
