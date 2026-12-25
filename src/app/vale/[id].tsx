import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { directionsUrl } from '@/domain/calendarEvent';
import { whatsappLink } from '@/domain/clients';
import { formatDateBR } from '@/domain/dates';
import { brl } from '@/domain/money';
import type { GiftPage } from '@/domain/publicBooking';
import { voucherTitle } from '@/domain/vouchers';
import { fetchGift, publicLinkUrl } from '@/lib/booking';
import { Button, Card, IconBox, List, Row } from '@/ui/kit';
import { PaintProvider, paintFor } from '@/ui/paint';
import { PublicScreen, PublicState } from '@/ui/public';
import { useSite } from '@/ui/site';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';
import { VoucherCard } from '@/ui/VoucherCard';

// O presente, como abre para quem ganhou.

export default function Presente() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [g, setG] = useState<GiftPage | null | undefined>(undefined);
  // as cores da profissional, as mesmas do link dela
  const site = useSite(g?.slug);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    fetchGift(String(id))
      .then((r) => {
        if (!alive) return;
        setG(r);
        setFailed(false);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [id, tick]);

  if (failed) {
    return (
      <PublicState
        title="Não deu para abrir o presente"
        text="Confira a internet e tente de novo."
        onRetry={() => {
          setFailed(false);
          setTick((n) => n + 1);
        }}
      />
    );
  }
  if (g === undefined || site === undefined) return <PublicState />;
  if (!g) return <PublicState title="Não encontramos esse presente" text="O link pode estar incompleto. Peça de novo para quem enviou." />;

  const service = g.kind === 'servico';
  const first = (g.owner_name || g.business).split(' ')[0];
  const over = g.status === 'cancelado' ? 'Este vale foi cancelado.' : g.balance_cents === 0 ? 'Este vale já foi usado.' : g.expires_at < g.today ? `A validade foi até ${formatDateBR(g.expires_at)}.` : '';
  const book = () => {
    const q = new URLSearchParams({ vale: g.code, ...(g.service_id ? { servico: g.service_id } : {}) });
    Linking.openURL(`${publicLinkUrl(g.slug!)}?${q}`);
  };
  const talk = () => Linking.openURL(whatsappLink(g.whatsapp!, `Oi, ${first}! Ganhei um Vale-mimo (${g.code}) e quero marcar.`));

  return (
    <PaintProvider value={paintFor(site?.color)}>
      <PublicScreen
        title={`Um mimo de ${g.business}`}
        footer={over ? undefined : g.slug ? <Button label="Escolher meu horário" onPress={book} /> : g.whatsapp ? <Button icon="wa" label={`Marcar com ${first}`} onPress={talk} /> : undefined}
      >
        <Text style={[T.display, { paddingTop: 16 }]}>
          {g.from_name.trim() ? `${g.from_name.trim()} te deu um mimo` : 'Você ganhou um mimo'}
        </Text>
        <VoucherCard
          color={g.color}
          business={g.business}
          title={voucherTitle({ kind: g.kind, serviceName: g.service_name ?? undefined })}
          cents={g.amount_cents}
          hideValue={service}
          toName={g.to_name}
          fromName={g.from_name}
          message={g.message}
          code={g.code}
          expiresAt={g.expires_at}
        />
        {over ? (
          <Card style={{ gap: 6 }}>
            <Text style={T.title}>{over}</Text>
            <Text style={T.sub}>Fale com {first} se tiver alguma dúvida.</Text>
          </Card>
        ) : (
          <View style={{ gap: 6 }}>
            <Text style={T.body}>
              {service ? 'Já está pago. É só escolher o dia e a hora.' : `Você tem ${brl(g.balance_cents)} para usar no que quiser.`} No atendimento, mostre o código {g.code}.
            </Text>
            <Text style={T.sub}>Vale até {formatDateBR(g.expires_at)}.</Text>
          </View>
        )}
        {g.address || g.whatsapp ? (
          <List>
            {g.whatsapp ? <Row first left={<IconBox name="wa" />} title={`Falar com ${first}`} onPress={talk} /> : null}
            {g.address ? <Row first={!g.whatsapp} left={<IconBox name="pin" />} title="Como chegar" sub={g.address} onPress={() => Linking.openURL(directionsUrl(g.address!))} /> : null}
          </List>
        ) : null}
      </PublicScreen>
    </PaintProvider>
  );
}
