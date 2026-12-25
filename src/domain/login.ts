// Regras do login que não dependem da tela nem do Supabase (testadas em login.test.ts).

/** Traduz os erros mais comuns do Supabase e da digital/rosto para português. */
export function authMessage(e: unknown): string {
  const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  if (/passkey_disabled/.test(code)) return 'Entrar com digital ou rosto ainda não foi ligado no Supabase.';
  if (/webauthn_credential_not_found/.test(code)) return 'Este acesso por digital ou rosto não vale mais. Entre de outro jeito e ative de novo em Ajustes.';
  if (/webauthn_credential_exists|PREVIOUSLY_REGISTERED/.test(code)) return 'A digital ou o rosto deste aparelho já está ativado.';
  if (/too_many_passkeys/.test(code)) return 'Você já ativou em muitos aparelhos. Remova um que não usa mais.';
  if (/webauthn_challenge/.test(code)) return 'Demorou um pouco demais. Tente de novo.';
  if (/ERROR_INVALID_(DOMAIN|RP_ID)/.test(code)) return 'O endereço do site não confere com o que está em Passkeys no Supabase.';
  if (/^(webauthn_|ERROR_)/.test(code)) return 'Não deu para confirmar sua digital ou rosto. Tente de novo ou entre de outro jeito.';
  if (/identity_already_exists/.test(code) || /identity is already linked/i.test(msg)) return 'Esse login já abriu outra conta do Me Mimei, então não dá para juntar com esta.';
  if (/manual_linking_disabled/.test(code) || /manual linking is disabled/i.test(msg)) return 'Conectar contas ainda não foi ligado no Supabase (Manual linking).';
  if (/invalid login credentials/i.test(msg)) return 'E-mail ou senha não conferem.';
  if (/email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos e tente de novo.';
  if (/already registered|already exists/i.test(msg)) return 'Esse e-mail já tem conta. Use "Entrar".';
  if (/password should be at least|weak password/i.test(msg)) return 'A senha precisa ter pelo menos 8 caracteres, com letras e números.';
  if (/same_password/.test(code)) return 'Essa já é a sua senha. Escolha outra.';
  if (/reauthentication_needed/.test(code) || /current password/i.test(msg)) return 'Por segurança, saia da conta, entre de novo e troque a senha em seguida.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas. Espere um minuto e tente de novo.';
  if (/network|fetch/i.test(msg)) return 'Sem conexão. Confira a internet e tente de novo.';
  if (/provider is not enabled|unsupported provider/i.test(msg)) return 'Esse tipo de login ainda não foi ligado no Supabase.';
  return msg;
}

/** O que falta na senha nova; null = pode usar. */
export function passwordProblem(password: string): string | null {
  return password.length < 8 ? 'A senha precisa ter pelo menos 8 caracteres.' : null;
}

/** A pessoa fechou a janela da digital/rosto, ou não tem nada salvo neste aparelho (o navegador não diz qual dos dois). */
export function passkeyCancelled(e: unknown): boolean {
  if (typeof e !== 'object' || !e) return false;
  const { name, code, cause } = e as { name?: string; code?: string; cause?: unknown };
  if (name === 'NotAllowedError' || name === 'AbortError' || code === 'ERROR_CEREMONY_ABORTED') return true;
  return cause !== undefined && cause !== e && passkeyCancelled(cause);
}

/** Quando o Google/Apple devolvem um erro, ele vem no endereço (?error=… ou #error=…). null = voltou sem erro. */
export function errorFromUrl(url: string): string | null {
  const parts = [url.split('#')[0].split('?')[1], url.split('#')[1]];
  for (const part of parts) {
    if (!part) continue;
    const q = new URLSearchParams(part);
    const error = q.get('error');
    if (!error) continue;
    // desistiu na tela do Google/Apple: não é um problema
    if (error === 'access_denied' && !q.get('error_code')) return null;
    if (q.get('error_code') === 'otp_expired') return 'Esse link do e-mail já venceu ou já foi usado. Peça outro.';
    return authMessage({ code: q.get('error_code') ?? error, message: q.get('error_description') ?? error });
  }
  return null;
}

/** Nome do aparelho para a lista de "digital ou rosto" em Ajustes. */
export function deviceName(userAgent: string): string {
  if (/iPhone/.test(userAgent)) return 'iPhone';
  if (/iPad/.test(userAgent)) return 'iPad';
  if (/Android/.test(userAgent)) return 'Celular Android';
  if (/Windows/.test(userAgent)) return 'Computador Windows';
  if (/Macintosh/.test(userAgent)) return 'Mac';
  return 'Aparelho';
}

/** O e-mail escondido da Apple não diz nada para a pessoa: explica o que é. */
export function accountLabel(email: string | undefined): string {
  if (!email) return 'uma conta sem e-mail';
  return email.endsWith('@privaterelay.appleid.com') ? 'um e-mail escondido da Apple' : email;
}

export interface LoginOptions {
  google: boolean;
  apple: boolean;
  passkey: boolean;
}

/** Lê a resposta pública /auth/v1/settings do Supabase: o que está ligado no painel. */
export function readSettings(body: unknown): LoginOptions | null {
  if (typeof body !== 'object' || !body || !('external' in body)) return null;
  const { external, passkeys_enabled } = body as { external?: Record<string, unknown>; passkeys_enabled?: unknown };
  return { google: external?.google === true, apple: external?.apple === true, passkey: passkeys_enabled === true };
}
