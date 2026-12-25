import { useEffect, useState } from 'react';
import { getMediaObjectUrl } from '../../media/saves/db';

export function useMediaSrc(image) {
  const hash = image?.mediaHash || '';
  const fallback = image?.url || image?.remoteUrl || '';
  const key = `${hash}|${fallback}`;
  const [resolved, setResolved] = useState({ key: '', url: '' });

  useEffect(() => {
    let active = true;
    let createdUrl = '';
    if (!hash) return () => { active = false; };

    getMediaObjectUrl(hash).then(url => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (url) {
        createdUrl = url;
        setResolved({ key, url });
      }
    }).catch(() => { /* keep the URL fallback */ });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [hash, key]);

  return resolved.key === key ? resolved.url : fallback;
}
