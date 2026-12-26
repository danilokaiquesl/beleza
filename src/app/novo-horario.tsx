import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { noticeText, suggestedDeposit, sumServices } from '@/domain/booking';
import { plural } from '@/domain/clients';
import { couponDiscount, couponLabel, couponProblem, couponState } from '@/domain/coupons';
import { addDays, dayMonth, formatDateBR, hhmm, inMinutes, nowMin, today } from '@/domain/dates';
import { brl, parseBRL } from '@/domain/money';
import { freeSlots } from '@/domain/slots';
import { phoneKey } from '@/domain/publicBooking';
import { isPast, readFutureDay, readStart, slotWarnings } from '@/domain/special';
import { fromBrl, pricesOf, priceWith } from '@/domain/prices';
import type { Place } from '@/domain/types';
import { useSpecials } from '@/lib/special';
import { uid, useMimo } from '@/store/useMimo';
import { FinalPriceFields, useFinalFields } from '@/ui/FinalPrices';
import { Button, Card, Field, Option, Page, Pill, Section, Segmented, SumLine, st } from '@/ui/kit';
import { ClientPicker, LabeledTime, NextDays, ServicePicker, SlotPills } from '@/ui/pickers';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

const TRAVEL = [15, 30, 45, 60];
const FEES = [0, 1000, 2000, 3000];

