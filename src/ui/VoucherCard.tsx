import { StyleSheet, View } from 'react-native';

import { formatDateBR } from '@/domain/dates';
import { brl } from '@/domain/money';
import type { Voucher } from '@/domain/types';

import { Mark } from './Icon';
import { Text } from './Text';
import { F } from './theme';

// O cartão do Vale-mimo: igual na tela dela e na página de quem recebeu, por
// isso as cores são fixas (não seguem o tema claro/escuro).

export const VOUCHER_COLORS: Record<Voucher['color'], { label: string; bg: string; fg: string; soft: string }> = {
  vinho: { label: 'Vinho', bg: '#5C0A24', fg: '#FFFFFF', soft: '#FFC9C4' },
  batom: { label: 'Batom', bg: '#CF1238', fg: '#FFFFFF', soft: '#FFE3E0' },
  noite: { label: 'Noite', bg: '#2A0A14', fg: '#FFF1F0', soft: '#F2A9A6' },
};

export function VoucherCard({
  color,
  business,
  title,
  cents,
  toName,
  fromName,
  message,
  code,
  expiresAt,
  hideValue,
}: {
  color: Voucher['color'];
  business: string;
  title: string;
  cents: number;
  toName: string;
  fromName: string;
  message?: string | null;
  code?: string;
  expiresAt?: string;
  hideValue?: boolean;
}) {
  const c = VOUCHER_COLORS[color];
  return (
    <View style={[s.card, { backgroundColor: c.bg }]}>
      <View style={s.mark} pointerEvents="none">
        <Mark width={190} color={c.soft} />
      </View>
      <View style={{ gap: 2 }}>
        <Text style={{ fontSize: 13.5, fontWeight: '600', color: c.soft }}>Vale-mimo de {business}</Text>
        <Text style={[s.title, { color: c.fg }]}>{title}</Text>
        {hideValue ? null : <Text style={[s.value, { color: c.fg }]}>{brl(cents)}</Text>}
      </View>
      {message?.trim() ? <Text style={{ fontSize: 15, lineHeight: 21, color: c.fg }}>“{message.trim()}”</Text> : null}
      <View style={s.foot}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 13.5, color: c.soft }} numberOfLines={1}>Para {toName.trim() || 'quem você ama'}</Text>
          <Text style={{ fontSize: 13.5, color: c.soft }} numberOfLines={1}>De {fromName.trim() || 'alguém especial'}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {code ? <Text style={[s.code, { color: c.fg }]}>{code}</Text> : null}
          {expiresAt ? <Text style={{ fontSize: 12.5, color: c.soft }}>vale até {formatDateBR(expiresAt)}</Text> : null}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, padding: 20, minHeight: 208, justifyContent: 'space-between', gap: 16, overflow: 'hidden' },
  mark: { position: 'absolute', right: -12, top: 22, opacity: 0.14 },
  title: { fontFamily: F.title, fontSize: 25, lineHeight: 30, letterSpacing: -0.6, maxWidth: '86%' },
  value: { fontFamily: F.title2, fontSize: 18, lineHeight: 24 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  code: { fontFamily: F.title, fontSize: 16, letterSpacing: 0.6 },
});
