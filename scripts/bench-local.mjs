// No billable requests. Validate configuration and measure local image queue latency.
import { readKeys } from '../server/credentials.mjs';
import { lightConfig } from '../server/text-gateway.mjs';
import { NARRATOR } from '../src/services/text-providers.js';

const keys = readKeys();
const utility = lightConfig(process.env, keys);
console.log(`${NARRATOR.label} · ${NARRATOR.model} · ${keys.openuncensored ? 'key configured' : 'run npm run setup:text'}`);
console.log(`Gear and rules · ${utility ? utility.provider : 'run npm run setup:commandcode'}`);
const start = performance.now();
try {
  const res = await fetch('http://127.0.0.1:8188/queue', { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error();
  const data = await res.json();
  console.log(`ComfyUI · ${Math.round(performance.now()-start)} ms · ${data.queue_running?.length || 0} running · ${data.queue_pending?.length || 0} waiting`);
} catch { console.log('ComfyUI offline. Start it with npm run comfy for local art.'); }
