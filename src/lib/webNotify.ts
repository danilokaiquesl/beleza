import { Platform } from 'react-native';

// Notificação do celular pelo navegador (ou pelo app na Tela de Início). Funciona
// com o Me Mimei aberto, na frente ou atrás de outro app. Com ele fechado seria
// preciso um serviço de push, que ainda não existe.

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
