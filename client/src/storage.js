const STORAGE_KEY = 'pulse-chat-user';
const storage = sessionStorage;

export function loadUser() {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.userId || !parsed?.name) return null;
    return parsed;
  } catch (error) {
    return null;
  }
}

export function saveUser(user) {
  storage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export function clearUser() {
  storage.removeItem(STORAGE_KEY);
}
