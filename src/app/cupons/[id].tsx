import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { plural, whatsappShare } from '@/domain/clients';
import {
  codeTaken,
  countedUses,
  couponLabel,
  couponMessage,
  couponResult,
  couponRules,
  couponState,
  isValidCouponCode,
  normalizeCoupon,
  type CouponState,
} from '@/domain/coupons';
import { addDays, dayMonth, formatDateBR, parseDateBR, today } from '@/domain/dates';
import { brl, parseBRL } from '@/domain/money';
import type { Coupon } from '@/domain/types';
import { couponUrl, loadLink } from '@/lib/booking';
import { uid, useMimo } from '@/store/useMimo';
import { syncNow, useAccount } from '@/sync/engine';
import { BigTitle, Button, Card, Empty, Field, List, Page, Pill, Row, Section, Segmented, st, Status, SumLine, Toggle } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { T } from '@/ui/theme';

const PERCENTS = [10, 15, 20];
const VALUES = [1000, 2000, 3000];
const DAYS = [7, 15, 30];
const STATE: Record<CouponState, { label: string; tone: 'ok' | 'warn' | 'neutral' }> = {
  ativo: { label: 'Valendo', tone: 'ok' },
  pausado: { label: 'Pausado', tone: 'neutral' },
  vencido: { label: 'Vencido', tone: 'warn' },
  esgotado: { label: 'Chegou no limite', tone: 'warn' },
};

export default function CupomTela() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useMimo((s) => s.coupons.find((x) => x.id === id));
  const [editing, setEditing] = useState(false);
  if (id === 'novo') return <CouponForm onDone={(x) => router.replace(`/cupons/${x.id}`)} />;
  if (!c) return <Page><Empty icon="tag" text="Cupom não encontrado." /></Page>;
  return editing ? <CouponForm coupon={c} onDone={() => setEditing(false)} /> : <CouponView c={c} onEdit={() => setEditing(true)} />;
}

