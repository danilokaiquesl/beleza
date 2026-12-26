import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { brl, parseBRL } from '@/domain/money';
import { MAX_ABOUT } from '@/domain/prices';
import { MAX_RETURN_DAYS, RETURN_OPTIONS, returnDays } from '@/domain/returns';
import { fmtQty, materialCost, parseQty } from '@/domain/stock';
import type { Service } from '@/domain/types';
import { uid, useMimo } from '@/store/useMimo';
import { Button, Card, Field, Option, Page, Pill, st, SumLine } from '@/ui/kit';
import { confirmAction } from '@/ui/confirm';
import { toast } from '@/ui/Toast';
import { ToggleRow } from '@/ui/story/PhotoField';
import { Text } from '@/ui/Text';
import { T } from '@/ui/theme';

const DURATIONS = [15, 20, 30, 45, 60, 90, 120];
const CATEGORIES: { value: Service['category']; label: string }[] = [
  { value: 'sobrancelha', label: 'Sobrancelha' },
  { value: 'maquiagem', label: 'Maquiagem' },
  { value: 'unhas', label: 'Unhas' },
  { value: 'cabelo', label: 'Cabelo' },
  { value: 'cilios', label: 'Cílios' },
  { value: 'depilacao', label: 'Depilação' },
  { value: 'spa', label: 'Spa' },
  { value: 'curso', label: 'Curso' },
  { value: 'outro', label: 'Outro' },
];

