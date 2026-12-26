import { router, useIsFocused } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { hhmm, inMinutes, longDay, nowMin, weekday } from '@/domain/dates';
import { brl } from '@/domain/money';
import { panelView, timeChoices, type PanelAppt, type PanelView } from '@/domain/panel';
import type { Appointment, PayMethod } from '@/domain/types';
import { panelUrl } from '@/lib/booking';
import { useClock, useFullscreen, useKeepAwake } from '@/lib/panelScreen';
import { supabaseConfigured } from '@/lib/supabase';
import { useMimo } from '@/store/useMimo';
import { usePrefs } from '@/store/usePrefs';
import { useAccount, watchDay } from '@/sync/engine';
import { FinalPriceFields, useFinalFields, useWithFinals } from '@/ui/FinalPrices';
import { Icon, Wordmark } from '@/ui/Icon';
import { Button, Pill, Sheet, st, Tap, Toggle } from '@/ui/kit';
import { PanelTimeline } from '@/ui/PanelTimeline';
import { MethodPills } from '@/ui/pickers';
import type { IconName } from '@/ui/svgData';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';
import { C, F, R, T } from '@/ui/theme';

// Painel de atendimento, para deixar aberto numa TV ou num tablet do espaço.
// As clientes podem ver a tela: o que aparece vem de src/domain/panel.ts, que
// só deixa passar primeiro nome, serviço e horário. Valor só dentro de Finalizar.

/** Passou disso, pergunta a hora em vez de supor que o toque foi na hora certa. */
const TOLERANCE = 5;

/** Tamanho das letras conforme a tela: lê de longe na TV e cabe no celular deitado. */
function useScale() {
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const u = wide ? Math.min(width / 1280, height / 720) : Math.min(width / 760, height / 1100);
  // celular deitado: sobra pouca altura, então as linhas se juntam
  return { wide, tight: wide && height < 460, z: (n: number, min = 13) => Math.max(min, Math.round(n * u)) };
}
type Z = ReturnType<typeof useScale>['z'];

