import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, View } from 'react-native';

import { hhmm, inMinutes, longDay } from '@/domain/dates';
import { brl, percentOf } from '@/domain/money';
import {
  bookableDays,
  bookingError,
  formatPhone,
  isValidPhone,
  kmTravel,
  offersHome,
  publicSlots,
  type BookingResult,
  type PublicPage,
} from '@/domain/publicBooking';
import {
  addressKey,
  addressProblem,
  billableKm,
  EMPTY_ADDRESS,
  formatAddress,
  formatKm,
  kmFeeCents,
  kmTravelMin,
  straightKm,
  type HomeAddress,
} from '@/domain/travel';
import { normalizeCode } from '@/domain/vouchers';
import { fetchBookingPage, fetchBookingPhotos, fetchMyBooking, myBookingUrl, requestBooking } from '@/lib/booking';
import { drivingKm, geocodeAddress } from '@/lib/geo';
import { AddressForm } from '@/ui/AddressForm';
import { Icon } from '@/ui/Icon';
import { Button, Card, Field, Option, Pill, Section, Segmented, st } from '@/ui/kit';
import { PublicHero, PublicScreen, PublicState } from '@/ui/public';
import { SlotPicker } from '@/ui/SlotPicker';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Link público de agendamento (o que a cliente vê). Sem login: lê tudo pela
// função booking_page e pede o horário pela request_booking, que confere de
// novo no banco.

