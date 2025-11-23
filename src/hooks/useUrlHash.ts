import { useEffect } from 'react';

function encodeBase64(obj: unknown): string {
  const json = JSON.stringify(obj);
  // Handle unicode safely
  return btoa(unescape(encodeURIComponent(json)));
}

function decodeBase64<T>(str: string): T | null {
  try {
    const json = decodeURIComponent(escape(atob(str)));
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function useUrlHashSync<T>(value: T, onLoad: (v: T) => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) {
      const decoded = decodeBase64<T>(hash);
      if (decoded) onLoad(decoded);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const encoded = encodeBase64(value);
    try {
      history.replaceState(null, '', `${window.location.pathname}#${encoded}`);
    } catch {}
  }, [value, enabled]);
}
