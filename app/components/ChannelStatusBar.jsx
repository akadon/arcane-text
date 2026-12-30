export default function ChannelStatusBar({
  channel,
  input,
  disabled,
  onUnleash,
  onHold,
  onCancel,
}) {
  if (!channel) return null;
  const ready = Boolean(channel.ready);
  const note = String(input || '').trim();

  return (
    <div className={`channel-status-bar${ready ? ' ready' : ' charging'}`} role="status" aria-live="polite">
      <div className="channel-status-info">
        <span className="channel-status-icon">{channel.icon || '✦'}</span>
        <div className="channel-status-text">
          <strong>
            {ready
              ? `${channel.name} READY!`
              : `Channeling ${channel.name} · Ready in ${channel.turnsLeft || 1} turn`}
          </strong>
          <small>
            {ready
              ? (note ? `Target / note: "${note}"` : 'Type where to aim/throw or click Unleash — or Hold / Cancel.')
              : 'Other skills locked — chat stays open to talk, aim, threaten, reposition, or cancel.'}
          </small>
        </div>
      </div>
      <div className="channel-status-actions">
        {ready && (
          <>
            <button type="button" className="staged-send-btn" disabled={disabled} onClick={onUnleash}>
              {channel.icon || '🔥'} Unleash ↵
            </button>
            <button type="button" className="staged-cancel-btn" disabled={disabled} onClick={onHold} title="Keep holding it charged for 1 more standoff turn (+1 Mind Strain)">
              ⏳ Hold (+1 Strain)
            </button>
          </>
        )}
        <button type="button" className="staged-cancel-btn" disabled={disabled} onClick={onCancel} title="Dissipate safely and unlock all skills">
          ✕ Cancel
        </button>
      </div>
    </div>
  );
}
