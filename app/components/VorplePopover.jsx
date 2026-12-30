/**
 * Vorple Clickable-Noun 3-Verb Popover (Volume 2, Frontier 6.1).
 * Surfaces deterministic afforded actions (Inspect [read-only], Interact, Take/Talk)
 * directly on highlighted scene nouns without cluttering the HUD.
 */

export function VorplePopover({ noun, verbs = ['Inspect', 'Interact', 'Take'], onSelectVerb, onClose }) {
  if (!noun) return null;

  return (
    <div
      className="vorple-popover"
      role="dialog"
      aria-label={`Actions for ${noun}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.32rem',
        padding: '0.26rem 0.5rem',
        borderRadius: '8px',
        border: '1px solid rgba(255,255,255,0.22)',
        background: 'rgba(18, 20, 28, 0.96)',
        fontSize: '0.76rem',
      }}
    >
      <strong style={{ marginRight: '0.2rem' }}>{noun}</strong>
      {verbs.slice(0, 3).map((verb) => (
        <button
          key={verb}
          type="button"
          onClick={() => {
            onSelectVerb?.(verb, noun, { readOnly: verb.toLowerCase() === 'inspect' });
            onClose?.();
          }}
          style={{
            padding: '0.16rem 0.45rem',
            borderRadius: '6px',
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(255,255,255,0.08)',
            color: 'inherit',
            cursor: 'pointer',
            fontSize: '0.74rem',
          }}
        >
          {verb}
        </button>
      ))}
    </div>
  );
}
