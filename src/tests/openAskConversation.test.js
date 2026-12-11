import { describe, it, expect } from 'vitest';
import { appendConversationPair, newestFirst } from '../lib/conversation.js';

describe('open ask conversation memory', () => {
  it('keeps six recent question and answer pairs and drops older turns', () => {
    let turns = [];
    for (let i = 1; i <= 8; i++) turns = appendConversationPair(turns, `q${i}`, `a${i}`);
    expect(turns).toHaveLength(12);
    expect(turns[0]).toEqual({ role: 'farmer', text: 'q3' });
    expect(turns.at(-1)).toEqual({ role: 'assistant', text: 'a8' });
  });
  it('shows newest answer cards first and does not modify the source list', () => {
    const cards = [{ id: 'old' }, { id: 'new' }];
    expect(newestFirst(cards)).toEqual([{ id: 'new' }, { id: 'old' }]);
    expect(cards[0].id).toBe('old');
  });
});
