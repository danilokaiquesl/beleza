import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { dayMonth } from '@/domain/dates';
import { useMimo } from '@/store/useMimo';
import { useStoryPrefs } from '@/store/useStoryPrefs';
import { Card, Columns, Field, Page, Pill, Section, Side, st } from '@/ui/kit';
import { serviceNames } from '@/ui/appt';
import { drawBeforeAfter, type Photo } from '@/ui/story/draw';
import { PhotoField, ToggleRow } from '@/ui/story/PhotoField';
import { StoryPreview } from '@/ui/story/StoryPreview';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Story "Antes e depois": duas fotos e o nome do serviço no meio.

export default function StoryAntesDepois() {
  const { appt } = useLocalSearchParams<{ appt?: string }>();
  const { appointments, services, clients } = useMimo();
  const prefs = useStoryPrefs();

  const recent = useMemo(
    () =>
      appointments
        .filter((a) => a.status === 'concluido')
        .sort((a, b) => (b.date + String(b.startMin).padStart(4, '0')).localeCompare(a.date + String(a.startMin).padStart(4, '0')))
        .slice(0, 8),
    [appointments],
  );
  const [apptId, setApptId] = useState<string | undefined>(appt);
  const picked = appointments.find((a) => a.id === apptId);
  const [label, setLabel] = useState(() => (picked ? `${serviceNames(picked, services)} ✨` : 'Design personalizado ✨'));
  const [before, setBefore] = useState<Photo | undefined>();
  const [after, setAfter] = useState<Photo | undefined>();
  const [tags, setTags] = useState(false);

  const client = picked ? clients.find((c) => c.id === picked.clientId) : undefined;
  const pick = (id: string) => {
    const a = appointments.find((x) => x.id === id);
    setApptId(id);
    if (a) setLabel(`${serviceNames(a, services)} ✨`);
  };

  const story = { before, after, label, tags, signature: prefs.signature };

  return (
    <Page wide>
      <Columns gap={24}>
        <Side sticky>
        <StoryPreview fileName="antes-e-depois" deps={[before, after, label, tags, prefs.signature]} draw={(ctx) => drawBeforeAfter(ctx, story)} />
        </Side>

        {client && (client.isMinor || client.photoOptIn === false) ? (
          <Card style={{ gap: 4, backgroundColor: C.warn.bg, borderColor: C.warn.bg }}>
            <Text style={[T.title, { color: C.warn.fg }]}>{client.isMinor ? 'Cliente menor de idade' : 'Sem autorização de fotos'}</Text>
            <Text style={[T.sub, { color: C.warn.fg }]}>
              {client.isMinor
                ? 'Só poste com autorização por escrito do responsável.'
                : `${client.name.split(' ')[0]} não autorizou fotos nas redes. Peça antes de postar.`}
            </Text>
          </Card>
        ) : null}

        <Section title="Fotos">
          <PhotoField label="Antes" photo={before} onChange={setBefore} />
          <PhotoField label="Depois" photo={after} onChange={setAfter} />
        </Section>

        <Section title="Serviço">
          {recent.length ? (
            <>
              <Text style={T.label}>Atendimentos que você finalizou</Text>
              <View style={st.wrap}>
                {recent.map((a) => {
                  const c = clients.find((x) => x.id === a.clientId);
                  return (
                    <Pill
                      key={a.id}
                      label={`${dayMonth(a.date)} · ${c?.name.split(' ')[0] ?? 'Cliente'} · ${serviceNames(a, services)}`}
                      selected={a.id === apptId}
                      onPress={() => pick(a.id)}
                    />
                  );
                })}
              </View>
            </>
          ) : null}
          <Field label="Texto no meio" value={label} onChangeText={setLabel} placeholder="Design personalizado ✨" />
        </Section>

        <Section title="Detalhes">
          <Card style={{ gap: 14 }}>
            <ToggleRow label='Etiquetas "Antes" e "Depois"' value={tags} onChange={setTags} />
          </Card>
          <Field label="Assinatura no canto" value={prefs.signature} onChangeText={(v) => prefs.set({ signature: v })} placeholder="@seuinstagram" />
        </Section>
      </Columns>
    </Page>
  );
}
