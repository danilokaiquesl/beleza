import type { SupabaseClient } from '@supabase/supabase-js';

import { diff, TABLES, type Row, type Snapshot } from './rows';

// Leitura e escrita nas tabelas. Recebe o cliente para poder ser testado
// contra um Postgres de verdade (scripts/test-sync.mjs).

type Db = Pick<SupabaseClient, 'from'>;

const PAGE = 1000;
const CHUNK = 500;

/**
 * A tabela (ou função) ainda não existe no banco: falta rodar a migração. Ao
 * gravar, o PostgREST responde só 404 com o corpo vazio, por isso o status.
 */
export function isMissing(error: unknown, status?: number): boolean {
  if (status === 404) return true;
  const code = error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '';
  return code === '42P01' || code === '42883' || code === 'PGRST205' || code === 'PGRST202';
}

/**
 * Todas as linhas que a RLS deixa esta conta ver, tabela por tabela. Tabela
 * opcional que ainda não existe fica de fora do resultado.
 */
export async function fetchAll(db: Db): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  for (const { table, key, optional } of TABLES) {
    const rows: Row[] = [];
    let missing = false;
    for (let from = 0; ; from += PAGE) {
      let q = db.from(table).select('*');
      for (const k of key) q = q.order(k);
      const { data, error, status } = await q.range(from, from + PAGE - 1);
      if (error && optional && isMissing(error, status)) {
        missing = true;
        break;
      }
      if (error) throw error;
      rows.push(...((data ?? []) as Row[]));
      if (!data || data.length < PAGE) break;
    }
    if (!missing) out[table] = rows;
  }
  return out;
}

/**
 * Envia a diferença entre o que o banco tem (prev) e o que o aparelho tem
 * (next). Devolve as tabelas opcionais que o banco ainda não tem.
 */
export async function pushChanges(db: Db, prev: Snapshot, next: Snapshot): Promise<Set<string>> {
  const missing = new Set<string>();
  const changes = diff(prev, next);
  // grava na ordem das chaves estrangeiras…
  for (const c of changes) {
    for (let i = 0; i < c.upserts.length; i += CHUNK) {
      const { error, status } = await db.from(c.def.table).upsert(c.upserts.slice(i, i + CHUNK), { onConflict: c.def.key.join(',') });
      if (error && c.def.optional && isMissing(error, status)) {
        missing.add(c.def.table);
        break;
      }
      if (error) throw error;
    }
  }
  // …e apaga na ordem contrária
  for (const c of [...changes].reverse()) {
    if (!c.deletes.length || missing.has(c.def.table)) continue;
    if (c.def.key.length === 1) {
      const k = c.def.key[0];
      const { error, status } = await db.from(c.def.table).delete().in(k, c.deletes.map((r) => r[k] as string));
      if (error && c.def.optional && isMissing(error, status)) missing.add(c.def.table);
      else if (error) throw error;
    } else {
      for (const r of c.deletes) {
        const match = Object.fromEntries(c.def.key.map((k) => [k, r[k]]));
        const { error } = await db.from(c.def.table).delete().match(match);
        if (error) throw error;
      }
    }
  }
  return missing;
}
