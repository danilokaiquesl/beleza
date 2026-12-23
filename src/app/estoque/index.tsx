import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { dayMonth, monthKey, today } from '@/domain/dates';
import { brl, parseBRL } from '@/domain/money';
import {
  ADJUST_REASONS,
  fmtDelta,
  fmtQty,
  isLow,
  materialCost,
  parseQty,
  stockValue,
  unitCost,
} from '@/domain/stock';
import type { StockItem, StockMove } from '@/domain/types';
import { useMimo } from '@/store/useMimo';
import { Button, Card, Empty, Field, IconBox, Kpis, List, Page, Pill, Row, Segmented, Sheet, st, Status, SumLine, Toggle } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { C, F, T } from '@/ui/theme';

type Tab = 'materiais' | 'baixas' | 'compras';

function Bar({ item }: { item: StockItem }) {
  // a barra enche até 2x o mínimo ou o tamanho da embalagem, o que for maior
  const max = Math.max(item.packQty, item.minQty * 2, item.qty, 1);
  const pct = Math.min(100, Math.round((item.qty / max) * 100));
  return (
    <View style={{ height: 3, borderRadius: 2, backgroundColor: C.fill2, overflow: 'hidden' }}>
      <View style={{ height: '100%', width: `${pct}%`, borderRadius: 2, backgroundColor: isLow(item) ? C.bad.fg : C.ink2 }} />
    </View>
  );
}

function MaterialPicker({ items, value, onChange }: { items: StockItem[]; value: string; onChange: (id: string) => void }) {
  return (
    <View style={st.wrap}>
      {items.map((i) => (
        <Pill key={i.id} label={i.name} selected={i.id === value} onPress={() => onChange(i.id)} />
      ))}
    </View>
  );
}

