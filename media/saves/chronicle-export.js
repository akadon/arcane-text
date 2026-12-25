// Self-contained printable Illustrated Chronicle HTML/PDF book exporter.

function esc(str = '') {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPrintableChronicleHtml(state = {}) {
  const ch = state.character || {};
  const title = `${ch.name || 'Wanderer'}'s Chronicle — ${state.worldName || state.story?.title || 'Aurelia'}`;
  const portraitSrc = state.characterPortrait?.url && /^(data:image|https?:)/i.test(state.characterPortrait.url)
    ? state.characterPortrait.url
    : '';
  let runningDay = 1;
  const historyRows = (state.history || []).map(entry => {
    if (entry.type === 'day_break') {
      runningDay = entry.day ? Number(entry.day) : runningDay + 1;
      return `<div class="day-divider"><span>☀ Dawn — Day ${esc(entry.day || runningDay)}</span></div>`;
    }
    if (entry.type === 'action') {
      return `<div class="entry action"><strong>&gt;</strong> ${esc(entry.text)}</div>`;
    }
    if (entry.type === 'system') {
      return `<div class="entry system">${esc(entry.text)}</div>`;
    }
    return `<article class="entry narration"><p>${esc(entry.text).replace(/\n+/g, '</p><p>')}</p>${entry.passiveAside ? `<aside class="passive">${esc(entry.passiveAside.skill)}: ${esc(entry.passiveAside.text)}</aside>` : ''}</article>`;
  }).join('\n');

  const vowsHtml = (state.vows || []).map(v => `<li><strong>${esc(v.title)}</strong> (${v.progress || 0}/${v.max || 10})</li>`).join('');
  const galleryHtml = (state.sceneIllustrations || []).slice(-6).map(s => (
    s.url && /^(data:image|https?:)/i.test(s.url)
      ? `<figure><img src="${esc(s.url)}" alt="${esc(s.location || 'Scene')}" /><figcaption>${esc(s.location || 'Chronicle Scene')} · Turn ${s.turn || 0}</figcaption></figure>`
      : ''
  )).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    body { font-family: Georgia, 'Times New Roman', serif; max-width: 72ch; margin: 2.5rem auto; padding: 0 1.25rem; color: #1f1b17; line-height: 1.65; background: #fbf8f1; }
    header { display: flex; gap: 1.25rem; align-items: center; border-bottom: 2px solid #c9b99a; padding-bottom: 1rem; margin-bottom: 1.5rem; }
    header img { width: 96px; height: 96px; object-fit: cover; border-radius: 10px; border: 1px solid #b59e78; }
    h1 { margin: 0 0 0.25rem; font-size: 1.6rem; }
    .meta { color: #5b5145; font-size: 0.9rem; font-family: system-ui, sans-serif; }
    .entry { margin: 0.85rem 0; }
    .action { font-family: system-ui, sans-serif; font-size: 0.88rem; color: #69491a; background: #f2ead9; padding: 0.4rem 0.7rem; border-left: 3px solid #b9822d; }
    .system { font-family: system-ui, sans-serif; font-size: 0.82rem; color: #555; font-style: italic; }
    .passive { margin-top: 0.35rem; font-size: 0.86rem; color: #39554d; border-left: 2px solid #6a8f82; padding-left: 0.6rem; }
    .day-divider { text-align: center; margin: 1.6rem 0; border-top: 1px dashed #bcae95; }
    .day-divider span { background: #fbf8f1; padding: 0 0.6rem; font-size: 0.8rem; position: relative; top: -0.65em; color: #756550; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; margin-top: 2rem; }
    figure { margin: 0; }
    figure img { width: 100%; border-radius: 8px; }
    figcaption { font-size: 0.78rem; color: #64594a; font-family: system-ui, sans-serif; }
    @media print { body { background: #fff; margin: 1.5cm auto; } .no-print { display: none; } article { break-inside: avoid; } }
  </style>
</head>
<body>
  <header>
    ${portraitSrc ? `<img src="${esc(portraitSrc)}" alt="${esc(ch.name || 'Hero')}" />` : ''}
    <div>
      <h1>${esc(title)}</h1>
      <div class="meta">Level ${state.level || 1} ${esc(ch.race || 'Human')} ${esc(ch.class || 'Adventurer')} · Form: ${esc(ch.form || 'Human')} · ${esc(state.guildRank || 'Copper')} Plate · Turn ${state.turn || 0}</div>
    </div>
  </header>
  ${vowsHtml ? `<section><h2>Sworn Vows</h2><ul>${vowsHtml}</ul></section>` : ''}
  <main>${historyRows}</main>
  ${galleryHtml ? `<section class="gallery">${galleryHtml}</section>` : ''}
</body>
</html>`;
}

export function exportPrintableChronicleHtml(state = {}) {
  const html = buildPrintableChronicleHtml(state);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `arcane-chronicle-${String(state.character?.name || state.username || 'hero').replace(/[^a-z0-9]+/gi, '_')}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
