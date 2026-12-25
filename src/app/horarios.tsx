import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { hhmm } from '@/domain/dates';
import { DAY_NAMES, parseTime, WEEK_ORDER, weekProblems } from '@/domain/hours';
import type { DayHours, Settings, Weekday } from '@/domain/types';
import { supabaseConfigured } from '@/lib/supabase';
import { useMimo } from '@/store/useMimo';
import { useDense } from '@/ui/desktop';
import { Button, Card, dk, Field, List, Page, Pill, Segmented, st, Toggle } from '@/ui/kit';
import { toast } from '@/ui/Toast';
import { Text } from '@/ui/Text';
import { C, T } from '@/ui/theme';

// Agenda e local › Dias e horários abertos, com almoço igual todo dia ou por dia.
// Edita um rascunho e só grava ao tocar em Salvar (aí sincroniza com a nuvem).

interface DayDraft {
  on: boolean;
  open: string;
  close: string;
  lunch: boolean;
  ls: string;
  le: string;
}

/** Minutos que o último atendimento pode passar do fechamento. */
const OVERTIME = [0, 15, 30, 45, 60];
const MAX_OVERTIME = 180;

type LunchMode = 'same' | 'per';

const DEFAULT_LUNCH = { ls: '12:00', le: '13:00' };

function initial(hours: Settings['hours']) {
  const days = {} as Record<Weekday, DayDraft>;
  for (const wd of WEEK_ORDER) {
    const h = hours[wd];
    const hasLunch = h?.lunchStartMin != null && h?.lunchEndMin != null;
    days[wd] = {
      on: !!h,
      open: hhmm(h?.openMin ?? 9 * 60),
      close: hhmm(h?.closeMin ?? 18 * 60),
      lunch: hasLunch,
      ls: hasLunch ? hhmm(h!.lunchStartMin!) : DEFAULT_LUNCH.ls,
      le: hasLunch ? hhmm(h!.lunchEndMin!) : DEFAULT_LUNCH.le,
    };
  }
  const open = WEEK_ORDER.filter((wd) => days[wd].on);
  const withLunch = open.filter((wd) => days[wd].lunch);
  const first = withLunch[0];
  const allSame =
    withLunch.length === open.length &&
    withLunch.every((wd) => days[wd].ls === days[first].ls && days[wd].le === days[first].le);
  return {
    days,
    lunchOn: withLunch.length > 0,
    mode: (withLunch.length === 0 || allSame ? 'same' : 'per') as LunchMode,
    same: first ? { ls: days[first].ls, le: days[first].le } : DEFAULT_LUNCH,
  };
}

function TimeBox({ value, onChange, label, bad }: { value: string; onChange: (t: string) => void; label: string; bad?: boolean }) {
  const dense = useDense();
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      onBlur={() => {
        const m = parseTime(value);
        if (m != null) onChange(hhmm(m));
      }}
      inputMode="numeric"
      maxLength={5}
      selectTextOnFocus
      style={[st.timeIn, dense && dk.input, bad && { borderColor: C.bad.fg }]}
    />
  );
}

function Pair(props: { a: string; b: string; onA: (t: string) => void; onB: (t: string) => void; labelA: string; labelB: string }) {
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <TimeBox value={props.a} onChange={props.onA} label={props.labelA} bad={parseTime(props.a) == null} />
      <Text style={T.sub}>às</Text>
      <TimeBox value={props.b} onChange={props.onB} label={props.labelB} bad={parseTime(props.b) == null} />
    </View>
  );
}

const dayLabel = { width: 44, fontSize: 15, fontWeight: '500' as const, color: C.ink };

