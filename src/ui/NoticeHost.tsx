import { usePathname } from 'expo-router';
import { useEffect } from 'react';

import { noticeText, noticeTitle } from '@/domain/notices';
import { useNotices } from '@/lib/notices';
import { loadPush, usePush } from '@/lib/push';
import { showNotify } from '@/lib/webNotify';
import { usePrefs, usePrefsRead } from '@/store/usePrefs';
import { useAccount } from '@/sync/engine';

import { toast } from './Toast';

/** Mostra na hora o que a cliente acabou de fazer (toast e, se ela ligou, notificação). */
export function NoticeHost() {
  const fresh = useNotices((s) => s.fresh);
  const clearFresh = useNotices((s) => s.clearFresh);
  const notify = usePrefs((s) => s.notify);
  // inscrito para avisar com o app fechado: a notificação já chega por lá
  const push = usePush((s) => s.on);
  const user = useAccount((s) => (s.known ? s.session?.user.id : undefined));
  const read = usePrefsRead();
  useEffect(() => {
    if (user && read) loadPush();
  }, [user, read]);
  const onPanel = usePathname() === '/painel';
  useEffect(() => {
    // o painel pode estar à vista das clientes: o aviso espera ela sair de lá
    if (!fresh.length || onPanel) return;
    const last = fresh[0];
    const title = fresh.length === 1 ? noticeTitle(last) : `${fresh.length} avisos novos`;
    toast(title);
    if (notify && !push) showNotify(title, fresh.length === 1 ? noticeText(last) : noticeTitle(last));
    clearFresh();
  }, [fresh, notify, push, clearFresh, onPanel]);
  return null;
}
