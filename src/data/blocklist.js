// No chemical-use answer is permitted in this release, so safety does not depend
// on an incomplete banned-product list. Populate this only from the current official
// CIB&RC/PPQS prohibited/restricted list after owner/KVK review; never guess entries.
export const BLOCKLIST = [];
export const hasBlockedName = (text, names = BLOCKLIST) => {
  const value = String(text || '').toLocaleLowerCase();
  return names.some((name) => typeof name === 'string' && name.trim() && value.includes(name.trim().toLocaleLowerCase()));
};
