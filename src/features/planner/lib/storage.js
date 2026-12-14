// The latest unsaved plan survives a reload or a sign-in in this tab only; it is cleared once saved.
export const DRAFT_KEY = 'tripzo:planner-draft';
// Preferences handed from a saved plan to the planner form ("plan a similar trip").
export const PREFILL_KEY = 'tripzo:planner-prefill';

export function readSession(key) {
  try {
    const value = sessionStorage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

export function writeSession(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or disabled; the page still works, it just won't survive a reload.
  }
}
