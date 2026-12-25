import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Share, View } from 'react-native';

import { brl, parseBRL } from '@/domain/money';
import { isValidSlug, slugify } from '@/domain/publicBooking';
import { formatKm, kmFeeCents, kmTravelMin } from '@/domain/travel';
import { kmAvailable, loadLink, loadSite, publicLinkUrl, saveLink, type LinkSettings, type Zone } from '@/lib/booking';
import { geocodeText } from '@/lib/geo';
import { supabaseConfigured } from '@/lib/supabase';
import { useMimo } from '@/store/useMimo';
import { usePrefs } from '@/store/usePrefs';
import { syncNow, useAccount } from '@/sync/engine';
import { Button, Card, Columns, Field, IconBox, List, Page, Pill, Row, Section, Segmented, Side, st } from '@/ui/kit';
import { QrCode } from '@/ui/QrCode';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// "Meu link de agendamento": o endereço que a cliente usa para marcar sozinha,
// e as regras dele. Fica salvo direto na nuvem (precisa de internet).

const NOTICE = [
  { v: 0, l: 'Sem' },
  { v: 120, l: '2h' },
  { v: 720, l: '12h' },
  { v: 1440, l: '1 dia' },
];
const AHEAD = [15, 30, 60, 90];
const TRAVEL = [15, 30, 45, 60];
const FEES = [0, 1000, 2000, 3000];
const PER_KM = [150, 200, 250, 300];
const MIN_FEES = [0, 1000, 1500, 2000];
const MAX_KM = [10, 20, 30, 50];