export default function NovoHorario() {
  const params = useLocalSearchParams<{ date?: string; clientId?: string; pedido?: string; start?: string }>();
  const { clients, services, appointments, blocks, settings, book, saveClient, coupons, couponUses, applyCoupon } = useMimo();
  // veio de um pedido de horário especial: tudo já preenchido, e ela muda o que combinou
  const [req] = useState(() => useSpecials.getState().items.find((r) => r.id === params.pedido && r.status === 'aberto'));

  const [clientId, setClientId] = useState(() => {
    if (!req) return params.clientId ?? '';
    const same = clients.filter((c) => phoneKey(c.phone) === phoneKey(req.phone));
    return (same.find((c) => c.active) ?? same[0])?.id ?? '';
  });
  // quem pediu ainda não é cliente: o cadastro nasce só ao marcar
  const [guest, setGuest] = useState(!!req && !clientId);
  const [serviceIds, setServiceIds] = useState<string[]>(() => services.filter((s) => s.active && req?.service_ids.includes(s.id)).map((s) => s.id));
  const [place, setPlace] = useState<Place>(() => req?.place ?? (useMimo.getState().settings.worksAt === 'domicilio' ? 'domicilio' : 'salao'));
  const [travelMin, setTravelMin] = useState(30);
  const [feeCents, setFeeCents] = useState(0);
  const [feeOther, setFeeOther] = useState('');
  const [address, setAddress] = useState(req?.address ?? '');
  const [date, setDate] = useState(req?.date ?? params.date ?? today());
  // clicou num horário vazio da agenda do computador: ele já vem escolhido quando couber
  const [wish, setWish] = useState<number | null>(params.start ? Number(params.start) : null);
  const [startMin, setStartMin] = useState<number | null>(wish);
  // hora livre, fora dos horários que a agenda sugere
  const [custom, setCustom] = useState(!!req);
  const [dayText, setDayText] = useState(formatDateBR(date));
  const [timeText, setTimeText] = useState(req ? hhmm(req.start_min) : '');
  const [couponId, setCouponId] = useState('');
  const [withDeposit, setWithDeposit] = useState(false);
  const [notes, setNotes] = useState(req?.notes ?? '');

  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const { priceCents, durationMin } = sumServices(chosen);
  const fee = place === 'domicilio' ? (feeOther ? parseBRL(feeOther) ?? 0 : feeCents) : 0;
  const coupon = coupons.find((c) => c.id === couponId);
  // "a partir de": ela já pode dizer o valor final, ou deixar para combinar depois
  const fields = useFinalFields(pricesOf(chosen), true);
  const loose = fields.prices.some((p) => fields.finals?.[p.serviceId] === undefined);
  const priced = priceWith(priceCents, fields.prices, fields.finals ?? {});
  const charged = priced.servicesCents - priced.discountCents;
  const off = coupon ? couponDiscount(coupon, charged) : 0;
  const total = charged + fee - off;
  // o sinal é sempre sobre o mínimo
  const deposit = withDeposit ? Math.min(total, suggestedDeposit(priceCents + fee - (coupon ? couponDiscount(coupon, priceCents) : 0), settings)) : 0;

  const offers = coupons.filter((c) => couponState(c, couponUses, appointments, today()) === 'ativo');
  const warn = coupon && clientId ? couponProblem(coupon, clientId, couponUses, appointments, today()) : null;

  const slots = useMemo(
    () =>
      durationMin > 0
        ? freeSlots({
            date,
            durationMin,
            place,
            travelMin,
            settings,
            appointments,
            blocks,
            notBeforeMin: date === today() ? nowMin() : undefined,
          })
        : [],
    [date, durationMin, place, travelMin, settings, appointments, blocks],
  );

  const client = clients.find((c) => c.id === clientId);
  const customDay = readFutureDay(dayText, today());
  const start = custom ? readStart(timeText) : startMin;
  const past = custom && !!customDay && start != null && isPast(customDay, start, today(), nowMin());
  const ready =
    (!!client || guest) && chosen.length > 0 && !!fields.finals && start != null && (custom ? !!customDay && !past : slots.includes(start));
  const warnings =
    custom && customDay && start != null && durationMin > 0 && !past
      ? slotWarnings({
          date: customDay,
          startMin: start,
          durationMin,
          place,
          travelMin,
          settings,
          appointments,
          blocks,
          name: (id) => clients.find((c) => c.id === id)?.name ?? 'outra cliente',
        })
      : [];

  const pickDay = (d: string) => {
    setDate(d);
    setDayText(formatDateBR(d));
    setStartMin(null);
    setWish(null);
  };
  const toggleCustom = () => {
    if (!custom && startMin != null) setTimeText(hhmm(startMin));
    // de volta à agenda: a data digitada pode estar além dos dias da fila
    if (custom) pickDay(customDay && customDay <= addDays(today(), 29) ? customDay : today());
    setCustom(!custom);
  };

  const toggle = (id: string) => {
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setStartMin(wish);
  };

  const save = async () => {
    if (!ready || start == null) return;
    let who = clientId;
    if (!client && req) {
      who = uid();
      saveClient({ id: who, name: req.client_name, phone: req.phone, createdAt: today(), active: true });
    }
    const a = book({
      clientId: who,
      serviceIds,
      date: custom ? customDay! : date,
      startMin: start,
      durationMin,
      place,
      address: place === 'domicilio' ? address : undefined,
      travelMin: place === 'domicilio' ? travelMin : 0,
      ...priced,
      travelFeeCents: fee,
      depositCents: deposit,
      depositStatus: deposit > 0 ? 'aguardando' : 'sem_sinal',
      notes: notes || undefined,
    });
    if (coupon) applyCoupon(coupon.id, a.id);
    router.replace(`/atendimento/${a.id}`);
    toast('Horário marcado');
    if (req && !(await useSpecials.getState().setStatus(req.id, 'marcado'))) {
      toast('Horário marcado, mas o pedido continua no Hoje. Confira a internet.');
    }
  };

  return (
    <Page draft
      footer={
        <>
          <SumLine label={chosen.length ? `${plural(chosen.length, 'serviço', 'serviços')} · ${inMinutes(durationMin)}` : 'Nenhum serviço'} value={fromBrl(total, loose)} bold />
          {coupon && off > 0 ? <Text style={T.sub}>Já com {brl(off)} de desconto do cupom {coupon.code}</Text> : null}
          {deposit > 0 ? <Text style={T.sub}>Sinal de {settings.depositPercent}%: {brl(deposit)}, descontado no final</Text> : null}
          <Button label={ready ? `Marcar ${dayMonth(custom ? customDay! : date)} às ${hhmm(start!)}` : 'Escolha cliente, serviço e horário'} onPress={save} disabled={!ready} />
        </>
      }
    >
      <View style={{ gap: 28 }}>
        {guest && req ? (
          <Section title="Cliente" link="Escolher outra" onLink={() => setGuest(false)}>
            <Option label={req.client_name} sub={`${req.phone}, entra no seu cadastro ao marcar`} selected onPress={() => undefined} />
          </Section>
        ) : (
          <ClientPicker clientId={clientId} onChange={setClientId} />
        )}
        <ServicePicker serviceIds={serviceIds} onToggle={toggle} />
        <FinalPriceFields fields={fields} />

        <Section title="Onde">
          <Segmented<Place>
            value={place}
            onChange={(p) => {
              setPlace(p);
              setStartMin(wish);
            }}
            options={[
              { value: 'salao', label: 'No espaço' },
              { value: 'domicilio', label: 'Domicílio' },
            ]}
          />
          {place === 'domicilio' ? (
            <Card style={{ gap: 14 }}>
              <Field label="Endereço" value={address} onChangeText={setAddress} placeholder="Rua, número, bairro" />
              <Text style={T.label}>Tempo de ida (a volta conta igual)</Text>
              <View style={st.wrap}>
                {TRAVEL.map((m) => (
                  <Pill key={m} label={`${m} min`} selected={travelMin === m} onPress={() => { setTravelMin(m); setStartMin(wish); }} />
                ))}
              </View>
              <Text style={T.label}>Taxa de deslocamento</Text>
              <View style={st.wrap}>
                {FEES.map((f) => (
                  <Pill key={f} label={f ? brl(f) : 'Sem taxa'} selected={!feeOther && feeCents === f} onPress={() => { setFeeCents(f); setFeeOther(''); }} />
                ))}
              </View>
              <Field label="Outro valor" value={feeOther} onChangeText={setFeeOther} placeholder="R$ 0,00" keyboardType="decimal-pad" />
            </Card>
          ) : null}
        </Section>

        <Section title="Dia">
          <NextDays date={custom ? (customDay ?? '') : date} onChange={pickDay} />
          {custom ? (
            <Field
              label="Ou digite a data"
              value={dayText}
              onChangeText={setDayText}
              placeholder="dd/mm"
              keyboardType="numbers-and-punctuation"
              error={customDay ? undefined : 'Use dia/mês, como 18/12.'}
            />
          ) : null}
        </Section>

        <Section title="Horário" link={custom ? 'Ver horários livres' : 'Outro horário'} onLink={toggleCustom}>
          {custom ? (
            <>
              <LabeledTime label="Começa às" value={timeText} onChange={setTimeText} />
              {past ? <Text style={[T.sub, { color: C.bad.fg }]}>Esse horário já passou.</Text> : null}
              {warnings.length ? (
                <Card style={{ gap: 6 }}>
                  {warnings.map((w) => <Text key={w} style={T.body}>{w}</Text>)}
                  <Text style={T.sub}>Dá para marcar mesmo assim.</Text>
                </Card>
              ) : null}
            </>
          ) : durationMin === 0 ? (
            <Text style={T.sub}>Escolha os serviços para ver os horários que cabem.</Text>
          ) : (
            <SlotPills slots={slots} value={startMin} onChange={(m) => { setStartMin(m); setWish(null); }} durationMin={durationMin} />
          )}
        </Section>

        {offers.length ? (
          <Section title="Cupom">
            <View style={st.wrap}>
              <Pill label="Sem cupom" selected={!coupon} onPress={() => setCouponId('')} />
              {offers.map((c) => (
                <Pill key={c.id} label={`${c.code}, ${couponLabel(c)}`} selected={c.id === couponId} onPress={() => setCouponId(c.id)} />
              ))}
            </View>
            {warn ? <Text style={T.sub}>{warn} Dá para usar mesmo assim.</Text> : null}
          </Section>
        ) : null}

        <Section title="Sinal">
          <Segmented<'nao' | 'sim'>
            value={withDeposit ? 'sim' : 'nao'}
            onChange={(v) => setWithDeposit(v === 'sim')}
            options={[
              { value: 'nao', label: 'Sem sinal' },
              { value: 'sim', label: `Pedir ${settings.depositPercent}%` },
            ]}
          />
          <Text style={T.sub}>
            Desmarcando {noticeText(settings.refundNoticeHours)}, o sinal é devolvido.
          </Text>
        </Section>

        <Field label="Observações" value={notes} onChangeText={setNotes} placeholder="Ex.: noiva, evento às 16h" multiline />
      </View>
    </Page>
  );
}
