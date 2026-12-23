import { Empty } from '../../components/ui';
import { sum } from '../../lib/format';
import { formatCell, isNumeric } from '../../lib/reports';
import type { Report } from '../../types';

const LIMIT = 200;

export function ReportTable({ report: r }: { report: Report }) {
  if (!r.rows.length) return <Empty>ไม่มีข้อมูลในช่วงนี้</Empty>;
  const rows = r.key === 'profit' ? [...r.rows].reverse() : r.rows; // กำไรรายวันเอาวันล่าสุดขึ้นก่อน
  return (
    <>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`ตาราง${r.title} เลื่อนซ้ายขวาได้`}><table className="w-full text-body-md">
        <thead className="thead"><tr>{r.cols.map((c) => <th key={c.k} className={`p-3 font-semibold whitespace-nowrap ${isNumeric(c) ? 'text-right' : 'text-left'}`}>{c.h}</th>)}</tr></thead>
        <tbody>{rows.slice(0, LIMIT).map((row, i) => <tr key={i} className="border-b border-outline-variant">{r.cols.map((c) => { const v = row[c.k]; return <td key={c.k} className={`p-3 ${isNumeric(c) ? 'text-right num' : 'whitespace-nowrap'} ${Number(v) < 0 ? 'text-error' : ''}`}>{v == null || v === '' ? <span className="mut">-</span> : formatCell(c, v)}</td>; })}</tr>)}</tbody>
        {r.cols.some((c) => c.sum) && <tfoot className="bg-secondary-container font-bold"><tr>{r.cols.map((c, i) => <td key={c.k} className={`p-3 ${isNumeric(c) ? 'text-right num' : 'whitespace-nowrap'}`}>{c.sum ? formatCell(c, sum(r.rows, (x) => Number(x[c.k] ?? 0))) : i === 0 && 'รวม'}</td>)}</tr></tfoot>}
      </table></div>
      {rows.length > LIMIT && <p className="p-4 mut">แสดง {LIMIT} แถวแรก ยอดรวมคิดจากทุกแถว ดูครบได้ในไฟล์ Excel</p>}
    </>
  );
}
