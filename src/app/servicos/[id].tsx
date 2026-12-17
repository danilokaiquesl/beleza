import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { brl, parseBRL } from '@/domain/money';
import type { Service } from '@/domain/types';
import { uid, useMimo } from '@/store/useMimo';
import { Button, Field, Page, Pill, st } from '@/ui/kit';
import { T } from '@/ui/theme';

const DURATIONS = [15, 20, 30, 45, 60, 90, 120];
const CATEGORIES: { value: Service['category']; label: string }[] = [
  { value: 'sobrancelha', label: 'Sobrancelha' },
  { value: 'maquiagem', label: 'Maquiagem' },
  { value: 'depilacao', label: 'Depilação' },
  { value: 'spa', label: 'Spa' },
  { value: 'curso', label: 'Curso' },
  { value: 'outro', label: 'Outro' },
];

export default function EditarServico() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { services, saveService, archiveService } = useMimo();
  const existing = services.find((s) => s.id === id);
  const [s, setS] = useState<Service>(
    existing ?? { id: uid('sv'), name: '', category: 'sobrancelha', priceCents: 0, durationMin: 30, materials: [], active: true },
  );
  const [price, setPrice] = useState(existing ? (existing.priceCents / 100).toFixed(2).replace('.', ',') : '');
  const [otherMin, setOtherMin] = useState(DURATIONS.includes(s.durationMin) ? '' : String(s.durationMin));
  const cents = parseBRL(price);
  const ok = s.name.trim().length > 1 && cents != null && cents > 0 && s.durationMin > 0;

  const save = () => {
    if (!ok || cents == null) return;
    saveService({ ...s, name: s.name.trim(), priceCents: cents });
    router.back();
  };

  return (
    <Page
      footer={
        <>
          <Button label="Salvar" onPress={save} disabled={!ok} />
          {existing ? (
            <Button kind="danger" label="Excluir serviço" onPress={() => { archiveService(s.id); router.back(); }} />
          ) : null}
        </>
      }
    >
      <View style={{ gap: 18 }}>
        <Field label="Nome" value={s.name} onChangeText={(name) => setS({ ...s, name })} placeholder="Ex.: Design + henna" />
        <Field
          label="Preço"
          value={price}
          onChangeText={setPrice}
          placeholder="0,00"
          keyboardType="decimal-pad"
          hint={cents ? brl(cents) : undefined}
        />
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Tempo</Text>
          <View style={st.wrap}>
            {DURATIONS.map((m) => (
              <Pill key={m} label={`${m} min`} selected={!otherMin && s.durationMin === m} onPress={() => { setOtherMin(''); setS({ ...s, durationMin: m }); }} />
            ))}
          </View>
          <Field
            label="Outro (min)"
            value={otherMin}
            keyboardType="number-pad"
            onChangeText={(t) => {
              setOtherMin(t);
              const n = parseInt(t, 10);
              if (n > 0) setS({ ...s, durationMin: n });
            }}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Categoria</Text>
          <View style={st.wrap}>
            {CATEGORIES.map((c) => (
              <Pill key={c.value} label={c.label} selected={s.category === c.value} onPress={() => setS({ ...s, category: c.value })} />
            ))}
          </View>
        </View>
        <Field
          label="Cuidados pós (enviados depois do atendimento)"
          value={s.aftercare ?? ''}
          onChangeText={(aftercare) => setS({ ...s, aftercare })}
          multiline
        />
        {existing ? <Text style={T.sub}>Excluir só tira o serviço da lista; atendimentos antigos continuam com ele.</Text> : null}
      </View>
    </Page>
  );
}