function CouponView({ c, onEdit }: { c: Coupon; onEdit: () => void }) {
  const { coupons, couponUses, appointments, clients, settings, saveCoupon } = useMimo();
  const online = useAccount((a) => a.coupons && !!a.session);
  const [slug, setSlug] = useState<string | null>(null);
  useEffect(() => {
    if (!online) return;
    let alive = true;
    loadLink().then((r) => alive && setSlug(r?.link.enabled ? r.link.slug : null)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [online]);

  const state = couponState(c, couponUses, appointments, today());
  const r = couponResult(c.id, couponUses, appointments);
  const uses = countedUses(c.id, couponUses, appointments).sort((a, b) => b.appt.date.localeCompare(a.appt.date));

  const share = () => {
    if (online) syncNow(); // o cupom precisa estar na nuvem quando a cliente abrir
    Linking.openURL(whatsappShare(couponMessage(c, settings.businessName, slug ? couponUrl(slug, c.code) : undefined)));
  };
  const toggle = () => {
    if (!c.active && codeTaken(c.code, coupons, c.id)) return toast('Já existe outro cupom valendo com esse código.');
    saveCoupon({ ...c, active: !c.active });
    toast(c.active ? 'Cupom pausado' : 'Cupom valendo de novo');
  };

  return (
    <Page headAction footer={state === 'ativo' ? <Button icon="wa" label="Divulgar no WhatsApp" onPress={share} /> : undefined}>
      <View style={{ gap: 24 }}>
        <View style={{ gap: 10 }}>
          <Status label={STATE[state].label} tone={STATE[state].tone} />
          <View style={{ gap: 2 }}>
            <BigTitle>{c.code}</BigTitle>
            <Text style={T.body}>{couponLabel(c)}</Text>
            <Text style={T.sub}>{couponRules(c)}</Text>
          </View>
        </View>

        <Card style={{ gap: 8 }}>
          <SumLine label="Horários com o cupom" value={c.maxUses ? `${r.uses} de ${c.maxUses}` : String(r.uses)} />
          <SumLine label="Desconto dado" value={brl(r.discountCents)} />
          <SumLine label="Valor dos atendimentos" value={brl(r.broughtCents)} bold />
          <Text style={T.sub}>Os valores contam só os atendimentos concluídos, já com o desconto.</Text>
        </Card>

        {c.winBack ? <Text style={T.sub}>Este cupom vai na mensagem de “Quem chamar hoje”.</Text> : null}
        {!online ? <Text style={T.sub}>O link de agendamento ainda não aceita cupom. Por enquanto, aplique você ao marcar ou no atendimento.</Text> : null}

        {uses.length ? (
          <Section title="Quem usou">
            <List>
              {uses.map(({ use, appt }, i) => (
                <Row
                  key={use.id}
                  first={i === 0}
                  title={clients.find((x) => x.id === appt.clientId)?.name ?? 'Cliente'}
                  sub={`${dayMonth(appt.date)}, ${appt.status === 'concluido' ? 'atendida' : 'marcada'}`}
                  value={`−${brl(use.amountCents)}`}
                  onPress={() => router.push(`/atendimento/${appt.id}`)}
                />
              ))}
            </List>
          </Section>
        ) : null}

        <View style={{ gap: 8 }}>
          <Button kind="secondary" label="Editar cupom" onPress={onEdit} />
          <Button kind="ghost" label={c.active ? 'Pausar cupom' : 'Voltar a valer'} onPress={toggle} />
        </View>
      </View>
    </Page>
  );
}

function CouponForm({ coupon, onDone }: { coupon?: Coupon; onDone: (c: Coupon) => void }) {
  const { coupons, saveCoupon } = useMimo();
  const [code, setCode] = useState(coupon?.code ?? '');
  const [kind, setKind] = useState<Coupon['kind']>(coupon?.kind ?? 'percentual');
  const [percent, setPercent] = useState(String(coupon?.percent ?? 10));
  const [value, setValue] = useState(brl(coupon?.amountCents ?? 1000));
  const [expires, setExpires] = useState(coupon ? (coupon.expiresAt ? formatDateBR(coupon.expiresAt) : '') : formatDateBR(addDays(today(), 30)));
  const [max, setMax] = useState(coupon?.maxUses ? String(coupon.maxUses) : '');
  const [who, setWho] = useState<'todas' | 'uma' | 'nova'>(coupon ? (coupon.firstVisit ? 'nova' : coupon.oncePerClient ? 'uma' : 'todas') : 'uma');
  const [winBack, setWinBack] = useState(coupon?.winBack ?? false);

  const clean = normalizeCoupon(code);
  const pct = Number(percent);
  const cents = parseBRL(value) ?? 0;
  const offOk = kind === 'percentual' ? Number.isInteger(pct) && pct >= 1 && pct <= 100 : cents > 0;
  const until = expires.trim() ? parseDateBR(expires, new Date().getFullYear()) : undefined;
  // uma data que já estava salva pode continuar no passado
  const dateOk = !expires.trim() || (!!until && (until >= today() || until === coupon?.expiresAt));
  const taken = codeTaken(clean, coupons, coupon?.id);
  const ok = isValidCouponCode(clean) && !taken && offOk && dateOk;
  const label = couponLabel({ kind, percent: pct, amountCents: cents });

  const save = () => {
    if (!ok) return;
    const c: Coupon = {
      id: coupon?.id ?? uid(),
      code: clean,
      kind,
      percent: kind === 'percentual' ? pct : undefined,
      amountCents: kind === 'valor' ? cents : undefined,
      expiresAt: until,
      maxUses: Number(max) || undefined,
      oncePerClient: who !== 'todas',
      firstVisit: who === 'nova',
      winBack: winBack && who !== 'nova',
      active: coupon?.active ?? true,
      createdAt: coupon?.createdAt ?? today(),
    };
    saveCoupon(c);
    onDone(c);
    toast(coupon ? 'Cupom salvo' : 'Cupom criado');
  };

  return (
    <Page
      draft
      footer={
        <>
          <Button
            label={ok ? (coupon ? 'Salvar' : `Criar ${clean}`) : !isValidCouponCode(clean) || taken ? 'Escolha o código' : !offOk ? 'Confira o desconto' : 'Confira a validade'}
            onPress={save}
            disabled={!ok}
          />
          {coupon ? <Button kind="ghost" label="Voltar sem salvar" onPress={() => onDone(coupon)} /> : null}
        </>
      }
    >
      <View style={{ gap: 24 }}>
        <Section title="Código">
          <Field
            label="O que a cliente escreve"
            value={code}
            onChangeText={(t) => setCode(normalizeCoupon(t))}
            placeholder="Ex.: VOLTA10"
            autoCapitalize="characters"
            autoCorrect={false}
            error={taken ? 'Já existe um cupom valendo com esse código.' : undefined}
            hint="De 3 a 20 letras e números, sem espaço."
          />
        </Section>

        <Section title="Desconto">
          <Segmented<Coupon['kind']>
            value={kind}
            onChange={setKind}
            options={[
              { value: 'percentual', label: 'Porcentagem' },
              { value: 'valor', label: 'Valor em reais' },
            ]}
          />
          {kind === 'percentual' ? (
            <>
              <View style={st.wrap}>
                {PERCENTS.map((p) => (
                  <Pill key={p} label={`${p}%`} selected={pct === p} onPress={() => setPercent(String(p))} />
                ))}
              </View>
              <Field label="Porcentagem" value={percent} onChangeText={(t) => setPercent(t.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" error={offOk ? undefined : 'Use de 1 a 100.'} />
            </>
          ) : (
            <>
              <View style={st.wrap}>
                {VALUES.map((v) => (
                  <Pill key={v} label={brl(v)} selected={cents === v} onPress={() => setValue(brl(v))} />
                ))}
              </View>
              <Field label="Valor" value={value} onChangeText={setValue} keyboardType="decimal-pad" error={offOk ? undefined : 'Escreva um valor, como 15,00.'} />
            </>
          )}
          <Text style={T.sub}>{offOk ? `${label} nos serviços. ` : ''}A taxa de deslocamento não entra no desconto.</Text>
        </Section>

        <Section title="Até quando">
          <View style={st.wrap}>
            {DAYS.map((n) => {
              const d = formatDateBR(addDays(today(), n));
              return <Pill key={n} label={`${n} dias`} selected={expires === d} onPress={() => setExpires(d)} />;
            })}
            <Pill label="Sem validade" selected={!expires.trim()} onPress={() => setExpires('')} />
          </View>
          <Field
            label="Último dia para marcar com ele"
            value={expires}
            onChangeText={setExpires}
            placeholder="Sem validade"
            keyboardType="numbers-and-punctuation"
            error={dateOk ? undefined : 'Use uma data de hoje em diante, como 31/01/2027.'}
          />
        </Section>

        <Section title="Quem pode usar">
          <View style={st.wrap}>
            <Pill label="Uma vez por cliente" selected={who === 'uma'} onPress={() => setWho('uma')} />
            <Pill label="Só na primeira visita" selected={who === 'nova'} onPress={() => setWho('nova')} />
            <Pill label="Sempre que quiser" selected={who === 'todas'} onPress={() => setWho('todas')} />
          </View>
          <Field
            label="Limite de usos (opcional)"
            value={max}
            onChangeText={(t) => setMax(t.replace(/\D/g, '').slice(0, 4))}
            placeholder="Sem limite"
            keyboardType="number-pad"
            hint={Number(max) ? `Para de valer depois de ${plural(Number(max), 'horário marcado', 'horários marcados')}.` : undefined}
          />
        </Section>

        {who !== 'nova' ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontWeight: '600' }]}>Mandar para quem sumiu</Text>
              <Text style={T.sub}>Vai na mensagem de “Quem chamar hoje”. Só um cupom por vez.</Text>
            </View>
            <Toggle value={winBack} onChange={setWinBack} label="Mandar para quem sumiu" />
          </Card>
        ) : null}
      </View>
    </Page>
  );
}
