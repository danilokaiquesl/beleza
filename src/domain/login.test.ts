import { describe, expect, it } from 'vitest';

import { accountLabel, authMessage, deviceName, errorFromUrl, passkeyCancelled, passwordProblem, readSettings } from './login';

describe('login', () => {
  it('traduz o erro pelo código antes do texto em inglês', () => {
    expect(authMessage({ code: 'passkey_disabled', message: 'x' })).toMatch(/ainda não foi ligado/);
    expect(authMessage({ code: 'webauthn_verification_failed', message: 'x' })).toMatch(/digital ou rosto/);
    expect(authMessage(new Error('Invalid login credentials'))).toBe('E-mail ou senha não conferem.');
  });

  it('confere a senha nova e explica por que o Supabase recusou', () => {
    expect(passwordProblem('1234567')).toMatch(/8 caracteres/);
    expect(passwordProblem('12345678')).toBeNull();
    expect(authMessage({ code: 'same_password', message: 'New password should be different from the old password.' })).toMatch(/já é a sua senha/);
    expect(authMessage({ code: 'reauthentication_needed', message: 'x' })).toMatch(/entre de novo/);
  });

  it('lê o erro da volta do Google/Apple na busca ou no #', () => {
    expect(errorFromUrl('https://a.b/ajustes?error=server_error&error_code=identity_already_exists&error_description=x')).toMatch(/outra conta/);
    expect(errorFromUrl('https://a.b/#error=access_denied&error_code=otp_expired&error_description=x')).toMatch(/venceu/);
    expect(errorFromUrl('https://a.b/?code=123')).toBeNull();
    expect(errorFromUrl('https://a.b/?error=access_denied&error_description=user+cancelled')).toBeNull();
  });

  it('fechar a janela da digital não é erro, mesmo embrulhado pelo Supabase', () => {
    expect(passkeyCancelled({ name: 'WebAuthnError', code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', cause: { name: 'NotAllowedError' } })).toBe(true);
    expect(passkeyCancelled({ name: 'NotAllowedError', code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY' })).toBe(true);
    expect(passkeyCancelled({ code: 'webauthn_verification_failed' })).toBe(false);
  });

  it('só oferece o que está ligado no Supabase', () => {
    expect(readSettings({ external: { google: true, apple: false }, passkeys_enabled: true })).toEqual({ google: true, apple: false, passkey: true });
    expect(readSettings({ external: { google: true } })).toEqual({ google: true, apple: false, passkey: false });
    expect(readSettings({ message: 'erro' })).toBeNull();
  });

  it('nomes legíveis', () => {
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)')).toBe('iPhone');
    expect(accountLabel('abc@privaterelay.appleid.com')).toBe('um e-mail escondido da Apple');
  });
});
