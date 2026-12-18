export const NARRATOR_MODELS = [
  { id: 'deepseek-v4.1-flash-1214-uncensored', label: 'DeepSeek V4.1 Flash 1214 (Default)', note: 'Balanced storytelling, fast streaming & crisp JSON' },
  { id: 'deepseek-v4.1-flash-1017-uncensored', label: 'DeepSeek V4.1 Flash 1017', note: 'High-speed creative prose & expressive dialogue' },
  { id: 'glm-5.3-flash-uncensored', label: 'GLM 5.3 Flash Uncensored', note: 'Strong structured JSON & multi-step state adherence' },
];

export const ALLOWED_NARRATOR_MODELS = new Set(NARRATOR_MODELS.map(m => m.id));

export const NARRATOR = {
  provider: 'openuncensored',
  label: 'OpenUncensored',
  model: NARRATOR_MODELS[0].id,
  baseUrl: '/api/text/openuncensored/v1/chat/completions',
};

export const UTILITY = {
  provider: 'commandcode',
  label: 'Command Code',
  model: 'deepseek/deepseek-v4-flash',
};

export const TIP_PATH = '/api/text/tip';
export const GEAR_PATH = '/api/text/inventory';
