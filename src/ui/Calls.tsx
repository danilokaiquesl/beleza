import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { whatsappLink } from '@/domain/clients';
import { today } from '@/domain/dates';
import { returnMessage } from '@/domain/messages';
import { brl } from '@/domain/money';
import { CALL_PAUSE_DAYS, MAX_CALLS, returnNames, whoToCall, type LateClient } from '@/domain/returns';
import { useMimo } from '@/store/useMimo';

import { useWinBackOffer } from './coupons';
import { p, Panel } from './desk/parts';
import { useDense } from './desktop';
import { Icon } from './Icon';
import { Button, Card, IconBox, List, Section, Sheet } from './kit';
import { Message } from './ReplySheets';
import { Text } from './Text';
import { C, HAIR, T } from './theme';
import { useBookingUrl } from './useClientMessages';

const TITLE = 'Quem chamar hoje';
const EMPTY = 'Todas as clientes estão em dia. Quando uma demorar a voltar, ela aparece aqui.';

function why(c: LateClient): string {
  if (c.calledAgo) return `chamada há ${c.calledAgo}`;
  const { own, days } = c.items[0];
  return own ? `ritmo dela, ${days}` : `prazo de ${days}`;
}

/** Hoje: quem passou da hora de voltar. "Chamada" é que ela abriu o WhatsApp dali ou disse que já falou. */
export function Calls() {
  const { appointments, clients, services, settings, markCalled } = useMimo();
  const dense = useDense();
  const offer = useWinBackOffer();
  const agendar = useBookingUrl();
  const [open, setOpen] = useState(false);
  // continua aqui enquanto a folha fecha
  const [who, setWho] = useState<LateClient | null>(null);
  const calls = whoToCall(clients, appointments, services, today());

  const first = who?.client.name.split(' ')[0] ?? '';
  const text = who ? returnMessage(who, who.client, settings, { coupon: offer(who.client.id), agendar }) : '';
  const after =
    who && who.times + 1 >= MAX_CALLS ? 'Se ela não marcar, fica só no filtro Sumidas, em Clientes.' : `Depois de chamada, ela sai desta lista por ${CALL_PAUSE_DAYS} dias.`;
  const done = (send: boolean) => {
    if (!who) return;
    markCalled(who.client.id);
    if (send) Linking.openURL(whatsappLink(who.client.phone, text));
    setOpen(false);
  };

  const line = (c: LateClient, i: number) => {
    const sub = dense ? st.deskSub : T.sub;
    return (
      <View key={c.client.id} style={[dense ? [p.tr, p.trLine, st.deskLine] : st.line, !dense && i > 0 && st.top]}>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(`/cliente/${c.client.id}`)}
          style={({ pressed }) => [{ flex: 1, minWidth: 0, gap: 1 }, pressed && { opacity: 0.6 }]}
        >
          <Text style={dense ? p.tdName : st.name} numberOfLines={1}>{c.client.name}</Text>
          <Text style={sub} numberOfLines={1}>{returnNames(c.items)}</Text>
          <Text style={[sub, c.calledAgo ? { fontWeight: '600', color: C.warn.fg } : null]} numberOfLines={1}>
            Há {c.daysSince} {c.daysSince === 1 ? 'dia' : 'dias'} · {why(c)}
          </Text>
        </Pressable>
        {c.calledAgo === 0 ? (
          <View style={st.done}>
            <Icon name="check" size={16} color={C.ok.fg} />
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: C.ok.fg }}>Chamada</Text>
          </View>
        ) : (
          <Button
            small
            kind="secondary"
            icon="wa"
            label="Chamar"
            onPress={() => {
              setWho(c);
              setOpen(true);
            }}
          />
        )}
      </View>
    );
  };
  const note = calls.length ? `${calls.filter((c) => c.calledAgo === 0).length} de ${calls.length}` : undefined;

  return (
    <>
      {dense ? (
        <Panel title={TITLE} note={note}>
          {calls.length ? calls.map(line) : <Text style={[T.sub, { paddingHorizontal: 18, paddingBottom: 12 }]}>{EMPTY}</Text>}
          <View style={{ height: 6 }} />
        </Panel>
      ) : (
        <Section title={TITLE} note={note}>
          {calls.length ? (
            <List>{calls.map(line)}</List>
          ) : (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <IconBox name="users" />
              <Text style={[T.sub, { flex: 1 }]}>{EMPTY}</Text>
            </Card>
          )}
        </Section>
      )}
      <Sheet visible={open} onClose={() => setOpen(false)} title={`Chamar ${first} de volta`} sub={who ? `Já gastou ${brl(who.ltvCents)} com você. ${after}` : undefined}>
        <Message text={text} />
        <Button icon="wa" label="Chamar no WhatsApp" onPress={() => done(true)} />
        <Button kind="secondary" label="Já falei com ela" onPress={() => done(false)} />
        <Button kind="ghost" label="Agora não" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

const st = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 14, paddingVertical: 12 },
  deskLine: { gap: 12, paddingVertical: 10 },
  top: { borderTopWidth: HAIR, borderTopColor: C.lineSoft },
  name: { fontSize: 15.5, fontWeight: '600', color: C.ink },
  deskSub: { fontSize: 13, lineHeight: 18, color: C.muted },
  done: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
