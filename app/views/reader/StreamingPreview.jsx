import { useEffect, useSyncExternalStore } from 'react';
import { parseTextForReferences } from '../../presenters/reader/references.js';

export function StreamingPreview({ stream, readerMode, inventory, npcs, locations, bottomRef, isFollowing, scrolledUp }) {
  const streamingText = useSyncExternalStore(stream.subscribe, stream.snapshot);

  useEffect(() => {
    if (readerMode === 'scroll' && streamingText && isFollowing && !scrolledUp) {
      bottomRef?.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [readerMode, streamingText, isFollowing, scrolledUp, bottomRef]);

  if (readerMode !== 'scroll' || !streamingText) return null;

  const segs = parseTextForReferences(streamingText, inventory || [], npcs || [], locations || []);
  return (
    <div className="narrative-entry narration streaming">
      <div className="entry-text">
        {segs.map((seg, si) => {
          if (seg.type === 'text') return <span key={si}>{seg.text}</span>;
          return (
            <span
              key={si}
              className={`inline-ref inline-${seg.type}`}
              title={seg.data?.description || seg.data?.name || seg.text}
            >
              {seg.text}
            </span>
          );
        })}
        <span className="stream-cursor">|</span>
      </div>
    </div>
  );
}
