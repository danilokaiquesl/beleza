import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { errorFromUrl } from '@/domain/login';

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

// Guarda o erro da volta do Google/Apple antes que o endereço mude.
let returnError: string | null = Platform.OS === 'web' && typeof window !== 'undefined' ? errorFromUrl(window.location.href) : null;

/** Erro da última ida ao Google/Apple. Fica até a próxima tentativa: a tela pode montar mais de uma vez na abertura. */
export const lastReturnError = () => returnError;

export function clearReturnError() {
  returnError = null;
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

export async function changePassword(password: string) {
  const { error } = await client().auth.updateUser({ password });
  if (error) throw error;
}

export async function signInWithProvider(provider: Provider) {
  await goToProvider(redirectUrl(), (options) => client().auth.signInWithOAuth({ provider, options }));
}

/** Junta um Google/Apple à conta que já está aberta: os dois caminhos passam a abrir a mesma conta. */
export async function connectProvider(provider: Provider) {
  const back = Platform.OS === 'web' ? `${redirectUrl()}/ajustes` : redirectUrl();
  await goToProvider(back, (options) => client().auth.linkIdentity({ provider, options }));
}

type OAuthStart = (options: { redirectTo: string; skipBrowserRedirect?: boolean }) => Promise<{ data: { url?: string | null } | null; error: Error | null }>;

async function goToProvider(redirectTo: string, start: OAuthStart) {
  if (Platform.OS === 'web') {
    // a página vai pro Google/Apple e volta com ?code=, que o supabase troca sozinho
    const { error } = await start({ redirectTo });
    if (error) throw error;
    return;
  }

  const { data, error } = await start({ redirectTo, skipBrowserRedirect: true });
  if (error) throw error;
  if (!data?.url) throw new Error('Não deu para abrir o login. Tente de novo.');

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