export default function AgendarCliente() {
  const { slug = '', vale, servico } = useLocalSearchParams<{ slug: string; vale?: string; servico?: string }>();
  // veio da página do presente: o serviço já vem marcado e o código vai no pedido
  const gift = vale ? normalizeCode(String(vale)) : '';
  const [gallery, setGallery] = useState<string[]>([]);
  const [page, setPage] = useState<PublicPage | null | undefined>(undefined);
  const [loadErr, setLoadErr] = useState(false);

  const [sel, setSel] = useState<string[]>(servico ? [String(servico)] : []);
  const [place, setPlace] = useState<'salao' | 'domicilio'>('salao');
  const [zoneId, setZoneId] = useState<string>('');
  const [addr, setAddr] = useState<HomeAddress>(EMPTY_ADDRESS);
  // cálculo do deslocamento por km para o endereço (key = endereço usado)
  const [quote, setQuote] = useState<{ key: string; lat: number; lng: number; road: number | null; km: number } | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteErr, setQuoteErr] = useState('');
  const [picked, setDate] = useState('');
  const [startMin, setStartMin] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [marketing, setMarketing] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [healthOn, setHealthOn] = useState(false);
  const [health, setHealth] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<BookingResult | null>(null);
  // a página do horário só existe depois da migração 0008: pergunta antes de oferecer
  const [hasPage, setHasPage] = useState(false);

  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchBookingPage(String(slug))
      .then((p) => {
        if (!alive) return;
        setPage(p);
        setLoadErr(false);
      })
      .catch(() => alive && setLoadErr(true));
    return () => {
      alive = false;
    };
  }, [slug, reload]);
  useEffect(() => {
    let alive = true;
    fetchBookingPhotos(String(slug)).then((u) => alive && setGallery(u)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [slug]);
  const load = () => {
    setLoadErr(false);
    setReload((n) => n + 1);
  };

  const days = page ? bookableDays(page) : [];
  // dia escolhido, ou o primeiro aberto
  const date = picked && days.includes(picked) ? picked : (days[0] ?? '');

  const chosen = page?.services.filter((s) => sel.includes(s.id)) ?? [];
  const price = chosen.reduce((a, s) => a + s.price_cents, 0);
  const min = chosen.reduce((a, s) => a + s.duration_min, 0);
  const home = page ? offersHome(page) : false;
  const km = page ? kmTravel(page) : null;
  const zones = home && !km && page ? page.zones : [];
  const zone = place === 'domicilio' && !km ? zones.find((z) => z.id === zoneId) : undefined;
  // por km: só vale o cálculo feito para o endereço que está escrito agora
  const q = place === 'domicilio' && km && quote && quote.key === addressKey(addr) ? quote : null;
  const kmRule = km ? { perKmCents: km.per_km_cents, minFeeCents: km.min_fee_cents, roundTrip: km.round_trip, maxKm: km.max_km } : null;
  const travel = q ? kmTravelMin(q.km) : (zone?.travel_min ?? 0);
  const fee = q && kmRule ? kmFeeCents(q.km, kmRule) : (zone?.fee_cents ?? 0);
  const placeReady = place === 'salao' || (km ? !!q : !!zone);
  const total = price + fee;
  const deposit = page?.deposit_percent ? percentOf(total, page.deposit_percent) : 0;

  const slots = page && date && min > 0 && placeReady ? publicSlots(page, date, min, travel) : [];
  const time = startMin != null && slots.includes(startMin) ? startMin : null;

  if (loadErr) return <PublicState title="Não deu para abrir a agenda" text="Confira a internet e tente de novo." onRetry={load} />;
  if (page === undefined) return <PublicState />;
  if (!page) return <PublicState title="Este link não está aberto" text="Fale com a profissional pelo WhatsApp ou Instagram para marcar." />;

  const owner = page.owner_name || page.name;
  const first = owner.split(' ')[0];

  const toggle = (id: string) => {
    setSel((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    setErr('');
  };

  async function calcTravel() {
    if (!km || !kmRule) return;
    const problem = addressProblem(addr);
    if (problem) return setQuoteErr(problem);
    setQuoteErr('');
    setQuoting(true);
    try {
      const key = addressKey(addr);
      const spot = await geocodeAddress(addr);
      if (!spot) return setQuoteErr('Não achamos esse endereço no mapa. Confira o CEP, a rua e a cidade.');
      const road = await drivingKm(km.base, spot);
      const dist = billableKm(straightKm(km.base, spot), road);
      if (dist > km.max_km) {
        setQuote(null);
        return setQuoteErr(`Fica a ${formatKm(dist)}, fora da área de atendimento em casa (até ${km.max_km} km). Fale com ${first} pelo WhatsApp.`);
      }
      setQuote({ key, lat: spot.lat, lng: spot.lng, road, km: dist });
      setStartMin(null);
    } catch {
      setQuoteErr('Não deu para calcular agora. Confira a internet e tente de novo.');
    } finally {
      setQuoting(false);
    }
  }

  async function send() {
    if (!page) return;
    if (!chosen.length) return setErr('Escolha pelo menos um serviço.');
    if (place === 'domicilio') {
      if (!km && !zone) return setErr('Escolha a sua região.');
      const problem = addressProblem(addr);
      if (problem) return setErr(problem);
      if (km && !q) return setErr('Toque em "Calcular deslocamento" antes de pedir o horário.');
    }
    if (time == null) return setErr('Escolha um horário livre.');
    if (name.trim().length < 2) return setErr('Escreva seu nome.');
    if (!isValidPhone(phone)) return setErr('Confira o WhatsApp com DDD.');
    if (healthOn && !health.trim()) return setErr('Conte a alergia ou desligue essa opção.');
    setErr('');
    setSending(true);
    try {
      const r = await requestBooking({
        slug: String(slug),
        serviceIds: sel,
        date,
        startMin: time,
        place,
        zoneId: zone?.id,
        address: place === 'domicilio' ? formatAddress(addr) : undefined,
        ...(place === 'domicilio' && q && { lat: q.lat, lng: q.lng, km: q.road }),
        name: name.trim(),
        phone,
        marketing,
        photos,
        health: healthOn ? health.trim() : undefined,
        notes: [gift && `Vale-mimo ${gift}`, notes.trim()].filter(Boolean).join('\n') || undefined,
      });
      setDone(r);
      fetchMyBooking(r.id).then((m) => setHasPage(!!m)).catch(() => undefined);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(bookingError(msg));
      if (/horario_/.test(msg)) {
        setStartMin(null);
        load(); // traz a agenda atualizada
      }
    } finally {
      setSending(false);
    }
  }

  const header = (
    <PublicHero
      name={page.name}
      about={page.about}
      address={page.address}
      left={
        router.canGoBack() ? (
          <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={10} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 }}>
            <Icon name="back" size={18} color={C.onWine2} />
            <Text style={{ fontSize: 14, color: C.onWine2 }}>Voltar</Text>
          </Pressable>
        ) : undefined
      }
    />
  );

  if (done) {
    return (
      <PublicScreen title={`Agendar com ${page.name}`} header={header}>
        <View style={{ gap: 8 }}>
          <Text style={T.display}>{done.deposit_cents > 0 ? 'Falta só o sinal' : 'Pedido enviado'}</Text>
          <Text style={T.body}>
            {done.deposit_cents > 0 ? `Assim que o Pix cair, ${first} confirma com você.` : `${first} confirma com você em breve.`}
          </Text>
        </View>
        <Card style={{ gap: 4 }}>
          <Text style={[T.title, { fontSize: 22, lineHeight: 28 }]}>{longDay(done.date)}, às {hhmm(done.start_min)}</Text>
          <Text style={T.body}>{chosen.map((x) => x.name).join(' + ')}, {inMinutes(done.duration_min)}</Text>
          <Text style={T.body}>Total {brl(done.total_cents)}{gift ? `, com o vale ${gift}` : ''}</Text>
        </Card>
        {done.deposit_cents > 0 ? (
          <Card style={{ gap: 10 }}>
            <Text style={T.title}>Sinal de {brl(done.deposit_cents)} por Pix</Text>
            {done.pix_key ? (
              <>
                <Text selectable style={T.body}>Chave Pix: {done.pix_key}</Text>
                {Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard ? (
                  <Button small kind="secondary" label="Copiar chave Pix" onPress={() => navigator.clipboard.writeText(done.pix_key!)} />
                ) : null}
              </>
            ) : (
              <Text style={T.sub}>{first} manda a chave Pix pelo WhatsApp.</Text>
            )}
            <Text style={T.sub}>O valor é descontado no dia. Desmarcando com {done.refund_notice_hours}h de antecedência, ele é devolvido.</Text>
          </Card>
        ) : null}
        {hasPage ? (
          <View style={{ gap: 8 }}>
            <Button label="Ver meu horário" onPress={() => Linking.openURL(myBookingUrl(done.id))} />
            <Text style={T.sub}>Nessa página você põe na agenda do celular, troca ou desmarca. Guarde o link.</Text>
          </View>
        ) : null}
      </PublicScreen>
    );
  }

  return (
    <PublicScreen
      title={`Agendar com ${page.name}`}
      header={header}
      footer={
        <>
          {err ? <Text role="alert" style={{ color: C.bad.fg, fontSize: 14 }}>{err}</Text> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={T.sub}>{fee ? 'Total com deslocamento' : 'Total'}{min ? `, ${inMinutes(min)}` : ''}</Text>
              <Text style={[T.title, { fontSize: 21 }]}>{brl(total)}</Text>
            </View>
            <Button label={sending ? 'Enviando…' : deposit > 0 ? 'Reservar e pagar sinal' : 'Pedir horário'} onPress={send} disabled={sending} />
          </View>
        </>
      }
    >
          {gift ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon name="gift" size={22} color={C.lipText} />
              <Text style={[T.body, { flex: 1 }]}>Seu vale {gift} vai junto com o pedido.</Text>
            </Card>
          ) : null}
          {gallery.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }} style={{ marginHorizontal: -20, paddingHorizontal: 20 }}>
              {gallery.map((u, i) => (
                <Image key={u} source={{ uri: u }} accessibilityLabel={`Trabalho ${i + 1} de ${page.name}`} style={{ width: 150, height: 188, borderRadius: 18, backgroundColor: C.soft }} />
              ))}
            </ScrollView>
          ) : null}
          <View style={{ gap: 12 }}>
            <View style={st.secH}>
              <Text style={T.title}>Escolha os serviços</Text>
              <Text style={T.sub}>{chosen.length ? `${chosen.length} · ${inMinutes(min)}` : 'nenhum marcado'}</Text>
            </View>
            <Text style={T.sub}>Pode marcar mais de um. O tempo e o valor somam sozinhos.</Text>
            {page.services.length === 0 ? <Text style={T.sub}>Nenhum serviço aberto no link agora.</Text> : null}
            {page.services.map((v) => (
              <Option
                key={v.id}
                multi
                label={v.name}
                sub={`${inMinutes(v.duration_min)} · ${brl(v.price_cents)}`}
                selected={sel.includes(v.id)}
                onPress={() => toggle(v.id)}
              />
            ))}
          </View>

          {home ? (
            <View style={{ gap: 12 }}>
              <Text style={T.title}>Onde</Text>
              <Segmented<'salao' | 'domicilio'>
                value={place}
                onChange={(p) => {
                  setPlace(p);
                  setErr('');
                }}
                options={[
                  { value: 'salao', label: 'No espaço' },
                  { value: 'domicilio', label: 'Na minha casa' },
                ]}
              />
              {place === 'domicilio' ? (
                <>
                  {!km ? (
                    <>
                      <Text style={T.label}>Sua região</Text>
                      <View style={st.wrap}>
                        {zones.map((z) => (
                          <Pill
                            key={z.id}
                            label={`${z.name}${z.fee_cents ? ` · +${brl(z.fee_cents)}` : ''}`}
                            selected={zoneId === z.id}
                            onPress={() => setZoneId(z.id)}
                          />
                        ))}
                      </View>
                      <Text style={T.sub}>Não achou sua região? Fale com {first} pelo WhatsApp.</Text>
                    </>
                  ) : null}
                  <Text style={T.label}>Seu endereço</Text>
                  <AddressForm
                    value={addr}
                    onChange={(a) => {
                      setAddr(a);
                      setQuoteErr('');
                    }}
                  />
                  {km && kmRule ? (
                    <Card style={{ gap: 8 }}>
                      {q ? (
                        <>
                          <Text style={T.sub}>Deslocamento</Text>
                          <Text style={{ fontSize: 20, fontWeight: '600', color: C.ink }}>+{brl(fee)}</Text>
                          <Text style={T.sub}>
                            {formatKm(q.km)} do espaço até você{km.round_trip ? ', cobrando ida e volta' : ''} · {brl(km.per_km_cents)} por km
                            {fee === km.min_fee_cents && km.min_fee_cents > 0 ? ` (taxa mínima ${brl(km.min_fee_cents)})` : ''}.
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text style={T.body}>A taxa de deslocamento é calculada pela distância até o seu endereço.</Text>
                          <Text style={T.sub}>
                            {brl(km.per_km_cents)} por km{km.round_trip ? ', ida e volta' : ''}
                            {km.min_fee_cents > 0 ? ` · mínimo ${brl(km.min_fee_cents)}` : ''} · até {km.max_km} km.
                          </Text>
                        </>
                      )}
                      {quoteErr ? (
                        <Text role="alert" style={{ color: C.bad.fg, fontSize: 14 }}>
                          {quoteErr}
                        </Text>
                      ) : null}
                      {!q ? (
<Button small label={quoting ? 'Calculando…' : 'Calcular deslocamento'} onPress={calcTravel} disabled={quoting} />
                      ) : null}
                    </Card>
                  ) : null}
                </>
              ) : null}
            </View>
          ) : null}

          <Section title="Horários livres">
            <SlotPicker
              source={page}
              durationMin={min}
              travelMin={travel}
              date={date}
              onDate={setDate}
              time={time}
              onTime={(m) => {
                setStartMin(m);
                setErr('');
              }}
              hold={
                min === 0
                  ? 'Escolha um serviço para ver os horários.'
                  : !placeReady
                    ? km
                      ? 'Calcule o deslocamento para ver os horários.'
                      : 'Escolha a sua região para ver os horários.'
                    : undefined
              }
            />
          </Section>

          <View style={{ gap: 12 }}>
            <Text style={T.title}>Seus dados</Text>
            <Field label="Nome" value={name} onChangeText={setName} placeholder="Como você se chama?" autoComplete="name" />
            <Field
              label="WhatsApp"
              value={phone}
              onChangeText={(t) => setPhone(formatPhone(t))}
              placeholder="(11) 90000-0000"
              keyboardType="phone-pad"
              autoComplete="tel"
            />
            <Field label="Quer contar algo? (opcional)" value={notes} onChangeText={setNotes} placeholder="Ex.: é para um casamento às 16h" multiline maxLength={500} />
          </View>

          <View style={{ gap: 12 }}>
            <Text style={T.title}>Suas escolhas</Text>
            <Text style={T.sub}>Tudo começa desligado. Você pode mudar quando quiser falando com {first}.</Text>
            <Option multi label="Quero receber promoções e novidades pelo WhatsApp" selected={marketing} onPress={() => setMarketing(!marketing)} />
            <Option multi label="Autorizo postar fotos do resultado nas redes" sub="Sem marcar você, a menos que peça" selected={photos} onPress={() => setPhotos(!photos)} />
            <Option
              multi
              label="Tenho alergia ou algo de saúde para avisar"
              sub="Dado sensível: só a profissional vê, e só guardamos se você marcar"
              selected={healthOn}
              onPress={() => setHealthOn(!healthOn)}
            />
            {healthOn ? <Field label="Qual?" value={health} onChangeText={setHealth} placeholder="Ex.: alergia a henna" maxLength={300} /> : null}
          </View>

          <Card style={{ flexDirection: 'row', gap: 12 }}>
            <Icon name="clock" size={18} color={C.ink2} />
            <Text style={[T.sub, { flex: 1, color: C.ink2 }]}>
              {deposit > 0
                ? `Para garantir o horário, o sinal é de ${brl(deposit)} (${page.deposit_percent}%) via Pix, descontado no dia. Cancelando com ${page.refund_notice_hours}h de antecedência, o sinal é devolvido.`
                : `Você paga no dia do atendimento. Se precisar desmarcar, avise com ${page.refund_notice_hours}h de antecedência.`}{' '}
              Seu nome e WhatsApp são usados só para este agendamento e ficam com {first}.
            </Text>
          </Card>
    </PublicScreen>
  );
}