export default function Painel() {
  const { appointments, clients, services, settings, blocks, checkIn } = useMimo();
  const { panelButtons: buttons, panelServices } = usePrefs();
  const businessOn = useAccount((a) => !!a.session && a.known);
  const offline = useAccount((a) => a.status === 'offline' || a.status === 'error');
  const { day, now } = useClock();
  const { wide, tight, z } = useScale();
  const focused = useIsFocused();
  const full = useFullscreen();
  const [setup, setSetup] = useState(false);
  const [starting, setStarting] = useState<string | null>(null);
  const [settling, setSettling] = useState<string | null>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  useKeepAwake();

  useEffect(() => (businessOn && focused ? watchDay(day) : undefined), [businessOn, focused, day]);

  const hours = settings.hours[weekday(day)];
  const v = panelView({ day, now, appointments, clients, services, blocks, hours });
  const what = (a: PanelAppt) => [panelServices ? a.what : '', a.away ? 'a domicílio' : ''].filter(Boolean).join(', ');

  const start = (a: PanelAppt) => {
    if (timeChoices(a.startMin, nowMin(), TOLERANCE).length > 1) return setStarting(a.id);
    checkIn(a.id);
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const find = (id: string | null) => appointments.find((a) => a.id === id);
  const startAppt = find(starting);
  const finishAppt = find(finishing);
  const who = (id: string | null) => [...v.next, ...v.unsettled, ...('appt' in v.focus ? [v.focus.appt] : [])].find((a) => a.id === id)?.who ?? 'Cliente';

  const pad = z(28, 14);
  const gap = z(22, 10);
  const focus = (
    <Focus v={v} now={now} z={z} tight={tight} what={what} buttons={buttons} closeMin={hours?.closeMin} onStart={start} onFinish={(a) => setFinishing(a.id)} />
  );
  const side = <Side v={v} z={z} fill={wide} what={what} buttons={buttons} max={wide ? 3 : 4} onSettle={(a) => setSettling(a.id)} />;
  const line = <PanelTimeline items={v.items} now={now} height={tight ? 52 : z(118, 66)} font={z(21, 13)} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1, padding: pad, gap }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: z(16, 8) }}>
          <Wordmark width={z(170, 108)} />
          <Text numberOfLines={1} style={{ flex: 1, fontSize: z(22), color: C.muted }}>
            {settings.businessName}
            {wide ? `, ${longDay(day)}` : ''}
          </Text>
          {offline ? <Text style={{ fontSize: z(17), color: C.warn.fg }}>Sem internet</Text> : null}
          <Text style={{ fontFamily: F.title, fontSize: z(50, 24), lineHeight: z(56, 28), letterSpacing: -0.5, color: C.ink, fontVariant: ['tabular-nums'] }}>{hhmm(now)}</Text>
          <View style={{ flexDirection: 'row' }}>
            {full.supported ? <Tool icon="expand" label={full.on ? 'Sair da tela cheia' : 'Tela cheia'} onPress={full.toggle} /> : null}
            <Tool icon="sliders" label="Ajustar painel" onPress={() => setSetup(true)} />
            <Tool icon="close" label="Fechar painel" onPress={leave} />
          </View>
        </View>

        {wide ? (
          <>
            <View style={{ flex: 1, minHeight: 0, flexDirection: 'row', gap }}>
              <View style={{ flex: 1.75, minWidth: 0 }}>{focus}</View>
              <View style={{ flex: 1, minWidth: 0 }}>{side}</View>
            </View>
            {line}
          </>
        ) : (
          <ScrollView contentContainerStyle={{ gap: gap * 1.4, paddingBottom: pad }}>
            {focus}
            {line}
            {side}
          </ScrollView>
        )}
      </View>

      <StartSheet appt={startAppt} who={who(starting)} now={now} onClose={() => setStarting(null)} />
      <SettleSheet appt={find(settling)} who={who(settling)} now={now} canStart={v.focus.kind !== 'agora'} onClose={() => setSettling(null)} />
      <Sheet visible={!!finishAppt} onClose={() => setFinishing(null)} title={`Finalizar ${who(finishing)}`}>
        {finishAppt ? <Finish key={finishAppt.id} a={finishAppt} now={now} onClose={() => setFinishing(null)} /> : null}
      </Sheet>
      <Setup visible={setup} onClose={() => setSetup(false)} />
    </SafeAreaView>
  );
}

function Tool({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.tool, pressed && { backgroundColor: C.soft }]}>
      <Icon name={icon} size={22} color={C.muted} />
    </Pressable>
  );
}

/** Botão do tamanho da tela: grande no tablet, nunca menor que 48. */
function Big({ label, onPress, z, quiet }: { label: string; onPress: () => void; z: Z; quiet?: boolean }) {
  return (
    <Tap
      accessibilityRole="button"
      onPress={onPress}
      scaleTo={0.97}
      style={{ minHeight: z(76, 48), paddingHorizontal: z(34, 18), borderRadius: z(20, 14), alignItems: 'center', justifyContent: 'center', backgroundColor: quiet ? C.wine2 : C.lip }}
    >
      <Text style={{ fontSize: z(27, 16), fontWeight: '700', color: C.onLip }}>{label}</Text>
    </Tap>
  );
}

