import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { dayMonth, toISODate, today } from '@/domain/dates';
import { noticePath, noticeText, noticeTitle, type NoticeKind } from '@/domain/notices';
import { phoneKind } from '@/lib/contacts';
import { useInstallWay } from '@/lib/install';
import { useNotices } from '@/lib/notices';
import { isBrave, pushSupported, subscribePush, unsubscribePush, usePush } from '@/lib/push';
import { enableNotify, notifySupported } from '@/lib/webNotify';
import { usePrefs } from '@/store/usePrefs';
import { useAccount } from '@/sync/engine';
import { isDesktop } from '@/ui/desktop';
import { InstallSheet } from '@/ui/InstallInvite';
import { Button, Card, Empty, IconBox, List, Page, Row, Section, Toggle } from '@/ui/kit';
import type { IconName } from '@/ui/svgData';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

const ICON: Record<NoticeKind, IconName> = { pedido: 'cal', confirmou: 'check', remarcou: 'clock', desmarcou: 'ban', especial: 'spark', pagou: 'wallet' };

export default function Avisos() {
  const items = useNotices((s) => s.items);
  const markAllRead = useNotices((s) => s.markAllRead);
  const session = useAccount((a) => a.session);
  const { notify, set } = usePrefs();
  const [denied, setDenied] = useState(false);
  // o navegador aceitou avisar, mas não com o app fechado
  const [onlyOpen, setOnlyOpen] = useState(false);
  const push = usePush();
  const canPush = !!push.key && pushSupported && !onlyOpen;
  const way = useInstallWay();
  const [installing, setInstalling] = useState(false);
  // no iPhone, só o app posto na tela inicial pode avisar
  const iphone = !notifySupported && !!push.key && !!way && phoneKind() === 'iphone';
  // o que era novo ao abrir continua destacado enquanto ela lê
  const [fresh] = useState(() => new Set(items.filter((n) => !n.read_at).map((n) => n.id)));

  useEffect(() => {
    markAllRead();
  }, [markAllRead, items.length]);

  const toggle = async (on: boolean) => {
    if (!on) {
      unsubscribePush();
      return set({ notify: false });
    }
    const ok = await enableNotify().catch(() => false);
    setDenied(!ok);
    set({ notify: ok, ...(ok && { pushInviteSeen: true }) });
    if (ok && push.key && pushSupported) setOnlyOpen(!(await subscribePush()));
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
            <Text style={T.sub}>
              {canPush
                ? `Chega mesmo com o Me Mimei fechado${isDesktop() ? ', com o navegador aberto' : ''}: pedido novo, sinal avisado, troca, desmarque e horário especial. Quem só confirmou aparece na lista, sem tocar o ${device}.`
                : 'Funciona enquanto o Me Mimei está aberto, mesmo atrás de outro app. Com ele fechado, os avisos esperam aqui.'}
            </Text>
            {canPush && notify ? (
              <Text style={T.sub}>
                Não chegou? Veja nas configurações do {device} se as notificações do {isBrave ? 'Brave' : 'navegador'} estão ligadas.
                {isBrave ? ' No Brave, ligue também os serviços do Google para mensagens push, em Privacidade.' : ''}
              </Text>
            ) : null}
            {denied ? <Text style={[T.sub, { color: C.bad.fg }]}>As notificações estão bloqueadas para este site. Libere nas configurações do navegador.</Text> : null}
          </Card>
        ) : iphone ? (
          <Card style={{ gap: 12 }}>
            <View style={{ gap: 4 }}>
              <Text style={T.title}>Receba os avisos no iPhone</Text>
              <Text style={T.sub}>Primeiro coloque o Me Mimei na tela inicial. Depois abra pelo ícone e ligue os avisos aqui.</Text>
            </View>
            <Button kind="secondary" label="Ver como instalar" onPress={() => setInstalling(true)} />
          </Card>
        ) : null}
        {items.length ? (
          <Section>
            <List>
              {items.map((n, i) => {
                const day = toISODate(new Date(n.created_at));
                const at = new Date(n.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                const path = noticePath(n);
                return (
                  <Row
                    key={n.id}
                    first={i === 0}
                    left={<IconBox name={ICON[n.kind]} />}
                    title={`${noticeTitle(n)}${fresh.has(n.id) ? ' · novo' : ''}`}
                    sub={`${noticeText(n)}\n${day === today() ? `Hoje, ${at}` : `${dayMonth(day)}, ${at}`}`}
                    onPress={path ? () => router.push(path as Href) : undefined}
                  />
                );
              })}
            </List>
          </Section>
        ) : (
          <Empty icon="bell" text={session ? 'Quando uma cliente pedir, confirmar, trocar ou desmarcar pelo link, aparece aqui.' : 'Os avisos chegam pela nuvem. Entre na sua conta para receber.'} />
        )}
      </View>
      <InstallSheet visible={installing} onClose={() => setInstalling(false)} />
    </Page>
  );
}
