import { useEffect, useRef } from 'react';

/**
 * Executa `callback` a cada `delayMs` enquanto `enabled` for true.
 * - Dispara imediatamente na ativação (sem esperar o primeiro intervalo).
 * - Pausa quando a aba está oculta (economia de bateria/rede no celular).
 * - Nunca sobrepõe execuções: espera a anterior terminar.
 */
export function useInterval(callback: () => void | Promise<void>, delayMs: number, enabled: boolean) {
  const savedCallback = useRef(callback);
  savedCallback.current = callback;

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let running = false;

    const tick = async () => {
      if (cancelled || running || document.hidden) return;
      running = true;
      try {
        await savedCallback.current();
      } catch {
        // erros de rede são tratados pelo chamador; o polling continua
      } finally {
        running = false;
      }
    };

    tick(); // primeira execução imediata
    const id = setInterval(tick, delayMs);

    // Ao voltar para a aba, sincroniza na hora
    const onVisible = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [delayMs, enabled]);
}
