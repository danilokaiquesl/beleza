import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Share, Text, View } from 'react-native';

import { brl, parseBRL } from '@/domain/money';
import { isValidSlug, slugify } from '@/domain/publicBooking';
import { loadLink, publicLinkUrl, saveLink, type LinkSettings, type Zone } from '@/lib/booking';
import { supabaseConfigured } from '@/lib/supabase';
import { syncNow, useAccount } from '@/sync/engine';
import { Button, Card, Field, Pill, Section, Segmented, Page, st } from '@/ui/kit';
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

export default function MeuLink() {
  const session = useAccount((a) => a.session);
  const [link, setLink] = useState<LinkSettings | null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  // nova região
  const [zName, setZName] = useState('');
  const [zMin, setZMin] = useState(30);
  const [zFee, setZFee] = useState(1000);
  const [zFeeOther, setZFeeOther] = useState('');

  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    loadLink()
      .then((r) => {
        if (!alive) return;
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
    if (link.home_service && zones.length === 0) return setMsg('Para atender em casa pelo link, cadastre pelo menos uma região.');
    setSaving(true);
    setMsg(null);
    try {
      await saveLink(link, zones);
      const r = await loadLink();
      if (r) {
        setLink(r.link);
        setZones(r.zones);
      }
      setMsg('Salvo.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page
      footer={
        <View style={{ gap: 8 }}>
          {msg ? <Text style={[T.sub, msg !== 'Salvo.' && { color: C.bad.fg }]}>{msg}</Text> : null}
          <Button label={saving ? 'Salvando…' : 'Salvar'} onPress={save} disabled={saving} />
        </View>
      }
    >
      <View style={{ gap: 28 }}>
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

        <Section title="Como aparece">
          <Card style={{ gap: 14 }}>
            <Field
              label="Endereço do link"
              value={link.slug}
              onChangeText={(t) => set({ slug: slugify(t, true) })}
              autoCapitalize="none"
              hint="Só letras minúsculas, números e hífen. Se trocar, o link antigo para de funcionar."
            />
            <Field label="Frase embaixo do nome" value={link.about ?? ''} onChangeText={(t) => set({ about: t || null })} placeholder="Maquiagem e sobrancelhas · espaço e domicílio" maxLength={120} />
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
              O sinal usa a % e a chave Pix de Ajustes. Você confirma no atendimento quando o Pix cair.
            </Text>
          </Card>
          <Text style={T.sub}>Os dias e horários abertos são os mesmos da sua agenda, com almoço e bloqueios.</Text>
        </Section>

        <Section title="Atendimento em casa">
          <Segmented<'nao' | 'sim'>
            value={link.home_service ? 'sim' : 'nao'}
            onChange={(v) => set({ home_service: v === 'sim' })}
            options={[
              { value: 'nao', label: 'Só no espaço' },
              { value: 'sim', label: 'Também em casa' },
            ]}
          />
          {link.home_service ? (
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
      </View>
    </Page>
  );
}
