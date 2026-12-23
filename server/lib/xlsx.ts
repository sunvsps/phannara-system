// สร้างไฟล์ .xlsx (zip ของ XML) โดยไม่ใช้ไลบรารีเพิ่ม
import { crc32, deflateRawSync } from 'node:zlib';

export interface Column { h: string; k: string; t: 'text' | 'int' | 'money' | 'day' | 'time'; sum?: boolean }
export type Row = Record<string, string | number | null>;
interface Sheet { name: string; title: string; sub: string; cols: Column[]; rows: Row[] }

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (s: unknown) => String(s).replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, (c) => ENTITIES[c]);
const col = (i: number) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
const serial = (d: string) => Date.parse(`${d}T00:00:00Z`) / 864e5 + 25569;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
// ลำดับสไตล์ใน cellXfs ด้านล่าง
const X = { text: 0, title: 1, head: 2, money: 3, int: 3, day: 4, time: 5, sum: 6, label: 7, note: 8 };

const STYLES = `${HEAD}<styleSheet xmlns="${NS}"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0;[Red]-#,##0"/><numFmt numFmtId="165" formatCode="[$-409]dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="hh:mm"/></numFmts>
<fonts count="5"><font><sz val="11"/><name val="Tahoma"/></font><font><b/><sz val="14"/><name val="Tahoma"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Tahoma"/></font><font><b/><sz val="11"/><name val="Tahoma"/></font><font><sz val="10"/><color rgb="FF6B5B50"/><name val="Tahoma"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3D2426"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFEED8"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="9">${[[0, 0, 0], [0, 1, 0], [0, 2, 2], [164, 0, 0], [165, 0, 0], [166, 0, 0], [164, 3, 3], [0, 3, 3], [0, 4, 0]].map(([n, f, l]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`).join('')}</cellXfs></styleSheet>`;

function sheet({ title, sub, cols, rows }: Sheet) {
  const str = (r: number, i: number, v: unknown, s: number) => `<c r="${col(i)}${r}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const num = (r: number, i: number, v: unknown, s: number) => `<c r="${col(i)}${r}" s="${s}"><v>${v}</v></c>`;
  const first = 5, last = first + rows.length - 1;
  const cell = (r: number, i: number, c: Column, v: string | number | null) => (v == null || v === '' ? '' : c.t === 'text' ? str(r, i, v, X.text) : num(r, i, c.t === 'day' ? serial(String(v)) : c.t === 'time' ? Number(v) / 1440 : v, X[c.t]));
  const line = (r: number, cells: string[]) => `<row r="${r}">${cells.join('')}</row>`;
  const total = rows.length && cols.some((c) => c.sum) ? line(last + 1, cols.map((c, i) => (c.sum ? `<c r="${col(i)}${last + 1}" s="${X.sum}"><f>SUM(${col(i)}${first}:${col(i)}${last})</f><v>${rows.reduce((s, x) => s + Number(x[c.k] || 0), 0)}</v></c>` : str(last + 1, i, i ? '' : 'รวม', X.label)))) : '';
  const width = (c: Column) => Math.min(42, Math.max(12, c.h.length + 3, ...(c.t === 'text' ? rows.slice(0, 500).map((x) => String(x[c.k] ?? '').length + 2) : [])));
  return `${HEAD}<worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${width(c)}" customWidth="1"/>`).join('')}</cols><sheetData>${line(1, [str(1, 0, title, X.title)])}${line(2, [str(2, 0, sub, X.note)])}${line(4, cols.map((c, i) => str(4, i, c.h, X.head)))}${rows.map((x, n) => line(first + n, cols.map((c, i) => cell(first + n, i, c, x[c.k])))).join('')}${total}</sheetData>${rows.length ? `<autoFilter ref="A4:${col(cols.length - 1)}${last}"/>` : ''}<pageSetup orientation="landscape" fitToHeight="0"/></worksheet>`;
}

function zip(files: [name: string, body: string][]) {
  const parts: Buffer[] = [], dir: Buffer[] = [];
  let at = 0;
  for (const [name, body] of files) {
    const n = Buffer.from(name), raw = Buffer.from(body), z = deflateRawSync(raw);
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(8, 4); h.writeUInt16LE(0x21, 8);
    h.writeUInt32LE(crc32(raw), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(n.length, 22);
    const sig = Buffer.from('PK\x03\x04');
    parts.push(sig, h, n, z);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    dir.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), h, tail, n);
    at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, end]);
}

export function workbook(sheets: Sheet[]) {
  const ids = sheets.map((_, i) => i + 1);
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${ids.map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ids.map((i) => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join('')}<Relationship Id="rId${ids.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...sheets.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)]),
  ]);
}
