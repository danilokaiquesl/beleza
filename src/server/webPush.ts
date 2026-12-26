// Web Push sem biblioteca: cifra o texto para o aparelho (RFC 8291, aes128gcm) e
// assina o envio (VAPID, RFC 8292). Só WebCrypto, que existe no Cloudflare e no Node.

export interface PushDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushKeys {
  /** ponto público P-256 sem compressão, em base64url */
  publicKey: string;
  /** número privado, em base64url */
  privateKey: string;
}

type Bytes = Uint8Array<ArrayBuffer>;

export function fromB64url(s: string): Bytes {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function toB64url(b: ArrayBuffer | Uint8Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const utf8 = (s: string): Bytes => new Uint8Array(new TextEncoder().encode(s));

function join(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const jwk = ({ publicKey, privateKey }: PushKeys): JsonWebKey => {
  const p = fromB64url(publicKey);
  return { kty: 'EC', crv: 'P-256', x: toB64url(p.slice(1, 33)), y: toB64url(p.slice(33, 65)), d: privateKey, ext: true };
};

async function hkdf(secret: Bytes, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

async function newKeys(): Promise<PushKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const pub = (await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer;
  return { publicKey: toB64url(pub), privateKey: priv.d! };
}

/** Corpo do envio. `fixed` só existe para conferir com o exemplo da norma. */
export async function encryptPush(text: string, device: PushDevice, fixed?: { keys: PushKeys; salt: string }): Promise<Bytes> {
  const server = fixed?.keys ?? (await newKeys());
  const salt = fixed ? fromB64url(fixed.salt) : crypto.getRandomValues(new Uint8Array(16));
  const theirs = fromB64url(device.p256dh);
  const ours = fromB64url(server.publicKey);

  const priv = await crypto.subtle.importKey('jwk', jwk(server), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const pub = await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256));

  const ikm = await hkdf(shared, fromB64url(device.auth), join(utf8('WebPush: info\0'), theirs, ours), 32);
  const cek = await hkdf(ikm, salt, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, salt, utf8('Content-Encoding: nonce\0'), 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // 0x02 marca o último (e único) pedaço
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(utf8(text), new Uint8Array([2]))));
  // salt, tamanho do pedaço (4096), tamanho da chave (65) e a chave pública deste envio
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), ours, body);
}

/** Cabeçalho que prova que o envio é do Me Mimei. */
export async function vapidHeader(endpoint: string, keys: PushKeys, contact: string, now = Date.now()): Promise<string> {
  const part = (o: object) => toB64url(utf8(JSON.stringify(o)));
  const data = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact })}`;
  const key = await crypto.subtle.importKey('jwk', jwk(keys), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sign = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(data));
  return `vapid t=${data}.${toB64url(sign)}, k=${keys.publicKey}`;
}

const HOSTS = /^(fcm\.googleapis\.com|web\.push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

/** Só os serviços de aviso dos navegadores: o site nunca chama outro endereço. */
export function isPushService(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}
