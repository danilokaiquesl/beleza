import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDateBR, parseDateBR, today } from '@/domain/dates';
import type { Client } from '@/domain/types';
import { uid, useMimo } from '@/store/useMimo';
import { formatPhone } from '@/domain/publicBooking';
import { Button, Field, Page, Segmented } from '@/ui/kit';
import { TagPicker } from '@/ui/tags';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

export default function EditarCliente() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { clients, saveClient } = useMimo();
  const existing = clients.find((c) => c.id === id);
  const [c, setC] = useState<Client>(
    existing ?? { id: uid('cl'), name: '', phone: '', createdAt: today(), active: true },
  );
  const set = (patch: Partial<Client>) => setC((x) => ({ ...x, ...patch }));
  const phoneOk = c.phone.replace(/\D/g, '').length >= 10;
  const [bday, setBday] = useState(formatDateBR(c.birthday));
  const birthday = parseDateBR(bday);
  const bdayOk = !bday.trim() || !!birthday;
  const ok = c.name.trim().length > 1 && phoneOk && bdayOk;

  const save = () => {
    saveClient({ ...c, name: c.name.trim(), birthday });
    router.back();
    toast(existing ? 'Cliente atualizada' : 'Cliente cadastrada');
  };

  return (
    <Page draft footer={<Button label="Salvar" onPress={save} disabled={!ok} />}>
      <View style={{ gap: 18 }}>
        <Field label="Nome" value={c.name} onChangeText={(name) => set({ name })} placeholder="Nome e sobrenome" autoFocus={!existing} />
        <Field
          label="WhatsApp"
          value={c.phone}
          onChangeText={(phone) => set({ phone: formatPhone(phone) })}
          placeholder="(11) 90000-0000"
          keyboardType="phone-pad"
          error={c.phone && !phoneOk ? 'Coloque o DDD e o número' : undefined}
        />
        <Field label="Instagram (opcional)" value={c.instagram ?? ''} onChangeText={(instagram) => set({ instagram })} placeholder="@usuario" autoCapitalize="none" />
        <Field
          label="Aniversário (opcional)"
          value={bday}
          onChangeText={setBday}
          placeholder="dd/mm ou dd/mm/aaaa"
          keyboardType="numbers-and-punctuation"
          error={bdayOk ? undefined : 'Use dia/mês, como 04/11, ou com o ano: 04/11/1990.'}
        />
        <Field
          label="Alergias ou sensibilidade (opcional)"
          value={c.allergies ?? ''}
          onChangeText={(allergies) => set({ allergies })}
          hint="Dado sensível: só aparece na ficha dela."
        />
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Menor de idade?</Text>
          <Segmented<'nao' | 'sim'>
            value={c.isMinor ? 'sim' : 'nao'}
            onChange={(v) => set({ isMinor: v === 'sim' })}
            options={[
              { value: 'nao', label: 'Não' },
              { value: 'sim', label: 'Sim' },
            ]}
          />
        </View>
        {c.isMinor ? (
          <Field label="Nome do responsável" value={c.guardianName ?? ''} onChangeText={(guardianName) => set({ guardianName })} />
        ) : null}
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Etiquetas (opcional)</Text>
          <TagPicker value={c.tags ?? []} onChange={(tags) => set({ tags: tags.length ? tags : undefined })} />
        </View>
        <Field label="Observações" value={c.notes ?? ''} onChangeText={(notes) => set({ notes })} multiline />
      </View>
    </Page>
  );
}
