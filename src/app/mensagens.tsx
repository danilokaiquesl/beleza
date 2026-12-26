import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { suggestedDeposit } from '@/domain/booking';
import { couponLabel, couponState } from '@/domain/coupons';
import { addDays, today } from '@/domain/dates';
import {
  buildMessage,
  DEFAULT_MESSAGES,
  isCustom,
  MESSAGE_VARS,
  returnMessage,
  varsFor,
  messageTemplate,
  saveTemplate,
  type MessageKind,
} from '@/domain/messages';
import { returnDays } from '@/domain/returns';
import type { Appointment } from '@/domain/types';
import { siteUrl } from '@/lib/booking';
import { useMimo } from '@/store/useMimo';
import { byTime } from '@/ui/appt';
import { Button, Card, Field, Page, Pill, Section, Status, st } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Ajustes > Mensagens: os textos que vão prontos no WhatsApp. Salva na hora.

const KINDS: { value: MessageKind; label: string }[] = [
  { value: 'accepted', label: 'Pedido aceito' },
  { value: 'declined', label: 'Pedido recusado' },
  { value: 'cancelled', label: 'Desmarque' },
  { value: 'moved', label: 'Mudança de horário' },
  { value: 'reminder', label: 'Lembrete' },
  { value: 'confirm', label: 'Confirmação' },
  { value: 'aftercare', label: 'Pós-atendimento' },
  { value: 'winback', label: 'Retorno' },
];

const ABOUT: Record<MessageKind, string> = {
  accepted: 'Aparece quando você aceita um pedido do link.',
  declined: 'Aparece quando você toca em "Não consigo atender". A frase do sinal só vai se ela já pagou.',
  cancelled: 'Aparece quando é você quem desmarca. A frase do sinal só vai se ela já pagou.',
  moved: 'Aparece quando você remarca um horário.',
  reminder: 'Vai no botão "Lembrar" para quem já confirmou.',
  confirm: 'Vai no botão "Lembrar" para quem ainda não confirmou.',
  winback: 'Vai no botão "Chamar", em Quem chamar hoje. A frase do cupom só vai se você tiver um cupom ativo para chamar de volta.',
  aftercare: 'Vai no botão "Enviar mensagem pós-atendimento", depois que você termina.',
};

const KNOWN = new Set(MESSAGE_VARS.map((v) => v.key));
const norm = (k: string) => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function unknownVars(text: string): string[] {
  return [...new Set([...text.matchAll(/\{([^{}\n]{1,30})\}/g)].map((m) => m[1]).filter((k) => !KNOWN.has(norm(k))))];
}

