import { useEffect, useRef, useState } from 'react';
import { reviewInventory } from '../../../ai/routing/ai-config';
import { MAX_REVIEW_ITEMS } from '../../../engine/rules/gear-review';

export function GearReview({ snapshot, items, onShow }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function review() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    try {
      const advice = await reviewInventory(snapshot, controller.signal);
      if (!controller.signal.aborted) setResult(advice);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err.name === 'TimeoutError' ? 'Gear review timed out.' : err.message);
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }

  const pick = result && items[result.index];
  return (
    <section className="gear-review" aria-label="Gear review">
      <div className="provider-line">
        <span>{busy ? 'Comparing gear…' : pick ? 'Suggested item' : 'What should I use?'}</span>
        {busy ? (
          <button
            type="button"
            className="btn-tiny"
            onClick={() => {
              pending.current?.abort();
              pending.current = null;
              setBusy(false);
            }}
          >
            Cancel
          </button>
        ) : pick ? (
          <button type="button" className="btn-tiny" onClick={() => onShow(pick)}>Show item</button>
        ) : (
          <button type="button" className="btn-tiny" onClick={review}>Review gear</button>
        )}
      </div>
      <div role="status">
        {error ? <p>{error}</p> : pick ? (
          <>
            <strong>{pick.identified === false ? 'Unidentified item' : pick.name}</strong>
            <p>{result.advice}</p>
          </>
        ) : (
          <p>Compare {Math.min(items.length, MAX_REVIEW_ITEMS)}{items.length > MAX_REVIEW_ITEMS ? ` of ${items.length}` : ''} items using visible stats and HP. No turn spent.</p>
        )}
      </div>
    </section>
  );
}
