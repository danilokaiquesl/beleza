import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';

import { blankData, demoData } from '@/domain/seed';
import type { Appointment, Client } from '@/domain/types';
import { buildXlsx, colName, excelDay } from '@/domain/xlsx';

import { deleteCloudAccount } from './deleteAccount';
import { exportSheets, NO_CLOUD } from './exportSheets';

const client = (p: Partial<Client>): Client => ({ id: 'c1', name: 'Ana', phone: '(11) 90000-0000', createdAt: '2026-12-01', active: true, ...p });
const appt = (p: Partial<Appointment>): Appointment => ({
  id: 'a1', clientId: 'c1', serviceIds: [], date: '2026-12-16', startMin: 600, durationMin: 60, place: 'salao', travelMin: 0,
  servicesCents: 4500, travelFeeCents: 0, discountCents: 500, depositCents: 0, depositStatus: 'sem_sinal', status: 'concluido', createdAt: '2026-12-01', ...p,
});
const col = (s: { head: string[]; rows: unknown[][] }, name: string, row = 0) => s.rows[row][s.head.indexOf(name)];

describe('planilha', () => {
  it('colunas depois do Z e o dia do Excel', () => {
    expect([0, 25, 26, 51, 52].map(colName)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA']);
    expect(excelDay('2026-12-25')).toBe(46381);
    expect(excelDay('1904-11-04')).toBeNull(); // aniversário sem ano vai como texto
  });

  it('texto da cliente não vira fórmula nem quebra o arquivo', () => {
    const files = unzipSync(buildXlsx([{ name: 'A & B', head: ['x'], rows: [['=1+1'], ['<b>\u0001"oi" \ud83d'], [{ cents: 1250 }], ['Ótimo 💕']] }]));
    const xml = strFromU8(files['xl/worksheets/sheet1.xml']);
    expect(xml).toContain('t="inlineStr" s="4"><is><t xml:space="preserve">=1+1</t>');
    expect(xml).not.toContain('<f>');
    expect(xml).toContain('&lt;b&gt;&quot;oi&quot; </t>');
    expect(xml).toContain('<v>12.5</v>');
    expect(xml).toContain('Ótimo 💕');
    expect(strFromU8(files['xl/workbook.xml'])).toContain('name="A &amp; B"');
  });
});

describe('exportar', () => {
  it('conta vazia ainda leva as abas principais', () => {
    expect(exportSheets(blankData(), NO_CLOUD, undefined, '2026-12-25').map((s) => s.name)).toEqual(['Clientes', 'Atendimentos', 'Financeiro', 'Meu espaço']);
  });

  it('leva os textos que ela escreveu', () => {
    const d = blankData();
    const space = exportSheets({ ...d, settings: { ...d.settings, messages: { moved: 'Mudou!' } } }, NO_CLOUD, undefined, '2026-12-25').at(-1)!;
    expect(space.rows).toContainEqual(['Mensagem de mudança de horário', 'Mudou!']);
  });

  it('leva os cupons e quem usou cada um', () => {
    const coupon = { id: 'k', code: 'VOLTA10', kind: 'percentual' as const, percent: 10, oncePerClient: true, firstVisit: false, winBack: false, active: true, createdAt: '2026-12-01' };
    const use = { id: 'u', couponId: 'k', appointmentId: 'a1', date: '2026-12-15', amountCents: 450 };
    const sheets = exportSheets({ ...blankData(), clients: [client({})], appointments: [appt({})], coupons: [coupon], couponUses: [use] }, NO_CLOUD, undefined, '2026-12-25');
    const by = (name: string) => sheets.find((s) => s.name === name)!;
    expect(by('Cupons').rows).toEqual([['VOLTA10', 10, null, null, undefined, 'Uma vez por cliente', 'Não', 'Valendo', { date: '2026-12-01' }]]);
    expect(by('Uso dos cupons').rows).toEqual([[{ date: '2026-12-15' }, 'VOLTA10', { cents: 450 }, 'Ana', { date: '2026-12-16' }, 'Concluído']]);
    for (const x of ['Cupons', 'Uso dos cupons']) expect(by(x).head).toHaveLength(by(x).rows[0].length);
  });

  it('liga atendimento à cliente e ao serviço, e soma o que ela gastou', () => {
    let n = 0;
    const d = demoData(() => `id${n++}`);
    const sheets = exportSheets(
      { ...d, clients: [client({ marketingOptIn: false, tags: ['Noiva', 'VIP'] })], appointments: [appt({ serviceIds: [d.services[0].id, d.services[1].id] })], transactions: [{ id: 't', date: '2026-12-16', kind: 'saida', category: 'material', description: 'Henna', amountCents: 900 }] },
      { ...NO_CLOUD, link: { slug: 'ana', business_id: 'x', enabled: true }, site: { tiktok: 'ana', cover_path: 'x/capa.jpg', cor_nova: 'vinho' } },
      'a@b.c',
      '2026-12-25',
    );
    const by = (name: string) => sheets.find((s) => s.name === name)!;
    expect(col(by('Clientes'), 'Total gasto')).toEqual({ cents: 4000 });
    expect(col(by('Clientes'), 'Etiquetas')).toBe('Noiva, VIP');
    expect(col(by('Clientes'), 'Aceita promoções')).toBe('Não respondeu');
    expect(col(by('Atendimentos'), 'Cliente')).toBe('Ana');
    expect(col(by('Atendimentos'), 'Serviços')).toBe('Design de sobrancelha + Design + henna');
    expect(col(by('Financeiro'), 'Valor (R$)')).toEqual({ cents: -900 });
    expect(by('Página da cliente').rows).toEqual([['Endereço do link', 'ana'], ['Link ligado', 'Sim'], ['TikTok', 'ana'], ['cor nova', 'vinho']]);
    for (const s of sheets) {
      expect(s.name.length).toBeLessThanOrEqual(31);
      for (const r of s.rows) expect(r.length).toBe(s.head.length);
    }
  });
});

describe('excluir a conta', () => {
  const db = (over: { files?: unknown; removeError?: unknown; del?: unknown } = {}) => {
    const calls: string[] = [];
    return {
      calls,
      rpc: vi.fn(async (fn: string) => {
        calls.push(fn);
        return fn === 'my_account_files' ? (over.files ?? { data: [{ bucket: 'link-fotos', path: 'b/1.jpg' }, { bucket: 'link-fotos', path: 'b/capa.jpg' }], error: null, status: 200 }) : (over.del ?? { error: null });
      }),
      storage: { from: (b: string) => ({ remove: async (p: string[]) => (calls.push(`${b}:${p.length}`), { error: over.removeError ?? null }) }) },
    };
  };

  it('apaga as fotos antes da conta', async () => {
    const d = db();
    await deleteCloudAccount(d as never);
    expect(d.calls).toEqual(['my_account_files', 'link-fotos:2', 'delete_my_account']);
  });
  it('sem a migração, não apaga nada', async () => {
    const d = db({ files: { data: null, error: { code: 'PGRST202' }, status: 404 } });
    await expect(deleteCloudAccount(d as never)).rejects.toThrow('0012');
    expect(d.calls).toEqual(['my_account_files']);
  });
  it('se uma foto não sai, a conta fica', async () => {
    const d = db({ removeError: { message: 'x' } });
    await expect(deleteCloudAccount(d as never)).rejects.toThrow();
    expect(d.calls).not.toContain('delete_my_account');
  });
});
