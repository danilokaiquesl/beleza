import { strToU8, zipSync } from 'fflate';

import { formatDateBR, NO_YEAR } from './dates';
import type { Cents, ISODate } from './types';

// Planilha do Excel (.xlsx) feita no próprio aparelho, sem mandar os dados para
// nenhum serviço. O arquivo é um zip com um XML por aba. Os textos vão como texto
// puro: nada do que uma cliente escreveu vira fórmula ao abrir.

export type Cell = string | number | { cents: Cents } | { date: ISODate } | null | undefined;

export interface SheetData {
  name: string;
  head: string[];
  rows: Cell[][];
}

const esc = (s: string) =>
  s
    // controles e meios emojis soltos não existem em XML e fariam o Excel recusar o arquivo
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, (m) => (m.length === 2 ? m : ''))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 0 → A, 25 → Z, 26 → AA */
export function colName(i: number): string {
  return (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
}

/** Dia no jeito do Excel: quantos dias desde 30/12/1899. */
export function excelDay(iso: ISODate): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || +m[1] <= 1900 || +m[1] === NO_YEAR) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86_400_000 + 25569;
}

/** O limite do Excel para uma célula. */
const MAX_TEXT = 32767;

// números dos estilos, na ordem de cellXfs em STYLES
const HEAD = 1;
const MONEY = 2;
const DAY = 3;
const TEXT = 4;

function cellXml(ref: string, c: Cell, head: boolean): string {
  const text = (t: string) => (t ? `<c r="${ref}" t="inlineStr" s="${head ? HEAD : TEXT}"><is><t xml:space="preserve">${esc(t.slice(0, MAX_TEXT))}</t></is></c>` : '');
  if (c == null) return '';
  if (typeof c === 'string') return text(c);
  if (typeof c === 'number') return Number.isFinite(c) ? `<c r="${ref}"><v>${c}</v></c>` : '';
  if ('cents' in c) return `<c r="${ref}" s="${MONEY}"><v>${c.cents / 100}</v></c>`;
  const day = excelDay(c.date);
  return day == null ? text(formatDateBR(c.date)) : `<c r="${ref}" s="${DAY}"><v>${day}</v></c>`;
}

function shownLength(c: Cell): number {
  if (c == null) return 0;
  return typeof c === 'object' ? 12 : String(c).length;
}

function sheetXml({ head, rows }: SheetData): string {
  const all: Cell[][] = [head, ...rows];
  const cols = head
    .map((_, i) => {
      const longest = all.reduce((m, r) => Math.max(m, shownLength(r[i])), 0);
      return `<col min="${i + 1}" max="${i + 1}" width="${Math.min(50, Math.max(10, longest + 3))}" customWidth="1"/>`;
    })
    .join('');
  const body = all.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => cellXml(`${colName(x)}${y + 1}`, c, y === 0)).join('')}</row>`).join('');
  return `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData><autoFilter ref="A1:${colName(head.length - 1)}${all.length}"/></worksheet>`;
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

const STYLES = `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00;\\-&quot;R$&quot;\\ #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5B1230"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** O arquivo .xlsx pronto para salvar. */
export function buildXlsx(sheets: SheetData[]): Uint8Array<ArrayBuffer> {
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `${XML}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join('')}</Types>`,
    ),
    '_rels/.rels': strToU8(`${XML}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(
      `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `${XML}<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    ),
    'xl/styles.xml': strToU8(STYLES),
  };
  sheets.forEach((s, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s));
  });
  return new Uint8Array(zipSync(files));
}