export default function MeuLink() {
  const session = useAccount((a) => a.session);
  const whatsapp = useMimo((s) => s.settings.whatsapp);
  const [link, setLink] = useState<LinkSettings | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saves, setSaves] = useState(0);
  const [copied, setCopied] = useState(false);

  // nova região
  const [zName, setZName] = useState('');
  const [zMin, setZMin] = useState(30);
  const [zFee, setZFee] = useState(1000);
  const [zFeeOther, setZFeeOther] = useState('');

  // por km: "outro valor" e o ponto de saída
  const [perKmOther, setPerKmOther] = useState('');
  const [minOther, setMinOther] = useState('');
  const [locating, setLocating] = useState(false);

  // com a migração 0014, a frase embaixo do nome é editada em Minha página
  const [hasSite, setHasSite] = useState(false);

  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    Promise.all([loadLink(), loadSite().then((s) => !!s)])
      .then(([r, site]) => {
        if (!alive) return;
        setHasSite(site);
        if (!r) return setState('missing');
        setLink(r.link);
        setZones(r.zones);
        setState('ready');
      })
      .catch((e) => {
        if (!alive) return;
        setMsg(e instanceof Error ? e.message : String(e));
        setState('error');
      });
    return () => {
      alive = false;
    };
  }, [session, reload]);
  const load = () => {
    setState('loading');
    setReload((n) => n + 1);
  };

  if (!supabaseConfigured || !session) {
    return (
      <Page>
        <Card style={{ gap: 8 }}>
          <Text style={T.title}>Precisa da conta</Text>
          <Text style={T.sub}>O link de agendamento funciona com login, porque os pedidos chegam pela nuvem.</Text>
        </Card>
      </Page>
    );
  }
  if (state === 'loading') {
    return (
      <Page>
        <ActivityIndicator color={C.ink} />
      </Page>
    );
  }
  if (state !== 'ready' || !link) {
    return (
      <Page>
        <Card style={{ gap: 10 }}>
          <Text style={T.title}>{state === 'missing' ? 'Seu link ainda está sendo criado' : 'Não deu para abrir o link'}</Text>
          <Text style={T.sub}>
            {state === 'missing'
              ? 'Ele aparece assim que seus dados chegarem na nuvem. Confira a internet e tente de novo.'
              : `${msg ?? ''} Se acabou de atualizar o app, confira se a migração 0004 foi rodada no Supabase.`}
          </Text>
          <Button kind="secondary" small label="Tentar de novo" onPress={() => syncNow().then(load)} />
        </Card>
      </Page>
    );
  }

  const url = publicLinkUrl(link.slug);
  const set = (patch: Partial<LinkSettings>) => {
    setLink({ ...link, ...patch });
    setMsg(null);
  };

  async function share() {
    usePrefs.getState().set({ linkShared: true });
    if (Platform.OS === 'web') {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } else {
      await Share.share({ message: `Agende comigo por aqui: ${url}` });
    }
  }

  function addZone() {
    const fee = zFeeOther ? parseBRL(zFeeOther) : zFee;
    if (!zName.trim()) return setMsg('Dê um nome para a região (ex.: Vila Mariana).');
    if (fee == null || fee < 0) return setMsg('Confira o valor da taxa.');
    setZones([...zones, { name: zName.trim(), travel_min: zMin, fee_cents: fee }]);
    setZName('');
    setZFeeOther('');
    setMsg(null);
  }

  async function save() {
    if (!link) return;
    if (!isValidSlug(link.slug)) return setMsg('O endereço precisa ter de 3 a 40 letras minúsculas, números ou hífen.');
    const byKm = link.travel_mode === 'km';
    if (link.home_service && !byKm && zones.length === 0) return setMsg('Para atender em casa pelo link, cadastre pelo menos uma região.');
    if (link.home_service && byKm && (link.base_lat == null || link.base_lng == null))
      return setMsg('Marque de onde você sai (o espaço) para o link calcular a distância.');
    if (link.home_service && byKm && link.km_fee_cents <= 0 && link.km_min_fee_cents <= 0)
      return setMsg('Coloque o valor do km (ou uma taxa mínima).');
    setSaving(true);
    setMsg(null);
    try {
      // sem a frase: ela pode ter mudado em Minha página com esta tela aberta
      const { about, ...rest } = link;
      await saveLink(hasSite ? rest : { ...rest, about }, zones);
      const r = await loadLink();
      if (r) {
        setLink(r.link);
        setZones(r.zones);
      }
      setSaves((n) => n + 1);
      setMsg('Salvo.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  async function findBase() {
    if (!link) return;
    const text = (link.address ?? '').trim();
    if (text.length < 8) return setMsg('Escreva o endereço do espaço com rua, número, bairro e cidade em "Como aparece".');
    setLocating(true);
    setMsg(null);
    try {
      const p = await geocodeText(text);
      if (!p) return setMsg('Não achamos esse endereço no mapa. Coloque a cidade e o estado (ex.: Rua X, 123, Centro, São Paulo - SP).');
      set({ base_lat: p.lat, base_lng: p.lng, base_label: p.label.slice(0, 200) });
    } catch {
      setMsg('Não deu para buscar no mapa agora. Confira a internet e tente de novo.');
    } finally {
      setLocating(false);
    }
  }

  const canGps = Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.geolocation;
  function hereBase() {
    if (!canGps) return;
    setLocating(true);
    setMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        set({ base_lat: pos.coords.latitude, base_lng: pos.coords.longitude, base_label: 'Onde você estava ao marcar pelo celular' });
      },
      () => {
        setLocating(false);
        setMsg('Não deu para pegar sua localização. Libere a localização no navegador ou use o endereço.');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  const rule = { perKmCents: link.km_fee_cents, minFeeCents: link.km_min_fee_cents, roundTrip: link.km_round_trip, maxKm: link.km_max };
  const byKm = link.travel_mode === 'km';

  return (
    <Page wide draft saves={saves}
      footer={
        <View style={{ gap: 8 }}>
          {msg ? <Text style={[T.sub, msg !== 'Salvo.' && { color: C.bad.fg }]}>{msg}</Text> : null}
          <Button label={saving ? 'Salvando…' : 'Salvar'} onPress={save} disabled={saving} />
        </View>
      }
    >
      <Columns gap={28}>
        <Side>
        <Section title="Seu link">
          <Card style={{ gap: 12 }}>
            <Text selectable style={[T.body, { fontWeight: '600' }]}>{url}</Text>
            <Text style={T.sub}>
              Coloque na bio do Instagram. A cliente escolhe os serviços e um horário livre, e o pedido cai na sua agenda.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button small icon="send" label={Platform.OS === 'web' ? (copied ? 'Copiado' : 'Copiar link') : 'Compartilhar'} onPress={share} />
              </View>
              <View style={{ flex: 1 }}>
                <Button small kind="secondary" label="Ver como a cliente" onPress={() => router.push({ pathname: '/agendar/[slug]', params: { slug: link.slug } })} />
              </View>
            </View>
          </Card>
          <Card style={{ gap: 12 }}>
            <Text style={T.title}>QR code</Text>
            <Text style={T.sub}>Para o espelho, o balcão ou o cartão de visita. A cliente aponta a câmera e marca o retorno.</Text>
            <QrCode url={url} fileName={`qr-${link.slug}`} />
          </Card>
          <List>
            <Row first left={<IconBox name="globe" />} title="Minha página" sub="Capa, foto, cor, trabalhos e redes sociais" onPress={() => router.push('/pagina')} />
          </List>
          <Segmented<'on' | 'off'>
            value={link.enabled ? 'on' : 'off'}
            onChange={(v) => set({ enabled: v === 'on' })}
            options={[
              { value: 'on', label: 'Aberto' },
              { value: 'off', label: 'Fechado' },
            ]}
          />
          {!link.enabled ? <Text style={T.sub}>Fechado: quem abrir o link vê que a agenda não está aberta.</Text> : null}
        </Section>
        </Side>

        <Section title="Como aparece">
          <Card style={{ gap: 14 }}>
            <Field
              label="Endereço do link"
              value={link.slug}
              onChangeText={(t) => set({ slug: slugify(t, true) })}
              autoCapitalize="none"
              hint="Só letras minúsculas, números e hífen. Se trocar, o link antigo para de funcionar."
            />
            {hasSite ? null : <Field label="Frase embaixo do nome" value={link.about ?? ''} onChangeText={(t) => set({ about: t || null })} placeholder="Maquiagem e sobrancelhas · espaço e domicílio" maxLength={120} />}
            <Field label="Endereço do espaço" value={link.address ?? ''} onChangeText={(t) => set({ address: t || null })} placeholder="Rua, número · bairro" maxLength={160} />
          </Card>
        </Section>

        <Section title="Regras">
          <Card style={{ gap: 14 }}>
            <Text style={T.label}>Antecedência mínima</Text>
            <View style={st.wrap}>
              {NOTICE.map((n) => (
                <Pill key={n.v} label={n.l} selected={link.min_notice_min === n.v} onPress={() => set({ min_notice_min: n.v })} />
              ))}
            </View>
            <Text style={T.label}>Até quantos dias para frente</Text>
            <View style={st.wrap}>
              {AHEAD.map((d) => (
                <Pill key={d} label={`${d} dias`} selected={link.days_ahead === d} onPress={() => set({ days_ahead: d })} />
              ))}
            </View>
            <Text style={T.label}>Sinal</Text>
            <Segmented<'nao' | 'sim'>
              value={link.ask_deposit ? 'sim' : 'nao'}
              onChange={(v) => set({ ask_deposit: v === 'sim' })}
              options={[
                { value: 'nao', label: 'Paga no dia' },
                { value: 'sim', label: 'Pede sinal' },
              ]}
            />
            <Text style={T.sub}>
              A % e o prazo de devolução ficam em Ajustes &gt; Sinal e cancelamento, e a chave Pix, em Ajustes &gt; Seu espaço. Você confirma no atendimento quando o Pix cair.
            </Text>
          </Card>
          <Text style={T.sub}>Os dias e horários abertos são os mesmos da sua agenda, com almoço e bloqueios.</Text>
        </Section>

        {link.accept_special !== null ? (
          <Section title="Horário especial">
            <Segmented<'nao' | 'sim'>
              value={link.accept_special ? 'sim' : 'nao'}
              onChange={(v) => set({ accept_special: v === 'sim' })}
              options={[
                { value: 'nao', label: 'Não mostrar' },
                { value: 'sim', label: 'Mostrar no link' },
              ]}
            />
            <Text style={T.sub}>
              {link.accept_special
                ? 'A cliente pode sugerir um dia e uma hora fora da sua agenda. O pedido aparece no Hoje sem ocupar horário, e vocês combinam pelo WhatsApp.'
                : 'A cliente só vê os horários livres da sua agenda.'}
            </Text>
            {link.accept_special && !whatsapp ? (
              <Text style={T.sub}>Dica: coloque seu WhatsApp em Ajustes &gt; Seu espaço para a cliente também poder chamar você depois de pedir.</Text>
            ) : null}
          </Section>
        ) : null}

        <Section title="Atendimento em casa">
          <Segmented<'nao' | 'sim'>
            value={link.home_service ? 'sim' : 'nao'}
            onChange={(v) => set({ home_service: v === 'sim' })}
            options={[
              { value: 'nao', label: 'Só no espaço' },
              { value: 'sim', label: 'Também em casa' },
            ]}
          />
          {link.home_service && kmAvailable() ? (
            <>
              <Text style={T.label}>Como cobra o deslocamento</Text>
              <Segmented<'km' | 'regiao'>
                value={link.travel_mode}
                onChange={(v) => set({ travel_mode: v })}
                options={[
                  { value: 'km', label: 'Por km' },
                  { value: 'regiao', label: 'Por região' },
                ]}
              />
            </>
          ) : null}
          {link.home_service && byKm ? (
            <>
              <Text style={T.sub}>
                A cliente escreve o endereço completo e o link calcula a distância de carro do espaço até a casa dela. A taxa e o tempo de ida entram sozinhos no pedido.
              </Text>
              <Card style={{ gap: 12 }}>
                <Text style={T.label}>De onde você sai</Text>
                <Text style={T.body}>{link.base_lat != null ? (link.base_label ?? 'Ponto marcado') : 'Ainda não marcado'}</Text>
                <Text style={T.sub}>Usa o “Endereço do espaço” lá de cima. Confira se o mapa achou o lugar certo.</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Button small kind="secondary" icon="pin" label={locating ? 'Buscando…' : 'Achar pelo endereço'} onPress={findBase} disabled={locating} />
                  </View>
                  {canGps ? (
                    <View style={{ flex: 1 }}>
                      <Button small kind="ghost" label="Estou no espaço agora" onPress={hereBase} disabled={locating} />
                    </View>
                  ) : null}
                </View>
              </Card>
              <Card style={{ gap: 12 }}>
                <Text style={T.label}>Valor do km</Text>
                <View style={st.wrap}>
                  {PER_KM.map((v) => (
                    <Pill key={v} label={brl(v)} selected={!perKmOther && link.km_fee_cents === v} onPress={() => { setPerKmOther(''); set({ km_fee_cents: v }); }} />
                  ))}
                </View>
                <Field
                  label="Outro valor do km"
                  value={perKmOther}
                  onChangeText={(t) => {
                    setPerKmOther(t);
                    const v = parseBRL(t);
                    if (v != null && v >= 0 && v <= 100000) set({ km_fee_cents: v });
                  }}
                  placeholder="R$ 0,00"
                  keyboardType="decimal-pad"
                />
                <Text style={T.label}>Cobrar</Text>
                <Segmented<'ida-volta' | 'ida'>
                  value={link.km_round_trip ? 'ida-volta' : 'ida'}
                  onChange={(v) => set({ km_round_trip: v === 'ida-volta' })}
                  options={[
                    { value: 'ida-volta', label: 'Ida e volta' },
                    { value: 'ida', label: 'Só a ida' },
                  ]}
                />
                <Text style={T.label}>Taxa mínima</Text>
                <View style={st.wrap}>
                  {MIN_FEES.map((v) => (
                    <Pill key={v} label={v ? brl(v) : 'Sem'} selected={!minOther && link.km_min_fee_cents === v} onPress={() => { setMinOther(''); set({ km_min_fee_cents: v }); }} />
                  ))}
                </View>
                <Field
                  label="Outra taxa mínima"
                  value={minOther}
                  onChangeText={(t) => {
                    setMinOther(t);
                    const v = parseBRL(t);
                    if (v != null && v >= 0 && v <= 1000000) set({ km_min_fee_cents: v });
                  }}
                  placeholder="R$ 0,00"
                  keyboardType="decimal-pad"
                />
                <Text style={T.label}>Até onde vai</Text>
                <View style={st.wrap}>
                  {MAX_KM.map((v) => (
                    <Pill key={v} label={`${v} km`} selected={link.km_max === v} onPress={() => set({ km_max: v })} />
                  ))}
                </View>
              </Card>
              <Text style={T.sub}>
                Exemplo: a {formatKm(5)} dá {brl(kmFeeCents(5, rule))} e {kmTravelMin(5)} min de ida; a {formatKm(12)}, {brl(kmFeeCents(12, rule))} e{' '}
                {kmTravelMin(12)} min. O tempo de ida e de volta fica livre na agenda.
              </Text>
            </>
          ) : null}
          {link.home_service && !byKm ? (
            <>
              <Text style={T.sub}>
                Cada região tem o tempo de ida (a volta conta igual) e a taxa. O link só mostra horários em que cabe o deslocamento.
              </Text>
              {zones.map((z, i) => (
                <Card key={z.id ?? `n${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={T.body}>{z.name}</Text>
                    <Text style={T.sub}>
                      {z.travel_min} min de ida · {z.fee_cents ? `+${brl(z.fee_cents)}` : 'sem taxa'}
                    </Text>
                  </View>
                  <Button kind="ghost" small label="Tirar" onPress={() => setZones(zones.filter((_, j) => j !== i))} />
                </Card>
              ))}
              <Card style={{ gap: 12 }}>
                <Field label="Nova região" value={zName} onChangeText={setZName} placeholder="Ex.: Vila Mariana" maxLength={60} />
                <Text style={T.label}>Tempo de ida</Text>
                <View style={st.wrap}>
                  {TRAVEL.map((m) => (
                    <Pill key={m} label={`${m} min`} selected={zMin === m} onPress={() => setZMin(m)} />
                  ))}
                </View>
                <Text style={T.label}>Taxa de deslocamento</Text>
                <View style={st.wrap}>
                  {FEES.map((f) => (
                    <Pill key={f} label={f ? brl(f) : 'Sem taxa'} selected={!zFeeOther && zFee === f} onPress={() => { setZFee(f); setZFeeOther(''); }} />
                  ))}
                </View>
                <Field label="Outro valor" value={zFeeOther} onChangeText={setZFeeOther} placeholder="R$ 0,00" keyboardType="decimal-pad" />
                <Button kind="secondary" small icon="plus" label="Adicionar região" onPress={addZone} />
              </Card>
            </>
          ) : null}
        </Section>
      </Columns>
    </Page>
  );
}
