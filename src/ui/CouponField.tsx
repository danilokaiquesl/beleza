import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { couponLabel, couponRules, normalizeCoupon } from '@/domain/coupons';
import { brl } from '@/domain/money';
import { bookingError, type PublicCoupon } from '@/domain/publicBooking';
import type { Coupon } from '@/domain/types';
import { checkCoupon, fetchCouponOpen } from '@/lib/booking';

import { Icon } from './Icon';
import { Button, Card, Field } from './kit';
import { usePaint } from './paint';
import { Text } from './Text';
import { T } from './theme';

// Cupom na página da cliente. O campo só aparece quando a dona tem algum cupom
// valendo, ou quando a cliente chegou por um link de cupom.

/** O cupom do banco no formato das contas do app. */
export function asCoupon(c: PublicCoupon): Pick<Coupon, 'kind' | 'percent' | 'amountCents' | 'expiresAt' | 'firstVisit' | 'oncePerClient'> {
  return {
    kind: c.kind,
    percent: c.percent ?? undefined,
    amountCents: c.amount_cents ?? undefined,
    expiresAt: c.expires_at ?? undefined,
    firstVisit: c.first_visit,
    oncePerClient: c.once_per_client,
  };
}

export function useCoupon(slug: string, fromLink: string) {
  const [open, setOpen] = useState(!!fromLink);
  const [text, setText] = useState(normalizeCoupon(fromLink));
  const [applied, setApplied] = useState<PublicCoupon | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    fetchCouponOpen(slug).then((on) => alive && on && setOpen(true)).catch(() => undefined);
    if (fromLink) {
      checkCoupon(slug, fromLink)
        .then((c) => alive && setApplied(c))
        .catch((e) => alive && setErr(bookingError(e instanceof Error ? e.message : String(e))));
    }
    return () => {
      alive = false;
    };
  }, [slug, fromLink]);

  return {
    open,
    text,
    applied,
    busy,
    err,
    /** escreveu um código e ainda não aplicou */
    pending: open && !applied && !!text && !err,
    type: (t: string) => {
      setText(t);
      setErr('');
    },
    apply: async () => {
      setErr('');
      setBusy(true);
      try {
        setApplied(await checkCoupon(slug, text));
      } catch (e) {
        setErr(bookingError(e instanceof Error ? e.message : String(e)));
      } finally {
        setBusy(false);
      }
    },
    remove: () => {
      setApplied(null);
      setText('');
      setErr('');
    },
  };
}

export function CouponField({ coupon, off }: { coupon: ReturnType<typeof useCoupon>; off: number }) {
  const { open, applied, text, err, busy } = coupon;
  const paint = usePaint();
  if (!open) return null;
  return (
    <View style={{ gap: 12 }}>
      <Text style={T.title}>Cupom de desconto</Text>
      {applied ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="tag" size={22} color={paint.lipText} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[T.body, { fontWeight: '600' }]}>{applied.code}, {couponLabel(asCoupon(applied))}</Text>
            <Text style={T.sub}>{off ? `Você economiza ${brl(off)}. ` : 'Entra no total quando você escolher o serviço. '}{couponRules(asCoupon(applied))}.</Text>
          </View>
          <Button small kind="ghost" label="Tirar" onPress={coupon.remove} />
        </Card>
      ) : (
        <>
          <Field
            label="Código (opcional)"
            value={text}
            onChangeText={coupon.type}
            placeholder="Ex.: VOLTA10"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={30}
            error={err || undefined}
          />
          {text ? <Button small kind="secondary" label={busy ? 'Conferindo…' : 'Aplicar'} onPress={coupon.apply} disabled={busy} /> : null}
        </>
      )}
    </View>
  );
}
