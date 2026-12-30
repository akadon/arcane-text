// Self-contained printable Illustrated Chronicle HTML/PDF book exporter.
import { getMediaBlobRecord } from './db.js';

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return typeof btoa === 'function' ? btoa(binary) : globalThis.Buffer.from(bytes).toString('base64');
}

async function resolveMediaDataUri(mediaHash) {
  if (!mediaHash) return '';
  try {
    const rec = await getMediaBlobRecord(mediaHash);
    if (!rec?.bytes) return '';
    const mime = /^image\/(?:png|jpe?g|webp|gif|avif)$/i.test(rec.mime || '') ? rec.mime : 'image/webp';
    const bytes = rec.bytes instanceof Uint8Array ? rec.bytes : new Uint8Array(rec.bytes);
    return `data:${mime};base64,${bytesToBase64(bytes)}`;
  } catch {
    return '';
  }
}

function esc(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeRasterImageUrl(url) {
  return typeof url === 'string' && /^(?:data:image\/(?:png|jpe?g|webp|gif|avif);base64,|https?:\/\/)/i.test(url);
}

export function buildPrintableChronicleHtml(state = {}) {
  const ch = state.character || {};
  const title = `${ch.name || 'Wanderer'}'s Chronicle — ${state.worldName || state.story?.title || 'Aurelia'}`;
  const portraitSrc = isSafeRasterImageUrl(state.characterPortrait?.url)
    ? state.characterPortrait.url
    : '';
  let runningDay = 1;
  const historyRows = (state.history || []).filter(Boolean).map(entry => {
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

  const vowsHtml = (state.vows || []).filter(Boolean).map(v => `<li><strong>${esc(v.title)}</strong> (${esc(v.progress || 0)}/${esc(v.max || 10)})</li>`).join('');
  const galleryHtml = (state.sceneIllustrations || []).filter(Boolean).slice(-6).map(s => (
    isSafeRasterImageUrl(s.url)
      ? `<figure><img src="${esc(s.url)}" alt="${esc(s.location || 'Scene')}" /><figcaption>${esc(s.location || 'Chronicle Scene')} · Turn ${esc(s.turn || 0)}</figcaption></figure>`
      : ''
  )).join('');

  const stats = ch.stats || {};
  const statStrip = ['str', 'dex', 'con', 'int', 'wis', 'cha']
    .map(k => `<span><strong>${k.toUpperCase()}</strong> ${esc(stats[k] ?? 10)}</span>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    @page { size: A4; margin: 2cm 2.2cm; }
    body { font-family: Georgia, 'Palatino Linotype', 'Times New Roman', serif; max-width: 70ch; margin: 2.5rem auto; padding: 0 1.25rem; color: #1f1b17; line-height: 1.7; background: #fbf8f1; }
    header { display: flex; gap: 1.25rem; align-items: center; border-bottom: 2px solid #c9b99a; padding-bottom: 1.2rem; margin-bottom: 1.5rem; break-after: avoid; }
    header img { width: 104px; height: 104px; object-fit: cover; border-radius: 10px; border: 1px solid #b59e78; }
    h1 { margin: 0 0 0.25rem; font-size: 1.75rem; letter-spacing: -0.02em; }
    h2 { font-size: 1.15rem; color: #69491a; margin: 1.5rem 0 0.5rem; break-after: avoid; }
    .meta { color: #5b5145; font-size: 0.9rem; font-family: system-ui, sans-serif; }
    .stat-strip { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.55rem; font-family: system-ui, sans-serif; font-size: 0.78rem; color: #4c4338; }
    .stat-strip span { background: #f2ead9; border: 1px solid #d7c7a7; border-radius: 6px; padding: 0.15rem 0.5rem; }
    .entry { margin: 0.9rem 0; }
    .day-divider + .entry.narration p:first-of-type::first-letter { float: left; font-size: 2.9em; line-height: 0.88; padding-right: 0.12em; color: #8c5a18; }
    .action { font-family: system-ui, sans-serif; font-size: 0.88rem; color: #69491a; background: #f2ead9; padding: 0.45rem 0.75rem; border-left: 3px solid #b9822d; break-inside: avoid; }
    .system { font-family: system-ui, sans-serif; font-size: 0.82rem; color: #555; font-style: italic; }
    .passive { margin-top: 0.35rem; font-size: 0.86rem; color: #39554d; border-left: 2px solid #6a8f82; padding-left: 0.6rem; }
    .day-divider { text-align: center; margin: 2rem 0 1.25rem; border-top: 1px dashed #bcae95; break-after: avoid; }
    .day-divider span { background: #fbf8f1; padding: 0 0.75rem; font-size: 0.82rem; letter-spacing: 0.08em; text-transform: uppercase; position: relative; top: -0.7em; color: #756550; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; margin-top: 2rem; break-before: page; }
    figure { margin: 0; break-inside: avoid; }
    figure img { width: 100%; border-radius: 8px; }
    figcaption { font-size: 0.78rem; color: #64594a; font-family: system-ui, sans-serif; }
    @media print { body { background: #fff; margin: 0 auto; max-width: none; } .day-divider span { background: #fff; } .no-print { display: none; } article { break-inside: avoid; } }
  </style>
</head>
<body>
  <header>
    ${portraitSrc ? `<img src="${esc(portraitSrc)}" alt="${esc(ch.name || 'Hero')}" />` : ''}
    <div>
      <h1>${esc(title)}</h1>
      <div class="meta">Level ${esc(state.level || 1)} ${esc(ch.race || 'Human')} ${esc(ch.class || 'Adventurer')} · Form: ${esc(ch.form || 'Human')} · ${esc(state.guildRank || 'Copper')} Plate · ${esc(state.currentLocation || 'Aurelia Crossing')} · Turn ${esc(state.turn || 0)}</div>
      <div class="stat-strip">${statStrip}</div>
    </div>
  </header>
  ${vowsHtml ? `<section><h2>Sworn Vows</h2><ul>${vowsHtml}</ul></section>` : ''}
  <main>${historyRows}</main>
  ${galleryHtml ? `<section class="gallery">${galleryHtml}</section>` : ''}
</body>
</html>`;
}

export async function buildPrintableChronicleHtmlAsync(state = {}) {
  let characterPortrait = state.characterPortrait;
  if (characterPortrait?.mediaHash && !isSafeRasterImageUrl(characterPortrait.url)) {
    const uri = await resolveMediaDataUri(characterPortrait.mediaHash);
    if (uri) characterPortrait = { ...characterPortrait, url: uri };
  }
  const scenes = Array.isArray(state.sceneIllustrations) ? state.sceneIllustrations.slice() : [];
  const tailStart = Math.max(0, scenes.length - 6);
  for (let i = tailStart; i < scenes.length; i += 1) {
    const s = scenes[i];
    if (s?.mediaHash && !isSafeRasterImageUrl(s.url)) {
      const uri = await resolveMediaDataUri(s.mediaHash);
      if (uri) scenes[i] = { ...s, url: uri };
    }
  }
  return buildPrintableChronicleHtml({ ...state, characterPortrait, sceneIllustrations: scenes });
}

export async function exportPrintableChronicleHtmlAsync(state = {}) {
  const html = await buildPrintableChronicleHtmlAsync(state);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `arcane-chronicle-${String(state.character?.name || state.username || 'hero').replace(/[^a-z0-9]+/gi, '_')}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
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
