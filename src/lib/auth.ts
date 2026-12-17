import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export type Provider = 'google' | 'apple';

function client() {
  if (!supabase) throw new Error('O login ainda não foi configurado neste app.');
  return supabase;
}

/** Endereço para onde o Google/Apple devolvem a pessoa depois do login. */
export function redirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return Linking.createURL('entrar');
}

/** Traduz os erros mais comuns do Supabase para português. */
export function authMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(msg)) return 'E-mail ou senha não conferem.';
  if (/email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos e tente de novo.';
  if (/already registered|already exists/i.test(msg)) return 'Esse e-mail já tem conta. Use "Entrar".';
  if (/password should be at least|weak password/i.test(msg)) return 'A senha precisa ter pelo menos 8 caracteres, com letras e números.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Espere um minuto e tente de novo.';
  if (/network|fetch/i.test(msg)) return 'Sem conexão. Confira a internet e tente de novo.';
  if (/provider is not enabled|unsupported provider/i.test(msg)) return 'Esse tipo de login ainda não foi ligado no Supabase.';
  return msg;
}

export async function signInWithEmail(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

/** Cria a conta. Devolve true se precisa confirmar o e-mail antes de entrar. */
export async function signUpWithEmail(email: string, password: string): Promise<boolean> {
  const { data, error } = await client().auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: redirectUrl() },
  });
  if (error) throw error;
  return !data.session;
}

export async function sendPasswordReset(email: string) {
  const { error } = await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl() });
  if (error) throw error;
}

export async function signInWithProvider(provider: Provider) {
  const sb = client();
  const redirectTo = redirectUrl();

  if (Platform.OS === 'web') {
    // a página vai pro Google/Apple e volta com ?code=, que o supabase troca sozinho
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw error;
    return;
  }

  const { data, error } = await sb.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;

  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return; // fechou a janela: não faz nada
  await finishOAuth(res.url);
}

const usedCodes = new Set<string>();

/** Pega o ?code= da volta do login (ou do link do e-mail) e troca por uma sessão. */
export async function finishOAuth(url: string) {
  const { queryParams } = Linking.parse(url);
  const err = queryParams?.error_description ?? queryParams?.error;
  if (err) throw new Error(String(err));
  const code = queryParams?.code;
  if (typeof code !== 'string' || usedCodes.has(code)) return;
  usedCodes.add(code);
  const { error } = await client().auth.exchangeCodeForSession(code);
  if (error) throw error;
}

export async function signOut() {
  await supabase?.auth.signOut();
}
