import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { addDays, today } from '@/domain/dates';
import {
  buildMessage,
  DEFAULT_MESSAGES,
  isCustom,
  MESSAGE_FIELD,
  MESSAGE_VARS,
  messageTemplate,
  type MessageKind,
} from '@/domain/messages';
import type { Appointment } from '@/domain/types';
import { siteUrl } from '@/lib/booking';
import { useMimo } from '@/store/useMimo';
import { byTime } from '@/ui/appt';
import { Button, Card, Field, Page, Pill, Section, Segmented, Status, st } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Ajustes > Mensagens: o texto que vai pronto no WhatsApp quando ela toca em
// "Lembrar" (confirmação) ou "Enviar mensagem pós-atendimento". Salva na hora.

const KINDS: { value: MessageKind; label: string }[] = [
  { value: 'confirm', label: 'Confirmação' },
  { value: 'aftercare', label: 'Pós-atendimento' },
];

const ABOUT: Record<MessageKind, string> = {
  confirm: 'Vai no botão "Lembrar" do atendimento, para a cliente confirmar o horário.',
  aftercare: 'Vai no botão "Enviar mensagem pós-atendimento", depois que você termina.',
};

const KNOWN = new Set(MESSAGE_VARS.map((v) => v.key));
const norm = (k: string) => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function unknownVars(text: string): string[] {
  return [...new Set([...text.matchAll(/\{([^{}\n]{1,30})\}/g)].map((m) => m[1]).filter((k) => !KNOWN.has(norm(k))))];
}

export default function Mensagens() {
  const { settings, updateSettings, services, appointments, clients } = useMimo();
  const [kind, setKind] = useState<MessageKind>('confirm');
  const [drafts, setDrafts] = useState<Record<MessageKind, string>>(() => ({
    confirm: messageTemplate(settings, 'confirm'),
    aftercare: messageTemplate(settings, 'aftercare'),
  }));
  const [sel, setSel] = useState<{ start: number; end: number } | null>(null);

  const text = drafts[kind];
  const field = MESSAGE_FIELD[kind];

  const save = (k: MessageKind, value: string) => {
    setDrafts((d) => ({ ...d, [k]: value }));
    updateSettings({ [MESSAGE_FIELD[k]]: value === DEFAULT_MESSAGES[k] ? undefined : value });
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
    const real = [...appointments].filter((a) => a.date >= today() && (a.status === 'agendado' || a.status === 'confirmado')).sort(byTime)[0];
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
      depositCents: 0,
      depositStatus: 'sem_sinal',
      status: 'agendado',
      createdAt: today(),
    };
    return { a, client: { name: 'Ana Souza' } };
  }, [services, appointments, clients]);

  const preview = buildMessage(kind, sample.a, sample.client, services, { ...settings, [field]: text }, `${siteUrl().replace(/^https?:\/\//, '')}/meu-horario/…`);
  const bad = unknownVars(text);
  const vars = MESSAGE_VARS.filter((v) => !v.only || v.only === kind);

  return (
    <Page>
      <View style={{ gap: 24 }}>
        <Text style={T.sub}>Escreva do seu jeito uma vez e o texto já vai pronto no WhatsApp, sem precisar arrumar na conversa.</Text>

        <Segmented
          value={kind}
          options={KINDS}
          onChange={(k) => {
            setKind(k);
            setSel(null);
          }}
        />

        <Section title={KINDS.find((k) => k.value === kind)!.label}>
          <View style={st.wrap}>
            <Status label={isCustom({ ...settings, [field]: text }, kind) ? 'Seu texto' : 'Texto padrão'} tone={isCustom({ ...settings, [field]: text }, kind) ? 'ok' : 'neutral'} />
          </View>
          <Text style={T.sub}>{ABOUT[kind]}</Text>
          <Field
            label="Mensagem"
            multiline
            rows={6}
            value={text}
            onChangeText={(v) => save(kind, v)}
            onSelectionChange={(e) => setSel(e.nativeEvent.selection)}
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
              No texto aparece entre chaves, como {'{nome}'}. Na hora de enviar vira o nome da cliente, o dia, a hora e o resto.
              {kind === 'aftercare' ? ' {cuidados} junta os cuidados pós de cada serviço feito.' : ''}
            </Text>
          </View>
        </Section>

        <Section title="Como a cliente recebe">
          <Card style={{ gap: 6, backgroundColor: C.fill }}>
            <Text style={[T.body, { fontSize: 15 }]}>{preview || ' '}</Text>
          </Card>
          <Text style={T.sub}>{sample.a.id === 'exemplo' ? 'Exemplo com uma cliente fictícia.' : 'Exemplo com o seu próximo atendimento.'}</Text>
        </Section>

        {isCustom({ ...settings, [field]: text }, kind) ? (
          <Button kind="ghost" label="Voltar ao texto padrão" onPress={() => save(kind, DEFAULT_MESSAGES[kind])} />
        ) : null}
      </View>
    </Page>
  );
}
