import { Platform } from 'react-native';

import { parseVCards, type RawContact } from '@/domain/contacts';

// Na web, só o Chrome do Android deixa escolher nos contatos (Contact Picker).
// Nos outros (iPhone, Samsung Internet, Firefox), ela abre um arquivo .vcf. O
// Brave diz que tem, mas falha ao abrir (brave/brave-browser#18908).

interface PickedContact {
  name?: string[];
  tel?: string[];
}
interface ContactsManager {
  select: (props: string[], options?: { multiple?: boolean }) => Promise<PickedContact[]>;
}

/** Por enquanto só na web, que é onde o Me Mimei está no ar. */
export const canImport = Platform.OS === 'web';

const nav = (): (Navigator & { contacts?: ContactsManager; brave?: unknown }) | undefined => (canImport && typeof navigator !== 'undefined' ? navigator : undefined);

export function hasContactPicker(): boolean {
  return !!nav()?.contacts && !nav()?.brave && typeof window !== 'undefined' && 'ContactsManager' in window && window.self === window.top;
}

export function phoneKind(): 'iphone' | 'android' | 'outro' {
  const n = nav();
  const ua = n?.userAgent ?? '';
  // o iPad se apresenta como Mac, mas tem toque
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (n?.maxTouchPoints ?? 0) > 1)) return 'iphone';
  return /Android/.test(ua) ? 'android' : 'outro';
}

/** Abre esta mesma tela no Chrome do Android (que não divide o login com os outros navegadores). */
export function openInChrome() {
  const { host, href } = window.location;
  window.location.href = `intent://${host}/cliente/importar#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}

/** Abre a lista de contatos do Android. O app só recebe quem ela marcar. */
export async function pickContacts(): Promise<RawContact[]> {
  const list = await nav()!.contacts!.select(['name', 'tel'], { multiple: true });
  return list.map((c) => ({ name: c.name?.find((x) => x.trim()) ?? '', phones: c.tel ?? [] }));
}

/** Lê o arquivo de contatos aqui mesmo, sem enviar. `null` = ela desistiu. */
export function openContactsFile(): Promise<RawContact[] | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.vcf,text/vcard,text/x-vcard,text/directory';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.text().then((t) => resolve(parseVCards(t)), reject);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
