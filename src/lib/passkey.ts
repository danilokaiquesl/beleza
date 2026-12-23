import type { PasskeyListItem } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { deviceName } from '@/domain/login';
import { usePrefs } from '@/store/usePrefs';

import { supabase } from './supabase';

// Entrar com a digital ou o rosto usa passkey: o celular guarda uma chave que só
// abre com a biometria (ou o PIN) dele, e o Supabase confere. A biometria nunca
// sai do aparelho. Funciona no navegador; no app de loja vai precisar de um
// módulo nativo, então lá as funções daqui ficam desligadas.

function auth() {
  if (!supabase) throw new Error('O login ainda não foi configurado neste app.');
  return supabase.auth;
}

/** Este aparelho tem digital, rosto ou PIN que o navegador consegue usar? */
export async function deviceHasBiometrics(): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.PublicKeyCredential) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function signInWithPasskey() {
  const { error } = await auth().signInWithPasskey();
  if (error) {
    if ((error as { code?: string }).code === 'webauthn_credential_not_found') usePrefs.getState().set({ passkeyHere: false });
    throw error;
  }
  usePrefs.getState().set({ passkeyHere: true });
}

/** Ativa a digital ou o rosto deste aparelho na conta que está aberta. */
export async function registerPasskey() {
  const { data, error } = await auth().registerPasskey();
  if (error) throw error;
  usePrefs.getState().set({ passkeyHere: true, passkeyInviteSeen: true });
  // só um nome para ela reconhecer na lista; sem ele tudo funciona igual
  await auth().passkey.update({ passkeyId: data.id, friendlyName: deviceName(navigator.userAgent) });
}

export async function listPasskeys(): Promise<PasskeyListItem[]> {
  const { data, error } = await auth().passkey.list();
  if (error) throw error;
  return data ?? [];
}

export async function removePasskey(passkeyId: string) {
  const { error } = await auth().passkey.delete({ passkeyId });
  if (error) throw error;
}