function AdjustSheet({ items, initialId, onClose }: { items: StockItem[]; initialId: string; onClose: () => void }) {
  const adjustStock = useMimo((s) => s.adjustStock);
  const [itemId, setItemId] = useState(initialId);
  const [delta, setDelta] = useState(-1);
  const [reason, setReason] = useState(ADJUST_REASONS[0]);
  const [other, setOther] = useState('');
  const item = items.find((i) => i.id === itemId) ?? items[0];
  const to = Math.max(0, +(item.qty + delta).toFixed(3));
  const why = reason === 'Outro' ? other.trim() : reason;

  return (
    <Sheet visible onClose={onClose} title="Ajuste manual" sub="Para perdas, vencidos ou quando a contagem não bate.">
      <MaterialPicker items={items} value={item.id} onChange={(id) => { setItemId(id); setDelta(-1); }} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
        <Button kind="secondary" label="−" onPress={() => setDelta((d) => Math.max(-item.qty, d - 1))} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ fontFamily: F.title, fontSize: 28, lineHeight: 34, color: C.ink }}>
            {delta > 0 ? '+' : delta < 0 ? '−' : ''}{fmtQty(Math.abs(delta))} {item.unit}
          </Text>
          <Text style={T.sub}>de {fmtQty(item.qty)} para {fmtQty(to)} {item.unit}</Text>
        </View>
        <Button kind="secondary" label="+" onPress={() => setDelta((d) => d + 1)} />
      </Card>
      <View style={{ gap: 8 }}>
        <Text style={T.label}>Motivo</Text>
        <View style={st.wrap}>
          {[...ADJUST_REASONS, 'Outro'].map((r) => (
            <Pill key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
        {reason === 'Outro' ? <Field label="Qual motivo?" value={other} onChangeText={setOther} /> : null}
      </View>
      <Button
        label="Salvar ajuste"
        disabled={!delta || !why}
        onPress={() => {
          adjustStock(item.id, delta, why);
          onClose();
        }}
      />
    </Sheet>
  );
}

function BuySheet({ items, initialId, onClose }: { items: StockItem[]; initialId: string; onClose: () => void }) {
  const buyStock = useMimo((s) => s.buyStock);
  const [itemId, setItemId] = useState(initialId);
  const item = items.find((i) => i.id === itemId) ?? items[0];
  const [qty, setQty] = useState(fmtQty(item.packQty));
  const [price, setPrice] = useState((item.packPriceCents / 100).toFixed(2).replace('.', ','));
  const [toFinance, setToFinance] = useState(true);
  const q = parseQty(qty);
  const cents = parseBRL(price);
  const ok = q != null && q > 0 && cents != null && cents >= 0;

  const pick = (id: string) => {
    const it = items.find((i) => i.id === id)!;
    setItemId(id);
    setQty(fmtQty(it.packQty));
    setPrice((it.packPriceCents / 100).toFixed(2).replace('.', ','));
  };

  return (
    <Sheet visible onClose={onClose} title="Registrar compra" sub={`Restam ${fmtQty(item.qty)} ${item.unit}`}>
      <MaterialPicker items={items} value={item.id} onChange={pick} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label={`Quantidade (${item.unit})`} value={qty} onChangeText={setQty} inputMode="decimal" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Valor pago (R$)" value={price} onChangeText={setPrice} inputMode="decimal" />
        </View>
      </View>
      <View style={{ backgroundColor: C.bg, borderRadius: 12, padding: 12, paddingHorizontal: 14 }}>
        <SumLine label={`Custo unitário (${item.unit})`} value={ok ? brl(unitCost({ packQty: q!, packPriceCents: cents! })) : '—'} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={T.body}>Lançar saída no Financeiro</Text>
          <Text style={T.sub}>Desligue para brinde, permuta ou o que já tinha.</Text>
        </View>
        <Toggle label="Lançar saída no Financeiro" value={toFinance} onChange={setToFinance} />
      </View>
      <Button
        label="Registrar compra"
        disabled={!ok}
        onPress={() => {
          buyStock({ itemId: item.id, qty: q!, cents: cents!, toFinance });
          onClose();
        }}
      />
    </Sheet>
  );
}

function moveSub(m: StockMove, ctx: { appt: (id?: string) => string | null }): string {
  const d = m.date === today() ? 'hoje' : dayMonth(m.date);
  if (m.kind === 'compra') return `Compra · ${d}${m.cents != null ? ` · ${brl(m.cents)}` : ''}`;
  if (m.kind === 'ajuste') return `Ajuste manual · ${m.reason ?? ''} · ${d}`;
  return `${ctx.appt(m.appointmentId) ?? 'Atendimento'} · ${d}`;
}

export default function Estoque() {
  const { stock, stockMoves, services, appointments, clients, settings, updateSettings } = useMimo();
  const [tab, setTab] = useState<Tab>('materiais');
  const [sheet, setSheet] = useState<null | { kind: 'buy' | 'adjust'; id: string }>(null);

  const items = useMemo(() => stock.filter((i) => i.active !== false).sort((a, b) => a.name.localeCompare(b.name)), [stock]);
  const low = items.filter(isLow);
  const withMaterial = services.filter((s) => s.active && s.materials.length);
  const avgCost = withMaterial.length
    ? Math.round(withMaterial.reduce((s, v) => s + materialCost(services, [v.id], stock), 0) / withMaterial.length)
    : 0;

  const usedBy = (id: string) =>
    services.filter((s) => s.active && s.materials.some((m) => m.itemId === id)).map((s) => s.name);
  const itemName = (id: string) => stock.find((i) => i.id === id);
  const appt = (id?: string) => {
    const a = appointments.find((x) => x.id === id);
    if (!a) return null;
    const c = clients.find((x) => x.id === a.clientId)?.name ?? 'Cliente';
    const svc = a.serviceIds.map((sid) => services.find((s) => s.id === sid)?.name).filter(Boolean).join(' + ');
    return svc ? `${c} · ${svc}` : c;
  };

  const moves = [...stockMoves].reverse();
  const buys = moves.filter((m) => m.kind === 'compra');
  const month = monthKey(today());
  const buysMonth = buys.filter((m) => monthKey(m.date) === month).reduce((s, m) => s + (m.cents ?? 0), 0);

  return (
    <Page
      footer={
        items.length ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button kind="secondary" label="Ajuste manual" onPress={() => setSheet({ kind: 'adjust', id: (low[0] ?? items[0]).id })} />
            </View>
            <View style={{ flex: 1.4 }}>
              <Button icon="plus" label="Registrar compra" onPress={() => setSheet({ kind: 'buy', id: (low[0] ?? items[0]).id })} />
            </View>
          </View>
        ) : undefined
      }
    >
      <View style={{ gap: 20 }}>
        <Kpis
          items={[
            { label: 'em estoque', value: brl(Math.round(stockValue(items) / 100) * 100).replace(/,00$/, '') },
            { label: 'acabando', value: low.length === 1 ? '1 item' : `${low.length} itens` },
            { label: 'material por serviço (média)', value: brl(avgCost) },
          ]}
        />
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'materiais', label: 'Materiais' },
            { value: 'baixas', label: 'Movimentos' },
            { value: 'compras', label: 'Compras' },
          ]}
        />

        {tab === 'materiais' ? (
          <>
            {items.length ? (
              <List>
                {items.map((i, k) => {
                  const by = usedBy(i.id);
                  return (
                    <Pressable
                      key={i.id}
                      onPress={() => router.push({ pathname: '/estoque/[id]', params: { id: i.id } })}
                      style={({ pressed }) => [st.row, k > 0 && st.rowBorder, { flexDirection: 'column', alignItems: 'stretch', gap: 8 }, pressed && { backgroundColor: C.press }]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={st.rowT} numberOfLines={1}>{i.name}</Text>
                          <Text style={T.sub} numberOfLines={1}>
                            {fmtQty(i.qty)} {i.unit} · {by.length ? by.join(', ') : 'nenhum serviço usa'}
                          </Text>
                        </View>
                        <Status label={isLow(i) ? 'Repor' : 'Ok'} tone={isLow(i) ? 'bad' : 'ok'} />
                      </View>
                      <Bar item={i} />
                    </Pressable>
                  );
                })}
              </List>
            ) : (
              <Empty icon="box" text="Nenhum material ainda. Cadastre o que você usa nos serviços para o Me Mimei dar baixa sozinho." />
            )}
            <Button kind="ghost" icon="plus" label="Novo material" onPress={() => router.push({ pathname: '/estoque/[id]', params: { id: 'novo' } })} />
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[T.body, { fontWeight: '500' }]}>Baixa automática</Text>
                <Text style={T.sub}>Ao finalizar um atendimento, desconta os materiais cadastrados no serviço.</Text>
              </View>
              <Toggle label="Baixa automática" value={settings.autoStock !== false} onChange={(autoStock) => updateSettings({ autoStock })} />
            </Card>
          </>
        ) : null}

        {tab === 'baixas' ? (
          <>
            {moves.length ? (
              <List>
                {moves.slice(0, 100).map((m, k) => {
                  const it = itemName(m.itemId);
                  return (
                    <Row
                      key={m.id}
                      first={k === 0}
                      left={<IconBox name={m.kind === 'compra' ? 'plus' : m.kind === 'ajuste' ? 'edit' : 'box'} />}
                      title={it?.name ?? 'Material'}
                      sub={moveSub(m, { appt })}
                      value={fmtDelta(m, it?.unit ?? '')}
                    />
                  );
                })}
              </List>
            ) : (
              <Empty icon="trend" text="Ainda sem movimentos. As baixas aparecem aqui quando você finaliza um atendimento." />
            )}
            <Text style={T.sub}>As baixas vêm dos atendimentos finalizados. Compras e ajustes manuais ficam marcados.</Text>
          </>
        ) : null}

        {tab === 'compras' ? (
          <>
            {buys.length ? (
              <List>
                {buys.slice(0, 100).map((m, k) => {
                  const it = itemName(m.itemId);
                  return (
                    <Row
                      key={m.id}
                      first={k === 0}
                      title={`${it?.name ?? 'Material'} · ${fmtQty(m.qty)} ${it?.unit ?? ''}`}
                      sub={m.date === today() ? 'hoje' : dayMonth(m.date)}
                      value={brl(m.cents ?? 0)}
                    />
                  );
                })}
              </List>
            ) : (
              <Empty icon="tag" text="Nenhuma compra registrada ainda." />
            )}
            <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={T.sub}>Compras neste mês</Text>
              <Text style={{ fontFamily: F.title, fontSize: 20, color: C.ink }}>{brl(buysMonth)}</Text>
            </Card>
            <Text style={T.sub}>Cada compra entra como saída no Financeiro (categoria material), a não ser que você desligue na hora.</Text>
          </>
        ) : null}
      </View>

      {sheet?.kind === 'adjust' ? <AdjustSheet items={items} initialId={sheet.id} onClose={() => setSheet(null)} /> : null}
      {sheet?.kind === 'buy' ? <BuySheet items={items} initialId={sheet.id} onClose={() => setSheet(null)} /> : null}
    </Page>
  );
}
