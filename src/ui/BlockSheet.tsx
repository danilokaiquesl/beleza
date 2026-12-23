import { useState } from 'react';
import { View } from 'react-native';

import { alreadyBlocked, BLOCK_REASONS, blockConflicts, blockProblem, periodBlocks } from '@/domain/blocks';
import { dayMonth, hhmm } from '@/domain/dates';
import { parseTime } from '@/domain/hours';
import type { Block, DayHours, ISODate } from '@/domain/types';
import { useMimo } from '@/store/useMimo';

import { timeRange } from './appt';
import { Button, Field, Pill, Sheet, TimeField } from './kit';
import { Text } from './Text';
import { C, T } from './theme';

// Folha para tirar um pedaço do dia da agenda: manhã, tarde ou um compromisso
// dela com início e fim. Some do Novo horário e do link de agendamento.

function defaults(hours: DayHours) {
  // primeira hora cheia do expediente, 1h de duração
  const start = Math.ceil(hours.openMin / 60) * 60;
  return { start: hhmm(start), end: hhmm(Math.min(start + 60, hours.closeMin)) };
}

interface Props {
  visible: boolean;
  onClose: () => void;
  date: ISODate;
  hours: DayHours;
  /** bloqueio já existente: abre para editar ou liberar */
  editing?: Block;
}

export function BlockSheet(props: Props) {
  return (
    <Sheet
      visible={props.visible}
      onClose={props.onClose}
      title={props.editing ? 'Horário bloqueado' : 'Bloquear horário'}
      sub={`${dayMonth(props.date)} · some do Novo horário e do seu link de agendamento`}
    >
      {/* remonta a cada abertura para começar do bloqueio certo */}
      {props.visible ? <BlockForm key={props.editing?.id ?? 'novo'} {...props} /> : null}
    </Sheet>
  );
}

function BlockForm({ onClose, date, hours, editing }: Props) {
  const { appointments, clients, blocks, addBlock, updateBlock, removeBlock } = useMimo();
  const [init] = useState(() =>
    editing
      ? {
          start: hhmm(editing.startMin),
          end: hhmm(editing.endMin),
          reason: editing.reason === 'manhã' || editing.reason === 'tarde' ? '' : (editing.reason ?? ''),
        }
      : { ...defaults(hours), reason: '' },
  );
  const [start, setStart] = useState(init.start);
  const [end, setEnd] = useState(init.end);
  const [reason, setReason] = useState(init.reason);

  const s = parseTime(start);
  const e = parseTime(end);
  const problem = blockProblem(s, e);
  const others = blocks.filter((b) => b.id !== editing?.id);
  const conflicts = !problem ? blockConflicts(appointments, date, s!, e!) : [];
  const dup = !problem && alreadyBlocked(others, date, s!, e!);
  const name = (id: string) => clients.find((c) => c.id === id)?.name.split(' ')[0] ?? 'Cliente';
  const periods = periodBlocks(hours);

  function save() {
    if (problem || dup) return;
    const r = reason.trim() || undefined;
    if (editing) updateBlock(editing.id, { startMin: s!, endMin: e!, reason: r });
    else addBlock({ date, startMin: s!, endMin: e!, reason: r });
    onClose();
  }

  return (
    <>
      {!editing && periods.length ? (
        <View style={{ gap: 6 }}>
          <Text style={T.label}>Atalhos</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {periods.map((p) => (
              <Pill
                key={p.label}
                label={`${p.label} ${hhmm(p.startMin)}–${hhmm(p.endMin)}`}
                selected={s === p.startMin && e === p.endMin}
                onPress={() => {
                  setStart(hhmm(p.startMin));
                  setEnd(hhmm(p.endMin));
                }}
              />
            ))}
            <Pill
              label="Dia todo"
              selected={s === hours.openMin && e === hours.closeMin}
              onPress={() => {
                setStart(hhmm(hours.openMin));
                setEnd(hhmm(hours.closeMin));
              }}
            />
          </View>
        </View>
      ) : null}

      <View style={{ gap: 6 }}>
        <Text style={T.label}>Das … às …</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TimeField value={start} onChange={setStart} label="Começa às" />
          <Text style={T.sub}>às</Text>
          <TimeField value={end} onChange={setEnd} label="Termina às" />
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Field label="O que é (opcional)" value={reason} onChangeText={setReason} placeholder="Ex.: dentista, curso, buscar o filho" maxLength={60} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {BLOCK_REASONS.map((r) => (
            <Pill key={r} label={r} selected={reason === r} onPress={() => setReason(reason === r ? '' : r)} />
          ))}
        </View>
        <Text style={T.sub}>Só você vê. A cliente só enxerga que o horário não está livre.</Text>
      </View>

      {problem || dup ? (
        <Text style={[T.sub, { color: C.bad.fg }]}>{problem ?? 'Esse horário já está bloqueado.'}</Text>
      ) : conflicts.length ? (
        <View style={{ gap: 2, backgroundColor: C.warn.bg, borderRadius: 12, padding: 12 }}>
          <Text style={[T.body, { fontWeight: '600', color: C.warn.fg }]}>Já tem atendimento nesse horário</Text>
          {conflicts.map((a) => (
            <Text key={a.id} style={[T.sub, { color: C.warn.fg }]}>
              {timeRange(a)} · {name(a.clientId)}
            </Text>
          ))}
          <Text style={[T.sub, { color: C.warn.fg }]}>O bloqueio não desmarca ninguém. Reagende pela agenda se precisar.</Text>
        </View>
      ) : null}

      <Button
        label={conflicts.length ? 'Bloquear mesmo assim' : editing ? 'Salvar' : 'Bloquear'}
        disabled={!!problem || dup}
        onPress={save}
      />
      {editing ? (
        <Button
          kind="danger"
          label="Liberar horário"
          onPress={() => {
            removeBlock(editing.id);
            onClose();
          }}
        />
      ) : null}
    </>
  );
}
