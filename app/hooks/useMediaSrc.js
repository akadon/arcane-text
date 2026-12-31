import { useEffect, useState } from 'react';
import { getMediaObjectUrl } from '../../media/saves/db';

function decodeImageUrl(url) {
  if (!url || typeof Image === 'undefined') return Promise.resolve(url);
  return new Promise((resolve) => {
    const img = new Image();
    img.src = url;
    if (typeof img.decode === 'function') {
      img.decode().then(() => resolve(url)).catch(() => resolve(url));
    } else {
      img.onload = () => resolve(url);
      img.onerror = () => resolve(url);
    }
  });
}

/**
 * Flicker-free media URL resolver:
 * Keeps displaying the last successfully decoded URL while the next mediaHash
 * resolves from IndexedDB AND finishes offscreen img.decode(), preventing blank frames & layout jumps.
 */
export function useMediaSrc(image) {
  const hash = image?.mediaHash || '';
  const fallback = image?.url || image?.remoteUrl || '';
  const key = `${hash}|${fallback}`;
  const [shown, setShown] = useState({ key: fallback ? key : '', url: fallback || '' });

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    if (!hash && !fallback) return () => { active = false; };

    const load = async () => {
      let nextUrl = fallback;
      if (hash) {
        try {
          const blobUrl = await getMediaObjectUrl(hash);
          if (!active) {
            if (blobUrl) URL.revokeObjectURL(blobUrl);
            return;
          }
          if (blobUrl) {
            createdUrl = blobUrl;
            nextUrl = blobUrl;
          }
        } catch { /* keep fallback */ }
      }
      if (!nextUrl || !active) return;
      await decodeImageUrl(nextUrl);
      if (!active) {
        if (createdUrl) URL.revokeObjectURL(createdUrl);
        return;
      }
      setShown(prev => {
        if (prev.url && prev.url.startsWith('blob:') && prev.url !== nextUrl) {
          setTimeout(() => { try { URL.revokeObjectURL(prev.url); } catch { /* ignore */ } }, 400);
        }
        return { key, url: nextUrl };
      });
    };

    load();
    return () => {
      active = false;
    };
  }, [hash, fallback, key]);

  if (!hash && !fallback) return '';
  return shown.url || fallback;
}
