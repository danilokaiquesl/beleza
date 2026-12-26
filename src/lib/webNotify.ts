import { Platform } from 'react-native';

import { supabase } from './supabase';

// Notificação do celular pelo navegador (ou pelo app na Tela de Início). Daqui, só
// com o Me Mimei aberto, na frente ou atrás de outro app. Com ele fechado, quem
// avisa é o web push (lib/push.ts).

export const notifySupported =
  Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;

/** Pede permissão (tem que ser num toque). Devolve se ficou ligado. */
export async function enableNotify(): Promise<boolean> {
  if (!notifySupported) return false;
  const p = await Notification.requestPermission();
  if (p !== 'granted') return false;
  await navigator.serviceWorker.register('/sw.js');
  return true;
}

/** Tira este aparelho dos avisos com o app fechado: ela desligou ou saiu da conta. */
export async function dropPush() {
  if (!notifySupported) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return;
    await supabase?.rpc('drop_push', { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  } catch {
    // o site tira o aparelho da lista quando o serviço de avisos disser que não existe mais
  }
}

export async function showNotify(title: string, body: string) {
  if (!notifySupported || Notification.permission !== 'granted') return;
  try {
    // no Android o navegador só aceita notificação pelo service worker
    const reg = await navigator.serviceWorker.register('/sw.js');
    await reg.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: '/avisos' } });
  } catch {
    // o aviso continua dentro do app
  }
}
