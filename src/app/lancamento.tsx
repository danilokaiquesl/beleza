import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDateBR, parseDateBR, today } from '@/domain/dates';
import { brl, parseBRL } from '@/domain/money';
import type { PayMethod, TxKind } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { METHODS } from '@/ui/appt';
import { Button, Field, Page, Pill, Segmented, st } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';
import { toast } from '@/ui/Toast';

const CATS: Record<TxKind, string[]> = {
  saida: ['material', 'transporte', 'custo fixo', 'marketing', 'curso', 'outro'],
  entrada: ['atendimento', 'publi', 'curso', 'venda de produto', 'outro'],
};

export default function Lancamento() {
  // Pode vir preenchido (ex.: "Contas do mês" pede para confirmar o valor exato pago)
  const pre = useLocalSearchParams<{ kind?: TxKind; category?: string; description?: string; value?: string }>();
  const addTransaction = useMimo((s) => s.addTransaction);
  const [kind, setKind] = useState<TxKind>(pre.kind ?? 'saida');
  const [category, setCategory] = useState(pre.category ?? 'material');
  const [description, setDescription] = useState(pre.description ?? '');
  const [value, setValue] = useState(pre.value ?? '');
  const [method, setMethod] = useState<PayMethod>('pix');
  const [dateText, setDateText] = useState(formatDateBR(today()));
  const date = parseDateBR(dateText, new Date().getFullYear()) ?? '';
  const cents = parseBRL(value);
  const ok = cents != null && cents > 0 && !!date;

  const save = () => {
    if (!ok || cents == null) return;
    addTransaction({ date, kind, category, description: description.trim(), amountCents: cents, method });
    router.back();
    toast(`${kind === 'entrada' ? 'Entrada' : 'Saída'} de ${brl(cents)} lançada`);
  };

  return (
    <Page draft footer={<Button label={ok ? `Lançar ${brl(cents!)}` : 'Lançar'} onPress={save} disabled={!ok} />}>
      <View style={{ gap: 18 }}>
        <Segmented<TxKind>
          value={kind}
          onChange={(k) => {
            setKind(k);
            setCategory(CATS[k][0]);
          }}
          options={[
            { value: 'saida', label: 'Saída' },
            { value: 'entrada', label: 'Entrada' },
          ]}
        />
        <Field label="Valor" value={value} onChangeText={setValue} placeholder="0,00" keyboardType="decimal-pad" autoFocus />
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Categoria</Text>
          <View style={st.wrap}>
            {CATS[kind].map((c) => (
              <Pill key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>
        </View>
        <Field label="Descrição" value={description} onChangeText={setDescription} placeholder="Ex.: paleta nova" />
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Forma</Text>
          <View style={st.wrap}>
            {METHODS.map((m) => (
              <Pill key={m.value} label={m.label} selected={method === m.value} onPress={() => setMethod(m.value)} />
            ))}
          </View>
        </View>
        <Field label="Data" value={dateText} onChangeText={setDateText} placeholder="dd/mm/aaaa" keyboardType="numbers-and-punctuation" error={date ? undefined : 'Use dia/mês/ano, como 18/12/2026.'} />
      </View>
    </Page>
  );
}
