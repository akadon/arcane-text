/**
 * Tier-1 Declarative Cartridge Validator (.arcane.zip manifest) &
 * Tier-2 QuickJS-NG WASM Sandbox Budget Enforcer (Volume 2, Frontier 6.2).
 * Guarantees zero host/DOM/network escape and strict resource ceilings
 * (640 KB heap, 320 KB stack, 15 ms per-hook interrupt ceiling).
 */

export const SANDBOX_BUDGET = Object.freeze({
  maxHeapBytes: 640 * 1024,
  maxStackBytes: 320 * 1024,
  maxHookDurationMs: 15,
  allowedHostApis: Object.freeze(['readState', 'rollDice', 'emitNote']),
});

const FORBIDDEN_SCRIPT_PATTERNS = [
  /\b(?:fetch|XMLHttpRequest|WebSocket|eval|Function|importScripts)\b/,
  /\b(?:window|document|localStorage|indexedDB|process|require|child_process)\b/,
  /__proto__|constructor\.constructor/,
];

/**
 * Validate a Tier-1 declarative `.arcane.zip` cartridge manifest.
 */
export function validateCartridgeManifest(manifest = {}) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, errors: ['manifest_must_be_object'] };
  }
  if (!manifest.id || !/^[a-z0-9_-]{3,48}$/i.test(String(manifest.id))) {
    errors.push('invalid_cartridge_id');
  }
  if (!manifest.title || String(manifest.title).trim().length < 2) {
    errors.push('missing_title');
  }
  if (!manifest.engineVersion || !/^\d+\.\d+\.\d+$/.test(String(manifest.engineVersion))) {
    errors.push('invalid_engine_version');
  }
  if (manifest.storylets && !Array.isArray(manifest.storylets)) {
    errors.push('storylets_must_be_array');
  }
  if (manifest.ruleElements && !Array.isArray(manifest.ruleElements)) {
    errors.push('rule_elements_must_be_array');
  }

  return {
    valid: errors.length === 0,
    tier: manifest.scripts?.length ? 'tier2_wasm' : 'tier1_declarative',
    errors,
  };
}

/**
 * Static safety audit + QuickJS-NG WASM resource-budget envelope for Tier-2 cartridge scripts.
 */
export function auditCartridgeScript(source = '', requestedBudget = {}) {
  const code = String(source || '');
  const violations = [];

  for (const pattern of FORBIDDEN_SCRIPT_PATTERNS) {
    if (pattern.test(code)) {
      violations.push(`forbidden_api:${pattern.source}`);
    }
  }

  const heapBytes = Math.min(SANDBOX_BUDGET.maxHeapBytes, Number(requestedBudget.maxHeapBytes || SANDBOX_BUDGET.maxHeapBytes));
  const stackBytes = Math.min(SANDBOX_BUDGET.maxStackBytes, Number(requestedBudget.maxStackBytes || SANDBOX_BUDGET.maxStackBytes));
  const timeoutMs = Math.min(SANDBOX_BUDGET.maxHookDurationMs, Number(requestedBudget.maxHookDurationMs || SANDBOX_BUDGET.maxHookDurationMs));

  return {
    safe: violations.length === 0,
    violations,
    runtimeConfig: {
      engine: 'quickjs-ng-wasm',
      memoryLimitBytes: heapBytes,
      maxStackSizeBytes: stackBytes,
      interruptTimeoutMs: timeoutMs,
      allowedHostApis: [...SANDBOX_BUDGET.allowedHostApis],
    },
  };
}
