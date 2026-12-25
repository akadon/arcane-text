import { useState } from 'react';
import { useGame } from '../../state/GameContext.jsx';
import { useMediaSrc } from '../../hooks/useMediaSrc';

function GalleryCard({ img, index, onRemove, onZoom }) {
  const src = useMediaSrc(img);
  const [copied, setCopied] = useState(false);
  const specParts = [
    img.width && img.height ? `${img.width}×${img.height}` : '',
    img.mode && img.mode !== 'default' ? img.mode : '',
    img.sampler || '',
    img.steps ? `${img.steps}st` : '',
    img.cfg ? `CFG ${img.cfg}` : '',
    img.cfgZeroStar ? 'Zero*' : '',
    img.elapsedMs ? `${(img.elapsedMs / 1000).toFixed(1)}s` : '',
  ].filter(Boolean);

  return (
    <figure className="gallery-card">
      {src ? (
        <button type="button" className="gallery-img-btn" onClick={() => onZoom?.({ src, img })} title="Inspect full size">
          <img src={src} alt={img.description || 'Scene illustration'} loading="lazy" />
        </button>
      ) : (
        <div className="gallery-empty">Loading art…</div>
      )}
      <figcaption className="gallery-caption">
        <div className="gallery-meta">
          <strong>{img.location || 'Scene'}</strong>
          <span>Turn {img.turn || '?'}</span>
        </div>
        {specParts.length > 0 && <div className="gallery-specs">{specParts.join(' · ')}</div>}
        {img.description && <p>{img.description}</p>}
        {img.prompt && (
          <details className="gallery-prompt-details">
            <summary>Prompt{img.seed !== undefined ? ` (#${img.seed})` : ''}</summary>
            <p className="gallery-prompt-text">{img.prompt}</p>
          </details>
        )}
        <div className="gallery-actions">
          {src && <a className="btn-tiny" href={src} download={`scene_t${img.turn || index}.${img.mediaHash ? 'webp' : 'png'}`}>Save</a>}
          {img.prompt && (
            <button
              type="button"
              className="btn-tiny"
              onClick={() => {
                navigator.clipboard?.writeText(img.prompt).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                }).catch(() => {});
              }}
            >
              {copied ? 'Copied!' : 'Copy Prompt'}
            </button>
          )}
          <button
            className="btn-tiny danger"
            onClick={onRemove}
          >
            Remove
          </button>
        </div>
      </figcaption>
    </figure>
  );
}

export function GalleryModal({ onClose, onPaintScene }) {
  const { state, dispatch } = useGame();
  const images = [...(state.sceneIllustrations || [])].reverse();
  const [zoomed, setZoomed] = useState(null);

  return (
    <div className="modal-overlay" onClick={() => (zoomed ? setZoomed(null) : onClose())}>
      <div className="modal-content gallery-modal" role="dialog" aria-modal="true" aria-label="Chronicle Art Gallery" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Chronicle Art ({images.length})</h2>
          <div className="modal-header-actions">
            {onPaintScene && state.history?.length > 0 && (
              <button type="button" className="btn-tiny" disabled={state.loading} onClick={() => onPaintScene()}>Paint Current Scene</button>
            )}
            <button className="modal-close" onClick={onClose} aria-label="Close gallery">&times;</button>
          </div>
        </div>
        {images.length === 0 ? (
          <div className="gallery-empty">No scene illustrations generated yet.</div>
        ) : (
          <div className="gallery-grid">
            {images.map((img, i) => (
              <GalleryCard
                key={img.id || i}
                img={img}
                index={i}
                onZoom={setZoomed}
                onRemove={() => dispatch('REMOVE_SCENE_ILLUSTRATION', img.id || img.url)}
              />
            ))}
          </div>
        )}
      </div>
      {zoomed && (
        <div className="gallery-lightbox" onClick={e => { e.stopPropagation(); setZoomed(null); }}>
          <img src={zoomed.src} alt={zoomed.img?.description || 'Full-size illustration'} />
          <div className="gallery-lightbox-bar">
            <span>{zoomed.img?.location || 'Scene'}{zoomed.img?.width ? ` · ${zoomed.img.width}×${zoomed.img.height}` : ''}</span>
            <button type="button" className="btn-tiny" onClick={() => setZoomed(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

