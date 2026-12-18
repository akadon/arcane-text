// No billable requests. Validate configuration and measure local ComfyUI readiness, models & VRAM.
import { readKeys } from '../server/credentials.mjs';
import { lightConfig } from '../server/text-gateway.mjs';
import { NARRATOR } from '../src/services/text-providers.js';

const keys = readKeys();
const utility = lightConfig(process.env, keys);
console.log(`${NARRATOR.label} · ${NARRATOR.model} · ${keys.openuncensored ? 'key configured' : 'run npm run setup:text'}`);
console.log(`Gear and rules · ${utility ? utility.provider : 'run npm run setup:commandcode'}`);

const COMFY = 'http://127.0.0.1:8188';
const start = performance.now();
try {
  const res = await fetch(`${COMFY}/queue`, { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error();
  const data = await res.json();
  console.log(`ComfyUI · ${Math.round(performance.now() - start)} ms · ${data.queue_running?.length || 0} running · ${data.queue_pending?.length || 0} waiting`);

  const [statsRes, ckptRes, loraRes, pagRes, vpredRes] = await Promise.all([
    fetch(`${COMFY}/system_stats`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
    fetch(`${COMFY}/object_info/CheckpointLoaderSimple`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
    fetch(`${COMFY}/object_info/LoraLoader`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
    fetch(`${COMFY}/object_info/PerturbedAttentionGuidance`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
    fetch(`${COMFY}/object_info/ModelSamplingDiscrete`, { signal: AbortSignal.timeout(3000) }).catch(() => null),
  ]);
  if (statsRes?.ok) {
    const stats = await statsRes.json().catch(() => null);
    const dev = stats?.devices?.[0];
    if (dev) {
      const freeGb = (Number(dev.vram_free || 0) / 1024 ** 3).toFixed(1);
      const totalGb = (Number(dev.vram_total || 0) / 1024 ** 3).toFixed(1);
      console.log(`GPU · ${dev.name} · ${freeGb} / ${totalGb} GB VRAM free`);
    }
  }
  const ckpts = ckptRes?.ok ? ((await ckptRes.json().catch(() => null))?.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0] || []) : [];
  const loras = loraRes?.ok ? ((await loraRes.json().catch(() => null))?.LoraLoader?.input?.required?.lora_name?.[0] || []) : [];
  const hasPag = Boolean(pagRes?.ok && (await pagRes.json().catch(() => null))?.PerturbedAttentionGuidance);
  const hasVpred = Boolean(vpredRes?.ok && (await vpredRes.json().catch(() => null))?.ModelSamplingDiscrete);
  console.log(`Checkpoints (${ckpts.length}): ${ckpts.join(', ') || 'none'}`);
  console.log(`LoRAs (${loras.length}): ${loras.join(', ') || 'none'}`);
  console.log(`Built-in Nodes · PAG=${hasPag ? 'ready' : 'missing'} · v-pred(ModelSamplingDiscrete)=${hasVpred ? 'ready' : 'missing'}`);
} catch {
  console.log('ComfyUI offline. Start it with npm run comfy for local art.');
}
