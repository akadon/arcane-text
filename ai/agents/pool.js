// Bounded priority concurrency pool and per-provider adaptive cooldowns for specialist micro-chats.

const providerCooldowns = new Map();

export function markProviderCooldown(provider, durationMs = 12000) {
  if (!provider || durationMs <= 0) return;
  providerCooldowns.set(provider, Date.now() + durationMs);
}

export function isProviderCoolingDown(provider) {
  if (!provider) return false;
  const until = providerCooldowns.get(provider) || 0;
  if (until <= Date.now()) {
    if (until > 0) providerCooldowns.delete(provider);
    return false;
  }
  return true;
}

export function resetProviderCooldowns() {
  providerCooldowns.clear();
}

/**
 * Execute an array of async task factories with at most `concurrency` in flight.
 * Preserves input order and resolves Promise.allSettled-compatible entries.
 * Stops launching new queued tasks if `signal` aborts.
 */
export async function runPooledTasks(taskFns = [], { concurrency = 3, signal } = {}) {
  const list = Array.isArray(taskFns) ? taskFns : [];
  if (!list.length) return [];
  const limit = Math.max(1, Math.min(list.length, Number(concurrency) || 3));
  const results = new Array(list.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < list.length) {
      if (signal?.aborted) {
        const idx = nextIndex++;
        results[idx] = { status: 'rejected', reason: signal.reason || new Error('Aborted') };
        continue;
      }
      const idx = nextIndex++;
      const fn = list[idx];
      if (typeof fn !== 'function') {
        results[idx] = { status: 'fulfilled', value: null };
        continue;
      }
      try {
        const value = await fn();
        results[idx] = { status: 'fulfilled', value };
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
      }
    }
  }

  const workers = [];
  for (let i = 0; i < limit; i += 1) workers.push(worker());
  await Promise.all(workers);
  return results;
}
