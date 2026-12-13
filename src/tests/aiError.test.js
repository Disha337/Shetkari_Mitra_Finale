import { describe, it, expect } from 'vitest';
import { aiFailureTranslationKey } from '../lib/aiError.js';

describe('AI failure messages', () => {
  it.each([
    ['no_key', 'ai.error.configuration'], ['rejected', 'ai.error.configuration'], ['model_unavailable', 'ai.error.configuration'],
    ['rate_limit', 'ai.error.rateLimit'], ['timeout', 'ai.error.timeout'], ['network', 'ai.error.network'], ['offline', 'ai.error.network'],
    ['overloaded', 'ai.error.unavailable'], ['http502', 'ai.error.unavailable'], ['empty', 'ai.error.unavailable'],
  ])('maps %s to a localized user message', (error, key) => expect(aiFailureTranslationKey(error)).toBe(key));
});