function Focus({ v, now, z, tight, what, buttons, closeMin, onStart, onFinish }: {
  v: PanelView;
  z: Z;
  what: (a: PanelAppt) => string;
  buttons: boolean;
  closeMin?: number;
  now: number;
  /** celular deitado */
  tight: boolean;
  onStart: (a: PanelAppt) => void;
  onFinish: (a: PanelAppt) => void;
}) {
  const f = v.focus;
  const big = { fontFamily: F.title, fontSize: z(104, tight ? 32 : 40), lineHeight: z(114, tight ? 37 : 46), letterSpacing: -z(3, 1), color: C.onWine };
  const sub = { fontSize: z(30, 16), lineHeight: z(39, 21), color: C.onWine2 };
  const eyebrow = { fontSize: z(28, 15), fontWeight: '600', color: C.onWine2 } as const;

  let body: ReactNode;
  if (f.kind === 'livre') {
    const [title, text] = f.had
      ? ['Por hoje, é só', 'Todos os horários de hoje já passaram.']
      : f.open
        ? ['Dia livre', closeMin != null && now < closeMin ? `Nenhum horário marcado. Aberto até ${hhmm(closeMin)}.` : 'Nenhum horário marcado.']
        : ['Fechado hoje', 'Nenhum horário marcado.'];
    body = (
      <View style={{ flex: 1, justifyContent: 'center', gap: z(10, 4) }}>
        <Text style={big}>{title}</Text>
        <Text style={sub}>{text}</Text>
      </View>
    );
  } else {
    const a = f.appt;
    const line = what(a);
    const title =
      f.kind === 'agora'
        ? 'Em atendimento'
        : v.breakUntil != null
          ? `Pausa até ${hhmm(v.breakUntil)}. Em seguida`
          : f.waitMin > 0
            ? `Próxima, em ${inMinutes(f.waitMin)}`
            : 'Está na hora';
    // só exibição: a cliente que espera lê "terminando", sem cobrar atraso
    const left =
      f.kind === 'agora' ? (
        <Text style={{ fontSize: z(25, 14), color: C.onWine2 }}>
          {f.leftMin > 0 ? `${f.leftMin === 1 ? 'Falta' : 'Faltam'} ${inMinutes(f.leftMin)}` : buttons && f.overMin > 0 ? `${inMinutes(f.overMin)} além do previsto` : 'Terminando'}
        </Text>
      ) : null;
    body = (
      <>
        <Text numberOfLines={1} style={eyebrow}>{tight && line ? `${title}, ${line}` : title}</Text>
        <View style={{ flex: 1, justifyContent: 'center', gap: z(6, 2) }}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={big}>{a.who}</Text>
          {line && !tight ? <Text numberOfLines={2} style={sub}>{line}</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: z(24, 12) }}>
          <View style={{ flex: 1, gap: z(14, 7) }}>
            <View style={{ flexDirection: 'row', justifyContent: f.kind === 'agora' ? 'space-between' : 'flex-start', gap: z(56, 24) }}>
              <Moment label={f.kind === 'agora' ? 'Começou' : 'Começa'} at={a.startMin} z={z} />
              {tight && f.kind === 'agora' ? <View style={{ alignSelf: 'flex-end' }}>{left}</View> : null}
              <Moment label="Termina" at={a.endMin} z={z} right={f.kind === 'agora'} />
            </View>
            {f.kind === 'agora' ? (
              <>
                <View
                  accessibilityRole="progressbar"
                  accessibilityLabel="Andamento do atendimento"
                  accessibilityValue={{ min: 0, max: 100, now: Math.round(f.progress * 100) }}
                  style={{ height: z(14, 7), borderRadius: 7, backgroundColor: C.wine2, overflow: 'hidden' }}
                >
                  <View style={{ width: `${f.progress * 100}%`, height: '100%', borderRadius: 7, backgroundColor: C.blush }} />
                </View>
                {tight ? null : left}
              </>
            ) : null}
          </View>
          {buttons ? (
            <View style={{ flexDirection: tight ? 'row' : 'column', gap: z(12, 8) }}>
              {f.kind === 'proxima' && f.waitMin <= 0 ? (
                <Big z={z} quiet label="Não veio" onPress={() => router.push({ pathname: '/nao-veio', params: { id: a.id, from: 'painel' } })} />
              ) : null}
              <Big z={z} label={f.kind === 'agora' ? 'Finalizar' : 'Começar'} onPress={() => (f.kind === 'agora' ? onFinish(a) : onStart(a))} />
            </View>
          ) : null}
        </View>
      </>
    );
  }
  return <View style={{ flexGrow: 1, backgroundColor: C.wine, borderRadius: z(34, R.hero), padding: z(36, tight ? 12 : 16), gap: z(12, tight ? 3 : 6), minHeight: tight ? 0 : z(380, 200) }}>{body}</View>;
}

