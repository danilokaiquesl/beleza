import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { whatsappLink } from '@/domain/clients';
import { momentText } from '@/domain/deposits';
import { bookingError } from '@/domain/publicBooking';
import { claimDeposit, fetchDepositClaim } from '@/lib/booking';

import { Button, Status } from './kit';
import { Text } from './Text';
import { C, T } from './theme';

/**
 * "Já paguei o sinal", na página da cliente. Só avisa a profissional: quem marca o
 * sinal como pago é ela, depois de conferir o banco. Sem a migração 0019, não aparece.
 */
export function DepositClaim({ id, first, whatsapp }: { id: string; first: string; whatsapp?: string | null }) {
  const [at, setAt] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    fetchDepositClaim(id)
      .then((r) => alive && setAt(r))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id]);

  if (at === undefined) return null;

  const tell = async (paid: boolean) => {
    setBusy(true);
    setErr('');
    try {
      setAt(await claimDeposit(id, paid));
    } catch (e) {
      setErr(bookingError(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };
  const error = err ? <Text role="alert" style={[T.sub, { color: C.bad.fg }]}>{err}</Text> : null;

  if (!at) {
    return (
      <View style={{ gap: 8 }}>
        <Button label={busy ? 'Avisando…' : 'Já paguei o sinal'} disabled={busy} onPress={() => tell(true)} />
        <Text style={T.sub}>Toque depois de fazer o Pix, para {first} conferir.</Text>
        {error}
      </View>
    );
  }
  return (
    <View role="status" style={{ gap: 10 }}>
      <Status label={`Você avisou que pagou, ${momentText(at)}`} tone="ok" />
      <Text style={T.title}>{first} vai conferir o Pix</Text>
      <Text style={T.sub}>Quando ela confirmar, esta página mostra o sinal como pago.{whatsapp ? ' Se quiser, mande o comprovante.' : ''}</Text>
      {whatsapp ? (
        <Button
          kind="secondary"
          icon="wa"
          label="Mandar comprovante"
          onPress={() => Linking.openURL(whatsappLink(whatsapp, `Oi, ${first}! Paguei o sinal do meu horário. Segue o comprovante:`))}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => tell(false)}
        style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ fontSize: 15, fontWeight: '600', color: C.muted }}>{busy ? 'Desfazendo…' : 'Toquei sem querer'}</Text>
      </Pressable>
      {error}
    </View>
  );
}
