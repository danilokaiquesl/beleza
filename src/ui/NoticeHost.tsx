import { usePathname } from 'expo-router';
import { useEffect } from 'react';

import { noticeText, noticeTitle, useNotices } from '@/lib/notices';
import { showNotify } from '@/lib/webNotify';
import { usePrefs } from '@/store/usePrefs';

import { toast } from './Toast';

/** Mostra na hora o que a cliente acabou de fazer (toast e, se ela ligou, notificação). */
export function NoticeHost() {
  const fresh = useNotices((s) => s.fresh);
  const clearFresh = useNotices((s) => s.clearFresh);
  const notify = usePrefs((s) => s.notify);
  const onPanel = usePathname() === '/painel';
  useEffect(() => {
    // o painel pode estar à vista das clientes: o aviso espera ela sair de lá
    if (!fresh.length || onPanel) return;
    const last = fresh[0];
    const title = fresh.length === 1 ? noticeTitle(last) : `${fresh.length} avisos novos`;
    toast(title);
    if (notify) showNotify(title, fresh.length === 1 ? noticeText(last) : noticeTitle(last));
    clearFresh();
  }, [fresh, notify, clearFresh, onPanel]);
  return null;
}