function Moment({ label, at, z, right }: { label: string; at: number; z: Z; right?: boolean }) {
  return (
    <View style={{ alignItems: right ? 'flex-end' : 'flex-start' }}>
      <Text style={{ fontSize: z(22), color: C.onWine2 }}>{label}</Text>
      <Text style={{ fontFamily: F.title2, fontSize: z(46, 21), lineHeight: z(52, 25), color: C.onWine, fontVariant: ['tabular-nums'] }}>{hhmm(at)}</Text>
    </View>
  );
}

function Side({ v, z, fill, what, buttons, max, onSettle }: { v: PanelView; z: Z; fill: boolean; what: (a: PanelAppt) => string; buttons: boolean; max: number; onSettle: (a: PanelAppt) => void }) {
  // horário que passou sem registro: só quem mexe no painel precisa saber
  const open = buttons ? v.unsettled : [];
  const list = v.next.slice(0, open.length ? max - 1 : max);
  const more = v.next.length - list.length;
  return (
    <View style={[{ gap: z(14, 6) }, fill && { flex: 1 }]}>
      <Text style={{ fontFamily: F.title, fontSize: z(30, 16), color: C.ink }}>Depois</Text>
      <View style={fill && { flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {list.length ? (
          list.map((a, i) => (
            <View key={a.id} style={[{ flexDirection: 'row', gap: z(18, 10), paddingVertical: z(15, 6) }, i > 0 && { borderTopWidth: 1, borderTopColor: C.line }]}>
              <Text style={{ fontFamily: F.title2, fontSize: z(32, 16), lineHeight: z(40, 21), color: C.lipText, fontVariant: ['tabular-nums'] }}>{hhmm(a.startMin)}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontSize: z(32, 16), lineHeight: z(40, 21), fontWeight: '600', color: C.ink }}>{a.who}</Text>
                {what(a) ? <Text numberOfLines={1} style={{ fontSize: z(22), lineHeight: z(30, 18), color: C.muted }}>{what(a)}</Text> : null}
              </View>
            </View>
          ))
        ) : (
          <Text style={{ fontSize: z(24, 14), lineHeight: z(32, 20), color: C.muted }}>Ninguém marcado depois.</Text>
        )}
        {more > 0 ? <Text style={{ fontSize: z(22), color: C.muted, paddingTop: z(10, 4) }}>e mais {more} hoje</Text> : null}
      </View>
      {open.length ? (
        <Tap
          accessibilityRole="button"
          onPress={() => onSettle(open[0])}
          style={{ minHeight: 48, borderRadius: z(18, 12), paddingHorizontal: z(18, 12), paddingVertical: z(12, 6), justifyContent: 'center', backgroundColor: C.warn.bg }}
        >
          <Text numberOfLines={2} style={{ fontSize: z(21, 14), fontWeight: '600', color: C.warn.fg }}>
            {open[0].who}, {hhmm(open[0].startMin)}: contar como foi{open.length > 1 ? ` (mais ${open.length - 1})` : ''}
          </Text>
        </Tap>
      ) : null}
    </View>
  );
}

function StartSheet({ appt, who, now, onClose }: { appt?: Appointment; who: string; now: number; onClose: () => void }) {
  const checkIn = useMimo((x) => x.checkIn);
  const go = (at: number) => {
    if (appt) checkIn(appt.id, at);
    onClose();
  };
  return (
    <Sheet visible={!!appt} onClose={onClose} title={`Que horas ${who} começou?`}>
      <Button label={`Agora, ${hhmm(now)}`} onPress={() => go(now)} />
      {appt ? <Button kind="secondary" label={`No horário marcado, ${hhmm(appt.startMin)}`} onPress={() => go(appt.startMin)} /> : null}
    </Sheet>
  );
}

