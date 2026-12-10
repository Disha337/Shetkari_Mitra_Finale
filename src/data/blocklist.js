// Intentionally empty. The owner or a KVK must fill this from the official
// banned/restricted pesticide list before deployment. Do not guess entries.
export const BLOCKLIST = [];
export const hasBlockedName = (text, names = BLOCKLIST) => {
  const value = String(text || '').toLocaleLowerCase();
  return names.some((name) => typeof name === 'string' && name.trim() && value.includes(name.trim().toLocaleLowerCase()));
};
