import type { PasskeyListItem, UserIdentity } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { authMessage, passkeyCancelled } from '@/domain/login';
import { clearReturnError, connectProvider, lastReturnError, type Provider } from '@/lib/auth';
import { listPasskeys, registerPasskey, removePasskey } from '@/lib/passkey';
import { supabase } from '@/lib/supabase';
import { useFreshLoginOptions } from '@/store/useLoginOptions';
import { usePrefs } from '@/store/usePrefs';

import { confirmAction } from './confirm';
import { IconBox, List, Row } from './kit';
import { Text } from './Text';
import { C, T } from './theme';
import { toast } from './Toast';

const NAMES: Record<Provider, string> = { google: 'Google', apple: 'Apple' };

/** Como ela entra nesta conta. Conectar aqui evita criar outra conta, vazia, ao entrar por outro caminho. */
export function LoginWays() {
  const options = useFreshLoginOptions();
  const { passkeyHere, set: setPrefs } = usePrefs();
  const [identities, setIdentities] = useState<UserIdentity[] | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyListItem[]>([]);
  const [error, setError] = useState<string | null>(lastReturnError);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase?.auth.getUserIdentities().then(({ data }) => alive && data && setIdentities(data.identities));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!options.passkey) return;
    let alive = true;
    listPasskeys().then((l) => alive && setPasskeys(l)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [options.passkey]);

  async function go(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    clearReturnError();
    try {
      await fn();
    } catch (e) {
      if (!passkeyCancelled(e)) setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const activate = () =>
    go(async () => {
      await registerPasskey();
      setPasskeys(await listPasskeys());
      toast('Digital ou rosto ativado');
    });

  const remove = (p: PasskeyListItem) =>
    confirmAction('Remover este acesso?', `A digital ou o rosto de "${p.friendly_name ?? 'Aparelho'}" deixa de abrir a sua conta.`, 'Remover', () =>
      go(async () => {
        await removePasskey(p.id);
        const left = await listPasskeys();
        setPasskeys(left);
        if (!left.length) setPrefs({ passkeyHere: false });
      }),
    );

  if (!identities) return null;
  const has = (p: string) => identities.find((i) => i.provider === p);
  const rows: { key: string; icon: 'mail' | 'link' | 'finger'; title: string; sub: string; onPress?: () => void }[] = [];
  if (has('email')) rows.push({ key: 'email', icon: 'mail', title: 'E-mail e senha', sub: 'Ativo' });
  for (const p of ['google', 'apple'] as const) {
    const mine = has(p);
    if (mine) rows.push({ key: p, icon: 'link', title: NAMES[p], sub: `Conectado${mine.identity_data?.email ? `, ${mine.identity_data.email}` : ''}` });
    else if (options[p]) rows.push({ key: p, icon: 'link', title: `Conectar ${NAMES[p]}`, sub: 'Para entrar nesta mesma conta', onPress: () => go(() => connectProvider(p)) });
  }
  for (const p of passkeys) {
    rows.push({ key: p.id, icon: 'finger', title: `Digital ou rosto, ${p.friendly_name ?? 'Aparelho'}`, sub: `Ativado em ${new Date(p.created_at).toLocaleDateString('pt-BR')}. Toque para remover`, onPress: () => remove(p) });
  }
  if (options.passkey && !(passkeyHere && passkeys.length)) rows.push({ key: 'nova', icon: 'finger', title: 'Ativar digital ou rosto', sub: 'Entre neste aparelho sem digitar senha', onPress: activate });

  return (
    <>
      <Text style={T.label}>Formas de entrar</Text>
      <List>
        {rows.map((r, i) => (
          <Row key={r.key} first={i === 0} left={<IconBox name={r.icon} />} title={r.title} sub={r.sub} onPress={r.onPress} />
        ))}
      </List>
      {error ? <Text accessibilityRole="alert" style={[T.sub, { color: C.bad.fg }]}>{error}</Text> : null}
    </>
  );
}
