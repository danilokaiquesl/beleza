import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Alert, View } from 'react-native';

import { brl, parseBRL } from '@/domain/money';
import { fmtQty, parseQty, UNIT_SUGGESTIONS, unitCost } from '@/domain/stock';
import { uid, useMimo } from '@/store/useMimo';
import { Button, Field, Page, Pill, st, SumLine } from '@/ui/kit';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Cadastro e edição de um material. A quantidade de agora muda por compra,
// ajuste manual ou baixa; aqui ela só é digitada no cadastro.

function confirm(title: string, msg: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${msg}`)) onOk();
    return;
  }
  Alert.alert(title, msg, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Excluir', style: 'destructive', onPress: onOk },
  ]);
}

export default function Material() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { stock, services, saveStockItem, archiveStockItem } = useMimo();
  const existing = stock.find((i) => i.id === id);
  const isNew = !existing;

  const [name, setName] = useState(existing?.name ?? '');
  const [unit, setUnit] = useState(existing?.unit ?? 'doses');
  const [otherUnit, setOtherUnit] = useState(existing && !UNIT_SUGGESTIONS.includes(existing.unit) ? existing.unit : '');
  const [packQty, setPackQty] = useState(existing ? fmtQty(existing.packQty) : '');
  const [price, setPrice] = useState(existing ? (existing.packPriceCents / 100).toFixed(2).replace('.', ',') : '');
  const [qty, setQty] = useState(existing ? fmtQty(existing.qty) : '');
  const [min, setMin] = useState(existing ? fmtQty(existing.minQty) : '');

  const u = (otherUnit.trim() || unit).slice(0, 20);
  const pq = parseQty(packQty);
  const cents = parseBRL(price);
  const q = parseQty(qty);
  const mn = parseQty(min);
  const ok = name.trim().length > 1 && !!u && pq != null && pq > 0 && cents != null && cents >= 0 && q != null && mn != null;
  const usedBy = existing ? services.filter((s) => s.active && s.materials.some((m) => m.itemId === existing.id)) : [];

  const save = () => {
    if (!ok) return;
    saveStockItem({
      id: existing?.id ?? uid('st'),
      name: name.trim(),
      unit: u,
      packQty: pq!,
      packPriceCents: cents!,
      qty: isNew ? q! : existing!.qty,
      minQty: mn!,
      active: true,
    });
    if (router.canGoBack()) router.back();
    else router.replace('/estoque');
    toast(isNew ? 'Material cadastrado' : 'Material salvo');
  };

  return (
    <Page draft
      footer={
        <>
          <Button label={isNew ? 'Cadastrar material' : 'Salvar'} onPress={save} disabled={!ok} />
          {existing ? (
            <Button
              kind="danger"
              label="Excluir material"
              onPress={() =>
                confirm(
                  'Excluir material?',
                  usedBy.length
                    ? `Ele sai da lista e dos serviços (${usedBy.map((s) => s.name).join(', ')}). As baixas antigas continuam no histórico.`
                    : 'Ele sai da lista. As baixas antigas continuam no histórico.',
                  () => {
                    archiveStockItem(existing.id);
                    router.replace('/estoque');
                  },
                )
              }
            />
          ) : null}
        </>
      }
    >
      <Stack.Screen options={{ title: isNew ? 'Novo material' : 'Material' }} />
      <View style={{ gap: 18 }}>
        <Field label="Nome do material" value={name} onChangeText={setName} placeholder="Ex.: Henna marrom médio" />

        <View style={{ gap: 8 }}>
          <Text style={T.label}>Como você conta</Text>
          <View style={st.wrap}>
            {UNIT_SUGGESTIONS.map((x) => (
              <Pill key={x} label={x} selected={!otherUnit && unit === x} onPress={() => { setOtherUnit(''); setUnit(x); }} />
            ))}
          </View>
          <Field label="Outra" value={otherUnit} onChangeText={setOtherUnit} placeholder="Ex.: aplicações" />
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label={`Embalagem rende (${u})`} value={packQty} onChangeText={setPackQty} inputMode="decimal" placeholder="Ex.: 20" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Valor pago (R$)" value={price} onChangeText={setPrice} inputMode="decimal" placeholder="0,00" />
          </View>
        </View>

        <View style={{ backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 12, paddingHorizontal: 14 }}>
          <SumLine bold label={`Custo unitário (${u})`} value={pq && cents != null ? brl(unitCost({ packQty: pq, packPriceCents: cents })) : '—'} />
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            {isNew ? (
              <Field label={`Tem agora (${u})`} value={qty} onChangeText={setQty} inputMode="decimal" placeholder="Ex.: 20" />
            ) : (
              <View style={{ gap: 6 }}>
                <Text style={T.label}>Tem agora</Text>
                <Text style={[T.body, { minHeight: 48, paddingTop: 13 }]}>{fmtQty(existing.qty)} {existing.unit}</Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Field label={`Avisar quando restar (${u})`} value={min} onChangeText={setMin} inputMode="decimal" placeholder="Ex.: 5" />
          </View>
        </View>

        {!isNew ? (
          <Text style={T.sub}>
            Para mudar a quantidade, use Registrar compra ou Ajuste manual na tela do estoque: assim fica registrado.
          </Text>
        ) : null}
        {usedBy.length ? (
          <Text style={T.sub}>Usado em: {usedBy.map((s) => s.name).join(', ')}. A quantidade por serviço fica na tela de cada serviço.</Text>
        ) : (
          <Text style={T.sub}>Depois, em Serviços, diga quanto deste material cada serviço gasta.</Text>
        )}
      </View>
    </Page>
  );
}
