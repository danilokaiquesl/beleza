import { Platform } from 'react-native';

import { today } from '@/domain/dates';
import type { SpecialRequest } from '@/domain/special';
import { buildXlsx } from '@/domain/xlsx';
import { useAccount } from '@/sync/engine';
import { isMissing } from '@/sync/remote';
import type { AppData } from '@/sync/rows';

import { exportSheets, type CloudData } from './exportSheets';
import { supabase } from './supabase';

/** Salvar arquivo usa o navegador (nos apps de loja vai precisar de um módulo nativo). */
export const exportSupported = Platform.OS === 'web';

const PAGE = 1000;

/** Linhas de uma tabela que só existe na nuvem. Sem a migração dela, nenhuma. */
async function rows<T>(table: string, order: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error, status } = await supabase!.from(table).select('*').order(order).range(from, from + PAGE - 1);
    if (error && isMissing(error, status)) return [];
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) return out;
  }
}

/** O que não fica no aparelho: página da cliente, regiões e pedidos de horário especial. */
export async function fetchCloudData(): Promise<CloudData> {
  if (!supabase) return { link: null, site: null, zones: [], specials: [] };
  const [link, site, zones, specials] = await Promise.all([
    rows<Record<string, unknown>>('booking_links', 'business_id'),
    rows<Record<string, unknown>>('link_sites', 'business_id'),
    rows<CloudData['zones'][number]>('travel_zones', 'position'),
    rows<SpecialRequest>('special_requests', 'created_at'),
  ]);
  return { link: link[0] ?? null, site: site[0] ?? null, zones, specials };
}

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function exportFile(data: AppData, cloud: CloudData): File {
  const email = useAccount.getState().session?.user.email;
  return new File([buildXlsx(exportSheets(data, cloud, email, today()))], `me-mimei-${today()}.xlsx`, { type: XLSX });
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** O aparelho deixa mandar uma planilha para o Drive, o e-mail ou o Arquivos? */
export function canShareFile(): boolean {
  return exportSupported && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [new File([''], 'a.xlsx', { type: XLSX })] });
}

/** false = ela fechou a folha de compartilhar. */
export async function shareFile(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return false;
    throw e;
  }
}
