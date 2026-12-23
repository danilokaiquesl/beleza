import { useState } from 'react';
import { Platform, View } from 'react-native';

import { addDays, dayMonth, nowMin, today } from '@/domain/dates';
import { dayName, mostBookedService, slotKey, storyHour, weekSlots, withoutHidden } from '@/domain/stories';
import { loadLink, publicLinkUrl } from '@/lib/booking';
import { supabaseConfigured } from '@/lib/supabase';
import { useMimo } from '@/store/useMimo';
import { useStoryPrefs } from '@/store/useStoryPrefs';
import { useAccount } from '@/sync/engine';
import { Button, Card, Columns, Field, Page, Pill, Section, Segmented, Side, st } from '@/ui/kit';
import { drawHours, type Photo } from '@/ui/story/draw';
import { PhotoField, ToggleRow } from '@/ui/story/PhotoField';
import { StoryPreview } from '@/ui/story/StoryPreview';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Story "Horários disponíveis da semana", montado com os horários livres da agenda.

export default function StoryHorarios() {
  const { settings, services, appointments, blocks } = useMimo();
  const prefs = useStoryPrefs();
  const session = useAccount((a) => a.session);

  const [week, setWeek] = useState<'esta' | 'proxima'>('esta');
  const [serviceId, setServiceId] = useState(() => mostBookedService(services, appointments)?.id ?? '');
  const [hourly, setHourly] = useState(true);
  const [showDates, setShowDates] = useState(false);
  const [title, setTitle] = useState('Horários disponíveis da semana ✨');
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [photo, setPhoto] = useState<Photo | undefined>();
  const [copied, setCopied] = useState<string | null>(null);

  const active = services.filter((s) => s.active);
  const duration = active.find((s) => s.id === serviceId)?.durationMin ?? settings.slotStepMin;
  const now = today();
  const from = week === 'esta' ? now : addDays(now, 7);

  const all = weekSlots({ from, days: 7, durationMin: duration, hourly, settings, appointments, blocks, today: now, nowMin: nowMin() });
  const days = withoutHidden(all, hidden);

  const toggle = (k: string) => {
    const next = new Set(hidden);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setHidden(next);
  };

  const copyLink = async () => {
    try {
      const r = await loadLink();
      if (!r) return setCopied('Crie seu link em Ajustes > Meu link de agendamento.');
      const url = publicLinkUrl(r.link.slug);
      if (Platform.OS === 'web') await navigator.clipboard?.writeText(url);
      setCopied(`Link copiado: ${url}. No story, use a figurinha "Link" e cole.`);
    } catch {
      setCopied('Não deu para buscar o link agora (precisa de internet).');
    }
  };

  return (
    <Page wide>
      <Columns gap={24}>
        <Side sticky>
        <StoryPreview
          fileName={`horarios-${from}`}
          deps={[title, JSON.stringify(days), showDates, prefs.hoursFooter, settings.businessName, photo]}
          draw={(ctx) => drawHours(ctx, { title, days, showDates, footer: prefs.hoursFooter, brand: settings.businessName, photo })}
        />

        </Side>
        <Side>
        {supabaseConfigured && session ? (
          <View style={{ gap: 6 }}>
            <Button kind="ghost" icon="send" label="Copiar link de agendamento" onPress={copyLink} />
            {copied ? <Text style={T.sub}>{copied}</Text> : null}
          </View>
        ) : null}
        </Side>

        <Section title="Quais horários">
          <Segmented
            value={week}
            onChange={(v) => {
              setWeek(v);
              setHidden(new Set());
            }}
            options={[
              { value: 'esta', label: 'Próximos 7 dias' },
              { value: 'proxima', label: 'Semana seguinte' },
            ]}
          />
          <Text style={T.label}>Precisa caber o tempo de</Text>
          <View style={st.wrap}>
            {active.map((s) => (
              <Pill key={s.id} label={`${s.name} · ${s.durationMin} min`} selected={s.id === serviceId} onPress={() => setServiceId(s.id)} />
            ))}
          </View>
          <Card style={{ gap: 14 }}>
            <ToggleRow label="Só horas cheias" sub="13h, 14h... como nos seus posts" value={hourly} onChange={setHourly} />
            <ToggleRow label="Mostrar a data" sub="Sábado · 20/12" value={showDates} onChange={setShowDates} />
          </Card>
        </Section>

        <Section title="Tire o que não quer mostrar">
          {all.length === 0 ? (
            <Card><Text style={T.sub}>Nenhum horário livre nesse período. O post sai com “Agenda cheia”.</Text></Card>
          ) : (
            all.map((d) => (
              <View key={d.date} style={{ gap: 8 }}>
                <Text style={T.label}>{dayName(d.date)} · {dayMonth(d.date)}</Text>
                <View style={st.wrap}>
                  {d.slots.map((m) => {
                    const k = slotKey(d.date, m);
                    return <Pill key={k} label={storyHour(m)} selected={!hidden.has(k)} onPress={() => toggle(k)} />;
                  })}
                </View>
              </View>
            ))
          )}
          {hidden.size ? <Text style={[T.sub, { color: C.ink2 }]}>{hidden.size} horário(s) fora do post. Toque de novo para voltar.</Text> : null}
        </Section>

        <Section title="Textos e fundo">
          <Field label="Título" value={title} onChangeText={setTitle} />
          <Field label="Rodapé" value={prefs.hoursFooter} onChangeText={(v) => prefs.set({ hoursFooter: v })} placeholder="Agende pelo link na bio" />
          <PhotoField label="Foto de fundo" sub="Opcional. Ela fica clarinha atrás dos horários." photo={photo} onChange={setPhoto} />
        </Section>
      </Columns>
    </Page>
  );
}
