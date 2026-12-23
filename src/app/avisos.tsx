import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { dayMonth, toISODate, today } from '@/domain/dates';
import { noticeText, noticeTitle, useNotices, type Notice } from '@/lib/notices';
import { enableNotify, notifySupported } from '@/lib/webNotify';
import { usePrefs } from '@/store/usePrefs';
import { useAccount } from '@/sync/engine';
import { isDesktop } from '@/ui/desktop';
import { Card, Empty, IconBox, List, Page, Row, Section, Toggle } from '@/ui/kit';
import type { IconName } from '@/ui/svgData';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

const ICON: Record<Notice['kind'], IconName> = { pedido: 'cal', confirmou: 'check', remarcou: 'clock', desmarcou: 'ban', especial: 'spark' };

export default function Avisos() {
  const items = useNotices((s) => s.items);
  const markAllRead = useNotices((s) => s.markAllRead);
  const session = useAccount((a) => a.session);
  const { notify, set } = usePrefs();
  const [denied, setDenied] = useState(false);
  // o que era novo ao abrir continua destacado enquanto ela lê
  const [fresh] = useState(() => new Set(items.filter((n) => !n.read_at).map((n) => n.id)));

  useEffect(() => {
    markAllRead();
  }, [markAllRead, items.length]);

  const toggle = async (on: boolean) => {
    if (!on) return set({ notify: false });
    const ok = await enableNotify().catch(() => false);
    setDenied(!ok);
    set({ notify: ok });
  };

  const device = isDesktop() ? 'computador' : 'celular';
  return (
    <Page>
      <View style={{ gap: 24 }}>
        {notifySupported ? (
          <Card style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={[T.body, { flex: 1, fontWeight: '600' }]}>Avisar neste {device}</Text>
              <Toggle value={notify} onChange={toggle} label={`Avisar neste ${device}`} />
            </View>
            <Text style={T.sub}>Funciona enquanto o Me Mimei está aberto, mesmo atrás de outro app. Com ele fechado, os avisos esperam aqui.</Text>
            {denied ? <Text style={[T.sub, { color: C.bad.fg }]}>As notificações estão bloqueadas para este site. Libere nas configurações do navegador.</Text> : null}
          </Card>
        ) : null}
        {items.length ? (
          <Section>
            <List>
              {items.map((n, i) => {
                const day = toISODate(new Date(n.created_at));
                const at = new Date(n.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                return (
                  <Row
                    key={n.id}
                    first={i === 0}
                    left={<IconBox name={ICON[n.kind]} />}
                    title={`${noticeTitle(n)}${fresh.has(n.id) ? ' · novo' : ''}`}
                    sub={`${noticeText(n)}\n${day === today() ? `Hoje, ${at}` : `${dayMonth(day)}, ${at}`}`}
                    onPress={
                      n.appointment_id
                        ? () => router.push(`/atendimento/${n.appointment_id}`)
                        : n.special_request_id
                          ? () => router.push(`/pedido/${n.special_request_id}`)
                          : undefined
                    }
                  />
                );
              })}
            </List>
          </Section>
        ) : (
          <Empty icon="bell" text={session ? 'Quando uma cliente pedir, confirmar, trocar ou desmarcar pelo link, aparece aqui.' : 'Os avisos chegam pela nuvem. Entre na sua conta para receber.'} />
        )}
      </View>
    </Page>
  );
}
