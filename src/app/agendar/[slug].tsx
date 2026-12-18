import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { dayMonth, hhmm, longDay, shortWeekday } from '@/domain/dates';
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
import { fetchBookingPage, requestBooking } from '@/lib/booking';
import { drivingKm, geocodeAddress } from '@/lib/geo';
import { AddressForm } from '@/ui/AddressForm';
import { Icon } from '@/ui/Icon';
import { Field, Option, Pill, Segmented } from '@/ui/kit';
import { C, MAX_W, T, WEB_BADGE_SPACE } from '@/ui/theme';

// Link público de agendamento (o que a cliente vê). Sem login: lê tudo pela
// função booking_page e pede o horário pela request_booking, que confere de
// novo no banco. Cores da marca da Milena, como no protótipo.

const B = {
  dark: '#1A1416',
  nude: '#E3B9A6',
  blush: '#F3D3C4',
  bg: '#FBF8F6',
};
const SERIF = Platform.select({ web: "'Instrument Serif', Georgia, 'Times New Roman', serif", ios: 'Georgia', default: 'serif' });

function dur(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export default function AgendarCliente() {
  const { slug = '' } = useLocalSearchParams<{ slug: string }>();
  const [page, setPage] = useState<PublicPage | null | undefined>(undefined);
  const [loadErr, setLoadErr] = useState(false);

  const [sel, setSel] = useState<string[]>([]);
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

  if (page === undefined && !loadErr) {
    return (
      <View style={[s.root, s.center]}>
        <ActivityIndicator color={B.dark} />
      </View>
    );
  }
  if (loadErr || !page) {
    return (
      <View style={[s.root, s.center, { padding: 24, gap: 12 }]}>
        <Stack.Screen options={{ title: 'Agendamento' }} />
        <Text style={[T.title, { textAlign: 'center' }]}>{loadErr ? 'Não deu para abrir a agenda' : 'Este link não está aberto'}</Text>
        <Text style={[T.sub, { textAlign: 'center' }]}>
          {loadErr ? 'Confira a internet e tente de novo.' : 'Fale com a profissional pelo WhatsApp ou Instagram para marcar.'}
        </Text>
        {loadErr ? <Pill label="Tentar de novo" onPress={load} /> : null}
      </View>
    );
  }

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
        notes: notes.trim() || undefined,
      });
      setDone(r);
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
    <View style={s.hero}>
      <View style={s.col}>
        {router.canGoBack() ? (
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
            <Text style={s.heroAddr}>‹ Voltar</Text>
          </Pressable>
        ) : null}
        <Text style={s.heroName}>{page.name}</Text>
        {page.about ? <Text style={s.heroSub}>{page.about}</Text> : null}
        {page.address ? (
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Icon name="pin" size={14} color="#B8A39A" />
            <Text style={s.heroAddr}>{page.address}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  if (done) {
    const svc = chosen.map((x) => x.name).join(' + ');
    return (
      <SafeAreaView edges={['top', 'bottom']} style={s.root}>
        <Stack.Screen options={{ title: `Agendar com ${page.name}` }} />
        <ScrollView>
          {header}
          <View style={[s.col, s.body]}>
            <View style={s.okIcon}>
              <Icon name="check" size={28} color={C.ok.fg} stroke={2.2} />
            </View>
            <Text style={[T.display, { fontSize: 26 }]}>{done.deposit_cents > 0 ? 'Falta só o sinal' : 'Pedido enviado'}</Text>
            <Text style={T.body}>
              {svc} · {longDay(done.date)} às {hhmm(done.start_min)} · {dur(done.duration_min)}. Total {brl(done.total_cents)}.
            </Text>
            {done.deposit_cents > 0 ? (
              <View style={s.card}>
                <Text style={T.sub}>Sinal via Pix (descontado no dia)</Text>
                <Text style={{ fontSize: 24, fontWeight: '600', color: C.ink }}>{brl(done.deposit_cents)}</Text>
                {done.pix_key ? (
                  <>
                    <Text style={T.sub}>Chave Pix</Text>
                    <Text selectable style={T.body}>{done.pix_key}</Text>
                    {Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard ? (
                      <Pill label="Copiar chave Pix" onPress={() => navigator.clipboard.writeText(done.pix_key!)} />
                    ) : null}
                  </>
                ) : (
                  <Text style={T.sub}>{first} manda a chave Pix pelo WhatsApp.</Text>
                )}
                <Text style={T.sub}>
                  Desmarcando com {done.refund_notice_hours}h de antecedência, o sinal é devolvido.
                </Text>
              </View>
            ) : null}
            <Text style={T.sub}>
              {done.deposit_cents > 0
                ? `Assim que o Pix cair, ${first} confirma pelo WhatsApp.`
                : `${first} confirma pelo WhatsApp em breve.`}
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={s.root}>
      <Stack.Screen options={{ title: `Agendar com ${page.name}` }} />
      <ScrollView keyboardShouldPersistTaps="handled">
        {header}
        <View style={[s.col, s.body]}>
          <View style={s.sec}>
            <View style={s.secH}>
              <Text style={T.title}>Escolha os serviços</Text>
              <Text style={T.sub}>{chosen.length ? `${chosen.length} · ${dur(min)}` : 'nenhum marcado'}</Text>
            </View>
            <Text style={T.sub}>Pode marcar mais de um. O tempo e o valor somam sozinhos.</Text>
            {page.services.length === 0 ? <Text style={T.sub}>Nenhum serviço aberto no link agora.</Text> : null}
            {page.services.map((v) => (
              <Option
                key={v.id}
                multi
                label={v.name}
                sub={`${dur(v.duration_min)} · ${brl(v.price_cents)}`}
                selected={sel.includes(v.id)}
                onPress={() => toggle(v.id)}
              />
            ))}
          </View>

          {home ? (
            <View style={s.sec}>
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
                      <View style={s.wrap}>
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
                    <View style={s.card}>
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
                        <Pressable
                          accessibilityRole="button"
                          onPress={calcTravel}
                          disabled={quoting}
                          style={({ pressed }) => [s.cta, { alignSelf: 'flex-start', opacity: quoting ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
                        >
                          {quoting ? <ActivityIndicator color="#fff" /> : <Text style={s.ctaT}>Calcular deslocamento</Text>}
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>
          ) : null}

          <View style={s.sec}>
            <Text style={T.title}>Horários livres</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {days.map((d) => (
                <Pill key={d} label={`${shortWeekday(d)} ${dayMonth(d)}`} selected={d === date} onPress={() => setDate(d)} />
              ))}
            </ScrollView>
            {days.length === 0 ? (
              <Text style={T.sub}>A agenda ainda não tem dias abertos.</Text>
            ) : min === 0 ? (
              <Text style={T.sub}>Escolha um serviço para ver os horários.</Text>
            ) : !placeReady ? (
              <Text style={T.sub}>{km ? 'Calcule o deslocamento para ver os horários.' : 'Escolha a sua região para ver os horários.'}</Text>
            ) : slots.length === 0 ? (
              <View style={s.card}>
                <Text style={T.body}>Não tem um espaço de {dur(min)} livre neste dia ({longDay(date)}). Veja outro dia.</Text>
              </View>
            ) : (
              <>
                <Text style={T.sub}>
                  Só aparecem horários com {dur(min)} livres{place === 'domicilio' ? ', mais o deslocamento' : ''}.
                </Text>
                <View style={s.wrap}>
                  {slots.map((m) => (
                    <Pill
                      key={m}
                      label={hhmm(m)}
                      selected={time === m}
                      onPress={() => {
                        setStartMin(m);
                        setErr('');
                      }}
                    />
                  ))}
                </View>
              </>
            )}
          </View>

          <View style={s.sec}>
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

          <View style={s.sec}>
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

          <View style={[s.card, { flexDirection: 'row', gap: 12 }]}>
            <Icon name="clock" size={18} color={C.ink2} />
            <Text style={[T.sub, { flex: 1, color: C.ink2 }]}>
              {deposit > 0
                ? `Para garantir o horário, o sinal é de ${brl(deposit)} (${page.deposit_percent}%) via Pix, descontado no dia. Cancelando com ${page.refund_notice_hours}h de antecedência, o sinal é devolvido.`
                : `Você paga no dia do atendimento. Se precisar desmarcar, avise com ${page.refund_notice_hours}h de antecedência.`}{' '}
              Seu nome e WhatsApp são usados só para este agendamento e ficam com {first}.
            </Text>
          </View>

          <Text style={[T.sub, { textAlign: 'center', fontSize: 12 }]}>
            Agendamento por <Text style={{ fontWeight: '700', color: C.ink }}>mimo<Text style={{ color: C.rose }}>.</Text></Text>
          </Text>
        </View>
      </ScrollView>

      <View style={[s.bar, { paddingBottom: 16 + WEB_BADGE_SPACE }]}>
        <View style={[s.col, { gap: 8 }]}>
          {err ? (
            <Text role="alert" style={{ color: C.bad.fg, fontSize: 14 }}>
              {err}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={T.sub}>
                {fee ? 'Total com deslocamento' : 'Total'} · {dur(min)}
              </Text>
              <Text style={{ fontSize: 19, fontWeight: '600', color: C.ink }}>{brl(total)}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={send}
              disabled={sending}
              style={({ pressed }) => [s.cta, { opacity: sending ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
            >
              {sending ? <ActivityIndicator color="#fff" /> : <Text style={s.ctaT}>{deposit > 0 ? 'Reservar e pagar sinal' : 'Pedir horário'}</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: B.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  col: { width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  hero: { backgroundColor: B.dark, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 22 },
  heroName: { fontFamily: SERIF, fontStyle: 'italic', fontSize: 34, lineHeight: 38, color: B.blush },
  heroSub: { fontSize: 13, color: '#D9C6BE', marginTop: 4 },
  heroAddr: { fontSize: 13, color: '#B8A39A' },
  body: { padding: 16, paddingTop: 20, paddingBottom: 32, gap: 28 },
  sec: { gap: 10 },
  secH: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { backgroundColor: C.surface, borderWidth: 1, borderColor: '#EDE6E2', borderRadius: 16, padding: 16, gap: 8 },
  okIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.ok.bg, alignItems: 'center', justifyContent: 'center' },
  bar: { backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line, padding: 16 },
  cta: { minHeight: 48, minWidth: 170, paddingHorizontal: 18, borderRadius: 12, backgroundColor: B.dark, alignItems: 'center', justifyContent: 'center' },
  ctaT: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
