import { exportCampaignBundle, importCampaignBundle } from '../../../media/saves/db';
import { Store } from '../../../media/saves/storage';
import { getStories } from '../../../engine/catalog/gameData';
import { exportPrintableChronicleHtml } from '../../../media/saves/chronicle-export';
import { writeCharacterCardPng, buildMinimalPngBytes, buildCharacterCardV3Payload } from '../../../media/saves/card-interop';
import { exportMarkdownBinderZip, buildFoundryExportPayload } from '../../../media/saves/campaign-export';

function SaveSettings({
  onClose, onSave, onExport, onHome, leaving,
  state, dispatch, zipInputRef,
}) {
  return (
    <>
    <details className="preference-fold ">
      <summary>Saves & game files</summary>
    {/* Actions */}
    <div className="settings-section">
      <span className="settings-label">Game</span>
      <div className="settings-row">
        <button className="settings-opt" onClick={() => { onSave(); onClose(); }}>
          💾 Save
        </button>
        <button className="settings-opt" onClick={() => { onExport(); onClose(); }}>
          📄 Export
        </button>
      </div>
      <div className="settings-row" style={{ marginTop: 4 }}>
        <button
          className="settings-opt"
          onClick={async () => {
            try {
              const bundle = await exportCampaignBundle(state, state.username || 'adventurer');
              const blob = new Blob([bundle.bytes], { type: 'application/zip' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = bundle.filename;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 2000);
              dispatch('SET_TOAST', 'Exported .arcane.zip bundle');
            } catch {
              dispatch('SET_TOAST', 'Bundle export unavailable');
            }
            setTimeout(() => dispatch('SET_TOAST', null), 2400);
            onClose();
          }}
        >
          🗜 Export .arcane.zip
        </button>
        <button
          className="settings-opt"
          onClick={() => zipInputRef.current?.click()}
        >
          📥 Import .arcane.zip
        </button>
        <input
          ref={zipInputRef}
          type="file"
          accept=".arcane.zip,.zip"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const buf = await file.arrayBuffer();
              const { campaign, mediaCount } = await importCampaignBundle(buf);
              const restored = Store.restore(campaign, getStories());
              restored.username = state.username || restored.username || 'default';
              restored.gameStarted = true;
              restored.undoStack = [];
              dispatch('RESTORE_STATE', restored);
              window.dispatchEvent(new CustomEvent('arcane-state-restored', { detail: { day: restored.day || 1, saveRevision: restored.saveRevision || 0 } }));
              Store.save(restored.username, 'auto', restored, { force: true });
              dispatch('SET_TOAST', `Imported bundle (${mediaCount} media assets)`);
            } catch (err) {
              dispatch('SET_TOAST', `Import failed: ${err?.message || 'invalid zip'}`);
            } finally {
              e.target.value = '';
              setTimeout(() => dispatch('SET_TOAST', null), 2600);
              onClose();
            }
          }}
        />
      </div>
      <div className="settings-row" style={{ marginTop: 4 }}>
        <button
          className="settings-opt"
          onClick={() => {
            exportPrintableChronicleHtml(state);
            dispatch('SET_TOAST', 'Illustrated book HTML exported');
            setTimeout(() => dispatch('SET_TOAST', null), 2400);
            onClose();
          }}
        >
          📖 Book HTML
        </button>
        <button
          className="settings-opt"
          onClick={() => {
            const png = writeCharacterCardPng(buildMinimalPngBytes(), buildCharacterCardV3Payload(state));
            const blob = new Blob([png], { type: 'image/png' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${String(state.character?.name || 'hero').replace(/[^a-z0-9]+/gi, '_')}.ccv3.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            dispatch('SET_TOAST', 'Exported SillyTavern CCv3 PNG Card');
            setTimeout(() => dispatch('SET_TOAST', null), 2400);
            onClose();
          }}
        >
          🪪 CCv3 Card PNG
        </button>
        <button className="settings-opt" onClick={() => { dispatch('SET_MODAL', 'achievements'); onClose(); }}>
          🏆 Achievements
        </button>
      </div>
      <div className="settings-row" style={{ marginTop: 4 }}>
        <button
          className="settings-opt"
          onClick={() => {
            const binder = exportMarkdownBinderZip(state);
            const blob = new Blob([binder.bytes], { type: 'application/zip' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = binder.filename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            dispatch('SET_TOAST', `Exported Obsidian Markdown ZIP (${binder.fileCount} files)`);
            setTimeout(() => dispatch('SET_TOAST', null), 2400);
            onClose();
          }}
        >
          🗂 Markdown ZIP
        </button>
        <button
          className="settings-opt"
          onClick={() => {
            const foundry = buildFoundryExportPayload(state);
            const blob = new Blob([foundry.text], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = foundry.filename;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
            dispatch('SET_TOAST', 'Exported Foundry VTT JSON');
            setTimeout(() => dispatch('SET_TOAST', null), 2400);
            onClose();
          }}
        >
          🎲 Foundry JSON
        </button>
      </div>
      <button className="settings-opt" onClick={onHome} disabled={leaving || state.loading || !state.history.length}>
        Save and return home
      </button>
    </div>
    </details>
    </>
  );
}

export { SaveSettings };
