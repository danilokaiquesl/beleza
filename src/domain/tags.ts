import { plain } from './text';
import type { Client, ID } from './types';

// Etiquetas que a dona cria para separar as clientes (noivas, VIPs...). Ficam na
// própria cliente, pelo nome: a lista de etiquetas é o conjunto do que está em uso.

export const TAG_MAX = 24;
export const TAG_SUGGESTIONS = ['Noiva', 'VIP', 'Madrinha', 'Aluna'];

export const cleanTag = (t: string) => t.trim().replace(/\s+/g, ' ').slice(0, TAG_MAX).trim();

/** "noiva" e "Noíva" são a mesma etiqueta: vale a grafia de quem já existe. */
export function matchTag(typed: string, known: string[]): string {
  const t = cleanTag(typed);
  return known.find((k) => plain(k) === plain(t)) ?? t;
}

/** Todas em uso, de A a Z. */
export function allTags(clients: Client[]): string[] {
  return [...new Set(clients.flatMap((c) => c.tags ?? []))].sort((a, b) => a.localeCompare(b));
}

const withTags = (c: Client, tags: string[]): Client => ({ ...c, tags: tags.length ? [...new Set(tags)].sort((a, b) => a.localeCompare(b)) : undefined });

/** Liga ou desliga uma etiqueta em uma lista. */
export function toggleTag(tags: string[] | undefined, tag: string): string[] {
  const list = tags ?? [];
  return list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag].sort((a, b) => a.localeCompare(b));
}

/**
 * Cria (sem `from`) ou muda uma etiqueta: `ids` são as clientes que ficam com
 * ela. Se o nome novo já existe, as duas se juntam e ninguém perde a que tinha.
 */
export function applyTag(clients: Client[], from: string | undefined, name: string, ids: ID[]): Client[] {
  const to = matchTag(name, allTags(clients).filter((t) => t !== from));
  if (!to) return clients;
  const chosen = new Set(ids);
  return clients.map((c) => {
    const had = from !== undefined && !!c.tags?.includes(from);
    if (!had && !chosen.has(c.id)) return c;
    const rest = (c.tags ?? []).filter((t) => t !== from);
    return withTags(c, chosen.has(c.id) ? [...rest, to] : rest);
  });
}

/** Apaga a etiqueta de todas; as clientes continuam. */
export function dropTag(clients: Client[], tag: string): Client[] {
  return clients.map((c) => (c.tags?.includes(tag) ? withTags(c, c.tags.filter((t) => t !== tag)) : c));
}
