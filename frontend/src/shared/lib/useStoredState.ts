import { useState } from "react";

// State kept in this browser under `key` (as JSON), so it survives reloads and the next songs. Setting it back to
// `initial` removes the saved value; an unreadable one counts as `initial`.
export function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initial : (JSON.parse(saved) as T);
    } catch {
      return initial;
    }
  });
  const set = (next: T) => {
    setValue(next);
    if (Object.is(next, initial)) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(next));
    }
  };
  return [value, set] as const;
}
