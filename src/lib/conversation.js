/** Keep recent question/answer pairs only in component memory. */
export function appendConversationPair(turns, question, answer, maxPairs = 6) {
  const next = [...(Array.isArray(turns) ? turns : []),
    { role: 'farmer', text: String(question || '').slice(0, 500) },
    { role: 'assistant', text: String(answer || '').slice(0, 500) }];
  return next.slice(-Math.max(1, maxPairs) * 2);
}

export function newestFirst(items, limit = 6) {
  return [...(Array.isArray(items) ? items : [])].slice(-limit).reverse();
}
