import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Platform, Pressable, ScrollView, View } from 'react-native';

import { noticeText } from '@/domain/booking';
import { addDays, dayMonth, formatDateBR, hhmm, inMinutes, longDay, shortWeekday } from '@/domain/dates';
import { whatsappLink } from '@/domain/clients';
import { couponDiscount } from '@/domain/coupons';
import { brl, percentOf } from '@/domain/money';
import { fromBrl } from '@/domain/prices';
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
  type PublicService,
} from '@/domain/publicBooking';
import { CATEGORY_LABEL } from '@/domain/stories';
import { clientMessage, readFutureDay, readStart } from '@/domain/special';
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
import { hasHome, type PublicSite } from '@/domain/site';
import { fetchBookingPage, fetchBookingPhotos, fetchBookingSite, fetchMyBooking, fetchSpecialOpen, myBookingUrl, requestBooking, requestSpecial } from '@/lib/booking';
import { drivingKm, geocodeAddress } from '@/lib/geo';
import { AddressForm } from '@/ui/AddressForm';
import { Icon } from '@/ui/Icon';
import { asCoupon, CouponField, useCoupon } from '@/ui/CouponField';
import { DepositClaim } from '@/ui/DepositClaim';
import { useDesktop } from '@/ui/desktop';
import { Button, Card, Field, Option, OptionGrid, Pill, Section, Segmented, st, SumLine } from '@/ui/kit';
import { TextLink } from '@/ui/Legal';
import { MonthGrid } from '@/ui/MonthGrid';
import { PaintProvider, paintFor } from '@/ui/paint';
import { PublicHero, PublicScreen, PublicState } from '@/ui/public';
import { Mosaic, SiteHero, siteImage, SiteTitle, WhereAndWhen } from '@/ui/site';
import { SlotPicker } from '@/ui/SlotPicker';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Link público de agendamento (o que a cliente vê). Sem login: lê tudo pela
// função booking_page e pede o horário pela request_booking, que confere de
// novo no banco.
//
// Se a dona montou a página dela (capa, foto, redes...), o link abre na
// apresentação, com os serviços para marcar ali mesmo, e o botão leva ao resto do
// agendamento (?marcar=1). Sem isso, abre direto no agendamento.

/** O que já foi buscado: a apresentação abre o agendamento sem esperar de novo. */
const seen = new Map<string, { page?: PublicPage; gallery?: string[]; site?: PublicSite | null }>();
const keep = (slug: string, part: { page?: PublicPage; gallery?: string[]; site?: PublicSite | null }) => seen.set(slug, { ...seen.get(slug), ...part });

/** "A partir de R$ 140,00, 1h15" */
const priceLine = (v: PublicService) => `${fromBrl(v.price_cents, v.price_from).replace(/^a/, 'A')}, ${inMinutes(v.duration_min)}`;
/** O "R$" não se separa do número na quebra de linha. */
const noBreak = (t: string) => t.replace('R$ ', 'R$\u00a0');

export default function AgendarCliente() {
  const { slug = '' } = useLocalSearchParams<{ slug: string }>();
  const [site, setSite] = useState<PublicSite | null | undefined>(() => seen.get(String(slug))?.site);
  useEffect(() => {
    let alive = true;
    fetchBookingSite(String(slug)).catch(() => null).then((v) => {
      keep(String(slug), { site: v });
      if (alive) setSite(v);
    });
    return () => {
      alive = false;
    };
  }, [slug]);
  // as cores dela entram antes de a página aparecer, para não trocar de cor na frente da cliente
  if (site === undefined) return <PublicState />;
  return (
    <PaintProvider value={paintFor(site?.color)}>
      <Booking site={site} />
    </PaintProvider>
  );
}

