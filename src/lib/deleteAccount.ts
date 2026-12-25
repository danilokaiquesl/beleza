import type { SupabaseClient } from '@supabase/supabase-js';

import { isMissing } from '@/sync/remote';

type Db = Pick<SupabaseClient, 'rpc' | 'storage'>;

const FAILED = 'Não deu para excluir a conta. Confira a internet e tente de novo.';

/**
 * Apaga na nuvem as fotos, os dados e o login (migração 0012). Se algo falhar no
 * caminho, a conta continua existindo e dá para tentar de novo.
 */
export async function deleteCloudAccount(db: Db): Promise<void> {
  const files = await db.rpc('my_account_files');
  if (files.error) {
    throw new Error(isMissing(files.error, files.status) ? 'A exclusão ainda não foi ligada no banco. Rode a migração 0012 no Supabase.' : FAILED);
  }
  const byBucket = new Map<string, string[]>();
  for (const f of (files.data ?? []) as { bucket: string; path: string }[]) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
  for (const [bucket, paths] of byBucket) {
    // o Storage aceita até 1000 por vez
    for (let i = 0; i < paths.length; i += 1000) {
      const { error } = await db.storage.from(bucket).remove(paths.slice(i, i + 1000));
      if (error) throw new Error(FAILED);
    }
  }
  const { error } = await db.rpc('delete_my_account');
  if (error) throw new Error(error.message === 'arquivos_pendentes' ? 'Não deu para apagar todas as suas fotos. Tente de novo.' : FAILED);
}
