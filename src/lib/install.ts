import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { installWay, shouldInvite, type InstallWay } from '@/domain/install';
import { usePrefs, usePrefsRead } from '@/store/usePrefs';

import { phoneKind } from './contacts';

/** A oferta de instalação do Chrome e parentes. Só pode ser usada uma vez. */
interface InstallOffer extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
type Win = Window & { mimoInstall?: InstallOffer | null };

const onWeb = Platform.OS === 'web' && typeof window !== 'undefined';
// a oferta pode chegar antes deste código: o public/index.html guarda e avisa
const CHANGED = 'mimo-install';

const offer = () => (onWeb ? ((window as Win).mimoInstall ?? null) : null);

const standalone = () =>
  !!window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

let done = false; // instalou agora, nesta visita

function current(): InstallWay | null {
  if (!onWeb || done) return null;
  return installWay({ phone: phoneKind(), ua: navigator.userAgent, standalone: standalone(), canPrompt: !!offer() });
}

function subscribe(onChange: () => void) {
  if (!onWeb) return () => {};
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

/** Como instalar neste aparelho; null se não há o que instalar. */
export const useInstallWay = () => useSyncExternalStore(subscribe, current, () => null);

/** Mostrar o convite? Some quando ela instala ou dispensa. */
export function useInstallInvite(): boolean {
  const way = useInstallWay();
  const read = usePrefsRead();
  const seen = usePrefs((s) => s.installSeen);
  return read && !seen && onWeb && shouldInvite(way, navigator.userAgent);
}

/** Abre a instalação do navegador (tem que ser num toque). Devolve se ela aceitou. */
export async function promptInstall(): Promise<boolean> {
  const e = offer();
  if (!e) return false;
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') done = true;
  (window as Win).mimoInstall = null;
  window.dispatchEvent(new Event(CHANGED));
  return outcome === 'accepted';
}
