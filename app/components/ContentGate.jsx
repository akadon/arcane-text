import { useState } from 'react';

export default function ContentGate({ onAccept }) {
  const [denied, setDenied] = useState(false);

  return (
    <div className="content-gate" role="dialog" aria-modal="true" aria-label="Adult content notice">
      <div className="content-gate-card">
        <div className="content-gate-head">
          <span className="content-gate-badge">18+ · MATURE CHRONICLE</span>
          <span className="content-gate-sigil" aria-hidden="true">✦</span>
        </div>
        <h2>Before you cross the Rift</h2>
        <p>
          Arcane Text is a fantasy &amp; magitek RPG for adults. It contains <strong>explicit consensual sexual content</strong>, graphic violence,
          profanity, and other mature themes. All characters are adults.
        </p>
        <p className="content-gate-small">
          You must be 18 or older to enter. Sexual scenes are limited to consenting adults. Sexual violence is prohibited. You can change the tone or stop at any time.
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
