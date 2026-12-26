import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';

import { directionsUrl, eventIcs, googleEventUrl } from '@/domain/calendarEvent';
import { whatsappLink } from '@/domain/clients';
import { hhmm, inMinutes, longDay } from '@/domain/dates';
import { brl } from '@/domain/money';
import { fromBrl } from '@/domain/prices';
import { bookableDays, bookingError, publicSlots, type MyBooking } from '@/domain/publicBooking';
import { cancelMyBooking, confirmMyBooking, fetchMyBooking, moveMyBooking, publicLinkUrl } from '@/lib/booking';
import { confirmAction } from '@/ui/confirm';
import { DepositClaim } from '@/ui/DepositClaim';
import { Button, Card, IconBox, List, Row, Section, Side, Status, SumLine } from '@/ui/kit';
import { PaintProvider, paintFor } from '@/ui/paint';
import { PublicHero, PublicScreen, PublicState } from '@/ui/public';
import { siteImage, useSite } from '@/ui/site';
import { SlotPicker } from '@/ui/SlotPicker';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// O horário da cliente, sem login: quem tem o link (o id do atendimento, que
// ninguém adivinha) confirma, troca ou desmarca. As regras valem no banco.

type Busy = 'confirmar' | 'trocar' | 'desmarcar';

export default function MeuHorario() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [b, setB] = useState<MyBooking | null | undefined>(undefined);
  // as cores da profissional, as mesmas do link dela
  const site = useSite(b?.slug);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState<number | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchMyBooking(String(id))
      .then((r) => {
        if (!alive) return;
        setB(r);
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
        title="Não deu para abrir seu horário"
        text="Confira a internet e tente de novo."
        onRetry={() => {
          setFailed(false);
          setTick((n) => n + 1);
        }}
      />
    );
  }
  if (b === undefined || site === undefined) return <PublicState />;
  if (!b) return <PublicState title="Não encontramos esse horário" text="O link pode estar incompleto. Peça de novo para a profissional." />;

  const first = (b.owner_name || b.business).split(' ')[0];
  const off = b.status === 'desmarcado';
  const over = b.status === 'concluido' || b.status === 'faltou';
  const services = b.services.join(' + ') || 'Atendimento';

  const run = async (what: Busy, fn: () => Promise<MyBooking>, done: string) => {
    setBusy(what);
    setErr('');
    setOk('');
    try {
      const next = await fn();
      setB((old) => ({ ...old, ...next })); // price_state só vem na leitura
      setOk(done);
      setMoving(false);
      setTime(null);
    } catch (e) {
      setErr(bookingError(e instanceof Error ? e.message : String(e)));
      setTime(null);
      setTick((n) => n + 1); // a agenda pode ter mudado: traz a situação de agora
    } finally {
      setBusy(null);
    }
  };

  const talk = b.whatsapp
    ? () => Linking.openURL(whatsappLink(b.whatsapp!, `Oi, ${first}! É sobre meu horário de ${longDay(b.date)}, às ${hhmm(b.start_min)}.`))
    : null;

  const event = {
    id: b.id,
    title: `${services} em ${b.business}`,
    date: b.date,
    startMin: b.start_min,
    durationMin: b.duration_min,
    timezone: b.timezone,
    location: b.address ?? undefined,
  };
  const addToPhone = () => {
    const url = URL.createObjectURL(new Blob([eventIcs(event)], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meu-horario.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const days = bookableDays(b);
  const day = days.includes(date) ? date : (days[0] ?? '');
  const canMove = b.can_change && !(b.deposit_status === 'pago' && b.late_notice);
  const picked = time != null && publicSlots(b, day, b.duration_min, b.travel_min).includes(time) ? time : null;

  const cancelText =
    b.deposit_status === 'pago'
      ? b.late_notice
        ? `Falta menos de ${b.refund_notice_hours}h, então o sinal de ${brl(b.deposit_cents)} não é devolvido.`
        : `Você avisou ${b.refund_notice_hours > 0 ? `com mais de ${b.refund_notice_hours}h` : 'antes do horário'}, então ${first} devolve o sinal de ${brl(b.deposit_cents)}.`
      : 'O horário fica livre para outra pessoa.';

  const headline = off
    ? 'Horário desmarcado'
    : over
      ? `${b.client}, obrigada pela visita`
      : b.status === 'confirmado' || b.status === 'chegou'
        ? `${b.client}, está confirmado`
        : b.awaits_owner
          ? `${b.client}, seu pedido chegou`
          : `${b.client}, você vem?`;

  return (
    <PaintProvider value={paintFor(site?.color)}>
      <PublicScreen
        title={`Seu horário em ${b.business}`}
        header={<PublicHero name={b.business} avatar={siteImage(site?.avatar_path)} />}
        footer={
          b.can_change && b.status === 'agendado' && !b.awaits_owner && !moving ? (
            <Button
              label={busy === 'confirmar' ? 'Confirmando…' : 'Confirmar que eu vou'}
              disabled={!!busy}
              onPress={() => run('confirmar', () => confirmMyBooking(b.id), 'Confirmado. Até lá!')}
            />
          ) : undefined
        }
      >
        <View style={{ gap: 10 }}>
          <Text style={T.display}>{headline}</Text>
          {b.awaits_owner && b.can_change ? <Text style={T.body}>{first} confirma com você em breve. O horário já está guardado.</Text> : null}
          {ok ? <Text role="status" style={[T.body, { color: C.ok.fg, fontWeight: '600' }]}>{ok}</Text> : null}
          {err ? <Text role="alert" style={[T.body, { color: C.bad.fg }]}>{err}</Text> : null}
        </View>

        <Card style={{ gap: 12 }}>
          <View style={{ gap: 2 }}>
            <Text style={[T.title, { fontSize: 22, lineHeight: 28 }, off && { textDecorationLine: 'line-through', color: C.muted }]}>
              {longDay(b.date)}, às {hhmm(b.start_min)}
            </Text>
            <Text style={T.body}>{services}, {inMinutes(b.duration_min)}</Text>
            {b.place === 'domicilio' ? <Text style={T.sub}>Atendimento na sua casa</Text> : b.address ? <Text style={T.sub}>{b.address}</Text> : null}
          </View>
          <SumLine bold label={b.price_state === 'combinado' ? 'Valor final combinado' : 'Total'} value={fromBrl(b.total_cents, b.price_state === 'aberto')} />
          {b.price_state === 'aberto' ? <Text style={T.sub}>{first} combina o valor final com você.{b.deposit_cents > 0 ? ' O sinal não muda.' : ''}</Text> : null}
          {b.price_state === 'combinado' && b.deposit_status === 'pago' && !off && !over ? (
            <SumLine label="Para pagar no dia" value={brl(Math.max(0, b.total_cents - b.deposit_cents))} />
          ) : null}
          {b.deposit_status === 'pago' && !off ? <Status label={`Sinal de ${brl(b.deposit_cents)} pago`} tone="ok" /> : null}
          {b.deposit_status === 'pago' && off ? <Status label={`${first} vai devolver o sinal de ${brl(b.deposit_cents)}`} tone="warn" /> : null}
          {b.deposit_status === 'devolvido' ? <Status label="Sinal devolvido" tone="ok" /> : null}
        </Card>

        {b.deposit_status === 'aguardando' && b.can_change ? (
          <Card style={{ gap: 10 }}>
            <Text style={T.title}>Falta o sinal de {brl(b.deposit_cents)}</Text>
            <Text style={T.sub}>Ele garante o horário e é descontado no dia.</Text>
            {b.pix_key ? (
              <>
                <Text selectable style={T.body}>Chave Pix: {b.pix_key}</Text>
                {Platform.OS === 'web' ? (
                  <Button
                    small
                    kind="secondary"
                    label={copied ? 'Copiada' : 'Copiar chave Pix'}
                    onPress={() => {
                      navigator.clipboard?.writeText(b.pix_key!).then(() => setCopied(true)).catch(() => undefined);
                    }}
                  />
                ) : null}
              </>
            ) : (
              <Text style={T.sub}>{first} manda a chave Pix pelo WhatsApp.</Text>
            )}
            <DepositClaim id={b.id} first={first} whatsapp={b.whatsapp} />
          </Card>
        ) : null}

        {moving ? (
          <Section title="Escolha o novo horário">
            <SlotPicker
              source={b}
              durationMin={b.duration_min}
              travelMin={b.travel_min}
              date={day}
              onDate={(d) => {
                setDate(d);
                setTime(null);
              }}
              time={picked}
              onTime={setTime}
            />
            <Button
              label={busy === 'trocar' ? 'Trocando…' : picked == null ? 'Escolha uma hora' : `Trocar para ${longDay(day)}, ${hhmm(picked)}`}
              disabled={picked == null || !!busy}
              onPress={() => picked != null && run('trocar', () => moveMyBooking(b.id, day, picked), 'Horário trocado.')}
            />
            <Button kind="ghost" label="Deixar como está" onPress={() => setMoving(false)} />
          </Section>
        ) : null}

        {!off && !over && !moving ? (
          <List>
            <Row first left={<IconBox name="cal" />} title="Colocar no Google Agenda" onPress={() => Linking.openURL(googleEventUrl(event))} />
            {Platform.OS === 'web' ? <Row left={<IconBox name="bell" />} title="Colocar na agenda do celular" sub="Com lembrete 2 horas antes" onPress={addToPhone} /> : null}
            {b.address ? <Row left={<IconBox name="pin" />} title="Como chegar" sub={b.address} onPress={() => Linking.openURL(directionsUrl(b.address!))} /> : null}
            {talk ? <Row left={<IconBox name="wa" />} title={`Falar com ${first}`} onPress={talk} /> : null}
          </List>
        ) : null}

        <Side>
        {b.can_change && !moving ? (
          <View style={{ gap: 8 }}>
            {canMove ? (
              <Button
                kind="secondary"
                label="Trocar dia ou hora"
                onPress={() => {
                  setMoving(true);
                  setErr('');
                  setOk('');
                }}
              />
            ) : (
              <Text style={T.sub}>Como o sinal já foi pago e falta pouco tempo, combine a troca direto com {first}.</Text>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={!!busy}
              onPress={() => confirmAction('Desmarcar o horário?', cancelText, 'Desmarcar', () => run('desmarcar', () => cancelMyBooking(b.id), ''))}
              style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.bad.fg }}>{busy === 'desmarcar' ? 'Desmarcando…' : 'Não vou poder ir'}</Text>
            </Pressable>
          </View>
        ) : null}
        </Side>

        {(off || over) && b.slug ? <Button label="Marcar outro horário" onPress={() => Linking.openURL(publicLinkUrl(b.slug!))} /> : null}
        {off && talk ? <Button kind="secondary" icon="wa" label={`Falar com ${first}`} onPress={talk} /> : null}
      </PublicScreen>
    </PaintProvider>
  );
}
