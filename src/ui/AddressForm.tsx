import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { cepDigits, formatCep, type HomeAddress } from '@/domain/travel';
import { lookupCep } from '@/lib/geo';
import { Field } from '@/ui/kit';
import { Text } from './Text';
import { T } from '@/ui/theme';

/**
 * Endereço completo da cliente. Com o CEP completo, busca rua, bairro e cidade
 * sozinho (ViaCEP); ela só confere e escreve o número e o complemento.
 */
export function AddressForm({ value, onChange }: { value: HomeAddress; onChange: (a: HomeAddress) => void }) {
  const [cepState, setCepState] = useState<'idle' | 'loading' | 'notfound' | 'offline'>('idle');
  const lastCep = useRef('');
  const set = (patch: Partial<HomeAddress>) => onChange({ ...value, ...patch });

  async function cepChanged(text: string) {
    const cep = formatCep(text);
    const next = { ...value, cep };
    onChange(next);
    const d = cepDigits(cep);
    if (d.length !== 8 || d === lastCep.current) return;
    lastCep.current = d;
    setCepState('loading');
    try {
      const r = await lookupCep(d);
      if (lastCep.current !== d) return; // já trocou o CEP
      if (!r) return setCepState('notfound');
      setCepState('idle');
      onChange({
        ...next,
        street: r.street || next.street,
        district: r.district || next.district,
        city: r.city || next.city,
        uf: r.uf || next.uf,
      });
    } catch {
      if (lastCep.current === d) setCepState('offline');
    }
  }

  const cepHint =
    cepState === 'loading'
      ? 'Buscando o endereço…'
      : cepState === 'notfound'
        ? 'Não achamos esse CEP. Confira ou preencha o resto à mão.'
        : cepState === 'offline'
          ? 'Não deu para buscar o CEP agora. Preencha à mão.'
          : 'A rua, o bairro e a cidade vêm sozinhos.';

  return (
    <View style={{ gap: 12 }}>
      <Field label="CEP" value={value.cep} onChangeText={cepChanged} placeholder="00000-000" keyboardType="number-pad" autoComplete="postal-code" maxLength={9} hint={cepHint} />
      <Field label="Rua" value={value.street} onChangeText={(t) => set({ street: t })} placeholder="Rua, avenida…" autoComplete="street-address" maxLength={100} />
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Field label="Número" value={value.number} onChangeText={(t) => set({ number: t })} placeholder="123" maxLength={10} />
        </View>
        <View style={{ flex: 2 }}>
          <Field label="Complemento" value={value.complement} onChangeText={(t) => set({ complement: t })} placeholder="Ap, bloco, casa (opcional)" maxLength={60} />
        </View>
      </View>
      <Field label="Bairro" value={value.district} onChangeText={(t) => set({ district: t })} maxLength={60} />
      <View style={s.row}>
        <View style={{ flex: 3 }}>
          <Field label="Cidade" value={value.city} onChangeText={(t) => set({ city: t })} maxLength={60} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="UF" value={value.uf} onChangeText={(t) => set({ uf: t.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2) })} placeholder="SP" autoCapitalize="characters" maxLength={2} />
        </View>
      </View>
      <Text style={T.sub}>O endereço vai só para a profissional, para ela chegar até você.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
});
