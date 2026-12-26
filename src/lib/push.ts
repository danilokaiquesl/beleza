import { create } from 'zustand';

import { fromB64url } from '@/server/webPush';
import { usePrefs, usePrefsRead } from '@/store/usePrefs';
import { useAccount } from '@/sync/engine';

import { supabase } from './supabase';
import { dropPush, notifySupported } from './webNotify';

// Avisos com o app fechado (web push). O aparelho se inscreve no serviço do
// navegador e o banco guarda o endereço; quem envia é o site (src/server/push.ts).
// Sem a migração 0019 ou sem a chave no banco, nada disso aparece.

export const pushSupported = notifySupported && 'PushManager' in window;

/** O Brave tem uma opção própria que pode segurar os avisos, e o site não consegue ver se está ligada. */
export const isBrave = notifySupported && 'brave' in navigator;

interface PushState {
  /** chave pública do Me Mimei; null = avisos com o app fechado ainda não configurados */
  key: string | null;
  /** este aparelho está inscrito */
  on: boolean;
}

export const usePush = create<PushState>()(() => ({ key: null, on: false }));

/** Ao entrar e ao abrir o app: busca a chave e confere a inscrição deste aparelho. */
export async function loadPush() {
  if (!supabase) return;
  const { data, error } = await supabase.rpc('push_public_key');
  if (error) return; // sem internet ou sem a migração: tenta na próxima vez
  usePush.setState({ key: (data as string | null) || null });
  if (usePrefs.getState().notify) await subscribePush();
}

/** Inscreve este aparelho. A permissão já tem que ter sido dada (enableNotify). */
export async function subscribePush(): Promise<boolean> {
  const { key } = usePush.getState();
  if (!supabase || !key || !pushSupported || Notification.permission !== 'granted') return false;
  try {
    await navigator.serviceWorker.register('/sw.js');
    const { pushManager } = await navigator.serviceWorker.ready;
    const options = { userVisibleOnly: true, applicationServerKey: fromB64url(key) };
    const sub = await pushManager.subscribe(options).catch(async () => {
      // inscrição antiga, feita com outra chave: troca
      await (await pushManager.getSubscription())?.unsubscribe();
      return pushManager.subscribe(options);
    });
    const { endpoint, keys } = sub.toJSON();
    const { error } = await supabase.rpc('save_push', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth, p_site: location.origin });
    usePush.setState({ on: !error });
    return !error;
  } catch {
    usePush.setState({ on: false });
    return false;
  }
}

/** Desligou os avisos neste aparelho. */
export async function unsubscribePush() {
  usePush.setState({ on: false });
  await dropPush();
}

/** Convidar no Hoje? Some quando ela liga, dispensa ou já bloqueou no navegador. */
export function usePushInvite(): boolean {
  const key = usePush((s) => s.key);
  const session = useAccount((s) => !!s.session);
  const read = usePrefsRead();
  const notify = usePrefs((s) => s.notify);
  const seen = usePrefs((s) => s.pushInviteSeen);
  return session && read && !notify && !seen && !!key && pushSupported && Notification.permission !== 'denied';
}