function Booking({ site }: { site: PublicSite | null }) {
  const desktop = useDesktop();
  const { slug = '', vale, servico, cupom, marcar } = useLocalSearchParams<{ slug: string; vale?: string; servico?: string; cupom?: string; marcar?: string }>();
  const home = hasHome(site) ? site : null;
  // presente, cupom e serviço já escolhido vão direto para o agendamento
  const showHome = !marcar && !vale && !servico && !cupom ? home : null;
  // veio da página do presente: o serviço já vem marcado e o código vai no pedido
  const gift = vale ? normalizeCode(String(vale)) : '';
  const [gallery, setGallery] = useState<string[]>(() => seen.get(String(slug))?.gallery ?? []);
  const [page, setPage] = useState<PublicPage | null | undefined>(() => seen.get(String(slug))?.page);
  const [loadErr, setLoadErr] = useState(false);

  const [sel, setSel] = useState<string[]>(servico ? String(servico).split(',') : []);
  // veio da apresentação com os serviços marcados: mostra só o resumo
  const [picking, setPicking] = useState(!(marcar && servico));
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

  // horário especial: a cliente sugere, e o combinado é pelo WhatsApp
  const [specialOpen, setSpecialOpen] = useState(false);
  const [special, setSpecial] = useState(false);
  const [dayText, setDayText] = useState('');
  const [timeText, setTimeText] = useState('');
  const [sent, setSent] = useState<{ date: string; startMin: number; whatsapp: string | null } | null>(null);

  // o link de divulgação já traz o código (?cupom=)
  const coupon = useCoupon(String(slug), cupom ? String(cupom) : '');

  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchBookingPage(String(slug))
      .then((p) => {
        if (!alive) return;
        setPage(p);
        if (p) keep(String(slug), { page: p });
        setLoadErr(false);
      })
      .catch(() => alive && setLoadErr(true));
    return () => {
      alive = false;
    };
  }, [slug, reload]);
  useEffect(() => {
    let alive = true;
    fetchBookingPhotos(String(slug)).then((u) => {
      keep(String(slug), { gallery: u });
      if (alive) setGallery(u);
    }).catch(() => undefined);
    fetchSpecialOpen(String(slug)).then((on) => alive && setSpecialOpen(on)).catch(() => undefined);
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
  const varies = chosen.filter((s) => s.price_from);
  const from = varies.length > 0;
  const price = chosen.reduce((a, s) => a + s.price_cents, 0);
  const min = chosen.reduce((a, s) => a + s.duration_min, 0);
  const atHome = page ? offersHome(page) : false;
  const km = page ? kmTravel(page) : null;
  const zones = atHome && !km && page ? page.zones : [];
  const zone = place === 'domicilio' && !km ? zones.find((z) => z.id === zoneId) : undefined;
  // por km: só vale o cálculo feito para o endereço que está escrito agora
  const q = place === 'domicilio' && km && quote && quote.key === addressKey(addr) ? quote : null;
  const kmRule = km ? { perKmCents: km.per_km_cents, minFeeCents: km.min_fee_cents, roundTrip: km.round_trip, maxKm: km.max_km } : null;
  const travel = q ? kmTravelMin(q.km) : (zone?.travel_min ?? 0);
  const fee = q && kmRule ? kmFeeCents(q.km, kmRule) : (zone?.fee_cents ?? 0);
  const placeReady = place === 'salao' || (km ? !!q : !!zone);
  const off = coupon.applied ? couponDiscount(asCoupon(coupon.applied), price) : 0;
  const total = price + fee - off;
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

  const sDay = readFutureDay(dayText, page.today);
  const sTime = readStart(timeText);

  async function suggest() {
    if (!chosen.length) return setErr('Escolha pelo menos um serviço.');
    if (!sDay || sDay < page!.today) return setErr('Confira o dia que você quer, como 18/12.');
    if (sTime == null) return setErr('Confira a hora que você quer, como 07:30.');
    if (name.trim().length < 2) return setErr('Escreva seu nome.');
    if (!isValidPhone(phone)) return setErr('Confira o WhatsApp com DDD.');
    setErr('');
    setSending(true);
    try {
      const r = await requestSpecial({
        slug: String(slug),
        serviceIds: sel,
        date: sDay,
        startMin: sTime,
        place,
        // para combinar, o endereço ainda não é obrigatório
        address: place === 'domicilio' && !addressProblem(addr) ? formatAddress(addr) : undefined,
        name: name.trim(),
        phone,
        notes: [coupon.applied && `Cupom ${coupon.applied.code}`, gift && `Vale-mimo ${gift}`, notes.trim()].filter(Boolean).join('\n') || undefined,
      });
      setSent({ date: sDay, startMin: sTime, whatsapp: r.whatsapp });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(bookingError(msg));
      if (/especial_fechado/.test(msg)) {
        setSpecialOpen(false);
        setSpecial(false);
      }
    } finally {
      setSending(false);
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
    if (coupon.pending) return setErr('Toque em “Aplicar” para usar o cupom, ou apague o código.');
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
        coupon: coupon.applied?.code,
        notes: [gift && `Vale-mimo ${gift}`, notes.trim()].filter(Boolean).join('\n') || undefined,
      });
      setDone(r);
      fetchMyBooking(r.id).then((m) => setHasPage(!!m)).catch(() => undefined);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(bookingError(msg));
      if (/cupom_/.test(msg)) coupon.remove();
      if (/horario_/.test(msg)) {
        setStartMin(null);
        load(); // traz a agenda atualizada
      }
    } finally {
      setSending(false);
    }
  }

  if (showHome) {
    const where = !!page.address || (showHome.show_hours && page.hours.length > 0);
    const groups = [...new Set(page.services.map((v) => v.category))];
    const book = () => router.push({ pathname: '/agendar/[slug]', params: { slug: String(slug), marcar: '1', ...(sel.length ? { servico: sel.join(',') } : {}) } });
    return (
      <PublicScreen
        title={page.name}
        header={
          <SiteHero
            name={page.name}
            owner={page.owner_name}
            about={page.about}
            site={showHome}
            cover={siteImage(showHome.cover_path)}
            avatar={siteImage(showHome.avatar_path)}
            onBack={router.canGoBack() ? () => router.back() : undefined}
          />
        }
        footer={
          <View style={desktop ? { gap: 14 } : { flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {chosen.length ? (
              <View style={desktop ? undefined : { flex: 1 }}>
                <Text style={T.sub}>{chosen.length === 1 ? '1 serviço' : `${chosen.length} serviços`}, {inMinutes(min)}{from ? ', a partir de' : ''}</Text>
                <Text style={[T.title, { fontSize: 21 }]}>{brl(price)}</Text>
              </View>
            ) : desktop ? (
              <Text style={T.sub}>Marque os serviços ou vá direto para a agenda.</Text>
            ) : null}
            <View style={chosen.length || desktop ? undefined : { flex: 1 }}>
              <Button icon="cal" label={chosen.length ? 'Escolher horário' : 'Agendar horário'} onPress={book} />
            </View>
          </View>
        }
      >
        {gallery.length ? (
          <View style={{ gap: 14 }}>
            <SiteTitle font={showHome.font}>Trabalhos</SiteTitle>
            <Mosaic urls={gallery} name={page.name} />
          </View>
        ) : null}
        {page.services.length ? (
          <View style={{ gap: 14 }}>
            <SiteTitle font={showHome.font}>Serviços</SiteTitle>
            {groups.map((g) => (
              <View key={g} style={{ gap: 10 }}>
                {groups.length > 1 ? <Text style={T.label}>{CATEGORY_LABEL[g as keyof typeof CATEGORY_LABEL] ?? g}</Text> : null}
                <OptionGrid>
                  {page.services.filter((v) => v.category === g).map((v) => (
                    <Option key={v.id} multi label={v.name} about={v.about ?? undefined} sub={priceLine(v)} selected={sel.includes(v.id)} onPress={() => toggle(v.id)} />
                  ))}
                </OptionGrid>
              </View>
            ))}
            {atHome ? <Text style={T.sub}>Também atende na sua casa.</Text> : null}
          </View>
        ) : null}
        {showHome.bio ? (
          <View style={{ gap: 10 }}>
            <SiteTitle font={showHome.font}>Sobre</SiteTitle>
            <Text style={[T.body, { fontSize: 16, lineHeight: 25, maxWidth: 620 }]}>{showHome.bio}</Text>
          </View>
        ) : null}
        {where ? (
          <View style={{ gap: 10 }}>
            <SiteTitle font={showHome.font}>{page.address ? 'Onde fica' : 'Horários'}</SiteTitle>
            <WhereAndWhen page={page} showHours={showHome.show_hours} />
          </View>
        ) : null}
      </PublicScreen>
    );
  }

  const paint = paintFor(site?.color);
  const back = router.canGoBack() ? () => router.back() : home ? () => router.replace({ pathname: '/agendar/[slug]', params: { slug: String(slug) } }) : undefined;
  const header = (
    <PublicHero
      name={page.name}
      avatar={siteImage(site?.avatar_path)}
      about={home ? undefined : page.about}
      address={home ? undefined : page.address}
      left={
        back ? (
          <Pressable accessibilityRole="button" onPress={back} hitSlop={10} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 }}>
            <Icon name="back" size={18} color={paint.onWine2} />
            <Text style={{ fontSize: 14, color: paint.onWine2 }}>Voltar</Text>
          </Pressable>
        ) : undefined
      }
    />
  );

  if (sent) {
    const what = chosen.map((x) => x.name).join(' + ');
    return (
      <PublicScreen title={`Agendar com ${page.name}`} header={header}>
        <View style={{ gap: 8 }}>
          <Text style={T.display}>Sugestão enviada</Text>
          <Text style={T.body}>Ainda não está marcado. {first} vai falar com você pelo WhatsApp para combinar.</Text>
        </View>
        <Card style={{ gap: 4 }}>
          <Text style={[T.title, { fontSize: 22, lineHeight: 28 }]}>{longDay(sent.date)}, às {hhmm(sent.startMin)}</Text>
          <Text style={T.body}>{what}, {inMinutes(min)}</Text>
        </Card>
        {sent.whatsapp ? (
          <Button
            icon="wa"
            label={`Falar com ${first} agora`}
            onPress={() => Linking.openURL(whatsappLink(sent.whatsapp!, clientMessage(owner, what, { date: sent.date, start_min: sent.startMin })))}
          />
        ) : null}
      </PublicScreen>
    );
  }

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
          {done.discount_cents ? <Text style={T.body}>Desconto do cupom: {brl(done.discount_cents)}</Text> : null}
          <Text style={T.body}>Total {fromBrl(done.total_cents, from)}{gift ? `, com o vale ${gift}` : ''}</Text>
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
            <Text style={T.sub}>{from ? 'O sinal não muda, mesmo se o valor final for maior. Ele' : 'O valor'} é descontado no dia. Desmarcando {noticeText(done.refund_notice_hours)}, ele é devolvido.</Text>
            <DepositClaim id={done.id} first={first} />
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
      aside={
        <View style={{ gap: 10 }}>
          <Text style={T.title}>Seu horário</Text>
          {chosen.length ? (
            chosen.map((x) => <SumLine key={x.id} label={x.name} value={fromBrl(x.price_cents, x.price_from)} />)
          ) : (
            <Text style={T.sub}>Escolha um serviço para começar.</Text>
          )}
          {!special && fee ? <SumLine label="Deslocamento" value={brl(fee)} /> : null}
          {!special && off ? <SumLine label={`Cupom ${coupon.applied!.code}`} value={`−${brl(off)}`} /> : null}
          {special ? (
            sDay && sTime != null ? <Text style={T.label}>Sugestão: {longDay(sDay)}, às {hhmm(sTime)}</Text> : null
          ) : time != null ? (
            <Text style={T.label}>{longDay(date)}, às {hhmm(time)}</Text>
          ) : null}
        </View>
      }
      footer={
        <>
          {err ? <Text role="alert" style={{ color: C.bad.fg, fontSize: 14 }}>{err}</Text> : null}
          <View style={desktop ? { gap: 14 } : { flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={desktop ? undefined : { flex: 1 }}>
              <Text style={T.sub}>{min ? `${inMinutes(min)}, ` : ''}{special ? 'valor de tabela' : off ? 'com desconto' : fee ? 'com deslocamento' : 'total'}{from ? ' a partir de' : ''}</Text>
              <Text style={[T.title, { fontSize: 21 }]}>{brl(special ? price : total)}</Text>
            </View>
            <Button label={special ? (sending ? 'Enviando…' : 'Enviar sugestão') : sending ? 'Enviando…' : deposit > 0 ? 'Reservar e pagar sinal' : 'Pedir horário'} onPress={special ? suggest : send} disabled={sending} />
          </View>
        </>
      }
    >
          {gift ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon name="gift" size={22} color={paint.lipText} />
              <Text style={[T.body, { flex: 1 }]}>Seu vale {gift} vai junto com o pedido.</Text>
            </Card>
          ) : null}
          {gallery.length && !home ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={desktop ? { gap: 12, flexWrap: 'wrap', width: '100%' } : { gap: 10 }} style={desktop ? undefined : { marginHorizontal: -20, paddingHorizontal: 20 }}>
              {gallery.map((u, i) => (
                <Image key={u} source={{ uri: u }} accessibilityLabel={`Trabalho ${i + 1} de ${page.name}`} style={{ width: 150, height: 188, borderRadius: 18, backgroundColor: C.soft }} />
              ))}
            </ScrollView>
          ) : null}
          {!picking && chosen.length ? (
            <Section title={chosen.length === 1 ? 'Seu serviço' : 'Seus serviços'} link="Trocar" onLink={() => setPicking(true)}>
              <Card style={{ gap: 6 }}>
                {chosen.map((x) => <SumLine key={x.id} label={x.name} value={fromBrl(x.price_cents, x.price_from)} />)}
              </Card>
            </Section>
          ) : (
          <View style={{ gap: 12 }}>
            <View style={st.secH}>
              <Text style={T.title}>Escolha os serviços</Text>
              <Text style={T.sub}>{chosen.length ? `${chosen.length} · ${inMinutes(min)}` : 'nenhum marcado'}</Text>
            </View>
            <Text style={T.sub}>Pode marcar mais de um. O tempo e o valor somam sozinhos.</Text>
            {page.services.length === 0 ? <Text style={T.sub}>Nenhum serviço aberto no link agora.</Text> : null}
            <OptionGrid>
            {page.services.map((v) => (
              <Option
                key={v.id}
                multi
                label={v.name}
                about={v.about ?? undefined}
                sub={priceLine(v)}
                selected={sel.includes(v.id)}
                onPress={() => toggle(v.id)}
              />
            ))}
            </OptionGrid>
          </View>
          )}

          {atHome ? (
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
                  {!km && !special ? (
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
                  <Text style={T.label}>Seu endereço{special ? ' (opcional por enquanto)' : ''}</Text>
                  <AddressForm
                    value={addr}
                    onChange={(a) => {
                      setAddr(a);
                      setQuoteErr('');
                    }}
                  />
                  {km && kmRule && !special ? (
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

          {special ? (
            <Section title="Sua sugestão" link="Ver horários livres" onLink={() => { setSpecial(false); setErr(''); }}>
              <Text style={T.sub}>Pode ser cedo, à noite ou em um dia fechado. {first} vê o pedido e combina com você pelo WhatsApp.</Text>
              {desktop ? (
                <View style={{ width: 312 }}>
                  <MonthGrid
                    value={sDay ?? page.today}
                    onChange={(d) => { setDayText(formatDateBR(d)); setErr(''); }}
                    canPick={(d) => d >= page.today && d <= addDays(page.today, 29)}
                  />
                </View>
              ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {Array.from({ length: 30 }, (_, i) => addDays(page.today, i)).map((d) => (
                  <Pill key={d} label={`${shortWeekday(d)} ${dayMonth(d)}`} selected={d === sDay} onPress={() => { setDayText(formatDateBR(d)); setErr(''); }} />
                ))}
              </ScrollView>
              )}
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Dia" value={dayText} onChangeText={setDayText} placeholder="dd/mm" keyboardType="numbers-and-punctuation" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Hora" value={timeText} onChangeText={setTimeText} onBlur={() => sTime != null && setTimeText(hhmm(sTime))} placeholder="07:30" keyboardType="numbers-and-punctuation" />
                </View>
              </View>
            </Section>
          ) : (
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
            {specialOpen ? (
              <Card style={{ gap: 10 }}>
                <Text style={T.body}>Não achou um horário bom para você?</Text>
                <Button small kind="secondary" icon="clock" label="Sugerir outro horário" onPress={() => { setSpecial(true); setErr(''); }} />
              </Card>
            ) : null}
          </Section>
          )}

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

          {special ? null : <CouponField coupon={coupon} off={off} />}

          {special ? null : (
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
          )}

          {from && !special ? (
            <Card style={{ flexDirection: 'row', gap: 12 }}>
              <Icon name="tag" size={18} color={C.ink2} />
              <Text style={[T.sub, { flex: 1, color: C.ink2 }]}>
                {varies.map((x) => `${x.name} tem preço ${noBreak(fromBrl(x.price_cents, true))}.`).join(' ')} {first} combina o valor final com você.
                {deposit > 0 ? ' O sinal não muda.' : ''}
              </Text>
            </Card>
          ) : null}
          <Card style={{ flexDirection: 'row', gap: 12 }}>
            <Icon name="clock" size={18} color={C.ink2} />
            <Text style={[T.sub, { flex: 1, color: C.ink2 }]}>
              {special
                ? `Enviar não reserva o horário. O valor de um horário especial${place === 'domicilio' ? ' e o deslocamento são combinados' : ' pode mudar e é combinado'} com ${first}.`
                : deposit > 0
                ? `Para garantir o horário, o sinal é de ${brl(deposit)} (${page.deposit_percent}%) via Pix, descontado no dia. Cancelando ${noticeText(page.refund_notice_hours)}, o sinal é devolvido.`
                : `Você paga no dia do atendimento. Se precisar desmarcar, avise ${page.refund_notice_hours > 0 ? noticeText(page.refund_notice_hours) : 'antes do horário'}.`}{' '}
              Seu nome e WhatsApp são usados só para este {special ? 'pedido' : 'agendamento'} e ficam com {first}. O Me Mimei os guarda para ela, como explica a{' '}
              <TextLink href="/privacidade">Política de Privacidade</TextLink>.
            </Text>
          </Card>
    </PublicScreen>
  );
}
