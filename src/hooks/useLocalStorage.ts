import { useState, useEffect } from 'react';

/**
 * useState com persistência em localStorage.
 * Substituto leve do banco enquanto o backend não persiste:
 * o estado sobrevive a refresh e fechamento do navegador.
 */
export function useLocalStorage<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) return JSON.parse(raw) as T;
    } catch {
      // valor corrompido — ignora e usa o inicial
    }
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // quota cheia ou modo privado — segue sem persistir
    }
  }, [key, value]);

  return [value, setValue] as const;
}
