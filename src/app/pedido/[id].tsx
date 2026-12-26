import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Linking, View } from 'react-native';

import { sumServices } from '@/domain/booking';
import { whatsappLink } from '@/domain/clients';
import { hhmm, inMinutes, longDay, nowMin, today } from '@/domain/dates';
import { fromBrl, someFrom } from '@/domain/prices';
import { declineMessage, isPast, requestServices, slotWarnings, talkMessage, type SpecialRequest } from '@/domain/special';
import { useSpecials } from '@/lib/special';
import { useMimo } from '@/store/useMimo';
import { BigTitle, Button, Card, Empty, Page, Section, Share, Status } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, T } from '@/ui/theme';

const STATUS = {
  aberto: { label: 'A combinar', tone: 'warn' },
  marcado: { label: 'Marcado', tone: 'ok' },
  recusado: { label: 'Não deu', tone: 'neutral' },
} as const;

/** Pedido de horário especial: ver, conversar no WhatsApp e só então marcar. */
export default function Pedido() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, loaded, load, setStatus } = useSpecials();
  const { services, settings, appointments, blocks, clients } = useMimo();
  const r = items.find((x) => x.id === id);

  useEffect(() => {
    load();
  }, [load]);

  if (!r) {
    return (
      <Page>
        <Empty icon="clock" text={loaded ? 'Não achamos esse pedido. Confira a internet e tente de novo.' : 'Buscando o pedido…'} />
      </Page>
    );
  }

  const asked = services.filter((s) => r.service_ids.includes(s.id));
  const { priceCents, durationMin } = sumServices(asked);
  const past = isPast(r.date, r.start_min, today(), nowMin());
  const warnings = slotWarnings({
    date: r.date,
    startMin: r.start_min,
    durationMin,
    place: r.place,
    travelMin: 0,
    settings,
    appointments,
    blocks,
    name: (c) => clients.find((x) => x.id === c)?.name ?? 'outra cliente',
  });
  const first = r.client_name.split(' ')[0];
  const wa = (text: string) => Linking.openURL(whatsappLink(r.phone, text));
  const change = async (status: SpecialRequest['status'], ok: string) => {
    toast((await setStatus(r.id, status)) ? ok : 'Não deu para salvar. Confira a internet.');
  };

  return (
    <Page headAction
      footer={
        r.status === 'aberto' ? (
          <>
            <Button icon="wa" label="Combinar no WhatsApp" onPress={() => wa(talkMessage(r, services, settings))} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Share>
                <Button kind="secondary" label="Não vai dar" onPress={() => change('recusado', 'Pedido encerrado')} />
              </Share>
              <Share>
                <Button kind="secondary" label="Marcar horário" onPress={() => router.push({ pathname: '/novo-horario', params: { pedido: r.id } })} />
              </Share>
            </View>
          </>
        ) : r.status === 'recusado' ? (
          <>
            <Button icon="wa" label={`Avisar ${first} no WhatsApp`} onPress={() => wa(declineMessage(r))} />
            <Button kind="secondary" label="Reabrir pedido" onPress={() => change('aberto', 'Pedido reaberto')} />
          </>
        ) : undefined
      }
    >
      <View style={{ gap: 28 }}>
        <View style={{ gap: 10 }}>
          <Status label={STATUS[r.status].label} tone={STATUS[r.status].tone} />
          <View style={{ gap: 2 }}>
            <BigTitle>{r.client_name}</BigTitle>
            <Text selectable style={T.sub}>{r.phone}</Text>
          </View>
        </View>

        <Card style={{ gap: 4 }}>
          <Text style={T.sub}>Sugeriu</Text>
          <Text style={[T.title, { fontSize: 22, lineHeight: 28 }]}>{longDay(r.date)}, às {hhmm(r.start_min)}</Text>
          <Text style={T.body}>{requestServices(r, services)}</Text>
          <Text style={T.sub}>{inMinutes(durationMin)}, {fromBrl(priceCents, someFrom(asked))} na sua tabela</Text>
          <Text style={T.sub}>{r.place === 'domicilio' ? `Na casa dela${r.address ? `: ${r.address}` : ' (endereço a combinar)'}` : 'No seu espaço'}</Text>
        </Card>

        {r.notes ? (
          <Section title="Recado dela">
            <Card><Text style={T.body}>{r.notes}</Text></Card>
          </Section>
        ) : null}

        {r.status === 'aberto' ? (
          <Section title="Na sua agenda">
            <Card style={{ gap: 6 }}>
              {past ? (
                <Text style={[T.body, { color: C.bad.fg }]}>Esse horário já passou.</Text>
              ) : warnings.length ? (
                warnings.map((w) => <Text key={w} style={T.body}>{w}</Text>)
              ) : (
                <Text style={T.body}>Esse horário está livre.</Text>
              )}
              {r.place === 'domicilio' ? <Text style={T.sub}>Sem contar o deslocamento, que você coloca ao marcar.</Text> : null}
            </Card>
            <Text style={T.sub}>O pedido não ocupa a agenda. O horário só fica reservado quando você marcar, e você pode mudar dia, hora e valor antes.</Text>
          </Section>
        ) : null}
      </View>
    </Page>
  );
}