export default function Horarios() {
  const settings = useMimo((s) => s.settings);
  const updateSettings = useMimo((s) => s.updateSettings);
  const [init] = useState(() => initial(settings.hours));
  const [days, setDays] = useState(init.days);
  const [lunchOn, setLunchOn] = useState(init.lunchOn);
  const [mode, setMode] = useState<LunchMode>(init.mode);
  const [same, setSame] = useState(init.same);
  // o banco sem a migração 0011 não conhece a tolerância: a opção espera ela chegar
  const canOvertime = !supabaseConfigured || settings.overtimeMin != null;
  const [overtime, setOvertime] = useState(settings.overtimeMin ?? 0);
  const [otherText, setOtherText] = useState(OVERTIME.includes(overtime) ? '' : String(overtime));
  const [problems, setProblems] = useState<string[]>([]);

  const patch = (wd: Weekday, p: Partial<DayDraft>) => setDays((d) => ({ ...d, [wd]: { ...d[wd], ...p } }));
  const openDays = WEEK_ORDER.filter((wd) => days[wd].on);

  function build(): { hours: Settings['hours']; errors: string[] } {
    const hours: Settings['hours'] = {};
    const errors: string[] = [];
    for (const wd of openDays) {
      const d = days[wd];
      const openMin = parseTime(d.open);
      const closeMin = parseTime(d.close);
      if (openMin == null || closeMin == null) {
        errors.push(`${DAY_NAMES[wd]}: horário inválido (use 09:00)`);
        continue;
      }
      const h: DayHours = { openMin, closeMin };
      const useLunch = lunchOn && (mode === 'same' || d.lunch);
      if (useLunch) {
        const ls = parseTime(mode === 'same' ? same.ls : d.ls);
        const le = parseTime(mode === 'same' ? same.le : d.le);
        if (ls == null || le == null) {
          errors.push(`${DAY_NAMES[wd]}: almoço inválido (use 12:00)`);
          continue;
        }
        h.lunchStartMin = ls;
        h.lunchEndMin = le;
      }
      hours[wd] = h;
    }
    if (canOvertime && otherText && !(/^\d+$/.test(otherText) && overtime <= MAX_OVERTIME)) {
      errors.push(`Tolerância: use minutos, até ${MAX_OVERTIME}`);
    }
    return { hours, errors: [...errors, ...weekProblems(hours)] };
  }

  function save() {
    const { hours, errors } = build();
    setProblems(errors);
    if (errors.length) return;
    updateSettings({ hours, ...(canOvertime && { overtimeMin: overtime }) });
    toast('Horários salvos');
    if (router.canGoBack()) router.back();
    else router.replace('/ajustes');
  }

  return (
    <Page draft
      footer={
        <>
          {problems.length ? (
            <View style={{ gap: 2, backgroundColor: C.bad.bg, borderRadius: 12, padding: 12 }}>
              <Text style={[T.body, { fontWeight: '600', color: C.bad.fg }]}>Confira antes de salvar</Text>
              {problems.map((p) => (
                <Text key={p} style={[T.sub, { color: C.bad.fg }]}>{p}</Text>
              ))}
            </View>
          ) : null}
          <Button label="Salvar horários" onPress={save} />
        </>
      }
    >
      <View style={{ gap: 28 }}>
        <View style={{ gap: 12 }}>
          <View>
            <Text style={T.title}>Dias e horários abertos</Text>
            <Text style={T.sub}>Só esses horários aparecem na agenda e no seu link de agendamento.</Text>
          </View>
          <List>
            {WEEK_ORDER.map((wd, i) => {
              const d = days[wd];
              return (
                <View key={wd} style={[st.row, i > 0 && st.rowBorder, { gap: 8, paddingVertical: 8 }]}>
                  <Text style={dayLabel}>{DAY_NAMES[wd].slice(0, 3)}</Text>
                  {d.on ? (
                    <Pair
                      a={d.open}
                      b={d.close}
                      onA={(open) => patch(wd, { open })}
                      onB={(close) => patch(wd, { close })}
                      labelA={`${DAY_NAMES[wd]}: abre`}
                      labelB={`${DAY_NAMES[wd]}: fecha`}
                    />
                  ) : (
                    <Text style={[T.sub, { flex: 1 }]}>Fechado</Text>
                  )}
                  <Toggle label={`Abrir ${DAY_NAMES[wd]}`} value={d.on} onChange={(on) => patch(wd, { on })} />
                </View>
              );
            })}
          </List>
        </View>

        <View style={{ gap: 12 }}>
          <View style={st.secH}>
            <View style={{ flex: 1 }}>
              <Text style={[T.title, { fontSize: 16 }]}>Horário de almoço</Text>
              <Text style={T.sub}>Fica bloqueado na agenda e no link.</Text>
            </View>
            <Toggle label="Pausa para almoço" value={lunchOn} onChange={setLunchOn} />
          </View>
          {lunchOn ? (
            <>
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'same', label: 'Igual todo dia' },
                  { value: 'per', label: 'Por dia' },
                ]}
              />
              {mode === 'same' ? (
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12 }}>
                  <Text style={[dayLabel, { width: 56 }]}>Todos</Text>
                  <Pair
                    a={same.ls}
                    b={same.le}
                    onA={(ls) => setSame((x) => ({ ...x, ls }))}
                    onB={(le) => setSame((x) => ({ ...x, le }))}
                    labelA="Almoço: começa"
                    labelB="Almoço: termina"
                  />
                </Card>
              ) : openDays.length ? (
                <List>
                  {openDays.map((wd, i) => {
                    const d = days[wd];
                    return (
                      <View key={wd} style={[st.row, i > 0 && st.rowBorder, { gap: 8, paddingVertical: 8 }]}>
                        <Text style={dayLabel}>{DAY_NAMES[wd].slice(0, 3)}</Text>
                        {d.lunch ? (
                          <Pair
                            a={d.ls}
                            b={d.le}
                            onA={(ls) => patch(wd, { ls })}
                            onB={(le) => patch(wd, { le })}
                            labelA={`${DAY_NAMES[wd]}: almoço começa`}
                            labelB={`${DAY_NAMES[wd]}: almoço termina`}
                          />
                        ) : (
                          <Text style={[T.sub, { flex: 1 }]}>Sem pausa</Text>
                        )}
                        <Toggle label={`Almoço na ${DAY_NAMES[wd]}`} value={d.lunch} onChange={(lunch) => patch(wd, { lunch })} />
                      </View>
                    );
                  })}
                </List>
              ) : (
                <Text style={T.sub}>Abra pelo menos um dia para definir o almoço.</Text>
              )}
            </>
          ) : null}
        </View>

        {canOvertime ? (
          <View style={{ gap: 12 }}>
            <View>
              <Text style={[T.title, { fontSize: 16 }]}>Tolerância no fim do dia</Text>
              <Text style={T.sub}>Quanto o último atendimento pode passar do horário de fechar.</Text>
            </View>
            <View style={st.wrap}>
              {OVERTIME.map((m) => (
                <Pill key={m} label={m ? `${m} min` : 'Sem'} selected={!otherText && overtime === m} onPress={() => { setOvertime(m); setOtherText(''); }} />
              ))}
            </View>
            <Field
              label="Outro (minutos)"
              value={otherText}
              onChangeText={(t) => {
                setOtherText(t.trim());
                setOvertime(Number(t.trim()) || 0);
              }}
              placeholder="Ex.: 20"
              keyboardType="number-pad"
              maxLength={3}
            />
            <Text style={T.sub}>
              {overtime > 0
                ? `Faltando 30 min para fechar, ainda cabe um serviço de até ${30 + overtime} min. Vale na agenda e no link, sem mexer no almoço, nos bloqueios nem em outras clientes.`
                : 'Todo atendimento termina até a hora de fechar.'}
            </Text>
          </View>
        ) : null}

        <Text style={T.sub}>Atendimentos já marcados não mudam. Mudar o horário só vale para os próximos agendamentos.</Text>
      </View>
    </Page>
  );
}
