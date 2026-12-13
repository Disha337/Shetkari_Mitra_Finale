const KEYS = {
  no_key: 'ai.error.configuration',
  rejected: 'ai.error.configuration',
  model_unavailable: 'ai.error.configuration',
  rate_limit: 'ai.error.rateLimit',
  timeout: 'ai.error.timeout',
  network: 'ai.error.network',
  offline: 'ai.error.network',
};

export function aiFailureTranslationKey(error) {
  return KEYS[error] || 'ai.error.unavailable';
}