export default function EditarServico() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { services, saveService, archiveService, stock } = useMimo();
  const existing = services.find((s) => s.id === id);
  const [s, setS] = useState<Service>(
    existing ?? { id: uid('sv'), name: '', category: 'sobrancelha', priceCents: 0, durationMin: 30, materials: [], active: true },
  );
  const [price, setPrice] = useState(existing ? (existing.priceCents / 100).toFixed(2).replace('.', ',') : '');
  const [otherMin, setOtherMin] = useState(DURATIONS.includes(s.durationMin) ? '' : String(s.durationMin));
  const back = returnDays(s);
  const [otherBack, setOtherBack] = useState(back && !RETURN_OPTIONS.includes(back) ? String(back) : '');
  const setBack = (days: number | null) => {
    setOtherBack('');
    setS({ ...s, returnDays: days });
  };
  const cents = parseBRL(price);
  // texto digitado da quantidade de cada material (vale o número quando é válido)
  const [matText, setMatText] = useState<Record<string, string>>(() =>
    Object.fromEntries(s.materials.map((m) => [m.itemId, fmtQty(m.qtyPerUse)])),
  );
  const items = stock.filter((i) => i.active !== false || s.materials.some((m) => m.itemId === i.id));
  const matOk = s.materials.every((m) => {
    const q = parseQty(matText[m.itemId] ?? '');
    return q != null && q > 0;
  });
  const ok = s.name.trim().length > 1 && cents != null && cents > 0 && s.durationMin > 0 && matOk;
  const matCost = materialCost([s], [s.id], stock);

  const toggleMat = (itemId: string) => {
    if (s.materials.some((m) => m.itemId === itemId)) {
      setS({ ...s, materials: s.materials.filter((m) => m.itemId !== itemId) });
    } else {
      const text = matText[itemId] ?? '1';
      setMatText({ ...matText, [itemId]: text });
      setS({ ...s, materials: [...s.materials, { itemId, qtyPerUse: parseQty(text) ?? 1 }] });
    }
  };
  const setMatQty = (itemId: string, text: string) => {
    setMatText({ ...matText, [itemId]: text });
    const q = parseQty(text);
    if (q != null && q > 0) setS({ ...s, materials: s.materials.map((m) => (m.itemId === itemId ? { ...m, qtyPerUse: q } : m)) });
  };

  const save = () => {
    if (!ok || cents == null) return;
    saveService({ ...s, name: s.name.trim(), priceCents: cents, priceFrom: s.priceFrom || undefined, about: s.about?.trim() || undefined });
    router.back();
    toast('Serviço salvo');
  };

  return (
    <Page draft
      footer={
        <>
          <Button label="Salvar" onPress={save} disabled={!ok} />
          {existing ? (
            <Button
              kind="danger"
              label="Excluir serviço"
              onPress={() =>
                confirmAction('Excluir serviço?', `${s.name} some da tabela e do link de agendamento. Os atendimentos antigos continuam no histórico.`, 'Excluir', () => {
                  archiveService(s.id);
                  router.back();
                  toast('Serviço excluído');
                })
              }
            />
          ) : null}
        </>
      }
    >
      <View style={{ gap: 18 }}>
        <Field label="Nome" value={s.name} onChangeText={(name) => setS({ ...s, name })} placeholder="Ex.: Design + henna" />
        <Field
          label={s.priceFrom ? 'Preço mínimo' : 'Preço'}
          value={price}
          onChangeText={setPrice}
          placeholder="0,00"
          keyboardType="decimal-pad"
          hint={cents && !s.priceFrom ? brl(cents) : undefined}
        />
        <Card>
          <ToggleRow
            label="Mostrar “a partir de”"
            sub={s.priceFrom && cents ? `A cliente vê “a partir de ${brl(cents)}”. Você diz o valor final no atendimento.` : 'Para quando o valor final muda de cliente para cliente.'}
            value={!!s.priceFrom}
            onChange={(priceFrom) => setS({ ...s, priceFrom })}
          />
        </Card>
        <Field
          label="O que está incluso (opcional)"
          value={s.about ?? ''}
          onChangeText={(about) => setS({ ...s, about })}
          placeholder="Ex.: preparação da pele e cílios postiços"
          multiline
          maxLength={MAX_ABOUT}
          hint={`Aparece no seu link, embaixo do nome. ${(s.about ?? '').length} de ${MAX_ABOUT} letras.`}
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
          <Text style={T.label}>Chamar de volta depois de</Text>
          <View style={st.wrap}>
            {RETURN_OPTIONS.map((d) => (
              <Pill key={d} label={`${d} dias`} selected={!otherBack && back === d} onPress={() => setBack(d)} />
            ))}
            <Pill label="Não chamar" selected={!otherBack && back === null} onPress={() => setBack(null)} />
          </View>
          <Field
            label="Outro (dias)"
            value={otherBack}
            keyboardType="number-pad"
            maxLength={3}
            onChangeText={(t) => {
              const n = parseInt(t.replace(/\D/g, ''), 10);
              setOtherBack(n > 0 ? String(Math.min(n, MAX_RETURN_DAYS)) : '');
              if (n > 0) setS({ ...s, returnDays: Math.min(n, MAX_RETURN_DAYS) });
            }}
          />
          <Text style={T.sub}>Vale para quem fez uma vez. Da segunda em diante, o app usa o ritmo da própria cliente neste serviço.</Text>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Categoria</Text>
          <View style={st.wrap}>
            {CATEGORIES.map((c) => (
              <Pill key={c.value} label={c.label} selected={s.category === c.value} onPress={() => setS({ ...s, category: c.value })} />
            ))}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Materiais que gasta (baixa automática)</Text>
          {items.length ? (
            items.map((it) => {
              const sel = s.materials.find((m) => m.itemId === it.id);
              return (
                <View key={it.id} style={{ gap: 6 }}>
                  <Option multi label={it.name} sub={`tem ${fmtQty(it.qty)} ${it.unit}`} selected={!!sel} onPress={() => toggleMat(it.id)} />
                  {sel ? (
                    <View style={{ paddingLeft: 32 }}>
                      <Field
                        label={`Quanto gasta por atendimento (${it.unit})`}
                        value={matText[it.id] ?? ''}
                        onChangeText={(t) => setMatQty(it.id, t)}
                        inputMode="decimal"
                      />
                    </View>
                  ) : null}
                </View>
              );
            })
          ) : (
            <Text style={T.sub}>Cadastre materiais em Ajustes › Materiais e estoque.</Text>
          )}
          {s.materials.length && cents ? (
            <View style={{ gap: 4, paddingTop: 4 }}>
              <SumLine label="Custo de material" value={brl(matCost)} />
              <SumLine bold label="Sobra do preço" value={brl(cents - matCost)} />
            </View>
          ) : null}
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