export default function Mensagens() {
  const { settings, updateSettings, services, appointments, clients, coupons, couponUses } = useMimo();
  const [kind, setKind] = useState<MessageKind>('accepted');
  const [drafts, setDrafts] = useState(
    () => Object.fromEntries(KINDS.map((k) => [k.value, messageTemplate(settings, k.value)])) as Record<MessageKind, string>,
  );
  const [sel, setSel] = useState<{ start: number; end: number } | null>(null);

  const text = drafts[kind];
  const withText = { ...settings, ...saveTemplate(settings, kind, text) };
  const custom = isCustom(withText, kind);
  const aboutDeposit = kind === 'declined' || kind === 'cancelled';

  const save = (k: MessageKind, value: string) => {
    setDrafts((d) => ({ ...d, [k]: value }));
    updateSettings(saveTemplate(settings, k, value));
  };

  const insert = (key: string) => {
    const tag = `{${key}}`;
    const at = sel ?? { start: text.length, end: text.length };
    const next = text.slice(0, at.start) + tag + text.slice(at.end);
    save(kind, next);
    const pos = at.start + tag.length;
    setSel({ start: pos, end: pos });
  };

  // Prévia com um atendimento de verdade (o próximo) ou um exemplo.
  const sample = useMemo(() => {
    const active = services.filter((x) => x.active);
    const withCare = active.find((x) => x.aftercare) ?? active[0];
    const real = [...appointments].filter((a) => a.date >= today() && (a.status === 'agendado' || a.status === 'confirmado') && (!aboutDeposit || a.depositStatus === 'pago')).sort(byTime)[0];
    const client = real ? clients.find((c) => c.id === real.clientId) : undefined;
    if (real && client) return { a: real, client };
    const ids = withCare ? [withCare.id] : [];
    const a: Appointment = {
      id: 'exemplo',
      clientId: 'exemplo',
      serviceIds: ids,
      date: addDays(today(), 1),
      startMin: 14 * 60,
      durationMin: withCare?.durationMin ?? 60,
      place: 'salao',
      travelMin: 0,
      servicesCents: withCare?.priceCents ?? 0,
      travelFeeCents: 0,
      discountCents: 0,
      depositCents: aboutDeposit ? suggestedDeposit(withCare?.priceCents ?? 0, settings) : 0,
      depositStatus: aboutDeposit ? 'pago' : 'sem_sinal',
      status: 'agendado',
      createdAt: today(),
    };
    return { a, client: { name: 'Ana Souza' } };
  }, [services, appointments, clients, settings, aboutDeposit]);

  const site = siteUrl().replace(/^https?:\/\//, '');
  // Prévia do retorno: um serviço que chama de volta, com o cupom que estiver valendo.
  const returnPreview = () => {
    const active = services.filter((x) => x.active);
    const service = active.find((x) => returnDays(x)) ?? active[0];
    const days = service ? (returnDays(service) ?? 30) + 5 : 25;
    const c = coupons.find((x) => x.winBack && couponState(x, couponUses, appointments, today()) === 'ativo');
    return returnMessage(
      { items: service ? [{ service, last: today(), days, own: false, due: today() }] : [], daysSince: days },
      { name: 'Ana Souza' },
      withText,
      { coupon: c && { code: c.code, label: couponLabel(c) }, agendar: `${site}/agendar/…` },
    );
  };

  const preview = kind === 'winback' ? returnPreview() : buildMessage(kind, sample.a, sample.client, services, withText, {
    link: `${site}/meu-horario/…`,
    agendar: `${site}/agendar/…`,
  });
  const bad = unknownVars(text);
  const vars = varsFor(kind);

  return (
    <Page>
      <View style={{ gap: 24 }}>
        <Text style={T.sub}>Escreva do seu jeito uma vez e o texto já vai pronto no WhatsApp, sem precisar arrumar na conversa.</Text>

        <View style={st.wrap}>
          {KINDS.map((k) => (
            <Pill
              key={k.value}
              label={k.label}
              selected={k.value === kind}
              onPress={() => {
                setKind(k.value);
                setSel(null);
              }}
            />
          ))}
        </View>

        <Section title={KINDS.find((k) => k.value === kind)!.label}>
          <View style={st.wrap}>
            <Status label={custom ? 'Seu texto' : 'Texto padrão'} tone={custom ? 'ok' : 'neutral'} />
          </View>
          <Text style={T.sub}>{ABOUT[kind]}</Text>
          <Field
            label="Mensagem"
            multiline
            rows={kind === 'winback' ? 8 : 6}
            value={text}
            onChangeText={(v) => save(kind, v)}
            onSelectionChange={(e) => setSel(e.nativeEvent.selection)}
            maxLength={2000}
            placeholder={DEFAULT_MESSAGES[kind]}
            error={bad.length ? `Não conheço ${bad.map((b) => `{${b}}`).join(', ')}. Use os campos abaixo.` : undefined}
            hint={!text.trim() ? 'Vazio: vai o texto padrão.' : undefined}
          />

          <View style={{ gap: 8 }}>
            <Text style={T.label}>Toque para pôr no texto</Text>
            <View style={st.wrap}>
              {vars.map((v) => (
                <Pill key={v.key} label={v.label} onPress={() => insert(v.key)} />
              ))}
            </View>
            <Text style={T.sub}>
              No texto aparece entre chaves, como {'{nome}'}. Na hora de enviar vira o nome da cliente, {kind === 'winback' ? 'o serviço' : 'o dia, a hora'} e o resto.
              {kind === 'aftercare' ? ' {cuidados} junta os cuidados pós de cada serviço feito.' : ''}
            </Text>
          </View>
        </Section>

        <Section title="Como a cliente recebe">
          <Card style={{ gap: 6, backgroundColor: C.fill }}>
            <Text style={[T.body, { fontSize: 15 }]}>{preview || ' '}</Text>
          </Card>
          <Text style={T.sub}>{kind === 'winback' || sample.a.id === 'exemplo' ? 'Exemplo com uma cliente fictícia.' : 'Exemplo com o seu próximo atendimento.'}</Text>
        </Section>

        {custom ? (
          <Button kind="ghost" label="Voltar ao texto padrão" onPress={() => save(kind, DEFAULT_MESSAGES[kind])} />
        ) : null}
      </View>
    </Page>
  );
}
