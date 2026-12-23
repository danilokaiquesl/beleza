import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { nowMin, today } from '@/domain/dates';

// O que o painel de atendimento pede do aparelho: tela acesa, deitada e cheia.
// Tudo aqui é opcional: TV antiga ou iPhone sem o recurso continua mostrando o painel.

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const KEY = 'mimo-abrir-painel';

/** A página foi aberta direto no endereço do painel. */
export const openedOnPanel = web && window.location.pathname.replace(/\/$/, '') === '/painel';

/** Guarda que ela queria o painel enquanto faz o login (o Google sai da página e volta). */
export function rememberPanel() {
  try {
    window.sessionStorage.setItem(KEY, '1');
  } catch {
    // sem armazenamento: depois do login abre o Hoje
  }
}

export function takePanel(): boolean {
  if (!web) return false;
  try {
    const on = window.sessionStorage.getItem(KEY) === '1';
    window.sessionStorage.removeItem(KEY);
    return on;
  } catch {
    return false;
  }
}

/** Dia e minuto de agora, atualizados sozinhos (a virada do dia também). */
export function useClock(): { day: string; now: number } {
  const [t, setT] = useState(() => ({ day: today(), now: nowMin() }));
  useEffect(() => {
    const id = setInterval(() => {
      const next = { day: today(), now: nowMin() };
      setT((p) => (p.day === next.day && p.now === next.now ? p : next));
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return t;
}

/** Não deixa a tela apagar enquanto o painel está aberto. */
export function useKeepAwake() {
  useEffect(() => {
    if (!web || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const l = await navigator.wakeLock.request('screen');
        if (gone) l.release();
        else lock = l;
      } catch {
        // bateria fraca ou navegador que não deixa
      }
    };
    ask();
    // o navegador solta a trava quando a página sai da frente
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      lock?.release().catch(() => {});
    };
  }, []);
}

type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void> };

function lockLandscape() {
  try {
    (window.screen.orientation as Lockable | undefined)?.lock?.('landscape').catch(() => {});
  } catch {
    // só funciona em tela cheia ou no app instalado do Android
  }
}

/** Tela cheia ligada e se o aparelho aceita. Ao sair do painel, tudo volta ao normal. */
export function useFullscreen() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!web) return;
    lockLandscape();
    const sync = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      try {
        window.screen.orientation?.unlock?.();
      } catch {
        // nada para soltar
      }
    };
  }, []);
  const toggle = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        lockLandscape();
      }
    } catch {
      // o navegador recusou: segue na janela
    }
  };
  return { supported: web && !!document.fullscreenEnabled, on, toggle };
}
