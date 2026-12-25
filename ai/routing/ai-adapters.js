export const STATE_DELIMITER = '<<<ARCANE_STATE_DELTA>>>';

const hosted = {
  maxContextBudget: 6400,
  defaults: { temperature: 0.8 },
  supportsKvSlotSave: false,
};
export const PROVIDER_CAPABILITIES = { openuncensored: hosted };

export function getProviderCapabilities(provider) {
  return PROVIDER_CAPABILITIES[provider] || hosted;
}

export function splitDelimitedReply(rawText = '') {
  const source = String(rawText || '');
  const idx = source.indexOf(STATE_DELIMITER);
  if (idx < 0) return { hasDelimiter: false, prose: source, deltaRaw: '' };
  return {
    hasDelimiter: true,
    prose: source.slice(0, idx).trim(),
    deltaRaw: source.slice(idx + STATE_DELIMITER.length).trim(),
  };
}