/** O horário passou sem nenhum toque: ela atrasou, já atendeu ou a cliente não veio. */
function SettleSheet({ appt, who, now, canStart, onClose }: { appt?: Appointment; who: string; now: number; canStart: boolean; onClose: () => void }) {
  const checkIn = useMimo((x) => x.checkIn);
  const then = (go: (id: string) => void) => () => {
    onClose();
    if (appt) go(appt.id);
  };
  return (
    <Sheet visible={!!appt} onClose={onClose} title={`Como foi com ${who}?`} sub={appt ? `Estava marcada para ${hhmm(appt.startMin)}.` : undefined}>
      <Button label="Já atendi" icon="check" onPress={then((id) => router.push({ pathname: '/acertar', params: { id } }))} />
      {canStart ? <Button kind="secondary" label={`Vou começar agora, ${hhmm(now)}`} onPress={then((id) => checkIn(id, now))} /> : null}
      <Button kind="secondary" label="Não veio ou remarcou" onPress={then((id) => router.push({ pathname: '/nao-veio', params: { id, from: 'painel' } }))} />
    </Sheet>
  );
}

function Finish({ a, now, onClose }: { a: Appointment; now: number; onClose: () => void }) {
  const settle = useMimo((s) => s.settle);
  const [method, setMethod] = useState<PayMethod>('pix');
  const began = a.arrivedAtMin ?? a.startMin;
  const planned = began + a.durationMin;
  const times = timeChoices(planned, now, TOLERANCE);
  // null = agora, que continua andando enquanto a folha está aberta
  const [at, setAt] = useState<number | null>(null);
  const fields = useFinalFields((a.prices ?? []).filter((p) => p.finalCents == null));
  const { due } = useWithFinals(a, fields.finals);

  const save = () => {
    settle(a.id, { date: a.date, startMin: a.startMin, arrivedAtMin: began, finishedAtMin: at ?? now, finals: fields.finals ?? {}, receivedCents: due, method });
    onClose();
    toast('Atendimento finalizado');
  };
  return (
    <>
      {times.length > 1 ? (
        <View style={{ gap: 8 }}>
          <Text style={T.label}>Que horas terminou?</Text>
          <View style={st.wrap}>
            <Pill label={`Agora, ${hhmm(now)}`} selected={at == null} onPress={() => setAt(null)} />
            <Pill label={`No previsto, ${hhmm(planned)}`} selected={at != null} onPress={() => setAt(planned)} />
          </View>
        </View>
      ) : null}
      <FinalPriceFields fields={fields} />
      {due > 0 ? <MethodPills value={method} onChange={setMethod} /> : <Text style={T.sub}>Já está tudo pago.</Text>}
      <Button label={due > 0 ? `Finalizar e receber ${brl(due)}` : 'Finalizar'} icon="check" onPress={save} disabled={!fields.finals} />
      <Button
        kind="ghost"
        label="Acertar horas ou valor"
        onPress={() => {
          onClose();
          router.push({ pathname: '/acertar', params: { id: a.id } });
        }}
      />
    </>
  );
}

function Setup({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { panelButtons, panelServices, set } = usePrefs();
  const line = (title: string, sub: string, value: boolean, onChange: (v: boolean) => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[T.body, { fontWeight: '600' }]}>{title}</Text>
        <Text style={T.sub}>{sub}</Text>
      </View>
      <Toggle label={title} value={value} onChange={onChange} />
    </View>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title="Ajustar painel" sub="Vale só para esta tela.">
      {line('Botões de começar e finalizar', 'Desligue na TV que as clientes veem.', panelButtons, (v) => set({ panelButtons: v }))}
      {line('Mostrar o serviço', 'Desligado, aparece só o primeiro nome e o horário.', panelServices, (v) => set({ panelServices: v }))}
      {supabaseConfigured ? (
        <Text style={T.sub}>
          Para abrir em outra tela, entre com a sua conta em {panelUrl().replace(/^https?:\/\//, '')}. O que você marcar no celular aparece lá em alguns segundos.
        </Text>
      ) : null}
      <Button kind="ghost" label="Pronto" onPress={onClose} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  tool: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
